import React, { useCallback, useEffect, useState } from 'react';
import { Calendar, Check, ChevronRight, MapPin, Newspaper, RefreshCw, Search } from 'lucide-react';
import {
  cacheArticleSnapshot,
  cityPulseService,
  CityNewsCategory,
  CityNewsItem,
  CityPulseSyncStatus,
} from '../../services/cityPulseService';
import { useLanguage } from '../../context/LanguageContext';
import {
  downloadEventCalendarIcs,
  formatKolkataDateOnly,
  formatKolkataDateTime,
  formatRelativeTime,
  getCategoryLabel,
} from '../../utils/cityPulseUtils';
import { Header } from '../common/Header';
import { CityPulseBannerMedia } from '../common/CityPulseBannerMedia';

interface CityPulseFeedViewProps {
  onBack: () => void;
  onNavigate: (view: any, params?: Record<string, any>) => void;
}

const CATEGORIES: Array<'All' | CityNewsCategory> = [
  'All',
  'Latest',
  'Government',
  'Traffic',
  'Events',
  'Safety',
  'Utilities',
  'Education',
];

export const CityPulseFeedView: React.FC<CityPulseFeedViewProps> = ({ onNavigate }) => {
  const { isBengali } = useLanguage();
  const [news, setNews] = useState<CityNewsItem[]>([]);
  const [events, setEvents] = useState<CityNewsItem[]>([]);
  const [syncStatus, setSyncStatus] = useState<CityPulseSyncStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);
  const [selectedCategory, setSelectedCategory] = useState<'All' | CityNewsCategory>('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [savedEventId, setSavedEventId] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    const [newsRes, evtRes] = await Promise.all([
      cityPulseService.getNews(),
      cityPulseService.getEvents(),
    ]);
    setNews(newsRes.items);
    setEvents(evtRes.events);
    setSyncStatus(newsRes.syncStatus || evtRes.syncStatus || null);
    setLoading(false);
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleRefresh = async () => {
    if (syncing) return;
    setSyncing(true);
    setStatusNotice(null);
    const res = await cityPulseService.refreshNews();
    setNews(res.items);
    setEvents(res.items.filter((i) => i.isEvent || i.category === 'Events' || Boolean(i.eventStartAt)));
    if (res.syncStatus) setSyncStatus(res.syncStatus);
    if (res.syncStatus?.status === 'rate_limited') {
      setStatusNotice(
        isBengali
          ? 'লাইভ আপডেটের সীমা সাময়িকভাবে পূর্ণ হয়েছে। কিছুক্ষণ পর আবার চেষ্টা করুন।'
          : 'Live refresh quota is temporarily reached. Please try again shortly.'
      );
    } else if (res.skipped && res.retryAfterSec) {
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
    const matchesCategory =
      selectedCategory === 'All' ||
      item.category === selectedCategory ||
      (selectedCategory === 'Latest' && item.priority === 'important');
    const matchesQuery =
      !normalizedQuery ||
      item.title.toLowerCase().includes(normalizedQuery) ||
      (item.titleBn || '').toLowerCase().includes(normalizedQuery) ||
      item.summary.toLowerCase().includes(normalizedQuery) ||
      item.locality.toLowerCase().includes(normalizedQuery);
    return matchesCategory && matchesQuery;
  });

  const isHealthyLive = syncStatus?.status === 'healthy' && news.length > 0;

  return (
    <div className="w-full min-h-full bg-[#FAF8F5] dark:bg-[#020617] text-[#11241C] dark:text-[#F8FAFC] flex flex-col transition-colors pb-28">
      <Header
        title={isBengali ? 'জলপাইগুড়ি সিটি পালস' : 'Jalpaiguri City Pulse'}
        showBack={true}
      />

      <main className="flex-1 max-w-4xl w-full mx-auto p-4 sm:p-6 space-y-6">
        {/* Clean Editorial Header */}
        <section className="bg-gradient-to-br from-[#0A2540] via-[#0D3B66] to-[#0052CC] text-white rounded-3xl p-5 sm:p-7 shadow-md space-y-3 relative overflow-hidden">
          <div className="flex items-center gap-2 text-xs font-bold text-sky-200">
            {isHealthyLive && (
              <>
                <span className="w-2 h-2 rounded-full bg-emerald-400" />
                <span>{isBengali ? 'লাইভ যাচাইকৃত' : 'Live Verified'}</span>
                <span aria-hidden="true">·</span>
              </>
            )}
            <span>
              {syncStatus?.lastSuccessAt
                ? `${isBengali ? 'শেষ আপডেট' : 'Updated'} ${formatRelativeTime(syncStatus.lastSuccessAt, isBengali)}`
                : isBengali
                  ? 'জলপাইগুড়ি শহর'
                  : 'Jalpaiguri Municipal Area'}
            </span>
          </div>

          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight leading-tight">
            {isBengali
              ? 'আপনার শহর। প্রতিটি আপডেট। এক স্থানে।'
              : 'Your City. Every Update. One Place.'}
          </h1>

          <p className="text-xs sm:text-sm text-blue-100/90 max-w-xl leading-relaxed">
            {isBengali
              ? 'গত ২৪ ঘণ্টায় প্রকাশিত জলপাইগুড়ি শহর ও পৌর এলাকার যাচাইকৃত খবর, সরকারি বিজ্ঞপ্তি, ট্রাফিক তথ্য এবং আসন্ন অনুষ্ঠানসমূহ।'
              : 'Verified Jalpaiguri news, municipal notices, traffic updates, safety alerts, and upcoming public events from the last 24 hours.'}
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
                    : 'Checking Live Updates...'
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

        {/* Search & Category Tabs */}
        <div className="space-y-3.5">
          <div className="relative">
            <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-[#64748B]" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={
                isBengali
                  ? 'খবর, এলাকা বা বিজ্ঞপ্তি অনুসন্ধান করুন...'
                  : 'Search verified updates, localities, notices...'
              }
              className="w-full min-h-[44px] pl-11 pr-4 py-2.5 bg-white dark:bg-[#0F172A] border border-[#E8E4DA] dark:border-white/10 rounded-2xl text-xs sm:text-sm text-[#11241C] dark:text-white placeholder:text-[#64748B] focus:outline-none focus:border-[#007AFF] transition-colors"
            />
          </div>

          <div className="flex items-center gap-2 overflow-x-auto pb-1 scrollbar-none">
            {CATEGORIES.map((cat) => {
              const active = selectedCategory === cat;
              const label =
                cat === 'All'
                  ? isBengali
                    ? 'সব'
                    : 'All'
                  : getCategoryLabel(cat, isBengali);
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setSelectedCategory(cat)}
                  className={`min-h-[40px] px-4 py-2 rounded-xl text-xs font-bold whitespace-nowrap transition-colors cursor-pointer ${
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

        {/* Verified Updates Feed */}
        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-extrabold text-[#11241C] dark:text-white tracking-tight">
              {isBengali ? 'যাচাইকৃত শহরের আপডেট' : 'Verified City Updates'}
              <span className="ml-2 text-xs font-semibold text-[#55685F] dark:text-[#A2B3AA] tabular-nums">
                ({filteredNews.length})
              </span>
            </h2>
          </div>

          {loading ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {[0, 1].map((n) => (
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
            <div className="bg-white dark:bg-[#0F172A] border border-dashed border-[#D8D3C8] dark:border-white/15 rounded-3xl p-8 text-center space-y-3">
              <Newspaper className="w-10 h-10 text-[#64748B] dark:text-slate-400 mx-auto" />
              <p className="text-sm font-bold text-[#11241C] dark:text-white">
                {isBengali
                  ? 'গত ২৪ ঘণ্টায় কোনো যাচাইকৃত জলপাইগুড়ি আপডেট নেই।'
                  : 'No verified Jalpaiguri updates in the last 24 hours.'}
              </p>
              <p className="text-xs text-[#55685F] dark:text-[#A2B3AA] max-w-sm mx-auto leading-relaxed">
                {syncStatus?.status === 'rate_limited'
                  ? isBengali
                    ? 'লাইভ সংবাদ যাচাইয়ের সীমা সাময়িকভাবে পূর্ণ হয়েছে। কিছুক্ষণ পরে আবার চেষ্টা করুন।'
                    : 'Live refresh quota is temporarily reached. Please check back shortly.'
                  : isBengali
                    ? 'নতুন যাচাইকৃত খবর বা পৌর বিজ্ঞপ্তি প্রকাশিত হলে এখানে দেখা যাবে।'
                    : 'We will notify you when something new and verified happens in Jalpaiguri.'}
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {filteredNews.map((item) => {
                const headline = isBengali ? item.titleBn || item.title : item.title;
                const summary = isBengali ? item.summaryBn || item.summary : item.summary;
                const publisher = item.sources?.[0]?.publisher || '';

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
                            {getCategoryLabel(item.category, isBengali)}
                          </span>
                          <span className="mx-1.5" aria-hidden="true">·</span>
                          <span>{item.locality}</span>
                          <span className="mx-1.5" aria-hidden="true">·</span>
                          <span>{formatRelativeTime(item.publishedAt, isBengali)}</span>
                        </p>
                        <h3 className="text-sm sm:text-[15px] font-extrabold text-[#11241C] dark:text-white group-hover:text-[#0052CC] dark:group-hover:text-blue-400 transition-colors leading-snug line-clamp-2">
                          {headline}
                        </h3>
                        <p className="text-xs text-[#55685F] dark:text-[#A2B3AA] leading-relaxed line-clamp-2">
                          {summary}
                        </p>
                      </div>

                      <div className="pt-2 border-t border-[#F1EFE9] dark:border-white/5 flex items-center justify-between text-[11px]">
                        <span className="font-semibold text-[#64748B] dark:text-slate-400 truncate pr-2">
                          {publisher}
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
                            {formatKolkataDateTime(evt.eventStartAt, isBengali)}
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
