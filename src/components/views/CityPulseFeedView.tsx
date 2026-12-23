import React, { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, Calendar, Check, ChevronRight, CloudRain, ExternalLink, Landmark, MapPin, RefreshCw, Search, ShieldAlert } from 'lucide-react';
import {
  cacheArticleSnapshot,
  cityPulseService,
  CityNewsCategory,
  CityNewsItem,
  CityPulseSyncStatus,
  FreshnessTier,
  GeoScope,
  getCachedNewsSnapshot,
  subscribeToCityNewsFirestore,
} from '../../services/cityPulseService';
import { useLanguage } from '../../context/LanguageContext';
import {
  downloadEventCalendarIcs,
  formatKolkataDateOnly,
  formatKolkataDateTime,
  formatRelativeTime,
  getCategoryLabel,
  getFreshnessTierLabel,
  getScopeLabel,
} from '../../utils/cityPulseUtils';
import { Header } from '../common/Header';
import { CityPulseBannerMedia } from '../common/CityPulseBannerMedia';
import { apiUrl } from '../../lib/apiUrl';
import { DisasterAlertRecord } from '../../types/cityUpgrade';

interface CityPulseFeedViewProps {
  onBack: () => void;
  onNavigate: (view: any, params?: Record<string, any>) => void;
}

type ExtendedFeedCategory = 'All' | CityNewsCategory | 'Weather Alerts' | 'Education & Jobs';

const CATEGORIES: Array<ExtendedFeedCategory> = [
  'All',
  'Latest',
  'Weather Alerts',
  'Government',
  'Traffic',
  'Events',
  'Safety',
  'Utilities',
  'Education & Jobs',
  'Education',
  'Development',
  'Culture',
  'Sports',
  'Business',
];

const TIERS: Array<'all' | FreshnessTier> = ['all', 'latest', 'recent', 'highlight', 'event'];
const SCOPES: Array<'all' | GeoScope> = ['all', 'city', 'district'];

