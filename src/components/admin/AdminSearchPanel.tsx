import React, { useState, useEffect, useCallback } from 'react';
import {
  Search,
  Plus,
  Trash2,
  Save,
  RefreshCw,
  CheckCircle2,
  AlertTriangle,
  ArrowUpRight,
  ToggleLeft,
  ToggleRight,
  Loader2,
  Database,
  Sparkles,
  BookOpen,
  Star
} from 'lucide-react';
import apiClient from '../../services/apiClient';
import {
  ALLOWED_SEARCH_VIEWS,
  AdminDestinationOverride,
  AdminSearchConfig,
  AdminSynonymRule,
  UnsuccessfulSearchLog
} from '../../types/universalSearch';
import { CORE_SEARCH_REGISTRY } from '../../data/universalSearchRegistry';

type AdminSearchTab = 'overview' | 'synonyms' | 'shortcuts' | 'misses' | 'overrides';

interface AdminSearchPanelProps {
  adminUser?: any;
}

const EMPTY_CONFIG: AdminSearchConfig = {
  synonymRules: [],
  popularShortcutIds: [],
  disabledEntryIds: [],
  overrides: []
};

export const AdminSearchPanel: React.FC<AdminSearchPanelProps> = () => {
  const [activeTab, setActiveTab] = useState<AdminSearchTab>('overview');
  const [config, setConfig] = useState<AdminSearchConfig>(EMPTY_CONFIG);
  const [misses, setMisses] = useState<UnsuccessfulSearchLog[]>([]);
  const [counts, setCounts] = useState<Record<string, number> | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [rebuilding, setRebuilding] = useState(false);
  const [statusMsg, setStatusMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Add synonym form
  const [synTerm, setSynTerm] = useState('');
  const [synWords, setSynWords] = useState('');
  const [synBn, setSynBn] = useState('');
  const [synRom, setSynRom] = useState('');

  // Add override form
  const [ovQuery, setOvQuery] = useState('');
  const [ovTitle, setOvTitle] = useState('');
  const [ovSubtitle, setOvSubtitle] = useState('Official shortcut');
  const [ovView, setOvView] = useState('government');

  const notify = (type: 'ok' | 'err', text: string) => {
    setStatusMsg({ type, text });
    setTimeout(() => setStatusMsg(null), 3500);
  };

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [cfgRes, missRes] = await Promise.all([
        apiClient.get<{ config: AdminSearchConfig }>('/api/search/config', { skipAuth: true }),
        apiClient.get<{ items: UnsuccessfulSearchLog[] }>('/api/search/admin/misses').catch(() => ({ items: [] }))
      ]);
      if (cfgRes?.config) setConfig({ ...EMPTY_CONFIG, ...cfgRes.config });
      setMisses(Array.isArray(missRes?.items) ? missRes.items : []);
    } catch (err: any) {
      notify('err', err?.message || 'Failed to load search configuration.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleSaveConfig = async (nextConfig: AdminSearchConfig = config) => {
    setSaving(true);
    try {
      const res = await apiClient.post<{ ok: boolean; config: AdminSearchConfig }>(
        '/api/search/admin/config',
        nextConfig
      );
      if (res?.config) setConfig({ ...EMPTY_CONFIG, ...res.config });
      notify('ok', 'Universal Search configuration saved live.');
    } catch (err: any) {
      notify('err', err?.message || 'Could not save search config.');
    } finally {
      setSaving(false);
    }
  };

  const handleRebuildIndex = async () => {
    setRebuilding(true);
    try {
      const res = await apiClient.post<{ ok: boolean; rebuiltAt: string; counts: Record<string, number> }>(
        '/api/search/admin/rebuild-index',
        {}
      );
      if (res?.rebuiltAt) {
        setConfig((prev) => ({ ...prev, lastIndexRebuildAt: res.rebuiltAt }));
      }
      if (res?.counts) setCounts(res.counts);
      notify('ok', 'Live Firestore search index verified & synced.');
    } catch (err: any) {
      notify('err', err?.message || 'Index rebuild failed.');
    } finally {
      setRebuilding(false);
    }
  };

  const handleAddSynonym = () => {
    if (!synTerm.trim()) return;
    const rule: AdminSynonymRule = {
      id: `syn-${Date.now()}`,
      term: synTerm.trim(),
      synonyms: synWords.split(',').map((s) => s.trim()).filter(Boolean),
      bengaliAliases: synBn.split(',').map((s) => s.trim()).filter(Boolean),
      romanizedAliases: synRom.split(',').map((s) => s.trim()).filter(Boolean),
      enabled: true
    };
    const next = { ...config, synonymRules: [rule, ...(config.synonymRules || [])] };
    setConfig(next);
    setSynTerm('');
    setSynWords('');
    setSynBn('');
    setSynRom('');
    void handleSaveConfig(next);
  };

  const handleAddOverride = () => {
    if (!ovQuery.trim() || !ovTitle.trim()) return;
    const ov: AdminDestinationOverride = {
      id: `ov-${Date.now()}`,
      query: ovQuery.trim(),
      title: ovTitle.trim(),
      subtitle: ovSubtitle.trim() || 'Official shortcut',
      view: ALLOWED_SEARCH_VIEWS.has(ovView) ? ovView : 'maps-explorer',
      enabled: true
    };
    const next = { ...config, overrides: [ov, ...(config.overrides || [])] };
    setConfig(next);
    setOvQuery('');
    setOvTitle('');
    void handleSaveConfig(next);
  };

  const handleToggleShortcut = (id: string) => {
    const current = new Set(config.popularShortcutIds || []);
    if (current.has(id)) current.delete(id);
    else if (current.size < 8) current.add(id);
    setConfig({ ...config, popularShortcutIds: Array.from(current) });
  };

  const handleToggleDisabled = (id: string) => {
    const current = new Set(config.disabledEntryIds || []);
    if (current.has(id)) current.delete(id);
    else current.add(id);
    setConfig({ ...config, disabledEntryIds: Array.from(current) });
  };

  const handleDeleteMiss = async (id: string) => {
    try {
      await apiClient.delete(`/api/search/admin/misses/${encodeURIComponent(id)}`);
      setMisses((prev) => prev.filter((m) => m.id !== id));
    } catch (err: any) {
      notify('err', err?.message || 'Unable to remove log entry.');
    }
  };

  const tabs: Array<{ id: AdminSearchTab; label: string; icon: React.ReactNode }> = [
    { id: 'overview', label: 'Overview & Sync', icon: <Database className="w-3.5 h-3.5" /> },
    { id: 'synonyms', label: 'Synonyms & Bengali', icon: <BookOpen className="w-3.5 h-3.5" /> },
    { id: 'shortcuts', label: 'Shortcuts & Visibility', icon: <Star className="w-3.5 h-3.5" /> },
    { id: 'overrides', label: 'Destination Overrides', icon: <ArrowUpRight className="w-3.5 h-3.5" /> },
    { id: 'misses', label: `Unmatched (${misses.length})`, icon: <AlertTriangle className="w-3.5 h-3.5" /> }
  ];

  if (loading) {
    return (
      <div className="p-8 flex items-center justify-center gap-2 text-sm font-bold text-slate-500">
        <Loader2 className="w-4 h-4 animate-spin text-[#007AFF]" />
        <span>Loading Universal Search Management…</span>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {statusMsg && (
        <div
          className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold border ${
            statusMsg.type === 'ok'
              ? 'bg-sky-50 border-sky-200 text-sky-800 dark:bg-sky-950/50 dark:border-sky-800 dark:text-sky-200'
              : 'bg-rose-50 border-rose-200 text-rose-800 dark:bg-rose-950/50 dark:border-rose-800 dark:text-rose-200'
          }`}
        >
          {statusMsg.type === 'ok' ? <CheckCircle2 className="w-4 h-4" /> : <AlertTriangle className="w-4 h-4" />}
          <span>{statusMsg.text}</span>
        </div>
      )}

      {/* Top Actions & Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
          {tabs.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setActiveTab(t.id)}
              className={`shrink-0 px-3 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer ${
                activeTab === t.id
                  ? 'bg-[#007AFF] text-white shadow-xs'
                  : 'bg-white dark:bg-[#0D1A33] border border-slate-200 dark:border-white/10 text-slate-700 dark:text-slate-200 hover:border-[#007AFF]'
              }`}
            >
              {t.icon}
              <span>{t.label}</span>
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleRebuildIndex}
            disabled={rebuilding}
            className="px-3 py-2 rounded-xl text-xs font-bold bg-sky-50 dark:bg-[#13284D] text-[#007AFF] dark:text-sky-300 border border-sky-200 dark:border-sky-800/50 flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${rebuilding ? 'animate-spin' : ''}`} />
            <span>Rebuild Index</span>
          </button>
          <button
            type="button"
            onClick={() => handleSaveConfig()}
            disabled={saving}
            className="px-3.5 py-2 rounded-xl text-xs font-bold bg-[#007AFF] text-white flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
          >
            {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
            <span>Save Changes</span>
          </button>
        </div>
      </div>

      {/* Overview Tab */}
      {activeTab === 'overview' && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {[
            { label: 'Core Services Indexed', value: CORE_SEARCH_REGISTRY.length, icon: <Search className="w-4 h-4 text-[#007AFF]" /> },
            { label: 'Synonym Rules', value: config.synonymRules.length, icon: <BookOpen className="w-4 h-4 text-sky-500" /> },
            { label: 'Destination Overrides', value: config.overrides.length, icon: <Sparkles className="w-4 h-4 text-cyan-500" /> },
            { label: 'Anonymized Unmatched', value: misses.length, icon: <AlertTriangle className="w-4 h-4 text-amber-500" /> }
          ].map((stat) => (
            <div
              key={stat.label}
              className="rounded-2xl bg-white dark:bg-[#0D1A33] border border-slate-200 dark:border-white/10 p-4 space-y-2"
            >
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400">{stat.label}</span>
                {stat.icon}
              </div>
              <p className="text-2xl font-black text-slate-900 dark:text-white">{stat.value}</p>
            </div>
          ))}
          <div className="sm:col-span-2 lg:col-span-4 rounded-2xl bg-white dark:bg-[#0D1A33] border border-slate-200 dark:border-white/10 p-4 space-y-2">
            <div className="flex items-center justify-between">
              <p className="text-xs font-extrabold text-slate-900 dark:text-white">Sync Status</p>
              <span className="text-[11px] font-bold text-sky-600 dark:text-sky-400">
                {config.lastIndexRebuildAt
                  ? `Last rebuilt: ${new Date(config.lastIndexRebuildAt).toLocaleString()}`
                  : 'Dynamic live sync active'}
              </span>
            </div>
            {counts && (
              <div className="flex flex-wrap gap-2 pt-1">
                {Object.entries(counts).map(([k, v]) => (
                  <span
                    key={k}
                    className="px-2.5 py-1 rounded-lg bg-sky-50 dark:bg-[#13284D] text-[11px] font-bold text-slate-700 dark:text-sky-200"
                  >
                    {k}: {v}
                  </span>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Synonyms & Bengali Aliases Tab */}
      {activeTab === 'synonyms' && (
        <div className="space-y-4">
          <div className="rounded-2xl bg-white dark:bg-[#0D1A33] border border-slate-200 dark:border-white/10 p-4 space-y-3">
            <h4 className="text-xs font-extrabold text-slate-900 dark:text-white">Add Synonym / Bengali Alias Rule</h4>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <input
                value={synTerm}
                onChange={(e) => setSynTerm(e.target.value)}
                placeholder="Match term (e.g. mechanic)"
                className="px-3 py-2 rounded-xl text-xs bg-slate-50 dark:bg-[#071126] border border-slate-200 dark:border-white/10 text-slate-900 dark:text-white"
              />
              <input
                value={synWords}
                onChange={(e) => setSynWords(e.target.value)}
                placeholder="English synonyms (comma-separated)"
                className="px-3 py-2 rounded-xl text-xs bg-slate-50 dark:bg-[#071126] border border-slate-200 dark:border-white/10 text-slate-900 dark:text-white"
              />
              <input
                value={synBn}
                onChange={(e) => setSynBn(e.target.value)}
                placeholder="Bengali aliases (e.g. মিস্ত্রি, গ্যারেজ)"
                className="px-3 py-2 rounded-xl text-xs bg-slate-50 dark:bg-[#071126] border border-slate-200 dark:border-white/10 text-slate-900 dark:text-white"
              />
              <input
                value={synRom}
                onChange={(e) => setSynRom(e.target.value)}
                placeholder="Romanized Bengali (e.g. mistri, garage)"
                className="px-3 py-2 rounded-xl text-xs bg-slate-50 dark:bg-[#071126] border border-slate-200 dark:border-white/10 text-slate-900 dark:text-white"
              />
            </div>
            <button
              type="button"
              onClick={handleAddSynonym}
              className="px-3.5 py-2 rounded-xl bg-[#007AFF] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add & Save Rule</span>
            </button>
          </div>

          <div className="space-y-2">
            {config.synonymRules.length === 0 ? (
              <p className="text-xs text-slate-500 px-1">No custom synonym rules yet. Built-in English & Bengali aliases remain active.</p>
            ) : (
              config.synonymRules.map((rule) => (
                <div
                  key={rule.id}
                  className="rounded-xl bg-white dark:bg-[#0D1A33] border border-slate-200 dark:border-white/10 p-3 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0 space-y-0.5">
                    <p className="text-xs font-extrabold text-slate-900 dark:text-white">{rule.term}</p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                      {[...rule.synonyms, ...rule.bengaliAliases, ...rule.romanizedAliases].join(' • ') || 'No aliases'}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() =>
                        setConfig({
                          ...config,
                          synonymRules: config.synonymRules.map((r) =>
                            r.id === rule.id ? { ...r, enabled: !r.enabled } : r
                          )
                        })
                      }
                      className="text-[#007AFF] cursor-pointer"
                    >
                      {rule.enabled ? <ToggleRight className="w-5 h-5" /> : <ToggleLeft className="w-5 h-5 text-slate-400" />}
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setConfig({ ...config, synonymRules: config.synonymRules.filter((r) => r.id !== rule.id) })
                      }
                      className="p-1.5 text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40 rounded-lg cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* Popular Shortcuts & Entry Visibility Tab */}
      {activeTab === 'shortcuts' && (
        <div className="space-y-2">
          <p className="text-xs text-slate-500 dark:text-slate-400 px-1">
            Star up to 8 entries to feature under &ldquo;Explore Services&rdquo;, or toggle visibility to hide an entry from search.
          </p>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
            {CORE_SEARCH_REGISTRY.map((item) => {
              const isShortcut = (config.popularShortcutIds || []).includes(item.id);
              const isDisabled = (config.disabledEntryIds || []).includes(item.id);
              return (
                <div
                  key={item.id}
                  className={`rounded-xl border p-3 flex items-center justify-between gap-2 ${
                    isDisabled
                      ? 'bg-slate-100/70 dark:bg-white/5 border-slate-200 dark:border-white/5 opacity-60'
                      : 'bg-white dark:bg-[#0D1A33] border-slate-200 dark:border-white/10'
                  }`}
                >
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-slate-900 dark:text-white truncate">{item.title}</p>
                    <p className="text-[10px] text-slate-500 truncate">{item.subtitle}</p>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleToggleShortcut(item.id)}
                      className={`p-1.5 rounded-lg cursor-pointer ${
                        isShortcut ? 'text-amber-500 bg-amber-50 dark:bg-amber-950/40' : 'text-slate-400 hover:text-amber-500'
                      }`}
                      title="Feature in Explore Services"
                    >
                      <Star className={`w-4 h-4 ${isShortcut ? 'fill-current' : ''}`} />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleToggleDisabled(item.id)}
                      className="cursor-pointer"
                      title={isDisabled ? 'Enable in search' : 'Disable from search'}
                    >
                      {isDisabled ? (
                        <ToggleLeft className="w-5 h-5 text-slate-400" />
                      ) : (
                        <ToggleRight className="w-5 h-5 text-[#007AFF]" />
                      )}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Destination Overrides Tab */}
      {activeTab === 'overrides' && (
        <div className="space-y-4">
          <div className="rounded-2xl bg-white dark:bg-[#0D1A33] border border-slate-200 dark:border-white/10 p-4 space-y-3">
            <h4 className="text-xs font-extrabold text-slate-900 dark:text-white">Add Search Destination Override</h4>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <input
                value={ovQuery}
                onChange={(e) => setOvQuery(e.target.value)}
                placeholder="Query keyword (e.g. yuva sathi)"
                className="px-3 py-2 rounded-xl text-xs bg-slate-50 dark:bg-[#071126] border border-slate-200 dark:border-white/10 text-slate-900 dark:text-white"
              />
              <input
                value={ovTitle}
                onChange={(e) => setOvTitle(e.target.value)}
                placeholder="Display title"
                className="px-3 py-2 rounded-xl text-xs bg-slate-50 dark:bg-[#071126] border border-slate-200 dark:border-white/10 text-slate-900 dark:text-white"
              />
              <input
                value={ovSubtitle}
                onChange={(e) => setOvSubtitle(e.target.value)}
                placeholder="Subtitle"
                className="px-3 py-2 rounded-xl text-xs bg-slate-50 dark:bg-[#071126] border border-slate-200 dark:border-white/10 text-slate-900 dark:text-white"
              />
              <select
                value={ovView}
                onChange={(e) => setOvView(e.target.value)}
                className="px-3 py-2 rounded-xl text-xs bg-slate-50 dark:bg-[#071126] border border-slate-200 dark:border-white/10 text-slate-900 dark:text-white"
              >
                {Array.from(ALLOWED_SEARCH_VIEWS).map((v) => (
                  <option key={v} value={v}>
                    {v}
                  </option>
                ))}
              </select>
            </div>
            <button
              type="button"
              onClick={handleAddOverride}
              className="px-3.5 py-2 rounded-xl bg-[#007AFF] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Override</span>
            </button>
          </div>

          <div className="space-y-2">
            {config.overrides.map((ov) => (
              <div
                key={ov.id}
                className="rounded-xl bg-white dark:bg-[#0D1A33] border border-slate-200 dark:border-white/10 p-3 flex items-center justify-between gap-2"
              >
                <div>
                  <p className="text-xs font-bold text-slate-900 dark:text-white">
                    &ldquo;{ov.query}&rdquo; → {ov.title}
                  </p>
                  <p className="text-[11px] text-slate-500">
                    {ov.view} • {ov.subtitle}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setConfig({ ...config, overrides: config.overrides.filter((o) => o.id !== ov.id) })}
                  className="p-1.5 text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40 rounded-lg cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Anonymized Unmatched Searches Tab */}
      {activeTab === 'misses' && (
        <div className="space-y-2">
          <p className="text-xs text-slate-500 dark:text-slate-400 px-1">
            Anonymized search terms that returned zero matches (no user IDs or personal data stored).
          </p>
          {misses.length === 0 ? (
            <div className="rounded-2xl bg-white dark:bg-[#0D1A33] border border-slate-200 dark:border-white/10 p-6 text-center text-xs font-semibold text-slate-500">
              No unmatched searches logged yet.
            </div>
          ) : (
            misses.map((m) => (
              <div
                key={m.id}
                className="rounded-xl bg-white dark:bg-[#0D1A33] border border-slate-200 dark:border-white/10 p-3 flex items-center justify-between gap-3"
              >
                <div>
                  <p className="text-xs font-bold text-slate-900 dark:text-white">{m.query}</p>
                  <p className="text-[10px] text-slate-500">
                    {m.count} search{m.count === 1 ? '' : 'es'} • Last: {new Date(m.lastSearchedAt).toLocaleString()}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => handleDeleteMiss(m.id)}
                  className="p-1.5 text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40 rounded-lg cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
};
