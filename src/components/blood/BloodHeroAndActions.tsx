import React from 'react';
import {
  Building2,
  CalendarPlus,
  Droplet,
  HeartHandshake,
  Search,
  Siren,
  UserCheck
} from 'lucide-react';
import { BLOOD_HERO_ILLUSTRATION } from '../../services/bloodConnectService';

interface BloodHeroAndActionsProps {
  isBengali: boolean;
  isDonorRegistered: boolean;
  activeRequestsCount: number;
  liveCampsCount: number;
  onBecomeDonor: () => void;
  onRequestBlood: () => void;
  onFindDonors: () => void;
  onOpenBloodBanks: () => void;
  onOrganizeCamp: () => void;
}

export const BloodHeroAndActions: React.FC<BloodHeroAndActionsProps> = ({
  isBengali,
  isDonorRegistered,
  activeRequestsCount,
  liveCampsCount,
  onBecomeDonor,
  onRequestBlood,
  onFindDonors,
  onOpenBloodBanks,
  onOrganizeCamp
}) => {
  return (
    <div className="space-y-4">
      {/* Blush/White Light Mode & Refined Deep Navy Dark Mode Hero */}
      <section className="relative overflow-hidden rounded-[26px] border border-rose-200/80 dark:border-rose-900/40 bg-gradient-to-br from-[#FFF5F6] via-white to-[#FFEFF1] dark:from-[#0F1E3A] dark:via-[#0F172A] dark:to-[#221324] shadow-sm transition-colors">
        <div className="grid gap-4 p-4 sm:p-5 md:grid-cols-[1.2fr_0.9fr] md:items-center">
          <div className="space-y-3 min-w-0">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-2xl bg-rose-100 dark:bg-rose-950/70 border border-rose-200/80 dark:border-rose-800/50 flex items-center justify-center shrink-0">
                <Droplet className="w-4 h-4 text-[#D92D47] dark:text-rose-400 fill-current animate-blood-drop" />
              </div>
              <div className="min-w-0">
                <p className="text-[11px] font-bold uppercase tracking-wider text-[#B91C1C] dark:text-rose-300">
                  {isBengali ? 'এমওয়াইজেপিজি ব্লাড কানেক্ট' : 'MYJPG Blood Connect'}
                </p>
                <p className="text-xs text-slate-600 dark:text-slate-300 truncate">
                  {activeRequestsCount} {isBengali ? 'জরুরি অনুরোধ' : 'active needs'} · {liveCampsCount}{' '}
                  {isBengali ? 'রক্তদান শিবির' : 'verified camps'}
                </p>
              </div>
            </div>

            <div className="space-y-1.5">
              <h2 className="text-xl sm:text-2xl font-extrabold tracking-tight text-slate-900 dark:text-white leading-tight">
                {isBengali ? 'কারও বেঁচে থাকার কারণ হয়ে উঠুন।' : "Be someone's reason to live."}
              </h2>
              <p className="text-xs sm:text-sm font-medium text-slate-600 dark:text-slate-300 leading-relaxed">
                {isBengali
                  ? 'একটি সুস্থ জলপাইগুড়ি আমাদের হাত ধরেই শুরু হয়।'
                  : 'A healthier Jalpaiguri begins with us.'}
              </p>
            </div>

            {/* Subtle animated ECG Heartbeat Line */}
            <div className="py-1" aria-hidden="true">
              <svg viewBox="0 0 260 28" className="w-full max-w-[240px] h-6 overflow-visible">
                <path
                  d="M0 15 H55 L64 8 L72 22 L81 3 L90 25 L98 15 H150 L158 10 L165 20 L172 15 H260"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  className="text-rose-200 dark:text-rose-900/60"
                />
                <path
                  d="M0 15 H55 L64 8 L72 22 L81 3 L90 25 L98 15 H150 L158 10 L165 20 L172 15 H260"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.1"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  className="text-[#E11D48] dark:text-rose-400 animate-ecg-line"
                />
              </svg>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 pt-0.5">
              <button
                type="button"
                onClick={onBecomeDonor}
                className="min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#E11D48] hover:bg-[#BE123C] text-white px-4 py-2.5 text-xs font-bold shadow-sm transition-transform active:scale-[0.98] cursor-pointer"
              >
                {isDonorRegistered ? <UserCheck className="w-4 h-4" /> : <HeartHandshake className="w-4 h-4" />}
                <span>
                  {isDonorRegistered
                    ? isBengali
                      ? 'রক্তদাতা প্রোফাইল আপডেট'
                      : 'Manage Donor Status'
                    : isBengali
                      ? 'রক্তদাতা হিসেবে যোগ দিন'
                      : 'Become a Donor'}
                </span>
              </button>
              <button
                type="button"
                onClick={onOrganizeCamp}
                className="min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-xl bg-white dark:bg-[#132544] border border-rose-200 dark:border-rose-800/50 text-rose-700 dark:text-rose-200 hover:bg-rose-50 dark:hover:bg-rose-950/40 px-3.5 py-2.5 text-xs font-bold transition-transform active:scale-[0.98] cursor-pointer"
              >
                <CalendarPlus className="w-4 h-4" />
                <span>{isBengali ? 'শিবিরের আয়োজন করুন' : 'Organize Camp'}</span>
              </button>
            </div>
          </div>

          {/* Crisp Community Illustration */}
          <div className="relative rounded-2xl overflow-hidden border border-rose-100 dark:border-white/10 bg-white dark:bg-[#0B132B] aspect-[16/9] shadow-xs">
            <img
              src={BLOOD_HERO_ILLUSTRATION}
              alt={isBengali ? 'জলপাইগুড়ি রক্তদান ও কমিউনিটি সহায়তা' : 'Community blood donation support in Jalpaiguri'}
              className="w-full h-full object-cover"
              loading="eager"
            />
          </div>
        </div>
      </section>

      {/* 4 Compact Quick Action Cards */}
      <section aria-label={isBengali ? 'দ্রুত পদক্ষেপ' : 'Quick Actions'} className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
        <button
          type="button"
          onClick={onRequestBlood}
          className="min-h-[44px] flex items-center gap-3 rounded-2xl bg-white dark:bg-[#0F1E3A] border border-rose-100 dark:border-white/10 hover:border-rose-300 dark:hover:border-rose-700/60 p-3 text-left shadow-xs transition-all active:scale-[0.98] cursor-pointer"
        >
          <span className="w-10 h-10 rounded-xl bg-rose-50 dark:bg-rose-950/60 text-[#E11D48] dark:text-rose-400 flex items-center justify-center shrink-0">
            <Siren className="w-5 h-5" />
          </span>
          <span className="min-w-0">
            <span className="block text-xs font-extrabold text-slate-900 dark:text-white leading-snug">
              {isBengali ? 'রক্তের অনুরোধ' : 'Request Blood'}
            </span>
            <span className="block text-[11px] text-slate-500 dark:text-slate-400 leading-tight">
              {isBengali ? 'জরুরি পোস্ট' : 'Urgent appeal'}
            </span>
          </span>
        </button>

        <button
          type="button"
          onClick={onFindDonors}
          className="min-h-[44px] flex items-center gap-3 rounded-2xl bg-white dark:bg-[#0F1E3A] border border-slate-200/80 dark:border-white/10 hover:border-sky-300 dark:hover:border-sky-700/60 p-3 text-left shadow-xs transition-all active:scale-[0.98] cursor-pointer"
        >
          <span className="w-10 h-10 rounded-xl bg-sky-50 dark:bg-sky-950/60 text-[#007AFF] dark:text-sky-400 flex items-center justify-center shrink-0">
            <Search className="w-5 h-5" />
          </span>
          <span className="min-w-0">
            <span className="block text-xs font-extrabold text-slate-900 dark:text-white leading-snug">
              {isBengali ? 'দাতা খুঁজুন' : 'Find Donors'}
            </span>
            <span className="block text-[11px] text-slate-500 dark:text-slate-400 leading-tight">
              {isBengali ? 'সম্মতিপ্রাপ্ত তালিকা' : 'Opted-in help'}
            </span>
          </span>
        </button>

        <button
          type="button"
          onClick={onOpenBloodBanks}
          className="min-h-[44px] flex items-center gap-3 rounded-2xl bg-white dark:bg-[#0F1E3A] border border-slate-200/80 dark:border-white/10 hover:border-sky-300 dark:hover:border-sky-700/60 p-3 text-left shadow-xs transition-all active:scale-[0.98] cursor-pointer"
        >
          <span className="w-10 h-10 rounded-xl bg-sky-50 dark:bg-sky-950/60 text-[#007AFF] dark:text-sky-400 flex items-center justify-center shrink-0">
            <Building2 className="w-5 h-5" />
          </span>
          <span className="min-w-0">
            <span className="block text-xs font-extrabold text-slate-900 dark:text-white leading-snug">
              {isBengali ? 'ব্লাড ব্যাংক' : 'Blood Banks'}
            </span>
            <span className="block text-[11px] text-slate-500 dark:text-slate-400 leading-tight">
              {isBengali ? 'সরকারি ও অনুমোদিত' : 'Verified centres'}
            </span>
          </span>
        </button>

        <button
          type="button"
          onClick={onOrganizeCamp}
          className="min-h-[44px] flex items-center gap-3 rounded-2xl bg-white dark:bg-[#0F1E3A] border border-rose-100 dark:border-white/10 hover:border-rose-300 dark:hover:border-rose-700/60 p-3 text-left shadow-xs transition-all active:scale-[0.98] cursor-pointer"
        >
          <span className="w-10 h-10 rounded-xl bg-rose-50 dark:bg-rose-950/60 text-[#E11D48] dark:text-rose-400 flex items-center justify-center shrink-0">
            <CalendarPlus className="w-5 h-5" />
          </span>
          <span className="min-w-0">
            <span className="block text-xs font-extrabold text-slate-900 dark:text-white leading-snug">
              {isBengali ? 'শিবির আয়োজন' : 'Organize Camp'}
            </span>
            <span className="block text-[11px] text-slate-500 dark:text-slate-400 leading-tight">
              {isBengali ? 'কমিউনিটি ড্রাইভ' : 'Host blood drive'}
            </span>
          </span>
        </button>
      </section>
    </div>
  );
};
