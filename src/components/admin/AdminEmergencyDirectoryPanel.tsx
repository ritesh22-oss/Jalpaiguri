import React, { useEffect, useState } from 'react';
import {
  Plus,
  RefreshCw,
  CheckCircle2,
  Archive,
  Edit3,
  AlertTriangle,
  ExternalLink,
  ShieldCheck,
  X
} from 'lucide-react';
import {
  adminCreateEmergencyContact,
  adminListEmergencyAuditLogs,
  adminListEmergencyContacts,
  adminListEmergencyReports,
  adminReviewEmergencyReport,
  adminUpdateEmergencyContact
} from '../../services/emergencyDirectoryService';
import {
  EmergencyAuditEntry,
  EmergencyCategoryId,
  EmergencyContactRecord,
  EmergencyIssueReport,
  EmergencyVerificationStatus
} from '../../types/emergencyDirectory';
import {
  EMERGENCY_CATEGORY_META,
  VERIFICATION_STATUS_META
} from '../../data/emergencyDirectoryData';

interface AdminEmergencyDirectoryPanelProps {
  adminUser?: any;
}

const emptyDraft = (): Partial<EmergencyContactRecord> => ({
  name: '',
  nameBn: '',
  category: 'police',
  jurisdiction: 'Jalpaiguri District',
  locality: 'Jalpaiguri',
  phone: '',
  phonePurpose: 'Direct published contact',
  isUniversalHelpline: false,
  alternativePhones: [],
  email: '',
  address: '',
  openingHours: '',
  sourceName: '',
  sourceUrl: 'https://jalpaiguri.gov.in/',
  verificationStatus: 'officially_published',
  notes: ''
});

