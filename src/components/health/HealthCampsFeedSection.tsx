import React, { useMemo, useState } from 'react';
import {
  Building2,
  Calendar,
  CalendarPlus,
  CheckCircle2,
  ChevronRight,
  Clock,
  MapPin,
  ShieldCheck,
  Syringe,
  Users
} from 'lucide-react';
import type { HealthCamp, HealthCampRegistration } from '../../types/healthConnect';
import { DEFAULT_HEALTH_POSTER } from '../../services/healthConnectService';
import { getDistance } from '../../utils/location';

export type HealthCampFilter = 'all' | 'vaccination' | 'checkup' | 'diagnostic' | 'nearby' | 'upcoming';

interface HealthCampsFeedSectionProps {
  camps: HealthCamp[];
  userLocation?: { lat: number; lng: number } | null;
  registrationsMap: Record<string, HealthCampRegistration>;
  isBengali: boolean;
  compactStrip?: boolean;
  onSelectCamp: (camp: HealthCamp) => void;
  onExploreAll?: () => void;
  onOrganizeCamp: () => void;
}

const STATUS_STYLE: Record<string, string> = {
  published: 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border-emerald-200/80 dark:border-emerald-800/50',
  ongoing: 'bg-sky-50 dark:bg-sky-950/60 text-[#007AFF] dark:text-sky-300 border-sky-200/80 dark:border-sky-800/50',
  completed: 'bg-slate-100 dark:bg-white/10 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-white/10',
  cancelled: 'bg-red-50 dark:bg-red-950/50 text-red-700 dark:text-red-300 border-red-200 dark:border-red-800/50',
  pending_review: 'bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-800/50',
  draft: 'bg-slate-100 dark:bg-white/10 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-white/10',
  rejected: 'bg-red-50 dark:bg-red-950/50 text-red-700 dark:text-red-300 border-red-200 dark:border-red-800/50'
};

