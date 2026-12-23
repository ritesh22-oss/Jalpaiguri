import React, { useCallback, useEffect, useMemo, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  Activity,
  BarChart3,
  Bell,
  CheckCircle2,
  Eye,
  Globe,
  Image as ImageIcon,
  Layers,
  Loader2,
  RefreshCw,
  Save,
  ShieldAlert,
  ShieldCheck,
  Sliders,
  Sparkles,
  ToggleLeft,
  ToggleRight
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { VERIFIED_JALPAIGURI_BANKS_AND_ATMS } from '../../data/banksData';
import { EDUCATIONAL_INSTITUTIONS } from '../../data/educationData';
import { VERIFIED_ENHANCED_SCHEMES } from '../../data/governmentSchemesData';
import { CORRIDORS } from '../../data/transportData';
import { apiUrl } from '../../lib/apiUrl';
import {
  ALL_DISCOVER_CATEGORIES,
  CATEGORY_LABELS,
  DEFAULT_DISCOVER_CONFIG,
  DEFAULT_NOTIFICATION_POLICY,
  DiscoverCategoryId,
  DiscoverConfig,
  DiscoverLanguage,
  DiscoverMetricsMap,
  DiscoverSystemHealth,
  DiscoverWeights
} from '../../types/discover';
import {
  buildDiscoverCandidates,
  createEmptyDiscoverProfile,
  normalizeWeights,
  rankDiscoverRecommendations,
  resolveEffectiveRatios
} from '../../utils/smartDiscoverEngine';

interface AdminSmartDiscoverPanelProps {
  adminUser: User | null;
}

const WEIGHT_FIELDS: Array<{ key: keyof DiscoverWeights; label: string; hint: string }> = [
  { key: 'interest', label: 'Behavioural Relevance', hint: 'Default 30% — adaptive non-sensitive interactions with decay' },
  { key: 'geo', label: 'Geographic Relevance', hint: 'Default 25% — Haversine proximity and locality matching' },
  { key: 'context', label: 'Context & IST Time', hint: 'Default 15% — morning / afternoon / evening relevance (Asia/Kolkata)' },
  { key: 'quality', label: 'Listing Freshness & Quality', hint: 'Default 15% — active verified listings and recency' },
  { key: 'discovery', label: 'Discovery & Diversity', hint: 'Default 10% — exposure for unexplored MYJPG sections' },
  { key: 'popularity', label: 'Aggregate Popularity', hint: 'Default 5% — anonymized overall clicks and CTR' }
];

const INITIAL_HEALTH: DiscoverSystemHealth = {
  geminiStatus: 'disabled',
  fallbackCount: 0,
  geminiGeneratedCount: 0,
  pushConfigured: false,
  storageMode: 'firestore'
};

export const AdminSmartDiscoverPanel: React.FC<AdminSmartDiscoverPanelProps> = ({ adminUser }) => {
  const { restaurants, shops, workers, jobs, rentals } = useApp();

  const [config, setConfig] = useState<DiscoverConfig>(DEFAULT_DISCOVER_CONFIG);
  const [metrics, setMetrics] = useState<DiscoverMetricsMap>({});
  const [health, setHealth] = useState<DiscoverSystemHealth>(INITIAL_HEALTH);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [togglingKill, setTogglingKill] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [selectedRelCat, setSelectedRelCat] = useState<DiscoverCategoryId>('dining');
  const [previewLang, setPreviewLang] = useState<DiscoverLanguage>('en');

  const fetchOverview = useCallback(async () => {
    if (!adminUser) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setFeedback(null);
    try {
      const token = await adminUser.getIdToken();
      const res = await fetch(apiUrl('/api/discover/admin/overview'), {
        headers: { Authorization: `Bearer ${token}` }
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data?.error || 'Failed to load Smart Discover configuration.');
      }
      setConfig({
        ...DEFAULT_DISCOVER_CONFIG,
        ...(data.config || {}),
        weights: { ...DEFAULT_DISCOVER_CONFIG.weights, ...(data.config?.weights || {}) },
        notificationPolicy: {
          ...DEFAULT_NOTIFICATION_POLICY,
          ...(data.config?.notificationPolicy || {})
        },
        approvedSources: {
          ...DEFAULT_DISCOVER_CONFIG.approvedSources,
          ...(data.config?.approvedSources || {})
        },
        safetyRules: {
          ...DEFAULT_DISCOVER_CONFIG.safetyRules,
          ...(data.config?.safetyRules || {})
        }
      });
      setMetrics(data.metrics || {});
      setHealth({
        ...INITIAL_HEALTH,
        ...(data.health || {}),
        storageMode: data.storageMode === 'memory' ? 'memory' : 'firestore'
      });
    } catch (err: any) {
      setFeedback({ type: 'err', text: err?.message || 'Unable to reach Smart Discover API.' });
    } finally {
      setLoading(false);
    }
  }, [adminUser]);

  useEffect(() => {
    void fetchOverview();
  }, [fetchOverview]);

  const normalizedWeights = useMemo(() => normalizeWeights(config.weights), [config.weights]);
  const ratioState = useMemo(() => resolveEffectiveRatios(config, metrics), [config, metrics]);

  const handleSave = async () => {
    if (!adminUser) return;
    setSaving(true);
    setFeedback(null);
    try {
      const token = await adminUser.getIdToken();
      const payload: DiscoverConfig = {
        ...config,
        weights: normalizedWeights
      };
      const res = await fetch(apiUrl('/api/discover/admin/config'), {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({ config: payload })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data?.error || 'Failed to save configuration.');
      }
      if (data.config) {
        setConfig({
          ...DEFAULT_DISCOVER_CONFIG,
          ...data.config,
          notificationPolicy: {
            ...DEFAULT_NOTIFICATION_POLICY,
            ...(data.config.notificationPolicy || {})
          },
          approvedSources: {
            ...DEFAULT_DISCOVER_CONFIG.approvedSources,
            ...(data.config.approvedSources || {})
          },
          safetyRules: {
            ...DEFAULT_DISCOVER_CONFIG.safetyRules,
            ...(data.config.safetyRules || {})
          }
        });
      }
      if (data.health) setHealth((prev) => ({ ...prev, ...data.health }));
      setFeedback({ type: 'ok', text: 'Smart Discover 2.0 settings saved.' });
    } catch (err: any) {
      setFeedback({ type: 'err', text: err?.message || 'Failed to save settings.' });
    } finally {
      setSaving(false);
    }
  };

  const handleToggleKillSwitch = async () => {
    if (!adminUser || togglingKill) return;
    setTogglingKill(true);
    setFeedback(null);
    const nextKill = !config.killSwitch;
    try {
      const token = await adminUser.getIdToken();
      const res = await fetch(apiUrl('/api/discover/admin/kill-switch'), {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({ killSwitch: nextKill })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data?.error || 'Failed to toggle emergency kill switch.');
      }
      if (data.config) setConfig((prev) => ({ ...prev, killSwitch: Boolean(data.config.killSwitch) }));
      if (data.health) setHealth((prev) => ({ ...prev, ...data.health }));
      setFeedback({
        type: nextKill ? 'err' : 'ok',
        text: nextKill
          ? 'Kill switch ACTIVATED — personalized recommendations & push delivery are paused.'
          : 'Kill switch deactivated — Smart Discover is active again.'
      });
    } catch (err: any) {
      setFeedback({ type: 'err', text: err?.message || 'Failed to update kill switch.' });
    } finally {
      setTogglingKill(false);
    }
  };

  const toggleCategory = (cat: DiscoverCategoryId) => {
    setConfig((prev) => {
      const exists = prev.enabledCategories.includes(cat);
      const next = exists
        ? prev.enabledCategories.filter((c) => c !== cat)
        : [...prev.enabledCategories, cat];
      return {
        ...prev,
        enabledCategories: next.length > 0 ? next : [cat]
      };
    });
  };

  const toggleRelationship = (source: DiscoverCategoryId, target: DiscoverCategoryId) => {
    if (source === target) return;
    setConfig((prev) => {
      const current = prev.categoryRelationships[source] || [];
      const exists = current.includes(target);
      const nextList = exists
        ? current.filter((t) => t !== target)
        : [...current, target].slice(0, 5);
      return {
        ...prev,
        categoryRelationships: {
          ...prev.categoryRelationships,
          [source]: nextList
        }
      };
    });
  };

  const livePreview = useMemo(() => {
    const previewConfig: DiscoverConfig = {
      ...config,
      killSwitch: false,
      weights: normalizedWeights
    };
    const candidates = buildDiscoverCandidates(
      {
        restaurants,
        shops,
        workers,
        jobs,
        rentals,
        banks: VERIFIED_JALPAIGURI_BANKS_AND_ATMS,
        education: EDUCATIONAL_INSTITUTIONS,
        corridors: CORRIDORS,
        schemes: VERIFIED_ENHANCED_SCHEMES,
        userLocation: { lat: 26.521, lng: 88.719, locality: 'Jalpaiguri' }
      },
      previewConfig
    );
    return rankDiscoverRecommendations({
      candidates,
      profile: createEmptyDiscoverProfile(true, { languagePreference: previewLang }),
      config: previewConfig,
      metrics,
      userLocality: 'Jalpaiguri',
      appIsBengali: previewLang === 'bn'
    }).slice(0, 4);
  }, [config, normalizedWeights, metrics, previewLang, restaurants, shops, workers, jobs, rentals]);

  const metricTotals = useMemo(() => {
    let impressions = 0;
    let clicks = 0;
    let dismissals = 0;
    let notInterested = 0;
    let notificationsSent = 0;
    let notificationsOpened = 0;
    let deliveryFailures = 0;
    let errors = 0;
    for (const m of Object.values(metrics)) {
      if (!m) continue;
      impressions += m.impressions || 0;
      clicks += m.clicks || 0;
      dismissals += m.dismissals || 0;
      notInterested += m.notInterested || 0;
      notificationsSent += m.notificationsSent || 0;
      notificationsOpened += m.notificationsOpened || 0;
      deliveryFailures += m.deliveryFailures || 0;
      errors += m.errors || 0;
    }
    const ctr = impressions > 0 ? ((clicks / impressions) * 100).toFixed(1) : '0.0';
    const openRate =
      notificationsSent > 0 ? ((notificationsOpened / notificationsSent) * 100).toFixed(1) : '0.0';
    return {
      impressions,
      clicks,
      dismissals,
      notInterested,
      notificationsSent,
      notificationsOpened,
      deliveryFailures,
      errors,
      ctr,
      openRate
    };
  }, [metrics]);

  if (loading) {
    return (
      <div className="flex items-center justify-center py-16 gap-2 text-sm font-semibold text-slate-500">
        <Loader2 className="w-5 h-5 animate-spin text-[#0284C7]" />
        <span>Loading Smart Discover 2.0 controls…</span>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-sky-200 bg-gradient-to-r from-sky-50 to-cyan-50 p-4">
        <div className="space-y-0.5">
          <div className="flex flex-wrap items-center gap-2">
            <Sparkles className="w-5 h-5 text-[#0284C7]" />
            <h3 className="text-base font-extrabold text-slate-900">Smart Discover 2.0</h3>
            <span className="rounded-lg bg-white px-2 py-0.5 text-[11px] font-bold text-[#0284C7] border border-sky-200">
              {health.storageMode === 'firestore' ? 'Firestore Sync' : 'Session Memory'}
            </span>
          </div>
          <p className="text-xs text-slate-600">
            Configure ranking weights, exploration split, multilingual copy, push frequency, and kill switch. Individual user profiles and FCM tokens are never exposed here.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={togglingKill}
            onClick={() => void handleToggleKillSwitch()}
            className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-bold border transition-colors cursor-pointer disabled:opacity-60 ${
              config.killSwitch
                ? 'bg-rose-600 text-white border-rose-700'
                : 'bg-white text-rose-700 border-rose-200 hover:bg-rose-50'
            }`}
          >
            <ShieldAlert className="w-4 h-4" />
            <span>{config.killSwitch ? 'Kill Switch ON' : 'Kill Switch'}</span>
          </button>

          <button
            type="button"
            onClick={() => setConfig((prev) => ({ ...prev, enabled: !prev.enabled }))}
            className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-bold border transition-colors cursor-pointer ${
              config.enabled
                ? 'bg-sky-600 text-white border-sky-600'
                : 'bg-white text-slate-600 border-slate-300'
            }`}
          >
            {config.enabled ? <ToggleRight className="w-4 h-4" /> : <ToggleLeft className="w-4 h-4" />}
            <span>{config.enabled ? 'Enabled' : 'Disabled'}</span>
          </button>

          <button
            type="button"
            onClick={() => void fetchOverview()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Refresh</span>
          </button>

          <button
            type="button"
            onClick={() => void handleSave()}
            disabled={saving}
            className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#0284C7] to-[#06B6D4] px-4 py-2 text-xs font-bold text-white shadow-xs hover:opacity-95 disabled:opacity-60 cursor-pointer"
          >
            {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
            <span>Save Changes</span>
          </button>
        </div>
      </div>

      {feedback && (
        <div
          role="status"
          className={`rounded-xl px-3.5 py-2.5 text-xs font-bold flex items-center gap-2 border ${
            feedback.type === 'ok'
              ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
              : 'bg-rose-50 text-rose-800 border-rose-200'
          }`}
        >
          {feedback.type === 'ok' && <CheckCircle2 className="w-4 h-4" />}
          <span>{feedback.text}</span>
        </div>
      )}

      {/* Aggregate KPI strip */}
      <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-6 gap-3">
        {[
          { label: 'Impressions', value: metricTotals.impressions.toLocaleString() },
          { label: 'Clicks / CTR', value: `${metricTotals.clicks} (${metricTotals.ctr}%)` },
          { label: 'Not Interested', value: metricTotals.notInterested.toLocaleString() },
          { label: 'Push Sent', value: metricTotals.notificationsSent.toLocaleString() },
          { label: 'Push Open Rate', value: `${metricTotals.openRate}%` },
          { label: 'Delivery Failures', value: metricTotals.deliveryFailures.toLocaleString() }
        ].map((kpi) => (
          <div key={kpi.label} className="rounded-xl border border-[#E8E4DA] bg-white p-3">
            <p className="text-[11px] font-semibold text-slate-500">{kpi.label}</p>
            <p className="text-lg font-extrabold text-slate-900 mt-0.5 tabular-nums">{kpi.value}</p>
          </div>
        ))}
      </div>

      {/* System Health Row */}
      <div className="rounded-2xl border border-[#E8E4DA] bg-white p-4 space-y-3">
        <h4 className="text-sm font-extrabold text-slate-900 flex items-center gap-1.5">
          <Activity className="w-4 h-4 text-[#0284C7]" />
          <span>System Health & Readiness</span>
        </h4>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-xs">
          <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 space-y-0.5">
            <p className="text-[10px] font-bold uppercase text-slate-500">Gemini Copy Layer</p>
            <p className="font-extrabold text-slate-900 capitalize">{health.geminiStatus.replace('_', ' ')}</p>
            <p className="text-[10px] text-slate-500">
              {health.geminiGeneratedCount} generated · {health.fallbackCount} fallback
            </p>
          </div>
          <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 space-y-0.5">
            <p className="text-[10px] font-bold uppercase text-slate-500">FCM Push Backend</p>
            <p className="font-extrabold text-slate-900">
              {health.pushConfigured ? 'Ready (Firestore)' : 'Fallback Memory'}
            </p>
            <p className="text-[10px] text-slate-500">
              {health.lastEvaluatorRunAt
                ? `Last run: ${new Date(health.lastEvaluatorRunAt).toLocaleTimeString()}`
                : 'Not yet triggered'}
            </p>
          </div>
          <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 space-y-0.5">
            <p className="text-[10px] font-bold uppercase text-slate-500">Adaptive Bandit</p>
            <p className="font-extrabold text-slate-900">
              {ratioState.banditActive ? 'Active (Adjusted)' : 'Collecting Samples'}
            </p>
            <p className="text-[10px] text-slate-500">
              Threshold: {config.minBanditFeedbackSamples} feedback events
            </p>
          </div>
          <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 space-y-0.5">
            <p className="text-[10px] font-bold uppercase text-slate-500">Effective Slot Mix</p>
            <p className="font-extrabold text-[#0284C7]">
              {Math.round(ratioState.established * 100)} / {Math.round(ratioState.related * 100)} / {Math.round(ratioState.exploration * 100)}
            </p>
            <p className="text-[10px] text-slate-500">Established / Related / Explore</p>
          </div>
        </div>
        {health.lastGeminiError && (
          <p className="text-[11px] text-amber-700 bg-amber-50 border border-amber-200 rounded-xl px-3 py-2">
            Latest AI copy note: {health.lastGeminiError}
          </p>
        )}
      </div>

      {/* Ranking weights & Balance/Language */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="rounded-2xl border border-[#E8E4DA] bg-white p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h4 className="text-sm font-extrabold text-slate-900 flex items-center gap-1.5">
              <Sliders className="w-4 h-4 text-[#0284C7]" />
              <span>Ranking Weights (Auto-normalized)</span>
            </h4>
            <span className="text-[11px] font-bold text-slate-500">Sum = 100%</span>
          </div>

          <div className="space-y-3">
            {WEIGHT_FIELDS.map(({ key, label, hint }) => {
              const pct = Math.round(normalizedWeights[key] * 100);
              return (
                <div key={key} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-bold text-slate-800">{label}</span>
                    <span className="font-extrabold text-[#0284C7]">{pct}%</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    step={5}
                    value={Math.round(config.weights[key] * 100)}
                    onChange={(e) =>
                      setConfig((prev) => ({
                        ...prev,
                        weights: {
                          ...prev.weights,
                          [key]: Number(e.target.value) / 100
                        }
                      }))
                    }
                    className="w-full accent-[#0284C7] cursor-pointer"
                  />
                  <p className="text-[10px] text-slate-500">{hint}</p>
                </div>
              );
            })}
          </div>
        </div>

        <div className="rounded-2xl border border-[#E8E4DA] bg-white p-4 space-y-4">
          <h4 className="text-sm font-extrabold text-slate-900 flex items-center gap-1.5">
            <Layers className="w-4 h-4 text-[#0284C7]" />
            <span>Slot Balance, Language & AI Copy</span>
          </h4>

          <div className="space-y-2.5">
            <label className="block space-y-1 text-xs font-bold text-slate-700">
              <div className="flex justify-between">
                <span>Established Interests</span>
                <span className="text-[#0284C7]">{Math.round(config.establishedRatio * 100)}%</span>
              </div>
              <input
                type="range"
                min={30}
                max={85}
                step={5}
                value={Math.round(config.establishedRatio * 100)}
                onChange={(e) =>
                  setConfig((prev) => ({ ...prev, establishedRatio: Number(e.target.value) / 100 }))
                }
                className="w-full accent-[#0284C7] cursor-pointer"
              />
            </label>
            <label className="block space-y-1 text-xs font-bold text-slate-700">
              <div className="flex justify-between">
                <span>Related Discovery</span>
                <span className="text-[#0284C7]">{Math.round(config.relatedRatio * 100)}%</span>
              </div>
              <input
                type="range"
                min={5}
                max={50}
                step={5}
                value={Math.round(config.relatedRatio * 100)}
                onChange={(e) =>
                  setConfig((prev) => ({ ...prev, relatedRatio: Number(e.target.value) / 100 }))
                }
                className="w-full accent-[#0284C7] cursor-pointer"
              />
            </label>
            <label className="block space-y-1 text-xs font-bold text-slate-700">
              <div className="flex justify-between">
                <span>Fresh Exploration</span>
                <span className="text-[#0284C7]">{Math.round(config.explorationRatio * 100)}%</span>
              </div>
              <input
                type="range"
                min={5}
                max={40}
                step={5}
                value={Math.round(config.explorationRatio * 100)}
                onChange={(e) =>
                  setConfig((prev) => ({ ...prev, explorationRatio: Number(e.target.value) / 100 }))
                }
                className="w-full accent-[#0284C7] cursor-pointer"
              />
            </label>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <label className="text-xs font-bold text-slate-700 space-y-1 block">
              <span>Rotation Interval (7–10s)</span>
              <input
                type="number"
                min={7}
                max={10}
                value={config.rotationIntervalSec}
                onChange={(e) =>
                  setConfig((prev) => ({
                    ...prev,
                    rotationIntervalSec: Math.min(10, Math.max(7, Number(e.target.value) || 8))
                  }))
                }
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs font-semibold"
              />
            </label>
            <label className="text-xs font-bold text-slate-700 space-y-1 block">
              <span>Max Cards (3–10)</span>
              <input
                type="number"
                min={3}
                max={10}
                value={config.maxCards}
                onChange={(e) =>
                  setConfig((prev) => ({
                    ...prev,
                    maxCards: Math.min(10, Math.max(3, Number(e.target.value) || 6))
                  }))
                }
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs font-semibold"
              />
            </label>
            <label className="text-xs font-bold text-slate-700 space-y-1 block">
              <span>Default Language</span>
              <select
                value={config.defaultLanguage}
                onChange={(e) =>
                  setConfig((prev) => ({ ...prev, defaultLanguage: e.target.value as DiscoverLanguage }))
                }
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold"
              >
                <option value="en">English</option>
                <option value="bn">বাংলা (Bengali)</option>
                <option value="banglish">Banglish</option>
              </select>
            </label>
            <label className="text-xs font-bold text-slate-700 space-y-1 block">
              <span>Min Cohort Size (≥5)</span>
              <input
                type="number"
                min={5}
                max={100}
                value={config.minCollaborativeCohortSize}
                onChange={(e) =>
                  setConfig((prev) => ({
                    ...prev,
                    minCollaborativeCohortSize: Math.min(100, Math.max(5, Number(e.target.value) || 5))
                  }))
                }
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs font-semibold"
              />
            </label>
          </div>

          <div className="flex items-center justify-between rounded-xl border border-sky-200 bg-sky-50/60 p-3">
            <div className="space-y-0.5 pr-3">
              <p className="text-xs font-bold text-slate-900">Background Gemini Copy Enhancement</p>
              <p className="text-[10px] text-slate-600">
                Server-side only (`store: false`), zero PII sent, instant local template fallback.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setConfig((prev) => ({ ...prev, geminiCopyEnabled: !prev.geminiCopyEnabled }))}
              className={`shrink-0 rounded-lg px-3 py-1.5 text-[11px] font-bold cursor-pointer ${
                config.geminiCopyEnabled ? 'bg-[#0284C7] text-white' : 'bg-slate-200 text-slate-700'
              }`}
            >
              {config.geminiCopyEnabled ? 'Enabled' : 'Fallback Only'}
            </button>
          </div>
        </div>
      </div>

      {/* Push Notification Policy */}
      <div className="rounded-2xl border border-[#E8E4DA] bg-white p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h4 className="text-sm font-extrabold text-slate-900 flex items-center gap-1.5">
            <Bell className="w-4 h-4 text-[#0284C7]" />
            <span>Push Notification Policy (FCM Android — Normal Priority)</span>
          </h4>
          <button
            type="button"
            onClick={() =>
              setConfig((prev) => ({
                ...prev,
                notificationPolicy: {
                  ...prev.notificationPolicy,
                  enabled: !prev.notificationPolicy.enabled
                }
              }))
            }
            className={`rounded-lg px-3 py-1.5 text-[11px] font-bold cursor-pointer ${
              config.notificationPolicy.enabled ? 'bg-[#0284C7] text-white' : 'bg-slate-200 text-slate-700'
            }`}
          >
            {config.notificationPolicy.enabled ? 'Push Enabled' : 'Push Paused'}
          </button>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
          <label className="text-xs font-bold text-slate-700 space-y-1 block">
            <span>Max / Day</span>
            <input
              type="number"
              min={0}
              max={3}
              value={config.notificationPolicy.maxPerDay}
              onChange={(e) =>
                setConfig((prev) => ({
                  ...prev,
                  notificationPolicy: {
                    ...prev.notificationPolicy,
                    maxPerDay: Math.min(3, Math.max(0, Number(e.target.value) || 0))
                  }
                }))
              }
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs font-semibold"
            />
          </label>
          <label className="text-xs font-bold text-slate-700 space-y-1 block">
            <span>Max / Week</span>
            <input
              type="number"
              min={0}
              max={14}
              value={config.notificationPolicy.maxPerWeek}
              onChange={(e) =>
                setConfig((prev) => ({
                  ...prev,
                  notificationPolicy: {
                    ...prev.notificationPolicy,
                    maxPerWeek: Math.min(14, Math.max(0, Number(e.target.value) || 0))
                  }
                }))
              }
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs font-semibold"
            />
          </label>
          <label className="text-xs font-bold text-slate-700 space-y-1 block">
            <span>Min Interval (hrs)</span>
            <input
              type="number"
              min={4}
              max={48}
              value={config.notificationPolicy.minIntervalHours}
              onChange={(e) =>
                setConfig((prev) => ({
                  ...prev,
                  notificationPolicy: {
                    ...prev.notificationPolicy,
                    minIntervalHours: Math.min(48, Math.max(4, Number(e.target.value) || 12))
                  }
                }))
              }
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs font-semibold"
            />
          </label>
          <label className="text-xs font-bold text-slate-700 space-y-1 block">
            <span>Quiet Start (IST)</span>
            <input
              type="number"
              min={0}
              max={23}
              value={config.notificationPolicy.quietHoursStart}
              onChange={(e) =>
                setConfig((prev) => ({
                  ...prev,
                  notificationPolicy: {
                    ...prev.notificationPolicy,
                    quietHoursStart: Math.min(23, Math.max(0, Number(e.target.value) || 21))
                  }
                }))
              }
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs font-semibold"
            />
          </label>
          <label className="text-xs font-bold text-slate-700 space-y-1 block">
            <span>Quiet End (IST)</span>
            <input
              type="number"
              min={0}
              max={23}
              value={config.notificationPolicy.quietHoursEnd}
              onChange={(e) =>
                setConfig((prev) => ({
                  ...prev,
                  notificationPolicy: {
                    ...prev.notificationPolicy,
                    quietHoursEnd: Math.min(23, Math.max(0, Number(e.target.value) || 8))
                  }
                }))
              }
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs font-semibold"
            />
          </label>
          <label className="text-xs font-bold text-slate-700 space-y-1 block">
            <span>Min Confidence</span>
            <input
              type="number"
              min={0.4}
              max={0.95}
              step={0.02}
              value={config.notificationPolicy.minConfidenceForPush}
              onChange={(e) =>
                setConfig((prev) => ({
                  ...prev,
                  notificationPolicy: {
                    ...prev.notificationPolicy,
                    minConfidenceForPush: Math.min(0.95, Math.max(0.4, Number(e.target.value) || 0.58))
                  }
                }))
              }
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs font-semibold"
            />
          </label>
        </div>
        <p className="text-[11px] text-slate-500">
          Recommendation pushes strictly require opt-in consent, non-minor profile, non-sensitive category, confidence above threshold, and respect IST quiet hours.
        </p>
      </div>

      {/* Approved Service Sources & Message-Generation Safety Rules */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="rounded-2xl border border-[#E8E4DA] bg-white p-4 space-y-3">
          <h4 className="text-sm font-extrabold text-slate-900 flex items-center gap-1.5">
            <Layers className="w-4 h-4 text-[#0284C7]" />
            <span>Approved Service Sources</span>
          </h4>
          <div className="space-y-2">
            {(
              [
                {
                  key: 'listings',
                  label: 'Approved Business & Listing Pools',
                  hint: 'Restaurants, cafés, shops, workers, rentals, and active local jobs'
                },
                {
                  key: 'verifiedDirectories',
                  label: 'Verified Civic Directories',
                  hint: 'Jalpaiguri banks/ATMs, educational institutions, transport & courier hubs'
                },
                {
                  key: 'govAndScholarships',
                  label: 'Government Services & Scholarships',
                  hint: 'Non-sensitive citizen services & student scholarship portals only'
                }
              ] as const
            ).map((src) => {
              const active = config.approvedSources[src.key] !== false;
              return (
                <div
                  key={src.key}
                  className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/60 p-3"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-slate-900">{src.label}</p>
                    <p className="text-[10px] text-slate-500">{src.hint}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      setConfig((prev) => ({
                        ...prev,
                        approvedSources: {
                          ...prev.approvedSources,
                          [src.key]: !active
                        }
                      }))
                    }
                    className={`shrink-0 rounded-lg px-2.5 py-1 text-[11px] font-bold cursor-pointer ${
                      active ? 'bg-[#0284C7] text-white' : 'bg-slate-200 text-slate-700'
                    }`}
                  >
                    {active ? 'Active' : 'Disabled'}
                  </button>
                </div>
              );
            })}
          </div>
        </div>

        <div className="rounded-2xl border border-[#E8E4DA] bg-white p-4 space-y-3">
          <h4 className="text-sm font-extrabold text-slate-900 flex items-center gap-1.5">
            <ShieldCheck className="w-4 h-4 text-[#0284C7]" />
            <span>Message-Generation Safety Rules</span>
          </h4>
          <div className="space-y-2">
            {(
              [
                {
                  key: 'blockDiscountClaims',
                  label: 'Block unverified discounts & promo claims',
                  hint: 'Rejects generated "% off", cashback, or fake offer text'
                },
                {
                  key: 'blockSensitiveTopics',
                  label: 'Enforce sensitive-topic exclusion filter',
                  hint: 'Blocks blood, SOS, medical, hardship, or welfare eligibility terms'
                },
                {
                  key: 'blockExternalUrls',
                  label: 'Block unapproved external URLs',
                  hint: 'Ensures cards & notifications only deep-link inside MYJPG'
                }
              ] as const
            ).map((rule) => {
              const active = config.safetyRules[rule.key] !== false;
              return (
                <div
                  key={rule.key}
                  className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/60 p-3"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-slate-900">{rule.label}</p>
                    <p className="text-[10px] text-slate-500">{rule.hint}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      setConfig((prev) => ({
                        ...prev,
                        safetyRules: {
                          ...prev.safetyRules,
                          [rule.key]: !active
                        }
                      }))
                    }
                    className={`shrink-0 rounded-lg px-2.5 py-1 text-[11px] font-bold cursor-pointer ${
                      active ? 'bg-[#0284C7] text-white' : 'bg-slate-200 text-slate-700'
                    }`}
                  >
                    {active ? 'Enforced' : 'Off'}
                  </button>
                </div>
              );
            })}

            <label className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/60 px-3 py-2 text-xs font-bold text-slate-800">
              <span>Max Notification Body Chars (80–160)</span>
              <input
                type="number"
                min={80}
                max={160}
                value={config.safetyRules.maxNotificationChars}
                onChange={(e) =>
                  setConfig((prev) => ({
                    ...prev,
                    safetyRules: {
                      ...prev.safetyRules,
                      maxNotificationChars: Math.min(160, Math.max(80, Number(e.target.value) || 140))
                    }
                  }))
                }
                className="w-20 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-bold text-right"
              />
            </label>
          </div>
        </div>
      </div>

      {/* Eligible categories & approved illustrations */}
      <div className="rounded-2xl border border-[#E8E4DA] bg-white p-4 space-y-3">
        <h4 className="text-sm font-extrabold text-slate-900 flex items-center gap-1.5">
          <ImageIcon className="w-4 h-4 text-[#0284C7]" />
          <span>Eligible Categories & Approved Illustration URLs (HTTPS only)</span>
        </h4>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {ALL_DISCOVER_CATEGORIES.map((cat) => {
            const active = config.enabledCategories.includes(cat);
            return (
              <div
                key={cat}
                className={`rounded-xl border p-3 space-y-2 transition-colors ${
                  active ? 'border-sky-200 bg-sky-50/40' : 'border-slate-200 bg-slate-50/50 opacity-75'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-slate-900">{CATEGORY_LABELS[cat].en}</span>
                  <button
                    type="button"
                    onClick={() => toggleCategory(cat)}
                    className={`rounded-lg px-2.5 py-1 text-[11px] font-bold cursor-pointer ${
                      active ? 'bg-[#0284C7] text-white' : 'bg-slate-200 text-slate-700'
                    }`}
                  >
                    {active ? 'Included' : 'Hidden'}
                  </button>
                </div>
                <input
                  type="url"
                  placeholder="Optional HTTPS illustration URL (falls back to service icon)"
                  value={config.approvedIllustrations[cat] || ''}
                  onChange={(e) =>
                    setConfig((prev) => ({
                      ...prev,
                      approvedIllustrations: {
                        ...prev.approvedIllustrations,
                        [cat]: e.target.value
                      }
                    }))
                  }
                  className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-[11px]"
                />
              </div>
            );
          })}
        </div>
      </div>

      {/* Category relationship taxonomy editor */}
      <div className="rounded-2xl border border-[#E8E4DA] bg-white p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h4 className="text-sm font-extrabold text-slate-900">Category Relationships (Cross-discovery)</h4>
          <select
            value={selectedRelCat}
            onChange={(e) => setSelectedRelCat(e.target.value as DiscoverCategoryId)}
            className="rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-slate-800"
          >
            {ALL_DISCOVER_CATEGORIES.map((cat) => (
              <option key={cat} value={cat}>
                When user explores: {CATEGORY_LABELS[cat].en}
              </option>
            ))}
          </select>
        </div>
        <div className="flex flex-wrap gap-2">
          {ALL_DISCOVER_CATEGORIES.filter((c) => c !== selectedRelCat).map((target) => {
            const linked = (config.categoryRelationships[selectedRelCat] || []).includes(target);
            return (
              <button
                key={target}
                type="button"
                onClick={() => toggleRelationship(selectedRelCat, target)}
                className={`rounded-xl px-3 py-1.5 text-xs font-bold border transition-colors cursor-pointer ${
                  linked
                    ? 'bg-sky-600 text-white border-sky-600'
                    : 'bg-white text-slate-600 border-slate-300 hover:border-sky-300'
                }`}
              >
                {CATEGORY_LABELS[target].en}
              </button>
            );
          })}
        </div>
      </div>

      {/* Aggregate metrics table + Live 3-language preview */}
      <div className="grid grid-cols-1 xl:grid-cols-5 gap-4">
        <div className="xl:col-span-3 rounded-2xl border border-[#E8E4DA] bg-white p-4 space-y-3 overflow-x-auto">
          <h4 className="text-sm font-extrabold text-slate-900 flex items-center gap-1.5">
            <BarChart3 className="w-4 h-4 text-[#0284C7]" />
            <span>Aggregate Category Metrics (Zero PII)</span>
          </h4>
          <table className="w-full text-left text-xs min-w-[540px]">
            <thead>
              <tr className="border-b border-slate-200 text-slate-500">
                <th className="py-2 pr-2 font-bold">Category</th>
                <th className="py-2 px-1.5 font-bold text-right">Imp.</th>
                <th className="py-2 px-1.5 font-bold text-right">Clicks</th>
                <th className="py-2 px-1.5 font-bold text-right">CTR</th>
                <th className="py-2 px-1.5 font-bold text-right">Dismiss</th>
                <th className="py-2 px-1.5 font-bold text-right">Not Int.</th>
                <th className="py-2 px-1.5 font-bold text-right">Sent</th>
                <th className="py-2 px-1.5 font-bold text-right">Open%</th>
                <th className="py-2 pl-1.5 font-bold text-right">Fail</th>
              </tr>
            </thead>
            <tbody>
              {ALL_DISCOVER_CATEGORIES.map((cat) => {
                const m = metrics[cat] || {
                  impressions: 0,
                  clicks: 0,
                  dismissals: 0,
                  notInterested: 0,
                  notificationsSent: 0,
                  notificationsOpened: 0,
                  deliveryFailures: 0,
                  errors: 0
                };
                const ctr = m.impressions > 0 ? `${((m.clicks / m.impressions) * 100).toFixed(1)}%` : '—';
                const openPct =
                  m.notificationsSent > 0
                    ? `${((m.notificationsOpened / m.notificationsSent) * 100).toFixed(0)}%`
                    : '—';
                return (
                  <tr key={cat} className="border-b border-slate-100 last:border-0">
                    <td className="py-2 pr-2 font-semibold text-slate-800">{CATEGORY_LABELS[cat].en}</td>
                    <td className="py-2 px-1.5 text-right tabular-nums text-slate-600">{m.impressions}</td>
                    <td className="py-2 px-1.5 text-right tabular-nums text-slate-600">{m.clicks}</td>
                    <td className="py-2 px-1.5 text-right tabular-nums font-bold text-[#0284C7]">{ctr}</td>
                    <td className="py-2 px-1.5 text-right tabular-nums text-slate-500">{m.dismissals}</td>
                    <td className="py-2 px-1.5 text-right tabular-nums text-slate-500">{m.notInterested}</td>
                    <td className="py-2 px-1.5 text-right tabular-nums text-slate-600">{m.notificationsSent}</td>
                    <td className="py-2 px-1.5 text-right tabular-nums font-bold text-emerald-700">{openPct}</td>
                    <td className="py-2 pl-1.5 text-right tabular-nums text-rose-600">{m.deliveryFailures}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <div className="xl:col-span-2 rounded-2xl border border-[#E8E4DA] bg-white p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h4 className="text-sm font-extrabold text-slate-900 flex items-center gap-1.5">
              <Eye className="w-4 h-4 text-[#0284C7]" />
              <span>3-Language Live Preview</span>
            </h4>
            <div className="inline-flex items-center gap-1 rounded-xl border border-slate-200 p-0.5 bg-slate-50">
              <Globe className="w-3.5 h-3.5 text-slate-400 ml-1" />
              {(['en', 'bn', 'banglish'] as DiscoverLanguage[]).map((lang) => (
                <button
                  key={lang}
                  type="button"
                  onClick={() => setPreviewLang(lang)}
                  className={`px-2 py-1 rounded-lg text-[10px] font-bold cursor-pointer ${
                    previewLang === lang ? 'bg-[#0284C7] text-white' : 'text-slate-600'
                  }`}
                >
                  {lang === 'en' ? 'EN' : lang === 'bn' ? 'বাংলা' : 'Banglish'}
                </button>
              ))}
            </div>
          </div>
          {livePreview.length === 0 ? (
            <p className="text-xs text-slate-500 py-6 text-center">
              No eligible recommendations available with the current settings.
            </p>
          ) : (
            <div className="space-y-2.5">
              {livePreview.map((rec) => {
                const title =
                  previewLang === 'bn'
                    ? rec.headlineBn
                    : previewLang === 'banglish'
                      ? rec.headlineBanglish
                      : rec.headlineEn;
                const desc =
                  previewLang === 'bn'
                    ? rec.descriptionBn
                    : previewLang === 'banglish'
                      ? rec.descriptionBanglish
                      : rec.descriptionEn;
                const reason =
                  previewLang === 'bn'
                    ? rec.reasonBn
                    : previewLang === 'banglish'
                      ? rec.reasonBanglish
                      : rec.reasonEn;
                const cta =
                  previewLang === 'bn'
                    ? rec.ctaBn
                    : previewLang === 'banglish'
                      ? rec.ctaBanglish
                      : rec.ctaEn;
                return (
                  <div
                    key={rec.id}
                    className="rounded-xl border border-sky-200 bg-gradient-to-br from-sky-50 via-white to-cyan-50 p-3 space-y-1"
                  >
                    <div className="flex items-center justify-between gap-2 text-[10px]">
                      <span className="font-bold text-[#0284C7]">
                        {CATEGORY_LABELS[rec.candidate.category][previewLang]}
                      </span>
                      <span className="font-bold text-slate-500">
                        Conf {Math.round(rec.confidence * 100)}% · {rec.slotType}
                        {rec.qualifiesForPush ? ' · Push OK' : ''}
                      </span>
                    </div>
                    <p className="text-sm font-extrabold text-slate-900 truncate">{title}</p>
                    <p className="text-xs text-slate-600 line-clamp-1">{desc}</p>
                    <div className="flex items-center justify-between text-[11px] pt-1">
                      <span className="text-slate-500 truncate">{reason}</span>
                      <span className="font-bold text-[#0284C7] shrink-0">{cta} →</span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
