import React from 'react';
import {
  Stethoscope,
  Pill,
  Hospital,
  FlaskConical,
  Syringe,
  CalendarPlus,
  ShieldCheck,
  Compass
} from 'lucide-react';
import { HEALTH_HERO_ILLUSTRATION } from '../../services/healthConnectService';

interface HealthHeroAndActionsProps {
  isBengali: boolean;
  activeCampsCount: number;
  onSelectCategory: (tab: string) => void;
  onOrganizeCamp: () => void;
}

export const HealthHeroAndActions: React.FC<HealthHeroAndActionsProps> = ({
  isBengali,
  activeCampsCount,
  onSelectCategory,
  onOrganizeCamp
}) => {
  return (
    <div className="space-y-4">
      {/* Cyan/Light-Blue Gradient Hero Banner */}
      <section className="relative overflow-hidden rounded-[26px] border border-sky-200/80 dark:border-sky-900/40 bg-gradient-to-br from-cyan-50 via-white to-sky-50 dark:from-[#0F1E3A] dark:via-[#0F172A] dark:to-[#0B132B] shadow-sm transition-colors">
        <div className="grid gap-4 p-4 sm:p-5 md:grid-cols-[1.2fr_0.9fr] md:items-center">
          <div className="space-y-3 min-w-0">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-2xl bg-cyan-100 dark:bg-cyan-950/70 border border-cyan-200/80 dark:border-cyan-800/50 flex items-center justify-center shrink-0">
                <Stethoscope className="w-4 h-4 text-[#007AFF] dark:text-cyan-400" />
              </div>
              <div className="min-w-0">
                <p className="text-[11px] font-bold uppercase tracking-wider text-[#007AFF] dark:text-cyan-300">
                  {isBengali ? 'এমওয়াইজেপিজি হেলথ' : 'MYJPG Health'}
                </p>
                <p className="text-xs text-slate-600 dark:text-slate-300 truncate">
                  {activeCampsCount} {isBengali ? 'আসন্ন স্বাস্থ্য ও টিকাদান শিবির' : 'verified health & vaccination camps'}
                </p>
              </div>
            </div>

            <div className="space-y-1.5">
              <h2 className="text-xl sm:text-2xl font-extrabold tracking-tight text-slate-900 dark:text-white leading-tight">
                {isBengali ? 'উন্নত চিকিৎসা, আপনার আরও কাছে।' : 'Better care, closer to you.'}
              </h2>
              <p className="text-xs sm:text-sm font-medium text-slate-600 dark:text-slate-300 leading-relaxed">
                {isBengali
                  ? 'আপনার এলাকার বিশ্বস্ত চিকিৎসক, ফার্মেসি, হাসপাতাল এবং স্বাস্থ্য শিবির খুঁজুন।'
                  : 'Find healthcare services, doctors, pharmacies, and health camps in your neighbourhood.'}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 pt-0.5">
              <button
                type="button"
                onClick={() => onSelectCategory('doctors')}
                className="min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#007AFF] hover:bg-blue-700 text-white px-4 py-2.5 text-xs font-bold shadow-sm transition-transform active:scale-[0.98] cursor-pointer"
              >
                <Compass className="w-4 h-4" />
                <span>{isBengali ? 'ডাক্তার খুঁজুন' : 'Explore Doctors'}</span>
              </button>
              <button
                type="button"
                onClick={onOrganizeCamp}
                className="min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-xl bg-white dark:bg-[#132544] border border-sky-200 dark:border-sky-800/50 text-sky-700 dark:text-sky-200 hover:bg-sky-50 dark:hover:bg-sky-950/40 px-3.5 py-2.5 text-xs font-bold transition-transform active:scale-[0.98] cursor-pointer"
              >
                <CalendarPlus className="w-4 h-4" />
                <span>{isBengali ? 'স্বাস্থ্য শিবির আয়োজন' : 'Organize Camp'}</span>
              </button>
            </div>
          </div>

          <div className="relative rounded-2xl overflow-hidden border border-sky-100 dark:border-white/10 bg-white dark:bg-[#0B132B] aspect-[16/9] shadow-xs">
            <img
              src={HEALTH_HERO_ILLUSTRATION}
              alt={isBengali ? 'জলপাইগুড়ি স্বাস্থ্য সেবা ও কমিউনিটি ক্যাম্প' : 'Jalpaiguri healthcare and community camp discovery'}
              className="w-full h-full object-cover"
              loading="eager"
            />
          </div>
        </div>
      </section>

      {/* Quick Healthcare Categories Grid */}
      <section aria-label={isBengali ? 'স্বাস্থ্য বিভাগ' : 'Healthcare Categories'} className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
        {[
          { id: 'doctors', label: isBengali ? 'ডাক্তার চেক-আপ' : 'Doctor Check-up', icon: <Stethoscope className="w-5 h-5 text-blue-600 dark:text-blue-400" />, bg: 'bg-blue-50 dark:bg-blue-950/60' },
          { id: 'pharmacies', label: isBengali ? 'মেডিকেল স্টোর' : 'Medical Stores', icon: <Pill className="w-5 h-5 text-cyan-600 dark:text-cyan-400" />, bg: 'bg-cyan-50 dark:bg-cyan-950/60' },
          { id: 'hospitals', label: isBengali ? 'হাসপাতাল ও ক্লিনিক' : 'Hospitals & Clinics', icon: <Hospital className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />, bg: 'bg-emerald-50 dark:bg-emerald-950/60' },
          { id: 'diagnostics', label: isBengali ? 'ডায়াগনস্টিক টেস্ট' : 'Diagnostic Tests', icon: <FlaskConical className="w-5 h-5 text-purple-600 dark:text-purple-400" />, bg: 'bg-purple-50 dark:bg-purple-950/60' },
          { id: 'vaccination', label: isBengali ? 'টিকাদান' : 'Vaccination', icon: <Syringe className="w-5 h-5 text-rose-600 dark:text-rose-400" />, bg: 'bg-rose-50 dark:bg-rose-950/60' },
          { id: 'camps', label: isBengali ? 'স্বাস্থ্য শিবির' : 'Health Camps', icon: <CalendarPlus className="w-5 h-5 text-sky-600 dark:text-sky-400" />, bg: 'bg-sky-50 dark:bg-sky-950/60' }
        ].map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => onSelectCategory(item.id)}
            className="min-h-[72px] flex flex-col items-center justify-center p-3 rounded-2xl bg-white dark:bg-[#0F1E3A] border border-sky-100/90 dark:border-white/10 hover:border-sky-300 dark:hover:border-sky-700/60 text-center shadow-xs transition-all active:scale-[0.98] cursor-pointer group"
          >
            <span className={`w-10 h-10 rounded-xl ${item.bg} flex items-center justify-center mb-1.5 transition-transform group-hover:scale-110`}>
              {item.icon}
            </span>
            <span className="text-xs font-extrabold text-slate-900 dark:text-white leading-snug">
              {item.label}
            </span>
          </button>
        ))}
      </section>
    </div>
  );
};
