import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  XCircle,
  Trash2,
  Edit3,
  Flag,
  Clock,
  MapPin,
  User,
  Plus,
  Search
} from 'lucide-react';
import { collection, deleteDoc, doc, onSnapshot, setDoc, updateDoc } from '../../lib/firestore';
import type { User as FirebaseUser } from 'firebase/auth';
import { db, isFirebaseConfigured } from '../../lib/firebase';
import { LostFoundCategoryConfig, LostFoundFlag, LostFoundItem } from '../../types';
import {
  LOST_FOUND_CATEGORIES,
  formatRelativeReportTime,
  getCategoryMeta,
  getItemPhotos,
  isItemRecovered
} from '../../utils/lostFoundClient';
import { renderLostFoundCategoryIcon } from '../lostFound/categoryIcons';
import { LostFoundReportModal } from '../lostFound/LostFoundReportModal';
import { Button } from '../common/Button';

interface AdminLostFoundPanelProps {
  adminUser: FirebaseUser | null;
}

export const AdminLostFoundPanel: React.FC<AdminLostFoundPanelProps> = ({ adminUser }) => {
  const [tab, setTab] = useState<'reports' | 'flags' | 'categories'>('reports');
  const [reports, setReports] = useState<LostFoundItem[]>([]);
  const [flags, setFlags] = useState<LostFoundFlag[]>([]);
  const [customCategories, setCustomCategories] = useState<LostFoundCategoryConfig[]>([]);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'open' | 'recovered' | 'rejected' | 'flagged'>('all');
  const [editingItem, setEditingItem] = useState<LostFoundItem | null>(null);
  const [expandedHistoryId, setExpandedHistoryId] = useState<string | null>(null);
  const [newCatLabel, setNewCatLabel] = useState('');
  const [newCatLabelBn, setNewCatLabelBn] = useState('');
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const notify = (msg: string) => {
    setToastMsg(msg);
    window.setTimeout(() => setToastMsg(null), 2600);
  };

  useEffect(() => {
    if (!db || !isFirebaseConfigured) return;
    const unsubs = [
      onSnapshot(collection(db, 'lost_found'), (snap) => {
        const list = snap.docs.map((d) => ({ ...(d.data() as any), id: d.id })) as LostFoundItem[];
        list.sort((a, b) => (Date.parse(b.createdAt || '') || 0) - (Date.parse(a.createdAt || '') || 0));
        setReports(list);
      }),
      onSnapshot(
        collection(db, 'lost_found_flags'),
        (snap) => {
          const list = snap.docs.map((d) => ({ ...(d.data() as any), id: d.id })) as LostFoundFlag[];
          list.sort((a, b) => (Date.parse(b.createdAt || '') || 0) - (Date.parse(a.createdAt || '') || 0));
          setFlags(list);
        },
        () => {}
      ),
      onSnapshot(
        collection(db, 'lost_found_categories'),
        (snap) => {
          const list = snap.docs.map((d) => ({ ...(d.data() as any), id: d.id })) as LostFoundCategoryConfig[];
          list.sort((a, b) => (a.order ?? 99) - (b.order ?? 99));
          setCustomCategories(list);
        },
        () => {}
      )
    ];
    return () => unsubs.forEach((u) => u());
  }, []);

  const stats = useMemo(() => {
    const lostOpen = reports.filter((r) => r.type === 'Lost' && !isItemRecovered(r) && r.status !== 'Rejected').length;
    const foundOpen = reports.filter((r) => r.type === 'Found' && !isItemRecovered(r) && r.status !== 'Rejected').length;
    const recovered = reports.filter((r) => isItemRecovered(r)).length;
    const openFlags = flags.filter((f) => f.status === 'open').length;
    return { total: reports.length, lostOpen, foundOpen, recovered, openFlags };
  }, [reports, flags]);

  const filteredReports = useMemo(() => {
    const q = search.trim().toLowerCase();
    return reports.filter((r) => {
      if (statusFilter === 'open' && (isItemRecovered(r) || r.status === 'Rejected')) return false;
      if (statusFilter === 'recovered' && !isItemRecovered(r)) return false;
      if (statusFilter === 'rejected' && r.status !== 'Rejected' && r.moderationStatus !== 'rejected') return false;
      if (statusFilter === 'flagged' && !flags.some((f) => f.reportId === r.id && f.status === 'open')) return false;
      if (q) {
        const hay = `${r.title} ${r.ownerName || ''} ${r.ownerEmail || ''} ${r.locality || ''} ${r.location}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [reports, flags, search, statusFilter]);

  const updateReportStatus = async (
    item: LostFoundItem,
    patch: Partial<LostFoundItem>,
    historyStatus: string,
    note: string
  ) => {
    if (!db) return;
    const nowIso = new Date().toISOString();
    await updateDoc(doc(db, 'lost_found', item.id), {
      ...patch,
      updatedAt: nowIso,
      statusHistory: [
        ...(item.statusHistory || []),
        {
          status: historyStatus,
          note,
          at: nowIso,
          by: adminUser?.email || 'Admin'
        }
      ]
    });
    notify(`${historyStatus}: ${item.title}`);
  };

  const handleDeleteReport = async (item: LostFoundItem) => {
    if (!db) return;
    await deleteDoc(doc(db, 'lost_found', item.id));
    notify(`Deleted "${item.title}"`);
  };

  const handleFlagAction = async (flag: LostFoundFlag, status: LostFoundFlag['status']) => {
    if (!db) return;
    await updateDoc(doc(db, 'lost_found_flags', flag.id), { status });
    notify(`Flag marked ${status.replace('_', ' ')}`);
  };

  const handleAddCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!db || !newCatLabel.trim()) return;
    const id = newCatLabel.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-');
    await setDoc(doc(db, 'lost_found_categories', id), {
      id,
      name: newCatLabel.trim(),
      label: newCatLabel.trim(),
      labelBn: newCatLabelBn.trim() || newCatLabel.trim(),
      enabled: true,
      order: customCategories.length + 1
    });
    setNewCatLabel('');
    setNewCatLabelBn('');
    notify('Category added');
  };

  const handleToggleCategory = async (cat: LostFoundCategoryConfig) => {
    if (!db) return;
    await updateDoc(doc(db, 'lost_found_categories', cat.id), { enabled: !cat.enabled });
    notify(`${cat.label} ${cat.enabled ? 'disabled' : 'enabled'}`);
  };

  return (
    <div className="space-y-5">
      {toastMsg && (
        <div className="rounded-xl bg-sky-50 border border-sky-200 px-4 py-2 text-xs font-semibold text-sky-900">
          {toastMsg}
        </div>
      )}

      {/* Real-Time Statistics */}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
        {[
          { label: 'Total Reports', value: stats.total, accent: 'text-slate-900' },
          { label: 'Lost (Open)', value: stats.lostOpen, accent: 'text-rose-600' },
          { label: 'Found (Open)', value: stats.foundOpen, accent: 'text-[#007AFF]' },
          { label: 'Recovered', value: stats.recovered, accent: 'text-teal-600' },
          { label: 'Open Flags', value: stats.openFlags, accent: 'text-amber-600' }
        ].map((s) => (
          <div key={s.label} className="rounded-2xl bg-white border border-sky-100 p-4 shadow-2xs">
            <p className="text-[11px] font-semibold text-slate-500">{s.label}</p>
            <p className={`text-2xl font-extrabold tabular-nums mt-1 ${s.accent}`}>{s.value}</p>
          </div>
        ))}
      </div>

      {/* Sub-tabs */}
      <div className="flex items-center gap-2 border-b border-slate-200 pb-2">
        {[
          { id: 'reports', label: `All Reports (${reports.length})` },
          { id: 'flags', label: `Flagged & Scams (${stats.openFlags})` },
          { id: 'categories', label: 'Categories' }
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id as any)}
            className={`px-3.5 py-2 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
              tab === t.id ? 'bg-[#007AFF] text-white' : 'text-slate-600 hover:bg-sky-50'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'reports' && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row gap-2.5">
            <div className="flex-1 flex items-center gap-2 h-10 px-3 rounded-xl bg-white border border-slate-200">
              <Search className="w-4 h-4 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search title, publisher email, locality..."
                className="flex-1 text-xs outline-none bg-transparent"
              />
            </div>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as any)}
              className="h-10 px-3 rounded-xl bg-white border border-slate-200 text-xs font-medium"
            >
              <option value="all">All Statuses</option>
              <option value="open">Open</option>
              <option value="recovered">Recovered</option>
              <option value="rejected">Rejected</option>
              <option value="flagged">Flagged Scams</option>
            </select>
          </div>

          {filteredReports.length === 0 ? (
            <div className="rounded-2xl bg-white border border-slate-200 p-8 text-center text-xs text-slate-500">
              No Lost & Found reports match the current filter.
            </div>
          ) : (
            <div className="space-y-3">
              {filteredReports.map((item) => {
                const photos = getItemPhotos(item);
                const catMeta = getCategoryMeta(item.category);
                const recovered = isItemRecovered(item);
                const flagCount = flags.filter((f) => f.reportId === item.id && f.status === 'open').length;

                return (
                  <div
                    key={item.id}
                    className="rounded-2xl bg-white border border-slate-200 p-4 space-y-3"
                  >
                    <div className="flex items-start gap-3.5">
                      {photos.length > 0 ? (
                        <img
                          src={photos[0]}
                          alt={item.title}
                          loading="lazy"
                          referrerPolicy="no-referrer"
                          className="w-16 h-16 rounded-xl object-cover border border-slate-200 shrink-0"
                        />
                      ) : (
                        <div className={`w-16 h-16 rounded-xl flex items-center justify-center shrink-0 ${catMeta.iconBgClass} ${catMeta.iconClass}`}>
                          {renderLostFoundCategoryIcon(item.category, 'w-6 h-6')}
                        </div>
                      )}

                      <div className="flex-1 min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                          <span className={item.type === 'Lost' ? 'text-rose-600 font-semibold' : 'text-[#007AFF] font-semibold'}>
                            {item.type}
                          </span>
                          <span>·</span>
                          <span>{catMeta.label}</span>
                          <span>·</span>
                          <span className="font-semibold text-slate-700">{item.status}</span>
                          {flagCount > 0 && (
                            <>
                              <span>·</span>
                              <span className="text-amber-600 font-semibold flex items-center gap-1">
                                <Flag className="w-3 h-3" /> {flagCount} flag
                              </span>
                            </>
                          )}
                        </div>
                        <h4 className="text-sm font-bold text-slate-900 truncate">{item.title}</h4>
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-500">
                          <span className="flex items-center gap-1">
                            <MapPin className="w-3 h-3" /> {item.locality || item.location}
                          </span>
                          <span className="flex items-center gap-1">
                            <Clock className="w-3 h-3" /> {formatRelativeReportTime(item)}
                          </span>
                          <span className="flex items-center gap-1">
                            <User className="w-3 h-3" /> {item.ownerName || 'Resident'} ({item.ownerEmail || item.ownerUid || 'unknown'})
                          </span>
                        </div>
                      </div>
                    </div>

                    {photos.length > 1 && (
                      <div className="flex gap-2 overflow-x-auto pb-1">
                        {photos.map((url) => (
                          <img
                            key={url}
                            src={url}
                            alt={item.title}
                            loading="lazy"
                            referrerPolicy="no-referrer"
                            className="w-14 h-14 rounded-lg object-cover border border-slate-200 shrink-0"
                          />
                        ))}
                      </div>
                    )}

                    <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100">
                      {item.status !== 'Open' && !recovered && (
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() =>
                            void updateReportStatus(
                              item,
                              { status: 'Open', moderationStatus: 'approved' },
                              'Approved',
                              'Approved by admin'
                            )
                          }
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" /> Approve
                        </Button>
                      )}
                      {!recovered && (
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() =>
                            void updateReportStatus(
                              item,
                              { status: 'Recovered', recoveredAt: new Date().toISOString() },
                              'Recovered',
                              'Verified recovered by admin'
                            )
                          }
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" /> Mark Recovered
                        </Button>
                      )}
                      {item.status !== 'Rejected' && (
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() =>
                            void updateReportStatus(
                              item,
                              { status: 'Rejected', moderationStatus: 'rejected' },
                              'Rejected',
                              'Rejected by admin moderation'
                            )
                          }
                        >
                          <XCircle className="w-3.5 h-3.5" /> Reject
                        </Button>
                      )}
                      <Button variant="outline" size="sm" onClick={() => setEditingItem(item)}>
                        <Edit3 className="w-3.5 h-3.5" /> Edit
                      </Button>
                      <Button variant="emergency" size="sm" onClick={() => void handleDeleteReport(item)}>
                        <Trash2 className="w-3.5 h-3.5" /> Delete
                      </Button>
                      <button
                        type="button"
                        onClick={() => setExpandedHistoryId(expandedHistoryId === item.id ? null : item.id)}
                        className="ml-auto text-xs font-medium text-[#007AFF] hover:underline cursor-pointer"
                      >
                        {expandedHistoryId === item.id ? 'Hide History' : 'Status History'}
                      </button>
                    </div>

                    {expandedHistoryId === item.id && (
                      <div className="rounded-xl bg-sky-50/60 border border-sky-100 p-3 space-y-1.5 text-[11px] text-slate-600">
                        {(item.statusHistory && item.statusHistory.length > 0
                          ? item.statusHistory
                          : [{ status: 'Reported', note: 'Initial report', at: item.createdAt || item.date }]
                        ).map((h, i) => (
                          <div key={i} className="flex items-center justify-between gap-2">
                            <span>
                              <strong className="text-slate-800">{h.status}</strong> — {h.note || 'Updated'}{' '}
                              {h.by ? `(${h.by})` : ''}
                            </span>
                            <span className="text-slate-400 shrink-0">
                              {h.at && !Number.isNaN(Date.parse(h.at))
                                ? new Date(h.at).toLocaleString('en-IN')
                                : h.at}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {tab === 'flags' && (
        <div className="space-y-3">
          {flags.length === 0 ? (
            <div className="rounded-2xl bg-white border border-slate-200 p-8 text-center text-xs text-slate-500">
              No suspicious listing flags reported.
            </div>
          ) : (
            flags.map((flag) => (
              <div key={flag.id} className="rounded-2xl bg-white border border-slate-200 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="space-y-1 min-w-0">
                  <p className="text-sm font-bold text-slate-900 truncate">{flag.reportTitle || flag.reportId}</p>
                  <p className="text-xs text-slate-600">{flag.reason}</p>
                  <p className="text-[11px] text-slate-400">
                    Reported by {flag.reporterName || flag.reporterUid} · Status: {flag.status}
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <Button variant="outline" size="sm" onClick={() => void handleFlagAction(flag, 'dismissed')}>
                    Dismiss
                  </Button>
                  <Button variant="emergency" size="sm" onClick={() => void handleFlagAction(flag, 'action_taken')}>
                    Mark Action Taken
                  </Button>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {tab === 'categories' && (
        <div className="space-y-4">
          <form onSubmit={handleAddCategory} className="rounded-2xl bg-white border border-slate-200 p-4 flex flex-col sm:flex-row gap-2.5">
            <input
              type="text"
              value={newCatLabel}
              onChange={(e) => setNewCatLabel(e.target.value)}
              placeholder="New category name (English)"
              className="flex-1 h-10 px-3 rounded-xl border border-slate-200 text-xs outline-none focus:border-[#007AFF]"
            />
            <input
              type="text"
              value={newCatLabelBn}
              onChange={(e) => setNewCatLabelBn(e.target.value)}
              placeholder="Bengali label (optional)"
              className="flex-1 h-10 px-3 rounded-xl border border-slate-200 text-xs outline-none focus:border-[#007AFF]"
            />
            <Button type="submit" variant="primary" size="sm">
              <Plus className="w-4 h-4" /> Add Category
            </Button>
          </form>

          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
            {LOST_FOUND_CATEGORIES.map((c) => (
              <div key={c.id} className="rounded-xl bg-white border border-slate-200 p-3 flex items-center gap-2">
                <div className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${c.iconBgClass} ${c.iconClass}`}>
                  {renderLostFoundCategoryIcon(c.id, 'w-4 h-4')}
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-slate-800 truncate">{c.label}</p>
                  <p className="text-[10px] text-slate-400">Built-in</p>
                </div>
              </div>
            ))}
            {customCategories.map((c) => (
              <div key={c.id} className="rounded-xl bg-sky-50/60 border border-sky-200 p-3 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-slate-800 truncate">{c.label}</p>
                  <p className="text-[10px] text-slate-500">{c.enabled ? 'Enabled' : 'Disabled'}</p>
                </div>
                <button
                  type="button"
                  onClick={() => void handleToggleCategory(c)}
                  className="text-[11px] font-semibold text-[#007AFF] hover:underline cursor-pointer"
                >
                  {c.enabled ? 'Disable' : 'Enable'}
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      <LostFoundReportModal
        isOpen={Boolean(editingItem)}
        initialType={editingItem?.type || 'Lost'}
        editingItem={editingItem}
        existingItems={reports}
        isAdminEdit
        onClose={() => setEditingItem(null)}
        onSaved={() => notify('Report updated by admin')}
      />
    </div>
  );
};
