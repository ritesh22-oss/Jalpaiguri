import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Archive,
  CheckCircle2,
  Loader2,
  Plus,
  RefreshCw,
  Search,
  Sparkles,
  Trash2,
  Upload,
  X,
  XCircle
} from 'lucide-react';
import { collection, doc, limit, onSnapshot, query, setDoc, updateDoc, deleteDoc, where } from '../../lib/firestore';
import { db } from '../../lib/firebase';
import { apiUrl } from '../../lib/apiUrl';
import { logAdminAction } from '../../utils/adminAudit';
import {
  ANIMAL_CATEGORIES,
  AnimalReport,
  AnimalServiceItem,
  LocalServiceVertical,
  LostFoundPetListing,
  PetAdoptionListing,
  RENTAL_SUBCATEGORIES,
  RentalListing,
  RentalRequest,
  ServiceAuditLog,
  ServiceReport,
  VEHICLE_CATEGORIES,
  VehicleAssistanceRequest,
  VehicleProviderProfile,
  VehicleServiceItem
} from '../../types/localServices';
import { JALPAIGURI_SERVICE_LOCALITIES, getRentalGroupForCategory } from '../../utils/localServicesShared';
import { formatINR, formatTimeAgo, uploadLocalServiceMedia } from '../../utils/localServicesClient';

interface AdminLocalServicesPanelProps {
  vertical: LocalServiceVertical;
  adminUser: any;
}

const REPORT_STATUSES = [
  'Report Submitted',
  'Under Review',
  'Rescue Contacted',
  'Assistance Accepted',
  'Resolved',
  'Expired'
] as const;

