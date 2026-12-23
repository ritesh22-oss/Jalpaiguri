import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  ArrowLeft,
  Search,
  Briefcase,
  MapPin,
  Clock,
  Building,
  CheckCircle2,
  Phone,
  Mail,
  Send,
  Bookmark,
  FileText,
  UserCheck,
  PlusCircle,
  Map as MapIcon,
  List,
  ChevronRight,
  ChevronDown,
  ShieldCheck,
  Upload,
  X,
  AlertCircle,
  Bell,
  SlidersHorizontal,
  Share2,
  Navigation,
  Flag,
  PauseCircle,
  PlayCircle,
  Ban,
  Calendar,
  Eye,
  RotateCcw,
  Loader2,
  Award,
  Users
} from 'lucide-react';
import {
  AdvancedMarker,
  Map as GoogleMapCanvas,
  Pin,
  useMap
} from '@vis.gl/react-google-maps';
import { useNav } from '../../context/NavigationContext';
import { useApp } from '../../context/AppContext';
import { useAuth } from '../../context/AuthContext';
import { useLocation } from '../../context/LocationContext';
import { useTheme } from '../../context/ThemeContext';
import { useLanguage } from '../../context/LanguageContext';
import { db } from '../../lib/firebase';
import {
  collection,
  doc,
  onSnapshot,
  setDoc,
  updateDoc,
  deleteDoc,
  serverTimestamp,
  query,
  where
} from '../../lib/firestore';
import {
  isActiveDeveloperTestSession,
  isDeveloperTestMode
} from '../../lib/developerTestMode';
import {
  JOB_CATEGORIES,
  EMPLOYMENT_TYPES,
  WORK_MODES,
  SALARY_PERIODS,
  ApplicationStatus
} from '../../types/jobs';
import {
  JALPAIGURI_LOCALITIES,
  calculateHaversineDistance,
  formatDistanceString,
  validateServiceArea
} from '../../data/jalpaiguriLocalities';
import {
  encodeGeohash,
  validateResumeFile,
  fileToDataUrl
} from '../../utils/geohash';
import {
  DEFAULT_GOOGLE_MAP_ID,
  GMP_SOLUTION_CHANNEL,
  JALPAIGURI_CORE_CENTER,
  MyJpgMapsProvider,
  useGoogleMapsApiKey
} from '../../utils/googleMapsHelpers';

type JobsTab = 'explore' | 'saved' | 'applications' | 'recruiter';
type SortOption = 'newest' | 'nearest' | 'salary_high';

const SANDBOX_STORAGE_KEY = 'myjpg_jobs_sandbox_v1';

interface SandboxJobsState {
  jobs: any[];
  applications: any[];
  savedJobIds: string[];
  reports: any[];
}

function loadSandboxState(): SandboxJobsState {
  try {
    const raw = localStorage.getItem(SANDBOX_STORAGE_KEY);
    if (!raw) return { jobs: [], applications: [], savedJobIds: [], reports: [] };
    const parsed = JSON.parse(raw);
    return {
      jobs: Array.isArray(parsed?.jobs) ? parsed.jobs : [],
      applications: Array.isArray(parsed?.applications) ? parsed.applications : [],
      savedJobIds: Array.isArray(parsed?.savedJobIds) ? parsed.savedJobIds : [],
      reports: Array.isArray(parsed?.reports) ? parsed.reports : []
    };
  } catch {
    return { jobs: [], applications: [], savedJobIds: [], reports: [] };
  }
}

