import React from 'react';
import { ArrowRight } from 'lucide-react';
import { HealthServiceIllustration } from './HealthServiceIllustration';

const services = [
  ['doctors', 'Doctor Check-up', 'ডাক্তার চেক-আপ', 'bg-blue-100 dark:bg-blue-950'],
  ['pharmacies', 'Medical Stores', 'মেডিকেল স্টোর', 'bg-cyan-100 dark:bg-cyan-950'],
  ['hospitals', 'Hospitals & Clinics', 'হাসপাতাল ও ক্লিনিক', 'bg-emerald-100 dark:bg-emerald-950'],
  ['diagnostics', 'Diagnostic Tests', 'রোগ নির্ণয় পরীক্ষা', 'bg-violet-100 dark:bg-violet-950'],
  ['vaccination', 'Vaccination', 'টিকাদান', 'bg-fuchsia-100 dark:bg-fuchsia-950'],
  ['camps', 'Health Camps', 'স্বাস্থ্য শিবির', 'bg-sky-100 dark:bg-sky-950'],
  ['ambulance', 'Ambulance', 'অ্যাম্বুলেন্স', 'bg-orange-100 dark:bg-orange-950'],
  ['blood', 'Blood Bank', 'ব্লাড ব্যাংক', 'bg-rose-100 dark:bg-rose-950'],
  ['all', 'All Services', 'সব পরিষেবা', 'bg-slate-100 dark:bg-slate-800'],
];

export function HealthHeroAndActions({ isBengali, activeCategory, onSelectCategory, showBanner = false, onExplore }:
  { isBengali: boolean; activeCategory: string; onSelectCategory: (id: string) => void; showBanner?: boolean; onExplore?: () => void }) {
  return <div className="grid gap-3">
    {showBanner && <section className="flex min-h-25 items-center justify-between gap-2 overflow-hidden rounded-2xl border border-sky-200 bg-linear-to-r from-sky-100 to-cyan-100 pl-4 pr-2 text-slate-900 dark:border-sky-800 dark:from-[#132e53] dark:to-[#10394c] dark:text-white">
      <div className="py-2">
        <h2 className="text-lg font-extrabold leading-tight">{isBengali ? 'উন্নত চিকিৎসা, কাছেই' : 'Better care, nearby.'}</h2>
        <button type="button" onClick={onExplore} className="inline-flex min-h-12 items-center gap-1 font-bold text-sky-800 dark:text-sky-200">
          {isBengali ? 'কাছাকাছি দেখুন' : 'Explore Nearby'} <ArrowRight size={17} aria-hidden="true" />
        </button>
      </div>
      <HealthServiceIllustration kind="doctors" className="h-22 w-24 shrink-0 motion-safe:animate-fade-up" />
    </section>}
    <section aria-label={isBengali ? 'স্বাস্থ্য বিভাগ' : 'Healthcare services'} className="grid grid-cols-2 gap-2 min-[345px]:grid-cols-3">
      {services.map(([id, en, bn, color]) => <button type="button" key={id} onClick={() => onSelectCategory(id)}
        aria-pressed={activeCategory === id} className={`flex min-h-22 flex-col items-center justify-center gap-1 rounded-xl border border-slate-200 px-1.5 py-2 text-center text-sm font-bold leading-tight text-slate-900 aria-pressed:border-sky-600 motion-safe:transition-transform motion-safe:active:scale-[.97] dark:border-white/10 dark:text-white ${color}`}>
        <HealthServiceIllustration kind={id} className="h-10 w-11" />
        {isBengali ? bn : en}
      </button>)}
    </section>
  </div>;
}
