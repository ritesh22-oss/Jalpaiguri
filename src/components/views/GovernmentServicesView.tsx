import React, { useState, useMemo, useEffect } from 'react';
import { motion } from 'framer-motion';
import {
  ArrowLeft,
  Landmark,
  Search,
  X,
  ExternalLink,
  ShieldCheck,
  CheckCircle2,
  AlertTriangle,
  FileText,
  Clock,
  ChevronRight,
  Plus,
  Trash2,
  Building2,
  Baby,
  HeartPulse,
  Briefcase,
  GraduationCap,
  Sparkles,
  Bell,
  Bookmark,
  BookmarkCheck,
  Globe,
  Home,
  Car,
  Wheat,
  Accessibility,
  Utensils,
  Receipt,
  Map as MapIcon,
  Award,
  Wallet,
  Calendar,
  Info,
  Flag,
  Layers,
  Users,
  ShieldAlert,
  RefreshCw,
  FolderCheck,
  Zap,
  Phone,
  Navigation,
  MapPin
} from 'lucide-react';
import {
  collection,
  doc,
  onSnapshot,
  setDoc,
  serverTimestamp,
  addDoc
} from '../../lib/firestore';
import { db } from '../../lib/firebase';
import { useNav } from '../../context/NavigationContext';
import { useTheme } from '../../context/ThemeContext';
import { useApp } from '../../context/AppContext';
import { useAuth } from '../../context/AuthContext';
import {
  GovernmentService,
  SavedGovtApplication,
  VERIFIED_GOVERNMENT_SERVICES,
  VERIFIED_GOVERNMENT_ALERTS,
  isSafeGovUrl
} from '../../data/governmentServices';
import { VERIFIED_ENHANCED_SCHEMES } from '../../data/governmentSchemesData';
import {
  DOCUMENT_CATEGORIES,
  VERIFIED_DOCUMENT_GUIDES
} from '../../data/governmentDocumentsData';
import { VERIFIED_OFFICIAL_WEBSITES } from '../../data/governmentWebsitesData';
import {
  DocumentCategory,
  EnhancedGovScheme,
  GovDocumentGuide,
  GovNotificationPrefs,
  GovUpdateItem,
  GovernmentSectionId
} from '../../types/government';
import {
  SavedDeadlineReminder,
  classifyServiceSections,
  countReadyDocs,
  loadDeadlineReminders,
  loadDocChecklists,
  loadGovNotificationPrefs,
  loadSavedSchemeIds,
  saveDeadlineReminders,
  saveDocChecklists,
  saveGovNotificationPrefs,
  saveSavedSchemeIds
} from '../../utils/governmentEligibility';
import { SchemeDetailModal } from '../government/SchemeDetailModal';
import { DocumentGuideModal } from '../government/DocumentGuideModal';
import { EligibilityCheckerPanel } from '../government/EligibilityCheckerPanel';
import { useLocation } from '../../context/LocationContext';
import { BskCentreRecord, ElectricityOfficeRecord } from '../../types/cityUpgrade';
import { VERIFIED_BSK_CENTRES, VERIFIED_ELECTRICITY_OFFICES } from '../../data/cityUpgradeData';
import { calculateHaversineDistance, formatDistanceString } from '../../data/jalpaiguriLocalities';
import { openResidentContact } from '../../lib/developerTestMode';

interface SectionDef {
  id: GovernmentSectionId;
  label: string;
  icon: React.ReactNode;
}

const SECTION_NAV: SectionDef[] = [
  { id: 'overview', label: 'Overview', icon: <Layers className="w-3.5 h-3.5" /> },
  { id: 'schemes', label: 'All Schemes', icon: <Award className="w-3.5 h-3.5" /> },
  { id: 'scholarships', label: 'Scholarships', icon: <GraduationCap className="w-3.5 h-3.5" /> },
  { id: 'loans', label: 'Loans', icon: <Wallet className="w-3.5 h-3.5" /> },
  { id: 'documents', label: 'Documents', icon: <FileText className="w-3.5 h-3.5" /> },
  { id: 'eligibility', label: 'Check Eligibility', icon: <Sparkles className="w-3.5 h-3.5" /> },
  { id: 'services', label: 'All Services (132+)', icon: <Building2 className="w-3.5 h-3.5" /> },
  { id: 'newly-launched', label: 'Newly Launched', icon: <Bell className="w-3.5 h-3.5" /> },
  { id: 'deadlines', label: 'Deadlines', icon: <Calendar className="w-3.5 h-3.5" /> },
  { id: 'websites', label: 'Official Websites', icon: <Globe className="w-3.5 h-3.5" /> },
  { id: 'healthcare', label: 'Healthcare', icon: <HeartPulse className="w-3.5 h-3.5" /> },
  { id: 'education', label: 'Education', icon: <GraduationCap className="w-3.5 h-3.5" /> },
  { id: 'women-child', label: 'Women & Child', icon: <Baby className="w-3.5 h-3.5" /> },
  { id: 'employment', label: 'Employment & Skills', icon: <Briefcase className="w-3.5 h-3.5" /> },
  { id: 'senior-citizens', label: 'Senior Citizens', icon: <Users className="w-3.5 h-3.5" /> },
  { id: 'agriculture', label: 'Agriculture', icon: <Wheat className="w-3.5 h-3.5" /> },
  { id: 'housing', label: 'Housing', icon: <Home className="w-3.5 h-3.5" /> },
  { id: 'business', label: 'Business & MSME', icon: <Briefcase className="w-3.5 h-3.5" /> },
  { id: 'pension-insurance', label: 'Pension & Insurance', icon: <ShieldCheck className="w-3.5 h-3.5" /> },
  { id: 'disability', label: 'Disability Welfare', icon: <Accessibility className="w-3.5 h-3.5" /> },
  { id: 'food-ration', label: 'Food & Ration', icon: <Utensils className="w-3.5 h-3.5" /> },
  { id: 'tax-finance', label: 'Tax & Finance', icon: <Receipt className="w-3.5 h-3.5" /> },
  { id: 'transport', label: 'Transport & Driving', icon: <Car className="w-3.5 h-3.5" /> },
  { id: 'land-property', label: 'Land & Property', icon: <MapIcon className="w-3.5 h-3.5" /> },
  { id: 'municipal', label: 'Municipal', icon: <Landmark className="w-3.5 h-3.5" /> },
  { id: 'electricity', label: 'Electricity (WBSEDCL)', icon: <Zap className="w-3.5 h-3.5" /> },
  { id: 'bsk', label: 'BSK Finder', icon: <Building2 className="w-3.5 h-3.5" /> },
  { id: 'recruitment', label: 'Recruitment', icon: <Users className="w-3.5 h-3.5" /> },
  { id: 'saved', label: 'Saved Schemes', icon: <Bookmark className="w-3.5 h-3.5" /> },
  { id: 'my-apps', label: 'My Applications', icon: <FolderCheck className="w-3.5 h-3.5" /> }
];

const NOTIF_CATEGORIES = [
  'Newly Launched',
  'Scholarship',
  'Loan',
  'Eligibility Change',
  'Deadline Extended',
  'Recruitment',
  'Municipal'
];

