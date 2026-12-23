import { openResidentContact, isDeveloperTestMode, isActiveDeveloperTestSession } from '../../lib/developerTestMode';
import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  ArrowLeft,
  Search,
  Stethoscope,
  Phone,
  Calendar,
  Clock,
  MapPin,
  ShieldCheck,
  Pill,
  Ambulance,
  Hospital,
  Building2,
  FlaskConical,
  Map as MapIcon,
  LayoutList,
  SlidersHorizontal,
  Navigation,
  Bookmark,
  Share2,
  Flag,
  X,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Plus,
  RefreshCw,
  IndianRupee,
  BadgeCheck,
  ExternalLink,
  Truck
} from 'lucide-react';
import { collection, doc, onSnapshot, setDoc } from '../../lib/firestore';
import { db } from '../../lib/firebase';
import { useNav } from '../../context/NavigationContext';
import { useAuth } from '../../context/AuthContext';
import { useLanguage } from '../../context/LanguageContext';
import { useLocation } from '../../context/LocationContext';
import { useTheme } from '../../context/ThemeContext';
import { useApp } from '../../context/AppContext';
import { apiUrl } from '../../lib/apiUrl';
import { calculateHaversineDistance, formatDistanceString } from '../../data/jalpaiguriLocalities';
import { JALPAIGURI_CORE_CENTER } from '../../utils/googleMapsHelpers';
import type { HealthCamp, HealthCampRegistration } from '../../types/healthConnect';
import { subscribePublicHealthCamps, subscribeUserHealthCampRegistrations } from '../../services/healthConnectService';
import { HealthHeroAndActions } from '../health/HealthHeroAndActions';
import { HealthCampsFeedSection } from '../health/HealthCampsFeedSection';
import { HealthCampDetailsView } from '../health/HealthCampDetailsView';
import { HealthCampPublishingWizard } from '../health/HealthCampPublishingWizard';
import { OrganizerHealthCampManager } from '../health/OrganizerHealthCampManager';
import { MyHealthActivityView } from '../health/MyHealthActivityView';
import {
  ConsultationLocation,
  ConsultationSchedule,
  DAYS_OF_WEEK,
  DOCTOR_SPECIALTIES,
  DoctorProfile,
  HealthcareDiscoverySyncState,
  HealthcareEstablishment,
  HealthcareTab
} from '../../types/healthcare';
import {
  buildDirectionsPayload,
  classifyDoctorSpecialty,
  computeDoctorAvailability,
  dedupeDoctorsByPriority,
  dedupeEstablishmentsByPriority,
  facilityTypeLabel,
  formatSessionRange,
  getKolkataNow,
  getRecentDoctorIds,
  getSavedDoctorIds,
  getSavedPharmacyIds,
  pushRecentDoctorId,
  setSavedDoctorIds,
  setSavedPharmacyIds
} from '../../utils/healthcareUtils';
import { HealthcarePhoto } from '../healthcare/HealthcarePhoto';
import { HealthcareMapMarkerItem, HealthcareMapPanel } from '../healthcare/HealthcareMapPanel';

type RadiusFilter = '1' | '3' | '5' | 'all';

function getInitials(name: string): string {
  const clean = name.replace(/^dr\.?\s*/i, '').trim();
  const parts = clean.split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'DR';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function formatDateShort(iso?: string): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
}