export const HealthCampsFeedSection: React.FC<HealthCampsFeedSectionProps> = ({
  camps,
  userLocation,
  registrationsMap,
  isBengali,
  compactStrip = false,
  onSelectCamp,
  onExploreAll,
  onOrganizeCamp
}) => {
  const [filter, setFilter] = useState<HealthCampFilter>('all');
  const todayStr = new Date().toISOString().slice(0, 10);

  const enriched = useMemo(() => {
    return camps.map((c) => {
      const distanceKm =
        userLocation && Number.isFinite(c.lat) && Number.isFinite(c.lng)
          ? getDistance(userLocation.lat, userLocation.lng, c.lat, c.lng)
          : null;
      return { camp: c, distanceKm };
    });
  }, [camps, userLocation]);

  const filtered = useMemo(() => {
    const list = enriched.filter(({ camp, distanceKm }) => {
      if (filter === 'vaccination') return Boolean(camp.isVaccinationCamp || camp.category === 'Vaccination');
      if (filter === 'checkup') return camp.category === 'General Health Check-up' || camp.category === 'Eye Check-up' || camp.category === 'Dental Health';
      if (filter === 'diagnostic') return camp.category === 'Diabetes Screening' || camp.category === 'Cardiac Health';
      if (filter === 'nearby') return (distanceKm === null || distanceKm <= 15) && camp.status !== 'cancelled' && camp.status !== 'completed';
      if (filter === 'upcoming') return camp.eventDate >= todayStr && (camp.status === 'published' || camp.status === 'ongoing');
      return compactStrip ? camp.status !== 'cancelled' && (camp.eventDate >= todayStr || camp.status === 'ongoing') : true;
    });

    return list.sort((a, b) => {
      const livePriority = (s: string) => (s === 'ongoing' ? 0 : s === 'published' ? 1 : s === 'completed' ? 2 : 3);
      const sp = livePriority(a.camp.status) - livePriority(b.camp.status);
      if (sp !== 0) return sp;
      const dp = (a.camp.eventDate || '').localeCompare(b.camp.eventDate || '');
      if (dp !== 0) return dp;
      return (a.distanceKm ?? 999) - (b.distanceKm ?? 999);
    });
  }, [enriched, filter, todayStr, compactStrip]);

  const renderCard = ({ camp, distanceKm }: { camp: HealthCamp; distanceKm: number | null }, idx: number) => {
    const myReg = registrationsMap[camp.id];
    const hasJoined = myReg && myReg.intent !== 'withdrawn';
    const totalCount = (camp.interestedCount || 0) + (camp.registeredCount || 0);

    return (
      <article
        key={camp.id}
        style={{ animationDelay: `${Math.min(idx, 5) * 45}ms` }}
        className={`animate-fade-up rounded-2xl bg-white dark:bg-[#0F1E3A] border border-sky-100/90 dark:border-white/10 shadow-xs overflow-hidden flex flex-col transition-all hover:border-sky-300 dark:hover:border-sky-700/60 ${
          compactStrip ? 'min-w-[290px] max-w-[320px] shrink-0 snap-start' : 'w-full'
        }`}
      >
        <button
          type="button"
          onClick={() => onSelectCamp(camp)}
          className="text-left flex-1 flex flex-col cursor-pointer group"
        >
          <div className="relative aspect-[16/9] bg-sky-50 dark:bg-white/5 overflow-hidden w-full">
            <img
              src={camp.bannerUrl || DEFAULT_HEALTH_POSTER}
              alt={camp.title}
              className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform duration-300"
              loading="lazy"
            />
            <div className="absolute top-2.5 left-2.5 flex items-center gap-1.5">
              <span
                className={`px-2 py-0.5 rounded-md border text-[11px] font-bold capitalize shadow-xs ${
                  STATUS_STYLE[camp.status] || STATUS_STYLE.published
                }`}
              >
                {camp.status === 'published' ? 'Verified' : camp.status.replace('_', ' ')}
              </span>
              {camp.isVaccinationCamp && (
                <span className="px-2 py-0.5 rounded-md bg-rose-500 text-white text-[11px] font-bold inline-flex items-center gap-1 shadow-xs">
                  <Syringe className="w-3 h-3" /> {camp.vaccineName || 'Vaccination'}
                </span>
              )}
            </div>
          </div>

          <div className="p-4 space-y-2.5 flex-1 flex flex-col">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-bold text-[#007AFF] dark:text-sky-300 uppercase tracking-wider">
                {camp.category}
              </span>
              <span className={`text-[10px] font-extrabold px-2 py-0.5 rounded-full ${camp.isFreeOrSubsidized ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300' : 'bg-slate-100 text-slate-700 dark:bg-white/10 dark:text-slate-300'}`}>
                {camp.isFreeOrSubsidized ? 'Free / Subsidized' : camp.feeDetails || 'Paid'}
              </span>
            </div>

            <h4 className="text-sm sm:text-[15px] font-extrabold text-slate-900 dark:text-white leading-snug break-words">
              {camp.title}
            </h4>

            <p className="text-xs font-semibold text-slate-600 dark:text-slate-300">
              {camp.organizerOrg}
            </p>

            <div className="space-y-1 text-xs text-slate-600 dark:text-slate-300">
              <div className="flex items-center gap-1.5">
                <Calendar className="w-3.5 h-3.5 text-[#007AFF] shrink-0" />
                <span>
                  {camp.eventDate} · {camp.startTime} – {camp.endTime}
                </span>
              </div>
              <div className="flex items-start gap-1.5">
                <MapPin className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
                <span className="break-words">
                  {camp.venueName}, {camp.locality}
                  {distanceKm !== null ? ` · ${distanceKm.toFixed(1)} km` : ''}
                </span>
              </div>
              <div className="flex items-start gap-1.5">
                <Building2 className="w-3.5 h-3.5 text-purple-600 dark:text-purple-400 shrink-0 mt-0.5" />
                <span className="break-words text-slate-700 dark:text-slate-200 font-medium">
                  {camp.partnerHospitalName}
                </span>
              </div>
            </div>

            <div className="pt-2 mt-auto border-t border-slate-100 dark:border-white/10 flex items-center justify-between gap-2 text-xs">
              <span className="inline-flex items-center gap-1 font-semibold text-slate-600 dark:text-slate-300">
                <Users className="w-3.5 h-3.5 text-[#007AFF]" />
                {totalCount > 0 ? `${totalCount} registered` : 'Open registration'}
              </span>
              <span className="inline-flex items-center gap-1 font-bold text-[#007AFF] dark:text-sky-300">
                {hasJoined ? (
                  <>
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" /> Registered
                  </>
                ) : (
                  <>
                    View Details <ChevronRight className="w-3.5 h-3.5" />
                  </>
                )}
              </span>
            </div>
          </div>
        </button>
      </article>
    );
  };

  return (
    <section className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-sm sm:text-base font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
            <Syringe className="w-4 h-4 text-[#007AFF]" />
            <span>{isBengali ? 'টিকাদান ও স্বাস্থ্য শিবির' : 'Vaccination & Health Camps'}</span>
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {isBengali ? 'হাসপাতাল ও চিকিৎসকদের সহযোগিতায় আয়োজিত' : 'Verified health camps and vaccination outreach programmes'}
          </p>
        </div>

        <div className="flex items-center gap-2">
          {compactStrip && onExploreAll && (
            <button
              type="button"
              onClick={onExploreAll}
              className="min-h-[38px] rounded-xl bg-white dark:bg-[#0F1E3A] border border-slate-200 dark:border-white/10 px-3 py-1.5 text-xs font-bold text-[#007AFF] dark:text-sky-300 cursor-pointer"
            >
              {isBengali ? 'সব দেখুন' : 'Explore Camps'}
            </button>
          )}
          <button
            type="button"
            onClick={onOrganizeCamp}
            className="min-h-[38px] inline-flex items-center gap-1.5 rounded-xl bg-[#007AFF] hover:bg-blue-700 text-white px-3 py-1.5 text-xs font-bold cursor-pointer"
          >
            <CalendarPlus className="w-3.5 h-3.5" />
            <span>{isBengali ? 'শিবির করুন' : 'Organize a Camp'}</span>
          </button>
        </div>
      </div>

      {!compactStrip && (
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1">
          {(
            [
              { id: 'all', label: isBengali ? 'সব' : 'All' },
              { id: 'vaccination', label: isBengali ? 'টিকাদান' : 'Vaccination' },
              { id: 'checkup', label: isBengali ? 'স্বাস্থ্য পরীক্ষা' : 'Check-up' },
              { id: 'diagnostic', label: isBengali ? 'ডায়াগনস্টিক' : 'Diagnostic' },
              { id: 'nearby', label: isBengali ? 'নিকটবর্তী' : 'Nearby' },
              { id: 'upcoming', label: isBengali ? 'আসন্ন' : 'Upcoming' }
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setFilter(item.id)}
              className={`min-h-[40px] px-3.5 py-2 rounded-xl text-xs font-bold whitespace-nowrap border transition-colors cursor-pointer ${
                filter === item.id
                  ? 'bg-[#007AFF] border-[#007AFF] text-white shadow-xs'
                  : 'bg-white dark:bg-[#0F1E3A] border-slate-200 dark:border-white/10 text-slate-700 dark:text-slate-300'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      )}

      {filtered.length === 0 ? (
        <div className="rounded-[24px] bg-white dark:bg-[#0F1E3A] border border-sky-100 dark:border-white/10 p-5 sm:p-6 flex flex-col sm:flex-row items-center gap-4">
          <img
            src={DEFAULT_HEALTH_POSTER}
            alt="Health camp illustration"
            className="w-full sm:w-44 aspect-[16/9] object-cover rounded-2xl border border-sky-100 dark:border-white/10 shrink-0"
          />
          <div className="space-y-2 text-center sm:text-left flex-1">
            <h4 className="text-sm font-extrabold text-slate-900 dark:text-white">
              {isBengali ? 'বর্তমানে এই ফিল্টারে কোনো স্বাস্থ্য শিবির নেই' : 'No health camps listed for this filter'}
            </h4>
            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              {isBengali
                ? 'আপনার হাসপাতাল, ক্লাব বা সংস্থার স্বাস্থ্য শিবির বা টিকাদান ক্যাম্প জমা দিন।'
                : 'Organizing a health check-up or vaccination camp in Jalpaiguri? Submit your event details for verification.'}
            </p>
            <button
              type="button"
              onClick={onOrganizeCamp}
              className="min-h-[44px] inline-flex items-center gap-1.5 rounded-xl bg-[#007AFF] hover:bg-blue-700 text-white px-4 py-2 text-xs font-bold cursor-pointer"
            >
              <CalendarPlus className="w-4 h-4" />
              <span>{isBengali ? 'শিবিরের আয়োজন করুন' : 'Organize a Camp'}</span>
            </button>
          </div>
        </div>
      ) : compactStrip ? (
        <div className="flex gap-3 overflow-x-auto no-scrollbar snap-x snap-mandatory pb-2">
          {filtered.slice(0, 8).map((entry, idx) => renderCard(entry, idx))}
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2">
          {filtered.map((entry, idx) => renderCard(entry, idx))}
        </div>
      )}
    </section>
  );
};