export const AdminLocalServicesPanel: React.FC<AdminLocalServicesPanelProps> = ({ vertical, adminUser }) => {
  const [tab, setTab] = useState<string>('overview');
  const [search, setSearch] = useState('');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  // Shared records
  const [reports, setReports] = useState<ServiceReport[]>([]);
  const [auditLogs, setAuditLogs] = useState<ServiceAuditLog[]>([]);
  const [geminiLeads, setGeminiLeads] = useState<any[]>([]);
  const [geminiQuery, setGeminiQuery] = useState('');

  // Vehicle state
  const [vehServices, setVehServices] = useState<VehicleServiceItem[]>([]);
  const [vehProviders, setVehProviders] = useState<VehicleProviderProfile[]>([]);
  const [vehAssistance, setVehAssistance] = useState<VehicleAssistanceRequest[]>([]);

  // Animal state
  const [aniServices, setAniServices] = useState<AnimalServiceItem[]>([]);
  const [aniReports, setAniReports] = useState<AnimalReport[]>([]);
  const [adoptions, setAdoptions] = useState<PetAdoptionListing[]>([]);
  const [lostFound, setLostFound] = useState<LostFoundPetListing[]>([]);

  // Rentals state
  const [rentals, setRentals] = useState<RentalListing[]>([]);
  const [rentalRequests, setRentalRequests] = useState<RentalRequest[]>([]);

  // Add/edit form state
  const [showAdd, setShowAdd] = useState(false);
  const [fName, setFName] = useState('');
  const [fCat, setFCat] = useState<string>(
    vertical === 'vehicle' ? 'Nearby Mechanics' : vertical === 'animal' ? 'Pet Clinics' : 'Scooty Rental'
  );
  const [fAddress, setFAddress] = useState('');
  const [fLocality, setFLocality] = useState<string>(JALPAIGURI_SERVICE_LOCALITIES[0].name);
  const [fLat, setFLat] = useState<string>(String(JALPAIGURI_SERVICE_LOCALITIES[0].lat));
  const [fLng, setFLng] = useState<string>(String(JALPAIGURI_SERVICE_LOCALITIES[0].lng));
  const [fPhone, setFPhone] = useState('');
  const [fHours, setFHours] = useState('');
  const [fVetSchedule, setFVetSchedule] = useState('');
  const [fPrice, setFPrice] = useState('');
  const [fPhoto, setFPhoto] = useState<File | null>(null);

  const flash = (msg: string) => {
    setNotice(msg);
    setError('');
    setTimeout(() => setNotice(''), 3200);
  };

  const writeAudit = async (action: string, targetCollection: string, targetId: string, summary: string) => {
    const id = `sa_${vertical}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    try {
      await setDoc(doc(collection(db, 'serviceAuditLogs'), id), {
        id,
        vertical,
        action,
        targetCollection,
        targetId,
        summary,
        actorUid: adminUser?.uid || 'admin',
        actorEmail: adminUser?.email || '',
        createdAt: new Date().toISOString()
      });
    } catch {}
    void logAdminAction({ action, section: vertical, targetCollection, targetId, summary });
  };

  const sendAdminNotification = async (recipientUid: string, title: string, message: string, eventId: string) => {
    if (!adminUser || !recipientUid || recipientUid === 'external_directory') return;
    try {
      const token = await adminUser.getIdToken();
      await fetch(apiUrl('/api/local-services/notify'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          recipientUid,
          eventId,
          type: `ADMIN_${vertical.toUpperCase()}_UPDATE`,
          category: vertical,
          title,
          message,
          actionType: vertical === 'vehicle' ? 'vehicle-services' : vertical === 'animal' ? 'animal-care' : 'rentals'
        })
      });
    } catch {}
  };

  // Real-time listeners scoped per vertical
  useEffect(() => {
    const unsubs: Array<() => void> = [];
    unsubs.push(
      onSnapshot(
        query(collection(db, 'serviceReports'), where('vertical', '==', vertical), limit(60)),
        (s) => setReports(s.docs.map((d) => ({ id: d.id, ...(d.data() as any) })) as ServiceReport[]),
        () => {}
      )
    );
    unsubs.push(
      onSnapshot(
        query(collection(db, 'serviceAuditLogs'), where('vertical', '==', vertical), limit(50)),
        (s) => {
          const list = s.docs.map((d) => ({ id: d.id, ...(d.data() as any) })) as ServiceAuditLog[];
          list.sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
          setAuditLogs(list);
        },
        () => {}
      )
    );

    if (vertical === 'vehicle') {
      unsubs.push(
        onSnapshot(query(collection(db, 'vehicleServices'), limit(150)), (s) => setVehServices(s.docs.map((d) => ({ id: d.id, ...(d.data() as any) })) as VehicleServiceItem[]), () => {}),
        onSnapshot(query(collection(db, 'vehicleProviders'), limit(100)), (s) => setVehProviders(s.docs.map((d) => ({ id: d.id, ...(d.data() as any) })) as VehicleProviderProfile[]), () => {}),
        onSnapshot(query(collection(db, 'vehicleAssistanceRequests'), limit(80)), (s) => setVehAssistance(s.docs.map((d) => ({ id: d.id, ...(d.data() as any) })) as VehicleAssistanceRequest[]), () => {})
      );
    } else if (vertical === 'animal') {
      unsubs.push(
        onSnapshot(query(collection(db, 'animalServices'), limit(150)), (s) => setAniServices(s.docs.map((d) => ({ id: d.id, ...(d.data() as any) })) as AnimalServiceItem[]), () => {}),
        onSnapshot(query(collection(db, 'animalReports'), limit(100)), (s) => setAniReports(s.docs.map((d) => ({ id: d.id, ...(d.data() as any) })) as AnimalReport[]), () => {}),
        onSnapshot(query(collection(db, 'petAdoptions'), limit(80)), (s) => setAdoptions(s.docs.map((d) => ({ id: d.id, ...(d.data() as any) })) as PetAdoptionListing[]), () => {}),
        onSnapshot(query(collection(db, 'lostFoundPets'), limit(80)), (s) => setLostFound(s.docs.map((d) => ({ id: d.id, ...(d.data() as any) })) as LostFoundPetListing[]), () => {})
      );
    } else {
      unsubs.push(
        onSnapshot(query(collection(db, 'rentalListings'), limit(150)), (s) => setRentals(s.docs.map((d) => ({ id: d.id, ...(d.data() as any) })) as RentalListing[]), () => {}),
        onSnapshot(query(collection(db, 'rentalRequests'), limit(100)), (s) => setRentalRequests(s.docs.map((d) => ({ id: d.id, ...(d.data() as any) })) as RentalRequest[]), () => {})
      );
    }
    return () => unsubs.forEach((u) => u());
  }, [vertical]);

  const handleRefreshPlaces = async () => {
    if (!adminUser) return setError('Admin session required.');
    setBusy(true);
    setError('');
    try {
      const token = await adminUser.getIdToken();
      const res = await fetch(apiUrl(`/api/local-services/admin/${vertical}/refresh`), {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` }
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) return setError(data.error || 'Places refresh failed.');
      flash(`Refreshed ${data.items?.length || 0} listings from Google Places.`);
      await writeAudit('refresh_places', `${vertical}_discovery_cache`, 'jalpaiguri_v1', `Refreshed ${data.items?.length || 0} places`);
    } catch (e: any) {
      setError(e?.message || 'Network error.');
    } finally {
      setBusy(false);
    }
  };

  const handleDiscoverGemini = async () => {
    if (!adminUser) return setError('Admin session required.');
    setBusy(true);
    setError('');
    try {
      const token = await adminUser.getIdToken();
      const res = await fetch(apiUrl(`/api/local-services/admin/${vertical}/discover-leads`), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ query: geminiQuery.trim() || undefined })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) return setError(data.error || 'Gemini discovery unavailable.');
      setGeminiLeads(Array.isArray(data.leads) ? data.leads : []);
      flash(`Found ${data.leads?.length || 0} real web leads for verification.`);
    } catch (e: any) {
      setError(e?.message || 'Discovery failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleImportLead = async (lead: any) => {
    const loc = JALPAIGURI_SERVICE_LOCALITIES.find((l) => l.name.toLowerCase() === (lead.locality || '').toLowerCase()) || JALPAIGURI_SERVICE_LOCALITIES[0];
    const nowIso = new Date().toISOString();
    try {
      if (vertical === 'vehicle') {
        const id = `vs_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
        await setDoc(doc(collection(db, 'vehicleServices'), id), {
          id,
          name: lead.name,
          primaryCategory: (VEHICLE_CATEGORIES.includes(lead.category) ? lead.category : 'Nearby Mechanics'),
          categories: [(VEHICLE_CATEGORIES.includes(lead.category) ? lead.category : 'Nearby Mechanics')],
          address: lead.address,
          locality: lead.locality || loc.name,
          lat: loc.lat,
          lng: loc.lng,
          phone: lead.phone || '',
          openingHoursText: lead.openingHoursText || '',
          verificationStatus: 'admin_verified',
          source: { ...lead.source, verifiedAt: nowIso, sourcePriority: 1 },
          published: true,
          createdAt: nowIso,
          updatedAt: nowIso
        });
        await writeAudit('import_lead', 'vehicleServices', id, `Imported ${lead.name}`);
      } else if (vertical === 'animal') {
        const id = `as_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
        await setDoc(doc(collection(db, 'animalServices'), id), {
          id,
          name: lead.name,
          primaryCategory: (ANIMAL_CATEGORIES.includes(lead.category) ? lead.category : 'Pet Clinics'),
          categories: [(ANIMAL_CATEGORIES.includes(lead.category) ? lead.category : 'Pet Clinics')],
          address: lead.address,
          locality: lead.locality || loc.name,
          lat: loc.lat,
          lng: loc.lng,
          phone: lead.phone || '',
          openingHoursText: lead.openingHoursText || '',
          verificationStatus: 'admin_verified',
          source: { ...lead.source, verifiedAt: nowIso, sourcePriority: 1 },
          published: true,
          createdAt: nowIso,
          updatedAt: nowIso
        });
        await writeAudit('import_lead', 'animalServices', id, `Imported ${lead.name}`);
      }
      setGeminiLeads((prev) => prev.filter((x) => x.id !== lead.id));
      flash(`Imported & verified "${lead.name}".`);
    } catch (e: any) {
      setError(e?.message || 'Import failed.');
    }
  };

  const handleAddRecord = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!fName.trim()) return setError('Name / title is required.');
    setBusy(true);
    setError('');
    try {
      const nowIso = new Date().toISOString();
      const lat = Number(fLat) || JALPAIGURI_SERVICE_LOCALITIES[0].lat;
      const lng = Number(fLng) || JALPAIGURI_SERVICE_LOCALITIES[0].lng;
      if (vertical === 'vehicle') {
        const id = `vs_${Date.now()}`;
        const photoUrl = fPhoto ? await uploadLocalServiceMedia('vehicle', id, 'cover', fPhoto) : undefined;
        await setDoc(doc(collection(db, 'vehicleServices'), id), {
          id,
          name: fName.trim(),
          primaryCategory: fCat,
          categories: [fCat],
          address: fAddress.trim() || `${fLocality}, Jalpaiguri`,
          locality: fLocality,
          lat,
          lng,
          phone: fPhone.trim(),
          openingHoursText: fHours.trim(),
          photoUrl,
          verificationStatus: 'admin_verified',
          source: { sourceType: 'admin', sourceName: 'MYJPG Admin', retrievedAt: nowIso, verifiedAt: nowIso, sourcePriority: 1 },
          published: true,
          createdAt: nowIso,
          updatedAt: nowIso
        });
        await writeAudit('create', 'vehicleServices', id, `Added ${fName.trim()}`);
      } else if (vertical === 'animal') {
        const id = `as_${Date.now()}`;
        const photoUrl = fPhoto ? await uploadLocalServiceMedia('animal', id, 'cover', fPhoto) : undefined;
        await setDoc(doc(collection(db, 'animalServices'), id), {
          id,
          name: fName.trim(),
          primaryCategory: fCat,
          categories: [fCat],
          address: fAddress.trim() || `${fLocality}, Jalpaiguri`,
          locality: fLocality,
          lat,
          lng,
          phone: fPhone.trim(),
          openingHoursText: fHours.trim(),
          consultationSchedule: fVetSchedule.trim(),
          photoUrl,
          verificationStatus: 'admin_verified',
          source: { sourceType: 'admin', sourceName: 'MYJPG Admin', retrievedAt: nowIso, verifiedAt: nowIso, sourcePriority: 1 },
          published: true,
          createdAt: nowIso,
          updatedAt: nowIso
        });
        await writeAudit('create', 'animalServices', id, `Added ${fName.trim()}`);
      } else {
        const id = `rl_${Date.now()}`;
        const photoUrl = fPhoto ? await uploadLocalServiceMedia('rentals', id, 'listings', fPhoto) : undefined;
        await setDoc(doc(collection(db, 'rentalListings'), id), {
          id,
          ownerUid: adminUser?.uid || 'admin',
          ownerName: 'MYJPG Verified Admin',
          ownerVerified: true,
          ownerPhone: fPhone.trim(),
          sharePhoneBeforeBooking: Boolean(fPhone.trim()),
          title: fName.trim(),
          group: getRentalGroupForCategory(fCat),
          category: fCat,
          description: fAddress.trim(),
          photos: photoUrl ? [photoUrl] : [],
          price: Number(fPrice) || 0,
          priceUnit: getRentalGroupForCategory(fCat) === 'property' ? 'monthly' : 'daily',
          isAvailableNow: true,
          locality: fLocality,
          publicAddress: fAddress.trim() || `${fLocality}, Jalpaiguri`,
          lat,
          lng,
          isExternalBusiness: false,
          source: { sourceType: 'admin', sourceName: 'MYJPG Admin', retrievedAt: nowIso, verifiedAt: nowIso, sourcePriority: 1 },
          status: 'approved',
          createdAt: nowIso,
          updatedAt: nowIso
        });
        await writeAudit('create', 'rentalListings', id, `Added rental ${fName.trim()}`);
      }
      setShowAdd(false);
      setFName('');
      setFAddress('');
      setFPhone('');
      setFHours('');
      setFVetSchedule('');
      setFPrice('');
      setFPhoto(null);
      flash('Saved successfully!');
    } catch (err: any) {
      setError(err?.message || 'Save failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleUploadPhoto = async (col: string, id: string, file: File, isArray = false) => {
    setBusy(true);
    try {
      const url = await uploadLocalServiceMedia(vertical, id, 'cover', file);
      if (isArray) {
        await updateDoc(doc(db, col, id), { photos: [url], updatedAt: new Date().toISOString() });
      } else {
        await updateDoc(doc(db, col, id), { photoUrl: url, updatedAt: new Date().toISOString() });
      }
      await writeAudit('upload_photo', col, id, `Uploaded photo for ${id}`);
      flash('Photo uploaded!');
    } catch (e: any) {
      setError(e?.message || 'Photo upload failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleUpdateStrayStatus = async (r: AnimalReport, status: string) => {
    if (!adminUser) return;
    try {
      const token = await adminUser.getIdToken();
      const res = await fetch(apiUrl(`/api/local-services/animal/reports/${r.id}/status`), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ status })
      });
      if (!res.ok) return setError('Failed to update report status.');
      await writeAudit('update_stray_status', 'animalReports', r.id, `Marked ${status}`);
      flash(`Report updated to ${status}`);
    } catch {
      setError('Network error updating report.');
    }
  };

  const tabs =
    vertical === 'vehicle'
      ? [
          { id: 'overview', label: 'Overview' },
          { id: 'services', label: `Services (${vehServices.length})` },
          { id: 'providers', label: `Providers (${vehProviders.length})` },
          { id: 'assistance', label: `Assistance (${vehAssistance.length})` },
          { id: 'discover', label: 'Gemini Discovery' },
          { id: 'reports', label: `Reports (${reports.length})` },
          { id: 'logs', label: 'Audit Logs' }
        ]
      : vertical === 'animal'
      ? [
          { id: 'overview', label: 'Overview' },
          { id: 'services', label: `Services (${aniServices.length})` },
          { id: 'stray', label: `Stray Reports (${aniReports.length})` },
          { id: 'adoption', label: `Adoptions (${adoptions.length})` },
          { id: 'lost-found', label: `Lost & Found (${lostFound.length})` },
          { id: 'discover', label: 'Gemini Discovery' },
          { id: 'reports', label: `Moderation (${reports.length})` },
          { id: 'logs', label: 'Audit Logs' }
        ]
      : [
          { id: 'overview', label: 'Overview' },
          { id: 'listings', label: `All Listings (${rentals.length})` },
          { id: 'pending', label: `Pending (${rentals.filter((r) => r.status === 'pending').length})` },
          { id: 'requests', label: `Requests (${rentalRequests.length})` },
          { id: 'discover', label: 'Gemini Discovery' },
          { id: 'reports', label: `Reports (${reports.length})` },
          { id: 'logs', label: 'Audit Logs' }
        ];

  const categoriesForAdd =
    vertical === 'vehicle'
      ? VEHICLE_CATEGORIES.filter((c) => c !== 'All Vehicle Services')
      : vertical === 'animal'
      ? ANIMAL_CATEGORIES.filter((c) => !['All Animal Services', 'Pet Adoption', 'Lost & Found Pets', 'Stray Animal Reports'].includes(c))
      : [...RENTAL_SUBCATEGORIES.vehicle, ...RENTAL_SUBCATEGORIES.property, ...RENTAL_SUBCATEGORIES.equipment];

  return (
    <div className="space-y-4">
      {/* Actions Header */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar">
          {tabs.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`shrink-0 px-3 py-1.5 rounded-xl text-xs font-extrabold cursor-pointer transition-all ${
                tab === t.id ? 'bg-sky-600 text-white' : 'bg-white border border-slate-200 text-slate-700 hover:bg-sky-50'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={handleRefreshPlaces}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white border border-sky-200 text-sky-700 text-xs font-bold cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${busy ? 'animate-spin' : ''}`} /> Refresh Places
          </button>
          <button
            type="button"
            onClick={() => setShowAdd(true)}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-sky-600 text-white text-xs font-black cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" /> Add Listing
          </button>
        </div>
      </div>

      {notice && <div className="rounded-xl bg-sky-50 border border-sky-200 px-3.5 py-2 text-xs font-bold text-sky-800">{notice}</div>}
      {error && <div className="rounded-xl bg-amber-50 border border-amber-200 px-3.5 py-2 text-xs font-bold text-amber-800">{error}</div>}

      {/* OVERVIEW */}
      {tab === 'overview' && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {vertical === 'vehicle' && (
            <>
              <StatCard label="Curated Services" value={vehServices.length} />
              <StatCard label="Pending Providers" value={vehProviders.filter((p) => p.status === 'pending').length} />
              <StatCard label="Breakdown Requests" value={vehAssistance.length} />
              <StatCard label="Open Reports" value={reports.filter((r) => r.status === 'open').length} />
            </>
          )}
          {vertical === 'animal' && (
            <>
              <StatCard label="Curated Services" value={aniServices.length} />
              <StatCard label="Stray Reports" value={aniReports.filter((r) => r.status !== 'Resolved').length} />
              <StatCard label="Pending Adoptions" value={adoptions.filter((a) => a.status === 'pending').length} />
              <StatCard label="Pending Lost/Found" value={lostFound.filter((l) => l.status === 'pending').length} />
            </>
          )}
          {vertical === 'rentals' && (
            <>
              <StatCard label="Active Rentals" value={rentals.filter((r) => r.status === 'approved').length} />
              <StatCard label="Pending Approval" value={rentals.filter((r) => r.status === 'pending').length} />
              <StatCard label="Completed Requests" value={rentalRequests.filter((r) => r.status === 'Completed').length} />
              <StatCard label="Open Reports" value={reports.filter((r) => r.status === 'open').length} />
            </>
          )}
        </div>
      )}

      {/* SEARCH BAR for lists */}
      {['services', 'listings', 'pending'].includes(tab) && (
        <div className="flex items-center gap-2 rounded-xl bg-white border border-slate-200 px-3 py-2">
          <Search className="w-4 h-4 text-slate-400" />
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search listings..." className="w-full text-xs font-semibold focus:outline-none" />
        </div>
      )}

      {/* VEHICLE SERVICES */}
      {vertical === 'vehicle' && tab === 'services' && (
        <div className="space-y-2">
          {vehServices
            .filter((s) => !search.trim() || s.name.toLowerCase().includes(search.toLowerCase()))
            .map((s) => (
              <div key={s.id} className="rounded-2xl bg-white border border-slate-200 p-3 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-sm font-black text-slate-900">{s.name}</p>
                  <p className="text-xs text-slate-600">{s.primaryCategory} • {s.locality} • {s.published ? 'Published' : 'Unpublished'}</p>
                </div>
                <div className="flex items-center gap-1.5">
                  <label className="px-2.5 py-1.5 rounded-lg bg-sky-50 text-sky-700 text-[11px] font-bold cursor-pointer inline-flex items-center gap-1">
                    <Upload className="w-3 h-3" /> Photo
                    <input type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={(e) => e.target.files?.[0] && handleUploadPhoto('vehicleServices', s.id, e.target.files[0])} />
                  </label>
                  <button
                    type="button"
                    onClick={async () => {
                      await updateDoc(doc(db, 'vehicleServices', s.id), { published: !s.published, updatedAt: new Date().toISOString() });
                      await writeAudit('toggle_publish', 'vehicleServices', s.id, `${s.published ? 'Unpublished' : 'Published'} ${s.name}`);
                    }}
                    className="px-2.5 py-1.5 rounded-lg bg-slate-100 text-slate-700 text-[11px] font-bold cursor-pointer"
                  >
                    {s.published ? 'Unpublish' : 'Publish'}
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      await updateDoc(doc(db, 'vehicleServices', s.id), { archived: true, published: false });
                      await writeAudit('archive', 'vehicleServices', s.id, `Archived ${s.name}`);
                    }}
                    className="p-1.5 rounded-lg bg-slate-100 text-slate-600 cursor-pointer"
                    title="Archive"
                  >
                    <Archive className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
        </div>
      )}

      {/* VEHICLE PROVIDERS */}
      {vertical === 'vehicle' && tab === 'providers' && (
        <div className="space-y-2">
          {vehProviders.map((p) => (
            <div key={p.id} className="rounded-2xl bg-white border border-slate-200 p-3 flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-sm font-black text-slate-900">{p.businessName} <span className="text-xs font-bold text-sky-700">({p.status})</span></p>
                <p className="text-xs text-slate-600">{p.ownerName} • {p.phone} • {p.locality}</p>
              </div>
              <div className="flex gap-1.5">
                {p.status !== 'approved' && (
                  <button
                    type="button"
                    onClick={async () => {
                      await updateDoc(doc(db, 'vehicleProviders', p.id), { status: 'approved', updatedAt: new Date().toISOString() });
                      await writeAudit('approve_provider', 'vehicleProviders', p.id, `Approved ${p.businessName}`);
                      await sendAdminNotification(p.ownerUid, 'Provider Registration Approved', `${p.businessName} is now live on MYJPG Vehicle Services.`, `vp_ok_${p.id}`);
                      flash(`Approved ${p.businessName}`);
                    }}
                    className="px-3 py-1.5 rounded-lg bg-sky-600 text-white text-xs font-bold cursor-pointer inline-flex items-center gap-1"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" /> Approve
                  </button>
                )}
                {p.status === 'pending' && (
                  <button
                    type="button"
                    onClick={async () => {
                      await updateDoc(doc(db, 'vehicleProviders', p.id), { status: 'rejected', updatedAt: new Date().toISOString() });
                      await writeAudit('reject_provider', 'vehicleProviders', p.id, `Rejected ${p.businessName}`);
                    }}
                    className="px-3 py-1.5 rounded-lg bg-slate-200 text-slate-700 text-xs font-bold cursor-pointer"
                  >
                    Reject
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* VEHICLE ASSISTANCE */}
      {vertical === 'vehicle' && tab === 'assistance' && (
        <div className="space-y-2">
          {vehAssistance.map((a) => (
            <div key={a.id} className="rounded-2xl bg-white border border-slate-200 p-3 flex justify-between gap-2">
              <div>
                <p className="text-sm font-black text-slate-900">{a.breakdownType} ({a.vehicleType})</p>
                <p className="text-xs text-slate-600">{a.requesterName} → {a.providerName} • {a.locality} • {formatTimeAgo(a.createdAt)}</p>
              </div>
              <span className="h-fit px-2.5 py-0.5 rounded-full bg-sky-100 text-sky-800 text-[10px] font-black">{a.status}</span>
            </div>
          ))}
        </div>
      )}

      {/* ANIMAL SERVICES */}
      {vertical === 'animal' && tab === 'services' && (
        <div className="space-y-2">
          {aniServices
            .filter((s) => !search.trim() || s.name.toLowerCase().includes(search.toLowerCase()))
            .map((s) => (
              <div key={s.id} className="rounded-2xl bg-white border border-slate-200 p-3 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-sm font-black text-slate-900">{s.name}</p>
                  <p className="text-xs text-slate-600">{s.primaryCategory} • {s.locality}{s.consultationSchedule ? ` • Vet: ${s.consultationSchedule}` : ''}</p>
                </div>
                <div className="flex gap-1.5">
                  <label className="px-2.5 py-1.5 rounded-lg bg-sky-50 text-sky-700 text-[11px] font-bold cursor-pointer inline-flex items-center gap-1">
                    <Upload className="w-3 h-3" /> Photo
                    <input type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={(e) => e.target.files?.[0] && handleUploadPhoto('animalServices', s.id, e.target.files[0])} />
                  </label>
                  <button
                    type="button"
                    onClick={async () => {
                      await updateDoc(doc(db, 'animalServices', s.id), { published: !s.published, updatedAt: new Date().toISOString() });
                      await writeAudit('toggle_publish', 'animalServices', s.id, `Toggled publish ${s.name}`);
                    }}
                    className="px-2.5 py-1.5 rounded-lg bg-slate-100 text-slate-700 text-[11px] font-bold cursor-pointer"
                  >
                    {s.published ? 'Unpublish' : 'Publish'}
                  </button>
                </div>
              </div>
            ))}
        </div>
      )}

      {/* STRAY REPORTS */}
      {vertical === 'animal' && tab === 'stray' && (
        <div className="space-y-2.5">
          {aniReports.map((r) => (
            <div key={r.id} className="rounded-2xl bg-white border border-slate-200 p-3.5 space-y-2">
              <div className="flex justify-between gap-2">
                <div>
                  <p className="text-sm font-black text-slate-900">{r.reportType} ({r.animalType}) • {r.urgency}</p>
                  <p className="text-xs text-slate-600">{r.locality} • {formatTimeAgo(r.reportedAt)} {r.shareContactConsent && r.reporterPhone ? `• Private Phone: ${r.reporterPhone}` : ''}</p>
                  <p className="text-xs text-slate-700 mt-1">{r.description}</p>
                </div>
                <select
                  value={r.status}
                  onChange={(e) => handleUpdateStrayStatus(r, e.target.value)}
                  className="h-fit rounded-lg bg-sky-50 border border-sky-200 px-2 py-1 text-[11px] font-bold text-sky-900"
                >
                  {REPORT_STATUSES.map((st) => <option key={st} value={st}>{st}</option>)}
                </select>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* ADOPTIONS */}
      {vertical === 'animal' && tab === 'adoption' && (
        <div className="space-y-2">
          {adoptions.map((a) => (
            <div key={a.id} className="rounded-2xl bg-white border border-slate-200 p-3 flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-sm font-black text-slate-900">{a.petName} ({a.animalType}) — {a.status}</p>
                <p className="text-xs text-slate-600">{a.locality} • {a.vaccinationStatus}</p>
              </div>
              <div className="flex gap-1.5">
                {a.status === 'pending' && (
                  <button
                    type="button"
                    onClick={async () => {
                      await updateDoc(doc(db, 'petAdoptions', a.id), { status: 'approved', updatedAt: new Date().toISOString() });
                      await writeAudit('approve_adoption', 'petAdoptions', a.id, `Approved ${a.petName}`);
                    }}
                    className="px-3 py-1.5 rounded-lg bg-sky-600 text-white text-xs font-bold cursor-pointer"
                  >
                    Approve
                  </button>
                )}
                <button
                  type="button"
                  onClick={async () => {
                    await deleteDoc(doc(db, 'petAdoptions', a.id));
                    await writeAudit('delete_adoption', 'petAdoptions', a.id, `Removed ${a.petName}`);
                  }}
                  className="p-1.5 rounded-lg bg-slate-100 text-slate-600 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* LOST & FOUND */}
      {vertical === 'animal' && tab === 'lost-found' && (
        <div className="space-y-2">
          {lostFound.map((lf) => (
            <div key={lf.id} className="rounded-2xl bg-white border border-slate-200 p-3 flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-sm font-black text-slate-900 uppercase">{lf.kind}: {lf.petName || lf.animalType} ({lf.status})</p>
                <p className="text-xs text-slate-600">{lf.locality} • {lf.description}</p>
              </div>
              <div className="flex gap-1.5">
                {lf.status === 'pending' && (
                  <button
                    type="button"
                    onClick={async () => {
                      await updateDoc(doc(db, 'lostFoundPets', lf.id), { status: 'approved', updatedAt: new Date().toISOString() });
                      await sendAdminNotification(lf.ownerUid, 'Pet Report Published', `Your ${lf.kind} pet report in ${lf.locality} is now live.`, `lf_ok_${lf.id}`);
                      await writeAudit('approve_lost_found', 'lostFoundPets', lf.id, `Approved ${lf.id}`);
                    }}
                    className="px-3 py-1.5 rounded-lg bg-sky-600 text-white text-xs font-bold cursor-pointer"
                  >
                    Approve
                  </button>
                )}
                <button
                  type="button"
                  onClick={async () => {
                    await deleteDoc(doc(db, 'lostFoundPets', lf.id));
                    await writeAudit('delete_lost_found', 'lostFoundPets', lf.id, `Removed ${lf.id}`);
                  }}
                  className="p-1.5 rounded-lg bg-slate-100 text-slate-600 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* RENTALS LISTINGS & PENDING */}
      {vertical === 'rentals' && (tab === 'listings' || tab === 'pending') && (
        <div className="space-y-2">
          {rentals
            .filter((r) => (tab === 'pending' ? r.status === 'pending' : true))
            .filter((r) => !search.trim() || r.title.toLowerCase().includes(search.toLowerCase()))
            .map((r) => (
              <div key={r.id} className="rounded-2xl bg-white border border-slate-200 p-3 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-sm font-black text-slate-900">{r.title} <span className="text-xs font-bold text-sky-700">({r.status})</span></p>
                  <p className="text-xs text-slate-600">{r.category} • {formatINR(r.price)}/{r.priceUnit} • Owner: {r.ownerName}</p>
                </div>
                <div className="flex items-center gap-1.5">
                  <label className="px-2.5 py-1.5 rounded-lg bg-sky-50 text-sky-700 text-[11px] font-bold cursor-pointer inline-flex items-center gap-1">
                    <Upload className="w-3 h-3" /> Photo
                    <input type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={(e) => e.target.files?.[0] && handleUploadPhoto('rentalListings', r.id, e.target.files[0], true)} />
                  </label>
                  {r.status !== 'approved' && (
                    <button
                      type="button"
                      onClick={async () => {
                        await updateDoc(doc(db, 'rentalListings', r.id), { status: 'approved', ownerVerified: true, updatedAt: new Date().toISOString() });
                        await writeAudit('approve_rental', 'rentalListings', r.id, `Approved ${r.title}`);
                        await sendAdminNotification(r.ownerUid, 'Rental Listing Approved', `"${r.title}" is now live in MYJPG Rentals.`, `rl_ok_${r.id}`);
                        flash(`Approved "${r.title}"`);
                      }}
                      className="px-3 py-1.5 rounded-lg bg-sky-600 text-white text-xs font-bold cursor-pointer inline-flex items-center gap-1"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" /> Approve
                    </button>
                  )}
                  {r.status === 'pending' && (
                    <button
                      type="button"
                      onClick={async () => {
                        await updateDoc(doc(db, 'rentalListings', r.id), { status: 'rejected', updatedAt: new Date().toISOString() });
                        await writeAudit('reject_rental', 'rentalListings', r.id, `Rejected ${r.title}`);
                      }}
                      className="px-3 py-1.5 rounded-lg bg-slate-200 text-slate-700 text-xs font-bold cursor-pointer inline-flex items-center gap-1"
                    >
                      <XCircle className="w-3.5 h-3.5" /> Reject
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={async () => {
                      await deleteDoc(doc(db, 'rentalListings', r.id));
                      await writeAudit('delete_rental', 'rentalListings', r.id, `Deleted ${r.title}`);
                    }}
                    className="p-1.5 rounded-lg bg-slate-100 text-slate-600 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
        </div>
      )}

      {/* RENTAL REQUESTS */}
      {vertical === 'rentals' && tab === 'requests' && (
        <div className="space-y-2">
          {rentalRequests.map((rq) => (
            <div key={rq.id} className="rounded-2xl bg-white border border-slate-200 p-3 flex justify-between gap-2">
              <div>
                <p className="text-sm font-black text-slate-900">{rq.listingTitle}</p>
                <p className="text-xs text-slate-600">{rq.requesterName} → {rq.ownerName} • {rq.startDate} to {rq.endDate}</p>
              </div>
              <span className="h-fit px-2.5 py-0.5 rounded-full bg-sky-100 text-sky-800 text-[10px] font-black">{rq.status}</span>
            </div>
          ))}
        </div>
      )}

      {/* GEMINI DISCOVERY */}
      {tab === 'discover' && (
        <div className="space-y-3">
          <div className="rounded-2xl bg-white border border-sky-200 p-4 flex flex-col sm:flex-row gap-2">
            <input value={geminiQuery} onChange={(e) => setGeminiQuery(e.target.value)} placeholder={`Optional search focus for real Jalpaiguri ${vertical} leads...`} className="flex-1 rounded-xl bg-sky-50 border border-sky-200 px-3 py-2 text-xs font-semibold" />
            <button type="button" disabled={busy} onClick={handleDiscoverGemini} className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-sky-600 text-white text-xs font-black cursor-pointer disabled:opacity-60">
              {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />} Run Grounded Search
            </button>
          </div>
          {geminiLeads.map((l) => (
            <div key={l.id} className="rounded-2xl bg-white border border-slate-200 p-3 flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-sm font-black text-slate-900">{l.name}</p>
                <p className="text-xs text-slate-600">{l.category} • {l.address} {l.phone ? `• ${l.phone}` : ''}</p>
                <p className="text-[10.5px] text-sky-700">Source: {l.source?.sourceName}</p>
              </div>
              {vertical !== 'rentals' && (
                <button type="button" onClick={() => handleImportLead(l)} className="px-3 py-1.5 rounded-lg bg-sky-600 text-white text-xs font-bold cursor-pointer">
                  Verify &amp; Import
                </button>
              )}
            </div>
          ))}
        </div>
      )}

      {/* MODERATION REPORTS */}
      {tab === 'reports' && (
        <div className="space-y-2">
          {reports.map((rep) => (
            <div key={rep.id} className="rounded-2xl bg-white border border-slate-200 p-3 flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-sm font-black text-slate-900 flex items-center gap-1"><AlertTriangle className="w-4 h-4 text-amber-600" /> {rep.targetName}</p>
                <p className="text-xs text-slate-600">{rep.reason} {rep.details ? `— ${rep.details}` : ''}</p>
              </div>
              <button
                type="button"
                onClick={async () => {
                  await updateDoc(doc(db, 'serviceReports', rep.id), { status: 'resolved' });
                  await writeAudit('resolve_report', 'serviceReports', rep.id, `Resolved report on ${rep.targetName}`);
                }}
                className="px-3 py-1.5 rounded-lg bg-sky-600 text-white text-xs font-bold cursor-pointer"
              >
                {rep.status === 'resolved' ? 'Resolved' : 'Mark Resolved'}
              </button>
            </div>
          ))}
        </div>
      )}

      {/* AUDIT LOGS */}
      {tab === 'logs' && (
        <div className="space-y-1.5">
          {auditLogs.map((log) => (
            <div key={log.id} className="rounded-xl bg-white border border-slate-200 px-3 py-2 text-xs flex justify-between gap-2">
              <span><strong>{log.action}:</strong> {log.summary}</span>
              <span className="text-slate-400 shrink-0">{formatTimeAgo(log.createdAt)}</span>
            </div>
          ))}
        </div>
      )}

      {/* ADD RECORD MODAL */}
      {showAdd && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
          <form onSubmit={handleAddRecord} className="w-full max-w-md rounded-3xl bg-white border border-sky-200 p-5 space-y-3 shadow-2xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-black text-slate-900">Add {vertical === 'vehicle' ? 'Vehicle Service' : vertical === 'animal' ? 'Animal Service' : 'Verified Rental'}</h3>
              <button type="button" onClick={() => setShowAdd(false)} className="w-8 h-8 rounded-full bg-slate-100 flex items-center justify-center cursor-pointer"><X className="w-4 h-4" /></button>
            </div>
            <input required value={fName} onChange={(e) => setFName(e.target.value)} placeholder="Name / Title *" className="w-full rounded-xl bg-slate-50 border border-slate-200 px-3 py-2 text-xs font-semibold" />
            <select value={fCat} onChange={(e) => setFCat(e.target.value)} className="w-full rounded-xl bg-slate-50 border border-slate-200 px-3 py-2 text-xs font-bold">
              {categoriesForAdd.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
            <select
              value={fLocality}
              onChange={(e) => {
                setFLocality(e.target.value);
                const loc = JALPAIGURI_SERVICE_LOCALITIES.find((l) => l.name === e.target.value);
                if (loc) {
                  setFLat(String(loc.lat));
                  setFLng(String(loc.lng));
                }
              }}
              className="w-full rounded-xl bg-slate-50 border border-slate-200 px-3 py-2 text-xs font-bold"
            >
              {JALPAIGURI_SERVICE_LOCALITIES.map((l) => <option key={l.name} value={l.name}>{l.name}</option>)}
            </select>
            <div className="grid grid-cols-2 gap-2">
              <input value={fLat} onChange={(e) => setFLat(e.target.value)} placeholder="Latitude" className="rounded-xl bg-slate-50 border border-slate-200 px-3 py-2 text-xs font-semibold" />
              <input value={fLng} onChange={(e) => setFLng(e.target.value)} placeholder="Longitude" className="rounded-xl bg-slate-50 border border-slate-200 px-3 py-2 text-xs font-semibold" />
            </div>
            <input value={fAddress} onChange={(e) => setFAddress(e.target.value)} placeholder="Full address / description" className="w-full rounded-xl bg-slate-50 border border-slate-200 px-3 py-2 text-xs font-semibold" />
            <input value={fPhone} onChange={(e) => setFPhone(e.target.value)} placeholder="Public phone number" className="w-full rounded-xl bg-slate-50 border border-slate-200 px-3 py-2 text-xs font-semibold" />
            {vertical !== 'rentals' && <input value={fHours} onChange={(e) => setFHours(e.target.value)} placeholder="Opening hours" className="w-full rounded-xl bg-slate-50 border border-slate-200 px-3 py-2 text-xs font-semibold" />}
            {vertical === 'animal' && <input value={fVetSchedule} onChange={(e) => setFVetSchedule(e.target.value)} placeholder="Verified vet consultation schedule (optional)" className="w-full rounded-xl bg-slate-50 border border-slate-200 px-3 py-2 text-xs font-semibold" />}
            {vertical === 'rentals' && <input type="number" value={fPrice} onChange={(e) => setFPrice(e.target.value)} placeholder="Rental price (₹)" className="w-full rounded-xl bg-slate-50 border border-slate-200 px-3 py-2 text-xs font-semibold" />}
            <label className="inline-flex items-center gap-2 text-xs font-bold text-sky-700 cursor-pointer">
              <Upload className="w-4 h-4" />
              <span>{fPhoto ? fPhoto.name : 'Upload real photo'}</span>
              <input type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={(e) => setFPhoto(e.target.files?.[0] || null)} />
            </label>
            <button type="submit" disabled={busy} className="w-full py-2.5 rounded-xl bg-sky-600 text-white text-xs font-black cursor-pointer disabled:opacity-60">Save Record</button>
          </form>
        </div>
      )}
    </div>
  );
};

const StatCard: React.FC<{ label: string; value: number }> = ({ label, value }) => (
  <div className="rounded-2xl bg-white border border-sky-100 p-4 shadow-xs">
    <p className="text-[11px] font-bold text-slate-500">{label}</p>
    <p className="text-2xl font-black text-sky-700 mt-1">{value}</p>
  </div>
);
