import React, { useEffect, useState } from 'react';
import {
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  setDoc,
  updateDoc,
  serverTimestamp
} from '../../lib/firestore';
import { db } from '../../lib/firebase';
import { VERIFIED_ENHANCED_SCHEMES } from '../../data/governmentSchemesData';
import { VERIFIED_DOCUMENT_GUIDES } from '../../data/governmentDocumentsData';
import { VERIFIED_OFFICIAL_WEBSITES } from '../../data/governmentWebsitesData';
import { VERIFIED_GOVERNMENT_SERVICES, isSafeGovUrl } from '../../data/governmentServices';
import { EnhancedGovScheme, GovReportPayload, GovUpdateItem, ImplementationStatus } from '../../types/government';
import { logAdminAction } from '../../utils/adminAudit';
import {
  RefreshCw,
  CheckCircle2,
  Trash2,
  Plus,
  ExternalLink,
  AlertTriangle,
  Sparkles,
  Landmark,
  Bell,
  FileWarning
} from 'lucide-react';

interface AdminGovernmentPanelProps {
  adminUser: any;
}

export const AdminGovernmentPanel: React.FC<AdminGovernmentPanelProps> = ({ adminUser }) => {
  const [tab, setTab] = useState<'overview' | 'schemes' | 'updates' | 'reports'>('overview');
  const [remoteSchemes, setRemoteSchemes] = useState<EnhancedGovScheme[]>([]);
  const [updates, setUpdates] = useState<GovUpdateItem[]>([]);
  const [reports, setReports] = useState<GovReportPayload[]>([]);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  // Quick Add Scheme form
  const [newName, setNewName] = useState('');
  const [newKind, setNewKind] = useState<'scheme' | 'scholarship' | 'loan'>('scheme');
  const [newLevel, setNewLevel] = useState<'West Bengal Government' | 'Central Government' | 'Jalpaiguri District' | 'Municipal'>('West Bengal Government');
  const [newStatus, setNewStatus] = useState<ImplementationStatus>('Under Verification');
  const [newSummary, setNewSummary] = useState('');
  const [newUrl, setNewUrl] = useState('');

  const getToken = async () => {
    if (!adminUser?.getIdToken) return '';
    return adminUser.getIdToken();
  };

  useEffect(() => {
    const unsubSchemes = onSnapshot(
      collection(db, 'govSchemes'),
      (snap) => setRemoteSchemes(snap.docs.map((d) => ({ id: d.id, ...(d.data() as any) }) as EnhancedGovScheme)),
      () => {}
    );
    const unsubReports = onSnapshot(
      collection(db, 'govReports'),
      (snap) => setReports(snap.docs.map((d) => ({ id: d.id, ...(d.data() as any) }) as GovReportPayload)),
      () => {}
    );
    const unsubUpdates = onSnapshot(
      collection(db, 'govUpdates'),
      (snap) => setUpdates(snap.docs.map((d) => ({ id: d.id, ...(d.data() as any) }) as GovUpdateItem)),
      () => {}
    );
    return () => {
      unsubSchemes();
      unsubReports();
      unsubUpdates();
    };
  }, []);

  const loadDiscovered = async () => {
    setErr('');
    try {
      const resp = await fetch('/api/government/updates');
      if (resp.ok) {
        const data = await resp.json();
        if (Array.isArray(data.items)) {
          setUpdates((prev) => {
            const map = new Map<string, GovUpdateItem>();
            prev.forEach((p) => map.set(p.id, p));
            data.items.forEach((i: GovUpdateItem) => {
              if (!map.has(i.id)) map.set(i.id, i);
            });
            return Array.from(map.values());
          });
        }
      }
    } catch (e: any) {
      setErr(e?.message || 'Could not load updates');
    }
  };

  useEffect(() => {
    void loadDiscovered();
  }, []);

  const handleRunGeminiDiscovery = async () => {
    setBusy(true);
    setErr('');
    setMsg('');
    try {
      const token = await getToken();
      const resp = await fetch('/api/government/admin/refresh-updates', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` }
      });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.error || 'Discovery failed');
      if (Array.isArray(data.items)) {
        setUpdates(data.items);
      }
      setMsg(data.skipped ? data.syncState?.lastError || 'Refresh skipped (fresh cache or Gemini key missing).' : `Discovered ${data.discoveredCount || 0} grounded government updates.`);
      await logAdminAction({
        action: 'Trigger Government Gemini Discovery',
        section: 'Government Hub',
        targetCollection: 'gov_discovery_cache'
      });
    } catch (e: any) {
      setErr(e?.message || 'Discovery failed');
    } finally {
      setBusy(false);
    }
  };

  const handleVerifyUpdate = async (u: GovUpdateItem, sendNotifications = true) => {
    setBusy(true);
    setErr('');
    setMsg('');
    try {
      const token = await getToken();
      const resp = await fetch(`/api/government/admin/updates/${encodeURIComponent(u.id)}/verify`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({ ...u, sendNotifications })
      });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.error || 'Verification failed');
      setUpdates((prev) => prev.map((x) => (x.id === u.id ? { ...x, verifiedByAdmin: true } : x)));
      setMsg(`Verified "${u.title}"${sendNotifications ? ` · ${data.notifiedCount || 0} subscribers notified.` : '.'}`);
    } catch (e: any) {
      setErr(e?.message || 'Verification failed');
    } finally {
      setBusy(false);
    }
  };

  const handleAddScheme = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr('');
    setMsg('');
    if (!newName.trim() || !newSummary.trim()) return;
    if (newUrl.trim() && !isSafeGovUrl(newUrl.trim())) {
      setErr('Official URL must belong to an approved government domain (.gov.in, .nic.in, .wb.gov.in, etc.).');
      return;
    }
    setBusy(true);
    try {
      const id = `admin-${Date.now()}`;
      const docData: EnhancedGovScheme = {
        id,
        kind: newKind,
        name: newName.trim(),
        level: newLevel,
        department: 'Admin Managed Entry',
        overview: newSummary.trim(),
        objectives: [],
        benefits: [newSummary.trim()],
        financialBenefitSummary: newSummary.trim().slice(0, 120),
        categories: newKind === 'scholarship' ? ['scholarships', 'education'] : newKind === 'loan' ? ['loans'] : ['schemes'],
        wbApplicability: 'applicable',
        wbApplicabilityNote: 'Added and verified via MYJPG Admin Government Hub.',
        areaCoverage: 'Both',
        implementationStatus: newStatus,
        eligibilitySummary: ['Verify detailed eligibility criteria on the official portal.'],
        whoCannotApply: [],
        eligibilityRules: {},
        requiredDocuments: [],
        applicationSteps: ['Visit the official government portal for application instructions.'],
        applicationFee: 'Refer official portal',
        officialUrl: newUrl.trim() || 'https://wb.gov.in',
        lastVerified: new Date().toISOString().slice(0, 7),
        sourceReferences: ['MYJPG Admin Entry'],
        published: true
      };
      await setDoc(doc(db, 'govSchemes', id), { ...docData, updatedAt: serverTimestamp() });
      setNewName('');
      setNewSummary('');
      setNewUrl('');
      setMsg('New government entry published to /government.');
      await logAdminAction({
        action: 'Add Government Scheme',
        section: 'Government Hub',
        targetCollection: 'govSchemes',
        targetId: id
      });
    } catch (e: any) {
      setErr(e?.message || 'Failed to save entry');
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteScheme = async (id: string) => {
    setBusy(true);
    try {
      await deleteDoc(doc(db, 'govSchemes', id));
      setMsg('Custom scheme deleted.');
    } catch (e: any) {
      setErr(e?.message || 'Delete failed');
    } finally {
      setBusy(false);
    }
  };

  const handleResolveReport = async (r: GovReportPayload) => {
    setBusy(true);
    try {
      await updateDoc(doc(db, 'govReports', r.id), { status: 'resolved', resolvedAt: new Date().toISOString() });
      setMsg(`Marked report on "${r.targetName}" resolved.`);
    } catch (e: any) {
      setErr(e?.message || 'Could not update report');
    } finally {
      setBusy(false);
    }
  };

  const openReports = reports.filter((r) => r.status !== 'resolved');

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        {([
          { id: 'overview', label: 'Overview', icon: <Landmark className="w-4 h-4" /> },
          { id: 'schemes', label: `Custom Schemes (${remoteSchemes.length})`, icon: <Plus className="w-4 h-4" /> },
          { id: 'updates', label: `Gemini Discovery (${updates.length})`, icon: <Sparkles className="w-4 h-4" /> },
          { id: 'reports', label: `Citizen Reports (${openReports.length})`, icon: <FileWarning className="w-4 h-4" /> }
        ] as const).map((t) => (
          <button
            key={t.id}
            onClick={() => setTab(t.id)}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold border transition ${
              tab === t.id
                ? 'bg-sky-600 text-white border-sky-500'
                : 'bg-slate-900/60 border-slate-700 text-slate-200 hover:bg-slate-800'
            }`}
          >
            {t.icon} {t.label}
          </button>
        ))}
      </div>

      {msg && <div className="p-3 rounded-xl bg-sky-500/15 border border-sky-400/30 text-sky-200 text-xs font-semibold">{msg}</div>}
      {err && <div className="p-3 rounded-xl bg-rose-500/15 border border-rose-400/30 text-rose-200 text-xs font-semibold">{err}</div>}

      {tab === 'overview' && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          {[
            { label: 'Preserved Services', val: VERIFIED_GOVERNMENT_SERVICES.length },
            { label: 'Verified Schemes Catalog', val: VERIFIED_ENHANCED_SCHEMES.length + remoteSchemes.length },
            { label: 'Document Guides', val: VERIFIED_DOCUMENT_GUIDES.length },
            { label: 'Verified Official Portals', val: VERIFIED_OFFICIAL_WEBSITES.length },
            { label: 'Admin Custom Entries', val: remoteSchemes.length },
            { label: 'Grounded Updates Queue', val: updates.length },
            { label: 'Open Citizen Reports', val: openReports.length }
          ].map((stat) => (
            <div key={stat.label} className="p-4 rounded-2xl bg-slate-900/70 border border-slate-700">
              <p className="text-2xl font-extrabold text-sky-300">{stat.val}</p>
              <p className="text-xs text-slate-400 mt-1">{stat.label}</p>
            </div>
          ))}
        </div>
      )}

      {tab === 'schemes' && (
        <div className="space-y-4">
          <form onSubmit={handleAddScheme} className="p-4 rounded-2xl bg-slate-900/70 border border-slate-700 space-y-3">
            <h3 className="text-sm font-bold text-white">Add / Publish Verified Scheme, Scholarship, or Loan</h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <input
                required
                placeholder="Official Scheme Name"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                className="px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white"
              />
              <input
                placeholder="Official Government URL (https://...)"
                value={newUrl}
                onChange={(e) => setNewUrl(e.target.value)}
                className="px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white"
              />
              <select
                value={newKind}
                onChange={(e) => setNewKind(e.target.value as any)}
                className="px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white"
              >
                <option value="scheme">Scheme</option>
                <option value="scholarship">Scholarship</option>
                <option value="loan">Government Loan</option>
              </select>
              <select
                value={newLevel}
                onChange={(e) => setNewLevel(e.target.value as any)}
                className="px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white"
              >
                <option value="West Bengal Government">West Bengal Government</option>
                <option value="Central Government">Central Government</option>
                <option value="Jalpaiguri District">Jalpaiguri District</option>
                <option value="Municipal">Municipal</option>
              </select>
              <select
                value={newStatus}
                onChange={(e) => setNewStatus(e.target.value as any)}
                className="px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white"
              >
                <option value="Under Verification">Under Verification</option>
                <option value="Announced">Announced</option>
                <option value="Awaiting Implementation">Awaiting Implementation</option>
                <option value="Applications Open">Applications Open</option>
                <option value="Applications Closed">Applications Closed</option>
                <option value="Ongoing">Ongoing</option>
                <option value="Discontinued">Discontinued</option>
              </select>
            </div>
            <textarea
              required
              rows={2}
              placeholder="Verified summary & benefit overview..."
              value={newSummary}
              onChange={(e) => setNewSummary(e.target.value)}
              className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white"
            />
            <button
              disabled={busy}
              type="submit"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold bg-sky-600 hover:bg-sky-500 text-white"
            >
              <Plus className="w-4 h-4" /> Publish Entry
            </button>
          </form>

          <div className="space-y-2">
            {remoteSchemes.map((s) => (
              <div key={s.id} className="p-3.5 rounded-xl bg-slate-900/60 border border-slate-700 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-sm font-bold text-white truncate">{s.name}</p>
                  <p className="text-xs text-slate-400">{s.kind} · {s.level} · {s.implementationStatus}</p>
                </div>
                <button
                  onClick={() => void handleDeleteScheme(s.id)}
                  className="p-2 rounded-lg text-rose-400 hover:bg-rose-500/15"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === 'updates' && (
        <div className="space-y-3">
          <div className="p-4 rounded-2xl bg-slate-900/70 border border-slate-700 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold text-white">Gemini Search Grounding — Official Update Discovery</h3>
              <p className="text-xs text-slate-400 mt-0.5">
                Searches English & Bengali official notices and queues candidates for admin verification before notifying citizens.
              </p>
            </div>
            <button
              disabled={busy}
              onClick={() => void handleRunGeminiDiscovery()}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold bg-sky-600 hover:bg-sky-500 text-white"
            >
              <RefreshCw className={`w-4 h-4 ${busy ? 'animate-spin' : ''}`} /> Run Discovery Now
            </button>
          </div>

          {updates.length === 0 ? (
            <p className="text-xs text-slate-400 p-4 rounded-xl bg-slate-900/50 border border-slate-800">
              No grounded updates cached yet. Click “Run Discovery Now” (requires server Gemini API key).
            </p>
          ) : (
            updates.map((u) => (
              <div key={u.id} className="p-4 rounded-2xl bg-slate-900/65 border border-slate-700 space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-sm font-bold text-white">{u.title}</p>
                    <p className="text-[11px] text-slate-400">
                      {u.category} · {u.authority} · {u.implementationStatus}
                    </p>
                  </div>
                  <span className={`text-[10px] font-bold px-2 py-0.5 rounded-md ${u.verifiedByAdmin ? 'bg-sky-600 text-white' : 'bg-amber-500/20 text-amber-200'}`}>
                    {u.verifiedByAdmin ? 'Verified & Live' : 'Pending Review'}
                  </span>
                </div>
                <p className="text-xs text-slate-300 leading-relaxed">{u.summary}</p>
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  {u.officialUrl && isSafeGovUrl(u.officialUrl) && (
                    <a
                      href={u.officialUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-xs text-sky-400 hover:underline"
                    >
                      Source <ExternalLink className="w-3 h-3" />
                    </a>
                  )}
                  {!u.verifiedByAdmin && (
                    <>
                      <button
                        disabled={busy}
                        onClick={() => void handleVerifyUpdate(u, true)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-bold bg-sky-600 text-white hover:bg-sky-500"
                      >
                        <Bell className="w-3.5 h-3.5" /> Verify & Notify Subscribers
                      </button>
                      <button
                        disabled={busy}
                        onClick={() => void handleVerifyUpdate(u, false)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-bold bg-slate-700 text-slate-200 hover:bg-slate-600"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" /> Verify Silently
                      </button>
                    </>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {tab === 'reports' && (
        <div className="space-y-2.5">
          {reports.length === 0 ? (
            <p className="text-xs text-slate-400 p-4 rounded-xl bg-slate-900/50 border border-slate-800">
              No citizen error reports submitted yet.
            </p>
          ) : (
            reports.map((r) => (
              <div key={r.id} className="p-4 rounded-2xl bg-slate-900/65 border border-slate-700 flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
                    <p className="text-sm font-bold text-white truncate">{r.targetName}</p>
                    <span className="text-[10px] font-bold uppercase px-1.5 py-0.5 rounded bg-slate-800 text-slate-300">
                      {r.status}
                    </span>
                  </div>
                  <p className="text-xs text-amber-200 mt-1">{r.reason}</p>
                  {r.details && <p className="text-xs text-slate-400 mt-0.5">{r.details}</p>}
                </div>
                {r.status !== 'resolved' && (
                  <button
                    disabled={busy}
                    onClick={() => void handleResolveReport(r)}
                    className="shrink-0 px-3 py-1.5 rounded-lg text-xs font-bold bg-sky-600 text-white"
                  >
                    Mark Resolved
                  </button>
                )}
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
};