export const MedicalView: React.FC = () => {
  const { goBack, navigate, currentView, params } = useNav();
  const { firebaseUser, user } = useAuth();
  const { language } = useLanguage();
  const isBengali = language === 'bn';
  const { location } = useLocation();
  const { isDarkMode } = useTheme();
  const { doctors: legacyDoctors } = useApp();
  const isSandbox = isDeveloperTestMode() || isActiveDeveloperTestSession();

  const initialTab: HealthcareTab =
    currentView === 'pharmacy' || params?.tab === 'pharmacies'
      ? 'pharmacies'
      : params?.tab === 'hospitals'
      ? 'hospitals'
      : params?.tab === 'clinics'
      ? 'clinics'
      : params?.tab === 'diagnostics'
      ? 'diagnostics'
      : params?.tab === 'map'
      ? 'map'
      : params?.tab === 'doctors'
      ? 'doctors'
      : 'all';

  const [activeTab, setActiveTab] = useState<HealthcareTab | 'camps'>(initialTab);
  const [viewMode, setViewMode] = useState<'list' | 'map'>(initialTab === 'map' ? 'map' : 'list');
  const [search, setSearch] = useState('');
  const [selectedSpecialty, setSelectedSpecialty] = useState<string>('All');

  const [healthCamps, setHealthCamps] = useState<HealthCamp[]>([]);
  const [userRegistrations, setUserRegistrations] = useState<Record<string, HealthCampRegistration>>({});
  const [selectedCamp, setSelectedCamp] = useState<HealthCamp | null>(null);
  const [organizeWizardOpen, setOrganizeWizardOpen] = useState(false);
  const [editingCamp, setEditingCamp] = useState<HealthCamp | null>(null);
  const [healthSubView, setHealthSubView] = useState<'feed' | 'my_camps' | 'my_activity'>('feed');

  useEffect(() => {
    const unsubCamps = subscribePublicHealthCamps((list) => setHealthCamps(list));
    const unsubRegs = subscribeUserHealthCampRegistrations(firebaseUser?.uid, (map) => setUserRegistrations(map));
    return () => {
      unsubCamps();
      unsubRegs();
    };
  }, [firebaseUser?.uid]);

  useEffect(() => {
    if (params?.tab === 'doctors' || params?.tab === 'hospitals' || params?.tab === 'pharmacies' || params?.tab === 'clinics' || params?.tab === 'diagnostics' || params?.tab === 'map') {
      setActiveTab(params.tab);
      setViewMode(params.tab === 'map' ? 'map' : 'list');
    }
    if (typeof params?.specialty === 'string' && params.specialty.trim()) {
      setSelectedSpecialty(params.specialty.trim());
    }
    if (typeof params?.query === 'string' && params.query.trim()) {
      setSearch(params.query.trim());
    }
  }, [params?.tab, params?.specialty, params?.query]);
  const [radiusFilter, setRadiusFilter] = useState<RadiusFilter>('all');
  const [sortNearest, setSortNearest] = useState(true);
  const [onlyScheduledToday, setOnlyScheduledToday] = useState(false);
  const [onlyConfirmedAvail, setOnlyConfirmedAvail] = useState(false);
  const [onlyVerifiedDoctors, setOnlyVerifiedDoctors] = useState(false);
  const [onlyOpenPharmacies, setOnlyOpenPharmacies] = useState(false);
  const [onlyGovtHospitals, setOnlyGovtHospitals] = useState(false);
  const [onlyPrivateClinics, setOnlyPrivateClinics] = useState(false);
  const [showFilters, setShowFilters] = useState(false);
  const [focusedMapId, setFocusedMapId] = useState<string | null>(null);

  // Live Firestore collections
  const [fsDoctors, setFsDoctors] = useState<DoctorProfile[]>([]);
  const [fsPharmacies, setFsPharmacies] = useState<HealthcareEstablishment[]>([]);
  const [fsHospitals, setFsHospitals] = useState<HealthcareEstablishment[]>([]);
  const [fsClinics, setFsClinics] = useState<HealthcareEstablishment[]>([]);
  const [fsDiagnostics, setFsDiagnostics] = useState<HealthcareEstablishment[]>([]);
  const [locations, setLocations] = useState<ConsultationLocation[]>([]);
  const [schedules, setSchedules] = useState<ConsultationSchedule[]>([]);

  // Backend discovery cache
  const [discoveredEstablishments, setDiscoveredEstablishments] = useState<HealthcareEstablishment[]>([]);
  const [syncState, setSyncState] = useState<HealthcareDiscoverySyncState | null>(null);
  const [loadingDiscovery, setLoadingDiscovery] = useState(true);
  const [discoveryError, setDiscoveryError] = useState<string | null>(null);

  // Saved / Recent
  const [savedDoctors, setSavedDoctors] = useState<string[]>(() => getSavedDoctorIds());
  const [savedPharmacies, setSavedPharmacies] = useState<string[]>(() => getSavedPharmacyIds());
  const [recentDoctors, setRecentDoctors] = useState<string[]>(() => getRecentDoctorIds());

  // Detail & action modals
  const [selectedDoctor, setSelectedDoctor] = useState<DoctorProfile | null>(null);
  const [doctorModalTab, setDoctorModalTab] = useState<'chambers' | 'schedule' | 'about'>('chambers');
  const [selectedEstablishment, setSelectedEstablishment] = useState<HealthcareEstablishment | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const [reportModal, setReportModal] = useState<{
    reportType: 'incorrect_info' | 'schedule_correction' | 'doctor_listing_request' | 'closed_listing';
    targetType?: 'doctor' | 'pharmacy' | 'hospital' | 'clinic' | 'diagnostic_centre';
    targetId?: string;
    targetName: string;
  } | null>(null);
  const [reportReason, setReportReason] = useState('Incorrect consultation timing');
  const [reportDetails, setReportDetails] = useState('');
  const [reportScheduleText, setReportScheduleText] = useState('');
  const [reportPhone, setReportPhone] = useState(user?.phone || '');
  const [submittingReport, setSubmittingReport] = useState(false);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(null), 2800);
  }, []);

  useEffect(() => {
    if (currentView === 'pharmacy') {
      setActiveTab('pharmacies');
      setViewMode('list');
    }
  }, [currentView]);

  const userLat =
    typeof location?.lat === 'number' && Number.isFinite(location.lat)
      ? location.lat
      : JALPAIGURI_CORE_CENTER.lat;
  const userLng =
    typeof location?.lng === 'number' && Number.isFinite(location.lng)
      ? location.lng
      : JALPAIGURI_CORE_CENTER.lng;
  const localityDisplay =
    location?.locality || location?.addressDetails?.neighbourhood || 'Jalpaiguri';

  // Load Firestore real-time healthcare collections
  useEffect(() => {
    if (!db) return;
    const unsubs: Array<() => void> = [];

    const bind = <T,>(colName: string, setter: (rows: T[]) => void, mapper?: (id: string, d: any) => T) => {
      try {
        unsubs.push(
          onSnapshot(
            collection(db, colName),
            (snap) => {
              const items = snap.docs.map((docSnap) =>
                mapper ? mapper(docSnap.id, docSnap.data()) : ({ id: docSnap.id, ...docSnap.data() } as T)
              );
              setter(items);
            },
            () => {}
          )
        );
      } catch {}
    };

    bind<DoctorProfile>('doctors', setFsDoctors, (id, d) => ({
      id,
      name: String(d.name || ''),
      nameBengali: d.nameBengali,
      qualifications: String(d.qualifications || ''),
      specialty: classifyDoctorSpecialty(String(d.specialty || d.qualifications || '')),
      specialties: Array.isArray(d.specialties) ? d.specialties : undefined,
      registrationNumber: d.registrationNumber,
      experienceYears: typeof d.experienceYears === 'number' ? d.experienceYears : null,
      experienceText: d.experienceText || d.experience,
      bio: d.bio,
      photoUrl: d.photoUrl || d.avatarUrl,
      languages: Array.isArray(d.languages) ? d.languages : undefined,
      primaryLocationId: d.primaryLocationId,
      primaryChamberName: d.primaryChamberName || d.clinic || d.medicalCentre,
      address: d.address,
      locality: d.locality,
      lat: typeof d.lat === 'number' ? d.lat : undefined,
      lng: typeof d.lng === 'number' ? d.lng : undefined,
      phone: d.phone,
      consultationFee: typeof d.consultationFee === 'number' ? d.consultationFee : null,
      feeText: d.feeText || d.fee,
      isVerified: Boolean(d.isVerified ?? d.verified),
      verificationStatus: d.verificationStatus || (d.verified ? 'admin_verified' : 'pending_verification'),
      published: d.published !== false,
      isArchived: Boolean(d.isArchived),
      mergedIntoId: d.mergedIntoId,
      source: d.source || {
        sourceType: 'admin_manual',
        sourceName: 'MYJPG Healthcare Directory',
        retrievedAt: d.updatedAt || d.createdAt || new Date().toISOString(),
        lastVerifiedAt: d.lastVerifiedAt,
        verificationStatus: d.verificationStatus || (d.verified ? 'admin_verified' : 'pending_verification')
      },
      sourcePriority: d.sourcePriority || (d.verified || d.isVerified ? 1 : 3),
      createdAt: d.createdAt,
      updatedAt: d.updatedAt
    }));

    bind<HealthcareEstablishment>('pharmacies', setFsPharmacies, (id, d) => ({
      ...d,
      id,
      type: 'pharmacy',
      categoryLabel: 'Pharmacy',
      published: d.published !== false,
      sourcePriority: d.sourcePriority || (d.isVerified ? 1 : 2)
    }));
    bind<HealthcareEstablishment>('hospitals', setFsHospitals, (id, d) => ({
      ...d,
      id,
      type: d.type || (d.isGovernment ? 'government_hospital' : 'hospital'),
      categoryLabel: facilityTypeLabel(d.type || (d.isGovernment ? 'government_hospital' : 'hospital')),
      published: d.published !== false,
      sourcePriority: d.sourcePriority || (d.isVerified ? 1 : 2)
    }));
    bind<HealthcareEstablishment>('clinics', setFsClinics, (id, d) => ({
      ...d,
      id,
      type: d.type || 'private_clinic',
      categoryLabel: facilityTypeLabel(d.type || 'private_clinic'),
      published: d.published !== false,
      sourcePriority: d.sourcePriority || (d.isVerified ? 1 : 2)
    }));
    bind<HealthcareEstablishment>('diagnosticCentres', setFsDiagnostics, (id, d) => ({
      ...d,
      id,
      type: 'diagnostic_centre',
      categoryLabel: 'Diagnostic Centre',
      published: d.published !== false,
      sourcePriority: d.sourcePriority || (d.isVerified ? 1 : 2)
    }));
    bind<ConsultationLocation>('consultationLocations', setLocations);
    bind<ConsultationSchedule>('consultationSchedules', setSchedules);

    return () => {
      unsubs.forEach((fn) => fn());
    };
  }, []);

  const fetchDiscovery = useCallback(async (force = false) => {
    setLoadingDiscovery(true);
    setDiscoveryError(null);
    try {
      const resp = await fetch(apiUrl(force ? '/api/healthcare/discover?force=1' : '/api/healthcare/discover'));
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      const data = await resp.json();
      if (Array.isArray(data?.establishments)) {
        setDiscoveredEstablishments(data.establishments);
      }
      if (data?.syncState) setSyncState(data.syncState);
    } catch (err: any) {
      setDiscoveryError(
        isBengali
          ? 'অনলাইন ডিসকভারি এই মুহূর্তে লোড করা যায়নি; যাচাইকৃত তালিকা দেখানো হচ্ছে।'
          : 'Live directory discovery is temporarily unavailable; showing verified local records.'
      );
    } finally {
      setLoadingDiscovery(false);
    }
  }, [isBengali]);

  useEffect(() => {
    void fetchDiscovery(false);
  }, [fetchDiscovery]);

  // Merge published doctors (Firestore + any legacy AppContext records not yet migrated)
  const allDoctors = useMemo(() => {
    const legacyMapped: DoctorProfile[] = (legacyDoctors || [])
      .filter((d) => !fsDoctors.some((fd) => fd.id === d.id))
      .map((d) => ({
        id: d.id,
        name: d.name,
        qualifications: d.qualifications || '',
        specialty: classifyDoctorSpecialty(d.specialty || ''),
        experienceText: d.experience,
        photoUrl: d.avatarUrl,
        primaryChamberName: d.clinic || d.medicalCentre,
        address: d.address,
        phone: d.phone,
        feeText: d.fee,
        isVerified: Boolean(d.verified),
        verificationStatus: d.verified ? 'admin_verified' : 'pending_verification',
        published: true,
        source: {
          sourceType: 'admin_manual',
          sourceName: 'MYJPG Directory',
          retrievedAt: new Date().toISOString(),
          verificationStatus: d.verified ? 'admin_verified' : 'pending_verification'
        },
        sourcePriority: d.verified ? 1 : 3
      }));

    const merged = dedupeDoctorsByPriority(
      fsDoctors.filter((d) => d.published && !d.isArchived && !d.mergedIntoId),
      legacyMapped
    );

    return merged.map((docItem) => {
      const docLocs = locations.filter((l) => l.doctorId === docItem.id && l.published !== false);
      const primaryLoc = docLocs.find((l) => l.isPrimary) || docLocs[0];
      const lat = primaryLoc?.lat ?? docItem.lat;
      const lng = primaryLoc?.lng ?? docItem.lng;
      const distanceKm =
        typeof lat === 'number' && typeof lng === 'number' && Number.isFinite(lat) && Number.isFinite(lng)
          ? calculateHaversineDistance(userLat, userLng, lat, lng)
          : undefined;
      return {
        ...docItem,
        lat,
        lng,
        primaryChamberName: primaryLoc?.establishmentName || docItem.primaryChamberName,
        address: primaryLoc?.address || docItem.address,
        locality: primaryLoc?.locality || docItem.locality,
        phone: primaryLoc?.appointmentPhone || docItem.phone,
        feeText:
          primaryLoc?.feeText ||
          (typeof primaryLoc?.consultationFee === 'number' ? `₹${primaryLoc.consultationFee}` : docItem.feeText),
        distanceKm,
        distanceText: typeof distanceKm === 'number' ? formatDistanceString(distanceKm) : undefined
      };
    });
  }, [fsDoctors, legacyDoctors, locations, userLat, userLng]);

  const allEstablishments = useMemo(() => {
    const verified = [...fsPharmacies, ...fsHospitals, ...fsClinics, ...fsDiagnostics].filter(
      (e) => e.published && !e.isArchived
    );
    const merged = dedupeEstablishmentsByPriority(verified, discoveredEstablishments);
    return merged.map((est) => {
      const hasCoords = typeof est.lat === 'number' && typeof est.lng === 'number' && Number.isFinite(est.lat) && Number.isFinite(est.lng);
      const distanceKm = hasCoords ? calculateHaversineDistance(userLat, userLng, est.lat, est.lng) : undefined;
      return {
        ...est,
        distanceKm,
        distanceText: typeof distanceKm === 'number' ? formatDistanceString(distanceKm) : undefined
      };
    });
  }, [fsPharmacies, fsHospitals, fsClinics, fsDiagnostics, discoveredEstablishments, userLat, userLng]);

  const schedulesByDoctor = useMemo(() => {
    const map = new Map<string, ConsultationSchedule[]>();
    for (const s of schedules) {
      if (s.status !== 'published') continue;
      const arr = map.get(s.doctorId) || [];
      arr.push(s);
      map.set(s.doctorId, arr);
    }
    return map;
  }, [schedules]);

  const locationsByDoctor = useMemo(() => {
    const map = new Map<string, ConsultationLocation[]>();
    for (const l of locations) {
      if (l.published === false) continue;
      const arr = map.get(l.doctorId) || [];
      arr.push(l);
      map.set(l.doctorId, arr);
    }
    return map;
  }, [locations]);

  const doctorCountByEstablishment = useMemo(() => {
    const map = new Map<string, number>();
    const seen = new Map<string, Set<string>>();
    for (const l of locations) {
      if (l.published === false) continue;
      if (!seen.has(l.establishmentId)) seen.set(l.establishmentId, new Set());
      seen.get(l.establishmentId)!.add(l.doctorId);
    }
    seen.forEach((set, estId) => map.set(estId, set.size));
    return map;
  }, [locations]);

  // Filtering
  const withinRadius = useCallback(
    (dist?: number) => {
      if (radiusFilter === 'all') return true;
      if (typeof dist !== 'number') return false;
      return dist <= Number(radiusFilter);
    },
    [radiusFilter]
  );

  const searchQ = search.trim().toLowerCase();

  const filteredDoctors = useMemo(() => {
    const rows = allDoctors.filter((d) => {
      if (selectedSpecialty !== 'All') {
        const specs = [d.specialty, ...(d.specialties || [])].map((x) => x.toLowerCase());
        if (!specs.includes(selectedSpecialty.toLowerCase())) return false;
      }
      if (!withinRadius(d.distanceKm)) return false;
      if (onlyVerifiedDoctors && !d.isVerified) return false;
      const avail = computeDoctorAvailability(schedulesByDoctor.get(d.id) || []);
      if (onlyScheduledToday && avail.status !== 'scheduled_today' && avail.status !== 'in_hours') return false;
      if (onlyConfirmedAvail && !avail.isConfirmedLive) return false;
      if (searchQ) {
        const docLocNames = (locationsByDoctor.get(d.id) || [])
          .map((l) => `${l.establishmentName} ${l.address} ${l.locality}`)
          .join(' ');
        const hay = `${d.name} ${d.nameBengali || ''} ${d.specialty} ${d.qualifications} ${d.primaryChamberName || ''} ${d.address || ''} ${d.locality || ''} ${docLocNames}`.toLowerCase();
        if (!hay.includes(searchQ)) return false;
      }
      return true;
    });
    if (sortNearest) {
      rows.sort((a, b) => (a.distanceKm ?? 999) - (b.distanceKm ?? 999));
    }
    return rows;
  }, [
    allDoctors,
    selectedSpecialty,
    withinRadius,
    onlyVerifiedDoctors,
    onlyScheduledToday,
    onlyConfirmedAvail,
    schedulesByDoctor,
    locationsByDoctor,
    searchQ,
    sortNearest
  ]);

  const filteredEstablishments = useMemo(() => {
    const rows = allEstablishments.filter((e) => {
      if (activeTab === 'pharmacies' && e.type !== 'pharmacy') return false;
      if (activeTab === 'hospitals' && !['hospital', 'government_hospital', 'nursing_home'].includes(e.type)) {
        return false;
      }
      if (activeTab === 'clinics' && !['private_clinic', 'polyclinic', 'chamber'].includes(e.type)) {
        return false;
      }
      if (activeTab === 'diagnostics' && e.type !== 'diagnostic_centre') return false;
      if ((activeTab === 'emergency' || activeTab === 'ambulance') && !e.hasEmergency && !e.hasAmbulance && e.type !== 'government_hospital') {
        return false;
      }
      if (!withinRadius(e.distanceKm)) return false;
      if (onlyOpenPharmacies && e.type === 'pharmacy' && e.isOpenNow !== true && !e.is24Hours) return false;
      if (onlyGovtHospitals && e.type !== 'government_hospital') return false;
      if (onlyPrivateClinics && !['private_clinic', 'polyclinic', 'chamber'].includes(e.type)) return false;
      if (searchQ) {
        const hay = `${e.name} ${e.nameBengali || ''} ${e.categoryLabel} ${e.address} ${e.locality}`.toLowerCase();
        if (!hay.includes(searchQ)) return false;
      }
      return true;
    });
    if (sortNearest) {
      rows.sort((a, b) => (a.distanceKm ?? 999) - (b.distanceKm ?? 999));
    }
    return rows;
  }, [
    allEstablishments,
    activeTab,
    withinRadius,
    onlyOpenPharmacies,
    onlyGovtHospitals,
    onlyPrivateClinics,
    searchQ,
    sortNearest
  ]);

  const mapMarkers = useMemo<HealthcareMapMarkerItem[]>(() => {
    const items: HealthcareMapMarkerItem[] = [];
    if (activeTab === 'all' || activeTab === 'doctors' || activeTab === 'map') {
      for (const d of filteredDoctors) {
        const docLocs = locationsByDoctor.get(d.id) || [];
        if (docLocs.length > 0) {
          for (const loc of docLocs) {
            items.push({
              id: `loc_${loc.id}`,
              kind: 'doctor_chamber',
              title: `${d.name} (${loc.establishmentName})`,
              subtitle: d.specialty,
              address: loc.address,
              lat: loc.lat,
              lng: loc.lng,
              placeId: loc.placeId,
              phone: loc.appointmentPhone || d.phone,
              distanceText: d.distanceText,
              isVerified: d.isVerified,
              payloadType: 'doctor',
              payloadId: d.id
            });
          }
        } else if (typeof d.lat === 'number' && typeof d.lng === 'number') {
          items.push({
            id: `doc_${d.id}`,
            kind: 'doctor_chamber',
            title: d.name,
            subtitle: d.specialty,
            address: d.address || `${d.locality || 'Jalpaiguri'}`,
            lat: d.lat,
            lng: d.lng,
            phone: d.phone,
            distanceText: d.distanceText,
            isVerified: d.isVerified,
            payloadType: 'doctor',
            payloadId: d.id
          });
        }
      }
    }
    if (activeTab !== 'doctors') {
      for (const e of filteredEstablishments) {
        items.push({
          id: `est_${e.id}`,
          kind: e.type,
          title: e.name,
          subtitle: e.categoryLabel,
          address: e.address,
          lat: e.lat,
          lng: e.lng,
          placeId: e.placeId,
          phone: e.phone || e.emergencyPhone,
          distanceText: e.distanceText,
          hasEmergency: e.hasEmergency,
          isVerified: e.isVerified,
          payloadType: 'establishment',
          payloadId: e.id
        });
      }
    }
    return items;
  }, [activeTab, filteredDoctors, filteredEstablishments, locationsByDoctor]);

  const handleToggleSaveDoctor = (docItem: DoctorProfile) => {
    const exists = savedDoctors.includes(docItem.id);
    const next = exists ? savedDoctors.filter((id) => id !== docItem.id) : [docItem.id, ...savedDoctors];
    setSavedDoctors(next);
    setSavedDoctorIds(next);
    showToast(exists ? 'Removed from saved doctors' : 'Doctor saved');
  };

  const handleToggleSavePharmacy = (est: HealthcareEstablishment) => {
    const exists = savedPharmacies.includes(est.id);
    const next = exists ? savedPharmacies.filter((id) => id !== est.id) : [est.id, ...savedPharmacies];
    setSavedPharmacies(next);
    setSavedPharmacyIds(next);
    showToast(exists ? 'Removed from saved places' : 'Saved to favourites');
  };

  const handleOpenDoctor = (d: DoctorProfile, tab: 'chambers' | 'schedule' | 'about' = 'chambers') => {
    pushRecentDoctorId(d.id);
    setRecentDoctors(getRecentDoctorIds());
    setDoctorModalTab(tab);
    setSelectedDoctor(d);
  };

  const handleShare = (title: string, text: string) => {
    if (navigator.share) {
      navigator.share({ title: `${title} • MYJPG`, text, url: window.location.href }).catch(() => {});
    } else if (navigator.clipboard) {
      navigator.clipboard.writeText(text);
      showToast('Details copied to clipboard');
    }
  };

  const handleDirections = (opts: {
    id: string;
    name: string;
    categoryLabel: string;
    address: string;
    lat?: number;
    lng?: number;
    placeId?: string;
    phone?: string;
    distanceText?: string;
  }) => {
    if (typeof opts.lat !== 'number' || typeof opts.lng !== 'number') {
      showToast('Map coordinates are not yet verified for this location.');
      return;
    }
    navigate(
      'maps-explorer',
      buildDirectionsPayload({
        id: opts.id,
        name: opts.name,
        categoryLabel: opts.categoryLabel,
        address: opts.address,
        lat: opts.lat,
        lng: opts.lng,
        placeId: opts.placeId,
        phone: opts.phone,
        distanceText: opts.distanceText
      })
    );
  };

  const handleSubmitReport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reportModal) return;
    if (isSandbox) {
      setReportModal(null);
      setReportDetails('');
      setReportScheduleText('');
      showToast('Recorded in Developer Test Mode sandbox.');
      return;
    }
    if (!firebaseUser) {
      showToast('Please sign in to submit.');
      navigate('auth');
      return;
    }
    setSubmittingReport(true);
    try {
      const id = `hrep_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      await setDoc(doc(db, 'healthcareReports', id), {
        id,
        reportType: reportModal.reportType,
        targetType: reportModal.targetType || null,
        targetId: reportModal.targetId || null,
        targetName: reportModal.targetName,
        reporterUid: firebaseUser.uid,
        reporterName: user?.name || firebaseUser.displayName || 'Citizen',
        reporterPhone: reportPhone.trim() || null,
        reason: reportReason,
        details: reportDetails.trim(),
        proposedScheduleText: reportScheduleText.trim() || null,
        status: 'open',
        createdAt: new Date().toISOString()
      });
      setReportModal(null);
      setReportDetails('');
      setReportScheduleText('');
      showToast('Submitted for administrator verification. Thank you!');
    } catch {
      showToast('Could not submit right now. Please try again.');
    } finally {
      setSubmittingReport(false);
    }
  };

  const clearAllFilters = () => {
    setSearch('');
    setSelectedSpecialty('All');
    setRadiusFilter('all');
    setOnlyScheduledToday(false);
    setOnlyConfirmedAvail(false);
    setOnlyVerifiedDoctors(false);
    setOnlyOpenPharmacies(false);
    setOnlyGovtHospitals(false);
    setOnlyPrivateClinics(false);
  };

  const activeFilterCount =
    (radiusFilter !== 'all' ? 1 : 0) +
    (onlyScheduledToday ? 1 : 0) +
    (onlyConfirmedAvail ? 1 : 0) +
    (onlyVerifiedDoctors ? 1 : 0) +
    (onlyOpenPharmacies ? 1 : 0) +
    (onlyGovtHospitals ? 1 : 0) +
    (onlyPrivateClinics ? 1 : 0);

  const tabs: Array<{ id: HealthcareTab | 'camps'; labelEn: string; labelBn: string; icon: React.ComponentType<any> }> = [
    { id: 'all', labelEn: 'All', labelBn: 'সব', icon: Stethoscope },
    { id: 'doctors', labelEn: 'Doctors', labelBn: 'ডাক্তার', icon: Stethoscope },
    { id: 'pharmacies', labelEn: 'Pharmacies', labelBn: 'ফার্মেসি', icon: Pill },
    { id: 'hospitals', labelEn: 'Hospitals', labelBn: 'হাসপাতাল', icon: Hospital },
    { id: 'clinics', labelEn: 'Private Clinics', labelBn: 'ক্লিনিক', icon: Building2 },
    { id: 'diagnostics', labelEn: 'Diagnostic Centres', labelBn: 'ডায়াগনস্টিক', icon: FlaskConical },
    { id: 'camps', labelEn: 'Health Camps', labelBn: 'স্বাস্থ্য শিবির', icon: Calendar },
    { id: 'emergency', labelEn: 'Emergency & Ambulance', labelBn: 'জরুরি ও অ্যাম্বুলেন্স', icon: Ambulance },
    { id: 'map', labelEn: 'Nearby Map', labelBn: 'ম্যাপ', icon: MapIcon }
  ];

  const isScheduleStale = (iso?: string): boolean => {
    if (!iso) return true;
    const ms = new Date(iso).getTime();
    if (Number.isNaN(ms)) return true;
    return Date.now() - ms > 30 * 24 * 60 * 60 * 1000;
  };

  const todayMeta = getKolkataNow();
  const recentDoctorProfiles = useMemo(
    () =>
      recentDoctors
        .map((id) => allDoctors.find((d) => d.id === id))
        .filter((x): x is NonNullable<typeof x> => Boolean(x))
        .slice(0, 6),
    [recentDoctors, allDoctors]
  );

  // Doctors linked to currently selected establishment (for pharmacy/clinic/hospital detail view)
  const doctorsAtSelectedEstablishment = useMemo(() => {
    if (!selectedEstablishment) return [];
    const matchedLocs = locations.filter(
      (l) =>
        l.published !== false &&
        (l.establishmentId === selectedEstablishment.id ||
          (selectedEstablishment.placeId && l.placeId === selectedEstablishment.placeId))
    );
    return matchedLocs
      .map((loc) => {
        const docItem = allDoctors.find((d) => d.id === loc.doctorId);
        if (!docItem) return null;
        const locSchedules = schedules.filter((s) => s.locationId === loc.id && s.status === 'published');
        return { location: loc, doctor: docItem, schedules: locSchedules };
      })
      .filter(Boolean) as Array<{
      location: ConsultationLocation;
      doctor: DoctorProfile;
      schedules: ConsultationSchedule[];
    }>;
  }, [selectedEstablishment, locations, allDoctors, schedules]);

  const isHealthHome = activeTab === 'all' && viewMode === 'list' && !search.trim() && !selectedDoctor && !selectedEstablishment && !selectedCamp && !organizeWizardOpen && !editingCamp;
  const nearbyHomeEntries = [
    ...allDoctors.slice(0, 3).map((doctor) => ({ kind: 'doctor' as const, id: doctor.id, title: doctor.name, subtitle: doctor.specialty, address: doctor.address || doctor.primaryChamberName || localityDisplay, doctor })),
    ...allEstablishments.slice(0, 5).map((place) => ({ kind: 'place' as const, id: place.id, title: place.name, subtitle: place.categoryLabel, address: place.address || place.locality, place }))
  ].slice(0, 5);

  return (
    <div className="w-full min-h-full bg-gradient-to-b from-[#EFF6FF] via-[#F7FBFF] to-white dark:from-[#060E1F] dark:via-[#0B1730] dark:to-[#071022] pb-28 select-none overflow-x-clip">
      {/* Light-Blue / Cyan Gradient Header (Navy in Dark Mode) */}
      <header className="sticky top-0 z-30 bg-gradient-to-br from-[#DBEAFE]/95 via-[#E0F2FE]/95 to-white/95 dark:from-[#0A1B38]/95 dark:via-[#0D2144]/95 dark:to-[#08152C]/95 backdrop-blur-lg border-b border-sky-200/80 dark:border-sky-800/40 shadow-xs">
        <div className="max-w-5xl mx-auto px-4 pt-3 pb-2.5 space-y-2.5">
          {/* Top Row */}
          <div className="flex items-center justify-between gap-2.5">
            <div className="flex items-center gap-2.5 min-w-0">
              <button
                type="button"
                onClick={goBack}
                aria-label="Go Back"
                className="w-10 h-10 shrink-0 rounded-full bg-white dark:bg-[#132647] border border-sky-200 dark:border-sky-700/50 flex items-center justify-center text-slate-800 dark:text-white shadow-xs active:scale-95 transition-all cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4 stroke-[2.5]" />
              </button>
              <div className="min-w-0">
                <h1 className="text-base sm:text-lg font-black text-slate-900 dark:text-white leading-tight">
                  {isBengali ? 'এমওয়াইজেপিজি হেলথ' : 'MYJPG Health'}
                </h1>
                <p className="text-[11px] font-bold text-sky-700 dark:text-sky-300 flex items-center gap-1">
                  <MapPin className="w-3 h-3 shrink-0" />
                  <span>{localityDisplay}, Jalpaiguri</span>
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() =>
                  setReportModal({
                    reportType: 'doctor_listing_request',
                    targetName: 'New Doctor / Chamber Listing'
                  })
                }
                title="Request Doctor Listing"
                className="w-9 h-9 rounded-full bg-white dark:bg-[#132647] border border-sky-200 dark:border-sky-700/50 text-sky-700 dark:text-sky-200 flex items-center justify-center active:scale-95 transition-all cursor-pointer"
              >
                <Plus className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => navigate('emergency')}
                className="px-3 py-2 rounded-full bg-red-600 hover:bg-red-700 text-white text-[11px] font-black flex items-center gap-1 shadow-sm shadow-red-600/25 active:scale-95 transition-all cursor-pointer"
              >
                <Ambulance className="w-3.5 h-3.5" />
                <span>{isBengali ? 'জরুরি' : 'SOS'}</span>
              </button>
            </div>
          </div>

          {/* Prominent Search Bar + Filter + List/Map Buttons */}
          <div className="flex items-center gap-2">
            <div className="flex-1 min-w-0 bg-white dark:bg-[#10203D] border border-sky-200 dark:border-sky-700/50 rounded-2xl px-3 py-2.5 flex items-center gap-2 shadow-xs">
              <Search className="w-4 h-4 text-sky-600 dark:text-sky-300 shrink-0" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={
                  isBengali
                    ? 'ডাক্তার, বিভাগ, ফার্মেসি, হাসপাতাল বা এলাকা...'
                    : 'Doctor, specialty, pharmacy, hospital, locality...'
                }
                className="w-full min-w-0 text-xs font-semibold text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-sky-300/50 bg-transparent focus:outline-none"
              />
              {search && (
                <button
                  type="button"
                  onClick={() => setSearch('')}
                  className="text-slate-400 hover:text-slate-600 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
            <button
              type="button"
              onClick={() => setShowFilters(true)}
              className="relative px-3 py-2.5 rounded-2xl bg-white dark:bg-[#10203D] border border-sky-200 dark:border-sky-700/50 text-sky-700 dark:text-sky-200 flex items-center gap-1 text-xs font-extrabold active:scale-95 transition-all cursor-pointer shrink-0"
              aria-label="Filters"
            >
              <SlidersHorizontal className="w-4 h-4" />
              {activeFilterCount > 0 && (
                <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-sky-600 text-white text-[9px] font-black flex items-center justify-center">
                  {activeFilterCount}
                </span>
              )}
            </button>
          </div>

          {/* Separate List View & Map View Buttons */}
          {!isHealthHome && <>
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  setViewMode('list');
                  if (activeTab === 'map') setActiveTab('all');
                }}
                className={`px-3.5 py-1.5 rounded-xl text-xs font-extrabold inline-flex items-center gap-1.5 transition-all cursor-pointer ${
                  viewMode === 'list' && activeTab !== 'map'
                    ? 'bg-gradient-to-r from-sky-500 to-blue-600 text-white shadow-sm'
                    : 'bg-white dark:bg-[#10203D] border border-sky-200 dark:border-sky-700/50 text-slate-700 dark:text-sky-100'
                }`}
              >
                <LayoutList className="w-3.5 h-3.5" />
                <span>{isBengali ? 'লিস্ট ভিউ' : 'List View'}</span>
              </button>
              <button
                type="button"
                onClick={() => setViewMode('map')}
                className={`px-3.5 py-1.5 rounded-xl text-xs font-extrabold inline-flex items-center gap-1.5 transition-all cursor-pointer ${
                  viewMode === 'map' || activeTab === 'map'
                    ? 'bg-gradient-to-r from-sky-500 to-cyan-600 text-white shadow-sm'
                    : 'bg-white dark:bg-[#10203D] border border-sky-200 dark:border-sky-700/50 text-slate-700 dark:text-sky-100'
                }`}
              >
                <MapIcon className="w-3.5 h-3.5" />
                <span>{isBengali ? 'ম্যাপ ভিউ' : 'Map View'}</span>
              </button>
            </div>

            <button
              type="button"
              onClick={() => void fetchDiscovery(true)}
              className="inline-flex items-center gap-1 text-[11px] font-bold text-sky-700 dark:text-sky-300 cursor-pointer"
              disabled={loadingDiscovery}
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loadingDiscovery ? 'animate-spin' : ''}`} />
              <span>{isBengali ? 'রিফ্রেশ' : 'Refresh'}</span>
            </button>
          </div>

          {/* Primary Healthcare Navigation Tabs */}
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5 -mx-1 px-1">
            {tabs.map((tab) => {
              const Icon = tab.icon;
              const isSelected = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    setActiveTab(tab.id);
                    setViewMode(tab.id === 'map' ? 'map' : 'list');
                  }}
                  className={`shrink-0 px-3.5 py-2 rounded-2xl text-xs font-extrabold flex items-center gap-1.5 transition-all active:scale-95 cursor-pointer ${
                    isSelected
                      ? 'bg-gradient-to-r from-sky-500 via-blue-600 to-cyan-600 text-white shadow-sm shadow-sky-500/20'
                      : 'bg-white dark:bg-[#10203D] border border-sky-200/80 dark:border-sky-800/50 text-slate-700 dark:text-sky-100'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{isBengali ? tab.labelBn : tab.labelEn}</span>
                </button>
              );
            })}
          </div>

          </>}
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-4 pt-4 space-y-4">
        {toast && (
          <div className="rounded-2xl bg-gradient-to-r from-sky-600 to-blue-700 text-white text-xs font-bold py-2.5 px-4 text-center shadow-md flex items-center justify-center gap-1.5 animate-fade-up">
            <CheckCircle2 className="w-4 h-4" />
            <span>{toast}</span>
          </div>
        )}

        {isHealthHome && (
          <div className="space-y-6">
            <HealthHeroAndActions
              isBengali={isBengali}
              activeCampsCount={healthCamps.filter((camp) => camp.status === 'published' || camp.status === 'ongoing').length}
              onSelectCategory={(tab) => setActiveTab(tab as HealthcareTab | 'camps')}
              onOrganizeCamp={() => setOrganizeWizardOpen(true)}
            />

            <section className="space-y-3" aria-label={isBengali ? 'নিকটবর্তী স্বাস্থ্যসেবা' : 'Healthcare near you'}>
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-base font-extrabold text-slate-900 dark:text-white">{isBengali ? 'আপনার কাছাকাছি স্বাস্থ্যসেবা' : 'Healthcare near you'}</h2>
                <button type="button" onClick={() => { setActiveTab('map'); setViewMode('map'); }} className="text-xs font-bold text-sky-600 dark:text-sky-300 cursor-pointer">{isBengali ? 'ম্যাপ দেখুন' : 'View map'}</button>
              </div>
              <div className="flex gap-3 overflow-x-auto no-scrollbar snap-x snap-mandatory pb-1">
                {nearbyHomeEntries.length === 0 ? (
                  <div className="w-full rounded-2xl border border-sky-100 dark:border-white/10 bg-white dark:bg-[#0F1E3A] p-4 text-sm text-slate-600 dark:text-slate-300">
                    {isBengali ? 'এই মুহূর্তে দেখানোর মতো যাচাইকৃত স্বাস্থ্যসেবা নেই।' : 'No verified nearby healthcare listings are available right now.'}
                  </div>
                ) : nearbyHomeEntries.map((entry) => (
                  <button
                    type="button"
                    key={`${entry.kind}-${entry.id}`}
                    onClick={() => entry.kind === 'doctor' ? handleOpenDoctor(entry.doctor, 'chambers') : setSelectedEstablishment(entry.place)}
                    className="min-w-[260px] max-w-[360px] flex-1 snap-start rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0F1E3A] px-3 py-3 flex items-center gap-3 text-left shadow-xs hover:border-sky-300 cursor-pointer"
                  >
                    <div className="w-16 h-16 rounded-xl overflow-hidden shrink-0 bg-sky-50 dark:bg-slate-800">
                      <HealthcarePhoto
                        src={entry.kind === 'doctor' ? entry.doctor.photoUrl : entry.place.coverPhotoUrl}
                        placeId={entry.kind === 'place' ? entry.place.placeId : undefined}
                        photoRef={entry.kind === 'place' ? entry.place.photoRef : undefined}
                        kind={entry.kind === 'doctor' ? 'doctor' : entry.place.type}
                        alt={entry.title}
                        initials={entry.kind === 'doctor' ? getInitials(entry.title) : undefined}
                      />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-bold text-slate-900 dark:text-white line-clamp-1">{entry.title}</p>
                      <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-1">{entry.subtitle}</p>
                      <p className="mt-1 text-[11px] text-slate-400 line-clamp-1">{entry.address}</p>
                    </div>
                    <span className="text-sky-600 dark:text-sky-300 text-xs font-bold">›</span>
                  </button>
                ))}
              </div>
            </section>

            <HealthCampsFeedSection
              camps={healthCamps}
              userLocation={{ lat: userLat, lng: userLng }}
              registrationsMap={userRegistrations}
              isBengali={isBengali}
              compactStrip
              onSelectCamp={(camp) => setSelectedCamp(camp)}
              onExploreAll={() => setActiveTab('camps')}
              onOrganizeCamp={() => setOrganizeWizardOpen(true)}
            />
          </div>
        )}

        {/* Doctor Specialty Horizontal Filter Chips (20 specialties) */}
        {!isHealthHome && (activeTab === 'all' || activeTab === 'doctors') && (
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <p className="text-[11px] font-black uppercase tracking-wider text-sky-800 dark:text-sky-300">
                {isBengali ? 'বিশেষজ্ঞ বিভাগ' : 'Doctor Specializations'}
              </p>
              {selectedSpecialty !== 'All' && (
                <button
                  type="button"
                  onClick={() => setSelectedSpecialty('All')}
                  className="text-[11px] font-bold text-sky-600 dark:text-sky-300 cursor-pointer"
                >
                  Reset
                </button>
              )}
            </div>
            <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1 -mx-1 px-1">
              {['All', ...DOCTOR_SPECIALTIES].map((spec) => (
                <button
                  key={spec}
                  type="button"
                  onClick={() => setSelectedSpecialty(spec)}
                  className={`shrink-0 px-3.5 py-1.5 rounded-full text-xs font-bold border transition-all active:scale-95 cursor-pointer ${
                    selectedSpecialty === spec
                      ? 'bg-sky-600 text-white border-sky-600 shadow-xs'
                      : 'bg-white dark:bg-[#0F1E3A] text-slate-700 dark:text-sky-100 border-sky-200/80 dark:border-sky-800/50 hover:border-sky-400'
                  }`}
                >
                  {spec}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Compact Emergency Notice — Red strictly reserved for Emergency */}
        {!isHealthHome && <div className="rounded-3xl bg-gradient-to-r from-sky-500 via-blue-600 to-cyan-600 p-4 text-white shadow-md flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-0.5">
            <p className="text-[10.5px] font-black uppercase tracking-wider text-cyan-100">
              {isBengali ? 'জলপাইগুড়ি স্বাস্থ্য নির্দেশিকা' : 'Jalpaiguri Healthcare Directory'}
            </p>
            <h2 className="text-sm sm:text-base font-black leading-snug">
              {isBengali
                ? '২৪×৭ জরুরি চিকিৎসা ও জেলা হাসপাতাল সহায়তা'
                : '24×7 Emergency & District Hospital Casualty'}
            </h2>
            <p className="text-[11px] font-medium text-sky-100">
              {isBengali
                ? 'ডাক্তারের সময়সূচি পরিবর্তিত হতে পারে — ভিজিটের আগে কল করে নিশ্চিত করুন।'
                : 'Schedules can change — always Call to Confirm before visiting any chamber.'}
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => openResidentContact('tel:03561224001')}
              className="px-3.5 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-black inline-flex items-center gap-1.5 shadow-sm cursor-pointer active:scale-95 transition-all"
            >
              <Phone className="w-3.5 h-3.5" />
              <span>Hospital Casualty</span>
            </button>
            <button
              type="button"
              onClick={() => navigate('emergency')}
              className="px-3.5 py-2 rounded-xl bg-white/15 hover:bg-white/25 border border-white/30 text-white text-xs font-extrabold cursor-pointer"
            >
              108 / SOS
            </button>
          </div>
        </div>}

        {/* Discovery Info / Partial Notice */}
        {discoveryError && (
          <div className="rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/50 px-3.5 py-2.5 text-xs font-semibold text-amber-800 dark:text-amber-200 flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{discoveryError}</span>
          </div>
        )}

        {/* Recently Viewed Doctors Strip */}
        {!isHealthHome && viewMode === 'list' && (activeTab === 'all' || activeTab === 'doctors') && recentDoctorProfiles.length > 0 && (
          <section className="space-y-2">
            <p className="text-[11px] font-black uppercase tracking-wider text-slate-500 dark:text-sky-300/80">
              {isBengali ? 'সম্প্রতি দেখা ডাক্তার' : 'Recently Viewed Doctors'}
            </p>
            <div className="flex gap-2.5 overflow-x-auto no-scrollbar pb-1">
              {recentDoctorProfiles.map((d) => (
                <button
                  key={d.id}
                  type="button"
                  onClick={() => handleOpenDoctor(d, 'chambers')}
                  className="shrink-0 w-52 rounded-2xl bg-white dark:bg-[#0F1E3A] border border-sky-200/80 dark:border-sky-800/50 p-2.5 flex items-center gap-2.5 text-left cursor-pointer hover:border-sky-400 transition-all"
                >
                  <div className="w-11 h-11 rounded-xl overflow-hidden shrink-0 border border-sky-100 dark:border-sky-800/60">
                    <HealthcarePhoto
                      src={d.photoUrl}
                      kind="doctor"
                      alt={d.name}
                      initials={getInitials(d.name)}
                    />
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-black text-slate-900 dark:text-white leading-tight line-clamp-1">
                      {d.name}
                    </p>
                    <p className="text-[10.5px] font-bold text-sky-700 dark:text-sky-300 truncate">{d.specialty}</p>
                  </div>
                </button>
              ))}
            </div>
          </section>
        )}

        {isHealthHome ? null : selectedCamp ? (
          <HealthCampDetailsView
            camp={selectedCamp}
            isBengali={isBengali}
            currentUserUid={firebaseUser?.uid}
            userRegistration={userRegistrations[selectedCamp.id]}
            onBack={() => setSelectedCamp(null)}
            onOpenMap={(lat, lng, title) =>
              handleDirections({
                id: selectedCamp.id,
                name: title,
                categoryLabel: selectedCamp.category,
                address: selectedCamp.address,
                lat,
                lng
              })
            }
          />
        ) : organizeWizardOpen || editingCamp ? (
          <HealthCampPublishingWizard
            isBengali={isBengali}
            existingCamp={editingCamp}
            onClose={() => {
              setOrganizeWizardOpen(false);
              setEditingCamp(null);
            }}
            onSaved={() => {
              setOrganizeWizardOpen(false);
              setEditingCamp(null);
              showToast('Health camp saved successfully.');
            }}
          />
        ) : activeTab === 'camps' ? (
          <div className="space-y-4">
            <HealthHeroAndActions
              isBengali={isBengali}
              activeCampsCount={healthCamps.filter((c) => c.status === 'published' || c.status === 'ongoing').length}
              onSelectCategory={(tab) => {
                if (tab === 'camps') setHealthSubView('feed');
                else setActiveTab(tab as any);
              }}
              onOrganizeCamp={() => setOrganizeWizardOpen(true)}
            />

            <div className="flex items-center gap-2 border-b border-sky-200 dark:border-sky-800 pb-2">
              <button
                type="button"
                onClick={() => setHealthSubView('feed')}
                className={`px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                  healthSubView === 'feed'
                    ? 'bg-[#007AFF] text-white shadow-xs'
                    : 'bg-white dark:bg-[#0F1E3A] border border-sky-200 dark:border-sky-800 text-slate-700 dark:text-slate-300'
                }`}
              >
                {isBengali ? 'শিবির ফিড' : 'Health Camps Feed'}
              </button>
              {firebaseUser && (
                <>
                  <button
                    type="button"
                    onClick={() => setHealthSubView('my_camps')}
                    className={`px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                      healthSubView === 'my_camps'
                        ? 'bg-[#007AFF] text-white shadow-xs'
                        : 'bg-white dark:bg-[#0F1E3A] border border-sky-200 dark:border-sky-800 text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    {isBengali ? 'আমার আয়োজিত শিবির' : 'My Organized Camps'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setHealthSubView('my_activity')}
                    className={`px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                      healthSubView === 'my_activity'
                        ? 'bg-[#007AFF] text-white shadow-xs'
                        : 'bg-white dark:bg-[#0F1E3A] border border-sky-200 dark:border-sky-800 text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    {isBengali ? 'আমার কার্যকলাপ' : 'My Registrations'}
                  </button>
                </>
              )}
            </div>

            {healthSubView === 'feed' && (
              <HealthCampsFeedSection
                camps={healthCamps}
                userLocation={{ lat: userLat, lng: userLng }}
                registrationsMap={userRegistrations}
                isBengali={isBengali}
                onSelectCamp={(camp) => setSelectedCamp(camp)}
                onOrganizeCamp={() => setOrganizeWizardOpen(true)}
              />
            )}

            {healthSubView === 'my_camps' && firebaseUser && (
              <OrganizerHealthCampManager
                currentUserUid={firebaseUser.uid}
                isBengali={isBengali}
                onOpenWizard={(camp) => {
                  setEditingCamp(camp || null);
                  setOrganizeWizardOpen(true);
                }}
                onSelectCamp={(camp) => setSelectedCamp(camp)}
              />
            )}

            {healthSubView === 'my_activity' && firebaseUser && (
              <MyHealthActivityView
                currentUserUid={firebaseUser.uid}
                isBengali={isBengali}
                onSelectCamp={(camp) => setSelectedCamp(camp)}
              />
            )}
          </div>
        ) : viewMode === 'map' || activeTab === 'map' ? (
          <HealthcareMapPanel
            markers={mapMarkers}
            userLat={userLat}
            userLng={userLng}
            isDarkMode={isDarkMode}
            isBengali={isBengali}
            focusedId={focusedMapId}
            onSelectOpenDetail={(item) => {
              if (item.payloadType === 'doctor') {
                const found = allDoctors.find((d) => d.id === item.payloadId);
                if (found) handleOpenDoctor(found, 'chambers');
              } else {
                const found = allEstablishments.find((e) => e.id === item.payloadId);
                if (found) setSelectedEstablishment(found);
              }
            }}
            onGetDirections={(item) =>
              handleDirections({
                id: item.id,
                name: item.title,
                categoryLabel: item.subtitle,
                address: item.address,
                lat: item.lat,
                lng: item.lng,
                placeId: item.placeId,
                phone: item.phone,
                distanceText: item.distanceText
              })
            }
            onCall={(ph) => openResidentContact(`tel:${ph.replace(/\s+/g, '')}`)}
          />
        ) : (
          <div className="space-y-6">
            {/* DOCTORS SECTION */}
            {(activeTab === 'all' || activeTab === 'doctors') && (
              <section className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-sm sm:text-base font-black text-slate-900 dark:text-white flex items-center gap-2">
                    <Stethoscope className="w-4 h-4 text-sky-600" />
                    <span>{isBengali ? 'ডাক্তার তালিকা' : 'Doctors in Jalpaiguri'}</span>
                    <span className="text-xs font-extrabold text-sky-700 dark:text-sky-300 bg-sky-100 dark:bg-sky-900/60 px-2 py-0.5 rounded-full">
                      {filteredDoctors.length}
                    </span>
                  </h3>
                  <button
                    type="button"
                    onClick={() =>
                      setReportModal({
                        reportType: 'doctor_listing_request',
                        targetName: 'Missing Doctor Listing'
                      })
                    }
                    className="text-xs font-extrabold text-sky-700 dark:text-sky-300 hover:underline cursor-pointer"
                  >
                    + Add / Request Doctor
                  </button>
                </div>

                {filteredDoctors.length === 0 ? (
                  <div className="rounded-3xl bg-white dark:bg-[#0F1E3A] border border-sky-200/80 dark:border-sky-800/50 p-7 text-center space-y-3">
                    <div className="w-12 h-12 rounded-2xl bg-sky-100 dark:bg-sky-900/50 text-sky-600 dark:text-sky-300 flex items-center justify-center mx-auto">
                      <Stethoscope className="w-6 h-6" />
                    </div>
                    <h4 className="text-sm font-black text-slate-900 dark:text-white">
                      {allDoctors.length === 0
                        ? isBengali
                          ? 'এখনো কোনো যাচাইকৃত ডাক্তার প্রকাশ করা হয়নি'
                          : 'No Published Doctors Yet'
                        : isBengali
                        ? 'এই ফিল্টারে কোনো ডাক্তার পাওয়া যায়নি'
                        : 'No Matching Doctors Found'}
                    </h4>
                    <p className="text-xs font-medium text-slate-500 dark:text-sky-200/75 max-w-md mx-auto">
                      {allDoctors.length === 0
                        ? 'We never display fabricated doctor listings. Verified doctors added or approved by the administrator appear here live.'
                        : 'Try clearing your specialization, search text, or distance filter.'}
                    </p>
                    <div className="flex items-center justify-center gap-2 flex-wrap">
                      {allDoctors.length > 0 && (
                        <button
                          type="button"
                          onClick={clearAllFilters}
                          className="px-4 py-2 rounded-xl bg-sky-600 text-white text-xs font-black cursor-pointer"
                        >
                          Clear Filters
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() =>
                          setReportModal({
                            reportType: 'doctor_listing_request',
                            targetName: 'New Doctor Listing Request'
                          })
                        }
                        className="px-4 py-2 rounded-xl bg-sky-50 dark:bg-[#132647] border border-sky-200 dark:border-sky-700/50 text-sky-700 dark:text-sky-200 text-xs font-extrabold cursor-pointer"
                      >
                        Request a Doctor Listing
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {filteredDoctors.map((docItem) => {
                      const docLocs = locationsByDoctor.get(docItem.id) || [];
                      const docScheds = schedulesByDoctor.get(docItem.id) || [];
                      const avail = computeDoctorAvailability(docScheds);
                      const isSaved = savedDoctors.includes(docItem.id);
                      const primaryChamber =
                        docLocs.find((l) => l.isPrimary) || docLocs[0] || null;
                      const lastVerified =
                        docItem.source?.lastVerifiedAt || docItem.updatedAt || docItem.source?.retrievedAt;

                      return (
                        <article
                          key={docItem.id}
                          className="rounded-3xl bg-white dark:bg-[#0F1E3A] border border-sky-200/90 dark:border-sky-800/50 p-4 sm:p-5 shadow-xs hover:shadow-md hover:border-sky-400/80 transition-all duration-200 space-y-3.5 animate-fade-up"
                        >
                          {/* Doctor Identity Header — Larger, non-truncated */}
                          <div className="flex items-start gap-3.5">
                            <div className="w-20 h-20 rounded-2xl overflow-hidden shrink-0 border-2 border-sky-200 dark:border-sky-700/60 shadow-xs">
                              <HealthcarePhoto
                                src={docItem.photoUrl}
                                kind="doctor"
                                alt={docItem.name}
                                initials={getInitials(docItem.name)}
                                width={240}
                                height={240}
                              />
                            </div>
                            <div className="flex-1 min-w-0 space-y-1">
                              <div className="flex items-start justify-between gap-2">
                                <h4 className="text-base font-black text-slate-900 dark:text-white leading-snug break-words">
                                  {docItem.name}
                                </h4>
                                <button
                                  type="button"
                                  onClick={() => handleToggleSaveDoctor(docItem)}
                                  className="w-8 h-8 rounded-full bg-sky-50 dark:bg-[#142849] flex items-center justify-center shrink-0 cursor-pointer active:scale-90 transition-transform"
                                  aria-label="Save Doctor"
                                >
                                  <Bookmark
                                    className={`w-4 h-4 ${
                                      isSaved
                                        ? 'fill-sky-600 text-sky-600'
                                        : 'text-slate-500 dark:text-sky-300'
                                    }`}
                                  />
                                </button>
                              </div>

                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="px-2.5 py-0.5 rounded-full bg-gradient-to-r from-sky-100 to-cyan-100 dark:from-sky-900/70 dark:to-cyan-900/60 text-sky-800 dark:text-sky-200 text-[11px] font-black">
                                  {docItem.specialty}
                                </span>
                                {docItem.isVerified && (
                                  <span className="px-2 py-0.5 rounded-full bg-blue-600 text-white text-[10px] font-black inline-flex items-center gap-0.5">
                                    <BadgeCheck className="w-3 h-3" />
                                    Verified
                                  </span>
                                )}
                              </div>

                              <p className="text-xs font-bold text-slate-700 dark:text-sky-100 leading-snug break-words">
                                {docItem.qualifications || 'Qualifications unavailable'}
                              </p>

                              <div className="flex flex-wrap gap-x-3 gap-y-0.5 text-[11px] font-semibold text-slate-500 dark:text-sky-300/80">
                                {docItem.registrationNumber && (
                                  <span>Reg: {docItem.registrationNumber}</span>
                                )}
                                {docItem.experienceText ? (
                                  <span>{docItem.experienceText}</span>
                                ) : typeof docItem.experienceYears === 'number' ? (
                                  <span>{docItem.experienceYears} yrs experience</span>
                                ) : null}
                              </div>
                            </div>
                          </div>

                          {/* Chamber & Address (Full, non-truncated) */}
                          <div className="rounded-2xl bg-sky-50/80 dark:bg-[#0B1830] border border-sky-200/70 dark:border-sky-800/40 p-3 space-y-2 text-xs">
                            <div className="flex items-start gap-2">
                              <Building2 className="w-4 h-4 text-sky-600 shrink-0 mt-0.5" />
                              <div className="space-y-0.5 min-w-0">
                                <p className="font-black text-slate-900 dark:text-white leading-snug break-words">
                                  {primaryChamber?.establishmentName ||
                                    docItem.primaryChamberName ||
                                    'Consultation chamber unavailable'}
                                </p>
                                <p className="text-[11.5px] font-medium text-slate-600 dark:text-sky-200/80 leading-snug break-words">
                                  {primaryChamber?.address || docItem.address || 'Complete address not confirmed yet'}
                                </p>
                                {docLocs.length > 1 && (
                                  <p className="text-[11px] font-extrabold text-sky-700 dark:text-sky-300">
                                    +{docLocs.length - 1} more chamber{docLocs.length > 2 ? 's' : ''} available
                                  </p>
                                )}
                              </div>
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 pt-1 border-t border-sky-200/60 dark:border-sky-800/40 text-[11px]">
                              <div className="flex items-center gap-1.5">
                                <Clock className="w-3.5 h-3.5 text-sky-600 shrink-0" />
                                <span className={`px-2 py-0.5 rounded-full font-bold ${avail.badgeClass}`}>
                                  {isBengali ? avail.labelBn : avail.labelEn}
                                </span>
                              </div>
                              <div className="flex items-center gap-1.5 font-bold text-slate-700 dark:text-sky-200">
                                <IndianRupee className="w-3.5 h-3.5 text-sky-600 shrink-0" />
                                <span>
                                  {docItem.feeText ||
                                    (typeof docItem.consultationFee === 'number'
                                      ? `₹${docItem.consultationFee}`
                                      : 'Fee not confirmed')}
                                </span>
                              </div>
                            </div>
                            <p className="text-[11px] font-semibold text-slate-600 dark:text-sky-200/80 leading-snug">
                              <strong className="text-slate-800 dark:text-white">Today ({todayMeta.dateStr}):</strong>{' '}
                              {avail.todaySessions.length > 0
                                ? avail.todaySessions.map(formatSessionRange).join(' • ')
                                : avail.nextSessionText}
                            </p>

                            <div className="flex flex-wrap items-center justify-between gap-2 text-[10.5px] font-semibold text-slate-500 dark:text-sky-300/75">
                              <span>
                                {docItem.distanceText ? `${docItem.distanceText} away` : 'Distance unavailable'}
                              </span>
                              <span>
                                {docItem.phone ? `Appt: ${docItem.phone}` : 'Phone unavailable'}
                              </span>
                              {lastVerified && <span>Verified: {formatDateShort(lastVerified)}</span>}
                            </div>
                            {isScheduleStale(lastVerified) && (
                              <div className="rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/50 px-2.5 py-1.5 text-[10.5px] font-bold text-amber-800 dark:text-amber-200 flex items-center gap-1.5">
                                <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                                <span>
                                  {isBengali
                                    ? 'সময়সূচি ৩০ দিনের বেশি পুরোনো বা অযাচাইকৃত — যাওয়ার আগে কল করে নিশ্চিত করুন।'
                                    : 'Schedule unverified or >30 days old — Call to Confirm before visiting.'}
                                </span>
                              </div>
                            )}
                          </div>

                          {/* Required 5 Action Buttons */}
                          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                            <button
                              type="button"
                              onClick={() => handleOpenDoctor(docItem, 'chambers')}
                              className="py-2.5 px-2 rounded-xl bg-gradient-to-r from-sky-500 to-blue-600 text-white text-xs font-black flex items-center justify-center gap-1 shadow-xs active:scale-95 transition-all cursor-pointer"
                            >
                              <span>View Profile</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => handleOpenDoctor(docItem, 'schedule')}
                              className="py-2.5 px-2 rounded-xl bg-sky-50 dark:bg-[#132647] border border-sky-200 dark:border-sky-700/50 text-sky-700 dark:text-sky-200 text-xs font-extrabold flex items-center justify-center gap-1 active:scale-95 transition-all cursor-pointer"
                            >
                              <Calendar className="w-3.5 h-3.5" />
                              <span>View Schedule</span>
                            </button>
                            {docItem.phone ? (
                              <button
                                type="button"
                                onClick={() => openResidentContact(`tel:${docItem.phone!.replace(/\s+/g, '')}`)}
                                className="py-2.5 px-2 rounded-xl bg-cyan-600 hover:bg-cyan-700 text-white text-xs font-black flex items-center justify-center gap-1 active:scale-95 transition-all cursor-pointer col-span-2 sm:col-span-1"
                              >
                                <Phone className="w-3.5 h-3.5" />
                                <span>Call</span>
                              </button>
                            ) : (
                              <button
                                type="button"
                                disabled
                                className="py-2.5 px-2 rounded-xl bg-slate-100 dark:bg-slate-800/70 text-slate-400 text-xs font-bold flex items-center justify-center gap-1 col-span-2 sm:col-span-1"
                              >
                                <Phone className="w-3.5 h-3.5" />
                                <span>No Phone</span>
                              </button>
                            )}
                          </div>
                          <div className="flex items-center justify-between gap-2 pt-1 border-t border-sky-100 dark:border-sky-800/40">
                            <button
                              type="button"
                              onClick={() =>
                                handleDirections({
                                  id: docItem.id,
                                  name: `${docItem.name} — ${primaryChamber?.establishmentName || 'Chamber'}`,
                                  categoryLabel: docItem.specialty,
                                  address: primaryChamber?.address || docItem.address || 'Jalpaiguri',
                                  lat: primaryChamber?.lat ?? docItem.lat,
                                  lng: primaryChamber?.lng ?? docItem.lng,
                                  placeId: primaryChamber?.placeId,
                                  phone: docItem.phone,
                                  distanceText: docItem.distanceText
                                })
                              }
                              className="text-xs font-extrabold text-sky-700 dark:text-sky-300 inline-flex items-center gap-1 cursor-pointer hover:underline"
                            >
                              <Navigation className="w-3.5 h-3.5" />
                              <span>Get Directions</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setFocusedMapId(primaryChamber ? `loc_${primaryChamber.id}` : `doc_${docItem.id}`);
                                setViewMode('map');
                              }}
                              className="text-xs font-bold text-slate-500 dark:text-sky-300/80 inline-flex items-center gap-1 cursor-pointer hover:text-sky-700"
                            >
                              <MapPin className="w-3.5 h-3.5" />
                              <span>Show on Map</span>
                            </button>
                          </div>
                        </article>
                      );
                    })}
                  </div>
                )}
              </section>
            )}

            {/* EMERGENCY & AMBULANCE HELPLINES */}
            {(activeTab === 'emergency' || activeTab === 'ambulance') && (
              <section className="rounded-3xl bg-white dark:bg-[#0F1E3A] border border-red-200 dark:border-red-900/50 p-4 sm:p-5 space-y-3 shadow-xs">
                <div>
                  <p className="text-[10px] font-black uppercase tracking-wider text-red-600 dark:text-red-400">
                    {isBengali ? 'জরুরি ও অ্যাম্বুলেন্স সহায়িকা' : 'Emergency & Ambulance Directory'}
                  </p>
                  <h3 className="text-base font-black text-slate-900 dark:text-white">
                    {isBengali ? 'তাৎক্ষণিক জরুরি নম্বর' : '24×7 Emergency & Ambulance Contacts'}
                  </h3>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {[
                    {
                      title: '108 WB Ambulance Service',
                      desc: 'Free state emergency ambulance across Jalpaiguri district',
                      tel: '108'
                    },
                    {
                      title: '102 Nishchay Yan / Maternal Ambulance',
                      desc: 'Government maternal & newborn transport helpline',
                      tel: '102'
                    },
                    {
                      title: '112 National Emergency (ERSS)',
                      desc: 'Integrated Police, Fire & Medical emergency dispatch',
                      tel: '112'
                    },
                    {
                      title: 'Jalpaiguri Medical College & District Hospital Casualty',
                      desc: 'Hospital Road, Jalpaiguri • Call casualty desk before transfer',
                      tel: '03561224001'
                    }
                  ].map((item) => (
                    <div
                      key={item.tel}
                      className="rounded-2xl bg-red-50/60 dark:bg-red-950/20 border border-red-200/80 dark:border-red-900/40 p-3 flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-black text-slate-900 dark:text-white break-words">{item.title}</p>
                        <p className="text-[11px] font-medium text-slate-600 dark:text-sky-200/80">{item.desc}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => openResidentContact(`tel:${item.tel}`)}
                        className="shrink-0 min-h-[44px] px-3 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-black inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Phone className="w-3.5 h-3.5" />
                        <span>{item.tel}</span>
                      </button>
                    </div>
                  ))}
                </div>
                <p className="text-[11px] font-medium text-slate-500 dark:text-sky-200/75">
                  Note: MYJPG never fabricates live ICU bed counts or ambulance ETA. Always confirm bed or emergency unit availability directly by calling the hospital desk.
                </p>
              </section>
            )}

            {/* PHARMACIES / HOSPITALS / CLINICS / DIAGNOSTICS / EMERGENCY SECTION */}
            {activeTab !== 'doctors' && (
              <section className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-sm sm:text-base font-black text-slate-900 dark:text-white flex items-center gap-2">
                    <Pill className="w-4 h-4 text-cyan-600" />
                    <span>
                      {activeTab === 'pharmacies'
                        ? isBengali
                          ? 'ফার্মেসি ও মেডিকেল স্টোর'
                          : 'Pharmacies & Medical Stores'
                        : activeTab === 'hospitals'
                        ? isBengali
                          ? 'হাসপাতাল ও নার্সিং হোম'
                          : 'Hospitals & Nursing Homes'
                        : activeTab === 'clinics'
                        ? isBengali
                          ? 'প্রাইভেট ক্লিনিক ও পলিক্লিনিক'
                          : 'Private Clinics & Polyclinics'
                        : activeTab === 'diagnostics'
                        ? isBengali
                          ? 'ডায়াগনস্টিক সেন্টার ও ল্যাব'
                          : 'Diagnostic Centres'
                        : activeTab === 'emergency' || activeTab === 'ambulance'
                        ? isBengali
                          ? 'জরুরি ও অ্যাম্বুলেন্স যুক্ত হাসপাতাল'
                          : 'Emergency-Capable Hospitals & Facilities'
                        : isBengali
                        ? 'ফার্মেসি, হাসপাতাল ও ক্লিনিক'
                        : 'Pharmacies, Hospitals & Clinics'}
                    </span>
                    <span className="text-xs font-extrabold text-cyan-700 dark:text-cyan-300 bg-cyan-100 dark:bg-cyan-950/60 px-2 py-0.5 rounded-full">
                      {filteredEstablishments.length}
                    </span>
                  </h3>
                </div>

                {loadingDiscovery && filteredEstablishments.length === 0 ? (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                    {[1, 2, 3, 4].map((n) => (
                      <div
                        key={n}
                        className="rounded-3xl bg-white dark:bg-[#0F1E3A] border border-sky-200/70 dark:border-sky-800/40 p-4 space-y-3 animate-pulse"
                      >
                        <div className="h-36 rounded-2xl bg-sky-100 dark:bg-[#132647]" />
                        <div className="h-4 w-2/3 rounded-lg bg-sky-100 dark:bg-[#132647]" />
                        <div className="h-3 w-full rounded-lg bg-sky-50 dark:bg-[#10203D]" />
                      </div>
                    ))}
                  </div>
                ) : filteredEstablishments.length === 0 ? (
                  <div className="rounded-3xl bg-white dark:bg-[#0F1E3A] border border-sky-200/80 dark:border-sky-800/50 p-7 text-center space-y-3">
                    <Hospital className="w-8 h-8 text-sky-500 mx-auto" />
                    <p className="text-sm font-black text-slate-900 dark:text-white">
                      No matching healthcare establishments found.
                    </p>
                    <p className="text-xs font-medium text-slate-500 dark:text-sky-200/75">
                      {syncState?.lastError || 'Try expanding your radius filter or clearing search terms.'}
                    </p>
                    <button
                      type="button"
                      onClick={clearAllFilters}
                      className="px-4 py-2 rounded-xl bg-sky-600 text-white text-xs font-black cursor-pointer"
                    >
                      Clear Filters
                    </button>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {filteredEstablishments.map((est) => {
                      const docCount = doctorCountByEstablishment.get(est.id) || 0;
                      const isSaved = savedPharmacies.includes(est.id);
                      return (
                        <article
                          key={est.id}
                          className="rounded-3xl bg-white dark:bg-[#0F1E3A] border border-sky-200/90 dark:border-sky-800/50 overflow-hidden shadow-xs hover:shadow-md hover:border-sky-400/80 transition-all duration-200 flex flex-col animate-fade-up"
                        >
                          <div
                            onClick={() => setSelectedEstablishment(est)}
                            className="relative aspect-[16/9] w-full bg-sky-100 dark:bg-[#10203D] cursor-pointer overflow-hidden"
                          >
                            <HealthcarePhoto
                              src={est.coverPhotoUrl}
                              placeId={est.placeId}
                              photoRef={est.photoRef}
                              kind={est.type}
                              alt={est.name}
                              width={720}
                              height={405}
                            />
                            <div className="absolute inset-0 bg-gradient-to-t from-slate-950/70 via-transparent to-transparent" />
                            <div className="absolute top-2.5 left-2.5 flex items-center gap-1.5 flex-wrap">
                              <span className="px-2.5 py-0.5 rounded-full bg-sky-600/95 text-white text-[10px] font-black">
                                {est.categoryLabel}
                              </span>
                              {est.is24Hours && (
                                <span className="px-2.5 py-0.5 rounded-full bg-cyan-500 text-white text-[10px] font-black">
                                  24 Hours
                                </span>
                              )}
                              {est.hasEmergency && (
                                <span className="px-2.5 py-0.5 rounded-full bg-red-600 text-white text-[10px] font-black">
                                  Emergency
                                </span>
                              )}
                            </div>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleToggleSavePharmacy(est);
                              }}
                              className="absolute top-2.5 right-2.5 w-8 h-8 rounded-full bg-white/90 dark:bg-[#0D1B36]/90 flex items-center justify-center cursor-pointer"
                              aria-label="Save place"
                            >
                              <Bookmark
                                className={`w-4 h-4 ${
                                  isSaved ? 'fill-sky-600 text-sky-600' : 'text-slate-700 dark:text-white'
                                }`}
                              />
                            </button>
                            <div className="absolute bottom-2.5 left-3 right-3 flex items-center justify-between text-white text-[11px] font-bold">
                              <span>
                                {typeof est.isOpenNow === 'boolean'
                                  ? est.isOpenNow
                                    ? 'Open Now'
                                    : 'Closed Now'
                                  : est.is24Hours
                                  ? 'Open 24 Hours'
                                  : 'Hours unconfirmed'}
                              </span>
                              {est.distanceText && <span>{est.distanceText} away</span>}
                            </div>
                          </div>

                          <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                            <div className="space-y-1.5">
                              <div className="flex items-start justify-between gap-2">
                                <h4
                                  onClick={() => setSelectedEstablishment(est)}
                                  className="text-base font-black text-slate-900 dark:text-white leading-snug break-words cursor-pointer hover:text-sky-700 dark:hover:text-sky-300"
                                >
                                  {est.name}
                                </h4>
                                {est.isVerified && (
                                  <ShieldCheck className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
                                )}
                              </div>
                              <p className="text-xs font-medium text-slate-600 dark:text-sky-200/80 flex items-start gap-1.5 leading-snug break-words">
                                <MapPin className="w-3.5 h-3.5 text-sky-500 shrink-0 mt-0.5" />
                                <span>{est.address}</span>
                              </p>
                              <div className="flex flex-wrap items-center gap-2 pt-0.5 text-[11px] font-bold">
                                {est.openingHours?.open && est.openingHours?.close && (
                                  <span className="text-slate-600 dark:text-sky-200/80 inline-flex items-center gap-1">
                                    <Clock className="w-3 h-3 text-sky-500" />
                                    {est.openingHours.open} – {est.openingHours.close}
                                  </span>
                                )}
                                {est.deliveryAvailable && (
                                  <span className="px-2 py-0.5 rounded-full bg-cyan-50 dark:bg-cyan-950/60 text-cyan-800 dark:text-cyan-200 inline-flex items-center gap-1">
                                    <Truck className="w-3 h-3" /> Delivery
                                  </span>
                                )}
                                {docCount > 0 && (
                                  <span className="px-2 py-0.5 rounded-full bg-sky-100 dark:bg-sky-900/60 text-sky-800 dark:text-sky-200 inline-flex items-center gap-1">
                                    <Stethoscope className="w-3 h-3" /> {docCount} Doctor{docCount > 1 ? 's' : ''}
                                  </span>
                                )}
                                {Array.isArray(est.govtSchemesEmpaneled) && est.govtSchemesEmpaneled.length > 0 && (
                                  <span className="px-2 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-200 border border-emerald-200/70 dark:border-emerald-800/40">
                                    {est.govtSchemesEmpaneled.join(' • ')}
                                  </span>
                                )}
                              </div>
                              <p className="text-[10px] font-semibold text-slate-400 dark:text-sky-300/60">
                                Source: {est.source?.sourceName || 'Public listing'} •{' '}
                                {est.verificationStatus === 'admin_verified' ? 'Admin verified' : 'Pending verification'}
                                {est.source?.lastVerifiedAt ? ` • Verified ${formatDateShort(est.source.lastVerifiedAt)}` : ''}
                              </p>
                            </div>

                            <div className="grid grid-cols-3 gap-2 pt-2 border-t border-sky-100 dark:border-sky-800/40">
                              <button
                                type="button"
                                onClick={() => setSelectedEstablishment(est)}
                                className="py-2 rounded-xl bg-sky-50 dark:bg-[#132647] border border-sky-200 dark:border-sky-700/50 text-sky-700 dark:text-sky-200 text-xs font-extrabold cursor-pointer"
                              >
                                Details
                              </button>
                              {est.phone || est.emergencyPhone ? (
                                <button
                                  type="button"
                                  onClick={() =>
                                    openResidentContact(
                                      `tel:${String(est.phone || est.emergencyPhone).replace(/\s+/g, '')}`
                                    )
                                  }
                                  className="py-2 rounded-xl bg-cyan-600 text-white text-xs font-black inline-flex items-center justify-center gap-1 cursor-pointer"
                                >
                                  <Phone className="w-3.5 h-3.5" /> Call
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  disabled
                                  className="py-2 rounded-xl bg-slate-100 dark:bg-slate-800/70 text-slate-400 text-xs font-bold"
                                >
                                  No Phone
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() =>
                                  handleDirections({
                                    id: est.id,
                                    name: est.name,
                                    categoryLabel: est.categoryLabel,
                                    address: est.address,
                                    lat: est.lat,
                                    lng: est.lng,
                                    placeId: est.placeId,
                                    phone: est.phone,
                                    distanceText: est.distanceText
                                  })
                                }
                                className="py-2 rounded-xl bg-gradient-to-r from-sky-500 to-blue-600 text-white text-xs font-black inline-flex items-center justify-center gap-1 cursor-pointer"
                              >
                                <Navigation className="w-3.5 h-3.5" /> Route
                              </button>
                            </div>
                          </div>
                        </article>
                      );
                    })}
                  </div>
                )}
              </section>
            )}

            {/* Honest Source Freshness Footer */}
            <footer className="rounded-2xl bg-sky-50/80 dark:bg-[#0B172E] border border-sky-200/70 dark:border-sky-800/40 p-3.5 text-[11px] font-medium text-slate-600 dark:text-sky-200/75 space-y-1">
              <p className="font-bold text-slate-800 dark:text-sky-100">
                Data Freshness & Verification Notice
              </p>
              <p>
                {syncState?.note ||
                  'Verified Jalpaiguri healthcare information is prioritized over automatically discovered listings. Missing doctor timings or fees are never invented.'}
              </p>
              {syncState?.lastRefreshedAt && (
                <p className="text-[10.5px] text-slate-500 dark:text-sky-300/70">
                  Last discovery sync: {new Date(syncState.lastRefreshedAt).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })} IST •{' '}
                  {syncState.sourcesUsed?.join(', ')}
                </p>
              )}
            </footer>
          </div>
        )}
      </main>

      {/* FILTER SHEET */}
      {showFilters && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-xs flex items-end sm:items-center justify-center"
          onClick={() => setShowFilters(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md bg-white dark:bg-[#0F1E3A] rounded-t-3xl sm:rounded-3xl p-5 space-y-4 border border-sky-200 dark:border-sky-800/60 max-h-[85vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-black text-slate-900 dark:text-white">Healthcare Filters</h3>
              <button type="button" onClick={() => setShowFilters(false)} className="cursor-pointer">
                <X className="w-5 h-5 text-slate-500" />
              </button>
            </div>

            <div className="space-y-2">
              <p className="text-xs font-black text-slate-700 dark:text-sky-200">Distance Radius</p>
              <div className="grid grid-cols-2 gap-2">
                {([
                  { id: '1', label: 'Within 1 km' },
                  { id: '3', label: 'Within 3 km' },
                  { id: '5', label: 'Within 5 km' },
                  { id: 'all', label: 'Anywhere in Jalpaiguri' }
                ] as Array<{ id: RadiusFilter; label: string }>).map((r) => (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => setRadiusFilter(r.id)}
                    className={`py-2 px-3 rounded-xl text-xs font-bold border cursor-pointer ${
                      radiusFilter === r.id
                        ? 'bg-sky-600 text-white border-sky-600'
                        : 'bg-sky-50/50 dark:bg-[#132647] border-sky-200 dark:border-sky-700/50 text-slate-700 dark:text-sky-100'
                    }`}
                  >
                    {r.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <p className="text-xs font-black text-slate-700 dark:text-sky-200">Quick Filters</p>
              <div className="space-y-2 text-xs font-bold text-slate-700 dark:text-sky-100">
                {[
                  { label: 'Nearest first', checked: sortNearest, toggle: () => setSortNearest((v) => !v) },
                  { label: 'Scheduled today', checked: onlyScheduledToday, toggle: () => setOnlyScheduledToday((v) => !v) },
                  { label: 'Confirmed availability only', checked: onlyConfirmedAvail, toggle: () => setOnlyConfirmedAvail((v) => !v) },
                  { label: 'Verified doctors only', checked: onlyVerifiedDoctors, toggle: () => setOnlyVerifiedDoctors((v) => !v) },
                  { label: 'Open pharmacies / 24h', checked: onlyOpenPharmacies, toggle: () => setOnlyOpenPharmacies((v) => !v) },
                  { label: 'Government hospitals', checked: onlyGovtHospitals, toggle: () => setOnlyGovtHospitals((v) => !v) },
                  { label: 'Private clinics & polyclinics', checked: onlyPrivateClinics, toggle: () => setOnlyPrivateClinics((v) => !v) }
                ].map((opt) => (
                  <label
                    key={opt.label}
                    className="flex items-center justify-between p-2.5 rounded-xl bg-sky-50/60 dark:bg-[#132647] border border-sky-200/70 dark:border-sky-800/40 cursor-pointer"
                  >
                    <span>{opt.label}</span>
                    <input
                      type="checkbox"
                      checked={opt.checked}
                      onChange={opt.toggle}
                      className="w-4 h-4 accent-sky-600"
                    />
                  </label>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2 pt-1">
              <button
                type="button"
                onClick={clearAllFilters}
                className="py-2.5 rounded-2xl bg-slate-100 dark:bg-[#132647] text-slate-700 dark:text-sky-100 text-xs font-extrabold cursor-pointer"
              >
                Reset All
              </button>
              <button
                type="button"
                onClick={() => setShowFilters(false)}
                className="py-2.5 rounded-2xl bg-gradient-to-r from-sky-500 to-blue-600 text-white text-xs font-black cursor-pointer"
              >
                Apply Filters
              </button>
            </div>
          </div>
        </div>
      )}

      {/* DOCTOR DETAIL MODAL (Multi-Chamber & Weekly Monday-Sunday Timetable) */}
      {selectedDoctor && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={() => setSelectedDoctor(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-2xl max-h-[92vh] bg-white dark:bg-[#0B1730] rounded-t-3xl sm:rounded-3xl border border-sky-200 dark:border-sky-800/60 flex flex-col overflow-hidden"
          >
            {/* Header */}
            <div className="bg-gradient-to-r from-sky-500 via-blue-600 to-cyan-600 p-4 text-white flex items-start justify-between gap-3">
              <div className="flex items-start gap-3 min-w-0">
                <div className="w-16 h-16 rounded-2xl overflow-hidden shrink-0 border-2 border-white/70">
                  <HealthcarePhoto
                    src={selectedDoctor.photoUrl}
                    kind="doctor"
                    alt={selectedDoctor.name}
                    initials={getInitials(selectedDoctor.name)}
                  />
                </div>
                <div className="min-w-0">
                  <h3 className="text-base sm:text-lg font-black leading-snug break-words">
                    {selectedDoctor.name}
                  </h3>
                  <p className="text-xs font-bold text-cyan-100">{selectedDoctor.specialty}</p>
                  <p className="text-[11px] font-semibold text-sky-100">
                    {selectedDoctor.qualifications || 'Qualifications unavailable'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedDoctor(null)}
                className="w-8 h-8 rounded-full bg-white/20 flex items-center justify-center cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Sub Tabs */}
            <div className="grid grid-cols-3 gap-1 p-2 bg-sky-50 dark:bg-[#0D1E3B] border-b border-sky-200/70 dark:border-sky-800/50">
              {([
                { id: 'chambers', label: 'Chambers' },
                { id: 'schedule', label: 'Weekly Timetable' },
                { id: 'about', label: 'Profile & Source' }
              ] as const).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setDoctorModalTab(t.id)}
                  className={`py-2 rounded-xl text-xs font-extrabold cursor-pointer ${
                    doctorModalTab === t.id
                      ? 'bg-sky-600 text-white'
                      : 'text-slate-700 dark:text-sky-200'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            {/* Scrollable Body */}
            <div className="flex-1 overflow-y-auto p-4 space-y-4">
              {doctorModalTab === 'chambers' && (
                <>
                  <p className="text-xs font-bold text-sky-800 dark:text-sky-200 bg-sky-50 dark:bg-[#10203D] border border-sky-200/80 dark:border-sky-800/40 rounded-xl p-2.5">
                    Always call the chamber to confirm consultation timings before travelling.
                  </p>
                  {((locationsByDoctor.get(selectedDoctor.id) || []).length > 0
                    ? locationsByDoctor.get(selectedDoctor.id)!
                    : [
                        {
                          id: `fallback_${selectedDoctor.id}`,
                          doctorId: selectedDoctor.id,
                          establishmentId: '',
                          establishmentName: selectedDoctor.primaryChamberName || 'Primary Chamber',
                          establishmentType: 'chamber' as const,
                          address: selectedDoctor.address || 'Address not confirmed yet',
                          locality: selectedDoctor.locality || 'Jalpaiguri',
                          lat: selectedDoctor.lat || 0,
                          lng: selectedDoctor.lng || 0,
                          appointmentPhone: selectedDoctor.phone,
                          feeText: selectedDoctor.feeText,
                          source: selectedDoctor.source
                        }
                      ]
                  ).map((loc) => {
                    const locSched = schedules.find(
                      (s) => s.locationId === loc.id && s.status === 'published'
                    );
                    const locAvail = computeDoctorAvailability(locSched ? [locSched] : []);
                    return (
                      <div
                        key={loc.id}
                        className="rounded-2xl bg-sky-50/60 dark:bg-[#10203D] border border-sky-200/80 dark:border-sky-800/50 p-3.5 space-y-2.5"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <span className="text-[10px] font-black uppercase tracking-wider text-sky-700 dark:text-sky-300">
                              {facilityTypeLabel(loc.establishmentType)}
                            </span>
                            <h4 className="text-sm font-black text-slate-900 dark:text-white leading-snug">
                              {loc.establishmentName}
                            </h4>
                            <p className="text-xs font-medium text-slate-600 dark:text-sky-200/80 leading-snug mt-0.5">
                              {loc.address}
                            </p>
                          </div>
                          <span className={`shrink-0 text-[10px] font-bold px-2 py-0.5 rounded-full ${locAvail.badgeClass}`}>
                            {locAvail.labelEn}
                          </span>
                        </div>
                        <div className="flex flex-wrap gap-3 text-xs font-bold text-slate-700 dark:text-sky-100">
                          {loc.feeText ? (
                            <span>Fee: {loc.feeText}</span>
                          ) : typeof loc.consultationFee === 'number' ? (
                            <span>Fee: ₹{loc.consultationFee}</span>
                          ) : (
                            <span className="text-slate-400">Fee not confirmed</span>
                          )}
                          {loc.appointmentRequired && (
                            <span className="text-sky-700 dark:text-sky-300">Appointment required</span>
                          )}
                        </div>
                        <div className="flex flex-wrap gap-2">
                          {loc.appointmentPhone && (
                            <button
                              type="button"
                              onClick={() => openResidentContact(`tel:${loc.appointmentPhone!.replace(/\s+/g, '')}`)}
                              className="px-3 py-2 rounded-xl bg-cyan-600 text-white text-xs font-black inline-flex items-center gap-1 cursor-pointer"
                            >
                              <Phone className="w-3.5 h-3.5" />
                              Call to Confirm
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedDoctor(null);
                              handleDirections({
                                id: loc.id,
                                name: `${selectedDoctor.name} — ${loc.establishmentName}`,
                                categoryLabel: facilityTypeLabel(loc.establishmentType),
                                address: loc.address,
                                lat: loc.lat,
                                lng: loc.lng,
                                placeId: loc.placeId,
                                phone: loc.appointmentPhone
                              });
                            }}
                            className="px-3 py-2 rounded-xl bg-gradient-to-r from-sky-500 to-blue-600 text-white text-xs font-black inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Navigation className="w-3.5 h-3.5" />
                            Directions
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </>
              )}

              {doctorModalTab === 'schedule' && (
                <div className="space-y-3">
                  {isScheduleStale(
                    selectedDoctor.source?.lastVerifiedAt ||
                      selectedDoctor.updatedAt ||
                      selectedDoctor.source?.retrievedAt
                  ) && (
                    <div className="rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/50 p-2.5 text-xs font-bold text-amber-800 dark:text-amber-200 flex items-center gap-2">
                      <AlertCircle className="w-4 h-4 shrink-0" />
                      <span>
                        Schedule verification is older than 30 days or unverified. Always call the chamber to confirm today&apos;s sitting hours.
                      </span>
                    </div>
                  )}
                  {(schedulesByDoctor.get(selectedDoctor.id) || []).length === 0 ? (
                    <div className="p-6 text-center rounded-2xl bg-sky-50 dark:bg-[#10203D] border border-sky-200/80 dark:border-sky-800/40 space-y-2">
                      <Clock className="w-8 h-8 text-sky-500 mx-auto" />
                      <p className="text-sm font-black text-slate-900 dark:text-white">
                        Weekly schedule not confirmed yet.
                      </p>
                      <p className="text-xs font-medium text-slate-500 dark:text-sky-200/75">
                        We never show pharmacy or hospital opening hours as a doctor&apos;s consultation schedule.
                      </p>
                    </div>
                  ) : (
                    (schedulesByDoctor.get(selectedDoctor.id) || []).map((sched) => (
                      <div
                        key={sched.id}
                        className="rounded-2xl bg-sky-50/60 dark:bg-[#10203D] border border-sky-200/80 dark:border-sky-800/50 p-3.5 space-y-2.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <h4 className="text-sm font-black text-slate-900 dark:text-white">
                            {sched.establishmentName || 'Chamber'}
                          </h4>
                          <span className="text-[10px] font-bold text-sky-700 dark:text-sky-300">
                            IST (Asia/Kolkata)
                          </span>
                        </div>
                        <div className="divide-y divide-sky-200/60 dark:divide-sky-800/40">
                          {DAYS_OF_WEEK.map((day) => {
                            const sessions = sched.weekly?.[day.key] || [];
                            const isToday = todayMeta.dayKey === day.key;
                            return (
                              <div
                                key={day.key}
                                className={`py-2 flex items-start justify-between gap-3 text-xs ${
                                  isToday ? 'font-black text-sky-700 dark:text-sky-300' : 'text-slate-700 dark:text-sky-100'
                                }`}
                              >
                                <span className="w-24 shrink-0">
                                  {isBengali ? day.bn : day.label} {isToday ? '(Today)' : ''}
                                </span>
                                <span className="text-right font-semibold">
                                  {sessions.length > 0
                                    ? sessions.map(formatSessionRange).join(' | ')
                                    : 'No session'}
                                </span>
                              </div>
                            );
                          })}
                        </div>
                        {Array.isArray(sched.exceptions) && sched.exceptions.length > 0 && (
                          <div className="rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/50 p-2.5 space-y-1">
                            <p className="text-[10.5px] font-black text-amber-800 dark:text-amber-300 uppercase">
                              Upcoming Exceptions / Leave
                            </p>
                            {sched.exceptions.map((ex) => (
                              <p key={ex.id} className="text-[11px] font-semibold text-amber-900 dark:text-amber-200">
                                {ex.date} — {ex.type.toUpperCase()} {ex.note ? `(${ex.note})` : ''}
                              </p>
                            ))}
                          </div>
                        )}
                      </div>
                    ))
                  )}
                </div>
              )}

              {doctorModalTab === 'about' && (
                <div className="space-y-3 text-xs font-medium text-slate-700 dark:text-sky-100">
                  {selectedDoctor.bio && (
                    <div className="p-3.5 rounded-2xl bg-sky-50/70 dark:bg-[#10203D] border border-sky-200/70 dark:border-sky-800/40">
                      <p className="font-black text-slate-900 dark:text-white mb-1">Biography</p>
                      <p>{selectedDoctor.bio}</p>
                    </div>
                  )}
                  <div className="p-3.5 rounded-2xl bg-sky-50/70 dark:bg-[#10203D] border border-sky-200/70 dark:border-sky-800/40 space-y-1">
                    <p>
                      <strong>Registration:</strong>{' '}
                      {selectedDoctor.registrationNumber || 'Not verified'}
                    </p>
                    <p>
                      <strong>Experience:</strong>{' '}
                      {selectedDoctor.experienceText ||
                        (typeof selectedDoctor.experienceYears === 'number'
                          ? `${selectedDoctor.experienceYears} years`
                          : 'Unavailable')}
                    </p>
                    <p>
                      <strong>Languages:</strong>{' '}
                      {selectedDoctor.languages?.length ? selectedDoctor.languages.join(', ') : 'Not listed'}
                    </p>
                    <p>
                      <strong>Source:</strong> {selectedDoctor.source?.sourceName || 'MYJPG Directory'}
                    </p>
                    {selectedDoctor.source?.sourceUrl && (
                      <button
                        type="button"
                        onClick={() => openResidentContact(selectedDoctor.source.sourceUrl!, '_blank')}
                        className="text-sky-700 dark:text-sky-300 font-bold inline-flex items-center gap-1 cursor-pointer hover:underline"
                      >
                        <ExternalLink className="w-3.5 h-3.5" /> View Original Source
                      </button>
                    )}
                    <p>
                      <strong>Verification:</strong> {selectedDoctor.verificationStatus.replace(/_/g, ' ')}
                    </p>
                  </div>
                </div>
              )}
            </div>

            {/* Footer actions */}
            <div className="p-3.5 bg-sky-50 dark:bg-[#0D1E3B] border-t border-sky-200/80 dark:border-sky-800/50 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    handleShare(
                      selectedDoctor.name,
                      `${selectedDoctor.name} (${selectedDoctor.specialty}) — ${selectedDoctor.primaryChamberName || 'Jalpaiguri'}`
                    )
                  }
                  className="px-3 py-2 rounded-xl bg-white dark:bg-[#132647] border border-sky-200 dark:border-sky-700/50 text-xs font-extrabold text-sky-700 dark:text-sky-200 inline-flex items-center gap-1 cursor-pointer"
                >
                  <Share2 className="w-3.5 h-3.5" /> Share
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const target = selectedDoctor;
                    setSelectedDoctor(null);
                    setReportModal({
                      reportType: 'schedule_correction',
                      targetType: 'doctor',
                      targetId: target.id,
                      targetName: target.name
                    });
                  }}
                  className="px-3 py-2 rounded-xl bg-white dark:bg-[#132647] border border-sky-200 dark:border-sky-700/50 text-xs font-extrabold text-slate-700 dark:text-sky-100 inline-flex items-center gap-1 cursor-pointer"
                >
                  <Clock className="w-3.5 h-3.5" /> Suggest Timing Fix
                </button>
              </div>
              <button
                type="button"
                onClick={() => {
                  const target = selectedDoctor;
                  setSelectedDoctor(null);
                  setReportModal({
                    reportType: 'incorrect_info',
                    targetType: 'doctor',
                    targetId: target.id,
                    targetName: target.name
                  });
                }}
                className="px-3 py-2 rounded-xl text-xs font-extrabold text-red-600 dark:text-red-400 inline-flex items-center gap-1 cursor-pointer"
              >
                <Flag className="w-3.5 h-3.5" /> Report
              </button>
            </div>
          </div>
        </div>
      )}

      {/* PHARMACY / HOSPITAL / CLINIC / DIAGNOSTIC DETAIL MODAL */}
      {selectedEstablishment && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={() => setSelectedEstablishment(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-2xl max-h-[92vh] bg-white dark:bg-[#0B1730] rounded-t-3xl sm:rounded-3xl border border-sky-200 dark:border-sky-800/60 flex flex-col overflow-hidden"
          >
            <div className="relative h-44 bg-sky-100 dark:bg-[#10203D] shrink-0">
              <HealthcarePhoto
                src={selectedEstablishment.coverPhotoUrl}
                placeId={selectedEstablishment.placeId}
                photoRef={selectedEstablishment.photoRef}
                kind={selectedEstablishment.type}
                alt={selectedEstablishment.name}
                width={900}
                height={420}
              />
              <div className="absolute inset-0 bg-gradient-to-t from-slate-950/80 via-slate-950/20 to-transparent" />
              <button
                type="button"
                onClick={() => setSelectedEstablishment(null)}
                className="absolute top-3 right-3 w-9 h-9 rounded-full bg-slate-950/55 text-white flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
              <div className="absolute bottom-3 left-4 right-4 text-white">
                <span className="text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded-full bg-sky-600">
                  {selectedEstablishment.categoryLabel}
                </span>
                <h3 className="text-lg font-black mt-1 leading-snug">{selectedEstablishment.name}</h3>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-4">
              <div className="space-y-2 text-xs font-semibold text-slate-700 dark:text-sky-100">
                <p className="flex items-start gap-2">
                  <MapPin className="w-4 h-4 text-sky-500 shrink-0 mt-0.5" />
                  <span>{selectedEstablishment.address}</span>
                </p>
                {selectedEstablishment.openingHours?.weekdayDescriptions?.length ? (
                  <div className="p-3 rounded-2xl bg-sky-50/70 dark:bg-[#10203D] border border-sky-200/70 dark:border-sky-800/40 space-y-1">
                    <p className="font-black text-slate-900 dark:text-white flex items-center gap-1.5">
                      <Clock className="w-3.5 h-3.5 text-sky-500" /> Opening Hours
                    </p>
                    {selectedEstablishment.openingHours.weekdayDescriptions.map((line, i) => (
                      <p key={i} className="text-[11px] text-slate-600 dark:text-sky-200/80">
                        {line}
                      </p>
                    ))}
                  </div>
                ) : selectedEstablishment.is24Hours ? (
                  <p className="text-cyan-700 dark:text-cyan-300 font-black">Verified 24-hour service</p>
                ) : (
                  <p className="text-slate-400">Opening hours not confirmed.</p>
                )}
                {Array.isArray(selectedEstablishment.govtSchemesEmpaneled) &&
                  selectedEstablishment.govtSchemesEmpaneled.length > 0 && (
                    <div className="p-3 rounded-2xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200/70 dark:border-emerald-800/40 space-y-1">
                      <p className="font-black text-emerald-900 dark:text-emerald-200 text-xs">
                        Empaneled Government Health Schemes
                      </p>
                      <p className="text-[11px] font-bold text-emerald-800 dark:text-emerald-300">
                        {selectedEstablishment.govtSchemesEmpaneled.join(' • ')} (Confirm eligibility at hospital helpdesk)
                      </p>
                    </div>
                  )}
              </div>

              {/* Action buttons */}
              <div className="grid grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    const est = selectedEstablishment;
                    setSelectedEstablishment(null);
                    handleDirections({
                      id: est.id,
                      name: est.name,
                      categoryLabel: est.categoryLabel,
                      address: est.address,
                      lat: est.lat,
                      lng: est.lng,
                      placeId: est.placeId,
                      phone: est.phone,
                      distanceText: est.distanceText
                    });
                  }}
                  className="py-2.5 rounded-xl bg-gradient-to-r from-sky-500 to-blue-600 text-white text-xs font-black flex items-center justify-center gap-1 cursor-pointer"
                >
                  <Navigation className="w-3.5 h-3.5" /> Directions
                </button>
                {selectedEstablishment.phone || selectedEstablishment.emergencyPhone ? (
                  <button
                    type="button"
                    onClick={() =>
                      openResidentContact(
                        `tel:${String(selectedEstablishment.phone || selectedEstablishment.emergencyPhone).replace(/\s+/g, '')}`
                      )
                    }
                    className="py-2.5 rounded-xl bg-cyan-600 text-white text-xs font-black flex items-center justify-center gap-1 cursor-pointer"
                  >
                    <Phone className="w-3.5 h-3.5" /> Call
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled
                    className="py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-400 text-xs font-bold"
                  >
                    No Phone
                  </button>
                )}
                <button
                  type="button"
                  onClick={() =>
                    handleShare(
                      selectedEstablishment.name,
                      `${selectedEstablishment.name} — ${selectedEstablishment.address}`
                    )
                  }
                  className="py-2.5 rounded-xl bg-sky-50 dark:bg-[#132647] border border-sky-200 dark:border-sky-700/50 text-sky-700 dark:text-sky-200 text-xs font-extrabold flex items-center justify-center gap-1 cursor-pointer"
                >
                  <Share2 className="w-3.5 h-3.5" /> Share
                </button>
              </div>

              {/* Doctors Available at This Pharmacy / Facility */}
              <div className="space-y-2.5 pt-2 border-t border-sky-100 dark:border-sky-800/50">
                <h4 className="text-sm font-black text-slate-900 dark:text-white flex items-center gap-1.5">
                  <Stethoscope className="w-4 h-4 text-sky-600" />
                  <span>
                    {selectedEstablishment.type === 'pharmacy'
                      ? 'Doctors Available at This Pharmacy'
                      : 'Doctors Practicing Here'}
                  </span>
                </h4>
                {doctorsAtSelectedEstablishment.length === 0 ? (
                  <div className="p-4 rounded-2xl bg-sky-50/70 dark:bg-[#10203D] border border-sky-200/70 dark:border-sky-800/40 text-xs font-medium text-slate-500 dark:text-sky-200/75">
                    No doctor chambers are linked to this establishment yet. Know a doctor who visits here? Suggest a listing below.
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {doctorsAtSelectedEstablishment.map(({ location: loc, doctor, schedules: locScheds }) => {
                      const avail = computeDoctorAvailability(locScheds);
                      return (
                        <button
                          key={loc.id}
                          type="button"
                          onClick={() => {
                            setSelectedEstablishment(null);
                            handleOpenDoctor(doctor, 'schedule');
                          }}
                          className="w-full text-left p-3 rounded-2xl bg-sky-50/70 dark:bg-[#10203D] border border-sky-200/80 dark:border-sky-800/50 hover:border-sky-400 flex items-start justify-between gap-3 cursor-pointer"
                        >
                          <div className="min-w-0">
                            <p className="text-sm font-black text-slate-900 dark:text-white">{doctor.name}</p>
                            <p className="text-xs font-bold text-sky-700 dark:text-sky-300">{doctor.specialty}</p>
                            <p className="text-[11px] font-semibold text-slate-600 dark:text-sky-200/80 mt-0.5">
                              {avail.nextSessionText}
                            </p>
                          </div>
                          <span className={`shrink-0 text-[10px] font-bold px-2 py-0.5 rounded-full ${avail.badgeClass}`}>
                            {avail.labelEn}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              <div className="flex items-center justify-between pt-2 border-t border-sky-100 dark:border-sky-800/40">
                <span className="text-[10.5px] font-semibold text-slate-400">
                  Source: {selectedEstablishment.source?.sourceName || 'Public listing'}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    const est = selectedEstablishment;
                    setSelectedEstablishment(null);
                    setReportModal({
                      reportType: 'incorrect_info',
                      targetType:
                        est.type === 'pharmacy'
                          ? 'pharmacy'
                          : est.type === 'diagnostic_centre'
                          ? 'diagnostic_centre'
                          : est.type === 'hospital' || est.type === 'government_hospital' || est.type === 'nursing_home'
                          ? 'hospital'
                          : 'clinic',
                      targetId: est.id,
                      targetName: est.name
                    });
                  }}
                  className="text-xs font-extrabold text-red-600 dark:text-red-400 inline-flex items-center gap-1 cursor-pointer"
                >
                  <Flag className="w-3.5 h-3.5" /> Report Incorrect Info
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* REPORT / REQUEST DOCTOR / SCHEDULE CORRECTION MODAL */}
      {reportModal && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={() => setReportModal(null)}
        >
          <form
            onSubmit={handleSubmitReport}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md bg-white dark:bg-[#0F1E3A] rounded-t-3xl sm:rounded-3xl p-5 space-y-3 border border-sky-200 dark:border-sky-800/60"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-black text-slate-900 dark:text-white">
                {reportModal.reportType === 'doctor_listing_request'
                  ? 'Request a Doctor Listing'
                  : reportModal.reportType === 'schedule_correction'
                  ? 'Suggest Schedule Correction'
                  : 'Report Incorrect Information'}
              </h3>
              <button type="button" onClick={() => setReportModal(null)} className="cursor-pointer">
                <X className="w-4 h-4 text-slate-500" />
              </button>
            </div>
            <p className="text-xs font-semibold text-sky-700 dark:text-sky-300">
              {reportModal.targetName}
            </p>
            {reportModal.reportType === 'incorrect_info' && (
              <select
                value={reportReason}
                onChange={(e) => setReportReason(e.target.value)}
                className="w-full px-3 py-2.5 rounded-xl bg-sky-50 dark:bg-[#132647] border border-sky-200 dark:border-sky-700/50 text-xs font-semibold text-slate-900 dark:text-white"
              >
                <option>Incorrect consultation timing</option>
                <option>Wrong phone number</option>
                <option>Wrong address / map pin</option>
                <option>Permanently closed</option>
                <option>Duplicate listing</option>
              </select>
            )}
            {reportModal.reportType === 'schedule_correction' && (
              <input
                type="text"
                value={reportScheduleText}
                onChange={(e) => setReportScheduleText(e.target.value)}
                placeholder="e.g. Mon, Wed, Fri 5:00 PM – 8:00 PM at Dinbazar"
                className="w-full px-3 py-2.5 rounded-xl bg-sky-50 dark:bg-[#132647] border border-sky-200 dark:border-sky-700/50 text-xs font-semibold text-slate-900 dark:text-white"
              />
            )}
            <textarea
              required
              rows={3}
              value={reportDetails}
              onChange={(e) => setReportDetails(e.target.value)}
              placeholder={
                reportModal.reportType === 'doctor_listing_request'
                  ? 'Doctor name, specialization, chamber/pharmacy name, locality, and phone (if known)...'
                  : 'Share details so our administrator can verify...'
              }
              className="w-full px-3 py-2.5 rounded-xl bg-sky-50 dark:bg-[#132647] border border-sky-200 dark:border-sky-700/50 text-xs font-semibold text-slate-900 dark:text-white"
            />
            <input
              type="tel"
              value={reportPhone}
              onChange={(e) => setReportPhone(e.target.value)}
              placeholder="Your contact phone (optional, for verification)"
              className="w-full px-3 py-2.5 rounded-xl bg-sky-50 dark:bg-[#132647] border border-sky-200 dark:border-sky-700/50 text-xs font-semibold text-slate-900 dark:text-white"
            />
            <button
              type="submit"
              disabled={submittingReport}
              className="w-full py-2.5 rounded-2xl bg-gradient-to-r from-sky-500 to-blue-600 text-white text-xs font-black flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60"
            >
              {submittingReport && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>Submit for Review</span>
            </button>
          </form>
        </div>
      )}
    </div>
  );
};