export const CityPulseFeedView: React.FC<CityPulseFeedViewProps> = ({ onNavigate }) => {
  const { isBengali } = useLanguage();
  const [news, setNews] = useState<CityNewsItem[]>(() => getCachedNewsSnapshot());
  const [events, setEvents] = useState<CityNewsItem[]>([]);
  const [disasterAlerts, setDisasterAlerts] = useState<DisasterAlertRecord[]>([]);
  const [sachetSourceAvailable, setSachetSourceAvailable] = useState<boolean | null>(null);
  const [syncStatus, setSyncStatus] = useState<CityPulseSyncStatus | null>(null);
  const [loading, setLoading] = useState(() => getCachedNewsSnapshot().length === 0);
  const [syncing, setSyncing] = useState(false);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);
  const [selectedCategory, setSelectedCategory] = useState<ExtendedFeedCategory>('All');
  const [selectedTier, setSelectedTier] = useState<'all' | FreshnessTier>('all');
  const [selectedScope, setSelectedScope] = useState<'all' | GeoScope>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [savedEventId, setSavedEventId] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    const timer = window.setInterval(() => setNowMs(Date.now()), 60_000);
    return () => window.clearInterval(timer);
  }, []);

  const loadData = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    const [newsRes, evtRes, alertsRes] = await Promise.all([
      cityPulseService.getNews(),
      cityPulseService.getEvents(),
      fetch(apiUrl('/api/city/alerts/disaster'))
        .then((r) => (r.ok ? r.json() : { items: [] }))
        .catch(() => ({ items: [] })),
    ]);
    if (newsRes.items.length > 0) setNews(newsRes.items);
    setEvents(evtRes.events);
    setDisasterAlerts(Array.isArray(alertsRes?.items) ? alertsRes.items : []);
    const sachetSource = Array.isArray(alertsRes?.sources) ? alertsRes.sources.find((source: any) => source.id === 'ndma-sachet') : null;
    setSachetSourceAvailable(typeof sachetSource?.available === 'boolean' ? sachetSource.available : null);
    setSyncStatus(newsRes.syncStatus || evtRes.syncStatus || null);
    if (!silent) setLoading(false);
  }, []);

  useEffect(() => {
    loadData(false);
    const onSynced = () => loadData(true);
    window.addEventListener('myjpg-news-synced', onSynced);
    const unsubFirestore = subscribeToCityNewsFirestore((fsItems) => {
      if (fsItems.length > 0) {
        setNews(fsItems);
        setEvents(fsItems.filter((i) => i.isEvent || i.category === 'Events' || Boolean(i.eventStartAt)));
      }
    });
    return () => {
      window.removeEventListener('myjpg-news-synced', onSynced);
      unsubFirestore();
    };
  }, [loadData]);

  const handleRefresh = async () => {
    if (syncing) return;
    setSyncing(true);
    setStatusNotice(null);
    const res = await cityPulseService.refreshNews();
    setNews(res.items);
    setEvents(res.items.filter((i) => i.isEvent || i.category === 'Events' || Boolean(i.eventStartAt)));
    if (res.syncStatus) setSyncStatus(res.syncStatus);
    if (res.skipped && res.retryAfterSec) {
      setStatusNotice(
        isBengali
          ? `সম্প্রতি আপডেট হয়েছে। ${res.retryAfterSec} সেকেন্ড পর আবার রিফ্রেশ করুন।`
          : `Recently checked. Try refreshing again in ${res.retryAfterSec}s.`
      );
    }
    setSyncing(false);
  };

  const openArticle = (item: CityNewsItem) => {
    cacheArticleSnapshot(item);
    onNavigate('city-pulse-detail', { newsId: item.id });
  };

  const normalizedQuery = searchQuery.trim().toLowerCase();
  const filteredNews = news.filter((item) => {
    const textForCategory = `${item.title} ${item.summary} ${item.category}`.toLowerCase();
    const matchesCategory =
      selectedCategory === 'All' ||
      item.category === selectedCategory ||
      (selectedCategory === 'Latest' && (item.freshnessTier === 'latest' || item.priority === 'important')) ||
      (selectedCategory === 'Education & Jobs' &&
        (item.category === 'Education' || /scholarship|exam|recruitment|job|utkarsh|school|college|university/i.test(textForCategory))) ||
      (selectedCategory === 'Weather Alerts' &&
        (/weather|rain|flood|teesta|imd|storm|cyclone|heatwave|fog|waterlog/i.test(textForCategory) ||
          item.category === 'Safety' ||
          item.category === 'Utilities'));
    const matchesTier = selectedTier === 'all' || (item.freshnessTier || 'recent') === selectedTier;
    const matchesScope = selectedScope === 'all' || (item.scope || 'city') === selectedScope;
    const matchesQuery =
      !normalizedQuery ||
      item.title.toLowerCase().includes(normalizedQuery) ||
      (item.titleBn || '').toLowerCase().includes(normalizedQuery) ||
      item.summary.toLowerCase().includes(normalizedQuery) ||
      item.locality.toLowerCase().includes(normalizedQuery) ||
      item.sources.some((s) => s.publisher.toLowerCase().includes(normalizedQuery));
    return matchesCategory && matchesTier && matchesScope && matchesQuery;
  });

  const activeWindowLabel = (() => {
    const h = syncStatus?.activeWindowHours || 24;
    if (h <= 24) return isBengali ? 'গত ২৪ ঘণ্টা ও আসন্ন অনুষ্ঠান' : 'Latest 24h & Upcoming Events';
    if (h <= 48) return isBengali ? 'গত ৪৮ ঘণ্টার আপডেট' : 'Latest 48h Updates';
    if (h <= 168) return isBengali ? 'গত ৭ দিনের আপডেট' : 'Last 7 Days Coverage';
    return isBengali ? 'গত ৩০ দিনের শহরের হাইলাইট' : '30-Day Verified City Highlights';
  })();

  return (
    <div className="w-full min-h-full bg-[#FAF8F5] dark:bg-[#020617] text-[#11241C] dark:text-[#F8FAFC] flex flex-col transition-colors pb-28">
      <Header
        title={isBengali ? 'জলপাইগুড়ি সিটি পালস' : 'Jalpaiguri City Pulse'}
        showBack={true}
      />

      <main className="flex-1 max-w-4xl w-full mx-auto p-4 sm:p-6 space-y-5">
        {/* Clean Editorial Header */}
        <section className="bg-gradient-to-br from-[#0A2540] via-[#0D3B66] to-[#0052CC] text-white rounded-3xl p-5 sm:p-7 shadow-md space-y-3 relative overflow-hidden">
          <div className="flex flex-wrap items-center gap-2 text-xs font-bold text-sky-200 tabular-nums">
            <span>{activeWindowLabel}</span>
            {syncStatus?.lastSuccessAt && (
              <>
                <span aria-hidden="true">·</span>
                <span>
                  {isBengali ? 'শেষ আপডেট' : 'Synced'}{' '}
                  {formatRelativeTime(syncStatus.lastSuccessAt, isBengali, 'datetime', nowMs)}
                </span>
              </>
            )}
          </div>

          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight leading-tight">
            {isBengali
              ? 'জলপাইগুড়ি শহর ও জেলার প্রতিটি যাচাইকৃত আপডেট'
              : 'Your City. Verified News, Notices & Events.'}
          </h1>

          <p className="text-xs sm:text-sm text-blue-100/90 max-w-xl leading-relaxed">
            {isBengali
              ? 'আঞ্চলিক সংবাদমাধ্যম, জেলা প্রশাসন ও নির্ভরযোগ্য সূত্র থেকে সংগৃহীত জলপাইগুড়ি শহর ও জেলার সর্বশেষ খবর, সরকারি ঘোষণা, ট্রাফিক তথ্য ও অনুষ্ঠান।'
              : 'Continuous multi-source coverage in English and Bengali from regional publications and official Jalpaiguri portals.'}
          </p>

          <div className="pt-1 flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={handleRefresh}
              disabled={syncing}
              className="min-h-[44px] px-4 py-2.5 rounded-2xl bg-white text-[#0052CC] font-bold text-xs flex items-center gap-2 hover:bg-blue-50 transition-colors cursor-pointer disabled:opacity-70"
            >
              <RefreshCw className={`w-4 h-4 ${syncing ? 'animate-spin' : ''}`} />
              <span>
                {syncing
                  ? isBengali
                    ? 'আপডেট খোঁজা হচ্ছে...'
                    : 'Syncing Live Sources...'
                  : isBengali
                    ? 'লাইভ আপডেট রিফ্রেশ করুন'
                    : 'Refresh Live Updates'}
              </span>
            </button>
          </div>

          {statusNotice && (
            <p className="text-xs text-sky-100 bg-white/10 rounded-xl px-3 py-2 max-w-lg">
              {statusNotice}
            </p>
          )}
        </section>

        {/* Search, Freshness Tier & City/District Scope Controls */}
        <div className="space-y-3">
          <div className="relative">
            <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-[#64748B]" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={
                isBengali
                  ? 'খবর, এলাকা, সংবাদমাধ্যম বা বিজ্ঞপ্তি অনুসন্ধান করুন...'
                  : 'Search updates, localities, publishers, notices...'
              }
              className="w-full min-h-[44px] pl-11 pr-4 py-2.5 bg-white dark:bg-[#0F172A] border border-[#E8E4DA] dark:border-white/10 rounded-2xl text-xs sm:text-sm text-[#11241C] dark:text-white placeholder:text-[#64748B] focus:outline-none focus:border-[#007AFF] transition-colors"
            />
          </div>

          {/* Freshness & Scope Filters */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1 scrollbar-none">
              {TIERS.map((tier) => {
                const active = selectedTier === tier;
                const label =
                  tier === 'all'
                    ? isBengali
                      ? 'সব সময়'
                      : 'All Updates'
                    : getFreshnessTierLabel(tier, isBengali);
                return (
                  <button
                    key={tier}
                    type="button"
                    onClick={() => setSelectedTier(tier)}
                    className={`min-h-[36px] px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#11241C] dark:bg-white text-white dark:text-[#0F172A]'
                        : 'bg-white dark:bg-[#0F172A] border border-[#E8E4DA] dark:border-white/10 text-[#475569] dark:text-[#A2B3AA] hover:border-[#007AFF]'
                    }`}
                  >
                    {label}
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-1 bg-white dark:bg-[#0F172A] border border-[#E8E4DA] dark:border-white/10 rounded-xl p-1">
              {SCOPES.map((sc) => {
                const active = selectedScope === sc;
                const label =
                  sc === 'all'
                    ? isBengali
                      ? 'সব এলাকা'
                      : 'City + District'
                    : getScopeLabel(sc, isBengali);
                return (
                  <button
                    key={sc}
                    type="button"
                    onClick={() => setSelectedScope(sc)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#0052CC] text-white'
                        : 'text-[#55685F] dark:text-[#A2B3AA] hover:text-[#11241C] dark:hover:text-white'
                    }`}
                  >
                    {label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Category Tabs */}
          <div className="flex items-center gap-2 overflow-x-auto pb-1 scrollbar-none">
            {CATEGORIES.map((cat) => {
              const active = selectedCategory === cat;
              const label =
                cat === 'All'
                  ? isBengali
                    ? 'সব বিভাগ'
                    : 'All'
                  : cat === 'Weather Alerts'
                    ? isBengali
                      ? 'আবহাওয়া সতর্কতা'
                      : 'Weather Alerts'
                    : cat === 'Education & Jobs'
                      ? isBengali
                        ? 'শিক্ষা ও নিয়োগ'
                        : 'Education & Jobs'
                      : getCategoryLabel(cat, isBengali);
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setSelectedCategory(cat)}
                  className={`min-h-[38px] px-3.5 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#0052CC] text-white'
                      : 'bg-white dark:bg-[#0F172A] border border-[#E8E4DA] dark:border-white/10 text-[#475569] dark:text-[#A2B3AA] hover:border-[#007AFF]'
                  }`}
                >
                  {label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Official Weather & Disaster Early Warning Section */}
        <section className="rounded-3xl bg-white dark:bg-[#0F172A] border border-sky-200/80 dark:border-sky-800/40 p-4 sm:p-5 space-y-3 shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <CloudRain className="w-5 h-5 text-[#007AFF] dark:text-sky-400" />
              <div>
                <h2 className="text-sm font-extrabold text-[#11241C] dark:text-white">
                  {isBengali ? 'সরকারি আবহাওয়া ও দুর্যোগ সতর্কতা' : 'Official Weather & Disaster Advisories'}
                </h2>
                <p className="text-[11px] text-[#55685F] dark:text-[#A2B3AA]">
                  {isBengali
                    ? 'NDMA SACHET এবং জেলা প্রশাসনের যাচাইকৃত সতর্কবার্তা — কোনো অনুমাননির্ভর বার্তা নয়'
                    : 'Sourced from NDMA SACHET & Jalpaiguri District Administration — never simulated'}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <a
                href="https://sachet.ndma.gov.in/"
                target="_blank"
                rel="noopener noreferrer"
                className="min-h-[36px] px-3 py-1.5 rounded-xl bg-sky-50 dark:bg-sky-950/60 border border-sky-200 dark:border-sky-800 text-[11px] font-bold text-[#0052CC] dark:text-sky-300 inline-flex items-center gap-1"
              >
                <span>NDMA SACHET</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
              <button
                type="button"
                onClick={() => onNavigate('alerts')}
                className="min-h-[36px] px-3 py-1.5 rounded-xl bg-[#FAF8F5] dark:bg-white/5 border border-[#E8E4DA] dark:border-white/10 text-[11px] font-bold text-[#11241C] dark:text-white cursor-pointer"
              >
                {isBengali ? 'জলজট মানচিত্র' : 'Alerts Map'}
              </button>
            </div>
          </div>

          {disasterAlerts.length > 0 ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {disasterAlerts.map((alert) => {
                const isHigh = alert.severity === 'Warning' || alert.severity === 'Critical';
                return (
                  <div
                    key={alert.id}
                    className={`rounded-2xl p-3.5 border space-y-2 ${
                      isHigh
                        ? 'bg-rose-50/70 dark:bg-rose-950/30 border-rose-200 dark:border-rose-800/50'
                        : 'bg-amber-50/60 dark:bg-amber-950/25 border-amber-200 dark:border-amber-800/50'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <span className="inline-flex items-center gap-1 text-[10px] font-extrabold uppercase tracking-wider text-rose-700 dark:text-rose-300">
                        <AlertTriangle className="w-3.5 h-3.5" />
                        {alert.severity} · {alert.alertType}
                      </span>
                      <span className="text-[10px] font-semibold text-slate-500 dark:text-slate-400">
                        {alert.affectedLocality}
                      </span>
                    </div>
                    <h3 className="text-xs font-extrabold text-slate-900 dark:text-white whitespace-normal break-words">
                      {isBengali && alert.titleBn ? alert.titleBn : alert.title}
                    </h3>
                    <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed whitespace-normal break-words">
                      {isBengali && alert.descriptionBn ? alert.descriptionBn : alert.description}
                    </p>
                    {alert.officialInstructions && <p className="text-[11px] font-semibold text-slate-700 dark:text-slate-200">{alert.officialInstructions}</p>}
                    <div className="pt-1 flex flex-wrap items-center justify-between gap-2 text-[10px] text-slate-500 dark:text-slate-400">
                      <span>{alert.sourceName}</span>
                      {alert.sourceUrl && (
                        <a
                          href={alert.sourceUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="font-bold text-[#0052CC] dark:text-sky-300 inline-flex items-center gap-1"
                        >
                          <span>Official Notice</span>
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="rounded-2xl bg-sky-50/60 dark:bg-slate-900/60 border border-sky-100 dark:border-white/5 px-3.5 py-2.5 flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
              <ShieldAlert className="w-4 h-4 text-[#007AFF] dark:text-sky-400 shrink-0" />
              <span>
                {isBengali
                  ? sachetSourceAvailable === true
                    ? 'MYJPG-তে বর্তমানে জলপাইগুড়ির সঙ্গে মেলা কোনো সক্রিয় SACHET CAP সতর্কতা নেই। এর অর্থ নিরাপদ অবস্থা নিশ্চিত নয়; সর্বশেষ নির্দেশনার জন্য সরকারি পোর্টাল দেখুন।'
                    : 'সরকারি সতর্কতার অবস্থা MYJPG থেকে নিশ্চিত করা যায়নি। সর্বশেষ নির্দেশনার জন্য NDMA SACHET দেখুন।'
                  : sachetSourceAvailable === true
                    ? 'MYJPG has no active SACHET CAP alert matching Jalpaiguri right now. This does not confirm safe conditions; check official channels for current instructions.'
                    : 'MYJPG could not confirm the current official alert status. Check NDMA SACHET for current instructions.'}
              </span>
            </div>
          )}
        </section>

        {/* Verified Updates Feed */}
        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-extrabold text-[#11241C] dark:text-white tracking-tight">
              {isBengali ? 'যাচাইকৃত শহরের আপডেট' : 'Verified Updates'}
              <span className="ml-2 text-xs font-semibold text-[#55685F] dark:text-[#A2B3AA] tabular-nums">
                ({filteredNews.length})
              </span>
            </h2>
          </div>

          {loading ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {[0, 1, 2, 3].map((n) => (
                <div
                  key={n}
                  className="bg-white dark:bg-[#0F172A] border border-[#E8E4DA] dark:border-white/10 rounded-3xl overflow-hidden"
                >
                  <div className="w-full aspect-video bg-slate-200 dark:bg-slate-800 animate-pulse" />
                  <div className="p-4 space-y-2.5">
                    <div className="h-3 w-32 rounded bg-slate-200 dark:bg-slate-800 animate-pulse" />
                    <div className="h-5 w-11/12 rounded bg-slate-200 dark:bg-slate-800 animate-pulse" />
                    <div className="h-4 w-4/5 rounded bg-slate-200 dark:bg-slate-800 animate-pulse" />
                  </div>
                </div>
              ))}
            </div>
          ) : filteredNews.length === 0 ? (
            <div className="bg-white dark:bg-[#0F172A] border border-[#E8E4DA] dark:border-white/10 rounded-3xl p-6 space-y-4">
              <div className="flex items-start gap-3">
                <Landmark className="w-6 h-6 text-[#0052CC] dark:text-blue-400 shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <p className="text-sm font-extrabold text-[#11241C] dark:text-white">
                    {news.length > 0
                      ? isBengali
                        ? 'এই ফিল্টার অনুযায়ী কোনো আপডেট মেলেনি'
                        : 'No updates match your active filters'
                      : isBengali
                        ? 'সরকারি ও যাচাইকৃত সূত্র পোর্টালসমূহ'
                        : 'Official Jalpaiguri Information Portals'}
                  </p>
                  <p className="text-xs text-[#55685F] dark:text-[#A2B3AA] leading-relaxed">
                    {news.length > 0
                      ? isBengali
                        ? 'সব খবর দেখতে ফিল্টার পরিবর্তন করুন অথবা পুনরায় অনুসন্ধান করুন।'
                        : 'Reset filters to browse all verified city updates and district notices.'
                      : isBengali
                        ? 'সরাসরি জেলা প্রশাসন ও সরকারি পোর্টাল থেকে সর্বশেষ বিজ্ঞপ্তি দেখুন অথবা উপরে রিফ্রেশ করুন।'
                        : 'Browse official Jalpaiguri District announcements directly or click Refresh Live Updates above.'}
                  </p>
                </div>
              </div>

              {news.length > 0 ? (
                <button
                  type="button"
                  onClick={() => {
                    setSelectedCategory('All');
                    setSelectedTier('all');
                    setSelectedScope('all');
                    setSearchQuery('');
                  }}
                  className="min-h-[40px] px-4 py-2 rounded-xl bg-[#0052CC] text-white text-xs font-bold cursor-pointer"
                >
                  {isBengali ? 'সব ফিল্টার রিসেট করুন' : 'Show All Updates'}
                </button>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {[
                    { label: 'Jalpaiguri District Portal (jalpaiguri.gov.in)', url: 'https://jalpaiguri.gov.in/' },
                    { label: 'District Notices & Announcements', url: 'https://jalpaiguri.gov.in/notice_category/announcements/' },
                    { label: 'District Events & Programmes', url: 'https://jalpaiguri.gov.in/events/' },
                    { label: 'West Bengal State Portal', url: 'https://wb.gov.in/' },
                  ].map((item) => (
                    <a
                      key={item.url}
                      href={item.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="p-3 rounded-2xl bg-[#FAF8F5] dark:bg-slate-800/60 border border-[#E8E4DA] dark:border-white/10 text-xs font-bold text-[#0052CC] dark:text-blue-300 flex items-center justify-between gap-2 hover:border-[#007AFF]"
                    >
                      <span className="truncate">{item.label}</span>
                      <ExternalLink className="w-4 h-4 shrink-0" />
                    </a>
                  ))}
                </div>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {filteredNews.map((item) => {
                const headline = isBengali ? item.titleBn || item.title : item.title;
                const summary = isBengali ? item.summaryBn || item.summary : item.summary;
                const publisher = item.sources?.[0]?.publisher || '';
                const sourceExtra = item.sources && item.sources.length > 1 ? ` +${item.sources.length - 1}` : '';

                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => openArticle(item)}
                    className="bg-white dark:bg-[#0F172A] border border-[#E8E4DA] dark:border-white/10 rounded-3xl overflow-hidden text-left shadow-xs hover:border-[#007AFF] transition-colors cursor-pointer flex flex-col group"
                  >
                    <CityPulseBannerMedia
                      item={item}
                      isBengali={isBengali}
                      showEditorialHeadline={!item.hasVerifiedImage}
                    />
                    <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                      <div className="space-y-1.5">
                        <p className="text-[11px] font-semibold text-[#55685F] dark:text-[#A2B3AA] truncate tabular-nums">
                          <span className="font-bold text-[#0052CC] dark:text-blue-400">
                            {getFreshnessTierLabel(item.freshnessTier, isBengali)}
                          </span>
                          <span className="mx-1.5" aria-hidden="true">·</span>
                          <span>{getScopeLabel(item.scope, isBengali)}</span>
                          <span className="mx-1.5" aria-hidden="true">·</span>
                          <span>
                            {formatRelativeTime(
                              item.publishedAt,
                              isBengali,
                              item.publishedTimePrecision || 'datetime',
                              nowMs
                            )}
                          </span>
                        </p>
                        <h3 className="text-sm sm:text-[15px] font-extrabold text-[#11241C] dark:text-white group-hover:text-[#0052CC] dark:group-hover:text-blue-400 transition-colors leading-snug line-clamp-2">
                          {headline}
                        </h3>
                        <p className="text-xs text-[#55685F] dark:text-[#A2B3AA] leading-relaxed line-clamp-2">
                          {summary}
                        </p>
                      </div>

                      <div className="pt-2 border-t border-[#F1EFE9] dark:border-white/5 flex items-center justify-between text-[11px] gap-2">
                        <span className="font-semibold text-[#64748B] dark:text-slate-400 truncate">
                          {getCategoryLabel(item.category, isBengali)} · {item.locality}
                          {publisher ? ` · ${publisher}${sourceExtra}` : ' · Admin-listed'}
                        </span>
                        <span className="font-bold text-[#0052CC] dark:text-blue-400 inline-flex items-center gap-0.5 shrink-0">
                          <span>{isBengali ? 'বিস্তারিত' : 'Read'}</span>
                          <ChevronRight className="w-3.5 h-3.5" />
                        </span>
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </section>

        {/* Upcoming Events Section */}
        {events.length > 0 && (
          <section className="space-y-4 pt-2">
            <h2 className="text-base font-extrabold text-[#11241C] dark:text-white tracking-tight flex items-center gap-2">
              <Calendar className="w-5 h-5 text-[#0052CC] dark:text-blue-400" />
              <span>{isBengali ? 'আসন্ন অনুষ্ঠানসমূহ' : 'Upcoming Jalpaiguri Events'}</span>
            </h2>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {events.map((evt) => {
                const evtTitle = isBengali ? evt.titleBn || evt.title : evt.title;
                const isSaved = savedEventId === evt.id;

                return (
                  <div
                    key={evt.id}
                    className="bg-white dark:bg-[#0F172A] border border-[#E8E4DA] dark:border-white/10 rounded-3xl overflow-hidden shadow-xs flex flex-col"
                  >
                    <button
                      type="button"
                      onClick={() => openArticle(evt)}
                      className="text-left cursor-pointer group"
                    >
                      <CityPulseBannerMedia
                        item={evt}
                        isBengali={isBengali}
                        showEditorialHeadline={!evt.hasVerifiedImage}
                      />
                      <div className="p-4 space-y-1.5">
                        {evt.eventStartAt && (
                          <p className="text-[11px] font-bold text-[#0052CC] dark:text-blue-400 tabular-nums">
                            {formatKolkataDateOnly(evt.eventStartAt, isBengali)} ·{' '}
                            {formatKolkataDateTime(
                              evt.eventStartAt,
                              isBengali,
                              evt.publishedTimePrecision || 'datetime'
                            )}
                          </p>
                        )}
                        <h3 className="text-sm font-extrabold text-[#11241C] dark:text-white group-hover:text-[#0052CC] transition-colors line-clamp-2">
                          {evtTitle}
                        </h3>
                        {evt.venue && (
                          <p className="text-xs text-[#55685F] dark:text-[#A2B3AA] flex items-center gap-1 truncate">
                            <MapPin className="w-3.5 h-3.5 shrink-0" />
                            <span className="truncate">{evt.venue}</span>
                          </p>
                        )}
                        {evt.organizer && (
                          <p className="text-[11px] text-[#64748B] dark:text-slate-400 truncate">
                            {evt.organizer}
                          </p>
                        )}
                      </div>
                    </button>

                    <div className="px-4 pb-4 flex flex-wrap gap-2">
                      {evt.eventStartAt && (
                        <button
                          type="button"
                          onClick={() => {
                            if (downloadEventCalendarIcs(evt)) {
                              setSavedEventId(evt.id);
                              window.setTimeout(() => setSavedEventId(null), 2200);
                            }
                          }}
                          className="min-h-[40px] px-3 py-1.5 rounded-xl bg-[#F0F6FF] dark:bg-blue-950/40 border border-[#CCE4FF] dark:border-blue-900/40 text-[#0052CC] dark:text-blue-300 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          {isSaved ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Calendar className="w-3.5 h-3.5" />}
                          <span>
                            {isSaved
                              ? isBengali
                                ? 'সেভ হয়েছে'
                                : 'Saved'
                              : isBengali
                                ? 'ক্যালেন্ডার'
                                : 'Add to Calendar'}
                          </span>
                        </button>
                      )}
                      {evt.verifiedVenue && evt.venueLat && evt.venueLng && (
                        <button
                          type="button"
                          onClick={() =>
                            onNavigate('maps-explorer', {
                              lat: evt.venueLat,
                              lng: evt.venueLng,
                              query: evt.venue || evt.locality,
                            })
                          }
                          className="min-h-[40px] px-3 py-1.5 rounded-xl bg-[#FAF8F5] dark:bg-white/5 border border-[#E8E4DA] dark:border-white/10 text-[#11241C] dark:text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <MapPin className="w-3.5 h-3.5" />
                          <span>{isBengali ? 'ম্যাপ' : 'View on Map'}</span>
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        )}
      </main>
    </div>
  );
};