function saveSandboxState(state: SandboxJobsState): void {
  try {
    localStorage.setItem(SANDBOX_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota issues
  }
}

function toTimestampMs(val: any): number {
  if (!val) return 0;
  if (typeof val === 'number') return val;
  if (typeof val?.toDate === 'function') {
    const d = val.toDate();
    return Number.isNaN(d.getTime()) ? 0 : d.getTime();
  }
  if (typeof val?.seconds === 'number') return val.seconds * 1000;
  const parsed = Date.parse(String(val));
  return Number.isFinite(parsed) ? parsed : 0;
}

function formatRelativeTime(val: any): string {
  const ms = toTimestampMs(val);
  if (!ms) return 'Recently';
  const diffSec = Math.max(0, Math.floor((Date.now() - ms) / 1000));
  if (diffSec < 60) return 'Just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDays = Math.floor(diffHr / 24);
  if (diffDays < 30) return `${diffDays}d ago`;
  return new Date(ms).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
}

function getJobCoordinates(job: any): { lat: number; lng: number } {
  if (
    typeof job?.lat === 'number' &&
    typeof job?.lng === 'number' &&
    Number.isFinite(job.lat) &&
    Number.isFinite(job.lng) &&
    Math.abs(job.lat) > 1 &&
    Math.abs(job.lng) > 1
  ) {
    return { lat: job.lat, lng: job.lng };
  }
  const text = `${job?.locality || ''} ${job?.location || ''} ${job?.workplaceAddress || ''}`.toLowerCase();
  const matched = JALPAIGURI_LOCALITIES.find(
    (loc) => text.includes(loc.name.toLowerCase()) || text.includes(loc.shortName.toLowerCase())
  );
  if (matched) return { lat: matched.lat, lng: matched.lng };
  return JALPAIGURI_CORE_CENTER;
}

function statusBadgeClass(status: string): string {
  const s = (status || '').toLowerCase();
  if (s === 'selected' || s === 'approved' || s === 'active' || s === 'published') {
    return 'bg-sky-100 text-sky-800 dark:bg-sky-950/70 dark:text-sky-300 border-sky-200/70 dark:border-sky-800/50';
  }
  if (s === 'shortlisted' || s === 'interview scheduled') {
    return 'bg-blue-100 text-blue-800 dark:bg-blue-950/70 dark:text-blue-300 border-blue-200/70 dark:border-blue-800/50';
  }
  if (s === 'rejected' || s === 'closed' || s === 'withdrawn' || s === 'suspended') {
    return 'bg-rose-100 text-rose-800 dark:bg-rose-950/70 dark:text-rose-300 border-rose-200/70 dark:border-rose-800/50';
  }
  return 'bg-amber-100 text-amber-800 dark:bg-amber-950/70 dark:text-amber-300 border-amber-200/70 dark:border-amber-800/50';
}

const JobsMapBoundsFitter: React.FC<{
  jobs: Array<{ lat: number; lng: number }>;
  userLat: number;
  userLng: number;
}> = ({ jobs, userLat, userLng }) => {
  const map = useMap();
  useEffect(() => {
    if (!map || typeof google === 'undefined' || !google.maps?.LatLngBounds) return;
    if (jobs.length === 0) {
      map.panTo({ lat: userLat, lng: userLng });
      map.setZoom(13);
      return;
    }
    const bounds = new google.maps.LatLngBounds();
    bounds.extend({ lat: userLat, lng: userLng });
    jobs.forEach((j) => bounds.extend({ lat: j.lat, lng: j.lng }));
    map.fitBounds(bounds, { top: 44, right: 44, bottom: 44, left: 44 });
  }, [map, jobs, userLat, userLng]);
  return null;
};

export const JobsView: React.FC = () => {
  const { currentView, goBack, navigate, params } = useNav();
  const { firebaseUser, user: userProfile } = useAuth();
  const { jobs: appJobs, notifications } = useApp();
  const unreadNotificationsCount = notifications.filter((n) => !n.read).length;
  const { location, setIsLocationSelectorOpen } = useLocation();
  const { isDarkMode } = useTheme();
  const { isBengali } = useLanguage();
  const { apiKey: mapsApiKey, isLoading: isMapsKeyLoading } = useGoogleMapsApiKey();

  const isSandbox = isDeveloperTestMode() || isActiveDeveloperTestSession();

  const resolveInitialTab = (): JobsTab => {
    if (currentView === 'saved-jobs' || params?.tab === 'saved') return 'saved';
    if (currentView === 'my-applications' || params?.tab === 'applications') return 'applications';
    if (currentView === 'employer-dashboard' || params?.tab === 'recruiter') return 'recruiter';
    return 'explore';
  };

  const [activeTab, setActiveTab] = useState<JobsTab>(resolveInitialTab);
  const [viewMode, setViewMode] = useState<'list' | 'map'>(params?.viewMode === 'map' ? 'map' : 'list');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [selectedEmploymentType, setSelectedEmploymentType] = useState('All');
  const [selectedWorkMode, setSelectedWorkMode] = useState('All');
  const [distanceKmFilter, setDistanceKmFilter] = useState<number>(0); // 0 = Any
  const [verifiedOnly, setVerifiedOnly] = useState(false);
  const [sortBy, setSortBy] = useState<SortOption>('newest');
  const [isFilterDrawerOpen, setIsFilterDrawerOpen] = useState(false);

  // Toast feedback (no window.alert)
  const [toast, setToast] = useState<{ kind: 'success' | 'error' | 'info'; message: string } | null>(null);
  const showToast = useCallback((kind: 'success' | 'error' | 'info', message: string) => {
    setToast({ kind, message });
    window.setTimeout(() => {
      setToast((prev) => (prev?.message === message ? null : prev));
    }, 3600);
  }, []);

  // Firestore & Sandbox data
  const [dbJobs, setDbJobs] = useState<any[]>([]);
  const [jobsLoading, setJobsLoading] = useState(true);
  const [jobsError, setJobsError] = useState<string | null>(null);
  const [myApplications, setMyApplications] = useState<any[]>([]);
  const [mySavedJobs, setMySavedJobs] = useState<string[]>([]);
  const [myPublishedJobs, setMyPublishedJobs] = useState<any[]>([]);
  const [employerApplications, setEmployerApplications] = useState<any[]>([]);
  const [sandboxState, setSandboxState] = useState<SandboxJobsState>(() =>
    isSandbox ? loadSandboxState() : { jobs: [], applications: [], savedJobIds: [], reports: [] }
  );

  // Modals
  const [isPublishWizardOpen, setIsPublishWizardOpen] = useState(
    currentView === 'post-job' || Boolean(params?.openPublish)
  );
  const [previewBeforePublish, setPreviewBeforePublish] = useState(false);
  const [selectedJobDetail, setSelectedJobDetail] = useState<any | null>(null);
  const [mapSelectedJob, setMapSelectedJob] = useState<any | null>(null);
  const [applyModalJob, setApplyModalJob] = useState<any | null>(null);
  const [reportModalJob, setReportModalJob] = useState<any | null>(null);
  const [reportForm, setReportForm] = useState({ reason: 'Misleading / Fake Job', details: '' });
  const [submittingReport, setSubmittingReport] = useState(false);

  // Interview scheduling modal inside Recruiter Dashboard
  const [interviewTargetApp, setInterviewTargetApp] = useState<any | null>(null);
  const [interviewForm, setInterviewForm] = useState({
    dateTime: '',
    mode: 'In-person' as 'In-person' | 'Phone' | 'Video Call',
    locationOrLink: '',
    note: ''
  });

  // Applicant Form
  const [applicantForm, setApplicantForm] = useState({
    fullName: '',
    email: '',
    phone: '',
    education: '',
    skills: '',
    experienceSummary: '',
    coverNote: ''
  });
  const [resumeFileMeta, setResumeFileMeta] = useState<{
    fileName: string;
    mimeType: string;
    sizeBytes: number;
    dataUrl: string;
  } | null>(null);
  const [resumeError, setResumeError] = useState<string | null>(null);
  const [applying, setApplying] = useState(false);

  // Publish Job Form
  const defaultLocality = useMemo(() => {
    const found = JALPAIGURI_LOCALITIES.find(
      (l) =>
        l.shortName.toLowerCase() === (location.locality || '').toLowerCase() ||
        l.name.toLowerCase() === (location.locality || '').toLowerCase()
    );
    return found || JALPAIGURI_LOCALITIES.find((l) => l.id === 'kadamtala') || JALPAIGURI_LOCALITIES[0];
  }, [location.locality]);

  const [publishForm, setPublishForm] = useState({
    title: '',
    companyName: '',
    category: 'Retail and sales',
    employmentType: 'Full-time',
    workMode: 'On-site',
    vacancies: 1,
    salaryMin: '',
    salaryMax: '',
    salaryPeriod: 'Monthly',
    salaryNegotiable: false,
    description: '',
    requirements: '',
    skills: '',
    workingHours: '9:30 AM - 6:30 PM',
    workingDays: 'Mon - Sat',
    benefits: '',
    locality: defaultLocality?.name || 'Kadamtala',
    workplaceAddress: '',
    lat: defaultLocality?.lat || JALPAIGURI_CORE_CENTER.lat,
    lng: defaultLocality?.lng || JALPAIGURI_CORE_CENTER.lng,
    hrName: '',
    hrEmail: '',
    hrPhone: '',
    deadline: new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10)
  });
  const [publishing, setPublishing] = useState(false);

  // Sync tab & modals on route change
  useEffect(() => {
    if (currentView === 'saved-jobs' || params?.tab === 'saved') setActiveTab('saved');
    else if (currentView === 'my-applications' || params?.tab === 'applications') setActiveTab('applications');
    else if (currentView === 'employer-dashboard' || params?.tab === 'recruiter') setActiveTab('recruiter');
    if (currentView === 'post-job' || params?.openPublish) setIsPublishWizardOpen(true);
    if (params?.viewMode === 'map') setViewMode('map');
  }, [currentView, params]);

  // Prefill user profile on auth load
  useEffect(() => {
    setApplicantForm((prev) => ({
      ...prev,
      fullName: prev.fullName || userProfile?.name || firebaseUser?.displayName || '',
      email: prev.email || firebaseUser?.email || '',
      phone: prev.phone || userProfile?.phone || ''
    }));
    setPublishForm((prev) => ({
      ...prev,
      hrName: prev.hrName || userProfile?.name || firebaseUser?.displayName || '',
      hrEmail: prev.hrEmail || firebaseUser?.email || '',
      hrPhone: prev.hrPhone || userProfile?.phone || ''
    }));
  }, [firebaseUser, userProfile]);

  // Real-time Firestore subscriptions (strictly separated from sandbox)
  useEffect(() => {
    setJobsLoading(true);
    setJobsError(null);

    const unsubJobs = onSnapshot(
      collection(db, 'jobs'),
      (snap) => {
        const list = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
        setDbJobs(list);
        setJobsLoading(false);
        setJobsError(null);
      },
      (err) => {
        console.warn('[JobsView] Failed to subscribe to jobs:', err);
        setJobsLoading(false);
        setJobsError(err?.message || 'Unable to load live vacancies right now.');
      }
    );

    if (!firebaseUser?.uid || isSandbox) {
      return () => {
        unsubJobs();
      };
    }

    const unsubMyApps = onSnapshot(
      query(collection(db, 'jobApplications'), where('applicantUid', '==', firebaseUser.uid)),
      (snap) => {
        const rows = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
        rows.sort((a: any, b: any) => toTimestampMs(b.createdAt) - toTimestampMs(a.createdAt));
        setMyApplications(rows);
      },
      (err) => {
        console.warn('[JobsView] Could not load user applications:', err?.message);
      }
    );

    const unsubSaved = onSnapshot(
      query(collection(db, 'savedJobs'), where('userId', '==', firebaseUser.uid)),
      (snap) => {
        setMySavedJobs(snap.docs.map((d) => String(d.data()?.jobId || '')).filter(Boolean));
      },
      (err) => {
        console.warn('[JobsView] Could not load saved jobs:', err?.message);
      }
    );

    const unsubMyJobs = onSnapshot(
      query(collection(db, 'jobs'), where('employerUid', '==', firebaseUser.uid)),
      (snap) => {
        const rows = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
        rows.sort((a: any, b: any) => toTimestampMs(b.createdAt) - toTimestampMs(a.createdAt));
        setMyPublishedJobs(rows);
      },
      (err) => {
        console.warn('[JobsView] Could not load employer jobs:', err?.message);
      }
    );

    const unsubEmpApps = onSnapshot(
      query(collection(db, 'jobApplications'), where('employerUid', '==', firebaseUser.uid)),
      (snap) => {
        const rows = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
        rows.sort((a: any, b: any) => toTimestampMs(b.createdAt) - toTimestampMs(a.createdAt));
        setEmployerApplications(rows);
      },
      (err) => {
        console.warn('[JobsView] Could not load employer applications:', err?.message);
      }
    );

    return () => {
      unsubJobs();
      unsubMyApps();
      unsubSaved();
      unsubMyJobs();
      unsubEmpApps();
    };
  }, [firebaseUser?.uid, isSandbox]);

  // Authorized backend notification helper
  const notifyJobsServer = useCallback(
    async (payload: Record<string, any>) => {
      if (isSandbox || !firebaseUser) return;
      try {
        const token = await firebaseUser.getIdToken();
        await fetch('/api/jobs/notify', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`
          },
          body: JSON.stringify(payload)
        });
      } catch {
        // Non-fatal; Firestore record is already persisted
      }
    },
    [firebaseUser, isSandbox]
  );

  // Merge active data according to environment
  const effectiveJobs = useMemo(() => {
    const mapObj: Record<string, any> = {};
    if (isSandbox) {
      sandboxState.jobs.forEach((j: any) => {
        if (j?.id) mapObj[j.id] = j;
      });
    } else {
      dbJobs.forEach((j: any) => {
        if (j?.id) mapObj[j.id] = j;
      });
      appJobs.forEach((j: any) => {
        if (j?.id && !mapObj[j.id]) mapObj[j.id] = j;
      });
    }
    return Object.values(mapObj);
  }, [dbJobs, appJobs, isSandbox, sandboxState.jobs]);

  const effectiveSavedIds = isSandbox ? sandboxState.savedJobIds : mySavedJobs;
  const effectiveMyApplications = isSandbox ? sandboxState.applications : myApplications;
  const effectiveMyPublishedJobs = isSandbox
    ? sandboxState.jobs
    : myPublishedJobs;
  const effectiveEmployerApplications = isSandbox
    ? sandboxState.applications
    : employerApplications;

  // Enrich jobs with Haversine distance from user location
  const enrichedJobs = useMemo(() => {
    const uLat = location?.lat ?? JALPAIGURI_CORE_CENTER.lat;
    const uLng = location?.lng ?? JALPAIGURI_CORE_CENTER.lng;
    return effectiveJobs.map((j: any) => {
      const coords = getJobCoordinates(j);
      const distanceKm = calculateHaversineDistance(uLat, uLng, coords.lat, coords.lng);
      return {
        ...j,
        _lat: coords.lat,
        _lng: coords.lng,
        _distanceKm: distanceKm,
        _distanceText: formatDistanceString(distanceKm)
      };
    });
  }, [effectiveJobs, location?.lat, location?.lng]);

  // Open deep-linked job detail if jobId param is supplied
  useEffect(() => {
    if (!params?.jobId || enrichedJobs.length === 0) return;
    const found = enrichedJobs.find((j: any) => j.id === params.jobId);
    if (found) {
      setSelectedJobDetail(found);
      if (currentView === 'job-apply') {
        setApplyModalJob(found);
      }
    } else {
      showToast('info', 'This job listing is no longer available — showing active alternatives.');
    }
  }, [params?.jobId, currentView, enrichedJobs]);

  // Filter & sort public active vacancies
  const filteredJobs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = enrichedJobs.filter((j: any) => {
      const statusLower = String(j.status || 'active').toLowerCase();
      const modLower = String(j.moderationStatus || '').toLowerCase();
      const isPublic =
        statusLower === 'active' &&
        (modLower === '' || modLower === 'approved');
      if (!isPublic) return false;

      if (q) {
        const hay = [
          j.title,
          j.companyName,
          j.company,
          j.locality,
          j.location,
          j.category,
          j.description,
          Array.isArray(j.skills) ? j.skills.join(' ') : j.skills
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }

      if (selectedCategory !== 'All' && j.category !== selectedCategory) return false;
      const empType = j.employmentType || j.jobType || j.type || '';
      if (selectedEmploymentType !== 'All' && empType !== selectedEmploymentType) return false;
      if (selectedWorkMode !== 'All' && (j.workMode || 'On-site') !== selectedWorkMode) return false;
      if (verifiedOnly && !j.employerVerified) return false;
      if (distanceKmFilter > 0 && j._distanceKm > distanceKmFilter) return false;

      return true;
    });

    list.sort((a: any, b: any) => {
      if (sortBy === 'nearest') return a._distanceKm - b._distanceKm;
      if (sortBy === 'salary_high') {
        const sa = Number(a.salaryMax || a.salaryMin || 0);
        const sb = Number(b.salaryMax || b.salaryMin || 0);
        return sb - sa;
      }
      return toTimestampMs(b.createdAt) - toTimestampMs(a.createdAt);
    });
    return list;
  }, [
    enrichedJobs,
    searchQuery,
    selectedCategory,
    selectedEmploymentType,
    selectedWorkMode,
    verifiedOnly,
    distanceKmFilter,
    sortBy
  ]);

  const activeFilterCount =
    (selectedCategory !== 'All' ? 1 : 0) +
    (selectedEmploymentType !== 'All' ? 1 : 0) +
    (selectedWorkMode !== 'All' ? 1 : 0) +
    (distanceKmFilter > 0 ? 1 : 0) +
    (verifiedOnly ? 1 : 0);

  const clearAllFilters = () => {
    setSearchQuery('');
    setSelectedCategory('All');
    setSelectedEmploymentType('All');
    setSelectedWorkMode('All');
    setDistanceKmFilter(0);
    setVerifiedOnly(false);
    setSortBy('newest');
  };

  const handleSelectLocalityForJob = (locName: string) => {
    const found = JALPAIGURI_LOCALITIES.find((l) => l.name === locName);
    setPublishForm((prev) => ({
      ...prev,
      locality: locName,
      lat: found?.lat ?? JALPAIGURI_CORE_CENTER.lat,
      lng: found?.lng ?? JALPAIGURI_CORE_CENTER.lng
    }));
  };

  const handlePublishJob = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUser && !isSandbox) {
      showToast('error', 'Please sign in to publish a job advertisement.');
      navigate('auth');
      return;
    }
    if (!publishForm.title.trim() || !publishForm.companyName.trim() || !publishForm.description.trim()) {
      showToast('error', 'Please fill in job title, company name, and description.');
      return;
    }

    const areaCheck = validateServiceArea(publishForm.lat, publishForm.lng);
    if (!areaCheck.isInside) {
      showToast('error', 'Selected workplace must be inside the supported Jalpaiguri service area.');
      return;
    }

    setPublishing(true);
    try {
      const jobId = `job_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      const minVal = publishForm.salaryMin ? Number(publishForm.salaryMin) : null;
      const maxVal = publishForm.salaryMax ? Number(publishForm.salaryMax) : null;
      const unit =
        publishForm.salaryPeriod === 'Monthly'
          ? '/mo'
          : publishForm.salaryPeriod === 'Weekly'
          ? '/wk'
          : publishForm.salaryPeriod === 'Daily'
          ? '/day'
          : publishForm.salaryPeriod === 'Hourly'
          ? '/hr'
          : '/project';
      const salaryText =
        minVal && maxVal
          ? `₹${minVal.toLocaleString('en-IN')} - ₹${maxVal.toLocaleString('en-IN')} ${unit}`
          : minVal
          ? `₹${minVal.toLocaleString('en-IN')}+ ${unit}`
          : maxVal
          ? `Up to ₹${maxVal.toLocaleString('en-IN')} ${unit}`
          : publishForm.salaryNegotiable
          ? 'Negotiable'
          : 'Disclosed on Interview';

      const skillsArr = publishForm.skills
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      const reqArr = publishForm.requirements
        .split('\n')
        .map((s) => s.trim())
        .filter(Boolean);
      const benefitsArr = publishForm.benefits
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);

      const newJobRecord: Record<string, any> = {
        id: jobId,
        employerUid: firebaseUser?.uid || 'sandbox_employer',
        employerContactPerson: publishForm.hrName.trim() || userProfile?.name || firebaseUser?.displayName || 'Recruiter',
        companyName: publishForm.companyName.trim(),
        company: publishForm.companyName.trim(),
        title: publishForm.title.trim(),
        category: publishForm.category,
        employmentType: publishForm.employmentType,
        jobType: publishForm.employmentType,
        type: publishForm.employmentType,
        workMode: publishForm.workMode,
        vacancies: Math.max(1, Number(publishForm.vacancies) || 1),
        description: publishForm.description.trim(),
        requirements: reqArr,
        skills: skillsArr,
        benefits: benefitsArr,
        workingHours: publishForm.workingHours.trim(),
        workingDays: publishForm.workingDays.trim(),
        salaryMin: minVal,
        salaryMax: maxVal,
        salaryPeriod: publishForm.salaryPeriod,
        salaryNegotiable: publishForm.salaryNegotiable,
        salary: salaryText,
        locality: publishForm.locality,
        workplaceAddress: publishForm.workplaceAddress.trim() || `${publishForm.locality}, Jalpaiguri`,
        location: `${publishForm.locality}, Jalpaiguri`,
        lat: publishForm.lat,
        lng: publishForm.lng,
        geohash: encodeGeohash(publishForm.lat, publishForm.lng, 7),
        hrName: publishForm.hrName.trim() || userProfile?.name || 'HR Desk',
        hrEmail: publishForm.hrEmail.trim() || firebaseUser?.email || '',
        hrPhone: publishForm.hrPhone.trim(),
        deadline: publishForm.deadline,
        status: 'active',
        moderationStatus: isSandbox ? 'approved' : 'pending',
        applicationCount: 0,
        employerVerified: false,
        environment: isSandbox ? 'sandbox' : 'production',
        createdAt: isSandbox ? new Date().toISOString() : serverTimestamp(),
        updatedAt: isSandbox ? new Date().toISOString() : serverTimestamp()
      };

      if (isSandbox) {
        const next: SandboxJobsState = {
          ...sandboxState,
          jobs: [newJobRecord, ...sandboxState.jobs]
        };
        setSandboxState(next);
        saveSandboxState(next);
        showToast('success', 'Sandbox test vacancy published locally (isolated from production).');
      } else {
        await setDoc(doc(db, 'jobs', jobId), newJobRecord);
        void notifyJobsServer({ eventType: 'JOB_PUBLISHED', jobId });
        showToast('success', 'Vacancy submitted! It is now Pending Admin Approval.');
      }

      setIsPublishWizardOpen(false);
      setPreviewBeforePublish(false);
      setActiveTab('recruiter');
      setPublishForm((prev) => ({
        ...prev,
        title: '',
        companyName: '',
        description: '',
        requirements: '',
        skills: '',
        benefits: '',
        salaryMin: '',
        salaryMax: '',
        vacancies: 1,
        workplaceAddress: ''
      }));
    } catch (err: any) {
      showToast('error', `Could not publish job: ${err?.message || 'Permission or network error.'}`);
    } finally {
      setPublishing(false);
    }
  };

  const handleResumeChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    setResumeError(null);
    if (!file) {
      setResumeFileMeta(null);
      return;
    }
    const validation = validateResumeFile(file);
    if (!validation.valid) {
      setResumeError(validation.error || 'Invalid resume file.');
      setResumeFileMeta(null);
      return;
    }
    try {
      const dataUrl = await fileToDataUrl(file);
      setResumeFileMeta({
        fileName: file.name,
        mimeType: file.type || 'application/pdf',
        sizeBytes: file.size,
        dataUrl
      });
    } catch {
      setResumeError('Failed to read the selected resume file.');
    }
  };

  const handleApplySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUser && !isSandbox) {
      showToast('error', 'Please sign in to apply for jobs.');
      navigate('auth');
      return;
    }
    if (!applyModalJob) return;

    const alreadyApplied = effectiveMyApplications.some(
      (a: any) => a.jobId === applyModalJob.id && a.status !== 'Withdrawn'
    );
    if (alreadyApplied) {
      showToast('info', 'You already have an active application for this position.');
      return;
    }

    setApplying(true);
    try {
      const appId = `app_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      const nowIso = new Date().toISOString();
      const appRecord: Record<string, any> = {
        id: appId,
        jobId: applyModalJob.id,
        jobTitle: applyModalJob.title,
        companyName: applyModalJob.companyName || applyModalJob.company || 'Local Employer',
        jobLocality: applyModalJob.locality || 'Jalpaiguri',
        employerUid: applyModalJob.employerUid || 'admin',
        applicantUid: firebaseUser?.uid || 'sandbox_applicant',
        applicantName: applicantForm.fullName.trim() || userProfile?.name || firebaseUser?.displayName || 'Applicant',
        applicantEmail: applicantForm.email.trim() || firebaseUser?.email || '',
        applicantPhone: applicantForm.phone.trim(),
        applicantLocality: location.locality || 'Jalpaiguri',
        education: applicantForm.education.trim(),
        skills: applicantForm.skills
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
        experienceSummary: applicantForm.experienceSummary.trim(),
        coverNote: applicantForm.coverNote.trim(),
        resume: resumeFileMeta
          ? {
              fileName: resumeFileMeta.fileName,
              mimeType: resumeFileMeta.mimeType,
              sizeBytes: resumeFileMeta.sizeBytes,
              uploadedAt: nowIso
            }
          : null,
        status: 'Submitted' as ApplicationStatus,
        timeline: [{ status: 'Submitted', timestamp: nowIso, actorRole: 'applicant' }],
        environment: isSandbox ? 'sandbox' : 'production',
        createdAt: isSandbox ? nowIso : serverTimestamp(),
        updatedAt: isSandbox ? nowIso : serverTimestamp()
      };

      if (isSandbox) {
        const next: SandboxJobsState = {
          ...sandboxState,
          applications: [appRecord, ...sandboxState.applications]
        };
        setSandboxState(next);
        saveSandboxState(next);
        showToast('success', 'Sandbox application saved locally (no real employer notified).');
      } else {
        await setDoc(doc(db, 'jobApplications', appId), appRecord);
        void notifyJobsServer({ eventType: 'APPLICATION_SUBMITTED', applicationId: appId });
        showToast('success', `Application sent for ${applyModalJob.title}!`);
      }

      setApplyModalJob(null);
      setResumeFileMeta(null);
      setActiveTab('applications');
    } catch (err: any) {
      showToast('error', `Application failed: ${err?.message || 'Permission or network error.'}`);
    } finally {
      setApplying(false);
    }
  };

  const handleWithdrawApplication = async (app: any) => {
    const nowIso = new Date().toISOString();
    const nextTimeline = [
      ...(Array.isArray(app.timeline) ? app.timeline : []),
      { status: 'Withdrawn', timestamp: nowIso, actorRole: 'applicant' }
    ];
    try {
      if (isSandbox) {
        const next: SandboxJobsState = {
          ...sandboxState,
          applications: sandboxState.applications.map((a) =>
            a.id === app.id ? { ...a, status: 'Withdrawn', timeline: nextTimeline, updatedAt: nowIso } : a
          )
        };
        setSandboxState(next);
        saveSandboxState(next);
      } else {
        await updateDoc(doc(db, 'jobApplications', app.id), {
          status: 'Withdrawn',
          timeline: nextTimeline,
          updatedAt: serverTimestamp()
        });
        void notifyJobsServer({ eventType: 'APPLICATION_WITHDRAWN', applicationId: app.id });
      }
      showToast('info', 'Application withdrawn.');
    } catch (err: any) {
      showToast('error', `Could not withdraw: ${err?.message || 'Unknown error'}`);
    }
  };

  const handleUpdateJobStatus = async (job: any, nextStatus: 'active' | 'paused' | 'closed') => {
    try {
      if (isSandbox) {
        const next: SandboxJobsState = {
          ...sandboxState,
          jobs: sandboxState.jobs.map((j) =>
            j.id === job.id ? { ...j, status: nextStatus, updatedAt: new Date().toISOString() } : j
          )
        };
        setSandboxState(next);
        saveSandboxState(next);
      } else {
        await updateDoc(doc(db, 'jobs', job.id), {
          status: nextStatus,
          updatedAt: serverTimestamp()
        });
      }
      showToast('success', `Vacancy status updated to ${nextStatus}.`);
    } catch (err: any) {
      showToast('error', `Could not update status: ${err?.message || 'Unknown error'}`);
    }
  };

  const handleUpdateApplicantStatus = async (
    app: any,
    nextStatus: ApplicationStatus,
    interviewDetails?: { dateTime: string; mode: 'In-person' | 'Phone' | 'Video Call'; locationOrLink: string; note?: string }
  ) => {
    const nowIso = new Date().toISOString();
    const nextTimeline = [
      ...(Array.isArray(app.timeline) ? app.timeline : []),
      { status: nextStatus, timestamp: nowIso, actorRole: 'employer', note: interviewDetails?.dateTime || undefined }
    ];
    try {
      if (isSandbox) {
        const next: SandboxJobsState = {
          ...sandboxState,
          applications: sandboxState.applications.map((a) =>
            a.id === app.id
              ? {
                  ...a,
                  status: nextStatus,
                  interviewDetails: interviewDetails || a.interviewDetails || null,
                  timeline: nextTimeline,
                  updatedAt: nowIso
                }
              : a
          )
        };
        setSandboxState(next);
        saveSandboxState(next);
      } else {
        await updateDoc(doc(db, 'jobApplications', app.id), {
          status: nextStatus,
          ...(interviewDetails ? { interviewDetails } : {}),
          timeline: nextTimeline,
          updatedAt: serverTimestamp()
        });
        void notifyJobsServer({
          eventType: 'APPLICATION_STATUS_UPDATED',
          applicationId: app.id,
          status: nextStatus,
          interviewDetails
        });
      }
      setInterviewTargetApp(null);
      showToast('success', `Candidate status updated to ${nextStatus}.`);
    } catch (err: any) {
      showToast('error', `Failed to update candidate status: ${err?.message || 'Unknown error'}`);
    }
  };

  const handleToggleSaveJob = async (job: any) => {
    if (!firebaseUser && !isSandbox) {
      showToast('info', 'Sign in to save jobs for later.');
      navigate('auth');
      return;
    }
    const jobId = typeof job === 'string' ? job : job.id;
    const isSaved = effectiveSavedIds.includes(jobId);

    if (isSandbox) {
      const nextSaved = isSaved
        ? sandboxState.savedJobIds.filter((id) => id !== jobId)
        : [...sandboxState.savedJobIds, jobId];
      const next: SandboxJobsState = { ...sandboxState, savedJobIds: nextSaved };
      setSandboxState(next);
      saveSandboxState(next);
      showToast('info', isSaved ? 'Removed from saved jobs.' : 'Job saved!');
      return;
    }

    const saveId = `saved_${firebaseUser!.uid}_${jobId}`;
    try {
      if (isSaved) {
        await deleteDoc(doc(db, 'savedJobs', saveId));
        showToast('info', 'Removed from saved jobs.');
      } else {
        await setDoc(doc(db, 'savedJobs', saveId), {
          id: saveId,
          userId: firebaseUser!.uid,
          jobId,
          jobTitle: job?.title || '',
          companyName: job?.companyName || job?.company || '',
          locality: job?.locality || 'Jalpaiguri',
          salary: job?.salary || '',
          createdAt: serverTimestamp()
        });
        showToast('success', 'Job saved to your bookmarks!');
      }
    } catch (err: any) {
      showToast('error', `Could not update saved job: ${err?.message || 'Permission error'}`);
    }
  };

  const handleReportJob = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reportModalJob) return;
    if (!firebaseUser && !isSandbox) {
      showToast('error', 'Please sign in to report a job listing.');
      navigate('auth');
      return;
    }
    setSubmittingReport(true);
    try {
      const reportId = `rep_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      const reportDoc = {
        id: reportId,
        jobId: reportModalJob.id,
        jobTitle: reportModalJob.title,
        companyName: reportModalJob.companyName || reportModalJob.company || '',
        employerUid: reportModalJob.employerUid || '',
        reporterUid: firebaseUser?.uid || 'sandbox_user',
        reporterName: userProfile?.name || firebaseUser?.displayName || 'Citizen',
        reason: reportForm.reason,
        details: reportForm.details.trim(),
        status: 'pending',
        environment: isSandbox ? 'sandbox' : 'production',
        createdAt: isSandbox ? new Date().toISOString() : serverTimestamp()
      };
      if (isSandbox) {
        const next: SandboxJobsState = {
          ...sandboxState,
          reports: [reportDoc, ...sandboxState.reports]
        };
        setSandboxState(next);
        saveSandboxState(next);
      } else {
        await setDoc(doc(db, 'jobReports', reportId), reportDoc);
        void notifyJobsServer({ eventType: 'JOB_REPORTED', reportId });
      }
      showToast('success', 'Report submitted to MYJPG administrators.');
      setReportModalJob(null);
      setReportForm({ reason: 'Misleading / Fake Job', details: '' });
    } catch (err: any) {
      showToast('error', `Could not submit report: ${err?.message || 'Permission error'}`);
    } finally {
      setSubmittingReport(false);
    }
  };

  const handleDirections = (job: any) => {
    const coords = getJobCoordinates(job);
    navigate('maps-explorer', {
      viewMode: 'map',
      autoRoute: true,
      targetPlace: {
        id: `job-${job.id}`,
        placeId: job.placeId || job.id,
        name: `${job.title} — ${job.companyName || job.company || 'Workplace'}`,
        category: 'Commercial & Markets',
        subcategory: job.category || 'Job Workplace',
        formattedAddress: job.workplaceAddress || job.location || `${job.locality || 'Jalpaiguri'}, West Bengal`,
        lat: coords.lat,
        lng: coords.lng,
        phone: job.hrPhone || job.phone || '',
        description: `Salary: ${job.salary || 'Negotiable'} • ${job.employmentType || 'Full-time'}`
      }
    });
  };

  const handleShareJob = async (job: any) => {
    const url = `${window.location.origin}/jobs/${encodeURIComponent(job.id)}`;
    const text = `${job.title} at ${job.companyName || job.company || 'Jalpaiguri'} (${job.salary || 'Competitive'})`;
    try {
      if (navigator.share) {
        await navigator.share({ title: job.title, text, url });
      } else {
        await navigator.clipboard.writeText(`${text} - ${url}`);
        showToast('success', 'Job link copied to clipboard!');
      }
    } catch {
      // User cancelled share dialog
    }
  };

  const savedJobsList = useMemo(
    () => enrichedJobs.filter((j: any) => effectiveSavedIds.includes(j.id)),
    [enrichedJobs, effectiveSavedIds]
  );

  const recruiterStats = useMemo(() => {
    const active = effectiveMyPublishedJobs.filter((j: any) => j.status === 'active' && (j.moderationStatus === 'approved' || !j.moderationStatus)).length;
    const pending = effectiveMyPublishedJobs.filter((j: any) => j.moderationStatus === 'pending').length;
    const closed = effectiveMyPublishedJobs.filter((j: any) => j.status === 'closed').length;
    const shortlisted = effectiveEmployerApplications.filter((a: any) => a.status === 'Shortlisted').length;
    const interviews = effectiveEmployerApplications.filter((a: any) => a.status === 'Interview Scheduled').length;
    return {
      total: effectiveMyPublishedJobs.length,
      active,
      pending,
      closed,
      applications: effectiveEmployerApplications.length,
      shortlisted,
      interviews
    };
  }, [effectiveMyPublishedJobs, effectiveEmployerApplications]);

  return (
    <div className="w-full min-h-screen bg-[#FAF8F5] dark:bg-[#0B1224] pb-28 select-none transition-colors overflow-x-hidden">
      {/* Compact Sticky MYJPG Jobs Header */}
      <header className="w-full sticky top-0 z-30 bg-white/95 dark:bg-[#0F172A]/95 backdrop-blur-xl border-b border-sky-200/70 dark:border-white/10 shadow-[0_4px_20px_-8px_rgba(0,122,255,0.12)] transition-colors">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 pt-3 pb-3 space-y-2.5">
          <div className="flex items-center justify-between gap-2.5">
            <div className="flex items-center gap-2.5 min-w-0 flex-1">
              <button
                type="button"
                onClick={goBack}
                aria-label="Go back"
                className="w-10 h-10 rounded-2xl bg-sky-50 dark:bg-slate-800/80 border border-sky-200/80 dark:border-white/10 flex items-center justify-center text-[#0369A1] dark:text-sky-300 hover:bg-sky-100 active:scale-95 transition-all cursor-pointer shrink-0"
              >
                <ArrowLeft className="w-[18px] h-[18px] stroke-[2.2]" />
              </button>

              <div className="min-w-0 flex-1">
                <h1 className="text-base sm:text-lg font-black text-[#0F172A] dark:text-white tracking-tight leading-tight">
                  {isBengali ? 'MYJPG চাকরি ও নিয়োগ' : 'MYJPG Jobs'}
                </h1>
                <button
                  type="button"
                  onClick={() => setIsLocationSelectorOpen(true)}
                  className="inline-flex items-center gap-1 text-[11px] font-bold text-[#007AFF] dark:text-sky-400 hover:underline cursor-pointer max-w-full"
                >
                  <MapPin className="w-3 h-3 shrink-0" />
                  <span className="truncate">{location.locality || 'Jalpaiguri'}, Jalpaiguri</span>
                  <ChevronDown className="w-3 h-3 shrink-0" />
                </button>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => navigate('notifications')}
                aria-label="Notifications"
                className="relative w-10 h-10 rounded-2xl bg-sky-50 dark:bg-slate-800/80 border border-sky-200/80 dark:border-white/10 flex items-center justify-center text-slate-700 dark:text-slate-200 hover:bg-sky-100 cursor-pointer"
              >
                <Bell className="w-[18px] h-[18px]" />
                {unreadNotificationsCount > 0 && (
                  <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-rose-500 ring-2 ring-white dark:ring-[#0F172A]" />
                )}
              </button>
              <button
                type="button"
                onClick={() => {
                  setPreviewBeforePublish(false);
                  setIsPublishWizardOpen(true);
                }}
                className="h-10 px-3.5 rounded-2xl bg-gradient-to-r from-[#0284C7] to-[#007AFF] hover:from-[#0369A1] hover:to-blue-700 text-white text-xs font-extrabold shadow-xs active:scale-95 transition-all cursor-pointer flex items-center gap-1.5"
              >
                <PlusCircle className="w-4 h-4 shrink-0" />
                <span className="whitespace-nowrap">{isBengali ? 'চাকরি দিন' : 'Publish a Job'}</span>
              </button>
            </div>
          </div>

          {isSandbox && (
            <div className="flex items-center justify-between gap-2 px-3 py-1.5 rounded-xl bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800/50 text-[11px] font-bold text-amber-800 dark:text-amber-200">
              <span>Developer Test Mode Active — Jobs &amp; applications are isolated in local sandbox.</span>
            </div>
          )}

          {/* Contextual Jobs Navigation Tabs (Single Row, No Overlapping Bottom Nav) */}
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pt-0.5">
            {(
              [
                { id: 'explore', label: isBengali ? 'চাকরি খুঁজুন' : 'Explore Jobs', icon: Briefcase, count: filteredJobs.length },
                { id: 'saved', label: isBengali ? 'সংরক্ষিত' : 'Saved Jobs', icon: Bookmark, count: savedJobsList.length },
                { id: 'applications', label: isBengali ? 'আমার আবেদন' : 'My Applications', icon: FileText, count: effectiveMyApplications.length },
                { id: 'recruiter', label: isBengali ? 'নিয়োগকর্তা' : 'Recruiter Dashboard', icon: UserCheck, count: effectiveMyPublishedJobs.length }
              ] as const
            ).map((tab) => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold whitespace-nowrap cursor-pointer transition-all shrink-0 border ${
                    isActive
                      ? 'bg-gradient-to-r from-[#0284C7] to-[#007AFF] text-white border-transparent shadow-xs'
                      : 'bg-sky-50/70 dark:bg-slate-800/60 border-sky-200/60 dark:border-white/10 text-slate-700 dark:text-slate-200 hover:bg-sky-100/80'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5 shrink-0" />
                  <span>{tab.label}</span>
                  {tab.count > 0 && (
                    <span
                      className={`px-1.5 py-0.5 rounded-full text-[10px] font-extrabold leading-none ${
                        isActive ? 'bg-white/25 text-white' : 'bg-white dark:bg-slate-900 text-[#007AFF] dark:text-sky-300'
                      }`}
                    >
                      {tab.count}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      </header>

      {/* Main Content */}
      <div className="max-w-5xl mx-auto px-4 sm:px-6 pt-4 space-y-5">
        {/* Two Primary Interactive Cards — ALWAYS Visible (even with 0 jobs) */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <button
            type="button"
            id="card-find-a-job"
            onClick={() => {
              setActiveTab('explore');
              setViewMode('list');
            }}
            className={`text-left rounded-3xl p-5 transition-all cursor-pointer flex items-center justify-between gap-3 group border ${
              activeTab === 'explore'
                ? 'bg-gradient-to-br from-[#0284C7] via-[#007AFF] to-blue-700 text-white border-transparent shadow-md'
                : 'bg-gradient-to-br from-sky-50 to-blue-50 dark:from-sky-950/60 dark:to-blue-950/50 text-[#0F172A] dark:text-white border-sky-200/80 dark:border-sky-800/60 hover:border-[#007AFF]'
            }`}
          >
            <div className="space-y-1.5 min-w-0">
              <div
                className={`w-10 h-10 rounded-2xl flex items-center justify-center ${
                  activeTab === 'explore'
                    ? 'bg-white/20 text-white'
                    : 'bg-white dark:bg-slate-900 text-[#007AFF] dark:text-sky-300 shadow-xs'
                }`}
              >
                <Search className="w-5 h-5" />
              </div>
              <h2 className="text-base font-black tracking-tight">
                {isBengali ? 'চাকরি খুঁজুন' : 'Find a Job'}
              </h2>
              <p
                className={`text-xs font-medium ${
                  activeTab === 'explore' ? 'text-sky-100' : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                {isBengali ? 'স্থানীয় সুযোগগুলি অন্বেষণ করুন' : 'Explore local opportunities'}
              </p>
            </div>
            <ChevronRight
              className={`w-6 h-6 shrink-0 transition-transform group-hover:translate-x-1 ${
                activeTab === 'explore' ? 'text-white/90' : 'text-[#007AFF] dark:text-sky-400'
              }`}
            />
          </button>

          <button
            type="button"
            id="card-hire-employees"
            onClick={() => setActiveTab('recruiter')}
            className={`text-left rounded-3xl p-5 transition-all cursor-pointer flex items-center justify-between gap-3 group border ${
              activeTab === 'recruiter'
                ? 'bg-gradient-to-br from-[#0284C7] via-[#007AFF] to-blue-700 text-white border-transparent shadow-md'
                : 'bg-white dark:bg-[#0F172A] text-[#0F172A] dark:text-white border-sky-200/80 dark:border-white/10 shadow-xs hover:border-[#007AFF]'
            }`}
          >
            <div className="space-y-1.5 min-w-0">
              <div
                className={`w-10 h-10 rounded-2xl flex items-center justify-center ${
                  activeTab === 'recruiter'
                    ? 'bg-white/20 text-white'
                    : 'bg-sky-50 dark:bg-sky-950/60 text-[#007AFF] dark:text-sky-300'
                }`}
              >
                <Building className="w-5 h-5" />
              </div>
              <h2 className="text-base font-black tracking-tight">
                {isBengali ? 'কর্মী নিয়োগ করুন' : 'Hire Employees'}
              </h2>
              <p
                className={`text-xs font-medium ${
                  activeTab === 'recruiter' ? 'text-sky-100' : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                {isBengali ? 'শূন্যপদ প্রকাশ করুন এবং প্রতিভা খুঁজুন' : 'Publish vacancies and find talent'}
              </p>
            </div>
            <ChevronRight
              className={`w-6 h-6 shrink-0 transition-transform group-hover:translate-x-1 ${
                activeTab === 'recruiter' ? 'text-white/90' : 'text-[#007AFF] dark:text-sky-400'
              }`}
            />
          </button>
        </div>

        {/* Toast Banner */}
        {toast && (
          <div
            role="status"
            className={`flex items-center justify-between gap-2 px-4 py-3 rounded-2xl text-xs font-bold border shadow-xs ${
              toast.kind === 'error'
                ? 'bg-rose-50 dark:bg-rose-950/60 text-rose-800 dark:text-rose-200 border-rose-200 dark:border-rose-800/50'
                : toast.kind === 'success'
                ? 'bg-sky-50 dark:bg-sky-950/60 text-sky-900 dark:text-sky-200 border-sky-200 dark:border-sky-800/50'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200 border-slate-200 dark:border-white/10'
            }`}
          >
            <span className="flex items-center gap-2">
              {toast.kind === 'error' ? <AlertCircle className="w-4 h-4 shrink-0" /> : <CheckCircle2 className="w-4 h-4 shrink-0" />}
              <span>{toast.message}</span>
            </span>
            <button type="button" onClick={() => setToast(null)} className="cursor-pointer opacity-70 hover:opacity-100">
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* --- EXPLORE TAB --- */}
        {activeTab === 'explore' && (
          <div className="space-y-4">
            {/* Search Bar + Filter Button + List/Map Toggle */}
            <div className="flex items-center gap-2">
              <div className="relative flex-1 min-w-0">
                <Search className="w-4 h-4 text-[#0284C7] dark:text-sky-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={isBengali ? 'পদ, কোম্পানি, এলাকা বা দক্ষতা খুঁজুন...' : 'Search jobs, companies, skills, locality...'}
                  className="w-full h-11 pl-10 pr-9 bg-white dark:bg-[#0F172A] border border-sky-200/80 dark:border-white/10 rounded-2xl text-xs font-semibold text-[#0F172A] dark:text-white placeholder:text-slate-400 focus:outline-none focus:border-[#007AFF] focus:ring-2 focus:ring-sky-100 dark:focus:ring-sky-900/40 shadow-xs"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    aria-label="Clear search"
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>

              <button
                type="button"
                onClick={() => setIsFilterDrawerOpen((v) => !v)}
                className={`relative h-11 px-3.5 rounded-2xl border text-xs font-bold flex items-center gap-1.5 cursor-pointer shrink-0 transition-all ${
                  isFilterDrawerOpen || activeFilterCount > 0
                    ? 'bg-sky-50 dark:bg-sky-950/70 border-[#007AFF] text-[#007AFF] dark:text-sky-300'
                    : 'bg-white dark:bg-[#0F172A] border-sky-200/80 dark:border-white/10 text-slate-700 dark:text-slate-200'
                }`}
              >
                <SlidersHorizontal className="w-4 h-4" />
                <span className="hidden sm:inline">Filters</span>
                {activeFilterCount > 0 && (
                  <span className="px-1.5 py-0.5 rounded-full bg-[#007AFF] text-white text-[10px] font-black leading-none">
                    {activeFilterCount}
                  </span>
                )}
              </button>
            </div>

            {/* Compact Learning, Skill Training (Utkarsh Bangla) & Student Filter Bar */}
            <div className="rounded-2xl bg-gradient-to-r from-sky-50 to-cyan-50 dark:from-sky-950/40 dark:to-slate-900 border border-sky-200/80 dark:border-sky-800/50 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <Award className="w-4 h-4 text-[#007AFF] dark:text-sky-400 shrink-0" />
                <div className="min-w-0">
                  <p className="text-xs font-extrabold text-slate-900 dark:text-white whitespace-normal break-words">
                    {isBengali ? 'দক্ষতা প্রশিক্ষণ ও ইন্টার্নশিপ (উৎকর্ষ বাংলা)' : 'Skill Training & Internships (Utkarsh Bangla / PBSSD)'}
                  </p>
                  <p className="text-[11px] text-slate-600 dark:text-slate-300 whitespace-normal break-words">
                    {isBengali ? 'পশ্চিমবঙ্গ সরকারি কারিগরি প্রশিক্ষণ ও শিক্ষানবিশ সুযোগ' : 'WB Govt free skill courses & local youth apprenticeships'}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => setSelectedCategory(selectedCategory === 'Internships' ? 'All' : 'Internships')}
                  className={`min-h-[34px] px-2.5 py-1 rounded-xl text-[11px] font-bold cursor-pointer border ${
                    selectedCategory === 'Internships'
                      ? 'bg-[#007AFF] text-white border-[#007AFF]'
                      : 'bg-white dark:bg-slate-800 text-[#007AFF] dark:text-sky-300 border-sky-200 dark:border-sky-800/50'
                  }`}
                >
                  {isBengali ? 'ইন্টার্নশিপ' : 'Internships'}
                </button>
                <a
                  href="https://pbssd.gov.in/"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="min-h-[34px] px-2.5 py-1 rounded-xl bg-white dark:bg-slate-800 border border-sky-200 dark:border-sky-800/50 text-[11px] font-bold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1"
                >
                  <span>PBSSD</span>
                  <ChevronRight className="w-3 h-3" />
                </a>
              </div>
            </div>

            {/* Expandable Advanced Filter Drawer */}
            {isFilterDrawerOpen && (
              <div className="bg-white dark:bg-[#0F172A] border border-sky-200/80 dark:border-white/10 rounded-3xl p-4 space-y-3.5 shadow-sm">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-extrabold text-[#0F172A] dark:text-white">Advanced Filters</span>
                  <button
                    type="button"
                    onClick={clearAllFilters}
                    className="text-[11px] font-bold text-[#007AFF] dark:text-sky-400 hover:underline flex items-center gap-1 cursor-pointer"
                  >
                    <RotateCcw className="w-3 h-3" />
                    <span>Clear All</span>
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-500 mb-1">Employment Type</label>
                    <select
                      value={selectedEmploymentType}
                      onChange={(e) => setSelectedEmploymentType(e.target.value)}
                      className="w-full p-2.5 rounded-xl bg-[#FAF8F5] dark:bg-slate-800 border border-slate-200 dark:border-white/10 font-semibold text-[#0F172A] dark:text-white"
                    >
                      <option value="All">All Types</option>
                      {EMPLOYMENT_TYPES.map((t) => (
                        <option key={t} value={t}>{t}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-500 mb-1">Work Mode</label>
                    <select
                      value={selectedWorkMode}
                      onChange={(e) => setSelectedWorkMode(e.target.value)}
                      className="w-full p-2.5 rounded-xl bg-[#FAF8F5] dark:bg-slate-800 border border-slate-200 dark:border-white/10 font-semibold text-[#0F172A] dark:text-white"
                    >
                      <option value="All">All Modes</option>
                      {WORK_MODES.map((m) => (
                        <option key={m} value={m}>{m}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-500 mb-1">Sort By</label>
                    <select
                      value={sortBy}
                      onChange={(e) => setSortBy(e.target.value as SortOption)}
                      className="w-full p-2.5 rounded-xl bg-[#FAF8F5] dark:bg-slate-800 border border-slate-200 dark:border-white/10 font-semibold text-[#0F172A] dark:text-white"
                    >
                      <option value="newest">Latest Published</option>
                      <option value="nearest">Nearest First</option>
                      <option value="salary_high">Highest Salary</option>
                    </select>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[11px] font-bold text-slate-500 mr-1">Distance:</span>
                  {[0, 1, 3, 5, 10].map((km) => (
                    <button
                      key={km}
                      type="button"
                      onClick={() => setDistanceKmFilter(km)}
                      className={`px-3 py-1 rounded-xl text-[11px] font-bold cursor-pointer border transition-all ${
                        distanceKmFilter === km
                          ? 'bg-[#007AFF] text-white border-[#007AFF]'
                          : 'bg-[#FAF8F5] dark:bg-slate-800 border-slate-200 dark:border-white/10 text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      {km === 0 ? 'Any Distance' : `${km} km`}
                    </button>
                  ))}

                  <label className="ml-auto inline-flex items-center gap-1.5 text-[11px] font-bold text-slate-700 dark:text-slate-200 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={verifiedOnly}
                      onChange={(e) => setVerifiedOnly(e.target.checked)}
                      className="rounded accent-[#007AFF]"
                    />
                    <span>Verified Employers Only</span>
                  </label>
                </div>
              </div>
            )}

            {/* Category Chips Horizontal Scroll */}
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar py-0.5">
              {['All', ...JOB_CATEGORIES].map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setSelectedCategory(cat)}
                  className={`px-3.5 py-2 rounded-full text-xs font-bold whitespace-nowrap cursor-pointer transition-all shrink-0 border ${
                    selectedCategory === cat
                      ? 'bg-gradient-to-r from-[#0284C7] to-[#007AFF] text-white border-transparent shadow-xs'
                      : 'bg-white dark:bg-[#0F172A] border-sky-200/70 dark:border-white/10 text-slate-700 dark:text-slate-200 hover:border-[#007AFF]'
                  }`}
                >
                  {cat === 'All' ? 'All Jobs' : cat}
                </button>
              ))}
            </div>

            {/* Results Header + List / Map Toggle */}
            <div className="flex items-center justify-between gap-2 pt-0.5">
              <div>
                <h3 className="text-sm font-black text-[#0F172A] dark:text-white">
                  {isBengali ? 'সর্বশেষ সুযোগসমূহ' : 'Latest opportunities'}
                </h3>
                <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                  {jobsLoading
                    ? 'Syncing live vacancies...'
                    : `${filteredJobs.length} active ${filteredJobs.length === 1 ? 'vacancy' : 'vacancies'}${distanceKmFilter > 0 ? ` within ${distanceKmFilter} km` : ' in Jalpaiguri'}`}
                </p>
              </div>

              <div className="flex items-center gap-1 bg-sky-50/90 dark:bg-[#0F172A] p-1 rounded-2xl border border-sky-200/80 dark:border-white/10 shrink-0">
                <button
                  type="button"
                  onClick={() => setViewMode('list')}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-extrabold cursor-pointer transition-all ${
                    viewMode === 'list'
                      ? 'bg-gradient-to-r from-[#0284C7] to-[#007AFF] text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  <List className="w-3.5 h-3.5" />
                  <span>List</span>
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('map')}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-extrabold cursor-pointer transition-all ${
                    viewMode === 'map'
                      ? 'bg-gradient-to-r from-[#0284C7] to-[#007AFF] text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  <MapIcon className="w-3.5 h-3.5" />
                  <span>Map</span>
                </button>
              </div>
            </div>

            {/* Loading / Error / Empty / List / Map */}
            {jobsLoading && filteredJobs.length === 0 ? (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                {[1, 2].map((n) => (
                  <div key={n} className="bg-white dark:bg-[#0F172A] border border-slate-200/70 dark:border-white/10 rounded-3xl p-5 space-y-3 animate-pulse">
                    <div className="h-4 w-2/3 rounded bg-slate-200 dark:bg-slate-800" />
                    <div className="h-3 w-1/3 rounded bg-slate-200 dark:bg-slate-800" />
                    <div className="h-10 w-full rounded bg-slate-100 dark:bg-slate-800/60" />
                  </div>
                ))}
              </div>
            ) : jobsError && filteredJobs.length === 0 ? (
              <div className="bg-white dark:bg-[#0F172A] border border-rose-200 dark:border-rose-900/50 rounded-3xl p-8 text-center space-y-3">
                <AlertCircle className="w-9 h-9 text-rose-500 mx-auto" />
                <h3 className="text-sm font-extrabold text-[#0F172A] dark:text-white">Could not load live vacancies</h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">{jobsError}</p>
              </div>
            ) : viewMode === 'map' ? (
              <div className="space-y-3">
                <div className="w-full h-[420px] rounded-3xl overflow-hidden border border-sky-200/80 dark:border-white/10 shadow-sm bg-slate-100 dark:bg-slate-900 relative">
                  {isMapsKeyLoading ? (
                    <div className="w-full h-full flex items-center justify-center gap-2 text-xs font-bold text-slate-500">
                      <Loader2 className="w-4 h-4 animate-spin text-[#007AFF]" />
                      <span>Loading Google Maps...</span>
                    </div>
                  ) : !mapsApiKey ? (
                    <div className="w-full h-full flex items-center justify-center p-6 text-center text-xs font-bold text-slate-500">
                      Google Maps API key is required to display workplace locations.
                    </div>
                  ) : (
                    <MyJpgMapsProvider apiKey={mapsApiKey}>
                      <GoogleMapCanvas
                        mapId={DEFAULT_GOOGLE_MAP_ID}
                        defaultCenter={{ lat: location.lat ?? JALPAIGURI_CORE_CENTER.lat, lng: location.lng ?? JALPAIGURI_CORE_CENTER.lng }}
                        defaultZoom={13}
                        colorScheme={isDarkMode ? 'DARK' : 'LIGHT'}
                        gestureHandling="greedy"
                        streetViewControl={false}
                        mapTypeControl={false}
                        internalUsageAttributionIds={[GMP_SOLUTION_CHANNEL]}
                        className="w-full h-full"
                      >
                        <JobsMapBoundsFitter
                          jobs={filteredJobs.map((j: any) => ({ lat: j._lat, lng: j._lng }))}
                          userLat={location.lat ?? JALPAIGURI_CORE_CENTER.lat}
                          userLng={location.lng ?? JALPAIGURI_CORE_CENTER.lng}
                        />
                        <AdvancedMarker
                          position={{ lat: location.lat ?? JALPAIGURI_CORE_CENTER.lat, lng: location.lng ?? JALPAIGURI_CORE_CENTER.lng }}
                          title="Your Location"
                        >
                          <Pin background="#0F172A" borderColor="#FFFFFF" glyphColor="#38BDF8" />
                        </AdvancedMarker>
                        {filteredJobs.map((job: any) => (
                          <AdvancedMarker
                            key={job.id}
                            position={{ lat: job._lat, lng: job._lng }}
                            title={`${job.title} — ${job.companyName || job.company || ''}`}
                            onClick={() => setMapSelectedJob(job)}
                          >
                            <Pin
                              background={mapSelectedJob?.id === job.id ? '#0369A1' : '#007AFF'}
                              borderColor="#FFFFFF"
                              glyphColor="#FFFFFF"
                              scale={mapSelectedJob?.id === job.id ? 1.2 : 1}
                            />
                          </AdvancedMarker>
                        ))}
                      </GoogleMapCanvas>
                    </MyJpgMapsProvider>
                  )}
                </div>

                {mapSelectedJob ? (
                  <div className="bg-white dark:bg-[#0F172A] border border-sky-200 dark:border-sky-800/60 rounded-3xl p-4 shadow-md space-y-3">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <h4 className="font-extrabold text-sm text-[#0F172A] dark:text-white truncate">{mapSelectedJob.title}</h4>
                        <p className="text-xs font-bold text-[#007AFF] dark:text-sky-400">
                          {mapSelectedJob.companyName || mapSelectedJob.company} • {mapSelectedJob._distanceText}
                        </p>
                        <p className="text-xs text-slate-600 dark:text-slate-300 mt-1 font-semibold">
                          {mapSelectedJob.salary || 'Competitive'} · {mapSelectedJob.vacancies || 1} vacancies
                        </p>
                      </div>
                      <button type="button" onClick={() => setMapSelectedJob(null)} className="text-slate-400 hover:text-slate-600 cursor-pointer">
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => setSelectedJobDetail(mapSelectedJob)}
                        className="py-2.5 rounded-xl bg-gradient-to-r from-[#0284C7] to-[#007AFF] text-white text-xs font-extrabold cursor-pointer"
                      >
                        View Job
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDirections(mapSelectedJob)}
                        className="py-2.5 rounded-xl bg-sky-50 dark:bg-sky-950/60 text-[#007AFF] dark:text-sky-300 border border-sky-200/80 dark:border-sky-800/60 text-xs font-extrabold flex items-center justify-center gap-1 cursor-pointer"
                      >
                        <Navigation className="w-3.5 h-3.5" />
                        <span>Directions</span>
                      </button>
                    </div>
                  </div>
                ) : (
                  <p className="text-xs text-center font-medium text-slate-500 dark:text-slate-400">
                    {filteredJobs.length === 0
                      ? 'No active workplace markers yet. Published jobs in Jalpaiguri will appear on this map.'
                      : 'Tap any blue marker to preview vacancy details and get directions.'}
                  </p>
                )}
              </div>
            ) : filteredJobs.length === 0 ? (
              <div className="bg-white dark:bg-[#0F172A] border border-sky-200/70 dark:border-white/10 rounded-3xl p-8 sm:p-10 text-center space-y-4 shadow-xs">
                <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-sky-50 to-blue-100 dark:from-sky-950/70 dark:to-blue-900/50 border border-sky-200/70 dark:border-sky-800/50 flex items-center justify-center mx-auto text-[#007AFF] dark:text-sky-400">
                  <Briefcase className="w-8 h-8" />
                </div>
                <div className="space-y-1">
                  <h3 className="text-base font-black text-[#0F172A] dark:text-white">
                    No active vacancies yet.
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm mx-auto leading-relaxed">
                    New opportunities from local employers will appear here.
                  </p>
                </div>
                <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      setPreviewBeforePublish(false);
                      setIsPublishWizardOpen(true);
                    }}
                    className="h-11 px-6 rounded-2xl bg-gradient-to-r from-[#0284C7] to-[#007AFF] hover:from-[#0369A1] hover:to-blue-700 text-white text-xs font-extrabold shadow-sm cursor-pointer inline-flex items-center gap-2"
                  >
                    <PlusCircle className="w-4 h-4" />
                    <span>Publish a Job</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsLocationSelectorOpen(true)}
                    className="h-11 px-4 rounded-2xl bg-sky-50 dark:bg-slate-800 text-[#0369A1] dark:text-sky-300 border border-sky-200/80 dark:border-white/10 text-xs font-bold cursor-pointer inline-flex items-center gap-1.5"
                  >
                    <MapPin className="w-4 h-4" />
                    <span>Change Location</span>
                  </button>
                  {activeFilterCount > 0 || searchQuery ? (
                    <button
                      type="button"
                      onClick={clearAllFilters}
                      className="h-11 px-4 rounded-2xl bg-slate-100 dark:bg-slate-800/70 text-slate-700 dark:text-slate-200 text-xs font-bold cursor-pointer inline-flex items-center gap-1.5"
                    >
                      <RotateCcw className="w-4 h-4" />
                      <span>Clear Filters</span>
                    </button>
                  ) : null}
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                {filteredJobs.map((job: any) => {
                  const isSaved = effectiveSavedIds.includes(job.id);
                  const compName = job.companyName || job.company || 'Local Employer';
                  const empType = job.employmentType || job.jobType || job.type || 'Full-time';
                  return (
                    <div
                      key={job.id}
                      className="bg-white dark:bg-[#0F172A] border border-sky-100 dark:border-white/10 rounded-3xl p-4 sm:p-5 shadow-xs hover:border-[#007AFF]/60 transition-all flex flex-col justify-between gap-3.5"
                    >
                      <div className="space-y-2.5">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <h4 className="font-extrabold text-sm text-[#0F172A] dark:text-white leading-snug break-words">
                                {job.title}
                              </h4>
                              {job.employerVerified && (
                                <ShieldCheck className="w-4 h-4 text-[#007AFF] shrink-0" />
                              )}
                            </div>
                            <p className="text-xs font-bold text-[#007AFF] dark:text-sky-400 mt-0.5">
                              {compName}
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleToggleSaveJob(job)}
                            aria-label={isSaved ? 'Remove saved job' : 'Save job'}
                            className={`p-2 rounded-xl border cursor-pointer shrink-0 transition-colors ${
                              isSaved
                                ? 'bg-sky-50 dark:bg-sky-950/70 border-sky-300 dark:border-sky-700 text-[#007AFF] dark:text-sky-300'
                                : 'border-slate-200 dark:border-white/10 text-slate-400 hover:text-[#007AFF]'
                            }`}
                          >
                            <Bookmark className={`w-4 h-4 ${isSaved ? 'fill-current' : ''}`} />
                          </button>
                        </div>

                        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs font-semibold text-slate-600 dark:text-slate-300">
                          <span className="inline-flex items-center gap-1">
                            <MapPin className="w-3.5 h-3.5 text-[#007AFF]" />
                            <span>{job.locality || job.location || 'Jalpaiguri'}</span>
                          </span>
                          <span className="text-[#0284C7] dark:text-sky-400 font-bold">{job._distanceText}</span>
                          <span>•</span>
                          <span className="text-[#0F172A] dark:text-white font-extrabold">{job.salary || 'Competitive'}</span>
                        </div>

                        <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed line-clamp-2">
                          {job.description}
                        </p>

                        <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold text-slate-500 dark:text-slate-400">
                          <span className="px-2.5 py-0.5 rounded-lg bg-sky-50 dark:bg-sky-950/60 text-[#0369A1] dark:text-sky-300 border border-sky-200/70 dark:border-sky-800/50">
                            {empType}
                          </span>
                          <span>{job.vacancies || 1} open</span>
                          <span>•</span>
                          <span className="inline-flex items-center gap-1">
                            <Clock className="w-3 h-3" />
                            <span>{formatRelativeTime(job.createdAt)}</span>
                          </span>
                        </div>
                      </div>

                      <div className="pt-3 border-t border-slate-100 dark:border-white/10 grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() => setSelectedJobDetail(job)}
                          className="h-10 rounded-xl bg-sky-50 dark:bg-slate-800 text-[#0369A1] dark:text-sky-300 border border-sky-200/70 dark:border-white/10 text-xs font-extrabold cursor-pointer hover:bg-sky-100"
                        >
                          View Details
                        </button>
                        <button
                          type="button"
                          onClick={() => setApplyModalJob(job)}
                          className="h-10 rounded-xl bg-gradient-to-r from-[#0284C7] to-[#007AFF] hover:from-[#0369A1] hover:to-blue-700 text-white text-xs font-extrabold shadow-xs cursor-pointer"
                        >
                          Apply Now
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* --- SAVED JOBS TAB --- */}
        {activeTab === 'saved' && (
          <div className="space-y-4">
            <h3 className="text-sm font-black text-[#0F172A] dark:text-white">
              Saved Jobs ({savedJobsList.length})
            </h3>
            {savedJobsList.length === 0 ? (
              <div className="bg-white dark:bg-[#0F172A] border border-sky-200/70 dark:border-white/10 rounded-3xl p-10 text-center space-y-3">
                <Bookmark className="w-9 h-9 text-[#007AFF] mx-auto" />
                <p className="text-sm font-extrabold text-[#0F172A] dark:text-white">No saved jobs yet</p>
                <p className="text-xs text-slate-500 dark:text-slate-400">Bookmark jobs from Explore to keep track of them here.</p>
                <button
                  type="button"
                  onClick={() => setActiveTab('explore')}
                  className="px-5 py-2.5 rounded-xl bg-[#007AFF] text-white text-xs font-bold cursor-pointer"
                >
                  Explore Jobs
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                {savedJobsList.map((job: any) => (
                  <div key={job.id} className="bg-white dark:bg-[#0F172A] border border-sky-100 dark:border-white/10 rounded-3xl p-4 space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h4 className="font-extrabold text-sm text-[#0F172A] dark:text-white">{job.title}</h4>
                        <p className="text-xs font-bold text-[#007AFF] dark:text-sky-400">{job.companyName || job.company}</p>
                        <p className="text-[11px] text-slate-500 mt-1">{job.locality || 'Jalpaiguri'} • {job.salary || 'Competitive'}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleToggleSaveJob(job)}
                        className="text-xs font-bold text-rose-500 cursor-pointer"
                      >
                        Remove
                      </button>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => setSelectedJobDetail(job)}
                        className="py-2 rounded-xl bg-sky-50 dark:bg-slate-800 text-[#0369A1] dark:text-sky-300 text-xs font-bold cursor-pointer"
                      >
                        Details
                      </button>
                      <button
                        type="button"
                        onClick={() => setApplyModalJob(job)}
                        className="py-2 rounded-xl bg-[#007AFF] text-white text-xs font-bold cursor-pointer"
                      >
                        Apply Now
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* --- MY APPLICATIONS TAB --- */}
        {activeTab === 'applications' && (
          <div className="space-y-4">
            <h3 className="text-sm font-black text-[#0F172A] dark:text-white">
              My Applications ({effectiveMyApplications.length})
            </h3>
            {!firebaseUser && !isSandbox ? (
              <div className="bg-white dark:bg-[#0F172A] border border-sky-200/70 dark:border-white/10 rounded-3xl p-10 text-center space-y-3">
                <FileText className="w-9 h-9 text-[#007AFF] mx-auto" />
                <p className="text-sm font-extrabold text-[#0F172A] dark:text-white">Sign in to track your applications</p>
                <button
                  type="button"
                  onClick={() => navigate('auth')}
                  className="px-5 py-2.5 rounded-xl bg-[#007AFF] text-white text-xs font-bold cursor-pointer"
                >
                  Sign In
                </button>
              </div>
            ) : effectiveMyApplications.length === 0 ? (
              <div className="bg-white dark:bg-[#0F172A] border border-sky-200/70 dark:border-white/10 rounded-3xl p-10 text-center space-y-3">
                <FileText className="w-9 h-9 text-[#007AFF] mx-auto" />
                <p className="text-sm font-extrabold text-[#0F172A] dark:text-white">No applications submitted yet</p>
                <p className="text-xs text-slate-500 dark:text-slate-400">Once you apply for a vacancy, its live status and interview updates will appear here.</p>
                <button
                  type="button"
                  onClick={() => setActiveTab('explore')}
                  className="px-5 py-2.5 rounded-xl bg-[#007AFF] text-white text-xs font-bold cursor-pointer"
                >
                  Browse Jobs
                </button>
              </div>
            ) : (
              <div className="space-y-3">
                {effectiveMyApplications.map((app: any) => {
                  const matchedJob = enrichedJobs.find((j: any) => j.id === app.jobId);
                  return (
                    <div key={app.id} className="bg-white dark:bg-[#0F172A] border border-sky-100 dark:border-white/10 rounded-3xl p-4 sm:p-5 space-y-3 shadow-xs">
                      <div className="flex items-start justify-between gap-3 flex-wrap">
                        <div>
                          <h4 className="font-extrabold text-sm text-[#0F172A] dark:text-white">{app.jobTitle}</h4>
                          <p className="text-xs font-bold text-[#007AFF] dark:text-sky-400">{app.companyName}</p>
                          <p className="text-[11px] text-slate-500 mt-0.5">Applied {formatRelativeTime(app.createdAt)}</p>
                        </div>
                        <span className={`px-3 py-1 rounded-full text-[11px] font-extrabold border ${statusBadgeClass(app.status)}`}>
                          {app.status || 'Submitted'}
                        </span>
                      </div>

                      {app.interviewDetails?.dateTime && (
                        <div className="rounded-2xl bg-sky-50 dark:bg-sky-950/50 border border-sky-200/70 dark:border-sky-800/50 p-3 text-xs space-y-1">
                          <div className="font-extrabold text-[#0369A1] dark:text-sky-300 flex items-center gap-1.5">
                            <Calendar className="w-3.5 h-3.5" />
                            <span>Interview Scheduled: {app.interviewDetails.dateTime}</span>
                          </div>
                          <p className="text-slate-600 dark:text-slate-300">
                            Mode: {app.interviewDetails.mode} • {app.interviewDetails.locationOrLink}
                          </p>
                        </div>
                      )}

                      <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100 dark:border-white/10">
                        {matchedJob && (
                          <button
                            type="button"
                            onClick={() => setSelectedJobDetail(matchedJob)}
                            className="px-3.5 py-2 rounded-xl bg-sky-50 dark:bg-slate-800 text-[#0369A1] dark:text-sky-300 text-xs font-bold cursor-pointer"
                          >
                            View Job
                          </button>
                        )}
                        {app.status !== 'Withdrawn' && app.status !== 'Rejected' && app.status !== 'Selected' && (
                          <button
                            type="button"
                            onClick={() => handleWithdrawApplication(app)}
                            className="px-3.5 py-2 rounded-xl bg-rose-50 dark:bg-rose-950/50 text-rose-600 dark:text-rose-300 text-xs font-bold cursor-pointer"
                          >
                            Withdraw
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* --- RECRUITER DASHBOARD TAB --- */}
        {activeTab === 'recruiter' && (
          <div className="space-y-5">
            <div className="flex items-center justify-between gap-3 flex-wrap">
              <div>
                <h3 className="text-base font-black text-[#0F172A] dark:text-white">Recruiter Dashboard</h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">Manage your vacancies, review applicants, and schedule interviews.</p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setPreviewBeforePublish(false);
                  setIsPublishWizardOpen(true);
                }}
                className="h-10 px-4 rounded-xl bg-gradient-to-r from-[#0284C7] to-[#007AFF] text-white text-xs font-extrabold flex items-center gap-1.5 cursor-pointer shadow-xs"
              >
                <PlusCircle className="w-4 h-4" />
                <span>Publish New Job</span>
              </button>
            </div>

            {/* Live KPI Strip */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {[
                { label: 'Active Vacancies', value: recruiterStats.active, icon: Briefcase },
                { label: 'Pending Approval', value: recruiterStats.pending, icon: Clock },
                { label: 'Applications', value: recruiterStats.applications, icon: Users },
                { label: 'Shortlisted', value: recruiterStats.shortlisted, icon: Award }
              ].map((stat) => {
                const Icon = stat.icon;
                return (
                  <div key={stat.label} className="bg-white dark:bg-[#0F172A] border border-sky-100 dark:border-white/10 rounded-2xl p-4 space-y-1.5">
                    <Icon className="w-4 h-4 text-[#007AFF] dark:text-sky-400" />
                    <p className="text-2xl font-black text-[#0F172A] dark:text-white">{stat.value}</p>
                    <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">{stat.label}</p>
                  </div>
                );
              })}
            </div>

            {/* My Published Jobs */}
            <div className="space-y-3">
              <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-500">
                My Job Advertisements ({effectiveMyPublishedJobs.length})
              </h4>
              {effectiveMyPublishedJobs.length === 0 ? (
                <div className="bg-white dark:bg-[#0F172A] border border-sky-200/70 dark:border-white/10 rounded-3xl p-8 text-center space-y-3">
                  <Building className="w-8 h-8 text-[#007AFF] mx-auto" />
                  <p className="text-sm font-extrabold text-[#0F172A] dark:text-white">No vacancies published yet</p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">Publish your first job listing to start hiring in Jalpaiguri.</p>
                  <button
                    type="button"
                    onClick={() => {
                      setPreviewBeforePublish(false);
                      setIsPublishWizardOpen(true);
                    }}
                    className="px-5 py-2.5 rounded-xl bg-[#007AFF] text-white text-xs font-extrabold cursor-pointer inline-flex items-center gap-1.5"
                  >
                    <PlusCircle className="w-4 h-4" />
                    <span>Publish Your First Job</span>
                  </button>
                </div>
              ) : (
                <div className="space-y-3">
                  {effectiveMyPublishedJobs.map((job: any) => {
                    const modStatus = job.moderationStatus === 'pending' ? 'Pending Approval' : job.moderationStatus === 'rejected' ? 'Rejected' : job.status;
                    return (
                      <div key={job.id} className="bg-white dark:bg-[#0F172A] border border-sky-100 dark:border-white/10 rounded-3xl p-4 space-y-3">
                        <div className="flex items-start justify-between gap-2 flex-wrap">
                          <div>
                            <h5 className="font-extrabold text-sm text-[#0F172A] dark:text-white">{job.title}</h5>
                            <p className="text-xs text-slate-500">{job.companyName || job.company} • {job.locality || 'Jalpaiguri'} • {job.vacancies || 1} vacancies</p>
                          </div>
                          <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-extrabold border capitalize ${statusBadgeClass(modStatus)}`}>
                            {modStatus}
                          </span>
                        </div>
                        <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100 dark:border-white/10">
                          <button
                            type="button"
                            onClick={() => setSelectedJobDetail(job)}
                            className="px-3 py-1.5 rounded-xl bg-sky-50 dark:bg-slate-800 text-[#0369A1] dark:text-sky-300 text-xs font-bold cursor-pointer inline-flex items-center gap-1"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            <span>View</span>
                          </button>
                          {job.status === 'active' ? (
                            <button
                              type="button"
                              onClick={() => handleUpdateJobStatus(job, 'paused')}
                              className="px-3 py-1.5 rounded-xl bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300 text-xs font-bold cursor-pointer inline-flex items-center gap-1"
                            >
                              <PauseCircle className="w-3.5 h-3.5" />
                              <span>Pause</span>
                            </button>
                          ) : job.status === 'paused' ? (
                            <button
                              type="button"
                              onClick={() => handleUpdateJobStatus(job, 'active')}
                              className="px-3 py-1.5 rounded-xl bg-sky-50 dark:bg-sky-950/50 text-[#007AFF] text-xs font-bold cursor-pointer inline-flex items-center gap-1"
                            >
                              <PlayCircle className="w-3.5 h-3.5" />
                              <span>Reopen</span>
                            </button>
                          ) : null}
                          {job.status !== 'closed' && (
                            <button
                              type="button"
                              onClick={() => handleUpdateJobStatus(job, 'closed')}
                              className="px-3 py-1.5 rounded-xl bg-rose-50 dark:bg-rose-950/50 text-rose-600 dark:text-rose-300 text-xs font-bold cursor-pointer inline-flex items-center gap-1"
                            >
                              <Ban className="w-3.5 h-3.5" />
                              <span>Close</span>
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Applications Received */}
            <div className="space-y-3">
              <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-500">
                Applications Received ({effectiveEmployerApplications.length})
              </h4>
              {effectiveEmployerApplications.length === 0 ? (
                <p className="text-xs text-slate-500 dark:text-slate-400 bg-white dark:bg-[#0F172A] border border-slate-200/70 dark:border-white/10 rounded-2xl p-6 text-center">
                  No applications received for your listings yet.
                </p>
              ) : (
                <div className="space-y-3">
                  {effectiveEmployerApplications.map((app: any) => (
                    <div key={app.id} className="bg-white dark:bg-[#0F172A] border border-sky-100 dark:border-white/10 rounded-3xl p-4 space-y-3">
                      <div className="flex items-start justify-between gap-2 flex-wrap">
                        <div>
                          <h5 className="font-extrabold text-sm text-[#0F172A] dark:text-white">{app.applicantName}</h5>
                          <p className="text-xs font-bold text-[#007AFF] dark:text-sky-400">Applied for: {app.jobTitle}</p>
                          <p className="text-[11px] text-slate-500 mt-0.5">
                            {app.applicantPhone ? `Phone: ${app.applicantPhone} • ` : ''}
                            {app.education || 'No education listed'}
                          </p>
                          {app.coverNote && (
                            <p className="text-xs text-slate-600 dark:text-slate-300 mt-1.5 bg-[#FAF8F5] dark:bg-slate-800/60 p-2.5 rounded-xl">
                              {app.coverNote}
                            </p>
                          )}
                        </div>
                        <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-extrabold border ${statusBadgeClass(app.status)}`}>
                          {app.status}
                        </span>
                      </div>

                      {app.status !== 'Withdrawn' && (
                        <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100 dark:border-white/10">
                          {(['Shortlisted', 'Selected', 'Rejected'] as ApplicationStatus[]).map((st) => (
                            <button
                              key={st}
                              type="button"
                              onClick={() => handleUpdateApplicantStatus(app, st)}
                              className={`px-3 py-1.5 rounded-xl text-xs font-bold cursor-pointer ${
                                st === 'Rejected'
                                  ? 'bg-rose-50 dark:bg-rose-950/50 text-rose-600 dark:text-rose-300'
                                  : 'bg-sky-50 dark:bg-sky-950/50 text-[#0369A1] dark:text-sky-300'
                              }`}
                            >
                              {st}
                            </button>
                          ))}
                          <button
                            type="button"
                            onClick={() => {
                              setInterviewTargetApp(app);
                              setInterviewForm({
                                dateTime: app.interviewDetails?.dateTime || '',
                                mode: app.interviewDetails?.mode || 'In-person',
                                locationOrLink: app.interviewDetails?.locationOrLink || '',
                                note: app.interviewDetails?.note || ''
                              });
                            }}
                            className="px-3 py-1.5 rounded-xl bg-[#007AFF] text-white text-xs font-bold cursor-pointer inline-flex items-center gap-1"
                          >
                            <Calendar className="w-3.5 h-3.5" />
                            <span>Schedule Interview</span>
                          </button>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* --- PUBLISH JOB WIZARD MODAL --- */}
      {isPublishWizardOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="bg-white dark:bg-[#0F172A] border border-sky-200/70 dark:border-white/10 rounded-t-3xl sm:rounded-3xl max-w-2xl w-full p-5 sm:p-6 space-y-4 shadow-2xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-white/10">
              <div>
                <h3 className="text-base font-black text-[#0F172A] dark:text-white">
                  {previewBeforePublish ? 'Preview Job Advertisement' : 'Publish a Job in Jalpaiguri'}
                </h3>
                <p className="text-[11px] text-slate-500">
                  {isSandbox ? 'Sandbox test mode — stored locally only.' : 'Reviewed by MYJPG administrators before going live.'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setIsPublishWizardOpen(false);
                  setPreviewBeforePublish(false);
                }}
                className="p-2 rounded-full hover:bg-slate-100 dark:hover:bg-white/10 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {previewBeforePublish ? (
              <div className="space-y-4 text-xs">
                <div className="rounded-2xl bg-sky-50/70 dark:bg-slate-800/60 border border-sky-200/70 dark:border-white/10 p-4 space-y-2">
                  <h4 className="text-base font-black text-[#0F172A] dark:text-white">{publishForm.title || 'Untitled Vacancy'}</h4>
                  <p className="font-bold text-[#007AFF]">{publishForm.companyName}</p>
                  <p className="text-slate-600 dark:text-slate-300">
                    {publishForm.locality}, Jalpaiguri • {publishForm.employmentType} • {publishForm.workMode} • {publishForm.vacancies} open
                  </p>
                  <p className="font-bold text-[#0F172A] dark:text-white">
                    {publishForm.salaryMin && publishForm.salaryMax
                      ? `₹${publishForm.salaryMin} - ₹${publishForm.salaryMax} (${publishForm.salaryPeriod})`
                      : publishForm.salaryNegotiable
                      ? 'Salary Negotiable'
                      : 'Disclosed on Interview'}
                  </p>
                  <p className="whitespace-pre-wrap text-slate-700 dark:text-slate-200 pt-2">{publishForm.description}</p>
                </div>
                <div className="flex justify-end gap-2.5">
                  <button
                    type="button"
                    onClick={() => setPreviewBeforePublish(false)}
                    className="h-11 px-5 rounded-xl bg-slate-100 dark:bg-slate-800 font-bold text-slate-700 dark:text-slate-200 cursor-pointer"
                  >
                    Back to Edit
                  </button>
                  <button
                    type="button"
                    disabled={publishing}
                    onClick={(e) => void handlePublishJob(e)}
                    className="h-11 px-6 rounded-xl bg-gradient-to-r from-[#0284C7] to-[#007AFF] text-white font-extrabold cursor-pointer disabled:opacity-50"
                  >
                    {publishing ? 'Publishing...' : 'Confirm & Publish'}
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={handlePublishJob} className="space-y-3.5 text-xs">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">Job Title *</label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. Sales Executive, Accountant"
                      value={publishForm.title}
                      onChange={(e) => setPublishForm({ ...publishForm, title: e.target.value })}
                      className="w-full p-3 rounded-xl border border-slate-200 dark:border-white/10 bg-[#FAF8F5] dark:bg-slate-800 font-medium text-[#0F172A] dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">Company / Shop Name *</label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. Kadamtala Electronics"
                      value={publishForm.companyName}
                      onChange={(e) => setPublishForm({ ...publishForm, companyName: e.target.value })}
                      className="w-full p-3 rounded-xl border border-slate-200 dark:border-white/10 bg-[#FAF8F5] dark:bg-slate-800 font-medium text-[#0F172A] dark:text-white"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">Category</label>
                    <select
                      value={publishForm.category}
                      onChange={(e) => setPublishForm({ ...publishForm, category: e.target.value })}
                      className="w-full p-3 rounded-xl border border-slate-200 dark:border-white/10 bg-[#FAF8F5] dark:bg-slate-800 font-medium text-[#0F172A] dark:text-white"
                    >
                      {JOB_CATEGORIES.map((c) => (
                        <option key={c} value={c}>{c}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">Employment Type</label>
                    <select
                      value={publishForm.employmentType}
                      onChange={(e) => setPublishForm({ ...publishForm, employmentType: e.target.value })}
                      className="w-full p-3 rounded-xl border border-slate-200 dark:border-white/10 bg-[#FAF8F5] dark:bg-slate-800 font-medium text-[#0F172A] dark:text-white"
                    >
                      {EMPLOYMENT_TYPES.map((et) => (
                        <option key={et} value={et}>{et}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">Work Mode</label>
                    <select
                      value={publishForm.workMode}
                      onChange={(e) => setPublishForm({ ...publishForm, workMode: e.target.value })}
                      className="w-full p-3 rounded-xl border border-slate-200 dark:border-white/10 bg-[#FAF8F5] dark:bg-slate-800 font-medium text-[#0F172A] dark:text-white"
                    >
                      {WORK_MODES.map((m) => (
                        <option key={m} value={m}>{m}</option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div>
                    <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">Min Salary (₹)</label>
                    <input
                      type="number"
                      min={0}
                      placeholder="10000"
                      value={publishForm.salaryMin}
                      onChange={(e) => setPublishForm({ ...publishForm, salaryMin: e.target.value })}
                      className="w-full p-3 rounded-xl border border-slate-200 dark:border-white/10 bg-[#FAF8F5] dark:bg-slate-800 font-medium text-[#0F172A] dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">Max Salary (₹)</label>
                    <input
                      type="number"
                      min={0}
                      placeholder="18000"
                      value={publishForm.salaryMax}
                      onChange={(e) => setPublishForm({ ...publishForm, salaryMax: e.target.value })}
                      className="w-full p-3 rounded-xl border border-slate-200 dark:border-white/10 bg-[#FAF8F5] dark:bg-slate-800 font-medium text-[#0F172A] dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">Period</label>
                    <select
                      value={publishForm.salaryPeriod}
                      onChange={(e) => setPublishForm({ ...publishForm, salaryPeriod: e.target.value })}
                      className="w-full p-3 rounded-xl border border-slate-200 dark:border-white/10 bg-[#FAF8F5] dark:bg-slate-800 font-medium text-[#0F172A] dark:text-white"
                    >
                      {SALARY_PERIODS.map((p) => (
                        <option key={p} value={p}>{p}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">Vacancies</label>
                    <input
                      type="number"
                      min={1}
                      value={publishForm.vacancies}
                      onChange={(e) => setPublishForm({ ...publishForm, vacancies: Number(e.target.value) || 1 })}
                      className="w-full p-3 rounded-xl border border-slate-200 dark:border-white/10 bg-[#FAF8F5] dark:bg-slate-800 font-medium text-[#0F172A] dark:text-white"
                    />
                  </div>
                </div>

                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">Job Description &amp; Responsibilities *</label>
                  <textarea
                    required
                    rows={3}
                    placeholder="Describe role duties, expectations, and qualifications..."
                    value={publishForm.description}
                    onChange={(e) => setPublishForm({ ...publishForm, description: e.target.value })}
                    className="w-full p-3 rounded-xl border border-slate-200 dark:border-white/10 bg-[#FAF8F5] dark:bg-slate-800 font-medium text-[#0F172A] dark:text-white"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">Required Skills (comma-separated)</label>
                    <input
                      type="text"
                      placeholder="e.g. Tally, MS Excel, Communication"
                      value={publishForm.skills}
                      onChange={(e) => setPublishForm({ ...publishForm, skills: e.target.value })}
                      className="w-full p-3 rounded-xl border border-slate-200 dark:border-white/10 bg-[#FAF8F5] dark:bg-slate-800 font-medium text-[#0F172A] dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">Application Deadline</label>
                    <input
                      type="date"
                      value={publishForm.deadline}
                      onChange={(e) => setPublishForm({ ...publishForm, deadline: e.target.value })}
                      className="w-full p-3 rounded-xl border border-slate-200 dark:border-white/10 bg-[#FAF8F5] dark:bg-slate-800 font-medium text-[#0F172A] dark:text-white"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">Jalpaiguri Locality *</label>
                    <select
                      value={publishForm.locality}
                      onChange={(e) => handleSelectLocalityForJob(e.target.value)}
                      className="w-full p-3 rounded-xl border border-slate-200 dark:border-white/10 bg-[#FAF8F5] dark:bg-slate-800 font-medium text-[#0F172A] dark:text-white"
                    >
                      {JALPAIGURI_LOCALITIES.map((l) => (
                        <option key={l.id} value={l.name}>{l.name}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">Workplace Address</label>
                    <input
                      type="text"
                      placeholder="Building, Road, Landmark"
                      value={publishForm.workplaceAddress}
                      onChange={(e) => setPublishForm({ ...publishForm, workplaceAddress: e.target.value })}
                      className="w-full p-3 rounded-xl border border-slate-200 dark:border-white/10 bg-[#FAF8F5] dark:bg-slate-800 font-medium text-[#0F172A] dark:text-white"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">HR Name</label>
                    <input
                      type="text"
                      value={publishForm.hrName}
                      onChange={(e) => setPublishForm({ ...publishForm, hrName: e.target.value })}
                      className="w-full p-3 rounded-xl border border-slate-200 dark:border-white/10 bg-[#FAF8F5] dark:bg-slate-800 font-medium text-[#0F172A] dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">Public HR Email</label>
                    <input
                      type="email"
                      value={publishForm.hrEmail}
                      onChange={(e) => setPublishForm({ ...publishForm, hrEmail: e.target.value })}
                      className="w-full p-3 rounded-xl border border-slate-200 dark:border-white/10 bg-[#FAF8F5] dark:bg-slate-800 font-medium text-[#0F172A] dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">Public HR Phone</label>
                    <input
                      type="tel"
                      placeholder="Optional public contact"
                      value={publishForm.hrPhone}
                      onChange={(e) => setPublishForm({ ...publishForm, hrPhone: e.target.value })}
                      className="w-full p-3 rounded-xl border border-slate-200 dark:border-white/10 bg-[#FAF8F5] dark:bg-slate-800 font-medium text-[#0F172A] dark:text-white"
                    />
                  </div>
                </div>

                <div className="flex flex-wrap justify-end gap-2.5 pt-3 border-t border-slate-100 dark:border-white/10">
                  <button
                    type="button"
                    onClick={() => setIsPublishWizardOpen(false)}
                    className="h-11 px-4 rounded-xl bg-slate-100 dark:bg-slate-800 font-bold text-slate-700 dark:text-slate-300 cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={() => setPreviewBeforePublish(true)}
                    className="h-11 px-4 rounded-xl bg-sky-50 dark:bg-sky-950/60 text-[#0369A1] dark:text-sky-300 border border-sky-200/80 dark:border-sky-800/60 font-bold cursor-pointer"
                  >
                    Preview
                  </button>
                  <button
                    type="submit"
                    disabled={publishing}
                    className="h-11 px-6 rounded-xl bg-gradient-to-r from-[#0284C7] to-[#007AFF] hover:from-[#0369A1] hover:to-blue-700 text-white font-extrabold shadow-xs cursor-pointer disabled:opacity-50"
                  >
                    {publishing ? 'Publishing...' : 'Publish Job'}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {/* --- JOB DETAIL MODAL --- */}
      {selectedJobDetail && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="bg-white dark:bg-[#0F172A] border border-sky-200/70 dark:border-white/10 rounded-t-3xl sm:rounded-3xl max-w-xl w-full p-5 sm:p-6 space-y-4 shadow-2xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-start justify-between gap-2 pb-3 border-b border-slate-100 dark:border-white/10">
              <div>
                <div className="flex flex-wrap items-center gap-1.5 mb-1">
                  <span className="text-[10px] font-extrabold bg-sky-50 dark:bg-sky-950/60 text-[#0369A1] dark:text-sky-300 px-2.5 py-0.5 rounded-full">
                    {selectedJobDetail.employmentType || selectedJobDetail.jobType || 'Full-time'}
                  </span>
                  {selectedJobDetail.workMode && (
                    <span className="text-[10px] font-extrabold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 px-2.5 py-0.5 rounded-full">
                      {selectedJobDetail.workMode}
                    </span>
                  )}
                </div>
                <h3 className="text-lg font-black text-[#0F172A] dark:text-white">{selectedJobDetail.title}</h3>
                <p className="text-xs font-bold text-[#007AFF] dark:text-sky-400">
                  {selectedJobDetail.companyName || selectedJobDetail.company}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedJobDetail(null)}
                className="p-2 rounded-full hover:bg-slate-100 dark:hover:bg-white/10 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3 text-xs text-slate-600 dark:text-slate-300">
              <div className="grid grid-cols-2 gap-2.5 bg-sky-50/70 dark:bg-slate-800/50 p-3.5 rounded-2xl border border-sky-100 dark:border-white/10">
                <div>
                  <span className="text-[10px] font-bold uppercase text-slate-400 block">Salary</span>
                  <strong className="text-[#0F172A] dark:text-white">{selectedJobDetail.salary || 'Competitive'}</strong>
                </div>
                <div>
                  <span className="text-[10px] font-bold uppercase text-slate-400 block">Vacancies</span>
                  <strong className="text-[#0F172A] dark:text-white">{selectedJobDetail.vacancies || 1} Open</strong>
                </div>
                <div>
                  <span className="text-[10px] font-bold uppercase text-slate-400 block">Workplace</span>
                  <strong className="text-[#0F172A] dark:text-white">{selectedJobDetail.locality || selectedJobDetail.location || 'Jalpaiguri'}</strong>
                </div>
                <div>
                  <span className="text-[10px] font-bold uppercase text-slate-400 block">Deadline</span>
                  <strong className="text-[#0F172A] dark:text-white">{selectedJobDetail.deadline || 'Open'}</strong>
                </div>
              </div>

              <div>
                <h4 className="font-extrabold text-[#0F172A] dark:text-white mb-1">Job Description</h4>
                <p className="leading-relaxed whitespace-pre-wrap">{selectedJobDetail.description}</p>
              </div>

              {Array.isArray(selectedJobDetail.skills) && selectedJobDetail.skills.length > 0 && (
                <div>
                  <h4 className="font-extrabold text-[#0F172A] dark:text-white mb-1.5">Required Skills</h4>
                  <div className="flex flex-wrap gap-1.5">
                    {selectedJobDetail.skills.map((s: string) => (
                      <span key={s} className="px-2.5 py-1 rounded-lg bg-sky-50 dark:bg-sky-950/60 text-[#0369A1] dark:text-sky-300 font-bold text-[11px]">
                        {s}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {(selectedJobDetail.hrName || selectedJobDetail.hrEmail || selectedJobDetail.hrPhone) && (
                <div className="rounded-2xl border border-slate-200 dark:border-white/10 p-3.5 space-y-1.5">
                  <h4 className="font-extrabold text-[#0F172A] dark:text-white">Public Recruitment Contact</h4>
                  {selectedJobDetail.hrName && <p>HR: <strong>{selectedJobDetail.hrName}</strong></p>}
                  {selectedJobDetail.hrEmail && (
                    <p className="flex items-center gap-1.5">
                      <Mail className="w-3.5 h-3.5 text-[#007AFF]" />
                      <span>{selectedJobDetail.hrEmail}</span>
                    </p>
                  )}
                  {selectedJobDetail.hrPhone && (
                    <p className="flex items-center gap-1.5">
                      <Phone className="w-3.5 h-3.5 text-[#007AFF]" />
                      <a href={`tel:${selectedJobDetail.hrPhone}`} className="font-bold text-[#007AFF] hover:underline">
                        {selectedJobDetail.hrPhone}
                      </a>
                    </p>
                  )}
                </div>
              )}

              <div className="flex flex-wrap items-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => handleDirections(selectedJobDetail)}
                  className="px-3.5 py-2 rounded-xl bg-sky-50 dark:bg-slate-800 text-[#007AFF] dark:text-sky-300 font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Navigation className="w-3.5 h-3.5" />
                  <span>Get Directions</span>
                </button>
                <button
                  type="button"
                  onClick={() => void handleShareJob(selectedJobDetail)}
                  className="px-3.5 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Share2 className="w-3.5 h-3.5" />
                  <span>Share</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const target = selectedJobDetail;
                    setSelectedJobDetail(null);
                    setReportModalJob(target);
                  }}
                  className="px-3.5 py-2 rounded-xl bg-rose-50 dark:bg-rose-950/50 text-rose-600 dark:text-rose-300 font-bold inline-flex items-center gap-1.5 cursor-pointer ml-auto"
                >
                  <Flag className="w-3.5 h-3.5" />
                  <span>Report</span>
                </button>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-slate-100 dark:border-white/10">
              <button
                type="button"
                onClick={() => handleToggleSaveJob(selectedJobDetail)}
                className="h-11 px-4 rounded-xl border border-sky-200 dark:border-white/10 text-xs font-bold text-[#0369A1] dark:text-sky-300 cursor-pointer inline-flex items-center gap-1.5"
              >
                <Bookmark className={`w-4 h-4 ${effectiveSavedIds.includes(selectedJobDetail.id) ? 'fill-current' : ''}`} />
                <span>{effectiveSavedIds.includes(selectedJobDetail.id) ? 'Saved' : 'Save'}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  const j = selectedJobDetail;
                  setSelectedJobDetail(null);
                  setApplyModalJob(j);
                }}
                className="h-11 px-6 rounded-xl bg-gradient-to-r from-[#0284C7] to-[#007AFF] text-white text-xs font-extrabold shadow-xs cursor-pointer"
              >
                Apply Now
              </button>
            </div>
          </div>
        </div>
      )}

      {/* --- APPLY NOW MODAL --- */}
      {applyModalJob && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="bg-white dark:bg-[#0F172A] border border-sky-200/70 dark:border-white/10 rounded-t-3xl sm:rounded-3xl max-w-md w-full p-5 sm:p-6 space-y-4 shadow-2xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-white/10">
              <div>
                <h3 className="text-base font-black text-[#0F172A] dark:text-white">Apply: {applyModalJob.title}</h3>
                <p className="text-xs font-bold text-[#007AFF]">{applyModalJob.companyName || applyModalJob.company}</p>
              </div>
              <button type="button" onClick={() => setApplyModalJob(null)} className="p-2 rounded-full hover:bg-slate-100 dark:hover:bg-white/10 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleApplySubmit} className="space-y-3 text-xs">
              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">Full Name *</label>
                <input
                  type="text"
                  required
                  value={applicantForm.fullName}
                  onChange={(e) => setApplicantForm({ ...applicantForm, fullName: e.target.value })}
                  className="w-full p-3 rounded-xl border border-slate-200 dark:border-white/10 bg-[#FAF8F5] dark:bg-slate-800 text-[#0F172A] dark:text-white"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">Email *</label>
                  <input
                    type="email"
                    required
                    value={applicantForm.email}
                    onChange={(e) => setApplicantForm({ ...applicantForm, email: e.target.value })}
                    className="w-full p-3 rounded-xl border border-slate-200 dark:border-white/10 bg-[#FAF8F5] dark:bg-slate-800 text-[#0F172A] dark:text-white"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">Phone *</label>
                  <input
                    type="tel"
                    required
                    placeholder="10-digit mobile"
                    value={applicantForm.phone}
                    onChange={(e) => setApplicantForm({ ...applicantForm, phone: e.target.value })}
                    className="w-full p-3 rounded-xl border border-slate-200 dark:border-white/10 bg-[#FAF8F5] dark:bg-slate-800 text-[#0F172A] dark:text-white"
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">Education</label>
                  <input
                    type="text"
                    placeholder="e.g. Graduate, H.S., ITI"
                    value={applicantForm.education}
                    onChange={(e) => setApplicantForm({ ...applicantForm, education: e.target.value })}
                    className="w-full p-3 rounded-xl border border-slate-200 dark:border-white/10 bg-[#FAF8F5] dark:bg-slate-800 text-[#0F172A] dark:text-white"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">Skills</label>
                  <input
                    type="text"
                    placeholder="Comma-separated"
                    value={applicantForm.skills}
                    onChange={(e) => setApplicantForm({ ...applicantForm, skills: e.target.value })}
                    className="w-full p-3 rounded-xl border border-slate-200 dark:border-white/10 bg-[#FAF8F5] dark:bg-slate-800 text-[#0F172A] dark:text-white"
                  />
                </div>
              </div>
              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">Resume / CV (PDF/DOC, max 650 KB)</label>
                <label className="flex items-center justify-center gap-2 p-3 rounded-xl border border-dashed border-sky-300 dark:border-sky-700 bg-sky-50/50 dark:bg-sky-950/30 cursor-pointer font-bold text-[#0369A1] dark:text-sky-300">
                  <Upload className="w-4 h-4" />
                  <span>{resumeFileMeta ? resumeFileMeta.fileName : 'Attach Resume (optional)'}</span>
                  <input type="file" accept=".pdf,.doc,.docx" className="hidden" onChange={handleResumeChange} />
                </label>
                {resumeError && <p className="text-[11px] text-rose-600 mt-1">{resumeError}</p>}
              </div>
              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">Cover Note</label>
                <textarea
                  rows={3}
                  placeholder="Briefly explain why you are a good fit..."
                  value={applicantForm.coverNote}
                  onChange={(e) => setApplicantForm({ ...applicantForm, coverNote: e.target.value })}
                  className="w-full p-3 rounded-xl border border-slate-200 dark:border-white/10 bg-[#FAF8F5] dark:bg-slate-800 text-[#0F172A] dark:text-white"
                />
              </div>

              <div className="flex justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setApplyModalJob(null)}
                  className="h-11 px-4 rounded-xl bg-slate-100 dark:bg-slate-800 font-bold text-slate-700 dark:text-slate-300 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={applying}
                  className="h-11 px-6 rounded-xl bg-gradient-to-r from-[#0284C7] to-[#007AFF] text-white font-extrabold cursor-pointer disabled:opacity-50 inline-flex items-center gap-1.5"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>{applying ? 'Submitting...' : 'Submit Application'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* --- REPORT JOB MODAL --- */}
      {reportModalJob && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleReportJob}
            className="bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-white/10 rounded-3xl max-w-md w-full p-5 space-y-3.5 shadow-2xl text-xs"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-black text-[#0F172A] dark:text-white">Report Job Listing</h3>
              <button type="button" onClick={() => setReportModalJob(null)} className="p-1.5 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            <p className="text-slate-500">Reporting: <strong>{reportModalJob.title}</strong></p>
            <div>
              <label className="block font-bold mb-1">Reason</label>
              <select
                value={reportForm.reason}
                onChange={(e) => setReportForm({ ...reportForm, reason: e.target.value })}
                className="w-full p-2.5 rounded-xl border border-slate-200 dark:border-white/10 bg-[#FAF8F5] dark:bg-slate-800"
              >
                <option>Misleading / Fake Job</option>
                <option>Asking for Money / Scam</option>
                <option>Inappropriate Content</option>
                <option>Outside Jalpaiguri Service Area</option>
                <option>Expired Vacancy</option>
              </select>
            </div>
            <div>
              <label className="block font-bold mb-1">Additional Details</label>
              <textarea
                rows={3}
                value={reportForm.details}
                onChange={(e) => setReportForm({ ...reportForm, details: e.target.value })}
                className="w-full p-2.5 rounded-xl border border-slate-200 dark:border-white/10 bg-[#FAF8F5] dark:bg-slate-800"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setReportModalJob(null)} className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 font-bold cursor-pointer">
                Cancel
              </button>
              <button type="submit" disabled={submittingReport} className="px-5 py-2 rounded-xl bg-rose-600 text-white font-bold cursor-pointer disabled:opacity-50">
                {submittingReport ? 'Submitting...' : 'Submit Report'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* --- INTERVIEW SCHEDULE MODAL --- */}
      {interviewTargetApp && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-white/10 rounded-3xl max-w-md w-full p-5 space-y-3.5 shadow-2xl text-xs">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-black text-[#0F172A] dark:text-white">Schedule Interview</h3>
              <button type="button" onClick={() => setInterviewTargetApp(null)} className="p-1.5 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            <p className="text-slate-500">Candidate: <strong>{interviewTargetApp.applicantName}</strong></p>
            <input
              type="text"
              placeholder="Date & Time (e.g. Tomorrow 11:00 AM)"
              value={interviewForm.dateTime}
              onChange={(e) => setInterviewForm({ ...interviewForm, dateTime: e.target.value })}
              className="w-full p-2.5 rounded-xl border border-slate-200 dark:border-white/10 bg-[#FAF8F5] dark:bg-slate-800"
            />
            <select
              value={interviewForm.mode}
              onChange={(e) => setInterviewForm({ ...interviewForm, mode: e.target.value as any })}
              className="w-full p-2.5 rounded-xl border border-slate-200 dark:border-white/10 bg-[#FAF8F5] dark:bg-slate-800"
            >
              <option value="In-person">In-person</option>
              <option value="Phone">Phone</option>
              <option value="Video Call">Video Call</option>
            </select>
            <input
              type="text"
              placeholder="Office address or meeting link"
              value={interviewForm.locationOrLink}
              onChange={(e) => setInterviewForm({ ...interviewForm, locationOrLink: e.target.value })}
              className="w-full p-2.5 rounded-xl border border-slate-200 dark:border-white/10 bg-[#FAF8F5] dark:bg-slate-800"
            />
            <div className="flex justify-end gap-2 pt-1">
              <button type="button" onClick={() => setInterviewTargetApp(null)} className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 font-bold cursor-pointer">
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void handleUpdateApplicantStatus(interviewTargetApp, 'Interview Scheduled', interviewForm)}
                className="px-5 py-2 rounded-xl bg-[#007AFF] text-white font-bold cursor-pointer"
              >
                Save &amp; Notify
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