export const GovernmentServicesView: React.FC = () => {
  const { goBack, navigate, params } = useNav();
  const { isDarkMode } = useTheme();
  const { govServices } = useApp();
  const { firebaseUser } = useAuth();
  const { location } = useLocation();

  const [activeSection, setActiveSection] = useState<GovernmentSectionId>('overview');
  const [searchQuery, setSearchQuery] = useState('');
  const [bskCentres, setBskCentres] = useState<BskCentreRecord[]>(VERIFIED_BSK_CENTRES);
  const [electricityOffices, setElectricityOffices] = useState<ElectricityOfficeRecord[]>(VERIFIED_ELECTRICITY_OFFICES);

  useEffect(() => {
    if (typeof params?.section === 'string' && params.section.trim()) {
      setActiveSection(params.section.trim() as GovernmentSectionId);
    }
    if (typeof params?.query === 'string' && params.query.trim()) {
      setSearchQuery(params.query.trim());
    }
  }, [params?.section, params?.query]);
  const [levelFilter, setLevelFilter] = useState<string>('ALL');
  const [docCategoryFilter, setDocCategoryFilter] = useState<'ALL' | DocumentCategory>('ALL');

  // Scholarship multi-axis filters
  const [scholLevel, setScholLevel] = useState<string>('ALL');
  const [scholBasis, setScholBasis] = useState<string>('ALL');
  const [scholStatus, setScholStatus] = useState<string>('ALL');

  // Live Firestore admin-managed schemes & updates
  const [remoteSchemes, setRemoteSchemes] = useState<EnhancedGovScheme[]>([]);
  const [liveUpdates, setLiveUpdates] = useState<GovUpdateItem[]>([]);
  const [updatesLoading, setUpdatesLoading] = useState(false);
  const [updatesLastSynced, setUpdatesLastSynced] = useState<string | null>(null);

  // Saved items, checklists, deadlines, notification prefs
  const [savedSchemeIds, setSavedSchemeIds] = useState<string[]>(loadSavedSchemeIds);
  const [docChecklists, setDocChecklists] = useState<Record<string, string[]>>(loadDocChecklists);
  const [deadlines, setDeadlines] = useState<SavedDeadlineReminder[]>(loadDeadlineReminders);
  const [notifPrefs, setNotifPrefs] = useState<GovNotificationPrefs>(loadGovNotificationPrefs);
  const [toastMsg, setToastMsg] = useState('');

  // Modals
  const [selectedScheme, setSelectedScheme] = useState<EnhancedGovScheme | null>(null);
  const [selectedDocGuide, setSelectedDocGuide] = useState<GovDocumentGuide | null>(null);
  const [focusEligibilityScheme, setFocusEligibilityScheme] = useState<EnhancedGovScheme | null>(null);
  const [redirectModal, setRedirectModal] = useState<{ url: string; label: string; domain: string } | null>(null);
  const [reportTarget, setReportTarget] = useState<{ type: 'scheme' | 'service' | 'document' | 'website'; id: string; name: string } | null>(null);
  const [reportReason, setReportReason] = useState('Outdated information / deadline');
  const [reportDetails, setReportDetails] = useState('');
  const [reportSending, setReportSending] = useState(false);

  // Application tracker (localStorage, preserved from existing hub)
  const [savedApplications, setSavedApplications] = useState<SavedGovtApplication[]>(() => {
    try {
      const stored = localStorage.getItem('jpg_saved_govt_applications');
      if (stored) return JSON.parse(stored);
    } catch {
      // ignore
    }
    return [];
  });
  const [isAddAppOpen, setIsAddAppOpen] = useState(false);
  const [newAppName, setNewAppName] = useState('');
  const [newAppRef, setNewAppRef] = useState('');
  const [newAppDate, setNewAppDate] = useState(new Date().toISOString().split('T')[0]);
  const [newAppStatus, setNewAppStatus] = useState<SavedGovtApplication['status']>('Submitted');
  const [newAppPortal, setNewAppPortal] = useState('https://edistrict.wb.gov.in');
  const [newAppNotes, setNewAppNotes] = useState('');

  const showToast = (msg: string) => {
    setToastMsg(msg);
    window.setTimeout(() => setToastMsg((cur) => (cur === msg ? '' : cur)), 2800);
  };

  useEffect(() => {
    try {
      localStorage.setItem('jpg_saved_govt_applications', JSON.stringify(savedApplications));
    } catch {
      // ignore
    }
  }, [savedApplications]);

  // Real-time Firestore listener for admin-managed govSchemes
  useEffect(() => {
    const unsub = onSnapshot(
      collection(db, 'govSchemes'),
      (snap) => {
        const list = snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as any) }) as EnhancedGovScheme)
          .filter((s) => s.published !== false && s.name);
        setRemoteSchemes(list);
      },
      () => {
        // Silent fallback to verified bundled catalog
      }
    );
    return () => unsub();
  }, []);

  // Load cached Gemini-grounded & admin-verified updates from backend
  const fetchUpdates = async () => {
    setUpdatesLoading(true);
    try {
      const resp = await fetch('/api/government/updates');
      if (resp.ok) {
        const data = await resp.json();
        if (Array.isArray(data.items)) setLiveUpdates(data.items);
        if (data.syncState?.lastSyncedAt) setUpdatesLastSynced(data.syncState.lastSyncedAt);
      }
    } catch {
      // Keep local fallback alerts
    } finally {
      setUpdatesLoading(false);
    }
  };

  useEffect(() => {
    void fetchUpdates();
    fetch('/api/city/government-extras')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (Array.isArray(data?.bskCentres) && data.bskCentres.length > 0) {
          setBskCentres(data.bskCentres);
        }
        if (Array.isArray(data?.electricityOffices) && data.electricityOffices.length > 0) {
          setElectricityOffices(data.electricityOffices);
        }
      })
      .catch(() => undefined);
  }, []);

  // Sync user's saved schemes / checklist / notification prefs when signed in
  useEffect(() => {
    if (!firebaseUser?.uid) return;
    const unsubSaved = onSnapshot(
      doc(db, 'users', firebaseUser.uid, 'savedSchemes', 'list'),
      (snap) => {
        if (snap.exists() && Array.isArray(snap.data()?.ids)) {
          setSavedSchemeIds(snap.data()!.ids);
          saveSavedSchemeIds(snap.data()!.ids);
        }
      },
      () => {}
    );
    const unsubPrefs = onSnapshot(
      doc(db, 'users', firebaseUser.uid, 'govPreferences', 'alerts'),
      (snap) => {
        if (snap.exists()) {
          const d = snap.data() as any;
          const next: GovNotificationPrefs = {
            enabled: Boolean(d.enabled),
            categories: Array.isArray(d.categories) ? d.categories : NOTIF_CATEGORIES
          };
          setNotifPrefs(next);
          saveGovNotificationPrefs(next);
        }
      },
      () => {}
    );
    return () => {
      unsubSaved();
      unsubPrefs();
    };
  }, [firebaseUser?.uid]);

  // Preserve ALL 132 existing services + merge any admin-added Firestore services
  const allServices: GovernmentService[] = useMemo(() => {
    const map = new Map<string, GovernmentService>();
    for (const s of VERIFIED_GOVERNMENT_SERVICES) {
      map.set(s.id, s);
    }
    for (const s of govServices || []) {
      if (s.category === 'GOVERNMENT SCHEMES') continue;
      if (!s.id || !s.name) continue;
      map.set(s.id, {
        id: s.id,
        name: s.name,
        category: (s.category || 'MAIN PORTALS') as any,
        shortDesc: s.shortDesc || s.description || '',
        department: s.department || 'Government Department',
        authority: s.authority || 'Government of West Bengal',
        officialUrl: s.portalUrl || s.officialUrl || 'https://wb.gov.in',
        applyUrl: s.applyUrl || s.portalUrl || '',
        statusUrl: s.statusUrl || '',
        requirements: Array.isArray(s.requirements)
          ? s.requirements
          : s.requirements
          ? String(s.requirements).split(',').map((x: string) => x.trim()).filter(Boolean)
          : [],
        lastVerified: s.lastVerified || '2026-12',
        icon: s.icon || 'Building2',
        hasDirectApply: Boolean(s.portalUrl || s.officialUrl),
        hasStatusTrack: Boolean(s.statusUrl)
      });
    }
    return Array.from(map.values());
  }, [govServices]);

  // Merge verified enhanced schemes + admin Firestore overrides
  const allSchemes: EnhancedGovScheme[] = useMemo(() => {
    const map = new Map<string, EnhancedGovScheme>();
    for (const s of VERIFIED_ENHANCED_SCHEMES) {
      map.set(s.id, s);
    }
    for (const r of remoteSchemes) {
      map.set(r.id, r);
    }
    return Array.from(map.values());
  }, [remoteSchemes]);

  useEffect(() => {
    if (typeof params?.schemeId === 'string' && params.schemeId.trim()) {
      const target = allSchemes.find((s) => s.id === params.schemeId.trim());
      if (target) setSelectedScheme(target);
    }
  }, [params?.schemeId, allSchemes]);

  const serviceSectionIndex = useMemo(() => {
    return allServices.map((service) => ({
      service,
      sections: classifyServiceSections(service)
    }));
  }, [allServices]);

  const q = searchQuery.trim().toLowerCase();

  const matchesSchemeQuery = (s: EnhancedGovScheme) => {
    if (levelFilter !== 'ALL' && s.level !== levelFilter) return false;
    if (!q) return true;
    const hay = `${s.name} ${s.bengaliName || ''} ${s.department} ${s.overview} ${s.financialBenefitSummary} ${(s.previousNames || []).join(' ')}`.toLowerCase();
    return hay.includes(q);
  };

  const matchesServiceQuery = (svc: GovernmentService) => {
    if (levelFilter !== 'ALL') {
      const auth = `${svc.authority} ${svc.department}`.toLowerCase();
      if (levelFilter === 'Central Government' && (auth.includes('west bengal') || auth.includes('jalpaiguri'))) return false;
      if (levelFilter === 'West Bengal Government' && !auth.includes('west bengal') && !auth.includes('wb')) return false;
      if (levelFilter === 'Jalpaiguri District' && !auth.includes('jalpaiguri')) return false;
      if (levelFilter === 'Municipal' && !auth.includes('municip')) return false;
    }
    if (!q) return true;
    return `${svc.name} ${svc.shortDesc} ${svc.department} ${svc.category}`.toLowerCase().includes(q);
  };

  const filteredSchemesForSection = useMemo(() => {
    let base = allSchemes;
    if (activeSection === 'scholarships') {
      base = allSchemes.filter((s) => s.kind === 'scholarship' || s.categories.includes('scholarships'));
      if (scholLevel !== 'ALL') {
        base = base.filter((s) => s.scholarship?.levels.includes(scholLevel as any));
      }
      if (scholBasis !== 'ALL') {
        base = base.filter((s) => s.scholarship?.basis.includes(scholBasis as any));
      }
      if (scholStatus !== 'ALL') {
        base = base.filter((s) => s.implementationStatus === scholStatus);
      }
    } else if (activeSection === 'loans') {
      base = allSchemes.filter((s) => s.kind === 'loan');
    } else if (activeSection === 'schemes') {
      base = allSchemes;
    } else if (activeSection === 'newly-launched') {
      base = allSchemes.filter((s) => s.isNewlyLaunched || s.implementationStatus === 'Awaiting Implementation' || s.implementationStatus === 'Announced');
    } else if (activeSection === 'deadlines') {
      base = allSchemes.filter((s) => Boolean(s.closingDate || s.openingDate || s.scholarship?.closingDate));
    } else if (activeSection === 'saved') {
      base = allSchemes.filter((s) => savedSchemeIds.includes(s.id));
    } else if (activeSection !== 'overview' && activeSection !== 'services' && activeSection !== 'documents' && activeSection !== 'websites' && activeSection !== 'eligibility' && activeSection !== 'my-apps') {
      base = allSchemes.filter((s) => s.categories.includes(activeSection));
    }
    return base.filter(matchesSchemeQuery);
  }, [allSchemes, activeSection, scholLevel, scholBasis, scholStatus, levelFilter, q, savedSchemeIds]);

  const filteredServicesForSection = useMemo(() => {
    if (activeSection === 'services') {
      return serviceSectionIndex.map((x) => x.service).filter(matchesServiceQuery);
    }
    if (activeSection === 'overview' || activeSection === 'schemes' || activeSection === 'scholarships' || activeSection === 'loans' || activeSection === 'documents' || activeSection === 'websites' || activeSection === 'eligibility' || activeSection === 'saved' || activeSection === 'my-apps' || activeSection === 'deadlines' || activeSection === 'newly-launched') {
      return [];
    }
    return serviceSectionIndex
      .filter((x) => x.sections.includes(activeSection))
      .map((x) => x.service)
      .filter(matchesServiceQuery);
  }, [serviceSectionIndex, activeSection, levelFilter, q]);

  const filteredDocuments = useMemo(() => {
    return VERIFIED_DOCUMENT_GUIDES.filter((d) => {
      if (docCategoryFilter !== 'ALL' && d.category !== docCategoryFilter) return false;
      if (!q) return true;
      return `${d.name} ${d.bengaliName || ''} ${d.category} ${d.whatItIs} ${d.issuingAuthority}`.toLowerCase().includes(q);
    });
  }, [docCategoryFilter, q]);

  const filteredWebsites = useMemo(() => {
    return VERIFIED_OFFICIAL_WEBSITES.filter((w) => {
      if (levelFilter !== 'ALL' && w.level !== levelFilter) return false;
      if (!q) return true;
      return `${w.name} ${w.domain} ${w.category} ${w.description}`.toLowerCase().includes(q);
    });
  }, [levelFilter, q]);

  // Actions
  const openExternal = (url: string, label: string) => {
    if (!url || !isSafeGovUrl(url)) {
      showToast('This link is not on the verified government domain allowlist.');
      return;
    }
    try {
      const domain = new URL(url).hostname;
      setRedirectModal({ url, label, domain });
    } catch {
      showToast('Invalid portal URL.');
    }
  };

  const toggleSaveScheme = async (schemeId: string) => {
    const next = savedSchemeIds.includes(schemeId)
      ? savedSchemeIds.filter((id) => id !== schemeId)
      : [...savedSchemeIds, schemeId];
    setSavedSchemeIds(next);
    saveSavedSchemeIds(next);
    showToast(next.includes(schemeId) ? 'Saved to your schemes.' : 'Removed from saved schemes.');
    if (firebaseUser?.uid) {
      await setDoc(
        doc(db, 'users', firebaseUser.uid, 'savedSchemes', 'list'),
        { ids: next, updatedAt: serverTimestamp() },
        { merge: true }
      ).catch(() => {});
    }
  };

  const toggleChecklistDoc = async (schemeId: string, docKey: string) => {
    const prev = docChecklists[schemeId] || [];
    const nextForScheme = prev.includes(docKey) ? prev.filter((k) => k !== docKey) : [...prev, docKey];
    const nextMap = { ...docChecklists, [schemeId]: nextForScheme };
    setDocChecklists(nextMap);
    saveDocChecklists(nextMap);
    if (firebaseUser?.uid) {
      await setDoc(
        doc(db, 'users', firebaseUser.uid, 'docChecklists', schemeId),
        { checkedKeys: nextForScheme, updatedAt: serverTimestamp() },
        { merge: true }
      ).catch(() => {});
    }
  };

  const handleSetReminder = async (scheme: EnhancedGovScheme) => {
    const closingDate = scheme.closingDate || scheme.scholarship?.closingDate || 'Verify on official portal';
    const next: SavedDeadlineReminder[] = [
      {
        schemeId: scheme.id,
        schemeName: scheme.name,
        closingDate,
        officialUrl: scheme.officialUrl,
        savedAt: new Date().toISOString()
      },
      ...deadlines.filter((d) => d.schemeId !== scheme.id)
    ];
    setDeadlines(next);
    saveDeadlineReminders(next);
    showToast('Deadline reminder saved.');

    if (firebaseUser) {
      try {
        const token = await firebaseUser.getIdToken();
        await fetch('/api/government/notify/deadline', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`
          },
          body: JSON.stringify({
            schemeId: scheme.id,
            schemeName: scheme.name,
            closingDate,
            officialUrl: scheme.officialUrl
          })
        });
      } catch {
        // local reminder remains saved
      }
    }
  };

  const updateNotifPrefs = async (next: GovNotificationPrefs) => {
    setNotifPrefs(next);
    saveGovNotificationPrefs(next);
    if (firebaseUser?.uid) {
      await setDoc(
        doc(db, 'users', firebaseUser.uid, 'govPreferences', 'alerts'),
        { ...next, updatedAt: serverTimestamp() },
        { merge: true }
      ).catch(() => {});
      showToast('Government alert preferences synced.');
    } else {
      showToast('Saved locally. Sign in to receive MYJPG notification alerts.');
    }
  };

  const submitReport = async () => {
    if (!reportTarget) return;
    setReportSending(true);
    try {
      if (firebaseUser?.uid) {
        await addDoc(collection(db, 'govReports'), {
          targetType: reportTarget.type,
          targetId: reportTarget.id,
          targetName: reportTarget.name,
          reason: reportReason,
          details: reportDetails.trim(),
          reporterUid: firebaseUser.uid,
          status: 'open',
          createdAt: new Date().toISOString()
        });
        showToast('Report submitted to MYJPG admin for review.');
      } else {
        showToast('Please sign in to submit a report for moderation.');
      }
      setReportTarget(null);
      setReportDetails('');
    } catch {
      showToast('Could not submit report right now.');
    } finally {
      setReportSending(false);
    }
  };

  const handleAddApplication = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newAppName.trim() || !newAppRef.trim()) return;
    const item: SavedGovtApplication = {
      id: `app_${Date.now()}`,
      serviceId: 'custom',
      serviceName: newAppName.trim(),
      referenceNumber: newAppRef.trim(),
      appliedDate: newAppDate,
      status: newAppStatus,
      officialPortal: newAppPortal.trim() || 'https://edistrict.wb.gov.in',
      notes: newAppNotes.trim(),
      updatedAt: new Date().toISOString().split('T')[0]
    };
    setSavedApplications((p) => [item, ...p]);
    setIsAddAppOpen(false);
    setNewAppName('');
    setNewAppRef('');
    setNewAppNotes('');
    showToast('Application reference saved locally.');
  };

  // UI styling tokens matching MYJPG light-blue/sky/cyan & navy-blue theme (zero dark green)
  const bgPage = isDarkMode
    ? 'bg-gradient-to-b from-[#071529] via-[#0a1d38] to-[#061121] text-slate-100'
    : 'bg-gradient-to-b from-sky-100/80 via-cyan-50/60 to-blue-50/50 text-slate-900';

  const cardSurface = isDarkMode
    ? 'bg-[#0d1f3a]/90 border-sky-500/20 hover:border-sky-400/45'
    : 'bg-white/95 border-sky-200/80 hover:border-sky-400/80 shadow-xs';

  const renderSchemeCard = (scheme: EnhancedGovScheme) => {
    const isSaved = savedSchemeIds.includes(scheme.id);
    const ready = countReadyDocs(scheme, docChecklists[scheme.id] || []);
    const isDiscontinued = scheme.implementationStatus === 'Discontinued';
    const isAwaiting = scheme.implementationStatus === 'Awaiting Implementation' || scheme.implementationStatus === 'Announced';

    return (
      <motion.div
        key={scheme.id}
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.18 }}
        onClick={() => setSelectedScheme(scheme)}
        className={`rounded-2xl p-4 border cursor-pointer transition-all hover:-translate-y-0.5 hover:shadow-md flex flex-col justify-between gap-3 ${cardSurface}`}
      >
        <div>
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-1.5 flex-wrap">
              <span
                className={`text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-md ${
                  scheme.kind === 'loan'
                    ? isDarkMode
                      ? 'bg-indigo-500/20 text-indigo-200'
                      : 'bg-indigo-50 text-indigo-700'
                    : scheme.kind === 'scholarship'
                    ? isDarkMode
                      ? 'bg-cyan-500/20 text-cyan-200'
                      : 'bg-cyan-50 text-cyan-800'
                    : isDarkMode
                    ? 'bg-sky-500/20 text-sky-200'
                    : 'bg-sky-50 text-sky-700'
                }`}
              >
                {scheme.kind}
              </span>
              <span
                className={`text-[10px] font-bold px-2 py-0.5 rounded-md ${
                  isDiscontinued
                    ? isDarkMode
                      ? 'bg-rose-500/20 text-rose-200'
                      : 'bg-rose-50 text-rose-700'
                    : isAwaiting
                    ? isDarkMode
                      ? 'bg-amber-500/20 text-amber-200'
                      : 'bg-amber-50 text-amber-800'
                    : isDarkMode
                    ? 'bg-slate-800 text-slate-300'
                    : 'bg-slate-100 text-slate-600'
                }`}
              >
                {scheme.implementationStatus}
              </span>
              {scheme.isNewlyLaunched && (
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-gradient-to-r from-sky-500 to-cyan-500 text-white">
                  New
                </span>
              )}
            </div>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                void toggleSaveScheme(scheme.id);
              }}
              aria-label="Save scheme"
              className={`p-1.5 rounded-lg transition ${
                isSaved
                  ? 'text-sky-500 bg-sky-500/10'
                  : 'opacity-50 hover:opacity-100'
              }`}
            >
              {isSaved ? <BookmarkCheck className="w-4 h-4" /> : <Bookmark className="w-4 h-4" />}
            </button>
          </div>

          <h3 className="font-extrabold text-[15px] mt-2 leading-snug">{scheme.name}</h3>
          {scheme.bengaliName && (
            <p className={`text-[11px] font-medium mt-0.5 ${isDarkMode ? 'text-sky-200/75' : 'text-sky-700'}`}>
              {scheme.bengaliName}
            </p>
          )}
          <p className={`text-xs font-bold mt-2 ${isDarkMode ? 'text-cyan-300' : 'text-sky-700'}`}>
            {scheme.financialBenefitSummary}
          </p>
          <p className="text-xs opacity-75 mt-1 line-clamp-2 leading-relaxed">{scheme.overview}</p>
        </div>

        <div className="pt-2.5 border-t border-sky-200/40 dark:border-sky-500/15 flex items-center justify-between gap-2 text-[11px]">
          <span className="opacity-75 truncate">{scheme.level}</span>
          <span className={`shrink-0 font-bold ${isDarkMode ? 'text-sky-300' : 'text-sky-700'}`}>
            {ready.readyMandatory}/{ready.totalMandatory} docs ready →
          </span>
        </div>
      </motion.div>
    );
  };

  const renderServiceCard = (service: GovernmentService) => (
    <div
      key={service.id}
      className={`rounded-2xl p-4 border flex flex-col justify-between gap-3 transition-all hover:shadow-md ${cardSurface}`}
    >
      <div>
        <div className="flex items-start justify-between gap-2">
          <span
            className={`text-[10px] font-bold uppercase tracking-wide px-2 py-0.5 rounded-md ${
              isDarkMode ? 'bg-sky-500/15 text-sky-300' : 'bg-sky-50 text-sky-700'
            }`}
          >
            {service.category}
          </span>
          <button
            onClick={() => setReportTarget({ type: 'service', id: service.id, name: service.name })}
            aria-label="Report outdated link"
            className="opacity-45 hover:opacity-100 hover:text-amber-500 transition"
          >
            <Flag className="w-3.5 h-3.5" />
          </button>
        </div>
        <h3 className="font-bold text-sm mt-2 leading-snug">{service.name}</h3>
        <p className="text-xs opacity-75 mt-1 leading-relaxed">{service.shortDesc}</p>
        <p className="text-[11px] opacity-60 mt-1.5">{service.department}</p>
      </div>

      <div className="pt-2 border-t border-sky-200/40 dark:border-sky-500/15 flex items-center justify-between gap-2">
        <span className="text-[10px] opacity-60">Verified: {service.lastVerified}</span>
        <button
          onClick={() => openExternal(service.applyUrl || service.officialUrl, service.name)}
          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-bold bg-gradient-to-r from-sky-500 to-cyan-500 text-white hover:brightness-105 transition"
        >
          Visit Portal <ExternalLink className="w-3 h-3" />
        </button>
      </div>
    </div>
  );

  const schemeCount = allSchemes.filter((s) => s.kind === 'scheme').length;
  const scholarshipCount = allSchemes.filter((s) => s.kind === 'scholarship').length;
  const loanCount = allSchemes.filter((s) => s.kind === 'loan').length;

  return (
    <div className={`min-h-screen pb-24 ${bgPage}`}>
      {/* Sticky Header — Light Blue / Sky / Cyan (light) or Navy Blue (dark) */}
      <header
        className={`sticky top-0 z-40 border-b backdrop-blur-md ${
          isDarkMode
            ? 'bg-gradient-to-r from-[#0a1d3a]/95 via-[#0e264a]/95 to-[#0a1b34]/95 border-sky-500/20'
            : 'bg-gradient-to-r from-sky-50/95 via-cyan-50/95 to-blue-50/95 border-sky-200/80'
        }`}
      >
        <div className="max-w-6xl mx-auto px-4 py-3 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              onClick={goBack}
              aria-label="Go back"
              className={`p-2 rounded-xl border transition shrink-0 ${
                isDarkMode
                  ? 'bg-slate-900/60 border-sky-500/25 text-sky-200 hover:bg-sky-500/20'
                  : 'bg-white border-sky-200 text-sky-700 hover:bg-sky-50'
              }`}
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className="text-base sm:text-lg font-extrabold tracking-tight truncate">
                  Government Hub
                </h1>
                <span
                  className={`text-[10px] font-bold px-2 py-0.5 rounded-md border ${
                    isDarkMode
                      ? 'bg-sky-500/15 text-sky-200 border-sky-400/30'
                      : 'bg-white text-sky-700 border-sky-200'
                  }`}
                >
                  Citizen Guide
                </span>
              </div>
              <p className={`text-[11px] truncate ${isDarkMode ? 'text-sky-200/75' : 'text-sky-800/80'}`}>
                Schemes, Scholarships, Loans, Documents & Jalpaiguri Services
              </p>
            </div>
          </div>

          <button
            onClick={() => {
              setFocusEligibilityScheme(null);
              setActiveSection('eligibility');
            }}
            className="shrink-0 inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-extrabold bg-gradient-to-r from-sky-500 via-blue-500 to-cyan-500 text-white shadow-sm hover:brightness-105 transition"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Find Schemes for Me</span>
            <span className="sm:hidden">Eligibility</span>
          </button>
        </div>

        {/* Search + Level Filter */}
        <div className="max-w-6xl mx-auto px-4 pb-3 flex flex-col sm:flex-row gap-2">
          <div className="relative flex-1">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 opacity-50" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search schemes, BHARSHA, PM-Vidyalaxmi, Lakshmir Bhandar, certificates..."
              className={`w-full pl-9 pr-8 py-2 rounded-xl text-xs sm:text-sm border focus:outline-none focus:ring-2 focus:ring-sky-400 ${
                isDarkMode
                  ? 'bg-[#081529] border-sky-500/25 text-slate-100 placeholder:text-slate-400'
                  : 'bg-white border-sky-200 text-slate-900 placeholder:text-slate-400'
              }`}
            />
            {searchQuery && (
              <button
                onClick={() => setSearchQuery('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 opacity-60 hover:opacity-100"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
          <select
            value={levelFilter}
            onChange={(e) => setLevelFilter(e.target.value)}
            className={`px-3 py-2 rounded-xl text-xs font-semibold border focus:outline-none focus:ring-2 focus:ring-sky-400 ${
              isDarkMode
                ? 'bg-[#081529] border-sky-500/25 text-sky-100'
                : 'bg-white border-sky-200 text-slate-800'
            }`}
          >
            <option value="ALL">All Authorities</option>
            <option value="West Bengal Government">West Bengal Govt</option>
            <option value="Central Government">Central Govt</option>
            <option value="Jalpaiguri District">Jalpaiguri District</option>
            <option value="Municipal">Jalpaiguri Municipality</option>
          </select>
        </div>

        {/* Horizontal scrollable section tabs */}
        <div className="max-w-6xl mx-auto px-4 pb-2.5 flex items-center gap-1.5 overflow-x-auto no-scrollbar">
          {SECTION_NAV.map((sec) => {
            const active = activeSection === sec.id;
            return (
              <button
                key={sec.id}
                onClick={() => setActiveSection(sec.id)}
                className={`shrink-0 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold border transition ${
                  active
                    ? 'bg-gradient-to-r from-sky-500 to-cyan-500 text-white border-transparent shadow-sm'
                    : isDarkMode
                    ? 'bg-[#0b1c36]/80 text-sky-100/80 border-sky-500/20 hover:bg-sky-500/15'
                    : 'bg-white/90 text-slate-700 border-sky-200/80 hover:bg-sky-50'
                }`}
              >
                {sec.icon}
                <span>{sec.label}</span>
              </button>
            );
          })}
        </div>
      </header>

      {/* Main Content */}
      <main className="max-w-6xl mx-auto px-4 py-4 space-y-5">
        {/* OVERVIEW */}
        {activeSection === 'overview' && (
          <div className="space-y-5">
            {/* Hero Summary Banner */}
            <div
              className={`rounded-3xl p-5 border shadow-sm ${
                isDarkMode
                  ? 'bg-gradient-to-br from-[#0e264a] via-[#0c203f] to-[#08172e] border-sky-400/25'
                  : 'bg-gradient-to-br from-sky-500 via-blue-500 to-cyan-500 text-white border-sky-400/50'
              }`}
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <p className="text-[11px] font-bold uppercase tracking-wider opacity-85">
                    Jalpaiguri · West Bengal · Central India
                  </p>
                  <h2 className="text-xl sm:text-2xl font-extrabold mt-1">
                    One Place for Schemes, Scholarships, Loans & Certificates
                  </h2>
                  <p className="text-xs sm:text-sm opacity-90 mt-1 max-w-2xl">
                    Verified benefits with West Bengal applicability notes, scheme-specific document checklists, deterministic eligibility matching, and direct links to official portals.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 mt-4">
                {[
                  { label: 'Citizen Services', value: `${allServices.length}`, section: 'services' as const },
                  { label: 'Verified Schemes', value: `${schemeCount}`, section: 'schemes' as const },
                  { label: 'Scholarships', value: `${scholarshipCount}`, section: 'scholarships' as const },
                  { label: 'Govt Loans', value: `${loanCount}`, section: 'loans' as const }
                ].map((stat) => (
                  <button
                    key={stat.label}
                    onClick={() => setActiveSection(stat.section)}
                    className={`p-3 rounded-2xl text-left border transition hover:scale-[1.02] ${
                      isDarkMode
                        ? 'bg-white/5 border-sky-400/20 hover:bg-white/10'
                        : 'bg-white/15 border-white/25 hover:bg-white/25 text-white'
                    }`}
                  >
                    <p className="text-xl sm:text-2xl font-extrabold">{stat.value}</p>
                    <p className="text-[11px] font-semibold opacity-90">{stat.label}</p>
                  </button>
                ))}
              </div>
            </div>

            {/* Key Update Highlights (BHARSHA / PM-JAY / Lakshmir Bhandar / PM-Vidyalaxmi) */}
            <div>
              <div className="flex items-center justify-between mb-2.5">
                <h3 className="font-extrabold text-base">Highlighted & Newly Updated Schemes</h3>
                <button
                  onClick={() => setActiveSection('newly-launched')}
                  className="text-xs font-bold text-sky-600 dark:text-sky-300 flex items-center gap-0.5"
                >
                  View all <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                {allSchemes
                  .filter((s) =>
                    ['wb-bharsha', 'wb-lakshmir-bhandar', 'wb-banglar-bari', 'central-pmjay', 'central-pm-vidyalaxmi', 'wb-svmcm'].includes(s.id)
                  )
                  .map(renderSchemeCard)}
              </div>
            </div>

            {/* Quick Category Grid */}
            <div>
              <h3 className="font-extrabold text-base mb-2.5">Explore by Citizen Need</h3>
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2.5">
                {[
                  { id: 'documents' as const, title: 'Documents & Certs', sub: `${VERIFIED_DOCUMENT_GUIDES.length} guides`, icon: <FileText className="w-5 h-5" /> },
                  { id: 'scholarships' as const, title: 'Scholarships', sub: 'SVMCM, Aikyashree, NSP', icon: <GraduationCap className="w-5 h-5" /> },
                  { id: 'loans' as const, title: 'Government Loans', sub: 'PM-Vidyalaxmi, WBSCC, MUDRA', icon: <Wallet className="w-5 h-5" /> },
                  { id: 'healthcare' as const, title: 'Healthcare', sub: 'PM-JAY, Swasthya Sathi', icon: <HeartPulse className="w-5 h-5" /> },
                  { id: 'women-child' as const, title: 'Women & Child', sub: 'Lakshmir Bhandar, Kanyashree', icon: <Baby className="w-5 h-5" /> },
                  { id: 'agriculture' as const, title: 'Agriculture', sub: 'PM-KISAN, Krishak Bandhu', icon: <Wheat className="w-5 h-5" /> },
                  { id: 'electricity' as const, title: 'Electricity (WBSEDCL)', sub: 'Bills, outages, nearby CCCs', icon: <Zap className="w-5 h-5" /> },
                  { id: 'bsk' as const, title: 'BSK Centres', sub: 'Nearest Bangla Sahayata Kendras', icon: <Building2 className="w-5 h-5" /> },
                  { id: 'municipal' as const, title: 'Municipal Services', sub: 'Holding tax, trade licence, civic help', icon: <Landmark className="w-5 h-5" /> },
                  { id: 'food-ration' as const, title: 'Ration & Food', sub: 'Aamar Ration & FPS guide', icon: <Utensils className="w-5 h-5" /> },
                  { id: 'websites' as const, title: 'Official Websites', sub: `${VERIFIED_OFFICIAL_WEBSITES.length} verified portals`, icon: <Globe className="w-5 h-5" /> },
                  { id: 'services' as const, title: 'All Services', sub: `${allServices.length} directory entries`, icon: <Building2 className="w-5 h-5" /> }
                ].map((tile) => (
                  <button
                    key={tile.id}
                    onClick={() => setActiveSection(tile.id)}
                    className={`p-3.5 rounded-2xl border text-left transition hover:-translate-y-0.5 hover:shadow-md flex items-start gap-3 ${cardSurface}`}
                  >
                    <div
                      className={`p-2 rounded-xl shrink-0 ${
                        isDarkMode ? 'bg-sky-500/15 text-sky-300' : 'bg-sky-100 text-sky-700'
                      }`}
                    >
                      {tile.icon}
                    </div>
                    <div className="min-w-0">
                      <p className="font-bold text-xs sm:text-sm truncate">{tile.title}</p>
                      <p className="text-[11px] opacity-70 truncate mt-0.5">{tile.sub}</p>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* ELIGIBILITY CHECKER */}
        {activeSection === 'eligibility' && (
          <EligibilityCheckerPanel
            schemes={allSchemes}
            isDarkMode={isDarkMode}
            focusScheme={focusEligibilityScheme}
            onClearFocus={() => setFocusEligibilityScheme(null)}
            onSelectScheme={(s) => setSelectedScheme(s)}
          />
        )}

        {/* SCHOLARSHIPS WITH MULTI-AXIS FILTERS */}
        {activeSection === 'scholarships' && (
          <div className="space-y-4">
            <div className={`p-4 rounded-2xl border flex flex-wrap items-center gap-2.5 ${cardSurface}`}>
              <span className="text-xs font-extrabold mr-1">Filter Scholarships:</span>
              <select
                value={scholLevel}
                onChange={(e) => setScholLevel(e.target.value)}
                className={`px-3 py-1.5 rounded-xl text-xs font-semibold border ${isDarkMode ? 'bg-slate-900 border-sky-500/25' : 'bg-sky-50 border-sky-200'}`}
              >
                <option value="ALL">All Education Levels</option>
                <option value="Class 1-10">Class 1–10</option>
                <option value="Class 11-12">Class 11–12</option>
                <option value="Diploma">Diploma / ITI</option>
                <option value="UG">Undergraduate (UG)</option>
                <option value="PG">Postgraduate (PG)</option>
                <option value="Engineering">Engineering</option>
                <option value="Medical">Medical</option>
                <option value="Research">Research</option>
              </select>
              <select
                value={scholBasis}
                onChange={(e) => setScholBasis(e.target.value)}
                className={`px-3 py-1.5 rounded-xl text-xs font-semibold border ${isDarkMode ? 'bg-slate-900 border-sky-500/25' : 'bg-sky-50 border-sky-200'}`}
              >
                <option value="ALL">All Categories</option>
                <option value="Merit-based">Merit-based</option>
                <option value="Income-based">Income-based</option>
                <option value="Minority">Minority</option>
                <option value="SC/ST/OBC">SC/ST/OBC</option>
                <option value="Girls & Women">Girls & Women</option>
                <option value="Disability">Disability</option>
              </select>
              <select
                value={scholStatus}
                onChange={(e) => setScholStatus(e.target.value)}
                className={`px-3 py-1.5 rounded-xl text-xs font-semibold border ${isDarkMode ? 'bg-slate-900 border-sky-500/25' : 'bg-sky-50 border-sky-200'}`}
              >
                <option value="ALL">All Statuses</option>
                <option value="Applications Open">Applications Open</option>
                <option value="Ongoing">Ongoing</option>
                <option value="Applications Closed">Applications Closed</option>
              </select>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              {filteredSchemesForSection.map(renderSchemeCard)}
            </div>
          </div>
        )}

        {/* LOANS (explicitly separated from grants & scholarships) */}
        {activeSection === 'loans' && (
          <div className="space-y-4">
            <div className={`p-3.5 rounded-2xl border flex items-start gap-2.5 text-xs ${
              isDarkMode ? 'bg-indigo-500/10 border-indigo-400/30 text-indigo-100' : 'bg-indigo-50 border-indigo-200 text-indigo-900'
            }`}>
              <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
              <p>
                <strong>Government Loans are Repayable Credit:</strong> Loans are kept separate from scholarships and welfare grants. Approval, credit assessment, and final interest rates are decided exclusively by participating banks/financial institutions.
              </p>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              {filteredSchemesForSection.map(renderSchemeCard)}
            </div>
          </div>
        )}

        {/* DOCUMENTS & CERTIFICATES DIRECTORY */}
        {activeSection === 'documents' && (
          <div className="space-y-4">
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1">
              <button
                onClick={() => setDocCategoryFilter('ALL')}
                className={`shrink-0 px-3 py-1.5 rounded-xl text-xs font-bold border ${
                  docCategoryFilter === 'ALL'
                    ? 'bg-sky-600 text-white border-sky-500'
                    : isDarkMode ? 'bg-slate-900/70 border-sky-500/20 text-sky-100' : 'bg-white border-sky-200 text-slate-700'
                }`}
              >
                All Documents ({VERIFIED_DOCUMENT_GUIDES.length})
              </button>
              {DOCUMENT_CATEGORIES.map((cat) => (
                <button
                  key={cat}
                  onClick={() => setDocCategoryFilter(cat)}
                  className={`shrink-0 px-3 py-1.5 rounded-xl text-xs font-bold border ${
                    docCategoryFilter === cat
                      ? 'bg-sky-600 text-white border-sky-500'
                      : isDarkMode ? 'bg-slate-900/70 border-sky-500/20 text-sky-100' : 'bg-white border-sky-200 text-slate-700'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              {filteredDocuments.map((guide) => (
                <div
                  key={guide.id}
                  onClick={() => setSelectedDocGuide(guide)}
                  className={`rounded-2xl p-4 border cursor-pointer transition hover:-translate-y-0.5 hover:shadow-md flex flex-col justify-between gap-2.5 ${cardSurface}`}
                >
                  <div>
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className={`text-[10px] font-bold px-2 py-0.5 rounded-md ${isDarkMode ? 'bg-sky-500/20 text-sky-200' : 'bg-sky-50 text-sky-700'}`}>
                        {guide.category}
                      </span>
                      {guide.isEducational && (
                        <span className={`text-[10px] font-bold px-2 py-0.5 rounded-md ${isDarkMode ? 'bg-cyan-500/20 text-cyan-200' : 'bg-cyan-50 text-cyan-800'}`}>
                          Board/University
                        </span>
                      )}
                    </div>
                    <h3 className="font-extrabold text-sm mt-2">{guide.name}</h3>
                    {guide.bengaliName && <p className="text-[11px] opacity-75">{guide.bengaliName}</p>}
                    <p className="text-xs opacity-75 mt-1.5 line-clamp-2 leading-relaxed">{guide.whatItIs}</p>
                  </div>
                  <div className="pt-2 border-t border-sky-200/40 dark:border-sky-500/15 flex items-center justify-between text-[11px]">
                    <span className="opacity-65 truncate">{guide.issuingAuthority.split('(')[0].trim()}</span>
                    <span className="font-bold text-sky-600 dark:text-sky-300 shrink-0">Full guide →</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* OFFICIAL WEBSITES DIRECTORY */}
        {activeSection === 'websites' && (
          <div className="space-y-3">
            <p className="text-xs opacity-80">
              Showing {filteredWebsites.length} verified official Central, West Bengal, and Jalpaiguri government portals. Unofficial lookalike sites are excluded.
            </p>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              {filteredWebsites.map((site) => (
                <div key={site.id} className={`rounded-2xl p-4 border flex flex-col justify-between gap-2.5 ${cardSurface}`}>
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className={`text-[10px] font-bold px-2 py-0.5 rounded-md ${isDarkMode ? 'bg-sky-500/20 text-sky-200' : 'bg-sky-50 text-sky-700'}`}>
                        {site.level}
                      </span>
                      <span className="inline-flex items-center gap-1 text-[10px] font-bold text-sky-600 dark:text-sky-300">
                        <CheckCircle2 className="w-3 h-3" /> Verified Domain
                      </span>
                    </div>
                    <h3 className="font-extrabold text-sm mt-2">{site.name}</h3>
                    <p className="text-[11px] font-mono opacity-75 mt-0.5">{site.domain}</p>
                    <p className="text-xs opacity-75 mt-1.5 leading-relaxed">{site.description}</p>
                  </div>
                  <div className="pt-2 border-t border-sky-200/40 dark:border-sky-500/15 flex items-center justify-between">
                    <span className="text-[10px] opacity-60">{site.category}</span>
                    <button
                      onClick={() => openExternal(site.url, site.name)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-bold bg-gradient-to-r from-sky-500 to-cyan-500 text-white"
                    >
                      Open <ExternalLink className="w-3 h-3" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* NEWLY LAUNCHED & LIVE VERIFIED UPDATES + NOTIFICATION SUBSCRIPTIONS */}
        {activeSection === 'newly-launched' && (
          <div className="space-y-5">
            {/* Notification Category Subscription Card */}
            <div className={`p-4 rounded-2xl border ${cardSurface}`}>
              <div className="flex items-center justify-between gap-3 flex-wrap">
                <div>
                  <h3 className="font-extrabold text-sm flex items-center gap-2">
                    <Bell className="w-4 h-4 text-sky-500" /> Government Scheme & Deadline Alerts
                  </h3>
                  <p className="text-xs opacity-75 mt-0.5">
                    Receive verified alerts inside your MYJPG notification centre when admin publishes updates.
                  </p>
                </div>
                <label className="inline-flex items-center gap-2 text-xs font-bold cursor-pointer">
                  <input
                    type="checkbox"
                    checked={notifPrefs.enabled}
                    onChange={(e) => void updateNotifPrefs({ ...notifPrefs, enabled: e.target.checked })}
                    className="rounded border-sky-400 text-sky-600"
                  />
                  {notifPrefs.enabled ? 'Alerts Enabled' : 'Enable Alerts'}
                </label>
              </div>
              <div className="flex flex-wrap gap-1.5 mt-3">
                {NOTIF_CATEGORIES.map((cat) => {
                  const on = notifPrefs.categories.includes(cat);
                  return (
                    <button
                      key={cat}
                      onClick={() => {
                        const nextCats = on
                          ? notifPrefs.categories.filter((c) => c !== cat)
                          : [...notifPrefs.categories, cat];
                        void updateNotifPrefs({ ...notifPrefs, categories: nextCats });
                      }}
                      className={`text-[11px] font-bold px-2.5 py-1 rounded-full border transition ${
                        on
                          ? 'bg-sky-600 text-white border-sky-500'
                          : isDarkMode ? 'bg-slate-800 text-slate-300 border-slate-700' : 'bg-white text-slate-600 border-sky-200'
                      }`}
                    >
                      {cat}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Live Grounded Updates */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <h3 className="font-extrabold text-base">Official Updates Feed</h3>
                <button
                  onClick={() => void fetchUpdates()}
                  disabled={updatesLoading}
                  className="inline-flex items-center gap-1 text-xs font-bold text-sky-600 dark:text-sky-300"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${updatesLoading ? 'animate-spin' : ''}`} /> Refresh
                </button>
              </div>
              {updatesLastSynced && (
                <p className="text-[11px] opacity-65">Last discovery check: {new Date(updatesLastSynced).toLocaleString()}</p>
              )}

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {liveUpdates.map((u) => (
                  <div key={u.id} className={`p-4 rounded-2xl border ${cardSurface}`}>
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <span className={`text-[10px] font-bold px-2 py-0.5 rounded-md ${isDarkMode ? 'bg-sky-500/20 text-sky-200' : 'bg-sky-50 text-sky-700'}`}>
                        {u.category}
                      </span>
                      <span className={`text-[10px] font-bold px-2 py-0.5 rounded-md ${u.verifiedByAdmin ? 'bg-sky-600 text-white' : 'bg-amber-100 text-amber-800'}`}>
                        {u.verifiedByAdmin ? 'Admin Verified' : u.implementationStatus}
                      </span>
                    </div>
                    <h4 className="font-extrabold text-sm mt-2">{u.title}</h4>
                    <p className="text-xs opacity-80 mt-1 leading-relaxed">{u.summary}</p>
                    <div className="mt-2.5 flex items-center justify-between text-[11px] opacity-75">
                      <span>{u.authority} · {u.publishedDate}</span>
                      {u.officialUrl && isSafeGovUrl(u.officialUrl) && (
                        <button
                          onClick={() => openExternal(u.officialUrl!, u.title)}
                          className="font-bold text-sky-600 dark:text-sky-300 inline-flex items-center gap-1"
                        >
                          Source <ExternalLink className="w-3 h-3" />
                        </button>
                      )}
                    </div>
                  </div>
                ))}

                {/* Always include bundled verified alerts */}
                {VERIFIED_GOVERNMENT_ALERTS.map((a) => (
                  <div key={a.id} className={`p-4 rounded-2xl border ${cardSurface}`}>
                    <div className="flex items-center justify-between gap-2">
                      <span className={`text-[10px] font-bold px-2 py-0.5 rounded-md ${isDarkMode ? 'bg-cyan-500/20 text-cyan-200' : 'bg-cyan-50 text-cyan-800'}`}>
                        {a.badge}
                      </span>
                      <span className="text-[10px] opacity-60">Archive Ref</span>
                    </div>
                    <h4 className="font-bold text-sm mt-2">{a.title}</h4>
                    <p className="text-xs opacity-75 mt-1 leading-relaxed">{a.description}</p>
                    <div className="mt-2.5 flex items-center justify-between text-[11px] opacity-75">
                      <span>{a.authority}</span>
                      <button
                        onClick={() => openExternal(a.officialNoticeUrl, a.title)}
                        className="font-bold text-sky-600 dark:text-sky-300 inline-flex items-center gap-1"
                      >
                        Portal <ExternalLink className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Newly launched schemes */}
            <div>
              <h3 className="font-extrabold text-base mb-2.5">Newly Announced / Transitioning Schemes</h3>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                {filteredSchemesForSection.map(renderSchemeCard)}
              </div>
            </div>
          </div>
        )}

        {/* DEADLINES */}
        {activeSection === 'deadlines' && (
          <div className="space-y-4">
            {deadlines.length > 0 && (
              <div className={`p-4 rounded-2xl border ${cardSurface}`}>
                <h3 className="font-extrabold text-sm mb-2.5 flex items-center gap-2">
                  <Bell className="w-4 h-4 text-sky-500" /> Your Saved Deadline Reminders
                </h3>
                <div className="space-y-2">
                  {deadlines.map((d) => (
                    <div
                      key={d.schemeId}
                      className={`p-3 rounded-xl border flex items-center justify-between gap-2 text-xs ${
                        isDarkMode ? 'bg-slate-900/60 border-sky-500/20' : 'bg-sky-50/70 border-sky-100'
                      }`}
                    >
                      <div className="min-w-0">
                        <p className="font-bold truncate">{d.schemeName}</p>
                        <p className="opacity-75 text-[11px]">Window: {d.closingDate}</p>
                      </div>
                      <button
                        onClick={() => {
                          const next = deadlines.filter((x) => x.schemeId !== d.schemeId);
                          setDeadlines(next);
                          saveDeadlineReminders(next);
                        }}
                        className="p-1.5 opacity-60 hover:opacity-100 hover:text-rose-500"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              {filteredSchemesForSection.map(renderSchemeCard)}
            </div>
          </div>
        )}

        {/* MY APPLICATIONS (local tracker) */}
        {activeSection === 'my-apps' && (
          <div className="space-y-4">
            <div className={`p-4 rounded-2xl border flex items-center justify-between gap-3 flex-wrap ${cardSurface}`}>
              <div>
                <h3 className="font-extrabold text-sm">Personal Application Reference Tracker</h3>
                <p className="text-xs opacity-75 mt-0.5">
                  Save application reference numbers privately on your device to check status on official portals later.
                </p>
              </div>
              <button
                onClick={() => setIsAddAppOpen(true)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-extrabold bg-gradient-to-r from-sky-500 to-cyan-500 text-white"
              >
                <Plus className="w-4 h-4" /> Track Application
              </button>
            </div>

            {savedApplications.length === 0 ? (
              <div className={`p-8 rounded-2xl border text-center text-xs opacity-75 ${cardSurface}`}>
                No saved application references yet. Click “Track Application” to record an official reference number.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {savedApplications.map((app) => (
                  <div key={app.id} className={`p-4 rounded-2xl border flex flex-col gap-2 ${cardSurface}`}>
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="font-extrabold text-sm">{app.serviceName}</p>
                        <p className="text-xs font-mono text-sky-600 dark:text-sky-300">{app.referenceNumber}</p>
                      </div>
                      <button
                        onClick={() => setSavedApplications((p) => p.filter((x) => x.id !== app.id))}
                        className="p-1.5 opacity-50 hover:opacity-100 hover:text-rose-500"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                    <div className="flex items-center gap-2 text-[11px] opacity-80">
                      <Clock className="w-3.5 h-3.5" /> Applied: {app.appliedDate} · Status: <strong>{app.status}</strong>
                    </div>
                    {app.notes && <p className="text-xs opacity-75">{app.notes}</p>}
                    {isSafeGovUrl(app.officialPortal) && (
                      <button
                        onClick={() => openExternal(app.statusUrl || app.officialPortal, app.serviceName)}
                        className="self-start inline-flex items-center gap-1 text-xs font-bold text-sky-600 dark:text-sky-300 mt-1"
                      >
                        Check Status on Official Portal <ExternalLink className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* ELECTRICITY (WBSEDCL VIDYUT SAHAYOGI & LOCAL CCCs) */}
        {activeSection === 'electricity' && (
          <div className="space-y-4">
            <div className={`p-4 rounded-2xl border space-y-3 ${cardSurface}`}>
              <div className="flex items-start justify-between gap-2 flex-wrap">
                <div>
                  <h3 className="font-extrabold text-sm flex items-center gap-2">
                    <Zap className="w-4 h-4 text-sky-500" /> Electricity & Utilities (WBSEDCL Vidyut Sahayogi)
                  </h3>
                  <p className="text-xs opacity-80 mt-1">
                    Pay electricity bills, submit outage/meter complaints, or apply for new connections exclusively via official WBSEDCL portals. MYJPG does not invent outage restoration times.
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                {[
                  { label: 'Pay Electricity Bill', url: 'https://www.wbsedcl.in/irj/go/km/docs/internet/new_website/Home.html' },
                  { label: 'Outage / Meter Complaint', url: 'https://www.wbsedcl.in' },
                  { label: 'New Connection Portal', url: 'https://www.wbsedcl.in' }
                ].map((act) => (
                  <button
                    key={act.label}
                    onClick={() => openExternal(act.url, act.label)}
                    className="min-h-[40px] px-3.5 py-2 rounded-xl text-xs font-bold bg-gradient-to-r from-sky-500 to-cyan-500 text-white inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <span>{act.label}</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {[...electricityOffices]
                .map((off) => {
                  const dist =
                    typeof off.lat === 'number' && typeof off.lng === 'number'
                      ? calculateHaversineDistance(location.lat, location.lng, off.lat, off.lng)
                      : null;
                  return { off, dist };
                })
                .sort((a, b) => (a.dist ?? 999) - (b.dist ?? 999))
                .map(({ off, dist }) => (
                  <div key={off.id} className={`p-4 rounded-2xl border space-y-2 ${cardSurface}`}>
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-extrabold text-sky-600 dark:text-sky-300">{off.name}</span>
                      {dist !== null && <span className="opacity-70">{formatDistanceString(dist)}</span>}
                    </div>
                    <p className="text-xs opacity-80">{off.address}</p>
                    <p className="text-[11px] opacity-70">Office & Locality: {off.officeType} · {off.locality}</p>
                    <div className="flex flex-wrap gap-2 pt-1">
                      {off.phone && (
                        <button
                          onClick={() => openResidentContact(`tel:${off.phone!.replace(/\s+/g, '')}`)}
                          className="min-h-[38px] px-3 py-1.5 rounded-xl bg-sky-50 dark:bg-sky-950/60 text-sky-700 dark:text-sky-300 text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Phone className="w-3.5 h-3.5" /> {off.phone}
                        </button>
                      )}
                      {typeof off.lat === 'number' && typeof off.lng === 'number' && (
                        <button
                          onClick={() =>
                            navigate('maps-explorer', {
                              viewMode: 'map',
                              autoRoute: true,
                              targetPlace: {
                                id: off.id,
                                name: off.name,
                                category: 'Government & Utilities',
                                formattedAddress: off.address,
                                lat: off.lat,
                                lng: off.lng
                              }
                            })
                          }
                          className="min-h-[38px] px-3 py-1.5 rounded-xl border border-sky-200 dark:border-sky-800/50 text-xs font-bold text-sky-700 dark:text-sky-300 inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Navigation className="w-3.5 h-3.5" /> Directions
                        </button>
                      )}
                    </div>
                  </div>
                ))}
            </div>
          </div>
        )}

        {/* BANGLA SAHAYATA KENDRA (BSK) FINDER */}
        {activeSection === 'bsk' && (
          <div className="space-y-4">
            <div className={`p-4 rounded-2xl border flex items-center justify-between gap-3 flex-wrap ${cardSurface}`}>
              <div>
                <h3 className="font-extrabold text-sm flex items-center gap-2">
                  <Building2 className="w-4 h-4 text-sky-500" /> Bangla Sahayata Kendra (BSK) Finder
                </h3>
                <p className="text-xs opacity-75 mt-0.5">
                  Free citizen service facilitation counters across Jalpaiguri sorted by distance from your location.
                </p>
              </div>
              <button
                onClick={() => openExternal('https://bsk.wb.gov.in/', 'BSK Official Portal')}
                className="min-h-[40px] px-3.5 py-2 rounded-xl bg-gradient-to-r from-sky-500 to-cyan-500 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                BSK Portal <ExternalLink className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {[...bskCentres]
                .filter((b) => !q || `${b.name} ${b.locality} ${b.blockOrMunicipality} ${b.servicesAvailable.join(' ')}`.toLowerCase().includes(q))
                .map((b) => {
                  const dist =
                    typeof b.lat === 'number' && typeof b.lng === 'number'
                      ? calculateHaversineDistance(location.lat, location.lng, b.lat, b.lng)
                      : null;
                  return { b, dist };
                })
                .sort((a, b) => (a.dist ?? 999) - (b.dist ?? 999))
                .map(({ b, dist }) => (
                  <div key={b.id} className={`p-4 rounded-2xl border space-y-2 ${cardSurface}`}>
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-extrabold text-sky-700 dark:text-sky-300">{b.name}</span>
                      {dist !== null && <span className="font-semibold opacity-75">{formatDistanceString(dist)}</span>}
                    </div>
                    <p className="text-xs opacity-80 flex items-center gap-1">
                      <MapPin className="w-3.5 h-3.5 shrink-0" /> {b.address}
                    </p>
                    <p className="text-[11px] opacity-75">
                      Services: {b.servicesAvailable.join(' · ')}
                    </p>
                    <div className="pt-1 flex items-center justify-between text-[11px]">
                      <span className="opacity-65">{b.openingHours || 'Mon–Fri 10 AM – 5 PM'}</span>
                      {typeof b.lat === 'number' && typeof b.lng === 'number' && (
                        <button
                          onClick={() =>
                            navigate('maps-explorer', {
                              viewMode: 'map',
                              autoRoute: true,
                              targetPlace: {
                                id: b.id,
                                name: b.name,
                                category: 'Bangla Sahayata Kendra',
                                formattedAddress: b.address,
                                lat: b.lat,
                                lng: b.lng
                              }
                            })
                          }
                          className="font-bold text-sky-600 dark:text-sky-300 inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Navigation className="w-3.5 h-3.5" /> Directions
                        </button>
                      )}
                    </div>
                  </div>
                ))}
            </div>
          </div>
        )}

        {/* GENERIC SCHEME + SERVICE SECTIONS */}
        {!['overview', 'eligibility', 'scholarships', 'loans', 'documents', 'websites', 'newly-launched', 'deadlines', 'my-apps', 'electricity', 'bsk'].includes(activeSection) && (
          <div className="space-y-5">
            {activeSection === 'municipal' && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div className={`p-4 rounded-2xl border space-y-2 ${cardSurface}`}>
                  <h4 className="font-extrabold text-sm text-sky-700 dark:text-sky-300">
                    Official Jalpaiguri Municipality / WB UDMA Services
                  </h4>
                  <p className="text-xs opacity-80">
                    Birth & death certificates, holding property tax, mutation, trade licences, and building plans are processed only on official municipal/state portals.
                  </p>
                  <div className="flex flex-wrap gap-2 pt-1">
                    <button
                      onClick={() => openExternal('https://jalpaigurimunicipality.org', 'Jalpaiguri Municipality')}
                      className="min-h-[38px] px-3 py-1.5 rounded-xl bg-sky-600 text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                    >
                      Municipality Portal <ExternalLink className="w-3.5 h-3.5" />
                    </button>
                    <button
                      onClick={() => openExternal('https://udma.wb.gov.in', 'WB UDMA Services')}
                      className="min-h-[38px] px-3 py-1.5 rounded-xl border border-sky-300 dark:border-sky-700 text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                    >
                      WB UDMA Portal <ExternalLink className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
                <div className={`p-4 rounded-2xl border space-y-2 ${cardSurface}`}>
                  <h4 className="font-extrabold text-sm text-amber-700 dark:text-amber-300">
                    Internal MYJPG Civic Issue Report
                  </h4>
                  <p className="text-xs opacity-80">
                    Use MYJPG community reporting to flag local garbage pileups, broken street lights, waterlogging, or road damage inside your ward. This is an internal MYJPG tracker, not a statutory municipal ticket.
                  </p>
                  <button
                    onClick={() => navigate('report-problem')}
                    className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-amber-600 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <AlertTriangle className="w-3.5 h-3.5" /> Open MYJPG Civic Report
                  </button>
                </div>
              </div>
            )}

            {activeSection === 'food-ration' && (
              <div className={`p-4 rounded-2xl border space-y-2.5 ${cardSurface}`}>
                <div className="flex items-start justify-between gap-2 flex-wrap">
                  <div>
                    <h4 className="font-extrabold text-sm text-sky-700 dark:text-sky-300">
                      Ration & Food (Aamar Ration / WB Food & Supplies)
                    </h4>
                    <p className="text-xs opacity-80 mt-1">
                      Check fair-price shop (FPS) dealer locator, card entitlements (AAY, PHH, SPHH, RKSY-I, RKSY-II), member correction, Aadhaar linking, and application tracking on official portals. Never enter Aadhaar, PAN, or govt OTPs inside MYJPG.
                    </p>
                  </div>
                  <button
                    onClick={() => openExternal('https://food.wb.gov.in', 'WB Food & Supplies Portal')}
                    className="min-h-[40px] px-3.5 py-2 rounded-xl bg-gradient-to-r from-sky-500 to-cyan-500 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    Open Food Portal & FPS Locator <ExternalLink className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            )}
            {filteredSchemesForSection.length > 0 && (
              <div>
                <h3 className="font-extrabold text-base mb-2.5">
                  Schemes & Benefits ({filteredSchemesForSection.length})
                </h3>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                  {filteredSchemesForSection.map(renderSchemeCard)}
                </div>
              </div>
            )}

            {filteredServicesForSection.length > 0 && (
              <div>
                <h3 className="font-extrabold text-base mb-2.5">
                  Verified Services & Portals ({filteredServicesForSection.length})
                </h3>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                  {filteredServicesForSection.map(renderServiceCard)}
                </div>
              </div>
            )}

            {filteredSchemesForSection.length === 0 && filteredServicesForSection.length === 0 && (
              <div className={`p-8 rounded-2xl border text-center ${cardSurface}`}>
                <p className="font-bold text-sm">
                  {activeSection === 'saved'
                    ? 'You have not saved any schemes yet.'
                    : 'No matching verified entries found for this filter.'}
                </p>
                <p className="text-xs opacity-70 mt-1">
                  Try clearing your search or switching to All Schemes / All Services.
                </p>
              </div>
            )}
          </div>
        )}
      </main>

      {/* Modals */}
      <SchemeDetailModal
        scheme={selectedScheme}
        isDarkMode={isDarkMode}
        isSaved={Boolean(selectedScheme && savedSchemeIds.includes(selectedScheme.id))}
        checkedDocs={selectedScheme ? docChecklists[selectedScheme.id] || [] : []}
        onToggleDoc={(sid, dk) => void toggleChecklistDoc(sid, dk)}
        onToggleSave={(sid) => void toggleSaveScheme(sid)}
        onClose={() => setSelectedScheme(null)}
        onOpenExternal={openExternal}
        onOpenDocumentGuide={(g) => setSelectedDocGuide(g)}
        onCheckEligibility={(s) => {
          setSelectedScheme(null);
          setFocusEligibilityScheme(s);
          setActiveSection('eligibility');
        }}
        onSetReminder={(s) => void handleSetReminder(s)}
        onReportIssue={(s) => setReportTarget({ type: 'scheme', id: s.id, name: s.name })}
      />

      <DocumentGuideModal
        guide={selectedDocGuide}
        isDarkMode={isDarkMode}
        onClose={() => setSelectedDocGuide(null)}
        onOpenExternal={openExternal}
      />

      {/* Safe Redirect Confirmation Modal */}
      {redirectModal && (
        <div className="fixed inset-0 z-[130] flex items-center justify-center p-4 bg-slate-950/65 backdrop-blur-sm">
          <div className={`w-full max-w-md rounded-3xl p-5 border shadow-2xl ${isDarkMode ? 'bg-[#0b1930] border-sky-500/30 text-slate-100' : 'bg-white border-sky-200 text-slate-900'}`}>
            <div className="flex items-center gap-2 text-sky-600 dark:text-sky-300 font-extrabold text-sm">
              <ShieldCheck className="w-5 h-5" /> Leaving MYJPG for Official Portal
            </div>
            <p className="text-xs opacity-85 mt-2 leading-relaxed">
              You are opening <strong>{redirectModal.label}</strong> on the verified domain:
            </p>
            <p className={`mt-2 px-3 py-2 rounded-xl text-xs font-mono font-bold border ${isDarkMode ? 'bg-slate-900 border-sky-500/25 text-sky-300' : 'bg-sky-50 border-sky-200 text-sky-800'}`}>
              {redirectModal.domain}
            </p>
            <p className="text-[11px] opacity-70 mt-2">
              Never pay unauthorized agents or share OTPs with strangers. MYJPG does not submit forms on your behalf.
            </p>
            <div className="mt-4 flex items-center justify-end gap-2">
              <button
                onClick={() => setRedirectModal(null)}
                className={`px-4 py-2 rounded-xl text-xs font-bold border ${isDarkMode ? 'border-slate-700 text-slate-300' : 'border-sky-200 text-slate-700'}`}
              >
                Cancel
              </button>
              <a
                href={redirectModal.url}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => setRedirectModal(null)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-extrabold bg-gradient-to-r from-sky-500 to-cyan-500 text-white"
              >
                Continue to Portal <ExternalLink className="w-3.5 h-3.5" />
              </a>
            </div>
          </div>
        </div>
      )}

      {/* Report Issue Modal */}
      {reportTarget && (
        <div className="fixed inset-0 z-[130] flex items-center justify-center p-4 bg-slate-950/65 backdrop-blur-sm">
          <div className={`w-full max-w-md rounded-3xl p-5 border shadow-2xl ${isDarkMode ? 'bg-[#0b1930] border-sky-500/30 text-slate-100' : 'bg-white border-sky-200 text-slate-900'}`}>
            <div className="flex items-center justify-between">
              <h3 className="font-extrabold text-sm flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-amber-500" /> Report Incorrect Info
              </h3>
              <button onClick={() => setReportTarget(null)}><X className="w-4 h-4" /></button>
            </div>
            <p className="text-xs opacity-75 mt-1">{reportTarget.name}</p>
            <select
              value={reportReason}
              onChange={(e) => setReportReason(e.target.value)}
              className={`w-full mt-3 px-3 py-2 rounded-xl text-xs border ${isDarkMode ? 'bg-slate-900 border-sky-500/25' : 'bg-sky-50 border-sky-200'}`}
            >
              <option>Outdated information / deadline</option>
              <option>Broken or wrong official link</option>
              <option>Eligibility / amount correction</option>
              <option>Discontinued or replaced scheme</option>
            </select>
            <textarea
              rows={3}
              value={reportDetails}
              onChange={(e) => setReportDetails(e.target.value)}
              placeholder="Share official source or what needs correction..."
              className={`w-full mt-2.5 px-3 py-2 rounded-xl text-xs border ${isDarkMode ? 'bg-slate-900 border-sky-500/25' : 'bg-white border-sky-200'}`}
            />
            <div className="mt-3 flex justify-end gap-2">
              <button onClick={() => setReportTarget(null)} className="px-4 py-2 rounded-xl text-xs font-bold opacity-75">Cancel</button>
              <button
                disabled={reportSending}
                onClick={() => void submitReport()}
                className="px-4 py-2 rounded-xl text-xs font-extrabold bg-amber-500 text-white"
              >
                {reportSending ? 'Submitting...' : 'Submit Report'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Add Application Modal */}
      {isAddAppOpen && (
        <div className="fixed inset-0 z-[130] flex items-center justify-center p-4 bg-slate-950/65 backdrop-blur-sm">
          <form
            onSubmit={handleAddApplication}
            className={`w-full max-w-md rounded-3xl p-5 border shadow-2xl space-y-3 ${isDarkMode ? 'bg-[#0b1930] border-sky-500/30 text-slate-100' : 'bg-white border-sky-200 text-slate-900'}`}
          >
            <div className="flex items-center justify-between">
              <h3 className="font-extrabold text-sm">Track Official Application Reference</h3>
              <button type="button" onClick={() => setIsAddAppOpen(false)}><X className="w-4 h-4" /></button>
            </div>
            <input
              required
              placeholder="Scheme / Service Name"
              value={newAppName}
              onChange={(e) => setNewAppName(e.target.value)}
              className={`w-full px-3 py-2 rounded-xl text-xs border ${isDarkMode ? 'bg-slate-900 border-sky-500/25' : 'bg-white border-sky-200'}`}
            />
            <input
              required
              placeholder="Reference / AIN / Application Number"
              value={newAppRef}
              onChange={(e) => setNewAppRef(e.target.value)}
              className={`w-full px-3 py-2 rounded-xl text-xs border ${isDarkMode ? 'bg-slate-900 border-sky-500/25' : 'bg-white border-sky-200'}`}
            />
            <div className="grid grid-cols-2 gap-2">
              <input
                type="date"
                value={newAppDate}
                onChange={(e) => setNewAppDate(e.target.value)}
                className={`w-full px-3 py-2 rounded-xl text-xs border ${isDarkMode ? 'bg-slate-900 border-sky-500/25' : 'bg-white border-sky-200'}`}
              />
              <select
                value={newAppStatus}
                onChange={(e) => setNewAppStatus(e.target.value as any)}
                className={`w-full px-3 py-2 rounded-xl text-xs border ${isDarkMode ? 'bg-slate-900 border-sky-500/25' : 'bg-white border-sky-200'}`}
              >
                <option value="Submitted">Submitted</option>
                <option value="Under Review">Under Review</option>
                <option value="Action Needed">Action Needed</option>
                <option value="Approved">Approved</option>
                <option value="Rejected">Rejected</option>
              </select>
            </div>
            <input
              placeholder="Official Portal URL"
              value={newAppPortal}
              onChange={(e) => setNewAppPortal(e.target.value)}
              className={`w-full px-3 py-2 rounded-xl text-xs border ${isDarkMode ? 'bg-slate-900 border-sky-500/25' : 'bg-white border-sky-200'}`}
            />
            <textarea
              rows={2}
              placeholder="Notes (optional — never enter passwords or OTPs)"
              value={newAppNotes}
              onChange={(e) => setNewAppNotes(e.target.value)}
              className={`w-full px-3 py-2 rounded-xl text-xs border ${isDarkMode ? 'bg-slate-900 border-sky-500/25' : 'bg-white border-sky-200'}`}
            />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setIsAddAppOpen(false)} className="px-4 py-2 rounded-xl text-xs font-bold opacity-75">Cancel</button>
              <button type="submit" className="px-4 py-2 rounded-xl text-xs font-extrabold bg-gradient-to-r from-sky-500 to-cyan-500 text-white">Save Locally</button>
            </div>
          </form>
        </div>
      )}

      {/* Subtle Toast */}
      {toastMsg && (
        <div className="fixed bottom-20 left-1/2 -translate-x-1/2 z-[140] px-4 py-2 rounded-full bg-slate-900 text-white text-xs font-bold shadow-xl border border-sky-400/30">
          {toastMsg}
        </div>
      )}
    </div>
  );
};
