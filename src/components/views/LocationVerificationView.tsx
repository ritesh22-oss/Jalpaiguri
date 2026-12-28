import React from 'react';
import { ChevronRight, HeartPulse, Loader2, MapPin } from 'lucide-react';
import { JPGLogo } from '../common/JPGLogo';
import { useLanguage } from '../../context/LanguageContext';
import { useNav } from '../../context/NavigationContext';

/**
 * Homepage-shaped skeleton displayed during ordinary startup location verification.
 * Preserves full geofencing restrictions while keeping Emergency Help / SOS accessible.
 */
export function LocationVerificationView() {
  const { isBengali } = useLanguage();
  const { navigate } = useNav();

  return (
    <div
      className="w-full min-h-[100dvh] bg-[#F4F7FB] dark:bg-[#091524] text-slate-900 dark:text-white flex flex-col overflow-x-clip"
      aria-busy="true"
    >
      {/* Top Navbar */}
      <header className="w-full bg-white/95 dark:bg-[#0B192A]/95 border-b border-slate-200/70 dark:border-white/10 pt-[max(0.5rem,env(safe-area-inset-top))]">
        <div className="max-w-5xl mx-auto px-4 h-12 flex items-center justify-between gap-2">
          <JPGLogo size="sm" showText />
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-full bg-slate-200/80 dark:bg-slate-800/80 motion-safe:animate-pulse" />
            <div className="w-8 h-8 rounded-full bg-slate-200/80 dark:bg-slate-800/80 motion-safe:animate-pulse" />
          </div>
        </div>
        {/* Minimal inline location verification status row */}
        <div className="max-w-5xl mx-auto px-4 h-10 flex items-center gap-2 text-xs font-semibold text-sky-700 dark:text-[#38BDF8]">
          <MapPin className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span role="status" aria-live="polite" className="truncate">
            {isBengali ? 'আপনার অবস্থান যাচাই করা হচ্ছে...' : 'Verifying your location...'}
          </span>
          <Loader2 className="w-3.5 h-3.5 shrink-0 motion-safe:animate-spin" aria-hidden="true" />
        </div>
      </header>

      <main className="flex-1 max-w-5xl w-full mx-auto px-4 sm:px-6 pt-4 pb-6 space-y-5">
        {/* Greeting skeleton */}
        <div className="space-y-2">
          <div className="h-6 w-48 rounded-lg bg-slate-200/90 dark:bg-[#132940] motion-safe:animate-pulse" />
          <div className="h-4 w-64 rounded-lg bg-slate-200/70 dark:bg-[#102337] motion-safe:animate-pulse" />
        </div>

        {/* Search bar skeleton */}
        <div className="h-[52px] w-full rounded-2xl bg-white dark:bg-[#102337] border border-slate-200/80 dark:border-white/10 motion-safe:animate-pulse" />

        {/* Real accessible Emergency Help button */}
        <button
          type="button"
          onClick={() => navigate('emergency')}
          className="w-full min-h-[60px] rounded-2xl px-4 py-3 bg-rose-50 dark:bg-[#2A1824] border border-rose-200/85 dark:border-rose-400/25 flex items-center justify-between gap-3 text-left cursor-pointer"
          aria-label={isBengali ? 'জরুরি সাহায্য খুলুন' : 'Open Emergency Help'}
        >
          <div className="flex items-center gap-3 min-w-0">
            <span className="w-10 h-10 rounded-xl bg-rose-500/15 text-rose-600 dark:text-rose-400 flex items-center justify-center shrink-0">
              <HeartPulse className="w-5 h-5" />
            </span>
            <div className="min-w-0">
              <span className="block text-[15px] font-extrabold text-[#0F172A] dark:text-[#F8FAFC] leading-snug">
                {isBengali ? 'জরুরি সাহায্য' : 'Emergency Help'}
              </span>
              <span className="block text-xs font-medium text-rose-700 dark:text-rose-300 leading-snug">
                {isBengali ? 'জরুরি সাহায্য' : 'Ambulance, Police, Fire & Blood'}
              </span>
            </div>
          </div>
          <ChevronRight className="w-5 h-5 text-rose-600 dark:text-rose-300 shrink-0" />
        </button>

        {/* Especially for You skeleton */}
        <div className="space-y-2.5">
          <div className="h-5 w-40 rounded-md bg-slate-200/90 dark:bg-[#132940] motion-safe:animate-pulse" />
          <div className="rounded-3xl bg-white dark:bg-[#102337] border border-slate-200/70 dark:border-white/10 p-4 space-y-3 motion-safe:animate-pulse">
            <div className="h-36 w-full rounded-2xl bg-slate-200/80 dark:bg-[#17314B]" />
            <div className="h-4 w-3/4 rounded bg-slate-200/80 dark:bg-[#17314B]" />
            <div className="h-3.5 w-1/2 rounded bg-slate-200/70 dark:bg-[#132940]" />
          </div>
        </div>

        {/* What's happening in JPG? headline-first skeleton */}
        <div className="space-y-2.5">
          <div className="h-5 w-44 rounded-md bg-slate-200/90 dark:bg-[#132940] motion-safe:animate-pulse" />
          <div className="rounded-2xl bg-white dark:bg-[#102337] border border-slate-200/70 dark:border-white/10 p-4 flex items-center justify-between gap-3 motion-safe:animate-pulse">
            <div className="flex-1 space-y-2">
              <div className="h-3 w-24 rounded-full bg-slate-200/80 dark:bg-[#17314B]" />
              <div className="h-4 w-full rounded bg-slate-200/80 dark:bg-[#17314B]" />
              <div className="h-4 w-2/3 rounded bg-slate-200/70 dark:bg-[#132940]" />
            </div>
            <div className="w-[76px] h-[76px] rounded-xl bg-slate-200/80 dark:bg-[#17314B] shrink-0" />
          </div>
        </div>

        {/* 3x2 service grid skeleton */}
        <div className="grid grid-cols-3 gap-2.5">
          {Array.from({ length: 6 }, (_, i) => (
            <div
              key={i}
              className="h-[88px] rounded-2xl bg-white dark:bg-[#102337] border border-slate-200/70 dark:border-white/10 motion-safe:animate-pulse"
            />
          ))}
        </div>
      </main>
    </div>
  );
}
