import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Archive,
  BadgeCheck,
  Building2,
  Calendar,
  Camera,
  CheckCircle2,
  Copy,
  ExternalLink,
  Eye,
  FileWarning,
  Flag,
  FlaskConical,
  Hospital,
  ImagePlus,
  Link2,
  Loader2,
  MapPin,
  Pill,
  Plus,
  RefreshCw,
  Search,
  Sparkles,
  Stethoscope,
  Trash2,
  Upload,
  X
} from 'lucide-react';
import { AdvancedMarker, Map as GoogleMapCanvas, Pin } from '@vis.gl/react-google-maps';
import {
  collection,
  deleteDoc,
  doc,
  limit,
  onSnapshot,
  orderBy,
  query,
  setDoc,
  updateDoc
} from '../../lib/firestore';
import { db } from '../../lib/firebase';
import { apiUrl } from '../../lib/apiUrl';
import { logAdminAction } from '../../utils/adminAudit';
import {
  ConsultationLocation,
  ConsultationSchedule,
  ConsultationSession,
  DAYS_OF_WEEK,
  DOCTOR_SPECIALTIES,
  DayOfWeekKey,
  DoctorProfile,
  HealthcareAuditLog,
  HealthcareEstablishment,
  HealthcareFacilityType,
  HealthcareReport,
  ScheduleException
} from '../../types/healthcare';
import {
  detectScheduleConflicts,
  facilityCollectionName,
  facilityTypeLabel,
  uploadHealthcareMediaToStorage,
  validateHealthcareImage
} from '../../utils/healthcareUtils';
import {
  DEFAULT_GOOGLE_MAP_ID,
  GMP_SOLUTION_CHANNEL,
  JALPAIGURI_CORE_CENTER,
  MyJpgMapsProvider,
  useGoogleMapsApiKey
} from '../../utils/googleMapsHelpers';

type HealthcareAdminTab =
  | 'overview'
  | 'doctors'
  | 'add-doctor'
  | 'pharmacies'
  | 'add-pharmacy'
  | 'facilities'
  | 'chambers'
  | 'schedules'
  | 'missing-photos'
  | 'missing-info'
  | 'pending'
  | 'corrections'
  | 'reports'
  | 'logs';

interface AdminHealthcarePanelProps {
  adminUser: any;
}

const DraggablePinPicker: React.FC<{
  lat: number;
  lng: number;
  onChange: (lat: number, lng: number) => void;
}> = ({ lat, lng, onChange }) => {
  const { apiKey } = useGoogleMapsApiKey();
  if (!apiKey) {
    return (
      <p className="text-[11px] text-amber-700 bg-amber-50 p-2 rounded-xl">
        Google Maps key unavailable — enter latitude/longitude manually.
      </p>
    );
  }
  return (
    <div className="h-56 w-full rounded-2xl overflow-hidden border border-sky-200">
      <MyJpgMapsProvider apiKey={apiKey}>
        <GoogleMapCanvas
          mapId={DEFAULT_GOOGLE_MAP_ID}
          defaultCenter={{
            lat: Number.isFinite(lat) && lat !== 0 ? lat : JALPAIGURI_CORE_CENTER.lat,
            lng: Number.isFinite(lng) && lng !== 0 ? lng : JALPAIGURI_CORE_CENTER.lng
          }}
          defaultZoom={15}
          gestureHandling="greedy"
          streetViewControl={false}
          mapTypeControl={false}
          internalUsageAttributionIds={[GMP_SOLUTION_CHANNEL]}
          className="w-full h-full"
          onClick={(ev) => {
            const pos = ev.detail?.latLng;
            if (pos && typeof pos.lat === 'number' && typeof pos.lng === 'number') {
              onChange(Number(pos.lat.toFixed(6)), Number(pos.lng.toFixed(6)));
            }
          }}
        >
          <AdvancedMarker
            position={{
              lat: Number.isFinite(lat) && lat !== 0 ? lat : JALPAIGURI_CORE_CENTER.lat,
              lng: Number.isFinite(lng) && lng !== 0 ? lng : JALPAIGURI_CORE_CENTER.lng
            }}
            draggable
            onDragEnd={(e: any) => {
              const p = e?.latLng;
              if (p) {
                const nextLat = typeof p.lat === 'function' ? p.lat() : p.lat;
                const nextLng = typeof p.lng === 'function' ? p.lng() : p.lng;
                if (typeof nextLat === 'number' && typeof nextLng === 'number') {
                  onChange(Number(nextLat.toFixed(6)), Number(nextLng.toFixed(6)));
                }
              }
            }}
          >
            <Pin background="#0284C7" borderColor="#FFFFFF" glyphColor="#FFFFFF" />
          </AdvancedMarker>
        </GoogleMapCanvas>
      </MyJpgMapsProvider>
    </div>
  );
};