export const AdminEmergencyDirectoryPanel: React.FC<AdminEmergencyDirectoryPanelProps> = () => {
  const [tab, setTab] = useState<'contacts' | 'reports' | 'audit'>('contacts');
  const [contacts, setContacts] = useState<EmergencyContactRecord[]>([]);
  const [reports, setReports] = useState<EmergencyIssueReport[]>([]);
  const [auditLogs, setAuditLogs] = useState<EmergencyAuditEntry[]>([]);
  const [loading, setLoading] = useState(false);
  const [notice, setNotice] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const [backendAvailable, setBackendAvailable] = useState(true);
  const [editing, setEditing] = useState<Partial<EmergencyContactRecord> | null>(null);
  const [altText, setAltText] = useState('');
  const [saving, setSaving] = useState(false);

  const loadAll = async () => {
    setLoading(true);
    setNotice(null);
    try {
      const [cRes, rList, aList] = await Promise.all([
        adminListEmergencyContacts(),
        adminListEmergencyReports(),
        adminListEmergencyAuditLogs()
      ]);
      setContacts(cRes.contacts);
      setBackendAvailable(cRes.backendAvailable);
      setReports(rList);
      setAuditLogs(aList);
    } catch (err: any) {
      setNotice({ kind: 'err', text: err?.message || 'Could not load emergency directory.' });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadAll();
  }, []);

  const openEdit = (contact: EmergencyContactRecord) => {
    setEditing({ ...contact });
    setAltText(
      (contact.alternativePhones || [])
        .map((a) => `${a.number} | ${a.label}`)
        .join('\n')
    );
  };

  const openNew = () => {
    setEditing(emptyDraft());
    setAltText('');
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    setSaving(true);
    setNotice(null);
    const alternativePhones = altText
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean)
      .map((line) => {
        const [num, ...labelParts] = line.split('|');
        return { number: num.trim(), label: labelParts.join('|').trim() || 'Alternative contact' };
      });
    const payload = { ...editing, alternativePhones };
    try {
      if (editing.id) {
        await adminUpdateEmergencyContact(editing.id, payload);
        setNotice({ kind: 'ok', text: `Updated ${editing.name} and logged audit entry.` });
      } else {
        await adminCreateEmergencyContact(payload);
        setNotice({ kind: 'ok', text: `Added ${editing.name} and logged audit entry.` });
      }
      setEditing(null);
      await loadAll();
    } catch (err: any) {
      setNotice({ kind: 'err', text: err?.message || 'Save failed. Check official source URL and fields.' });
    } finally {
      setSaving(false);
    }
  };

  const handleQuickStatus = async (contact: EmergencyContactRecord, status: EmergencyVerificationStatus) => {
    setNotice(null);
    try {
      await adminUpdateEmergencyContact(contact.id, {
        verificationStatus: status,
        sourceUrl: contact.sourceUrl,
        lastCheckedAt: new Date().toISOString().slice(0, 10),
        ...(status === 'operationally_confirmed' ? { lastConfirmedAt: new Date().toISOString().slice(0, 10) } : {})
      });
      setNotice({ kind: 'ok', text: `Marked "${contact.name}" as ${status}.` });
      await loadAll();
    } catch (err: any) {
      setNotice({ kind: 'err', text: err?.message || 'Status update failed.' });
    }
  };

  const handleReviewReport = async (report: EmergencyIssueReport, status: 'reviewed' | 'resolved' | 'dismissed') => {
    setNotice(null);
    try {
      await adminReviewEmergencyReport(report.id, status, `Reviewed via admin panel`);
      setNotice({ kind: 'ok', text: `Report marked ${status}.` });
      await loadAll();
    } catch (err: any) {
      setNotice({ kind: 'err', text: err?.message || 'Could not update report.' });
    }
  };

  return (
    <div className="space-y-4">
      {/* Top Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setTab('contacts')}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold cursor-pointer ${
              tab === 'contacts' ? 'bg-[#0284D6] text-white' : 'bg-white border border-slate-200 text-slate-700'
            }`}
          >
            Contacts ({contacts.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('reports')}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold cursor-pointer ${
              tab === 'reports' ? 'bg-[#0284D6] text-white' : 'bg-white border border-slate-200 text-slate-700'
            }`}
          >
            Reports ({reports.filter((r) => r.status === 'pending_review').length} pending)
          </button>
          <button
            type="button"
            onClick={() => setTab('audit')}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold cursor-pointer ${
              tab === 'audit' ? 'bg-[#0284D6] text-white' : 'bg-white border border-slate-200 text-slate-700'
            }`}
          >
            Audit Log ({auditLogs.length})
          </button>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void loadAll()}
            disabled={loading}
            className="px-3 py-2 rounded-xl bg-white border border-slate-200 text-xs font-bold text-slate-700 inline-flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
          <button
            type="button"
            onClick={openNew}
            className="px-3.5 py-2 rounded-xl bg-[#0284D6] hover:bg-[#0369A1] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Add Contact
          </button>
        </div>
      </div>

      {!backendAvailable && (
        <div className="rounded-xl bg-amber-50 border border-amber-200 p-3 text-xs text-amber-900 flex items-start gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>Showing bundled offline snapshot because backend Firestore access is currently unavailable. Writes require live server authorization.</span>
        </div>
      )}

      {notice && (
        <div
          className={`rounded-xl p-3 text-xs font-semibold border ${
            notice.kind === 'ok'
              ? 'bg-sky-50 border-sky-200 text-sky-900'
              : 'bg-red-50 border-red-200 text-red-900'
          }`}
        >
          {notice.text}
        </div>
      )}

      {/* Contacts List */}
      {tab === 'contacts' && (
        <div className="space-y-2.5">
          {contacts.map((c) => {
            const st = VERIFICATION_STATUS_META[c.verificationStatus] || VERIFICATION_STATUS_META.officially_published;
            return (
              <div
                key={c.id}
                className="rounded-2xl bg-white border border-slate-200 p-4 flex flex-col sm:flex-row sm:items-start justify-between gap-3"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className={`px-2 py-0.5 rounded-md text-[10px] font-bold ${st.className}`}>
                      {st.labelEn}
                    </span>
                    <span className="text-[10px] font-bold uppercase text-slate-500">{c.category}</span>
                    {c.isUniversalHelpline && (
                      <span className="text-[10px] font-bold text-red-700 bg-red-50 px-1.5 py-0.5 rounded">Helpline</span>
                    )}
                  </div>
                  <h3 className="text-sm font-extrabold text-slate-900 break-words">{c.name}</h3>
                  <p className="text-xs font-bold text-[#0284D6] tabular-nums">
                    {c.phone} {c.email ? `· ${c.email}` : '· (no verified email)'}
                  </p>
                  <p className="text-[11px] text-slate-600 break-words">{c.address}</p>
                  <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500">
                    <a href={c.sourceUrl} target="_blank" rel="noopener noreferrer" className="text-[#0284D6] hover:underline inline-flex items-center gap-1">
                      <span>{c.sourceName}</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                    <span>· Checked: {c.lastCheckedAt}</span>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => openEdit(c)}
                    className="px-2.5 py-1.5 rounded-lg border border-slate-200 text-[11px] font-bold text-slate-700 inline-flex items-center gap-1 cursor-pointer hover:bg-slate-50"
                  >
                    <Edit3 className="w-3.5 h-3.5" /> Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleQuickStatus(c, 'needs_reverification')}
                    className="px-2.5 py-1.5 rounded-lg border border-amber-200 bg-amber-50 text-[11px] font-bold text-amber-800 cursor-pointer"
                  >
                    Flag Check
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleQuickStatus(c, 'operationally_confirmed')}
                    className="px-2.5 py-1.5 rounded-lg border border-sky-200 bg-sky-50 text-[11px] font-bold text-sky-800 inline-flex items-center gap-1 cursor-pointer"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" /> Confirm
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleQuickStatus(c, 'archived')}
                    className="px-2.5 py-1.5 rounded-lg border border-slate-200 text-[11px] font-bold text-slate-600 inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Archive className="w-3.5 h-3.5" /> Archive
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Citizen Issue Reports */}
      {tab === 'reports' && (
        <div className="space-y-2.5">
          {reports.length === 0 ? (
            <div className="rounded-2xl bg-white border border-slate-200 p-8 text-center text-xs text-slate-500">
              No citizen issue reports found. Unverified reports never modify live contacts automatically.
            </div>
          ) : (
            reports.map((r) => (
              <div key={r.id} className="rounded-2xl bg-white border border-slate-200 p-4 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-xs font-extrabold text-slate-900">{r.contactName}</p>
                    <p className="text-[11px] text-slate-500">
                      {r.issueType} · {r.status} · {new Date(r.createdAt).toLocaleString()}
                    </p>
                  </div>
                  <div className="flex gap-1.5">
                    <button
                      type="button"
                      onClick={() => void handleReviewReport(r, 'resolved')}
                      className="px-2.5 py-1 rounded-lg bg-[#0284D6] text-white text-[11px] font-bold cursor-pointer"
                    >
                      Mark Resolved
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleReviewReport(r, 'dismissed')}
                      className="px-2.5 py-1 rounded-lg bg-slate-100 text-slate-700 text-[11px] font-bold cursor-pointer"
                    >
                      Dismiss
                    </button>
                  </div>
                </div>
                {r.details && <p className="text-xs text-slate-700">{r.details}</p>}
              </div>
            ))
          )}
        </div>
      )}

      {/* Immutable Audit Logs */}
      {tab === 'audit' && (
        <div className="space-y-2">
          {auditLogs.length === 0 ? (
            <div className="rounded-2xl bg-white border border-slate-200 p-8 text-center text-xs text-slate-500">
              No emergency directory audit entries recorded yet.
            </div>
          ) : (
            auditLogs.map((l) => (
              <div key={l.id} className="rounded-xl bg-white border border-slate-200 p-3 text-xs space-y-0.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-slate-900 inline-flex items-center gap-1">
                    <ShieldCheck className="w-3.5 h-3.5 text-[#0284D6]" />
                    {l.summary}
                  </span>
                  <span className="text-[10px] text-slate-500">{new Date(l.createdAt).toLocaleString()}</span>
                </div>
                <p className="text-[11px] text-slate-500">Actor: {l.actorEmail || l.actorUid}</p>
              </div>
            ))
          )}
        </div>
      )}

      {/* Add / Edit Modal */}
      {editing && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4" onClick={() => setEditing(null)}>
          <div
            className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-2xl bg-white p-5 space-y-3 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-extrabold text-slate-900">
                {editing.id ? 'Edit Emergency Contact' : 'Add Emergency Contact'}
              </h3>
              <button type="button" onClick={() => setEditing(null)} className="p-1.5 rounded-lg hover:bg-slate-100 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSave} className="space-y-3 text-xs">
              <div className="grid sm:grid-cols-2 gap-2.5">
                <label className="space-y-1">
                  <span className="font-bold text-slate-700">Institution Name *</span>
                  <input required value={editing.name || ''} onChange={(e) => setEditing({ ...editing, name: e.target.value })} className="w-full border border-slate-300 rounded-lg px-2.5 py-2" />
                </label>
                <label className="space-y-1">
                  <span className="font-bold text-slate-700">Bengali Name</span>
                  <input value={editing.nameBn || ''} onChange={(e) => setEditing({ ...editing, nameBn: e.target.value })} className="w-full border border-slate-300 rounded-lg px-2.5 py-2" />
                </label>
              </div>
              <div className="grid sm:grid-cols-2 gap-2.5">
                <label className="space-y-1">
                  <span className="font-bold text-slate-700">Category *</span>
                  <select
                    value={editing.category || 'police'}
                    onChange={(e) => setEditing({ ...editing, category: e.target.value as EmergencyCategoryId })}
                    className="w-full border border-slate-300 rounded-lg px-2.5 py-2"
                  >
                    {EMERGENCY_CATEGORY_META.map((m) => (
                      <option key={m.id} value={m.id}>{m.labelEn}</option>
                    ))}
                  </select>
                </label>
                <label className="space-y-1">
                  <span className="font-bold text-slate-700">Verification Status *</span>
                  <select
                    value={editing.verificationStatus || 'officially_published'}
                    onChange={(e) => setEditing({ ...editing, verificationStatus: e.target.value as EmergencyVerificationStatus })}
                    className="w-full border border-slate-300 rounded-lg px-2.5 py-2"
                  >
                    {Object.entries(VERIFICATION_STATUS_META).map(([k, v]) => (
                      <option key={k} value={k}>{v.labelEn}</option>
                    ))}
                  </select>
                </label>
              </div>
              <div className="grid sm:grid-cols-2 gap-2.5">
                <label className="space-y-1">
                  <span className="font-bold text-slate-700">Primary Phone *</span>
                  <input required value={editing.phone || ''} onChange={(e) => setEditing({ ...editing, phone: e.target.value })} className="w-full border border-slate-300 rounded-lg px-2.5 py-2" />
                </label>
                <label className="space-y-1">
                  <span className="font-bold text-slate-700">Official Published Email</span>
                  <input type="email" value={editing.email || ''} onChange={(e) => setEditing({ ...editing, email: e.target.value })} className="w-full border border-slate-300 rounded-lg px-2.5 py-2" placeholder="Leave blank if unconfirmed" />
                </label>
              </div>
              <label className="block space-y-1">
                <span className="font-bold text-slate-700">Alternative Numbers (one per line: number | label)</span>
                <textarea rows={2} value={altText} onChange={(e) => setAltText(e.target.value)} className="w-full border border-slate-300 rounded-lg px-2.5 py-2" placeholder="03561-224725 | District Police Control Room" />
              </label>
              <label className="block space-y-1">
                <span className="font-bold text-slate-700">Verified Address *</span>
                <input required value={editing.address || ''} onChange={(e) => setEditing({ ...editing, address: e.target.value })} className="w-full border border-slate-300 rounded-lg px-2.5 py-2" />
              </label>
              <div className="grid sm:grid-cols-2 gap-2.5">
                <label className="space-y-1">
                  <span className="font-bold text-slate-700">Official Source Name *</span>
                  <input required value={editing.sourceName || ''} onChange={(e) => setEditing({ ...editing, sourceName: e.target.value })} className="w-full border border-slate-300 rounded-lg px-2.5 py-2" />
                </label>
                <label className="space-y-1">
                  <span className="font-bold text-slate-700">Official Source URL (https://) *</span>
                  <input required type="url" value={editing.sourceUrl || ''} onChange={(e) => setEditing({ ...editing, sourceUrl: e.target.value })} className="w-full border border-slate-300 rounded-lg px-2.5 py-2" />
                </label>
              </div>
              <div className="grid sm:grid-cols-2 gap-2.5">
                <label className="space-y-1">
                  <span className="font-bold text-slate-700">Operational Hours (when confirmed)</span>
                  <input value={editing.openingHours || ''} onChange={(e) => setEditing({ ...editing, openingHours: e.target.value })} className="w-full border border-slate-300 rounded-lg px-2.5 py-2" />
                </label>
                <label className="flex items-center gap-2 pt-5 font-bold text-slate-700">
                  <input type="checkbox" checked={Boolean(editing.isUniversalHelpline)} onChange={(e) => setEditing({ ...editing, isUniversalHelpline: e.target.checked })} />
                  Universal Helpline
                </label>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setEditing(null)} className="px-4 py-2 rounded-xl bg-slate-100 font-bold text-slate-700 cursor-pointer">Cancel</button>
                <button type="submit" disabled={saving} className="px-4 py-2 rounded-xl bg-[#0284D6] text-white font-bold cursor-pointer disabled:opacity-50">
                  {saving ? 'Saving…' : 'Save & Log Audit'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
