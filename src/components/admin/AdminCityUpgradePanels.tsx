import React, { useCallback, useEffect, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  AlertTriangle,
  CheckCircle2,
  Compass,
  Droplet,
  ExternalLink,
  Loader2,
  RefreshCw,
  ShieldCheck,
  Sprout,
  Store,
  Utensils,
  Wrench
} from 'lucide-react';
import { apiUrl } from '../../lib/apiUrl';
import {
  BloodBankRecord,
  BloodCampRecord,
  DisasterAlertRecord,
  DisasterSeverity,
  KrishiAdvisory,
  KrishiCropCategory,
  KrishiMarketPriceRecord,
  KrishiServiceCenter,
  LocalHaatRecord,
  SourceRecordMetadata,
  TourismCategory,
  TourismPlaceRecord,
  WaterSupplierRecord
} from '../../types/cityUpgrade';

interface PanelProps {
  adminUser: User | null;
}

async function authedJson(
  adminUser: User | null,
  endpoint: string,
  method: 'GET' | 'POST' | 'PATCH' = 'GET',
  body?: unknown
): Promise<any> {
  if (!adminUser) throw new Error('Sign in with the authorized administrator Google account first.');
  const token = await adminUser.getIdToken();
  const resp = await fetch(apiUrl(endpoint), {
    method,
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`
    },
    body: body !== undefined ? JSON.stringify(body) : undefined
  });
  const data = await resp.json().catch(() => ({}));
  if (!resp.ok) {
    throw new Error(data?.error || `Request failed (${resp.status})`);
  }
  return data;
}

function StatusBanner({ notice, error, onClear }: { notice: string; error: string; onClear: () => void }) {
  if (!notice && !error) return null;
  return (
    <div
      className={`flex items-center justify-between gap-3 rounded-2xl border px-4 py-3 text-xs font-semibold ${
        error
          ? 'border-rose-200 bg-rose-50 text-rose-800'
          : 'border-emerald-200 bg-emerald-50 text-emerald-800'
      }`}
    >
      <span className="flex items-center gap-2">
        {error ? <AlertTriangle className="h-4 w-4 shrink-0" /> : <CheckCircle2 className="h-4 w-4 shrink-0" />}
        <span>{error || notice}</span>
      </span>
      <button type="button" onClick={onClear} className="text-[11px] underline cursor-pointer">
        Dismiss
      </button>
    </div>
  );
}

// ============================================================
// 1. CITY OPERATIONS & FEEDS (Krishi, Disaster, Water/Haats, Tourism)
// ============================================================
export const AdminCityOperationsPanel: React.FC<PanelProps> = ({ adminUser }) => {
  const [tab, setTab] = useState<'krishi' | 'disaster' | 'commerce' | 'tourism'>('krishi');
  const [loading, setLoading] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  const [advisories, setAdvisories] = useState<KrishiAdvisory[]>([]);
  const [prices, setPrices] = useState<KrishiMarketPriceRecord[]>([]);
  const [centers, setCenters] = useState<KrishiServiceCenter[]>([]);
  const [alerts, setAlerts] = useState<DisasterAlertRecord[]>([]);
  const [waterSuppliers, setWaterSuppliers] = useState<WaterSupplierRecord[]>([]);
  const [haats, setHaats] = useState<LocalHaatRecord[]>([]);
  const [tourismPlaces, setTourismPlaces] = useState<TourismPlaceRecord[]>([]);

  // Krishi forms
  const [advForm, setAdvForm] = useState<{
    crop: KrishiCropCategory;
    title: string;
    titleBn: string;
    area: string;
    season: string;
    summary: string;
    publisher: string;
    sourceUrl: string;
  }>({
    crop: 'Tea',
    title: '',
    titleBn: '',
    area: 'Jalpaiguri District',
    season: 'Monsoon / Current',
    summary: '',
    publisher: 'Jalpaiguri KVK / State Agri Dept',
    sourceUrl: 'https://www.jalpaigurikvk.co.in/'
  });

  const [priceForm, setPriceForm] = useState({
    commodity: '',
    marketName: 'Dinbazar Wholesale Market',
    minPrice: '',
    maxPrice: '',
    modalPrice: '',
    unit: 'Rs / Quintal',
    source: 'Official Agri Bulletin / eNAM Reference',
    sourceUrl: 'https://www.enam.gov.in/'
  });

  const [centerForm, setCenterForm] = useState<{
    name: string;
    serviceType: KrishiServiceCenter['serviceType'];
    locality: string;
    address: string;
    phone: string;
  }>({
    name: '',
    serviceType: 'Soil Testing Centre',
    locality: 'Jalpaiguri',
    address: '',
    phone: ''
  });

  // Disaster form
  const [alertForm, setAlertForm] = useState<{
    title: string;
    alertType: DisasterAlertRecord['alertType'];
    severity: DisasterSeverity;
    affectedLocality: string;
    sourceName: string;
    sourceUrl: string;
    description: string;
    officialInstructions: string;
    sendFcmPush: boolean;
  }>({
    title: '',
    alertType: 'Flood Warning',
    severity: 'Warning',
    affectedLocality: 'Teesta Embankment / Jalpaiguri Sadar',
    sourceName: 'NDMA SACHET / Jalpaiguri DDMA',
    sourceUrl: 'https://sachet.ndma.gov.in/',
    description: '',
    officialInstructions: '',
    sendFcmPush: false
  });

  // Commerce forms
  const [waterForm, setWaterForm] = useState({
    name: '',
    locality: 'Station Road',
    phone: '',
    areasServed: 'Station Road, Kadamtala, Shantipara',
    deliveryHours: '7:00 AM - 8:00 PM',
    priceRangeNote: ''
  });

  const [haatForm, setHaatForm] = useState({
    name: '',
    locality: '',
    daysOpen: 'Sunday & Wednesday',
    timing: '6:00 AM - 1:30 PM',
    commodities: 'Fresh Vegetables, Rice, Spices, Fish'
  });

  // Tourism form
  const [tourForm, setTourForm] = useState<{
    name: string;
    category: TourismCategory;
    locality: string;
    distanceFromTown: string;
    visitingHours: string;
    entryFeeNote: string;
    seasonalRestrictions: string;
    officialBookingUrl: string;
    description: string;
  }>({
    name: '',
    category: 'Nature & Tourism',
    locality: '',
    distanceFromTown: '',
    visitingHours: '6:00 AM - 5:00 PM',
    entryFeeNote: '',
    seasonalRestrictions: '',
    officialBookingUrl: 'https://www.wbtourism.gov.in/',
    description: ''
  });

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [advRes, prRes, ctrRes, alRes, comRes, tourRes]: any[] = await Promise.all([
        fetch(apiUrl('/api/krishi/advisories')).then((r) => (r.ok ? r.json() : { items: [] })),
        fetch(apiUrl('/api/krishi/prices')).then((r) => (r.ok ? r.json() : { items: [] })),
        fetch(apiUrl('/api/krishi/centers')).then((r) => (r.ok ? r.json() : { items: [] })),
        fetch(apiUrl('/api/city/alerts/disaster')).then((r) => (r.ok ? r.json() : { items: [] })),
        fetch(apiUrl('/api/city/commerce-extras')).then((r) => (r.ok ? r.json() : {})),
        fetch(apiUrl('/api/city/tourism')).then((r) => (r.ok ? r.json() : { places: [] }))
      ]);
      setAdvisories(Array.isArray(advRes?.items) ? advRes.items : []);
      setPrices(Array.isArray(prRes?.items) ? prRes.items : []);
      setCenters(Array.isArray(ctrRes?.items) ? ctrRes.items : []);
      setAlerts(Array.isArray(alRes?.items) ? alRes.items : []);
      setWaterSuppliers(Array.isArray(comRes?.waterSuppliers) ? comRes.waterSuppliers : []);
      setHaats(Array.isArray(comRes?.localHaats) ? comRes.localHaats : []);
      setTourismPlaces(Array.isArray(tourRes?.places) ? tourRes.places : []);
    } catch {
      // non-fatal
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const submitAction = async (fn: () => Promise<void>) => {
    setError('');
    setNotice('');
    setLoading(true);
    try {
      await fn();
      await loadAll();
    } catch (err: any) {
      setError(err?.message || 'Operation failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-2">
          {[
            { id: 'krishi' as const, label: 'Krishi Connect', icon: <Sprout className="w-3.5 h-3.5" /> },
            { id: 'disaster' as const, label: 'Disaster Alerts & Push', icon: <AlertTriangle className="w-3.5 h-3.5" /> },
            { id: 'commerce' as const, label: 'Water Jars & Haats', icon: <Droplet className="w-3.5 h-3.5" /> },
            { id: 'tourism' as const, label: 'Tourism & Heritage', icon: <Compass className="w-3.5 h-3.5" /> }
          ].map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold cursor-pointer transition-colors ${
                tab === item.id
                  ? 'bg-[#007AFF] text-white shadow-xs'
                  : 'bg-white border border-[#E8E4DA] text-[#55685F] hover:bg-slate-50'
              }`}
            >
              {item.icon}
              <span>{item.label}</span>
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={() => void loadAll()}
          disabled={loading}
          className="inline-flex items-center gap-1.5 rounded-xl border border-[#D2CEBE] bg-white px-3 py-2 text-xs font-bold text-[#11241C] cursor-pointer"
        >
          {loading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />}
          <span>Refresh Feeds</span>
        </button>
      </div>

      <StatusBanner
        notice={notice}
        error={error}
        onClear={() => {
          setNotice('');
          setError('');
        }}
      />

      {tab === 'krishi' && (
        <div className="grid gap-5 lg:grid-cols-2">
          {/* Publish Crop Advisory */}
          <div className="rounded-3xl border border-[#E8E4DA] bg-white p-5 space-y-3">
            <h3 className="text-sm font-extrabold text-[#11241C]">Publish Verified Krishi Advisory</h3>
            <div className="grid gap-2.5 sm:grid-cols-2">
              <select
                value={advForm.crop}
                onChange={(e) => setAdvForm({ ...advForm, crop: e.target.value as KrishiCropCategory })}
                className="field"
              >
                {['Tea', 'Paddy', 'Potato', 'Jute', 'Vegetables', 'Fruits', 'Livestock', 'Fisheries'].map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
              <input
                className="field"
                placeholder="Locality / Block *"
                value={advForm.area}
                onChange={(e) => setAdvForm({ ...advForm, area: e.target.value })}
              />
              <input
                className="field sm:col-span-2"
                placeholder="Advisory Title (English) *"
                value={advForm.title}
                onChange={(e) => setAdvForm({ ...advForm, title: e.target.value })}
              />
              <input
                className="field sm:col-span-2"
                placeholder="Advisory Title (Bengali optional)"
                value={advForm.titleBn}
                onChange={(e) => setAdvForm({ ...advForm, titleBn: e.target.value })}
              />
              <input
                className="field"
                placeholder="Publisher *"
                value={advForm.publisher}
                onChange={(e) => setAdvForm({ ...advForm, publisher: e.target.value })}
              />
              <input
                className="field"
                placeholder="Official Source URL"
                value={advForm.sourceUrl}
                onChange={(e) => setAdvForm({ ...advForm, sourceUrl: e.target.value })}
              />
              <textarea
                className="field min-h-20 sm:col-span-2"
                placeholder="Verified agronomic guidance summary *"
                value={advForm.summary}
                onChange={(e) => setAdvForm({ ...advForm, summary: e.target.value })}
              />
            </div>
            <button
              type="button"
              disabled={loading || !advForm.title.trim() || !advForm.summary.trim()}
              onClick={() =>
                void submitAction(async () => {
                  await authedJson(adminUser, '/api/krishi/admin/advisories', 'POST', advForm);
                  setAdvForm((p) => ({ ...p, title: '', titleBn: '', summary: '' }));
                  setNotice('Krishi advisory published cleanly.');
                })
              }
              className="rounded-xl bg-[#007AFF] px-4 py-2 text-xs font-bold text-white disabled:opacity-50 cursor-pointer"
            >
              Publish Advisory
            </button>
          </div>

          {/* Publish Verified Mandi Price */}
          <div className="rounded-3xl border border-[#E8E4DA] bg-white p-5 space-y-3">
            <h3 className="text-sm font-extrabold text-[#11241C]">Publish Verified Mandi Bulletin Price</h3>
            <p className="text-[11px] text-slate-500">
              Only enter published official mandi figures (Agmarknet / eNAM / West Bengal Agri Marketing).
            </p>
            <div className="grid gap-2.5 sm:grid-cols-2">
              <input
                className="field"
                placeholder="Commodity (e.g. Jyoti Potato) *"
                value={priceForm.commodity}
                onChange={(e) => setPriceForm({ ...priceForm, commodity: e.target.value })}
              />
              <input
                className="field"
                placeholder="Market Name (e.g. Dhupguri Regulated Market) *"
                value={priceForm.marketName}
                onChange={(e) => setPriceForm({ ...priceForm, marketName: e.target.value })}
              />
              <input
                className="field"
                type="number"
                placeholder="Min Price"
                value={priceForm.minPrice}
                onChange={(e) => setPriceForm({ ...priceForm, minPrice: e.target.value })}
              />
              <input
                className="field"
                type="number"
                placeholder="Max Price"
                value={priceForm.maxPrice}
                onChange={(e) => setPriceForm({ ...priceForm, maxPrice: e.target.value })}
              />
              <input
                className="field"
                type="number"
                placeholder="Modal Price"
                value={priceForm.modalPrice}
                onChange={(e) => setPriceForm({ ...priceForm, modalPrice: e.target.value })}
              />
              <input
                className="field"
                placeholder="Unit (Rs / Quintal)"
                value={priceForm.unit}
                onChange={(e) => setPriceForm({ ...priceForm, unit: e.target.value })}
              />
              <input
                className="field sm:col-span-2"
                placeholder="Source Attribution *"
                value={priceForm.source}
                onChange={(e) => setPriceForm({ ...priceForm, source: e.target.value })}
              />
            </div>
            <button
              type="button"
              disabled={loading || !priceForm.commodity.trim() || !priceForm.marketName.trim()}
              onClick={() =>
                void submitAction(async () => {
                  await authedJson(adminUser, '/api/krishi/admin/prices', 'POST', priceForm);
                  setPriceForm((p) => ({ ...p, commodity: '', minPrice: '', maxPrice: '', modalPrice: '' }));
                  setNotice('Mandi bulletin price record saved.');
                })
              }
              className="rounded-xl bg-[#007AFF] px-4 py-2 text-xs font-bold text-white disabled:opacity-50 cursor-pointer"
            >
              Save Mandi Price
            </button>
          </div>

          {/* Add Agri Center */}
          <div className="rounded-3xl border border-[#E8E4DA] bg-white p-5 space-y-3 lg:col-span-2">
            <h3 className="text-sm font-extrabold text-[#11241C]">Add Krishi / Soil Testing / KVK Center</h3>
            <div className="grid gap-2.5 sm:grid-cols-3">
              <input
                className="field"
                placeholder="Center Name *"
                value={centerForm.name}
                onChange={(e) => setCenterForm({ ...centerForm, name: e.target.value })}
              />
              <select
                className="field"
                value={centerForm.serviceType}
                onChange={(e) =>
                  setCenterForm({ ...centerForm, serviceType: e.target.value as KrishiServiceCenter['serviceType'] })
                }
              >
                <option value="Soil Testing Centre">Soil Testing Lab</option>
                <option value="Farming Training Centre">KVK / Training</option>
                <option value="Seed Supplier">Seed &amp; Fertilizer</option>
                <option value="Paddy Procurement Centre">Paddy Procurement (CPC)</option>
                <option value="Veterinary Facility">Veterinary Center</option>
                <option value="Equipment Rental">Custom Hiring / Rental</option>
                <option value="Agricultural Input Shop">Input Shop</option>
              </select>
              <input
                className="field"
                placeholder="Locality *"
                value={centerForm.locality}
                onChange={(e) => setCenterForm({ ...centerForm, locality: e.target.value })}
              />
              <input
                className="field sm:col-span-2"
                placeholder="Full Address *"
                value={centerForm.address}
                onChange={(e) => setCenterForm({ ...centerForm, address: e.target.value })}
              />
              <input
                className="field"
                placeholder="Official Phone"
                value={centerForm.phone}
                onChange={(e) => setCenterForm({ ...centerForm, phone: e.target.value })}
              />
            </div>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <span className="text-[11px] text-slate-500">
                Active records: <b>{advisories.length}</b> advisories · <b>{prices.length}</b> price entries ·{' '}
                <b>{centers.length}</b> centers
              </span>
              <button
                type="button"
                disabled={loading || !centerForm.name.trim() || !centerForm.address.trim()}
                onClick={() =>
                  void submitAction(async () => {
                    await authedJson(adminUser, '/api/krishi/admin/centers', 'POST', centerForm);
                    setCenterForm((p) => ({ ...p, name: '', address: '', phone: '' }));
                    setNotice('Krishi center saved to directory.');
                  })
                }
                className="rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white disabled:opacity-50 cursor-pointer"
              >
                Add Agri Center
              </button>
            </div>
          </div>
        </div>
      )}

      {tab === 'disaster' && (
        <div className="grid gap-5 lg:grid-cols-2">
          <div className="rounded-3xl border border-[#E8E4DA] bg-white p-5 space-y-3">
            <h3 className="text-sm font-extrabold text-[#11241C]">Publish Official Weather / Disaster Alert</h3>
            <p className="text-[11px] text-slate-500">
              Publishes to <code>disaster_alerts</code> (shown in Alerts &amp; City Pulse) and optionally sends FCM push via{' '}
              <code>myjpg_disaster_alerts</code>.
            </p>
            <div className="grid gap-2.5 sm:grid-cols-2">
              <input
                className="field sm:col-span-2"
                placeholder="Alert Title *"
                value={alertForm.title}
                onChange={(e) => setAlertForm({ ...alertForm, title: e.target.value })}
              />
              <select
                className="field"
                value={alertForm.alertType}
                onChange={(e) =>
                  setAlertForm({ ...alertForm, alertType: e.target.value as DisasterAlertRecord['alertType'] })
                }
              >
                <option value="Flood Warning">River &amp; Flood Advisory</option>
                <option value="Heavy Rainfall">Heavy Rainfall</option>
                <option value="Severe Weather">IMD Severe Weather</option>
                <option value="Lightning Warning">Lightning Warning</option>
                <option value="Official Road Closure">Official Road Closure</option>
                <option value="Electricity Disruption">Electricity Disruption</option>
                <option value="District Emergency Notice">District Emergency Notice</option>
              </select>
              <select
                className="field"
                value={alertForm.severity}
                onChange={(e) => setAlertForm({ ...alertForm, severity: e.target.value as DisasterSeverity })}
              >
                <option value="Advisory">Advisory</option>
                <option value="Watch">Watch</option>
                <option value="Warning">Warning</option>
                <option value="Critical">Critical</option>
              </select>
              <input
                className="field"
                placeholder="Affected Locality *"
                value={alertForm.affectedLocality}
                onChange={(e) => setAlertForm({ ...alertForm, affectedLocality: e.target.value })}
              />
              <input
                className="field"
                placeholder="Official Source Name *"
                value={alertForm.sourceName}
                onChange={(e) => setAlertForm({ ...alertForm, sourceName: e.target.value })}
              />
              <input
                className="field sm:col-span-2"
                placeholder="Source URL"
                value={alertForm.sourceUrl}
                onChange={(e) => setAlertForm({ ...alertForm, sourceUrl: e.target.value })}
              />
              <textarea
                className="field min-h-20 sm:col-span-2"
                placeholder="Verified hazard description *"
                value={alertForm.description}
                onChange={(e) => setAlertForm({ ...alertForm, description: e.target.value })}
              />
              <textarea
                className="field min-h-16 sm:col-span-2"
                placeholder="Citizen safety instructions (optional)"
                value={alertForm.officialInstructions}
                onChange={(e) => setAlertForm({ ...alertForm, officialInstructions: e.target.value })}
              />
            </div>
            <label className="flex items-center gap-2 text-xs font-bold text-[#11241C] cursor-pointer">
              <input
                type="checkbox"
                checked={alertForm.sendFcmPush}
                onChange={(e) => setAlertForm({ ...alertForm, sendFcmPush: e.target.checked })}
              />
              <span>Send FCM Push &amp; In-App Notification to active citizens</span>
            </label>
            <button
              type="button"
              disabled={loading || !alertForm.title.trim() || !alertForm.description.trim()}
              onClick={() =>
                void submitAction(async () => {
                  const res = await authedJson(adminUser, '/api/city/admin/alerts/disaster', 'POST', alertForm);
                  setAlertForm((p) => ({ ...p, title: '', description: '', officialInstructions: '' }));
                  setNotice(
                    alertForm.sendFcmPush
                      ? `Official alert published & queued (FCM sent: ${res?.pushOutcome?.sent ?? 0}).`
                      : 'Official disaster alert published.'
                  );
                })
              }
              className="rounded-xl bg-rose-600 px-4 py-2 text-xs font-bold text-white disabled:opacity-50 cursor-pointer"
            >
              Publish Official Disaster Alert
            </button>
          </div>

          <div className="rounded-3xl border border-[#E8E4DA] bg-white p-5 space-y-3">
            <h3 className="text-sm font-extrabold text-[#11241C]">Active Official Alerts ({alerts.length})</h3>
            <div className="space-y-2.5 max-h-[420px] overflow-y-auto">
              {alerts.map((a) => (
                <div key={a.id} className="rounded-2xl border border-[#E8E4DA] bg-[#FAF8F5] p-3 text-xs space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <b className="text-[#11241C]">{a.title}</b>
                    <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-900">
                      {a.severity}
                    </span>
                  </div>
                  <p className="text-slate-600">{a.affectedLocality} · {a.sourceName}</p>
                  <p className="text-[11px] text-slate-500">{a.description}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {tab === 'commerce' && (
        <div className="grid gap-5 lg:grid-cols-2">
          <div className="rounded-3xl border border-[#E8E4DA] bg-white p-5 space-y-3">
            <h3 className="text-sm font-extrabold text-[#11241C]">Add Water Jar Supplier ({waterSuppliers.length})</h3>
            <div className="grid gap-2.5 sm:grid-cols-2">
              <input
                className="field"
                placeholder="Supplier Name *"
                value={waterForm.name}
                onChange={(e) => setWaterForm({ ...waterForm, name: e.target.value })}
              />
              <input
                className="field"
                placeholder="Phone *"
                value={waterForm.phone}
                onChange={(e) => setWaterForm({ ...waterForm, phone: e.target.value })}
              />
              <input
                className="field"
                placeholder="Locality *"
                value={waterForm.locality}
                onChange={(e) => setWaterForm({ ...waterForm, locality: e.target.value })}
              />
              <input
                className="field"
                placeholder="Delivery Hours"
                value={waterForm.deliveryHours}
                onChange={(e) => setWaterForm({ ...waterForm, deliveryHours: e.target.value })}
              />
              <input
                className="field sm:col-span-2"
                placeholder="Areas Served (comma-separated)"
                value={waterForm.areasServed}
                onChange={(e) => setWaterForm({ ...waterForm, areasServed: e.target.value })}
              />
              <input
                className="field sm:col-span-2"
                placeholder="Jar sizes / Rate note (e.g. 20L RO Jar — Call for monthly plan)"
                value={waterForm.priceRangeNote}
                onChange={(e) => setWaterForm({ ...waterForm, priceRangeNote: e.target.value })}
              />
            </div>
            <button
              type="button"
              disabled={loading || !waterForm.name.trim() || !waterForm.phone.trim()}
              onClick={() =>
                void submitAction(async () => {
                  await authedJson(adminUser, '/api/city/admin/water-suppliers', 'POST', {
                    name: waterForm.name.trim(),
                    locality: waterForm.locality.trim(),
                    address: `${waterForm.locality.trim()}, Jalpaiguri`,
                    phone: waterForm.phone.trim(),
                    deliveryAreas: waterForm.areasServed.split(',').map((s) => s.trim()).filter(Boolean),
                    products: [{ label: waterForm.priceRangeNote.trim() || '20L Sealed Water Jar', unit: '20L Jar' }],
                    openingHours: waterForm.deliveryHours.trim() || '7:00 AM - 8:00 PM',
                    isVerified: true
                  });
                  setWaterForm((p) => ({ ...p, name: '', phone: '', priceRangeNote: '' }));
                  setNotice('Water jar supplier added.');
                })
              }
              className="rounded-xl bg-[#007AFF] px-4 py-2 text-xs font-bold text-white disabled:opacity-50 cursor-pointer"
            >
              Add Water Supplier
            </button>
          </div>

          <div className="rounded-3xl border border-[#E8E4DA] bg-white p-5 space-y-3">
            <h3 className="text-sm font-extrabold text-[#11241C]">Add Local Haat / Market ({haats.length})</h3>
            <div className="grid gap-2.5 sm:grid-cols-2">
              <input
                className="field"
                placeholder="Haat / Market Name *"
                value={haatForm.name}
                onChange={(e) => setHaatForm({ ...haatForm, name: e.target.value })}
              />
              <input
                className="field"
                placeholder="Locality *"
                value={haatForm.locality}
                onChange={(e) => setHaatForm({ ...haatForm, locality: e.target.value })}
              />
              <input
                className="field"
                placeholder="Days Open (e.g. Sunday & Wednesday) *"
                value={haatForm.daysOpen}
                onChange={(e) => setHaatForm({ ...haatForm, daysOpen: e.target.value })}
              />
              <input
                className="field"
                placeholder="Timing"
                value={haatForm.timing}
                onChange={(e) => setHaatForm({ ...haatForm, timing: e.target.value })}
              />
              <input
                className="field sm:col-span-2"
                placeholder="Commodities (comma-separated)"
                value={haatForm.commodities}
                onChange={(e) => setHaatForm({ ...haatForm, commodities: e.target.value })}
              />
            </div>
            <button
              type="button"
              disabled={loading || !haatForm.name.trim() || !haatForm.locality.trim()}
              onClick={() =>
                void submitAction(async () => {
                  await authedJson(adminUser, '/api/city/admin/local-haats', 'POST', {
                    name: haatForm.name.trim(),
                    locality: haatForm.locality.trim(),
                    address: `${haatForm.locality.trim()}, Jalpaiguri`,
                    operatingDays: haatForm.daysOpen.split(/[,&]+/).map((s) => s.trim()).filter(Boolean),
                    openingHours: haatForm.timing.trim() || '6:00 AM - 1:30 PM',
                    specialties: haatForm.commodities.split(',').map((s) => s.trim()).filter(Boolean)
                  });
                  setHaatForm((p) => ({ ...p, name: '', locality: '' }));
                  setNotice('Local haat saved.');
                })
              }
              className="rounded-xl bg-[#007AFF] px-4 py-2 text-xs font-bold text-white disabled:opacity-50 cursor-pointer"
            >
              Save Local Haat
            </button>
          </div>
        </div>
      )}

      {tab === 'tourism' && (
        <div className="grid gap-5 lg:grid-cols-2">
          <div className="rounded-3xl border border-[#E8E4DA] bg-white p-5 space-y-3">
            <h3 className="text-sm font-extrabold text-[#11241C]">Add Tourism / Heritage Spot</h3>
            <div className="grid gap-2.5 sm:grid-cols-2">
              <input
                className="field"
                placeholder="Spot Name *"
                value={tourForm.name}
                onChange={(e) => setTourForm({ ...tourForm, name: e.target.value })}
              />
              <select
                className="field"
                value={tourForm.category}
                onChange={(e) => setTourForm({ ...tourForm, category: e.target.value as TourismCategory })}
              >
                <option value="Nature & Tourism">Nature &amp; Tourism</option>
                <option value="Local Heritage">Local Heritage</option>
                <option value="Parks & Recreation">Parks &amp; Recreation</option>
                <option value="Family-friendly">Family-friendly</option>
                <option value="Weekend Destinations">Weekend Destinations</option>
                <option value="Upcoming Events">Upcoming Events</option>
              </select>
              <input
                className="field"
                placeholder="Locality *"
                value={tourForm.locality}
                onChange={(e) => setTourForm({ ...tourForm, locality: e.target.value })}
              />
              <input
                className="field"
                placeholder="Distance from town (e.g. 28 km)"
                value={tourForm.distanceFromTown}
                onChange={(e) => setTourForm({ ...tourForm, distanceFromTown: e.target.value })}
              />
              <input
                className="field"
                placeholder="Visiting Hours"
                value={tourForm.visitingHours}
                onChange={(e) => setTourForm({ ...tourForm, visitingHours: e.target.value })}
              />
              <input
                className="field"
                placeholder="Entry Fee Note"
                value={tourForm.entryFeeNote}
                onChange={(e) => setTourForm({ ...tourForm, entryFeeNote: e.target.value })}
              />
              <input
                className="field sm:col-span-2"
                placeholder="Seasonal Restrictions / Permit Note"
                value={tourForm.seasonalRestrictions}
                onChange={(e) => setTourForm({ ...tourForm, seasonalRestrictions: e.target.value })}
              />
              <textarea
                className="field min-h-20 sm:col-span-2"
                placeholder="Description *"
                value={tourForm.description}
                onChange={(e) => setTourForm({ ...tourForm, description: e.target.value })}
              />
            </div>
            <button
              type="button"
              disabled={loading || !tourForm.name.trim() || !tourForm.locality.trim() || !tourForm.description.trim()}
              onClick={() =>
                void submitAction(async () => {
                  await authedJson(adminUser, '/api/city/admin/tourism', 'POST', tourForm);
                  setTourForm((p) => ({ ...p, name: '', locality: '', description: '' }));
                  setNotice('Tourism spot published.');
                })
              }
              className="rounded-xl bg-[#007AFF] px-4 py-2 text-xs font-bold text-white disabled:opacity-50 cursor-pointer"
            >
              Publish Tourism Spot
            </button>
          </div>

          <div className="rounded-3xl border border-[#E8E4DA] bg-white p-5 space-y-3">
            <h3 className="text-sm font-extrabold text-[#11241C]">Listed Tourism &amp; Heritage ({tourismPlaces.length})</h3>
            <div className="space-y-2 max-h-[380px] overflow-y-auto">
              {tourismPlaces.map((p) => (
                <div key={p.id} className="rounded-2xl border border-[#E8E4DA] bg-[#FAF8F5] p-3 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <b className="text-[#11241C]">{p.name}</b>
                    <span className="rounded-full bg-sky-100 px-2 py-0.5 text-[10px] font-bold text-sky-900">
                      {p.category}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-600 mt-0.5">
                    {p.locality} · {p.visitingHours || 'Daytime'}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

// ============================================================
// 2. BLOOD BANKS/CAMPS & DINING / WORKER MODERATION QUEUES
// ============================================================
export const AdminBloodAndModerationPanel: React.FC<PanelProps> = ({ adminUser }) => {
  const [tab, setTab] = useState<'blood' | 'dining' | 'services'>('blood');
  const [loading, setLoading] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  const [bloodBanks, setBloodBanks] = useState<BloodBankRecord[]>([]);
  const [bloodCamps, setBloodCamps] = useState<BloodCampRecord[]>([]);
  const [diningRequests, setDiningRequests] = useState<any[]>([]);
  const [serviceRequests, setServiceRequests] = useState<any[]>([]);

  const [bankForm, setBankForm] = useState({
    name: '',
    locality: 'Hospital Para, Jalpaiguri',
    phone: '',
    timings: '24 Hours',
    eraktkoshUrl: 'https://eraktkosh.mohfw.gov.in/'
  });

  const [campForm, setCampForm] = useState({
    title: '',
    organizer: '',
    venue: '',
    locality: 'Jalpaiguri',
    date: new Date().toISOString().slice(0, 10),
    timings: '9:00 AM - 2:00 PM',
    contactPhone: ''
  });

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const hub: any = await fetch(apiUrl('/api/city/blood-hub')).then((r) => (r.ok ? r.json() : {}));
      setBloodBanks(Array.isArray(hub?.bloodBanks) ? hub.bloodBanks : []);
      setBloodCamps(Array.isArray(hub?.bloodCamps) ? hub.bloodCamps : []);

      if (adminUser) {
        const [dRes, sRes] = await Promise.all([
          authedJson(adminUser, '/api/city/admin/dining-update-requests').catch(() => ({ items: [] })),
          authedJson(adminUser, '/api/city/admin/service-requests').catch(() => ({ items: [] }))
        ]);
        setDiningRequests(Array.isArray(dRes?.items) ? dRes.items : []);
        setServiceRequests(Array.isArray(sRes?.items) ? sRes.items : []);
      }
    } catch {
      // non-fatal
    } finally {
      setLoading(false);
    }
  }, [adminUser]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const run = async (fn: () => Promise<void>) => {
    setError('');
    setNotice('');
    setLoading(true);
    try {
      await fn();
      await loadData();
    } catch (err: any) {
      setError(err?.message || 'Action failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-2">
          {[
            { id: 'blood' as const, label: 'Blood Banks & Camps', icon: <Droplet className="w-3.5 h-3.5" /> },
            { id: 'dining' as const, label: `Dining Update Requests (${diningRequests.length})`, icon: <Utensils className="w-3.5 h-3.5" /> },
            { id: 'services' as const, label: `Service Requests (${serviceRequests.length})`, icon: <Wrench className="w-3.5 h-3.5" /> }
          ].map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold cursor-pointer ${
                tab === item.id ? 'bg-[#007AFF] text-white' : 'bg-white border border-[#E8E4DA] text-[#55685F]'
              }`}
            >
              {item.icon}
              <span>{item.label}</span>
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={() => void loadData()}
          className="inline-flex items-center gap-1.5 rounded-xl border border-[#D2CEBE] bg-white px-3 py-2 text-xs font-bold text-[#11241C] cursor-pointer"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          <span>Refresh</span>
        </button>
      </div>

      <StatusBanner
        notice={notice}
        error={error}
        onClear={() => {
          setNotice('');
          setError('');
        }}
      />

      {tab === 'blood' && (
        <div className="grid gap-5 lg:grid-cols-2">
          <div className="rounded-3xl border border-[#E8E4DA] bg-white p-5 space-y-3">
            <h3 className="text-sm font-extrabold text-[#11241C]">Add / Verify Licensed Blood Bank ({bloodBanks.length})</h3>
            <div className="grid gap-2.5 sm:grid-cols-2">
              <input
                className="field sm:col-span-2"
                placeholder="Blood Bank Name *"
                value={bankForm.name}
                onChange={(e) => setBankForm({ ...bankForm, name: e.target.value })}
              />
              <input
                className="field"
                placeholder="Locality"
                value={bankForm.locality}
                onChange={(e) => setBankForm({ ...bankForm, locality: e.target.value })}
              />
              <input
                className="field"
                placeholder="Verified Desk Phone *"
                value={bankForm.phone}
                onChange={(e) => setBankForm({ ...bankForm, phone: e.target.value })}
              />
            </div>
            <button
              type="button"
              disabled={loading || !bankForm.name.trim() || !bankForm.phone.trim()}
              onClick={() =>
                void run(async () => {
                  await authedJson(adminUser, '/api/city/admin/blood-banks', 'POST', {
                    ...bankForm,
                    componentsSupported: ['Whole Blood', 'PRBC', 'Platelets']
                  });
                  setBankForm((p) => ({ ...p, name: '', phone: '' }));
                  setNotice('Blood bank record saved.');
                })
              }
              className="rounded-xl bg-[#007AFF] px-4 py-2 text-xs font-bold text-white disabled:opacity-50 cursor-pointer"
            >
              Save Blood Bank
            </button>
          </div>

          <div className="rounded-3xl border border-[#E8E4DA] bg-white p-5 space-y-3">
            <h3 className="text-sm font-extrabold text-[#11241C]">Publish Expiring Blood Donation Camp ({bloodCamps.length})</h3>
            <div className="grid gap-2.5 sm:grid-cols-2">
              <input
                className="field sm:col-span-2"
                placeholder="Camp Title *"
                value={campForm.title}
                onChange={(e) => setCampForm({ ...campForm, title: e.target.value })}
              />
              <input
                className="field"
                placeholder="Organizer *"
                value={campForm.organizer}
                onChange={(e) => setCampForm({ ...campForm, organizer: e.target.value })}
              />
              <input
                className="field"
                placeholder="Venue *"
                value={campForm.venue}
                onChange={(e) => setCampForm({ ...campForm, venue: e.target.value })}
              />
              <input
                className="field"
                type="date"
                value={campForm.date}
                onChange={(e) => setCampForm({ ...campForm, date: e.target.value })}
              />
              <input
                className="field"
                placeholder="Timings"
                value={campForm.timings}
                onChange={(e) => setCampForm({ ...campForm, timings: e.target.value })}
              />
            </div>
            <button
              type="button"
              disabled={loading || !campForm.title.trim() || !campForm.organizer.trim() || !campForm.venue.trim()}
              onClick={() =>
                void run(async () => {
                  await authedJson(adminUser, '/api/city/admin/blood-camps', 'POST', {
                    ...campForm,
                    expiryDate: campForm.date
                  });
                  setCampForm((p) => ({ ...p, title: '', organizer: '', venue: '' }));
                  setNotice('Blood donation camp published (auto-expires after event date).');
                })
              }
              className="rounded-xl bg-rose-600 px-4 py-2 text-xs font-bold text-white disabled:opacity-50 cursor-pointer"
            >
              Publish Blood Camp
            </button>
          </div>
        </div>
      )}

      {tab === 'dining' && (
        <div className="rounded-3xl border border-[#E8E4DA] bg-white p-5 space-y-3">
          <h3 className="text-sm font-extrabold text-[#11241C]">Cafés &amp; Dining Owner Update Requests</h3>
          {diningRequests.length === 0 ? (
            <p className="text-xs text-slate-500">No owner update requests submitted yet.</p>
          ) : (
            <div className="space-y-2.5">
              {diningRequests.map((req) => (
                <div key={req.id} className="rounded-2xl border border-[#E8E4DA] bg-[#FAF8F5] p-3.5 text-xs space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <b className="text-[#11241C]">{req.restaurantName}</b>
                      <span className="ml-2 text-slate-500">by {req.requesterName}</span>
                    </div>
                    <span className="rounded-full bg-slate-200 px-2.5 py-0.5 text-[10px] font-bold uppercase text-slate-800">
                      {req.status}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-600">{req.notes || 'Requested profile/menu update'}</p>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        void run(async () => {
                          await authedJson(adminUser, `/api/city/admin/dining-update-requests/${req.id}`, 'PATCH', {
                            status: 'approved'
                          });
                          setNotice(`Approved update request for ${req.restaurantName}.`);
                        })
                      }
                      className="rounded-lg bg-emerald-600 px-3 py-1.5 text-[11px] font-bold text-white cursor-pointer"
                    >
                      Approve
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        void run(async () => {
                          await authedJson(adminUser, `/api/city/admin/dining-update-requests/${req.id}`, 'PATCH', {
                            status: 'rejected'
                          });
                          setNotice(`Rejected update request for ${req.restaurantName}.`);
                        })
                      }
                      className="rounded-lg bg-rose-600 px-3 py-1.5 text-[11px] font-bold text-white cursor-pointer"
                    >
                      Reject
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {tab === 'services' && (
        <div className="rounded-3xl border border-[#E8E4DA] bg-white p-5 space-y-3">
          <h3 className="text-sm font-extrabold text-[#11241C]">Worker &amp; Tutor Service Requests</h3>
          {serviceRequests.length === 0 ? (
            <p className="text-xs text-slate-500">No active service requests found.</p>
          ) : (
            <div className="space-y-2.5">
              {serviceRequests.map((sr) => (
                <div key={sr.id} className="rounded-2xl border border-[#E8E4DA] bg-[#FAF8F5] p-3.5 text-xs space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <b className="text-[#11241C]">{sr.workerName || sr.category || 'Worker Request'}</b>
                      <span className="ml-2 text-slate-500">{sr.locality || sr.preferredDate || ''}</span>
                    </div>
                    <span className="rounded-full bg-sky-100 px-2.5 py-0.5 text-[10px] font-bold text-sky-900">
                      {sr.status || 'Pending'}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-600">{sr.notes || sr.description || 'Service booking inquiry'}</p>
                  <div className="flex flex-wrap gap-1.5">
                    {['Accepted', 'In progress', 'Completed', 'Cancelled'].map((nextStatus) => (
                      <button
                        key={nextStatus}
                        type="button"
                        onClick={() =>
                          void run(async () => {
                            await authedJson(adminUser, `/api/city/workers/service-requests/${sr.id}/status`, 'PATCH', {
                              status: nextStatus
                            });
                            setNotice(`Service request updated to "${nextStatus}".`);
                          })
                        }
                        className="rounded-lg border border-[#D2CEBE] bg-white px-2.5 py-1 text-[11px] font-bold text-[#11241C] hover:bg-slate-100 cursor-pointer"
                      >
                        Set {nextStatus}
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};

// ============================================================
// 3. CENTRALIZED VERIFIED SOURCES REGISTRY
// ============================================================
export const AdminVerifiedSourcesPanel: React.FC<PanelProps> = ({ adminUser }) => {
  const [sources, setSources] = useState<SourceRecordMetadata[]>([]);
  const [filter, setFilter] = useState('');
  const [loading, setLoading] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  const [form, setForm] = useState<{
    title: string;
    category: string;
    locality: string;
    publisher: string;
    sourceUrl: string;
    verificationStatus: SourceRecordMetadata['verificationStatus'];
    notes: string;
  }>({
    title: '',
    category: 'Government Portal',
    locality: 'Jalpaiguri',
    publisher: '',
    sourceUrl: 'https://',
    verificationStatus: 'verified',
    notes: ''
  });

  const loadSources = useCallback(async () => {
    setLoading(true);
    try {
      const resp = await fetch(apiUrl('/api/city/sources'));
      const data = await resp.json().catch(() => ({}));
      setSources(Array.isArray(data?.items) ? data.items : []);
    } catch {
      // non-fatal
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadSources();
  }, [loadSources]);

  const filtered = sources.filter((s) => {
    if (!filter.trim()) return true;
    const q = filter.toLowerCase();
    return `${s.title} ${s.category} ${s.publisher} ${s.locality}`.toLowerCase().includes(q);
  });

  return (
    <div className="space-y-5">
      <StatusBanner
        notice={notice}
        error={error}
        onClear={() => {
          setNotice('');
          setError('');
        }}
      />

      <div className="rounded-3xl border border-[#E8E4DA] bg-white p-5 space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-extrabold text-[#11241C] flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-[#007AFF]" />
            <span>Register or Update Official Verified Source</span>
          </h3>
          <button
            type="button"
            onClick={() => void loadSources()}
            className="inline-flex items-center gap-1 rounded-xl border border-[#D2CEBE] px-3 py-1.5 text-xs font-bold text-[#11241C] cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Sync</span>
          </button>
        </div>
        <div className="grid gap-2.5 sm:grid-cols-3">
          <input
            className="field"
            placeholder="Source Title *"
            value={form.title}
            onChange={(e) => setForm({ ...form, title: e.target.value })}
          />
          <input
            className="field"
            placeholder="Official Publisher *"
            value={form.publisher}
            onChange={(e) => setForm({ ...form, publisher: e.target.value })}
          />
          <input
            className="field"
            placeholder="Category (e.g. Agriculture, Weather)"
            value={form.category}
            onChange={(e) => setForm({ ...form, category: e.target.value })}
          />
          <input
            className="field sm:col-span-2"
            placeholder="Official HTTPS URL *"
            value={form.sourceUrl}
            onChange={(e) => setForm({ ...form, sourceUrl: e.target.value })}
          />
          <select
            className="field"
            value={form.verificationStatus}
            onChange={(e) =>
              setForm({
                ...form,
                verificationStatus: e.target.value as SourceRecordMetadata['verificationStatus']
              })
            }
          >
            <option value="verified">verified</option>
            <option value="needs_recheck">needs_recheck</option>
            <option value="archived">archived</option>
          </select>
        </div>
        <button
          type="button"
          disabled={loading || !form.title.trim() || !form.publisher.trim() || !/^https?:\/\//.test(form.sourceUrl)}
          onClick={async () => {
            setError('');
            setNotice('');
            setLoading(true);
            try {
              await authedJson(adminUser, '/api/city/admin/sources', 'POST', form);
              setForm((p) => ({ ...p, title: '', publisher: '', sourceUrl: 'https://', notes: '' }));
              setNotice('Source registered in verified_sources.');
              await loadSources();
            } catch (err: any) {
              setError(err?.message || 'Failed to save source.');
            } finally {
              setLoading(false);
            }
          }}
          className="rounded-xl bg-[#007AFF] px-4 py-2 text-xs font-bold text-white disabled:opacity-50 cursor-pointer"
        >
          Save Verified Source
        </button>
      </div>

      <div className="rounded-3xl border border-[#E8E4DA] bg-white p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-extrabold text-[#11241C]">Registry Entries ({filtered.length})</h3>
          <input
            className="field max-w-xs"
            placeholder="Filter sources..."
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
          />
        </div>
        <div className="space-y-2 max-h-[480px] overflow-y-auto">
          {filtered.map((s) => (
            <div key={s.id} className="rounded-2xl border border-[#E8E4DA] bg-[#FAF8F5] p-3 text-xs flex flex-wrap items-center justify-between gap-2">
              <div className="min-w-0 flex-1 space-y-0.5">
                <div className="flex items-center gap-2">
                  <b className="text-[#11241C]">{s.title}</b>
                  <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800">
                    {s.verificationStatus}
                  </span>
                </div>
                <p className="text-[11px] text-slate-600">
                  {s.category} · {s.publisher} · Checked {s.lastCheckedAt}
                </p>
              </div>
              <a
                href={s.sourceUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 rounded-xl border border-[#D2CEBE] bg-white px-2.5 py-1.5 text-[11px] font-bold text-[#007AFF] hover:underline shrink-0"
              >
                <span>Open</span>
                <ExternalLink className="w-3 h-3" />
              </a>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