export const AdminHealthcarePanel: React.FC<AdminHealthcarePanelProps> = ({ adminUser }) => {
  const [tab, setTab] = useState<HealthcareAdminTab>('overview');
  const [search, setSearch] = useState('');
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Live Firestore collections
  const [doctors, setDoctors] = useState<DoctorProfile[]>([]);
  const [pharmacies, setPharmacies] = useState<HealthcareEstablishment[]>([]);
  const [hospitals, setHospitals] = useState<HealthcareEstablishment[]>([]);
  const [clinics, setClinics] = useState<HealthcareEstablishment[]>([]);
  const [diagnostics, setDiagnostics] = useState<HealthcareEstablishment[]>([]);
  const [locations, setLocations] = useState<ConsultationLocation[]>([]);
  const [schedules, setSchedules] = useState<ConsultationSchedule[]>([]);
  const [reports, setReports] = useState<HealthcareReport[]>([]);
  const [auditLogs, setAuditLogs] = useState<HealthcareAuditLog[]>([]);

  // Discovery / Pending Verification candidates
  const [discoveredLeads, setDiscoveredLeads] = useState<DoctorProfile[]>([]);
  const [discoverSpec, setDiscoverSpec] = useState<string>('All');
  const [discoverLocality, setDiscoverLocality] = useState('');
  const [discoverQuery, setDiscoverQuery] = useState('');
  const [discovering, setDiscovering] = useState(false);
  const [discoveredSources, setDiscoveredSources] = useState<Array<{ url: string; title?: string }>>([]);

  // Add / Edit Doctor Form
  const [editingDoctorId, setEditingDoctorId] = useState<string | null>(null);
  const [docForm, setDocForm] = useState({
    name: '',
    nameBengali: '',
    qualifications: '',
    specialty: 'General Physician',
    registrationNumber: '',
    experienceYears: '',
    bio: '',
    photoUrl: '',
    phone: '',
    primaryChamberName: '',
    address: '',
    locality: 'Kadamtala',
    feeText: '',
    languages: 'English, Bengali',
    isVerified: true,
    published: true
  });
  const [uploadPct, setUploadPct] = useState<number | null>(null);

  // Add / Edit Pharmacy or Facility Form
  const [editingEstId, setEditingEstId] = useState<string | null>(null);
  const [estForm, setEstForm] = useState({
    name: '',
    type: 'pharmacy' as HealthcareFacilityType,
    address: '',
    locality: 'Kadamtala',
    lat: JALPAIGURI_CORE_CENTER.lat,
    lng: JALPAIGURI_CORE_CENTER.lng,
    phone: '',
    website: '',
    coverPhotoUrl: '',
    openTime: '08:00 AM',
    closeTime: '10:00 PM',
    workingDays: 'Mon – Sun',
    is24Hours: false,
    deliveryAvailable: false,
    hasEmergency: false,
    isVerified: true,
    published: true
  });

  // Chamber Linking Form (doctorId <-> establishmentId)
  const [chamberForm, setChamberForm] = useState({
    doctorId: '',
    establishmentId: '',
    appointmentPhone: '',
    consultationFee: '',
    appointmentRequired: false,
    isPrimary: false
  });

  // Weekly Schedule Editor State
  const [schedDoctorId, setSchedDoctorId] = useState('');
  const [schedLocationId, setSchedLocationId] = useState('');
  const [schedEffectiveFrom, setSchedEffectiveFrom] = useState('');
  const [schedConfirmed, setSchedConfirmed] = useState(false);
  const [schedWeekly, setSchedWeekly] = useState<Partial<Record<DayOfWeekKey, ConsultationSession[]>>>({});
  const [schedExceptions, setSchedExceptions] = useState<ScheduleException[]>([]);
  const [newExDate, setNewExDate] = useState('');
  const [newExType, setNewExType] = useState<'leave' | 'cancelled' | 'holiday' | 'modified'>('leave');
  const [newExNote, setNewExNote] = useState('');

  // Preview Modal
  const [previewDoctor, setPreviewDoctor] = useState<DoctorProfile | null>(null);

  const notify = (msg: string) => {
    setToast(msg);
    setError(null);
    window.setTimeout(() => setToast(null), 3200);
  };

  const recordAudit = async (action: string, targetCollection: string, targetId: string, summary: string) => {
    const id = `haudit_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    try {
      await setDoc(doc(db, 'healthcareAuditLogs', id), {
        id,
        action,
        targetCollection,
        targetId,
        summary,
        actorUid: adminUser?.uid || 'admin',
        actorEmail: adminUser?.email || '',
        createdAt: new Date().toISOString()
      });
    } catch {}
    void logAdminAction({ action, section: 'Healthcare', targetCollection, targetId, summary });
  };

  useEffect(() => {
    if (!db) return;
    const unsubs: Array<() => void> = [];
    const bind = (colName: string, setter: (rows: any[]) => void) => {
      unsubs.push(
        onSnapshot(
          collection(db, colName),
          (snap) => setter(snap.docs.map((d) => ({ id: d.id, ...d.data() }))),
          (err) => console.warn(`[AdminHealthcare] ${colName} error:`, err.message)
        )
      );
    };
    bind('doctors', setDoctors);
    bind('pharmacies', setPharmacies);
    bind('hospitals', setHospitals);
    bind('clinics', setClinics);
    bind('diagnosticCentres', setDiagnostics);
    bind('consultationLocations', setLocations);
    bind('consultationSchedules', setSchedules);
    bind('healthcareReports', setReports);
    unsubs.push(
      onSnapshot(
        query(collection(db, 'healthcareAuditLogs'), orderBy('createdAt', 'desc'), limit(50)),
        (snap) => setAuditLogs(snap.docs.map((d) => ({ id: d.id, ...d.data() } as HealthcareAuditLog))),
        () => {}
      )
    );
    return () => unsubs.forEach((fn) => fn());
  }, []);

  // Load any cached backend leads
  useEffect(() => {
    fetch(apiUrl('/api/healthcare/discover'))
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (Array.isArray(data?.doctorLeads)) setDiscoveredLeads(data.doctorLeads);
      })
      .catch(() => {});
  }, []);

  const allEstablishments = useMemo(
    () => [...pharmacies, ...hospitals, ...clinics, ...diagnostics],
    [pharmacies, hospitals, clinics, diagnostics]
  );

  // When doctor + location selected in Schedule Editor, load existing draft/published schedule
  useEffect(() => {
    if (!schedDoctorId || !schedLocationId) return;
    const existing = schedules.find(
      (s) => s.doctorId === schedDoctorId && s.locationId === schedLocationId && s.status !== 'archived'
    );
    if (existing) {
      setSchedWeekly(existing.weekly || {});
      setSchedExceptions(existing.exceptions || []);
      setSchedEffectiveFrom(existing.effectiveFrom || '');
      setSchedConfirmed(Boolean(existing.confirmedAvailability));
    } else {
      setSchedWeekly({});
      setSchedExceptions([]);
      setSchedEffectiveFrom('');
      setSchedConfirmed(false);
    }
  }, [schedDoctorId, schedLocationId, schedules]);

  const liveScheduleConflicts = useMemo(() => {
    if (!schedDoctorId || !schedLocationId) return [];
    const loc = locations.find((l) => l.id === schedLocationId);
    const candidate: ConsultationSchedule = {
      id: `sched_${schedDoctorId}_${schedLocationId}`,
      doctorId: schedDoctorId,
      locationId: schedLocationId,
      establishmentId: loc?.establishmentId || '',
      establishmentName: loc?.establishmentName || 'Selected Chamber',
      timezone: 'Asia/Kolkata',
      weekly: schedWeekly,
      status: 'draft',
      source: {
        sourceType: 'admin_manual',
        sourceName: 'Admin Editor',
        retrievedAt: new Date().toISOString(),
        verificationStatus: 'admin_verified'
      }
    };
    return detectScheduleConflicts(
      candidate,
      schedules.filter((s) => s.doctorId === schedDoctorId)
    );
  }, [schedDoctorId, schedLocationId, schedWeekly, locations, schedules]);

  const handleUploadPhoto = async (
    file: File,
    folder: 'doctors' | 'establishments',
    targetId: string,
    onUrl: (url: string) => void
  ) => {
    const invalid = validateHealthcareImage(file);
    if (invalid) return setError(invalid);
    setUploadPct(0);
    setError(null);
    try {
      const url = await uploadHealthcareMediaToStorage(targetId, folder, file, setUploadPct);
      onUrl(url);
      notify('Photo uploaded to Firebase Storage.');
    } catch (err: any) {
      setError(err?.message || 'Storage upload failed. Verify storage.rules deployment.');
    } finally {
      setUploadPct(null);
    }
  };

  const handleSaveDoctor = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!docForm.name.trim()) return setError('Doctor full name is required.');
    setBusy(true);
    setError(null);
    try {
      const id =
        editingDoctorId ||
        `doc_${docForm.name.toLowerCase().replace(/[^a-z0-9]+/g, '_').slice(0, 32)}_${Date.now().toString(36).slice(-4)}`;
      const nowIso = new Date().toISOString();
      const payload: DoctorProfile = {
        id,
        name: docForm.name.trim(),
        nameBengali: docForm.nameBengali.trim() || undefined,
        qualifications: docForm.qualifications.trim(),
        specialty: docForm.specialty,
        registrationNumber: docForm.registrationNumber.trim() || undefined,
        experienceYears: docForm.experienceYears ? Number(docForm.experienceYears) : null,
        bio: docForm.bio.trim() || undefined,
        photoUrl: docForm.photoUrl.trim() || undefined,
        phone: docForm.phone.trim() || undefined,
        primaryChamberName: docForm.primaryChamberName.trim() || undefined,
        address: docForm.address.trim() || undefined,
        locality: docForm.locality.trim() || 'Jalpaiguri',
        feeText: docForm.feeText.trim() || undefined,
        languages: docForm.languages
          .split(',')
          .map((x) => x.trim())
          .filter(Boolean),
        isVerified: docForm.isVerified,
        verificationStatus: docForm.isVerified ? 'admin_verified' : 'pending_verification',
        published: docForm.published,
        source: {
          sourceType: 'admin_manual',
          sourceName: 'MYJPG Admin Verified',
          retrievedAt: nowIso,
          lastVerifiedAt: docForm.isVerified ? nowIso : undefined,
          verificationStatus: docForm.isVerified ? 'admin_verified' : 'pending_verification'
        },
        sourcePriority: 1,
        updatedAt: nowIso,
        updatedByUid: adminUser?.uid || 'admin',
        ...(editingDoctorId ? {} : { createdAt: nowIso })
      };
      await setDoc(doc(db, 'doctors', id), payload, { merge: true });
      await recordAudit(editingDoctorId ? 'Update Doctor' : 'Add Doctor', 'doctors', id, payload.name);
      notify(editingDoctorId ? 'Doctor updated & synced live.' : 'Doctor added to directory.');
      setEditingDoctorId(null);
      setDocForm({
        name: '',
        nameBengali: '',
        qualifications: '',
        specialty: 'General Physician',
        registrationNumber: '',
        experienceYears: '',
        bio: '',
        photoUrl: '',
        phone: '',
        primaryChamberName: '',
        address: '',
        locality: 'Kadamtala',
        feeText: '',
        languages: 'English, Bengali',
        isVerified: true,
        published: true
      });
      setTab('doctors');
    } catch (err: any) {
      setError(err?.message || 'Failed to save doctor.');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveEstablishment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!estForm.name.trim()) return setError('Establishment name is required.');
    setBusy(true);
    setError(null);
    try {
      const colName = facilityCollectionName(estForm.type);
      const id =
        editingEstId ||
        `${estForm.type.slice(0, 4)}_${estForm.name.toLowerCase().replace(/[^a-z0-9]+/g, '_').slice(0, 28)}_${Date.now().toString(36).slice(-4)}`;
      const nowIso = new Date().toISOString();
      const payload: HealthcareEstablishment = {
        id,
        name: estForm.name.trim(),
        type: estForm.type,
        categoryLabel: facilityTypeLabel(estForm.type),
        coverPhotoUrl: estForm.coverPhotoUrl.trim() || undefined,
        address: estForm.address.trim() || `${estForm.locality}, Jalpaiguri`,
        locality: estForm.locality.trim() || 'Jalpaiguri',
        lat: Number(estForm.lat) || JALPAIGURI_CORE_CENTER.lat,
        lng: Number(estForm.lng) || JALPAIGURI_CORE_CENTER.lng,
        phone: estForm.phone.trim() || undefined,
        website: estForm.website.trim() || undefined,
        openingHours: {
          open: estForm.openTime,
          close: estForm.closeTime,
          workingDays: estForm.workingDays
        },
        is24Hours: estForm.is24Hours,
        deliveryAvailable: estForm.deliveryAvailable,
        hasEmergency: estForm.hasEmergency,
        isVerified: estForm.isVerified,
        verificationStatus: estForm.isVerified ? 'admin_verified' : 'pending_verification',
        published: estForm.published,
        source: {
          sourceType: 'admin_manual',
          sourceName: 'MYJPG Admin Verified',
          retrievedAt: nowIso,
          lastVerifiedAt: estForm.isVerified ? nowIso : undefined,
          verificationStatus: estForm.isVerified ? 'admin_verified' : 'pending_verification'
        },
        sourcePriority: 1,
        updatedAt: nowIso,
        updatedByUid: adminUser?.uid || 'admin',
        ...(editingEstId ? {} : { createdAt: nowIso })
      };
      await setDoc(doc(db, colName, id), payload, { merge: true });
      await recordAudit(editingEstId ? 'Update Establishment' : 'Add Establishment', colName, id, payload.name);
      notify(editingEstId ? 'Establishment updated live.' : 'Establishment added live.');
      setEditingEstId(null);
      setTab(estForm.type === 'pharmacy' ? 'pharmacies' : 'facilities');
    } catch (err: any) {
      setError(err?.message || 'Failed to save establishment.');
    } finally {
      setBusy(false);
    }
  };

  const handleLinkChamber = async (e: React.FormEvent) => {
    e.preventDefault();
    const docItem = doctors.find((d) => d.id === chamberForm.doctorId);
    const estItem = allEstablishments.find((x) => x.id === chamberForm.establishmentId);
    if (!docItem || !estItem) return setError('Select both a doctor and an establishment.');
    setBusy(true);
    try {
      const id = `loc_${docItem.id}_${estItem.id}`.slice(0, 120);
      const nowIso = new Date().toISOString();
      await setDoc(doc(db, 'consultationLocations', id), {
        id,
        doctorId: docItem.id,
        doctorName: docItem.name,
        establishmentId: estItem.id,
        establishmentName: estItem.name,
        establishmentType: estItem.type,
        address: estItem.address,
        locality: estItem.locality,
        lat: estItem.lat,
        lng: estItem.lng,
        placeId: estItem.placeId || null,
        appointmentPhone: chamberForm.appointmentPhone.trim() || docItem.phone || estItem.phone || null,
        consultationFee: chamberForm.consultationFee ? Number(chamberForm.consultationFee) : null,
        feeText: chamberForm.consultationFee ? `₹${chamberForm.consultationFee}` : null,
        appointmentRequired: chamberForm.appointmentRequired,
        isPrimary: chamberForm.isPrimary,
        published: true,
        source: {
          sourceType: 'admin_manual',
          sourceName: 'MYJPG Admin Link',
          retrievedAt: nowIso,
          lastVerifiedAt: nowIso,
          verificationStatus: 'admin_verified'
        },
        createdAt: nowIso,
        updatedAt: nowIso
      });
      await recordAudit(
        'Link Doctor to Chamber',
        'consultationLocations',
        id,
        `${docItem.name} ↔ ${estItem.name}`
      );
      notify(`Linked ${docItem.name} to ${estItem.name}.`);
      setChamberForm({
        doctorId: '',
        establishmentId: '',
        appointmentPhone: '',
        consultationFee: '',
        appointmentRequired: false,
        isPrimary: false
      });
    } catch (err: any) {
      setError(err?.message || 'Failed to link chamber.');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveSchedule = async (status: 'draft' | 'published') => {
    if (!schedDoctorId || !schedLocationId) {
      return setError('Select both a doctor and consultation chamber.');
    }
    const loc = locations.find((l) => l.id === schedLocationId);
    setBusy(true);
    try {
      const id = `sched_${schedDoctorId}_${schedLocationId}`.slice(0, 120);
      const nowIso = new Date().toISOString();
      await setDoc(
        doc(db, 'consultationSchedules', id),
        {
          id,
          doctorId: schedDoctorId,
          locationId: schedLocationId,
          establishmentId: loc?.establishmentId || '',
          establishmentName: loc?.establishmentName || 'Chamber',
          timezone: 'Asia/Kolkata',
          effectiveFrom: schedEffectiveFrom || null,
          weekly: schedWeekly,
          exceptions: schedExceptions,
          confirmedAvailability: schedConfirmed,
          status,
          conflictFlag: liveScheduleConflicts.length > 0,
          conflictNote:
            liveScheduleConflicts.length > 0
              ? `${liveScheduleConflicts.length} overlapping session(s) detected`
              : null,
          source: {
            sourceType: 'admin_manual',
            sourceName: 'MYJPG Admin Schedule',
            retrievedAt: nowIso,
            lastVerifiedAt: status === 'published' ? nowIso : undefined,
            verificationStatus: status === 'published' ? 'admin_verified' : 'pending_verification'
          },
          updatedAt: nowIso,
          updatedByUid: adminUser?.uid || 'admin'
        },
        { merge: true }
      );
      await recordAudit(
        status === 'published' ? 'Publish Schedule' : 'Save Schedule Draft',
        'consultationSchedules',
        id,
        `${loc?.doctorName || schedDoctorId} @ ${loc?.establishmentName || schedLocationId}`
      );
      notify(status === 'published' ? 'Schedule published live!' : 'Schedule draft saved.');
    } catch (err: any) {
      setError(err?.message || 'Failed to save schedule.');
    } finally {
      setBusy(false);
    }
  };

  const handleRunGeminiDiscovery = async () => {
    if (!adminUser) return setError('Admin session required.');
    setDiscovering(true);
    setError(null);
    try {
      const token = await adminUser.getIdToken();
      const resp = await fetch(apiUrl('/api/healthcare/admin/discover-doctors'), {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({
          specialty: discoverSpec,
          locality: discoverLocality.trim() || undefined,
          query: discoverQuery.trim() || undefined
        })
      });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data?.error || `HTTP ${resp.status}`);
      if (Array.isArray(data?.candidates)) {
        setDiscoveredLeads((prev) => {
          const map = new Map(prev.map((p) => [p.id, p]));
          data.candidates.forEach((c: DoctorProfile) => map.set(c.id, c));
          return Array.from(map.values());
        });
      }
      if (Array.isArray(data?.sources)) setDiscoveredSources(data.sources);
      notify(`Discovered ${data?.candidates?.length || 0} candidate doctors (pending verification).`);
    } catch (err: any) {
      setError(err?.message || 'Gemini doctor discovery failed.');
    } finally {
      setDiscovering(false);
    }
  };

  const handleRefreshPlacesBackend = async () => {
    if (!adminUser) return setError('Admin session required.');
    setDiscovering(true);
    setError(null);
    try {
      const token = await adminUser.getIdToken();
      const resp = await fetch(apiUrl('/api/healthcare/admin/refresh'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ includeGeminiDoctors: false })
      });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data?.error || `HTTP ${resp.status}`);
      notify(`Places discovery refreshed (${data?.establishments?.length || 0} establishments cached).`);
    } catch (err: any) {
      setError(err?.message || 'Places discovery refresh failed.');
    } finally {
      setDiscovering(false);
    }
  };

  const handleImportDoctorLead = async (lead: DoctorProfile) => {
    setBusy(true);
    try {
      const nowIso = new Date().toISOString();
      await setDoc(doc(db, 'doctors', lead.id), {
        ...lead,
        isVerified: true,
        verificationStatus: 'admin_verified',
        published: true,
        sourcePriority: 1,
        source: {
          ...lead.source,
          lastVerifiedAt: nowIso,
          verificationStatus: 'admin_verified'
        },
        updatedAt: nowIso,
        updatedByUid: adminUser?.uid || 'admin'
      });
      setDiscoveredLeads((prev) => prev.filter((x) => x.id !== lead.id));
      await recordAudit('Approve & Import Doctor Lead', 'doctors', lead.id, lead.name);
      notify(`${lead.name} approved & published live.`);
    } catch (err: any) {
      setError(err?.message || 'Failed to import doctor.');
    } finally {
      setBusy(false);
    }
  };

  const addSession = (day: DayOfWeekKey) => {
    const newSess: ConsultationSession = {
      id: `s_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
      startTime: '17:00',
      endTime: '20:00',
      label: 'Evening',
      appointmentOnly: false
    };
    setSchedWeekly((prev) => ({ ...prev, [day]: [...(prev[day] || []), newSess] }));
  };

  const updateSession = (day: DayOfWeekKey, id: string, patch: Partial<ConsultationSession>) => {
    setSchedWeekly((prev) => ({
      ...prev,
      [day]: (prev[day] || []).map((s) => (s.id === id ? { ...s, ...patch } : s))
    }));
  };

  const removeSession = (day: DayOfWeekKey, id: string) => {
    setSchedWeekly((prev) => ({
      ...prev,
      [day]: (prev[day] || []).filter((s) => s.id !== id)
    }));
  };

  const copyMondayToAll = () => {
    const mon = schedWeekly.monday || [];
    if (mon.length === 0) return setError('Add at least one session on Monday first.');
    const next: Partial<Record<DayOfWeekKey, ConsultationSession[]>> = { ...schedWeekly };
    DAYS_OF_WEEK.forEach((d) => {
      if (d.key === 'sunday') return;
      next[d.key] = mon.map((s) => ({ ...s, id: `s_${d.key}_${Math.random().toString(36).slice(2, 6)}` }));
    });
    setSchedWeekly(next);
    notify('Copied Monday sessions to Tue–Sat.');
  };

  // Real-time KPI stats
  const missingPhotosDoctors = doctors.filter((d) => !d.photoUrl && !d.isArchived);
  const missingInfoDoctors = doctors.filter(
    (d) => (!d.phone || !d.address || !d.qualifications) && !d.isArchived
  );
  const pendingDoctors = doctors.filter(
    (d) => (!d.isVerified || d.verificationStatus === 'pending_verification') && !d.isArchived
  );
  const openCorrections = reports.filter((r) => r.reportType === 'schedule_correction' && r.status === 'open');
  const openReports = reports.filter((r) => r.reportType !== 'schedule_correction' && r.status === 'open');

  const sidebarTabs: Array<{ id: HealthcareAdminTab; label: string; icon: React.ComponentType<any>; badge?: number }> = [
    { id: 'overview', label: 'Healthcare Overview', icon: Activity },
    { id: 'doctors', label: 'All Doctors', icon: Stethoscope, badge: doctors.length },
    { id: 'add-doctor', label: 'Add Doctor', icon: Plus },
    { id: 'pharmacies', label: 'All Pharmacies', icon: Pill, badge: pharmacies.length },
    { id: 'add-pharmacy', label: 'Add Pharmacy', icon: Plus },
    { id: 'facilities', label: 'Hospitals & Clinics', icon: Hospital, badge: hospitals.length + clinics.length + diagnostics.length },
    { id: 'chambers', label: 'Consultation Chambers', icon: Link2, badge: locations.length },
    { id: 'schedules', label: 'Weekly Schedules', icon: Calendar },
    { id: 'missing-photos', label: 'Missing Photos', icon: ImagePlus, badge: missingPhotosDoctors.length },
    { id: 'missing-info', label: 'Missing Info', icon: FileWarning, badge: missingInfoDoctors.length },
    { id: 'pending', label: 'Pending Verification', icon: Sparkles, badge: pendingDoctors.length + discoveredLeads.length },
    { id: 'corrections', label: 'Schedule Corrections', icon: Calendar, badge: openCorrections.length },
    { id: 'reports', label: 'Reported Listings', icon: Flag, badge: openReports.length },
    { id: 'logs', label: 'Activity Logs', icon: Activity }
  ];

  const q = search.trim().toLowerCase();

  return (
    <div className="space-y-4">
      {/* Feedback Banners */}
      {toast && (
        <div className="rounded-2xl bg-sky-600 text-white px-4 py-2.5 text-xs font-bold flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{toast}</span>
        </div>
      )}
      {error && (
        <div className="rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 px-4 py-2.5 text-xs font-bold flex items-center justify-between gap-2">
          <span className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            {error}
          </span>
          <button type="button" onClick={() => setError(null)} className="cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Horizontal / Wrapped Section Navigation */}
      <div className="flex flex-wrap gap-1.5 bg-white border border-sky-200/80 rounded-2xl p-2 shadow-xs">
        {sidebarTabs.map((item) => {
          const Icon = item.icon;
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setTab(item.id);
                setError(null);
              }}
              className={`px-3 py-1.5 rounded-xl text-[11px] font-extrabold inline-flex items-center gap-1.5 transition-all cursor-pointer ${
                active
                  ? 'bg-gradient-to-r from-sky-500 to-blue-600 text-white shadow-xs'
                  : 'text-slate-700 hover:bg-sky-50'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{item.label}</span>
              {typeof item.badge === 'number' && item.badge > 0 && (
                <span
                  className={`px-1.5 py-0.5 rounded-full text-[9px] font-black ${
                    active ? 'bg-white/25 text-white' : 'bg-sky-100 text-sky-800'
                  }`}
                >
                  {item.badge}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* OVERVIEW */}
      {tab === 'overview' && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
            {[
              { label: 'Total Doctors', val: doctors.length, go: 'doctors' as const },
              { label: 'Verified Doctors', val: doctors.filter((d) => d.isVerified).length, go: 'doctors' as const },
              { label: 'Total Pharmacies', val: pharmacies.length, go: 'pharmacies' as const },
              { label: 'Hospitals & Nursing Homes', val: hospitals.length, go: 'facilities' as const },
              { label: 'Clinics & Diagnostics', val: clinics.length + diagnostics.length, go: 'facilities' as const },
              { label: 'Linked Chambers', val: locations.length, go: 'chambers' as const },
              { label: 'Missing Photos', val: missingPhotosDoctors.length, go: 'missing-photos' as const },
              { label: 'Open Reports & Fixes', val: openReports.length + openCorrections.length, go: 'reports' as const }
            ].map((k) => (
              <button
                key={k.label}
                type="button"
                onClick={() => setTab(k.go)}
                className="rounded-2xl bg-white border border-sky-200/80 p-4 text-left hover:border-sky-400 transition-all cursor-pointer"
              >
                <p className="text-[11px] font-bold text-slate-500">{k.label}</p>
                <p className="text-2xl font-black text-sky-800 mt-1">{k.val}</p>
              </button>
            ))}
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={handleRefreshPlacesBackend}
              disabled={discovering}
              className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-sky-500 to-blue-600 text-white text-xs font-black inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
            >
              <RefreshCw className={`w-4 h-4 ${discovering ? 'animate-spin' : ''}`} />
              Refresh Google Places Cache
            </button>
            <button
              type="button"
              onClick={() => setTab('pending')}
              className="px-4 py-2.5 rounded-xl bg-cyan-600 text-white text-xs font-black inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Sparkles className="w-4 h-4" />
              Discover Real Doctors (Gemini Search)
            </button>
          </div>
        </div>
      )}

      {/* ALL DOCTORS */}
      {tab === 'doctors' && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="w-4 h-4 text-sky-600 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search doctors by name, specialty, locality..."
                className="w-full pl-9 pr-3 py-2 rounded-xl bg-white border border-sky-200 text-xs font-semibold"
              />
            </div>
            <button
              type="button"
              onClick={() => {
                setEditingDoctorId(null);
                setTab('add-doctor');
              }}
              className="px-3.5 py-2 rounded-xl bg-sky-600 text-white text-xs font-black inline-flex items-center gap-1 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" /> Add Doctor
            </button>
          </div>

          <div className="rounded-3xl bg-white border border-sky-200/80 overflow-x-auto">
            <table className="w-full min-w-[680px] text-left text-xs">
              <thead className="bg-sky-50 text-sky-900 border-b border-sky-100">
                <tr>
                  <th className="p-3 font-black">Doctor</th>
                  <th className="p-3 font-black">Specialty</th>
                  <th className="p-3 font-black">Status</th>
                  <th className="p-3 font-black">Chambers</th>
                  <th className="p-3 font-black">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-sky-100">
                {doctors
                  .filter(
                    (d) =>
                      !q ||
                      `${d.name} ${d.specialty} ${d.locality || ''} ${d.primaryChamberName || ''}`
                        .toLowerCase()
                        .includes(q)
                  )
                  .map((d) => {
                    const chCount = locations.filter((l) => l.doctorId === d.id).length;
                    return (
                      <tr key={d.id} className="hover:bg-sky-50/40">
                        <td className="p-3">
                          <div className="flex items-center gap-2.5">
                            {d.photoUrl ? (
                              <img
                                src={d.photoUrl}
                                alt={d.name}
                                className="w-9 h-9 rounded-xl object-cover border border-sky-200"
                              />
                            ) : (
                              <div className="w-9 h-9 rounded-xl bg-sky-100 text-sky-700 flex items-center justify-center font-black text-[10px]">
                                NO
                              </div>
                            )}
                            <div>
                              <p className="font-black text-slate-900">{d.name}</p>
                              <p className="text-[10.5px] text-slate-500">{d.qualifications || '—'}</p>
                            </div>
                          </div>
                        </td>
                        <td className="p-3 font-bold text-sky-800">{d.specialty}</td>
                        <td className="p-3">
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-black ${
                              d.isArchived
                                ? 'bg-slate-200 text-slate-700'
                                : d.isVerified && d.published
                                ? 'bg-sky-100 text-sky-800'
                                : 'bg-amber-100 text-amber-800'
                            }`}
                          >
                            {d.isArchived ? 'Archived' : d.published ? (d.isVerified ? 'Verified Live' : 'Pending') : 'Unpublished'}
                          </span>
                        </td>
                        <td className="p-3 font-bold">{chCount}</td>
                        <td className="p-3">
                          <div className="flex flex-wrap gap-1.5">
                            <button
                              type="button"
                              onClick={() => setPreviewDoctor(d)}
                              className="px-2 py-1 rounded-lg bg-sky-50 text-sky-700 font-bold text-[10.5px] cursor-pointer"
                            >
                              <Eye className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setEditingDoctorId(d.id);
                                setDocForm({
                                  name: d.name || '',
                                  nameBengali: d.nameBengali || '',
                                  qualifications: d.qualifications || '',
                                  specialty: d.specialty || 'General Physician',
                                  registrationNumber: d.registrationNumber || '',
                                  experienceYears: d.experienceYears ? String(d.experienceYears) : '',
                                  bio: d.bio || '',
                                  photoUrl: d.photoUrl || '',
                                  phone: d.phone || '',
                                  primaryChamberName: d.primaryChamberName || '',
                                  address: d.address || '',
                                  locality: d.locality || 'Kadamtala',
                                  feeText: d.feeText || '',
                                  languages: (d.languages || []).join(', '),
                                  isVerified: Boolean(d.isVerified),
                                  published: d.published !== false
                                });
                                setTab('add-doctor');
                              }}
                              className="px-2 py-1 rounded-lg bg-blue-50 text-blue-700 font-bold text-[10.5px] cursor-pointer"
                            >
                              Edit
                            </button>
                            <button
                              type="button"
                              onClick={async () => {
                                await updateDoc(doc(db, 'doctors', d.id), {
                                  published: !d.published,
                                  updatedAt: new Date().toISOString()
                                });
                                await recordAudit('Toggle Doctor Publish', 'doctors', d.id, `${d.name} -> ${!d.published}`);
                                notify(`${d.name} ${!d.published ? 'published' : 'unpublished'}.`);
                              }}
                              className="px-2 py-1 rounded-lg bg-slate-100 text-slate-700 font-bold text-[10.5px] cursor-pointer"
                            >
                              {d.published ? 'Unpublish' : 'Publish'}
                            </button>
                            <button
                              type="button"
                              onClick={async () => {
                                await updateDoc(doc(db, 'doctors', d.id), {
                                  isArchived: !d.isArchived,
                                  published: false,
                                  updatedAt: new Date().toISOString()
                                });
                                await recordAudit('Archive Doctor', 'doctors', d.id, d.name);
                                notify(`${d.name} archived.`);
                              }}
                              className="px-2 py-1 rounded-lg bg-rose-50 text-rose-700 font-bold text-[10.5px] cursor-pointer"
                            >
                              <Archive className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
              </tbody>
            </table>
            {doctors.length === 0 && (
              <p className="p-8 text-center text-xs text-slate-500">
                No doctor records yet. Add a verified doctor or run Gemini discovery in Pending Verification.
              </p>
            )}
          </div>
        </div>
      )}

      {/* ADD / EDIT DOCTOR */}
      {tab === 'add-doctor' && (
        <form
          onSubmit={handleSaveDoctor}
          className="rounded-3xl bg-white border border-sky-200/80 p-5 space-y-4 max-w-3xl"
        >
          <div className="flex items-center justify-between">
            <h3 className="text-base font-black text-slate-900">
              {editingDoctorId ? 'Edit Doctor Profile' : 'Add Verified Doctor'}
            </h3>
            {editingDoctorId && (
              <button
                type="button"
                onClick={() => setEditingDoctorId(null)}
                className="text-xs font-bold text-slate-500 cursor-pointer"
              >
                Cancel Edit
              </button>
            )}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <input
              required
              placeholder="Full Name (e.g. Dr. ...) *"
              value={docForm.name}
              onChange={(e) => setDocForm({ ...docForm, name: e.target.value })}
              className="px-3 py-2.5 rounded-xl border border-sky-200 font-semibold"
            />
            <input
              placeholder="Bengali Name (optional)"
              value={docForm.nameBengali}
              onChange={(e) => setDocForm({ ...docForm, nameBengali: e.target.value })}
              className="px-3 py-2.5 rounded-xl border border-sky-200 font-semibold"
            />
            <select
              value={docForm.specialty}
              onChange={(e) => setDocForm({ ...docForm, specialty: e.target.value })}
              className="px-3 py-2.5 rounded-xl border border-sky-200 font-semibold bg-white"
            >
              {DOCTOR_SPECIALTIES.map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
            <input
              placeholder="Qualifications (MBBS, MD, etc.)"
              value={docForm.qualifications}
              onChange={(e) => setDocForm({ ...docForm, qualifications: e.target.value })}
              className="px-3 py-2.5 rounded-xl border border-sky-200 font-semibold"
            />
            <input
              placeholder="Medical Reg. Number (verified only)"
              value={docForm.registrationNumber}
              onChange={(e) => setDocForm({ ...docForm, registrationNumber: e.target.value })}
              className="px-3 py-2.5 rounded-xl border border-sky-200 font-semibold"
            />
            <input
              type="number"
              placeholder="Years of Experience (if confirmed)"
              value={docForm.experienceYears}
              onChange={(e) => setDocForm({ ...docForm, experienceYears: e.target.value })}
              className="px-3 py-2.5 rounded-xl border border-sky-200 font-semibold"
            />
            <input
              placeholder="Primary Chamber / Pharmacy / Hospital"
              value={docForm.primaryChamberName}
              onChange={(e) => setDocForm({ ...docForm, primaryChamberName: e.target.value })}
              className="px-3 py-2.5 rounded-xl border border-sky-200 font-semibold"
            />
            <input
              placeholder="Locality (e.g. Kadamtala, Dinbazar)"
              value={docForm.locality}
              onChange={(e) => setDocForm({ ...docForm, locality: e.target.value })}
              className="px-3 py-2.5 rounded-xl border border-sky-200 font-semibold"
            />
            <input
              placeholder="Complete Address"
              value={docForm.address}
              onChange={(e) => setDocForm({ ...docForm, address: e.target.value })}
              className="px-3 py-2.5 rounded-xl border border-sky-200 font-semibold sm:col-span-2"
            />
            <input
              placeholder="Appointment Phone"
              value={docForm.phone}
              onChange={(e) => setDocForm({ ...docForm, phone: e.target.value })}
              className="px-3 py-2.5 rounded-xl border border-sky-200 font-semibold"
            />
            <input
              placeholder="Consultation Fee (if confirmed, e.g. ₹500)"
              value={docForm.feeText}
              onChange={(e) => setDocForm({ ...docForm, feeText: e.target.value })}
              className="px-3 py-2.5 rounded-xl border border-sky-200 font-semibold"
            />
            <div className="sm:col-span-2 space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <input
                  placeholder="Authorized Photo URL (or upload below)"
                  value={docForm.photoUrl}
                  onChange={(e) => setDocForm({ ...docForm, photoUrl: e.target.value })}
                  className="flex-1 min-w-[200px] px-3 py-2.5 rounded-xl border border-sky-200 font-semibold"
                />
                <label className="px-3.5 py-2.5 rounded-xl bg-sky-100 text-sky-800 font-extrabold cursor-pointer inline-flex items-center gap-1.5">
                  <Upload className="w-3.5 h-3.5" />
                  <span>{uploadPct !== null ? `${uploadPct}%` : 'Upload Photo'}</span>
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) {
                        void handleUploadPhoto(f, 'doctors', editingDoctorId || `doc_${Date.now()}`, (url) =>
                          setDocForm((prev) => ({ ...prev, photoUrl: url }))
                        );
                      }
                    }}
                  />
                </label>
              </div>
              {docForm.photoUrl && (
                <img src={docForm.photoUrl} alt="Preview" className="w-20 h-20 rounded-2xl object-cover border border-sky-200" />
              )}
            </div>
            <textarea
              rows={2}
              placeholder="Short bio (optional)"
              value={docForm.bio}
              onChange={(e) => setDocForm({ ...docForm, bio: e.target.value })}
              className="px-3 py-2.5 rounded-xl border border-sky-200 font-semibold sm:col-span-2"
            />
          </div>
          <div className="flex flex-wrap gap-4 text-xs font-bold">
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={docForm.isVerified}
                onChange={(e) => setDocForm({ ...docForm, isVerified: e.target.checked })}
                className="accent-sky-600"
              />
              Admin Verified
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={docForm.published}
                onChange={(e) => setDocForm({ ...docForm, published: e.target.checked })}
                className="accent-sky-600"
              />
              Publish Live
            </label>
          </div>
          <button
            type="submit"
            disabled={busy}
            className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-sky-500 to-blue-600 text-white text-xs font-black cursor-pointer disabled:opacity-60"
          >
            {busy ? 'Saving...' : editingDoctorId ? 'Save Changes' : 'Save & Publish Doctor'}
          </button>
        </form>
      )}

      {/* ALL PHARMACIES */}
      {tab === 'pharmacies' && (
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search pharmacies..."
              className="flex-1 min-w-[200px] px-3 py-2 rounded-xl bg-white border border-sky-200 text-xs font-semibold"
            />
            <button
              type="button"
              onClick={() => {
                setEditingEstId(null);
                setEstForm((prev) => ({ ...prev, type: 'pharmacy' }));
                setTab('add-pharmacy');
              }}
              className="px-3.5 py-2 rounded-xl bg-cyan-600 text-white text-xs font-black inline-flex items-center gap-1 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" /> Add Pharmacy
            </button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {pharmacies
              .filter((p) => !q || `${p.name} ${p.address} ${p.locality}`.toLowerCase().includes(q))
              .map((p) => {
                const linkedCount = locations.filter((l) => l.establishmentId === p.id).length;
                return (
                  <div key={p.id} className="rounded-2xl bg-white border border-sky-200/80 p-4 space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h4 className="text-sm font-black text-slate-900">{p.name}</h4>
                        <p className="text-xs text-slate-500">{p.address}</p>
                        <p className="text-[11px] font-bold text-sky-700 mt-1">
                          {linkedCount} Doctor{linkedCount === 1 ? '' : 's'} linked •{' '}
                          {p.is24Hours ? '24 Hours' : p.openingHours?.open || 'Hours unset'}
                        </p>
                      </div>
                      {p.isVerified && <BadgeCheck className="w-4 h-4 text-blue-600 shrink-0" />}
                    </div>
                    <div className="flex flex-wrap gap-1.5 pt-2 border-t border-sky-100">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingEstId(p.id);
                          setEstForm({
                            name: p.name,
                            type: 'pharmacy',
                            address: p.address,
                            locality: p.locality,
                            lat: p.lat,
                            lng: p.lng,
                            phone: p.phone || '',
                            website: p.website || '',
                            coverPhotoUrl: p.coverPhotoUrl || '',
                            openTime: p.openingHours?.open || '08:00 AM',
                            closeTime: p.openingHours?.close || '10:00 PM',
                            workingDays: p.openingHours?.workingDays || 'Mon – Sun',
                            is24Hours: Boolean(p.is24Hours),
                            deliveryAvailable: Boolean(p.deliveryAvailable),
                            hasEmergency: false,
                            isVerified: Boolean(p.isVerified),
                            published: p.published !== false
                          });
                          setTab('add-pharmacy');
                        }}
                        className="px-2.5 py-1 rounded-lg bg-sky-50 text-sky-700 font-bold text-[11px] cursor-pointer"
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setChamberForm((prev) => ({ ...prev, establishmentId: p.id }));
                          setTab('chambers');
                        }}
                        className="px-2.5 py-1 rounded-lg bg-cyan-50 text-cyan-800 font-bold text-[11px] cursor-pointer"
                      >
                        Link Doctor
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          await updateDoc(doc(db, 'pharmacies', p.id), {
                            isClosed: !p.isClosed,
                            published: p.isClosed ? true : false,
                            updatedAt: new Date().toISOString()
                          });
                          notify(`Updated closed status for ${p.name}.`);
                        }}
                        className="px-2.5 py-1 rounded-lg bg-rose-50 text-rose-700 font-bold text-[11px] cursor-pointer"
                      >
                        {p.isClosed ? 'Reopen' : 'Mark Closed'}
                      </button>
                    </div>
                  </div>
                );
              })}
            {pharmacies.length === 0 && (
              <p className="text-xs text-slate-500 p-4">No manually verified pharmacies added yet.</p>
            )}
          </div>
        </div>
      )}

      {/* ADD / EDIT PHARMACY OR FACILITY (with Draggable Map Picker) */}
      {tab === 'add-pharmacy' && (
        <form
          onSubmit={handleSaveEstablishment}
          className="rounded-3xl bg-white border border-sky-200/80 p-5 space-y-4 max-w-3xl"
        >
          <h3 className="text-base font-black text-slate-900">
            {editingEstId ? 'Edit Healthcare Establishment' : 'Add Pharmacy / Hospital / Clinic'}
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <input
              required
              placeholder="Establishment Name *"
              value={estForm.name}
              onChange={(e) => setEstForm({ ...estForm, name: e.target.value })}
              className="px-3 py-2.5 rounded-xl border border-sky-200 font-semibold"
            />
            <select
              value={estForm.type}
              onChange={(e) => setEstForm({ ...estForm, type: e.target.value as HealthcareFacilityType })}
              className="px-3 py-2.5 rounded-xl border border-sky-200 font-semibold bg-white"
            >
              <option value="pharmacy">Pharmacy / Medical Store</option>
              <option value="government_hospital">Government Hospital</option>
              <option value="hospital">Private Hospital</option>
              <option value="nursing_home">Nursing Home</option>
              <option value="private_clinic">Private Clinic</option>
              <option value="polyclinic">Polyclinic</option>
              <option value="diagnostic_centre">Diagnostic Centre</option>
            </select>
            <input
              placeholder="Complete Address"
              value={estForm.address}
              onChange={(e) => setEstForm({ ...estForm, address: e.target.value })}
              className="px-3 py-2.5 rounded-xl border border-sky-200 font-semibold sm:col-span-2"
            />
            <input
              placeholder="Locality (e.g. Dinbazar, Kadamtala)"
              value={estForm.locality}
              onChange={(e) => setEstForm({ ...estForm, locality: e.target.value })}
              className="px-3 py-2.5 rounded-xl border border-sky-200 font-semibold"
            />
            <input
              placeholder="Phone Number"
              value={estForm.phone}
              onChange={(e) => setEstForm({ ...estForm, phone: e.target.value })}
              className="px-3 py-2.5 rounded-xl border border-sky-200 font-semibold"
            />
            <input
              placeholder="Opening Time (e.g. 08:00 AM)"
              value={estForm.openTime}
              onChange={(e) => setEstForm({ ...estForm, openTime: e.target.value })}
              className="px-3 py-2.5 rounded-xl border border-sky-200 font-semibold"
            />
            <input
              placeholder="Closing Time (e.g. 10:00 PM)"
              value={estForm.closeTime}
              onChange={(e) => setEstForm({ ...estForm, closeTime: e.target.value })}
              className="px-3 py-2.5 rounded-xl border border-sky-200 font-semibold"
            />
            <div className="sm:col-span-2 space-y-2">
              <div className="flex flex-wrap gap-2">
                <input
                  placeholder="Cover Photo URL"
                  value={estForm.coverPhotoUrl}
                  onChange={(e) => setEstForm({ ...estForm, coverPhotoUrl: e.target.value })}
                  className="flex-1 min-w-[200px] px-3 py-2.5 rounded-xl border border-sky-200 font-semibold"
                />
                <label className="px-3.5 py-2.5 rounded-xl bg-sky-100 text-sky-800 font-extrabold cursor-pointer inline-flex items-center gap-1.5">
                  <Camera className="w-3.5 h-3.5" /> Upload Cover
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) {
                        void handleUploadPhoto(f, 'establishments', editingEstId || `est_${Date.now()}`, (url) =>
                          setEstForm((prev) => ({ ...prev, coverPhotoUrl: url }))
                        );
                      }
                    }}
                  />
                </label>
              </div>
            </div>
          </div>

          {/* Draggable Google Maps Coordinate Picker */}
          <div className="space-y-2">
            <p className="text-xs font-black text-slate-800 flex items-center gap-1.5">
              <MapPin className="w-4 h-4 text-sky-600" />
              Exact Map Location (click map or drag marker)
            </p>
            <DraggablePinPicker
              lat={estForm.lat}
              lng={estForm.lng}
              onChange={(lat, lng) => setEstForm((prev) => ({ ...prev, lat, lng }))}
            />
            <div className="grid grid-cols-2 gap-2 text-xs">
              <input
                type="number"
                step="0.000001"
                value={estForm.lat}
                onChange={(e) => setEstForm({ ...estForm, lat: Number(e.target.value) })}
                className="px-3 py-2 rounded-xl border border-sky-200 font-mono"
              />
              <input
                type="number"
                step="0.000001"
                value={estForm.lng}
                onChange={(e) => setEstForm({ ...estForm, lng: Number(e.target.value) })}
                className="px-3 py-2 rounded-xl border border-sky-200 font-mono"
              />
            </div>
          </div>

          <div className="flex flex-wrap gap-4 text-xs font-bold">
            <label className="flex items-center gap-1.5 cursor-pointer">
              <input type="checkbox" checked={estForm.is24Hours} onChange={(e) => setEstForm({ ...estForm, is24Hours: e.target.checked })} className="accent-sky-600" />
              Verified 24 Hours
            </label>
            <label className="flex items-center gap-1.5 cursor-pointer">
              <input type="checkbox" checked={estForm.deliveryAvailable} onChange={(e) => setEstForm({ ...estForm, deliveryAvailable: e.target.checked })} className="accent-sky-600" />
              Delivery Available
            </label>
            <label className="flex items-center gap-1.5 cursor-pointer">
              <input type="checkbox" checked={estForm.hasEmergency} onChange={(e) => setEstForm({ ...estForm, hasEmergency: e.target.checked })} className="accent-red-600" />
              Verified Emergency Unit
            </label>
            <label className="flex items-center gap-1.5 cursor-pointer">
              <input type="checkbox" checked={estForm.isVerified} onChange={(e) => setEstForm({ ...estForm, isVerified: e.target.checked })} className="accent-sky-600" />
              Admin Verified
            </label>
            <label className="flex items-center gap-1.5 cursor-pointer">
              <input type="checkbox" checked={estForm.published} onChange={(e) => setEstForm({ ...estForm, published: e.target.checked })} className="accent-sky-600" />
              Publish Live
            </label>
          </div>
          <button
            type="submit"
            disabled={busy}
            className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-sky-500 to-blue-600 text-white text-xs font-black cursor-pointer"
          >
            {busy ? 'Saving...' : 'Save Establishment'}
          </button>
        </form>
      )}

      {/* HOSPITALS, CLINICS & DIAGNOSTICS */}
      {tab === 'facilities' && (
        <div className="space-y-3">
          <button
            type="button"
            onClick={() => {
              setEditingEstId(null);
              setEstForm((prev) => ({ ...prev, type: 'hospital' }));
              setTab('add-pharmacy');
            }}
            className="px-3.5 py-2 rounded-xl bg-sky-600 text-white text-xs font-black inline-flex items-center gap-1 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" /> Add Hospital / Clinic / Diagnostic
          </button>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {[...hospitals, ...clinics, ...diagnostics].map((est) => (
              <div key={est.id} className="rounded-2xl bg-white border border-sky-200/80 p-4 space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10px] font-black uppercase text-sky-700">
                    {facilityTypeLabel(est.type)}
                  </span>
                  {est.hasEmergency && (
                    <span className="text-[10px] font-black px-2 py-0.5 rounded-full bg-red-100 text-red-700">
                      Emergency
                    </span>
                  )}
                </div>
                <h4 className="text-sm font-black text-slate-900">{est.name}</h4>
                <p className="text-xs text-slate-500">{est.address}</p>
                <div className="flex gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => {
                      setChamberForm((prev) => ({ ...prev, establishmentId: est.id }));
                      setTab('chambers');
                    }}
                    className="px-2.5 py-1 rounded-lg bg-cyan-50 text-cyan-800 text-[11px] font-bold cursor-pointer"
                  >
                    Link Doctor
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* CONSULTATION CHAMBERS (Multi-Chamber Linker) */}
      {tab === 'chambers' && (
        <div className="space-y-4">
          <form onSubmit={handleLinkChamber} className="rounded-3xl bg-white border border-sky-200/80 p-5 space-y-3">
            <h3 className="text-sm font-black text-slate-900">
              Link Existing Doctor to Pharmacy / Hospital / Clinic (No Duplicates)
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <select
                required
                value={chamberForm.doctorId}
                onChange={(e) => setChamberForm({ ...chamberForm, doctorId: e.target.value })}
                className="px-3 py-2.5 rounded-xl border border-sky-200 font-semibold bg-white"
              >
                <option value="">Select Doctor *</option>
                {doctors.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name} ({d.specialty})
                  </option>
                ))}
              </select>
              <select
                required
                value={chamberForm.establishmentId}
                onChange={(e) => setChamberForm({ ...chamberForm, establishmentId: e.target.value })}
                className="px-3 py-2.5 rounded-xl border border-sky-200 font-semibold bg-white"
              >
                <option value="">Select Pharmacy / Hospital / Clinic *</option>
                {allEstablishments.map((x) => (
                  <option key={x.id} value={x.id}>
                    {x.name} ({facilityTypeLabel(x.type)})
                  </option>
                ))}
              </select>
              <input
                placeholder="Appointment Phone at this chamber"
                value={chamberForm.appointmentPhone}
                onChange={(e) => setChamberForm({ ...chamberForm, appointmentPhone: e.target.value })}
                className="px-3 py-2.5 rounded-xl border border-sky-200 font-semibold"
              />
              <input
                type="number"
                placeholder="Consultation Fee ₹ (optional)"
                value={chamberForm.consultationFee}
                onChange={(e) => setChamberForm({ ...chamberForm, consultationFee: e.target.value })}
                className="px-3 py-2.5 rounded-xl border border-sky-200 font-semibold"
              />
            </div>
            <div className="flex flex-wrap gap-4 text-xs font-bold">
              <label className="flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={chamberForm.isPrimary}
                  onChange={(e) => setChamberForm({ ...chamberForm, isPrimary: e.target.checked })}
                  className="accent-sky-600"
                />
                Primary Chamber
              </label>
              <label className="flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={chamberForm.appointmentRequired}
                  onChange={(e) => setChamberForm({ ...chamberForm, appointmentRequired: e.target.checked })}
                  className="accent-sky-600"
                />
                Appointment Required
              </label>
            </div>
            <button
              type="submit"
              disabled={busy}
              className="px-4 py-2 rounded-xl bg-gradient-to-r from-sky-500 to-blue-600 text-white text-xs font-black cursor-pointer"
            >
              Link Chamber
            </button>
          </form>

          <div className="space-y-2">
            {locations.map((loc) => (
              <div
                key={loc.id}
                className="rounded-2xl bg-white border border-sky-200/80 p-3.5 flex flex-wrap items-center justify-between gap-2 text-xs"
              >
                <div>
                  <p className="font-black text-slate-900">
                    {loc.doctorName || loc.doctorId} ↔ {loc.establishmentName}
                  </p>
                  <p className="text-slate-500">
                    {facilityTypeLabel(loc.establishmentType)} • {loc.address}
                  </p>
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setSchedDoctorId(loc.doctorId);
                      setSchedLocationId(loc.id);
                      setTab('schedules');
                    }}
                    className="px-3 py-1.5 rounded-lg bg-sky-100 text-sky-800 font-bold cursor-pointer"
                  >
                    Edit Schedule
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      await deleteDoc(doc(db, 'consultationLocations', loc.id));
                      await recordAudit('Remove Chamber Link', 'consultationLocations', loc.id, `${loc.doctorName} @ ${loc.establishmentName}`);
                      notify('Chamber link removed.');
                    }}
                    className="px-2.5 py-1.5 rounded-lg bg-rose-50 text-rose-700 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* WEEKLY SCHEDULE EDITOR */}
      {tab === 'schedules' && (
        <div className="rounded-3xl bg-white border border-sky-200/80 p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-base font-black text-slate-900">Weekly Consultation Schedule Editor (Asia/Kolkata)</h3>
            <button
              type="button"
              onClick={copyMondayToAll}
              className="px-3 py-1.5 rounded-xl bg-sky-50 border border-sky-200 text-sky-700 text-xs font-extrabold inline-flex items-center gap-1 cursor-pointer"
            >
              <Copy className="w-3.5 h-3.5" /> Copy Mon → Tue–Sat
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
            <select
              value={schedDoctorId}
              onChange={(e) => {
                setSchedDoctorId(e.target.value);
                setSchedLocationId('');
              }}
              className="px-3 py-2.5 rounded-xl border border-sky-200 font-semibold bg-white"
            >
              <option value="">Select Doctor</option>
              {doctors.map((d) => (
                <option key={d.id} value={d.id}>{d.name}</option>
              ))}
            </select>
            <select
              value={schedLocationId}
              onChange={(e) => setSchedLocationId(e.target.value)}
              className="px-3 py-2.5 rounded-xl border border-sky-200 font-semibold bg-white"
            >
              <option value="">Select Chamber</option>
              {locations
                .filter((l) => !schedDoctorId || l.doctorId === schedDoctorId)
                .map((l) => (
                  <option key={l.id} value={l.id}>{l.establishmentName}</option>
                ))}
            </select>
            <input
              type="date"
              value={schedEffectiveFrom}
              onChange={(e) => setSchedEffectiveFrom(e.target.value)}
              className="px-3 py-2.5 rounded-xl border border-sky-200 font-semibold"
              aria-label="Effective from date"
            />
          </div>

          {liveScheduleConflicts.length > 0 && (
            <div className="rounded-2xl bg-amber-50 border border-amber-300 p-3 text-xs text-amber-900 space-y-1">
              <p className="font-black flex items-center gap-1.5">
                <AlertTriangle className="w-4 h-4 text-amber-600" />
                Overlap Warning ({liveScheduleConflicts.length} conflict{liveScheduleConflicts.length > 1 ? 's' : ''})
              </p>
              {liveScheduleConflicts.slice(0, 4).map((c, idx) => (
                <p key={idx}>
                  {c.day.toUpperCase()}: {c.sessionA.startTime}–{c.sessionA.endTime} ({c.locationAName}) overlaps{' '}
                  {c.sessionB.startTime}–{c.sessionB.endTime} ({c.locationBName})
                </p>
              ))}
            </div>
          )}

          <div className="space-y-2.5">
            {DAYS_OF_WEEK.map((d) => {
              const list = schedWeekly[d.key] || [];
              return (
                <div key={d.key} className="rounded-2xl bg-sky-50/60 border border-sky-200/70 p-3 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-black text-slate-900">{d.label}</span>
                    <button
                      type="button"
                      onClick={() => addSession(d.key)}
                      className="text-[11px] font-extrabold text-sky-700 inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" /> Add Session
                    </button>
                  </div>
                  {list.map((sess) => (
                    <div key={sess.id} className="flex flex-wrap items-center gap-2 text-xs">
                      <input
                        type="time"
                        value={sess.startTime}
                        onChange={(e) => updateSession(d.key, sess.id, { startTime: e.target.value })}
                        className="px-2 py-1.5 rounded-lg border border-sky-200 bg-white font-semibold"
                      />
                      <span className="font-bold text-slate-500">to</span>
                      <input
                        type="time"
                        value={sess.endTime}
                        onChange={(e) => updateSession(d.key, sess.id, { endTime: e.target.value })}
                        className="px-2 py-1.5 rounded-lg border border-sky-200 bg-white font-semibold"
                      />
                      <label className="inline-flex items-center gap-1 text-[11px] font-bold">
                        <input
                          type="checkbox"
                          checked={Boolean(sess.appointmentOnly)}
                          onChange={(e) => updateSession(d.key, sess.id, { appointmentOnly: e.target.checked })}
                        />
                        By Appt.
                      </label>
                      <button
                        type="button"
                        onClick={() => removeSession(d.key, sess.id)}
                        className="text-rose-600 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              );
            })}
          </div>

          {/* Temporary Exceptions / Leave */}
          <div className="rounded-2xl bg-amber-50/60 border border-amber-200 p-3.5 space-y-2">
            <p className="text-xs font-black text-amber-900">Temporary Leave / Cancellation / Holiday Exceptions</p>
            <div className="flex flex-wrap gap-2 text-xs">
              <input
                type="date"
                value={newExDate}
                onChange={(e) => setNewExDate(e.target.value)}
                className="px-2.5 py-1.5 rounded-lg border border-amber-300 bg-white"
              />
              <select
                value={newExType}
                onChange={(e) => setNewExType(e.target.value as any)}
                className="px-2.5 py-1.5 rounded-lg border border-amber-300 bg-white"
              >
                <option value="leave">Temporary Leave</option>
                <option value="cancelled">Cancelled</option>
                <option value="holiday">Holiday</option>
              </select>
              <input
                placeholder="Reason / note"
                value={newExNote}
                onChange={(e) => setNewExNote(e.target.value)}
                className="flex-1 min-w-[140px] px-2.5 py-1.5 rounded-lg border border-amber-300 bg-white"
              />
              <button
                type="button"
                onClick={() => {
                  if (!newExDate) return;
                  setSchedExceptions((prev) => [
                    ...prev,
                    { id: `ex_${Date.now()}`, date: newExDate, type: newExType, note: newExNote.trim() }
                  ]);
                  setNewExDate('');
                  setNewExNote('');
                }}
                className="px-3 py-1.5 rounded-lg bg-amber-600 text-white font-bold cursor-pointer"
              >
                Add
              </button>
            </div>
            {schedExceptions.map((ex) => (
              <div key={ex.id} className="flex items-center justify-between text-xs bg-white px-3 py-1.5 rounded-lg border border-amber-200">
                <span><strong>{ex.date}</strong> • {ex.type} {ex.note ? `— ${ex.note}` : ''}</span>
                <button
                  type="button"
                  onClick={() => setSchedExceptions((prev) => prev.filter((x) => x.id !== ex.id))}
                  className="text-rose-600 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>

          <label className="flex items-center gap-2 text-xs font-bold cursor-pointer">
            <input
              type="checkbox"
              checked={schedConfirmed}
              onChange={(e) => setSchedConfirmed(e.target.checked)}
              className="accent-sky-600"
            />
            Confirmed directly with doctor / chamber (enables &quot;Within confirmed hours&quot; label)
          </label>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleSaveSchedule('draft')}
              className="px-4 py-2.5 rounded-xl bg-slate-100 text-slate-800 text-xs font-black cursor-pointer"
            >
              Save Draft
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleSaveSchedule('published')}
              className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-sky-500 to-blue-600 text-white text-xs font-black cursor-pointer"
            >
              Publish Live Schedule
            </button>
          </div>
        </div>
      )}

      {/* MISSING DOCTOR PHOTOS */}
      {tab === 'missing-photos' && (
        <div className="space-y-2.5">
          {missingPhotosDoctors.length === 0 ? (
            <p className="text-xs text-slate-500 p-4 bg-white rounded-2xl border border-sky-200">
              All listed doctors have photographs.
            </p>
          ) : (
            missingPhotosDoctors.map((d) => (
              <div key={d.id} className="rounded-2xl bg-white border border-sky-200/80 p-3.5 flex items-center justify-between gap-3">
                <div>
                  <p className="text-sm font-black text-slate-900">{d.name}</p>
                  <p className="text-xs text-sky-700 font-bold">{d.specialty}</p>
                </div>
                <label className="px-3 py-2 rounded-xl bg-sky-100 text-sky-800 text-xs font-black cursor-pointer inline-flex items-center gap-1.5">
                  <Upload className="w-3.5 h-3.5" /> Upload
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) {
                        void handleUploadPhoto(f, 'doctors', d.id, async (url) => {
                          await updateDoc(doc(db, 'doctors', d.id), { photoUrl: url, updatedAt: new Date().toISOString() });
                          await recordAudit('Upload Doctor Photo', 'doctors', d.id, d.name);
                        });
                      }
                    }}
                  />
                </label>
              </div>
            ))
          )}
        </div>
      )}

      {/* MISSING INFO */}
      {tab === 'missing-info' && (
        <div className="space-y-2">
          {missingInfoDoctors.map((d) => (
            <div key={d.id} className="rounded-2xl bg-white border border-sky-200/80 p-3.5 flex items-center justify-between gap-2 text-xs">
              <div>
                <p className="font-black text-slate-900">{d.name}</p>
                <p className="text-amber-700 font-semibold">
                  Missing: {[!d.phone && 'Phone', !d.address && 'Address', !d.qualifications && 'Qualifications'].filter(Boolean).join(', ')}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setEditingDoctorId(d.id);
                  setDocForm({
                    name: d.name,
                    nameBengali: d.nameBengali || '',
                    qualifications: d.qualifications || '',
                    specialty: d.specialty,
                    registrationNumber: d.registrationNumber || '',
                    experienceYears: d.experienceYears ? String(d.experienceYears) : '',
                    bio: d.bio || '',
                    photoUrl: d.photoUrl || '',
                    phone: d.phone || '',
                    primaryChamberName: d.primaryChamberName || '',
                    address: d.address || '',
                    locality: d.locality || 'Jalpaiguri',
                    feeText: d.feeText || '',
                    languages: (d.languages || []).join(', '),
                    isVerified: d.isVerified,
                    published: d.published
                  });
                  setTab('add-doctor');
                }}
                className="px-3 py-1.5 rounded-lg bg-sky-600 text-white font-bold cursor-pointer"
              >
                Complete
              </button>
            </div>
          ))}
          {missingInfoDoctors.length === 0 && (
            <p className="text-xs text-slate-500 p-4 bg-white rounded-2xl border border-sky-200">No doctors with missing core info.</p>
          )}
        </div>
      )}

      {/* PENDING VERIFICATION + GEMINI DISCOVERY */}
      {tab === 'pending' && (
        <div className="space-y-4">
          <div className="rounded-3xl bg-gradient-to-br from-sky-50 to-cyan-50 border border-sky-200 p-4 space-y-3">
            <h3 className="text-sm font-black text-sky-900 flex items-center gap-1.5">
              <Sparkles className="w-4 h-4 text-sky-600" />
              Discover Real Jalpaiguri Doctors (Gemini + Google Search Grounding)
            </h3>
            <p className="text-xs text-slate-600">
              All discovered candidates are placed in Pending Verification below with their original source URL. Nothing is auto-published or fabricated.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
              <select
                value={discoverSpec}
                onChange={(e) => setDiscoverSpec(e.target.value)}
                className="px-3 py-2 rounded-xl border border-sky-200 bg-white font-semibold"
              >
                <option value="All">All Specialties</option>
                {DOCTOR_SPECIALTIES.map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </select>
              <input
                placeholder="Locality (e.g. Kadamtala, Dinbazar)"
                value={discoverLocality}
                onChange={(e) => setDiscoverLocality(e.target.value)}
                className="px-3 py-2 rounded-xl border border-sky-200 bg-white font-semibold"
              />
              <input
                placeholder="Custom query (English or Bengali)"
                value={discoverQuery}
                onChange={(e) => setDiscoverQuery(e.target.value)}
                className="px-3 py-2 rounded-xl border border-sky-200 bg-white font-semibold"
              />
            </div>
            <button
              type="button"
              disabled={discovering}
              onClick={handleRunGeminiDiscovery}
              className="px-4 py-2 rounded-xl bg-gradient-to-r from-sky-500 to-blue-600 text-white text-xs font-black inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
            >
              {discovering && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>Search Real Doctors</span>
            </button>

            {discoveredSources.length > 0 && (
              <div className="flex flex-wrap gap-1.5 pt-1">
                {discoveredSources.slice(0, 8).map((s, idx) => (
                  <a
                    key={idx}
                    href={s.url}
                    target="_blank"
                    rel="noreferrer"
                    className="text-[10.5px] font-bold text-sky-700 bg-white border border-sky-200 px-2.5 py-1 rounded-full inline-flex items-center gap-1 hover:underline"
                  >
                    <ExternalLink className="w-3 h-3" /> {s.title || 'Source'}
                  </a>
                ))}
              </div>
            )}
          </div>

          <div className="space-y-2.5">
            {discoveredLeads.map((lead) => (
              <div key={lead.id} className="rounded-2xl bg-white border border-sky-200 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                <div className="space-y-0.5">
                  <p className="text-sm font-black text-slate-900">{lead.name}</p>
                  <p className="font-bold text-sky-700">{lead.specialty} • {lead.qualifications || 'Qual. unconfirmed'}</p>
                  <p className="text-slate-600">{lead.primaryChamberName || 'Chamber unconfirmed'} — {lead.address || lead.locality}</p>
                  {lead.source?.sourceUrl && (
                    <a href={lead.source.sourceUrl} target="_blank" rel="noreferrer" className="text-[11px] font-bold text-blue-600 hover:underline inline-flex items-center gap-1">
                      <ExternalLink className="w-3 h-3" /> {lead.source.sourceName}
                    </a>
                  )}
                </div>
                <div className="flex gap-2 shrink-0">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleImportDoctorLead(lead)}
                    className="px-3.5 py-2 rounded-xl bg-sky-600 text-white font-black cursor-pointer"
                  >
                    Approve & Publish
                  </button>
                  <button
                    type="button"
                    onClick={() => setDiscoveredLeads((prev) => prev.filter((x) => x.id !== lead.id))}
                    className="px-3 py-2 rounded-xl bg-rose-50 text-rose-700 font-bold cursor-pointer"
                  >
                    Dismiss
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* SCHEDULE CORRECTIONS & REPORTED LISTINGS */}
      {(tab === 'corrections' || tab === 'reports') && (
        <div className="space-y-2.5">
          {reports
            .filter((r) => (tab === 'corrections' ? r.reportType === 'schedule_correction' : r.reportType !== 'schedule_correction'))
            .map((rep) => (
              <div key={rep.id} className="rounded-2xl bg-white border border-sky-200/80 p-4 space-y-2 text-xs">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="font-black text-slate-900">{rep.targetName}</p>
                    <p className="text-sky-700 font-bold">{rep.reportType.replace(/_/g, ' ')} {rep.reason ? `• ${rep.reason}` : ''}</p>
                    {rep.proposedScheduleText && (
                      <p className="font-bold text-blue-700 mt-0.5">Proposed: {rep.proposedScheduleText}</p>
                    )}
                    <p className="text-slate-600 mt-1">{rep.details}</p>
                  </div>
                  <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[10px] font-black">
                    {rep.status}
                  </span>
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={async () => {
                      await updateDoc(doc(db, 'healthcareReports', rep.id), { status: 'resolved', updatedAt: new Date().toISOString() });
                      await recordAudit('Resolve Healthcare Report', 'healthcareReports', rep.id, rep.targetName);
                      notify('Marked resolved.');
                    }}
                    className="px-3 py-1.5 rounded-lg bg-sky-600 text-white font-bold cursor-pointer"
                  >
                    Mark Resolved
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      await updateDoc(doc(db, 'healthcareReports', rep.id), { status: 'rejected', updatedAt: new Date().toISOString() });
                      notify('Marked rejected.');
                    }}
                    className="px-3 py-1.5 rounded-lg bg-slate-100 text-slate-700 font-bold cursor-pointer"
                  >
                    Dismiss
                  </button>
                </div>
              </div>
            ))}
        </div>
      )}

      {/* ACTIVITY AUDIT LOGS */}
      {tab === 'logs' && (
        <div className="rounded-3xl bg-white border border-sky-200/80 divide-y divide-sky-100">
          {auditLogs.map((log) => (
            <div key={log.id} className="p-3.5 text-xs flex items-center justify-between gap-3">
              <div>
                <p className="font-black text-slate-900">{log.action}</p>
                <p className="text-slate-500">{log.summary} • {log.targetCollection}/{log.targetId}</p>
              </div>
              <span className="text-[10px] text-slate-400 shrink-0">
                {new Date(log.createdAt).toLocaleString()}
              </span>
            </div>
          ))}
          {auditLogs.length === 0 && <p className="p-6 text-center text-xs text-slate-500">No audit entries yet.</p>}
        </div>
      )}

      {/* PREVIEW DOCTOR MODAL */}
      {previewDoctor && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4"
          onClick={() => setPreviewDoctor(null)}
        >
          <div onClick={(e) => e.stopPropagation()} className="w-full max-w-md rounded-3xl bg-white p-5 space-y-3 border border-sky-200">
            <div className="flex justify-between items-start">
              <div>
                <p className="text-[10px] font-black uppercase text-sky-600">Public Card Preview</p>
                <h4 className="text-base font-black text-slate-900">{previewDoctor.name}</h4>
                <p className="text-xs font-bold text-sky-700">{previewDoctor.specialty}</p>
              </div>
              <button type="button" onClick={() => setPreviewDoctor(null)} className="cursor-pointer">
                <X className="w-4 h-4 text-slate-500" />
              </button>
            </div>
            <p className="text-xs text-slate-700">{previewDoctor.qualifications || 'Qualifications unavailable'}</p>
            <p className="text-xs text-slate-600">{previewDoctor.primaryChamberName} — {previewDoctor.address}</p>
            <p className="text-xs font-bold text-slate-800">Fee: {previewDoctor.feeText || 'Not confirmed'} • Phone: {previewDoctor.phone || 'Unavailable'}</p>
          </div>
        </div>
      )}
    </div>
  );
};
