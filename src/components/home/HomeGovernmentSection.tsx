import React from 'react';
import {
  ArrowRight,
  FileText,
  GraduationCap,
  HeartPulse,
  Home as HomeIcon,
  Landmark,
  Users,
  Wallet
} from 'lucide-react';
import { useLanguage } from '../../context/LanguageContext';
import { useNav } from '../../context/NavigationContext';

const GOV_CATEGORIES = [
  {
    id: 'gov-cat-education',
    section: 'scholarships',
    labelBn: 'ছাত্রছাত্রীদের জন্য',
    labelEn: 'Education & scholarships',
    icon: <GraduationCap className="w-5 h-5" />,
    surface: 'bg-indigo-50/90 dark:bg-[#19223B] border-indigo-200/70 dark:border-indigo-400/20',
    iconColor: 'text-indigo-700 dark:text-indigo-300'
  },
  {
    id: 'gov-cat-health',
    section: 'healthcare',
    labelBn: 'চিকিৎসার সুবিধা',
    labelEn: 'Healthcare schemes',
    icon: <HeartPulse className="w-5 h-5" />,
    surface: 'bg-rose-50/90 dark:bg-[#231D2D] border-rose-200/70 dark:border-rose-400/20',
    iconColor: 'text-rose-700 dark:text-rose-300'
  },
  {
    id: 'gov-cat-finance',
    section: 'loans',
    labelBn: 'আর্থিক সাহায্য',
    labelEn: 'Financial assistance',
    icon: <Wallet className="w-5 h-5" />,
    surface: 'bg-emerald-50/90 dark:bg-[#112A2A] border-emerald-200/70 dark:border-emerald-400/20',
    iconColor: 'text-emerald-700 dark:text-emerald-300'
  },
  {
    id: 'gov-cat-docs',
    section: 'documents',
    labelBn: 'সরকারি নথিপত্র',
    labelEn: 'Government documents',
    icon: <FileText className="w-5 h-5" />,
    surface: 'bg-amber-50/90 dark:bg-[#26231F] border-amber-200/70 dark:border-amber-400/20',
    iconColor: 'text-amber-700 dark:text-amber-300'
  },
  {
    id: 'gov-cat-pension',
    section: 'pension-insurance',
    labelBn: 'পেনশন ও ভাতা',
    labelEn: 'Pension & allowances',
    icon: <Users className="w-5 h-5" />,
    surface: 'bg-sky-50/90 dark:bg-[#112640] border-sky-200/70 dark:border-sky-400/20',
    iconColor: 'text-sky-700 dark:text-sky-300'
  },
  {
    id: 'gov-cat-land',
    section: 'land-property',
    labelBn: 'জমি ও বাড়ি',
    labelEn: 'Land & property',
    icon: <HomeIcon className="w-5 h-5" />,
    surface: 'bg-cyan-50/90 dark:bg-[#10293B] border-cyan-200/70 dark:border-cyan-400/20',
    iconColor: 'text-cyan-700 dark:text-cyan-300'
  }
];

export const HomeGovernmentSection: React.FC = React.memo(() => {
  const { navigate } = useNav();
  const { isBengali } = useLanguage();

  return (
    <section id="home-government-section" className="space-y-3" aria-label={isBengali ? 'জনপ্রিয় সরকারি পরিষেবা' : 'Popular Government Services'}>
      <div className="px-0.5">
        <h2 className="text-[17px] font-extrabold text-[#0F172A] dark:text-[#F8FAFC] tracking-tight">
          {isBengali ? 'জনপ্রিয় সরকারি পরিষেবা' : 'Popular Government Services'}
        </h2>
      </div>

      {/* Light-blue gradient citizen banner */}
      <div className="rounded-[20px] p-4 sm:p-5 bg-gradient-to-br from-sky-50 via-cyan-50/70 to-blue-50 dark:from-[#102944] dark:via-[#102337] dark:to-[#0C1D30] border border-sky-200/80 dark:border-[#009DDB]/25">
        <div className="flex items-start justify-between gap-3">
          <div className="space-y-1 min-w-0">
            <h3 className="text-[15px] sm:text-base font-extrabold text-[#0F172A] dark:text-[#F8FAFC] leading-snug">
              সরকারি পরিষেবা এখন আপনার হাতের মুঠোয়
            </h3>
            <p className="text-xs text-slate-600 dark:text-[#A8BDD0] leading-relaxed">
              {isBengali
                ? 'সরকারি প্রকল্প, যোগ্যতা ও আবেদনের সঠিক নির্দেশিকা খুঁজুন।'
                : 'Find schemes, benefits and application guidance.'}
            </p>
          </div>
          <div className="w-10 h-10 rounded-xl bg-[#009DDB]/12 text-[#0077B6] dark:text-[#22D3EE] flex items-center justify-center shrink-0">
            <Landmark className="w-5 h-5" />
          </div>
        </div>
      </div>

      {/* 6 Recognizable Government Service Category Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 sm:gap-3">
        {GOV_CATEGORIES.map((cat) => (
          <button
            key={cat.id}
            type="button"
            onClick={() => navigate('government', { section: cat.section })}
            className={`min-h-[96px] rounded-[18px] p-3.5 border text-left flex flex-col justify-between gap-2.5 transition-transform duration-150 active:scale-[0.98] hover:border-[#009DDB] dark:hover:border-[#22D3EE]/50 cursor-pointer ${cat.surface}`}
          >
            <span className={cat.iconColor}>{cat.icon}</span>
            <div className="space-y-0.5">
              <span className="block text-[13px] font-bold text-[#0F172A] dark:text-[#F8FAFC] leading-snug">
                {cat.labelBn}
              </span>
              <span className="block text-[11px] text-slate-600 dark:text-[#A8BDD0] leading-snug">
                {cat.labelEn}
              </span>
            </div>
          </button>
        ))}
      </div>

      {/* Explore All Government Services */}
      <button
        type="button"
        onClick={() => navigate('government')}
        className="w-full min-h-[48px] px-4 py-3 rounded-2xl bg-sky-50 dark:bg-[#102944] border border-sky-200/80 dark:border-[#009DDB]/35 text-[#0369A1] dark:text-[#7DD3FC] hover:bg-sky-100/80 dark:hover:bg-[#153556] transition-colors cursor-pointer flex flex-col items-center justify-center"
      >
        <span className="text-xs sm:text-[13px] font-extrabold inline-flex items-center gap-1.5">
          <span>
            {isBengali ? 'সব সরকারি পরিষেবা দেখুন' : 'Explore All Government Services'}
          </span>
          <ArrowRight className="w-4 h-4" />
        </span>
        <span className="text-[11px] text-slate-600 dark:text-[#A8BDD0] mt-0.5">
          {isBengali ? 'আপনার জন্য সরকারি সুবিধা খুঁজুন' : 'Find potentially relevant schemes & help centres'}
        </span>
      </button>
    </section>
  );
});

HomeGovernmentSection.displayName = 'HomeGovernmentSection';
