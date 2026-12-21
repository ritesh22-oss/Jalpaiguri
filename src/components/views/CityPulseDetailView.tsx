import React, { useCallback, useEffect, useState } from 'react';
import {
  ArrowLeft,
  Calendar,
  Check,
  ExternalLink,
  Info,
  MapPin,
  RefreshCw,
  Share2,
  User,
} from 'lucide-react';
import {
  cacheArticleSnapshot,
  cityPulseService,
  CityArticleDetail,
  CityNewsItem,
  getCachedArticleSnapshot,
} from '../../services/cityPulseService';
import { useLanguage } from '../../context/LanguageContext';
import { useNav } from '../../context/NavigationContext';
import {
  buildCityPulseShareUrl,
  downloadEventCalendarIcs,
  formatKolkataDateOnly,
  formatKolkataDateTime,
  formatRelativeTime,
  getCategoryLabel,
  getFreshnessTierLabel,
  getScopeLabel,
  isSafeExternalUrl,
} from '../../utils/cityPulseUtils';
import { CityPulseBannerMedia } from '../common/CityPulseBannerMedia';

export const CityPulseDetailView: React.FC = () => {
  const { params, goBack, navigate } = useNav();
  const { isBengali } = useLanguage();
  const lang: 'en' | 'bn' = isBengali ? 'bn' : 'en';
  const newsId = typeof params?.newsId === 'string' ? params.newsId.trim() : '';

  const [article, setArticle] = useState<CityNewsItem | null>(() =>
    newsId ? getCachedArticleSnapshot(newsId) : null
  );
  const [detail, setDetail] = useState<CityArticleDetail | null>(null);
  const [relatedArticles, setRelatedArticles] = useState<CityNewsItem[]>([]);
  const [loadingArticle, setLoadingArticle] = useState(!article);
  const [loadingDetail, setLoadingDetail] = useState(true);
  const [errorText, setErrorText] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [calendarSaved, setCalendarSaved] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    const timer = window.setInterval(() => setNowMs(Date.now()), 60_000);
    return () => window.clearInterval(timer);
  }, []);

  const loadDetail = useCallback(
    async (forceRefresh = false) => {
      if (!newsId) {
        setLoadingArticle(false);
        setLoadingDetail(false);
        setErrorText(isBengali ? 'সংবাদটি খুঁজে পাওয়া যায়নি।' : 'Article identifier is missing.');
        return;
      }

      setLoadingDetail(true);
      setErrorText(null);
      if (!getCachedArticleSnapshot(newsId)) {
        setLoadingArticle(true);
      }

      const res = await cityPulseService.getArticleDetail(newsId, lang, forceRefresh);
      if (res.article) {
        setArticle(res.article);
        cacheArticleSnapshot(res.article);
      }
      setDetail(res.detail);
      if (res.error) setErrorText(res.error);
      setLoadingArticle(false);
      setLoadingDetail(false);
    },
    [newsId, lang, isBengali]
  );

  useEffect(() => {
    loadDetail(false);
  }, [loadDetail]);

  useEffect(() => {
    if (!article) return;
    let active = true;
    cityPulseService.getNews().then((res) => {
      if (!active) return;
      const relatedIds = new Set(detail?.relatedIds || []);
      let related = res.items.filter((i) => i.id !== article.id && relatedIds.has(i.id));
      if (related.length === 0) {
        related = res.items
          .filter((i) => i.id !== article.id && (i.category === article.category || i.locality === article.locality))
          .slice(0, 3);
      }
      setRelatedArticles(related.slice(0, 3));
    });
    return () => {
      active = false;
    };
  }, [article, detail?.relatedIds]);

  const handleShare = async () => {
    if (!article) return;
    const shareUrl = buildCityPulseShareUrl(article.id);
    const title = isBengali ? article.titleBn || article.title : article.title;
    try {
      if (navigator.share) {
        await navigator.share({ title, url: shareUrl });
        return;
      }
    } catch {
      // User dismissed or share unavailable
    }
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2200);
    } catch {
      // Ignore clipboard permission errors
    }
  };

  const handleAddToCalendar = () => {
    if (!article) return;
    if (downloadEventCalendarIcs(article)) {
      setCalendarSaved(true);
      window.setTimeout(() => setCalendarSaved(false), 2500);
    }
  };

  const primarySource = article?.sources?.find((s) => isSafeExternalUrl(s.url));
  const headline =
    detail?.detailStatus === 'ready' && detail.headline
      ? detail.headline
      : article
        ? isBengali
          ? article.titleBn || article.title
          : article.title
        : '';
  const summaryText =
    detail?.detailStatus === 'ready' && detail.leadSummary
      ? detail.leadSummary
      : article
        ? isBengali
          ? article.summaryBn || article.summary
          : article.summary
        : '';
  const sources = (detail?.sources?.length ? detail.sources : article?.sources || []).filter((s) =>
    isSafeExternalUrl(s.url)
  );

  return (
    <div className="w-full min-h-full bg-[#FAF8F5] dark:bg-[#020617] text-[#11241C] dark:text-[#F8FAFC] flex flex-col pb-28 transition-colors">
      {/* Sticky Detail Header */}
      <header className="sticky top-0 z-30 bg-[#FAF8F5]/95 dark:bg-[#020617]/95 backdrop-blur-md border-b border-[#E8E4DA] dark:border-white/10 px-4 py-3 flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={goBack}
          className="min-h-[44px] px-2 -ml-2 rounded-xl flex items-center gap-1.5 text-sm font-bold text-[#11241C] dark:text-white hover:bg-black/5 dark:hover:bg-white/10 transition-colors cursor-pointer"
          aria-label={isBengali ? 'ফিরে যান' : 'Go back'}
        >
          <ArrowLeft className="w-5 h-5" />
          <span>{isBengali ? 'ফিরে যান' : 'Back'}</span>
        </button>

        <div className="flex items-center gap-1.5">
          {article && (
            <button
              type="button"
              onClick={handleShare}
              className="min-h-[44px] px-3 rounded-xl flex items-center gap-1.5 text-xs font-bold text-[#11241C] dark:text-white bg-white dark:bg-[#0F172A] border border-[#E8E4DA] dark:border-white/10 hover:border-[#007AFF] transition-colors cursor-pointer"
              aria-label={isBengali ? 'শেয়ার করুন' : 'Share article'}
            >
              {copied ? <Check className="w-4 h-4 text-emerald-600" /> : <Share2 className="w-4 h-4" />}
              <span>{copied ? (isBengali ? 'কপি হয়েছে' : 'Copied') : isBengali ? 'শেয়ার' : 'Share'}</span>
            </button>
          )}
        </div>
      </header>

      <main className="flex-1 w-full max-w-3xl mx-auto px-4 sm:px-6 pt-4 space-y-6">
        {loadingArticle ? (
          <div className="space-y-4">
            <div className="w-full aspect-video rounded-3xl bg-slate-200 dark:bg-slate-800 animate-pulse" />
            <div className="h-7 w-4/5 rounded-xl bg-slate-200 dark:bg-slate-800 animate-pulse" />
            <div className="h-4 w-2/3 rounded-lg bg-slate-200 dark:bg-slate-800 animate-pulse" />
            <div className="h-24 w-full rounded-2xl bg-slate-200 dark:bg-slate-800 animate-pulse" />
          </div>
        ) : !article ? (
          <div className="bg-white dark:bg-[#0F172A] border border-[#E8E4DA] dark:border-white/10 rounded-3xl p-8 text-center space-y-4 mt-6">
            <h1 className="text-lg font-extrabold text-[#11241C] dark:text-white">
              {isBengali ? 'সংবাদটি এখন পাওয়া যাচ্ছে না' : 'This update is no longer available'}
            </h1>
            <p className="text-xs sm:text-sm text-[#55685F] dark:text-[#A2B3AA] max-w-sm mx-auto">
              {errorText ||
                (isBengali
                  ? 'সংবাদটি সময়সীমা অতিক্রম করেছে অথবা সরিয়ে নেওয়া হয়েছে।'
                  : 'Verified updates outside the 30-day archive window are automatically rotated.')}
            </p>
            <button
              type="button"
              onClick={() => navigate('city-pulse')}
              className="min-h-[44px] px-5 py-2.5 rounded-2xl bg-[#0052CC] text-white text-xs font-bold cursor-pointer hover:bg-[#0041A8] transition-colors"
            >
              {isBengali ? 'সিটি পালসে ফিরে যান' : 'Browse City Pulse Updates'}
            </button>
          </div>
        ) : (
          <article className="space-y-6">
            {/* Hero real photograph or editorial banner */}
            <div className="rounded-3xl overflow-hidden border border-[#E8E4DA] dark:border-white/10 shadow-sm">
              <CityPulseBannerMedia item={article} isBengali={isBengali} priority={true} />
            </div>

            {/* Metadata + Headline */}
            <div className="space-y-3">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs font-semibold text-[#55685F] dark:text-[#A2B3AA] tabular-nums">
                <span className="font-extrabold text-[#0052CC] dark:text-blue-400">
                  {getFreshnessTierLabel(article.freshnessTier, isBengali)}
                </span>
                <span aria-hidden="true">·</span>
                <span>{getCategoryLabel(article.category, isBengali)}</span>
                <span aria-hidden="true">·</span>
                <span>{getScopeLabel(article.scope, isBengali)}</span>
                <span aria-hidden="true">·</span>
                <span>{article.locality}</span>
                <span aria-hidden="true">·</span>
                <span>
                  {formatRelativeTime(
                    article.publishedAt,
                    isBengali,
                    article.publishedTimePrecision || 'datetime',
                    nowMs
                  )}{' '}
                  ({formatKolkataDateTime(
                    article.publishedAt,
                    isBengali,
                    article.publishedTimePrecision || 'datetime'
                  )} IST)
                </span>
                {primarySource?.publisher && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="font-semibold text-[#11241C] dark:text-slate-200">
                      {primarySource.publisher}
                    </span>
                  </>
                )}
              </div>

              <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight leading-tight text-[#11241C] dark:text-white">
                {headline}
              </h1>

              <p className="text-sm sm:text-base leading-relaxed text-[#334155] dark:text-slate-200">
                {summaryText}
              </p>

              {/* Primary Action */}
              <div className="flex flex-wrap items-center gap-2.5 pt-1">
                {primarySource && (
                  <a
                    href={primarySource.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="min-h-[44px] px-4 py-2.5 rounded-2xl bg-[#0052CC] hover:bg-[#0041A8] text-white text-xs font-bold inline-flex items-center gap-2 transition-colors"
                  >
                    <span>{isBengali ? 'মূল প্রতিবেদন পড়ুন' : 'Read Original Article'}</span>
                    <ExternalLink className="w-4 h-4" />
                  </a>
                )}

                {article.isEvent && article.eventStartAt && (
                  <button
                    type="button"
                    onClick={handleAddToCalendar}
                    className="min-h-[44px] px-4 py-2.5 rounded-2xl bg-white dark:bg-[#0F172A] border border-[#E8E4DA] dark:border-white/15 text-[#11241C] dark:text-white text-xs font-bold inline-flex items-center gap-2 hover:border-[#007AFF] transition-colors cursor-pointer"
                  >
                    {calendarSaved ? (
                      <Check className="w-4 h-4 text-emerald-600" />
                    ) : (
                      <Calendar className="w-4 h-4 text-[#0052CC] dark:text-blue-400" />
                    )}
                    <span>
                      {calendarSaved
                        ? isBengali
                          ? 'ক্যালেন্ডার ফাইল সেভ হয়েছে'
                          : 'Calendar File Saved'
                        : isBengali
                          ? 'ক্যালেন্ডারে যোগ করুন'
                          : 'Add to Calendar'}
                    </span>
                  </button>
                )}

                {article.verifiedVenue && article.venueLat && article.venueLng && (
                  <button
                    type="button"
                    onClick={() =>
                      navigate('maps-explorer', {
                        lat: article.venueLat,
                        lng: article.venueLng,
                        query: article.venue || article.locality,
                      })
                    }
                    className="min-h-[44px] px-4 py-2.5 rounded-2xl bg-white dark:bg-[#0F172A] border border-[#E8E4DA] dark:border-white/15 text-[#11241C] dark:text-white text-xs font-bold inline-flex items-center gap-2 hover:border-[#007AFF] transition-colors cursor-pointer"
                  >
                    <MapPin className="w-4 h-4 text-[#0052CC] dark:text-blue-400" />
                    <span>{isBengali ? 'ম্যাপে দেখুন' : 'View on Map'}</span>
                  </button>
                )}
              </div>
            </div>

            {/* Event details strip */}
            {(article.eventStartAt || article.venue || article.organizer || isSafeExternalUrl(article.registrationUrl)) && (
              <div className="bg-white dark:bg-[#0F172A] border border-[#E8E4DA] dark:border-white/10 rounded-2xl p-4 space-y-2.5 text-xs sm:text-sm">
                {article.eventStartAt && (
                  <div className="flex items-start gap-2.5">
                    <Calendar className="w-4 h-4 text-[#0052CC] dark:text-blue-400 mt-0.5 shrink-0" />
                    <div>
                      <span className="font-bold text-[#11241C] dark:text-white">
                        {formatKolkataDateOnly(article.eventStartAt, isBengali)}
                      </span>
                      <span className="text-[#55685F] dark:text-[#A2B3AA] ml-1.5">
                        {formatKolkataDateTime(
                          article.eventStartAt,
                          isBengali,
                          article.publishedTimePrecision || 'datetime'
                        )}
                      </span>
                    </div>
                  </div>
                )}
                {article.venue && (
                  <div className="flex items-start gap-2.5">
                    <MapPin className="w-4 h-4 text-[#0052CC] dark:text-blue-400 mt-0.5 shrink-0" />
                    <span className="text-[#334155] dark:text-slate-200">{article.venue}</span>
                  </div>
                )}
                {article.organizer && (
                  <div className="flex items-start gap-2.5">
                    <User className="w-4 h-4 text-[#0052CC] dark:text-blue-400 mt-0.5 shrink-0" />
                    <span className="text-[#334155] dark:text-slate-200">{article.organizer}</span>
                  </div>
                )}
                {isSafeExternalUrl(article.registrationUrl) && (
                  <a
                    href={article.registrationUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 font-bold text-[#0052CC] dark:text-blue-400 hover:underline pt-1"
                  >
                    <span>{isBengali ? 'রেজিস্ট্রেশন ও বিস্তারিত তথ্য' : 'Registration Information'}</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                )}
              </div>
            )}

            {/* Structured Detailed Breakdown */}
            <section className="space-y-5">
              <div className="flex items-center justify-between gap-2 rounded-2xl bg-[#F0F6FF] dark:bg-blue-950/35 border border-[#CCE4FF] dark:border-blue-900/40 px-4 py-3 text-xs text-[#1E3A8A] dark:text-blue-200">
                <div className="flex items-start gap-2">
                  <Info className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>
                    {detail?.aiAssistedLabel ||
                      (isBengali
                        ? 'উদ্ধৃত যাচাইকৃত সূত্রগুলোর এআই-সহায়তাযুক্ত সারসংক্ষেপ'
                        : 'AI-assisted summary of the cited verified sources')}
                  </span>
                </div>
                {detail?.detailMode === 'source_verified' && !loadingDetail && (
                  <button
                    type="button"
                    onClick={() => loadDetail(true)}
                    className="shrink-0 font-bold text-[#0052CC] dark:text-blue-300 hover:underline inline-flex items-center gap-1 cursor-pointer"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>{isBengali ? 'এআই বিশ্লেষণ' : 'AI Breakdown'}</span>
                  </button>
                )}
              </div>

              {loadingDetail ? (
                <div className="bg-white dark:bg-[#0F172A] border border-[#E8E4DA] dark:border-white/10 rounded-3xl p-5 sm:p-6 space-y-4">
                  <div className="h-4 w-40 rounded bg-slate-200 dark:bg-slate-800 animate-pulse" />
                  <div className="space-y-2">
                    <div className="h-3.5 w-full rounded bg-slate-200 dark:bg-slate-800 animate-pulse" />
                    <div className="h-3.5 w-11/12 rounded bg-slate-200 dark:bg-slate-800 animate-pulse" />
                    <div className="h-3.5 w-4/5 rounded bg-slate-200 dark:bg-slate-800 animate-pulse" />
                  </div>
                  <div className="h-4 w-52 rounded bg-slate-200 dark:bg-slate-800 animate-pulse pt-2" />
                  <div className="space-y-2">
                    <div className="h-3.5 w-full rounded bg-slate-200 dark:bg-slate-800 animate-pulse" />
                    <div className="h-3.5 w-10/12 rounded bg-slate-200 dark:bg-slate-800 animate-pulse" />
                  </div>
                </div>
              ) : detail?.detailStatus === 'ready' ? (
                <div className="space-y-5">
                  {detail.highlights.length > 0 && (
                    <div className="bg-white dark:bg-[#0F172A] border border-[#E8E4DA] dark:border-white/10 rounded-3xl p-5 space-y-3">
                      <h2 className="text-sm font-extrabold text-[#11241C] dark:text-white tracking-tight">
                        {isBengali ? 'গুরুত্বপূর্ণ দিকসমূহ' : 'Important Facts & Highlights'}
                      </h2>
                      <ul className="space-y-2 list-disc pl-5 text-sm text-[#334155] dark:text-slate-200 leading-relaxed">
                        {detail.highlights.map((point, idx) => (
                          <li key={idx}>{point}</li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {detail.sections.map((section, idx) => (
                    <div key={idx} className="space-y-2">
                      <h2 className="text-base sm:text-lg font-extrabold text-[#11241C] dark:text-white tracking-tight">
                        {section.heading}
                      </h2>
                      <p className="text-sm sm:text-[15px] leading-relaxed text-[#334155] dark:text-slate-200 whitespace-pre-line">
                        {section.body}
                      </p>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="bg-white dark:bg-[#0F172A] border border-[#E8E4DA] dark:border-white/10 rounded-3xl p-5 space-y-3">
                  <p className="text-sm font-bold text-[#11241C] dark:text-white">
                    {isBengali ? 'বিস্তারিত ব্যাখ্যা এখন উপলব্ধ নয়' : 'Detailed explanation temporarily unavailable'}
                  </p>
                  <p className="text-xs sm:text-sm text-[#55685F] dark:text-[#A2B3AA] leading-relaxed">
                    {detail?.message ||
                      errorText ||
                      (isBengali
                        ? 'আপনি ওপরে যাচাইকৃত সারসংক্ষেপ ও নিচের মূল সূত্রের লিঙ্ক দেখতে পারেন অথবা পুনরায় চেষ্টা করুন।'
                        : 'You can review the verified summary above and open the original source below, or retry.')}
                  </p>
                  <button
                    type="button"
                    onClick={() => loadDetail(true)}
                    className="min-h-[44px] px-4 py-2 rounded-2xl bg-[#F0F6FF] dark:bg-blue-950/50 border border-[#CCE4FF] dark:border-blue-900/40 text-[#0052CC] dark:text-blue-300 text-xs font-bold inline-flex items-center gap-2 cursor-pointer"
                  >
                    <RefreshCw className="w-4 h-4" />
                    <span>{isBengali ? 'আবার চেষ্টা করুন' : 'Retry'}</span>
                  </button>
                </div>
              )}
            </section>

            {/* Verified Sources */}
            {sources.length > 0 && (
              <section className="space-y-3 pt-2 border-t border-[#E8E4DA] dark:border-white/10">
                <h2 className="text-sm font-extrabold text-[#11241C] dark:text-white tracking-tight">
                  {isBengali ? 'যাচাইকৃত সূত্রসমূহ' : 'Verified Source Links'}
                </h2>
                <div className="space-y-2">
                  {sources.map((src, idx) => (
                    <a
                      key={`${src.url}-${idx}`}
                      href={src.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center justify-between gap-3 p-3.5 rounded-2xl bg-white dark:bg-[#0F172A] border border-[#E8E4DA] dark:border-white/10 hover:border-[#007AFF] transition-colors"
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-extrabold text-[#0052CC] dark:text-blue-400 truncate">
                          {src.publisher}
                        </p>
                        <p className="text-xs text-[#334155] dark:text-slate-200 line-clamp-1 mt-0.5">
                          {src.title}
                        </p>
                      </div>
                      <ExternalLink className="w-4 h-4 text-[#0052CC] dark:text-blue-400 shrink-0" />
                    </a>
                  ))}
                </div>
              </section>
            )}

            {/* Related Verified Developments */}
            {relatedArticles.length > 0 && (
              <section className="space-y-3 pt-2 border-t border-[#E8E4DA] dark:border-white/10">
                <h2 className="text-sm font-extrabold text-[#11241C] dark:text-white tracking-tight">
                  {isBengali ? 'সম্পর্কিত যাচাইকৃত আপডেট' : 'Related Developments'}
                </h2>
                <div className="space-y-2.5">
                  {relatedArticles.map((rel) => (
                    <button
                      key={rel.id}
                      type="button"
                      onClick={() => {
                        cacheArticleSnapshot(rel);
                        navigate('city-pulse-detail', { newsId: rel.id });
                      }}
                      className="w-full text-left p-3.5 rounded-2xl bg-white dark:bg-[#0F172A] border border-[#E8E4DA] dark:border-white/10 hover:border-[#007AFF] transition-colors cursor-pointer space-y-1"
                    >
                      <p className="text-[11px] font-semibold text-[#55685F] dark:text-[#A2B3AA]">
                        {getCategoryLabel(rel.category, isBengali)} · {rel.locality}
                      </p>
                      <p className="text-sm font-bold text-[#11241C] dark:text-white line-clamp-2">
                        {isBengali ? rel.titleBn || rel.title : rel.title}
                      </p>
                    </button>
                  ))}
                </div>
              </section>
            )}
          </article>
        )}
      </main>
    </div>
  );
};
