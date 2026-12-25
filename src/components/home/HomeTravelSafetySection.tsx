import React, { useEffect, useState } from 'react';
import {
  Activity,
  ArrowRight,
  ArrowUpRight,
  Car,
  ChevronRight,
  CloudRain,
  CloudSun,
  Flag,
  ShieldCheck,
  Waves
} from 'lucide-react';
import { useLanguage } from '../../context/LanguageContext';
import { useNav } from '../../context/NavigationContext';
import { apiUrl } from '../../lib/apiUrl';

interface WeatherSnapshot {
  available: boolean;
  temperatureC?: number;
  label?: string;
  labelBn?: string;
}

interface WaterStatus {
  available: boolean;
  verifiedCount: number;
}

interface DisasterStatus {
  available: boolean;
  activeWarningCount: number;
  quakeCount: number;
  maxQuakeMag?: number;
}

export const HomeTravelSafetySection: React.FC = React.memo(() => {
  const { navigate } = useNav();
  const { isBengali } = useLanguage();
  const [weather, setWeather] = useState<WeatherSnapshot | null>(null);
  const [water, setWater] = useState<WaterStatus | null>(null);
  const [disaster, setDisaster] = useState<DisasterStatus | null>(null);

  useEffect(() => {
    let active = true;

    // 1. Live Jalpaiguri weather
    fetch(apiUrl('/api/krishi/weather'))
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!active) return;
        if (data?.available && data.current) {
          setWeather({
            available: true,
            temperatureC:
              typeof data.current.temperatureC === 'number'
                ? data.current.temperatureC
                : undefined,
            label: data.current.weatherLabel || undefined,
            labelBn: data.current.weatherLabelBn || undefined
          });
        } else {
          setWeather({ available: false });
        }
      })
      .catch(() => {
        if (active) setWeather({ available: false });
      });

    // 2. Verified local waterlogging / flood reports
    fetch(apiUrl('/api/alerts/waterlogging-live'))
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!active) return;
        if (!data || !data.available) {
          setWater({ available: false, verifiedCount: 0 });
          return;
        }
        const incidents = Array.isArray(data.incidents) ? data.incidents : [];
        setWater({ available: true, verifiedCount: incidents.length });
      })
      .catch(() => {
        if (active) setWater({ available: false, verifiedCount: 0 });
      });

    // 3. Official NDMA SACHET alerts + regional USGS earthquakes
    Promise.all([
      fetch(apiUrl('/api/city/safety/monitor'))
        .then((res) => (res.ok ? res.json() : null))
        .catch(() => null),
      fetch(apiUrl('/api/city/hazards/earthquakes'))
        .then((res) => (res.ok ? res.json() : null))
        .catch(() => null)
    ]).then(([monitorData, quakeData]) => {
      if (!active) return;
      const sachetSource = Array.isArray(monitorData?.sources)
        ? monitorData.sources.find((s: any) => s?.id === 'ndma-sachet-cap')
        : null;
      const sachetItems = Array.isArray(sachetSource?.items) ? sachetSource.items : [];
      const sachetAvailable = Boolean(
        sachetSource && ['available', 'partial'].includes(String(sachetSource.state))
      );
      const activeWarnings = sachetItems.filter((a: any) =>
        ['Warning', 'Critical', 'Watch'].includes(String(a?.severity || ''))
      ).length;

      const quakeItems = Array.isArray(quakeData?.items) ? quakeData.items : [];
      const quakeAvailable = Boolean(quakeData?.available);
      const maxMag = quakeItems.reduce((m: number, q: any) => {
        const mag = Number(q?.magnitude);
        return Number.isFinite(mag) && mag > m ? mag : m;
      }, 0);

      setDisaster({
        available: sachetAvailable || quakeAvailable,
        activeWarningCount: activeWarnings,
        quakeCount: quakeItems.length,
        maxQuakeMag: maxMag > 0 ? maxMag : undefined
      });
    });

    return () => {
      active = false;
    };
  }, []);

  // Concise, honest Weather line
  const weatherStatus =
    weather === null
      ? isBengali
        ? 'দেখা হচ্ছে…'
        : 'Checking…'
      : weather.available && typeof weather.temperatureC === 'number'
        ? `${Math.round(weather.temperatureC)}°C${
            weather.label || weather.labelBn
              ? ` · ${isBengali ? weather.labelBn || weather.label : weather.label}`
              : ''
          }`
        : isBengali
          ? 'তথ্য এখন নেই'
          : 'Live data unavailable';

  // Concise, honest Flood / Waterlogging line (never claims "All Clear" if unavailable)
  const floodStatus =
    water === null
      ? isBengali
        ? 'দেখা হচ্ছে…'
        : 'Checking…'
      : !water.available
        ? isBengali
          ? 'তথ্য এখন নেই'
          : 'Live data unavailable'
        : water.verifiedCount > 0
          ? isBengali
            ? `${water.verifiedCount}টি যাচাইকৃত রিপোর্ট`
            : `${water.verifiedCount} verified ${water.verifiedCount === 1 ? 'report' : 'reports'}`
          : isBengali
            ? 'সর্বশেষ আপডেট দেখুন'
            : 'Check latest updates';

  // Concise, honest Disaster Alerts line
  const hasUrgentOfficial = Boolean(disaster?.available && disaster.activeWarningCount > 0);
  const disasterStatus =
    disaster === null
      ? isBengali
        ? 'দেখা হচ্ছে…'
        : 'Checking…'
      : !disaster.available
        ? isBengali
          ? 'তথ্য এখন নেই'
          : 'Live data unavailable'
        : disaster.activeWarningCount > 0
          ? isBengali
            ? `${disaster.activeWarningCount}টি সরকারি সতর্কতা`
            : `${disaster.activeWarningCount} official ${disaster.activeWarningCount === 1 ? 'alert' : 'alerts'}`
          : disaster.quakeCount > 0 && disaster.maxQuakeMag
            ? isBengali
              ? `M${disaster.maxQuakeMag.toFixed(1)} ভূমিকম্প (আঞ্চলিক)`
              : `M${disaster.maxQuakeMag.toFixed(1)} regional quake`
            : isBengali
              ? 'সরকারি সতর্কতা দেখুন'
              : 'Official advisories';

  const isRainy = Boolean(
    weather?.available && /rain|storm|shower|drizzle/i.test(weather.label || '')
  );

  return (
    <section
      id="home-travel-safety"
      aria-label={isBengali ? 'যাতায়াত ও নিরাপত্তা' : 'Travel & Safety'}
      className="space-y-3"
    >
      {/* Compact Header */}
      <div className="flex items-center justify-between gap-2 px-0.5">
        <div className="min-w-0">
          <h2 className="text-[17px] font-extrabold text-[#0F172A] dark:text-[#F8FAFC] tracking-tight">
            {isBengali ? 'যাতায়াত ও নিরাপত্তা' : 'Travel & Safety'}
          </h2>
          <p className="text-xs text-slate-500 dark:text-[#A8BDD0] mt-0.5">
            {isBengali ? 'আবহাওয়া, রাস্তা ও সতর্কতা এক নজরে' : 'যাতায়াত ও নিরাপত্তা'}
          </p>
        </div>
        <ShieldCheck className="w-5 h-5 text-[#0077B6] dark:text-[#22D3EE] shrink-0" aria-hidden="true" />
      </div>

      {/* 2x2 Compact Dashboard Grid */}
      <div className="grid grid-cols-2 gap-2.5 sm:gap-3">
        {/* Card 1: Weather */}
        <button
          type="button"
          onClick={() => navigate('alerts', { tab: 'weather' })}
          className="text-left h-full rounded-[18px] p-3.5 bg-sky-50/85 dark:bg-[#132940] border border-sky-200/80 dark:border-sky-400/15 hover:border-sky-400 dark:hover:border-[#22D3EE]/50 transition-colors cursor-pointer flex flex-col justify-between gap-2.5 min-h-[116px]"
        >
          <div className="flex items-start justify-between gap-1.5">
            <span className="text-amber-500 dark:text-amber-300" aria-hidden="true">
              {isRainy ? <CloudRain className="w-6 h-6" /> : <CloudSun className="w-6 h-6" />}
            </span>
            <ArrowUpRight className="w-4 h-4 text-sky-600/80 dark:text-sky-300/80 shrink-0" aria-hidden="true" />
          </div>
          <div className="space-y-0.5 min-w-0">
            <span className="block text-[14px] font-extrabold text-[#0F172A] dark:text-[#F8FAFC] leading-snug">
              {isBengali ? 'আবহাওয়া' : 'Weather'}
            </span>
            <span className="block text-[11px] font-medium text-slate-600 dark:text-[#A8BDD0] leading-snug">
              {isBengali ? 'Weather' : 'আবহাওয়া'}
            </span>
            <span className="block text-xs font-semibold text-sky-700 dark:text-sky-300 pt-1 leading-snug tabular-nums">
              {weatherStatus}
            </span>
          </div>
        </button>

        {/* Card 2: Traffic & Roads */}
        <button
          type="button"
          onClick={() => navigate('alerts', { tab: 'traffic' })}
          className="text-left h-full rounded-[18px] p-3.5 bg-amber-50/75 dark:bg-[#23221D] border border-amber-200/80 dark:border-amber-400/15 hover:border-amber-400 dark:hover:border-amber-300/50 transition-colors cursor-pointer flex flex-col justify-between gap-2.5 min-h-[116px]"
        >
          <div className="flex items-start justify-between gap-1.5">
            <Car className="w-6 h-6 text-amber-600 dark:text-amber-400" aria-hidden="true" />
            <ArrowUpRight className="w-4 h-4 text-amber-600/80 dark:text-amber-300/80 shrink-0" aria-hidden="true" />
          </div>
          <div className="space-y-0.5 min-w-0">
            <span className="block text-[14px] font-extrabold text-[#0F172A] dark:text-[#F8FAFC] leading-snug">
              {isBengali ? 'রাস্তার খবর' : 'Traffic & Roads'}
            </span>
            <span className="block text-[11px] font-medium text-slate-600 dark:text-[#A8BDD0] leading-snug">
              {isBengali ? 'Traffic & Roads' : 'রাস্তার খবর'}
            </span>
            <span className="block text-xs font-semibold text-amber-700 dark:text-amber-300 pt-1 leading-snug">
              {isBengali ? 'ট্রাফিক ম্যাপ দেখুন' : 'Check traffic'}
            </span>
          </div>
        </button>

        {/* Card 3: Flood & Waterlogging */}
        <button
          type="button"
          onClick={() => navigate('alerts', { tab: 'flood' })}
          className="text-left h-full rounded-[18px] p-3.5 bg-cyan-50/75 dark:bg-[#0E2A3B] border border-cyan-200/80 dark:border-cyan-400/15 hover:border-cyan-400 dark:hover:border-[#22D3EE]/50 transition-colors cursor-pointer flex flex-col justify-between gap-2.5 min-h-[116px]"
        >
          <div className="flex items-start justify-between gap-1.5">
            <Waves className="w-6 h-6 text-cyan-600 dark:text-[#22D3EE]" aria-hidden="true" />
            <ArrowUpRight className="w-4 h-4 text-cyan-600/80 dark:text-cyan-300/80 shrink-0" aria-hidden="true" />
          </div>
          <div className="space-y-0.5 min-w-0">
            <span className="block text-[14px] font-extrabold text-[#0F172A] dark:text-[#F8FAFC] leading-snug">
              {isBengali ? 'বন্যা ও জল জমা' : 'Flood & Waterlogging'}
            </span>
            <span className="block text-[11px] font-medium text-slate-600 dark:text-[#A8BDD0] leading-snug">
              {isBengali ? 'Flood & Waterlogging' : 'বন্যা ও জল জমা'}
            </span>
            <span className="block text-xs font-semibold text-cyan-700 dark:text-cyan-300 pt-1 leading-snug">
              {floodStatus}
            </span>
          </div>
        </button>

        {/* Card 4: Disaster Alerts */}
        <button
          type="button"
          onClick={() => navigate('alerts', { tab: 'disaster' })}
          className={`text-left h-full rounded-[18px] p-3.5 border transition-colors cursor-pointer flex flex-col justify-between gap-2.5 min-h-[116px] ${
            hasUrgentOfficial
              ? 'bg-rose-50 dark:bg-[#351722] border-rose-300 dark:border-rose-500/45 hover:border-rose-500'
              : 'bg-violet-50/70 dark:bg-[#261D33] border-violet-200/80 dark:border-violet-400/15 hover:border-violet-400 dark:hover:border-rose-300/45'
          }`}
        >
          <div className="flex items-start justify-between gap-1.5">
            <Activity
              className={`w-6 h-6 ${
                hasUrgentOfficial
                  ? 'text-rose-600 dark:text-rose-400'
                  : 'text-rose-500/85 dark:text-rose-300/90'
              }`}
              aria-hidden="true"
            />
            <ArrowUpRight className="w-4 h-4 text-rose-500/75 dark:text-rose-300/75 shrink-0" aria-hidden="true" />
          </div>
          <div className="space-y-0.5 min-w-0">
            <span className="block text-[14px] font-extrabold text-[#0F172A] dark:text-[#F8FAFC] leading-snug">
              {isBengali ? 'দুর্যোগের সতর্কতা' : 'Disaster Alerts'}
            </span>
            <span className="block text-[11px] font-medium text-slate-600 dark:text-[#A8BDD0] leading-snug">
              {isBengali ? 'Disaster Alerts' : 'দুর্যোগের সতর্কতা'}
            </span>
            <span
              className={`block text-xs font-semibold pt-1 leading-snug ${
                hasUrgentOfficial
                  ? 'text-rose-700 dark:text-rose-300'
                  : 'text-rose-600/90 dark:text-rose-300/90'
              }`}
            >
              {disasterStatus}
            </span>
          </div>
        </button>
      </div>

      {/* Compact bottom actions: Report a local issue + View all safety updates */}
      <div className="space-y-2 pt-0.5">
        <button
          type="button"
          onClick={() => navigate('report-problem', { category: 'waterlogging' })}
          className="w-full min-h-[52px] px-4 py-2.5 rounded-2xl bg-white dark:bg-[#102337] border border-slate-200/85 dark:border-white/10 hover:border-[#009DDB] dark:hover:border-[#22D3EE]/50 transition-colors cursor-pointer flex items-center justify-between gap-3 text-left"
        >
          <div className="flex items-center gap-3 min-w-0">
            <Flag className="w-4.5 h-4.5 text-[#0077B6] dark:text-[#22D3EE] shrink-0" aria-hidden="true" />
            <div className="min-w-0">
              <span className="block text-sm font-bold text-[#0F172A] dark:text-[#F8FAFC] leading-tight">
                {isBengali ? 'স্থানীয় সমস্যা জানান' : 'Report a local issue'}
              </span>
              <span className="block text-[11px] text-slate-500 dark:text-[#A8BDD0] mt-0.5">
                {isBengali ? 'রাস্তা বা জল জমার সমস্যা জানান' : 'রাস্তা বা জল জমার সমস্যা জানান'}
              </span>
            </div>
          </div>
          <ChevronRight className="w-4 h-4 text-slate-400 dark:text-[#A8BDD0] shrink-0" aria-hidden="true" />
        </button>

        <button
          type="button"
          onClick={() => navigate('alerts')}
          className="w-full min-h-[44px] flex items-center justify-center gap-1.5 text-sm font-bold text-[#0077B6] dark:text-[#22D3EE] hover:underline transition-colors cursor-pointer"
        >
          <span>{isBengali ? 'সব নিরাপত্তা আপডেট দেখুন' : 'View all safety updates'}</span>
          <ArrowRight className="w-4 h-4" aria-hidden="true" />
        </button>
      </div>
    </section>
  );
});

HomeTravelSafetySection.displayName = 'HomeTravelSafetySection';
