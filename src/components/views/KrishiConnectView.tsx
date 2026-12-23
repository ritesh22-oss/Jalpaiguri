import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  CloudRain,
  Sprout,
  IndianRupee,
  Camera,
  MapPin,
  Phone,
  ExternalLink,
  AlertTriangle,
  Globe,
  Send,
  Loader2,
  Navigation,
  Landmark,
  ShieldCheck,
  X
} from 'lucide-react';
import { useNav } from '../../context/NavigationContext';
import { useLanguage } from '../../context/LanguageContext';
import { useLocation } from '../../context/LocationContext';
import {
  KrishiAdvisory,
  KrishiCropCategory,
  KrishiMarketPriceRecord,
  KrishiServiceCenter,
  KrishiWeatherForecast
} from '../../types/cityUpgrade';
import { VERIFIED_KRISHI_ADVISORIES, VERIFIED_KRISHI_CENTERS } from '../../data/cityUpgradeData';
import { calculateHaversineDistance, formatDistanceString } from '../../data/jalpaiguriLocalities';
import { openResidentContact } from '../../lib/developerTestMode';

type KrishiSection = 'landing' | 'advisory' | 'prices' | 'ask' | 'services';

const CROP_CATEGORIES: Array<{ id: KrishiCropCategory; bn: string }> = [
  { id: 'Tea', bn: 'চা' },
  { id: 'Paddy', bn: 'ধান' },
  { id: 'Potato', bn: 'আলু' },
  { id: 'Jute', bn: 'পাট' },
  { id: 'Vegetables', bn: 'সবজি' },
  { id: 'Fruits', bn: 'ফল' },
  { id: 'Livestock', bn: 'পশুপালন' },
  { id: 'Fisheries', bn: 'মৎস্যচাষ' }
];

const AREA_FILTERS = [
  'All Areas',
  'Jalpaiguri',
  'Maynaguri',
  'Dhupguri',
  'Malbazar',
  'Rajganj',
  'Ramshai'
];

const SERVICE_TYPES: Array<{ id: string; en: string; bn: string }> = [
  { id: 'all', en: 'All', bn: 'সব' },
  { id: 'soil_testing', en: 'Soil Testing', bn: 'মাটি পরীক্ষা' },
  { id: 'seed_store', en: 'Seed & Fertilizer', bn: 'বীজ ও সার' },
  { id: 'kvk_training', en: 'KVK / Training', bn: 'কেভিকে ও প্রশিক্ষণ' },
  { id: 'veterinary', en: 'Veterinary', bn: 'পশুচিকিৎসা' },
  { id: 'paddy_procurement', en: 'Paddy Procurement', bn: 'ধান ক্রয় কেন্দ্র' },
  { id: 'equipment_rental', en: 'Equipment Rental', bn: 'যন্ত্রপাতি ভাড়া' },
  { id: 'input_shop', en: 'Input Shops', bn: 'কৃষি সামগ্রী' }
];

export const KrishiConnectView: React.FC = () => {
  const { goBack, navigate, activeParams } = useNav();
  const { isBengali, toggleLanguage } = useLanguage();
  const { location } = useLocation();

  const initialTab = (activeParams?.tab as KrishiSection) || 'landing';
  const [section, setSection] = useState<KrishiSection>(
    ['advisory', 'prices', 'ask', 'services'].includes(initialTab) ? initialTab : 'landing'
  );

  useEffect(() => {
    const next = activeParams?.tab as KrishiSection;
    if (next && ['landing', 'advisory', 'prices', 'ask', 'services'].includes(next)) {
      setSection(next);
    }
  }, [activeParams?.tab]);

  // Shared live data states
  const [advisories, setAdvisories] = useState<KrishiAdvisory[]>(VERIFIED_KRISHI_ADVISORIES);
  const [weather, setWeather] = useState<KrishiWeatherForecast | null>(null);
  const [weatherLoading, setWeatherLoading] = useState(false);

  const [prices, setPrices] = useState<KrishiMarketPriceRecord[]>([]);
  const [pricesStatus, setPricesStatus] = useState<{
    source: string;
    available: boolean;
    message?: string;
    officialLinks?: Array<{ label: string; url: string }>;
  }>({ source: 'verified_sources', available: false });
  const [pricesLoading, setPricesLoading] = useState(false);

  const [centers, setCenters] = useState<KrishiServiceCenter[]>(VERIFIED_KRISHI_CENTERS);

  // Filters
  const [selectedCrop, setSelectedCrop] = useState<KrishiCropCategory | 'All'>('All');
  const [selectedArea, setSelectedArea] = useState<string>('All Areas');
  const [priceSearch, setPriceSearch] = useState('');
  const [serviceTypeFilter, setServiceTypeFilter] = useState<string>('all');

  // Ask for Help (multimodal AI advisory)
  const [askQuestion, setAskQuestion] = useState('');
  const [askCrop, setAskCrop] = useState<KrishiCropCategory>('Tea');
  const [askArea, setAskArea] = useState(location.locality || 'Jalpaiguri');
  const [askImageBase64, setAskImageBase64] = useState<string | null>(null);
  const [askImageMime, setAskImageMime] = useState<string>('image/jpeg');
  const [askImageName, setAskImageName] = useState<string>('');
  const [askLoading, setAskLoading] = useState(false);
  const [askError, setAskError] = useState<string | null>(null);
  const [askResult, setAskResult] = useState<{
    answer: string;
    uncertaintyWarning: string;
    kvkContact?: { name: string; locality: string; note: string; sourceUrl: string };
  } | null>(null);

  // Load section-specific live endpoints when opened
  useEffect(() => {
    if (section === 'advisory') {
      setWeatherLoading(true);
      Promise.all([
        fetch('/api/krishi/weather')
          .then((r) => (r.ok ? r.json() : null))
          .then((data) => {
            if (data?.available) setWeather(data);
          })
          .catch(() => undefined),
        fetch('/api/krishi/advisories')
          .then((r) => (r.ok ? r.json() : null))
          .then((data) => {
            if (Array.isArray(data?.advisories) && data.advisories.length > 0) {
              setAdvisories(data.advisories);
            }
          })
          .catch(() => undefined)
      ]).finally(() => setWeatherLoading(false));
    } else if (section === 'prices') {
      setPricesLoading(true);
      fetch('/api/krishi/prices')
        .then((r) => (r.ok ? r.json() : null))
        .then((data) => {
          if (data) {
            setPrices(Array.isArray(data.prices) ? data.prices : []);
            setPricesStatus({
              source: data.source || 'verified_directory',
              available: Boolean(data.available),
              message: data.message,
              officialLinks: Array.isArray(data.officialLinks) ? data.officialLinks : []
            });
          }
        })
        .catch(() => undefined)
        .finally(() => setPricesLoading(false));
    } else if (section === 'services') {
      fetch('/api/krishi/centers')
        .then((r) => (r.ok ? r.json() : null))
        .then((data) => {
          if (Array.isArray(data?.centers) && data.centers.length > 0) {
            setCenters(data.centers);
          }
        })
        .catch(() => undefined);
    }
  }, [section]);

  const filteredAdvisories = useMemo(() => {
    return advisories.filter((adv) => {
      if (selectedCrop !== 'All' && adv.crop !== selectedCrop) return false;
      if (selectedArea !== 'All Areas') {
        const blob = `${adv.area} ${adv.title} ${adv.summary}`.toLowerCase();
        if (!blob.includes(selectedArea.toLowerCase()) && !blob.includes('all')) return false;
      }
      return true;
    });
  }, [advisories, selectedCrop, selectedArea]);

  const filteredPrices = useMemo(() => {
    const q = priceSearch.trim().toLowerCase();
    if (!q) return prices;
    return prices.filter((p) =>
      `${p.commodity} ${p.marketName} ${p.district} ${p.variety || ''}`.toLowerCase().includes(q)
    );
  }, [prices, priceSearch]);

  const sortedCenters = useMemo(() => {
    return centers
      .filter((c) => serviceTypeFilter === 'all' || c.serviceType === serviceTypeFilter)
      .map((c) => {
        const distKm =
          typeof c.lat === 'number' && typeof c.lng === 'number'
            ? calculateHaversineDistance(location.lat, location.lng, c.lat, c.lng)
            : null;
        return {
          ...c,
          distKm,
          distanceText: distKm !== null ? formatDistanceString(distKm) : 'Jalpaiguri'
        };
      })
      .sort((a, b) => (a.distKm ?? 999) - (b.distKm ?? 999));
  }, [centers, serviceTypeFilter, location.lat, location.lng]);

  const handlePhotoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 4 * 1024 * 1024) {
      setAskError(
        isBengali
          ? 'ছবির আকার ৪ এমবি-র বেশি হতে পারবে না।'
          : 'Photo must be 4 MB or smaller.'
      );
      return;
    }
    setAskError(null);
    setAskImageMime(file.type || 'image/jpeg');
    setAskImageName(file.name);
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = String(reader.result || '');
      const base64 = result.includes(',') ? result.split(',')[1] : result;
      setAskImageBase64(base64);
    };
    reader.readAsDataURL(file);
  };

  const handleAskSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!askQuestion.trim() && !askImageBase64) {
      setAskError(
        isBengali
          ? 'অনুগ্রহ করে ফসলের সমস্যা লিখুন বা একটি ছবি যুক্ত করুন।'
          : 'Please type a question or attach a crop photo.'
      );
      return;
    }
    setAskLoading(true);
    setAskError(null);
    setAskResult(null);
    try {
      const resp = await fetch('/api/krishi/ask', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          question: askQuestion.trim(),
          crop: askCrop,
          area: askArea,
          language: isBengali ? 'bn' : 'en',
          imageBase64: askImageBase64 || undefined,
          mimeType: askImageMime
        })
      });
      const data = await resp.json();
      if (!resp.ok) {
        setAskError(data?.error || 'Unable to generate guidance right now.');
        return;
      }
      setAskResult(data);
    } catch {
      setAskError(
        isBengali
          ? 'নেটওয়ার্ক সমস্যার কারণে উত্তর পাওয়া যায়নি। নিচে কেভিকে যোগাযোগ ব্যবহার করুন।'
          : 'Unable to reach guidance service right now. Please check local KVK contact below.'
      );
    } finally {
      setAskLoading(false);
    }
  };

  return (
    <div className="w-full min-h-screen bg-[#FAF8F5] dark:bg-[#020617] text-[#0F172A] dark:text-[#F8FAFC] pb-28 transition-colors">
      {/* Top Bar */}
      <header className="sticky top-0 z-30 bg-[#FAF8F5]/95 dark:bg-[#0B1224]/95 backdrop-blur-md border-b border-[#E8E4DA] dark:border-white/10">
        <div className="max-w-4xl mx-auto px-4 py-3 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => (section === 'landing' ? goBack() : setSection('landing'))}
              aria-label={isBengali ? 'ফিরে যান' : 'Go back'}
              className="w-11 h-11 rounded-full bg-white dark:bg-[#0F172A] border border-[#E8E4DA] dark:border-white/10 flex items-center justify-center text-[#0F172A] dark:text-white shadow-xs cursor-pointer shrink-0"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <h1 className="text-base sm:text-lg font-extrabold text-[#0F172A] dark:text-white leading-tight">
                {isBengali ? 'কৃষি সংযোগ' : 'Krishi Connect'}
              </h1>
              <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                {isBengali ? 'জলপাইগুড়ি কৃষি, চা ও গ্রামীণ সহায়তা' : 'Jalpaiguri Farmer & Tea Grower Support'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={toggleLanguage}
            className="min-h-[40px] px-3 rounded-xl bg-sky-50 dark:bg-sky-950/60 border border-sky-200 dark:border-sky-800/50 text-[#0284C7] dark:text-sky-300 text-xs font-extrabold flex items-center gap-1.5 cursor-pointer shrink-0"
          >
            <Globe className="w-3.5 h-3.5" />
            <span>{isBengali ? 'EN' : 'বাংলা'}</span>
          </button>
        </div>
      </header>

      <main className="max-w-4xl mx-auto p-4 sm:p-6 space-y-5">
        {/* Initial Landing Screen: ONLY 4 prominent farmer-first action cards */}
        {section === 'landing' && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <button
                type="button"
                id="krishi-card-advisory"
                onClick={() => setSection('advisory')}
                className="text-left p-5 rounded-3xl bg-gradient-to-br from-emerald-50 to-sky-50 dark:from-emerald-950/50 dark:to-slate-900 border border-emerald-200/80 dark:border-emerald-800/50 shadow-xs hover:border-emerald-500 active:scale-[0.99] transition-all cursor-pointer min-h-[136px] flex flex-col justify-between"
              >
                <div className="w-11 h-11 rounded-2xl bg-emerald-600 text-white flex items-center justify-center shadow-xs">
                  <Sprout className="w-6 h-6" />
                </div>
                <div className="mt-3">
                  <h2 className="text-base font-extrabold text-[#0F172A] dark:text-white">
                    {isBengali ? 'পরামর্শ ও আবহাওয়া' : 'Advisory'}
                  </h2>
                  <p className="text-xs text-slate-600 dark:text-slate-300 mt-1">
                    {isBengali
                      ? 'চা, ধান, আলু, পাট ও সবজির মরসুমি পরামর্শ এবং কৃষি আবহাওয়া'
                      : 'Crop guidance (Tea, Paddy, Potato, Jute) & local weather forecast'}
                  </p>
                </div>
              </button>

              <button
                type="button"
                id="krishi-card-prices"
                onClick={() => setSection('prices')}
                className="text-left p-5 rounded-3xl bg-gradient-to-br from-sky-50 to-cyan-50 dark:from-sky-950/50 dark:to-slate-900 border border-sky-200/80 dark:border-sky-800/50 shadow-xs hover:border-[#007AFF] active:scale-[0.99] transition-all cursor-pointer min-h-[136px] flex flex-col justify-between"
              >
                <div className="w-11 h-11 rounded-2xl bg-[#007AFF] text-white flex items-center justify-center shadow-xs">
                  <IndianRupee className="w-6 h-6" />
                </div>
                <div className="mt-3">
                  <h2 className="text-base font-extrabold text-[#0F172A] dark:text-white">
                    {isBengali ? 'বাজার দর' : 'Market Prices'}
                  </h2>
                  <p className="text-xs text-slate-600 dark:text-slate-300 mt-1">
                    {isBengali
                      ? 'যাচাইকৃত মান্ডি দর, eNAM ও AGMARKNET সূত্র'
                      : 'Verified mandi rates & official eNAM / AGMARKNET links'}
                  </p>
                </div>
              </button>

              <button
                type="button"
                id="krishi-card-ask"
                onClick={() => setSection('ask')}
                className="text-left p-5 rounded-3xl bg-gradient-to-br from-cyan-50 to-blue-50 dark:from-cyan-950/40 dark:to-slate-900 border border-cyan-200/80 dark:border-cyan-800/50 shadow-xs hover:border-cyan-500 active:scale-[0.99] transition-all cursor-pointer min-h-[136px] flex flex-col justify-between"
              >
                <div className="w-11 h-11 rounded-2xl bg-cyan-600 text-white flex items-center justify-center shadow-xs">
                  <Camera className="w-6 h-6" />
                </div>
                <div className="mt-3">
                  <h2 className="text-base font-extrabold text-[#0F172A] dark:text-white">
                    {isBengali ? 'সাহায্য চান (প্রশ্ন ও ছবি)' : 'Ask for Help'}
                  </h2>
                  <p className="text-xs text-slate-600 dark:text-slate-300 mt-1">
                    {isBengali
                      ? 'ফসলের ছবি বা প্রশ্ন পাঠান — বাংলা ও ইংরেজিতে প্রাথমিক পরামর্শ পান'
                      : 'Send crop question or photo in Bengali/English + KVK Ramshai helpline'}
                  </p>
                </div>
              </button>

              <button
                type="button"
                id="krishi-card-services"
                onClick={() => setSection('services')}
                className="text-left p-5 rounded-3xl bg-gradient-to-br from-indigo-50 to-sky-50 dark:from-indigo-950/40 dark:to-slate-900 border border-indigo-200/80 dark:border-indigo-800/50 shadow-xs hover:border-indigo-500 active:scale-[0.99] transition-all cursor-pointer min-h-[136px] flex flex-col justify-between"
              >
                <div className="w-11 h-11 rounded-2xl bg-indigo-600 text-white flex items-center justify-center shadow-xs">
                  <MapPin className="w-6 h-6" />
                </div>
                <div className="mt-3">
                  <h2 className="text-base font-extrabold text-[#0F172A] dark:text-white">
                    {isBengali ? 'কাছাকাছি কৃষি পরিষেবা' : 'Nearby Services'}
                  </h2>
                  <p className="text-xs text-slate-600 dark:text-slate-300 mt-1">
                    {isBengali
                      ? 'মাটি পরীক্ষা কেন্দ্র, বীজ ও সার, পশুচিকিৎসা, কেভিকে ও ধান ক্রয় কেন্দ্র'
                      : 'Soil testing labs, seed/input stores, vet hospitals, KVK & paddy centers'}
                  </p>
                </div>
              </button>
            </div>
          </div>
        )}

        {/* Section 1: Advisory + Contextual Agricultural Weather */}
        {section === 'advisory' && (
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => setSection('landing')}
                className="min-h-[40px] px-3 rounded-xl bg-white dark:bg-[#0F172A] border border-[#E8E4DA] dark:border-white/10 text-xs font-bold text-[#007AFF] dark:text-sky-400 cursor-pointer"
              >
                ← {isBengali ? 'সকল কৃষি টুল' : 'All 4 Krishi Tools'}
              </button>
              <button
                type="button"
                onClick={() => navigate('government')}
                className="min-h-[40px] px-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800/50 text-xs font-bold text-emerald-700 dark:text-emerald-300 flex items-center gap-1.5 cursor-pointer"
              >
                <Landmark className="w-3.5 h-3.5" />
                <span>{isBengali ? 'কৃষক বন্ধু ও কৃষি প্রকল্প' : 'Agri Schemes (Govt Hub)'}</span>
              </button>
            </div>

            {/* Contextual Agricultural Weather Card */}
            <div className="p-4 rounded-3xl bg-white dark:bg-[#0F172A] border border-sky-200 dark:border-sky-800/40 shadow-xs space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <CloudRain className="w-5 h-5 text-[#007AFF] dark:text-sky-400" />
                  <h2 className="text-sm font-extrabold text-[#0F172A] dark:text-white">
                    {isBengali ? 'জলপাইগুড়ি কৃষি আবহাওয়া' : 'Jalpaiguri Agricultural Weather'}
                  </h2>
                </div>
                {weather && (
                  <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                    {weather.source}
                  </span>
                )}
              </div>

              {weatherLoading ? (
                <div className="flex items-center gap-2 text-xs text-slate-500 py-2">
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>{isBengali ? 'আবহাওয়ার তথ্য লোড হচ্ছে...' : 'Loading live forecast...'}</span>
                </div>
              ) : weather && weather.available ? (
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center gap-4 text-xs font-semibold">
                    {typeof weather.current?.temperatureC === 'number' && (
                      <span>
                        {isBengali ? 'তাপমাত্রা:' : 'Temp:'}{' '}
                        <strong className="text-[#0F172A] dark:text-white">{weather.current.temperatureC}°C</strong>
                      </span>
                    )}
                    {typeof weather.current?.humidityPercent === 'number' && (
                      <span>
                        {isBengali ? 'আর্দ্রতা:' : 'Humidity:'} <strong>{weather.current.humidityPercent}%</strong>
                      </span>
                    )}
                    {typeof weather.current?.windKmh === 'number' && (
                      <span>
                        {isBengali ? 'বাতাস:' : 'Wind:'} <strong>{weather.current.windKmh} km/h</strong>
                      </span>
                    )}
                    <span>
                      {isBengali ? 'আপডেট:' : 'Updated:'} {new Date(weather.updatedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                    </span>
                  </div>
                  {(weather.cropAlerts?.[0] || weather.current?.weatherLabel) && (
                    <p className="text-xs font-medium text-emerald-700 dark:text-emerald-300 bg-emerald-50/70 dark:bg-emerald-950/30 rounded-xl p-2.5">
                      {weather.cropAlerts?.[0] || (isBengali ? weather.current?.weatherLabelBn : weather.current?.weatherLabel)}
                    </p>
                  )}
                  <div className="grid grid-cols-3 gap-2 pt-1">
                    {weather.daily.slice(0, 3).map((d) => (
                      <div key={d.date} className="p-2 rounded-xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200/70 dark:border-white/10 text-[11px]">
                        <div className="font-bold text-slate-700 dark:text-slate-200">{d.date.slice(5)}</div>
                        <div className="text-slate-600 dark:text-slate-300 mt-0.5">
                          {d.tempMinC}° / {d.tempMaxC}°C
                        </div>
                        <div className="text-sky-700 dark:text-sky-400 font-semibold">
                          Rain: {d.precipitationMm} mm
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              ) : (
                <p className="text-xs text-slate-500">
                  {isBengali
                    ? 'সরাসরি আবহাওয়া তথ্য এখন উপলব্ধ নয়। IMD বা দামিনী অ্যাপ যাচাই করুন।'
                    : 'Live forecast temporarily unavailable. Please verify IMD / Damini bulletins.'}
                </p>
              )}
            </div>

            {/* Crop & Area Selectors */}
            <div className="space-y-2">
              <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
                <button
                  type="button"
                  onClick={() => setSelectedCrop('All')}
                  className={`min-h-[38px] px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap cursor-pointer ${
                    selectedCrop === 'All'
                      ? 'bg-[#007AFF] text-white'
                      : 'bg-white dark:bg-[#0F172A] border border-[#E8E4DA] dark:border-white/10 text-slate-700 dark:text-slate-300'
                  }`}
                >
                  {isBengali ? 'সব ফসল' : 'All Crops'}
                </button>
                {CROP_CATEGORIES.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => setSelectedCrop(c.id)}
                    className={`min-h-[38px] px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap cursor-pointer ${
                      selectedCrop === c.id
                        ? 'bg-emerald-600 text-white'
                        : 'bg-white dark:bg-[#0F172A] border border-[#E8E4DA] dark:border-white/10 text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    {isBengali ? c.bn : c.id}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-2">
                <label className="text-xs font-bold text-slate-600 dark:text-slate-300">
                  {isBengali ? 'ব্লক / এলাকা:' : 'Area:'}
                </label>
                <select
                  value={selectedArea}
                  onChange={(e) => setSelectedArea(e.target.value)}
                  className="bg-white dark:bg-[#0F172A] border border-[#E8E4DA] dark:border-white/10 rounded-xl px-3 py-2 text-xs font-bold text-[#0F172A] dark:text-white"
                >
                  {AREA_FILTERS.map((a) => (
                    <option key={a} value={a}>
                      {a}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Verified Advisories */}
            <div className="space-y-3">
              {filteredAdvisories.map((adv) => (
                <article
                  key={adv.id}
                  className="p-4 rounded-3xl bg-white dark:bg-[#0F172A] border border-[#E8E4DA] dark:border-white/10 shadow-xs space-y-2"
                >
                  <div className="flex items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
                    <span className="font-bold text-emerald-700 dark:text-emerald-400">
                      {adv.crop} · {adv.area}
                    </span>
                    <span>{adv.season}</span>
                  </div>
                  <h3 className="text-sm font-extrabold text-[#0F172A] dark:text-white">
                    {isBengali && adv.titleBn ? adv.titleBn : adv.title}
                  </h3>
                  <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                    {isBengali && adv.summaryBn ? adv.summaryBn : adv.summary}
                  </p>
                  <div className="pt-2 border-t border-slate-100 dark:border-white/10 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                    <span>
                      {adv.publisher} · Updated {adv.lastUpdated}
                    </span>
                    <a
                      href={adv.sourceUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-[#007AFF] dark:text-sky-400 font-bold inline-flex items-center gap-1 hover:underline"
                    >
                      <span>{isBengali ? 'উৎস দেখুন' : 'Source'}</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  </div>
                </article>
              ))}
            </div>
          </div>
        )}

        {/* Section 2: Market Prices (Zero Fabricated Rates) */}
        {section === 'prices' && (
          <div className="space-y-4">
            <button
              type="button"
              onClick={() => setSection('landing')}
              className="min-h-[40px] px-3 rounded-xl bg-white dark:bg-[#0F172A] border border-[#E8E4DA] dark:border-white/10 text-xs font-bold text-[#007AFF] dark:text-sky-400 cursor-pointer"
            >
              ← {isBengali ? 'সকল কৃষি টুল' : 'All 4 Krishi Tools'}
            </button>

            <div className="p-4 rounded-3xl bg-white dark:bg-[#0F172A] border border-[#E8E4DA] dark:border-white/10 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-extrabold text-[#0F172A] dark:text-white">
                    {isBengali ? 'যাচাইকৃত মান্ডি ও বাজার দর' : 'Verified Mandi Market Prices'}
                  </h2>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    {isBengali
                      ? 'শুধুমাত্র সরকারি eNAM/AGMARKNET বা অ্যাডমিন-যাচাইকৃত দর প্রদর্শিত হয়'
                      : 'Shows only live AGMARKNET / eNAM or Admin-verified market records'}
                  </p>
                </div>
                <input
                  type="text"
                  value={priceSearch}
                  onChange={(e) => setPriceSearch(e.target.value)}
                  placeholder={isBengali ? 'পণ্য বা বাজার খুঁজুন...' : 'Filter commodity or market...'}
                  className="bg-[#FAF8F5] dark:bg-[#020617] border border-[#D2CEBE] dark:border-white/10 rounded-xl px-3 py-2 text-xs font-semibold"
                />
              </div>

              {pricesLoading ? (
                <div className="flex items-center gap-2 text-xs text-slate-500 py-6">
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>{isBengali ? 'মান্ডি তথ্য যাচাই হচ্ছে...' : 'Checking verified mandi feeds...'}</span>
                </div>
              ) : filteredPrices.length > 0 ? (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs border-collapse tabular-nums">
                    <thead>
                      <tr className="border-b border-slate-200 dark:border-white/10 text-slate-500 dark:text-slate-400">
                        <th className="py-2 pr-3 font-bold">{isBengali ? 'পণ্য' : 'Commodity'}</th>
                        <th className="py-2 pr-3 font-bold">{isBengali ? 'বাজার' : 'Market'}</th>
                        <th className="py-2 pr-3 font-bold">{isBengali ? 'সীমা' : 'Min–Max'}</th>
                        <th className="py-2 pr-3 font-bold">{isBengali ? 'মূল দর' : 'Modal'}</th>
                        <th className="py-2 pr-3 font-bold">{isBengali ? 'তারিখ' : 'Date'}</th>
                        <th className="py-2 font-bold">{isBengali ? 'উৎস' : 'Source'}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredPrices.map((p) => (
                        <tr key={p.id} className="border-b border-slate-100 dark:border-white/5">
                          <td className="py-2.5 pr-3 font-extrabold text-[#0F172A] dark:text-white">
                            {p.commodity}
                            {p.variety ? <span className="block text-[10px] font-normal text-slate-500">{p.variety}</span> : null}
                          </td>
                          <td className="py-2.5 pr-3">{p.marketName}</td>
                          <td className="py-2.5 pr-3">
                            {typeof p.minPrice === 'number' && typeof p.maxPrice === 'number'
                              ? `₹${p.minPrice}–₹${p.maxPrice}`
                              : '—'}
                          </td>
                          <td className="py-2.5 pr-3 font-bold text-emerald-700 dark:text-emerald-400">
                            {typeof p.modalPrice === 'number' ? `₹${p.modalPrice}` : '—'} / {p.unit}
                          </td>
                          <td className="py-2.5 pr-3 text-slate-500">{p.marketDate}</td>
                          <td className="py-2.5">
                            <span className="text-[11px] font-semibold text-[#007AFF] dark:text-sky-400">
                              {p.source}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-white/10 space-y-3">
                  <p className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                    {pricesStatus.message ||
                      (isBengali
                        ? 'এই মুহূর্তে কোনো লাইভ বা অ্যাডমিন-যাচাইকৃত মান্ডি দর সংরক্ষিত নেই। অনুমানভিত্তিক দাম দেখানো হয় না।'
                        : 'No live AGMARKNET/eNAM or admin-verified mandi prices are published right now. Estimated prices are never invented.')}
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {(pricesStatus.officialLinks && pricesStatus.officialLinks.length > 0
                      ? pricesStatus.officialLinks
                      : [
                          { label: 'eNAM Official Portal', url: 'https://enam.gov.in/web/' },
                          { label: 'AGMARKNET India', url: 'https://agmarknet.gov.in/' },
                          { label: 'WB Matir Katha', url: 'https://matirkatha.net/' }
                        ]
                    ).map((lnk) => (
                      <a
                        key={lnk.url}
                        href={lnk.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="min-h-[40px] px-3 py-2 rounded-xl bg-white dark:bg-[#0F172A] border border-sky-200 dark:border-sky-800/50 text-xs font-bold text-[#007AFF] dark:text-sky-400 inline-flex items-center gap-1.5"
                      >
                        <span>{lnk.label}</span>
                        <ExternalLink className="w-3.5 h-3.5" />
                      </a>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Section 3: Ask for Help (Text + Photo -> AI + Uncertainty + KVK Fallback) */}
        {section === 'ask' && (
          <div className="space-y-4">
            <button
              type="button"
              onClick={() => setSection('landing')}
              className="min-h-[40px] px-3 rounded-xl bg-white dark:bg-[#0F172A] border border-[#E8E4DA] dark:border-white/10 text-xs font-bold text-[#007AFF] dark:text-sky-400 cursor-pointer"
            >
              ← {isBengali ? 'সকল কৃষি টুল' : 'All 4 Krishi Tools'}
            </button>

            <form
              onSubmit={handleAskSubmit}
              className="p-4 rounded-3xl bg-white dark:bg-[#0F172A] border border-[#E8E4DA] dark:border-white/10 space-y-4"
            >
              <div>
                <h2 className="text-sm font-extrabold text-[#0F172A] dark:text-white">
                  {isBengali ? 'ফসল ও পশুপালন বিষয়ক প্রশ্ন করুন' : 'Ask Crop / Plant Health Question'}
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  {isBengali
                    ? 'ইংরেজি বা বাংলায় প্রশ্ন লিখুন এবং প্রয়োজনে ফসলের পাতার বা পোকার পরিষ্কার ছবি দিন (সর্বোচ্চ ৪ এমবি)।'
                    : 'Ask in Bengali or English and optionally upload a clear leaf/pest photo (max 4 MB).'}
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                    {isBengali ? 'ফসল / বিভাগ' : 'Crop / Category'}
                  </label>
                  <select
                    value={askCrop}
                    onChange={(e) => setAskCrop(e.target.value as KrishiCropCategory)}
                    className="w-full bg-[#FAF8F5] dark:bg-[#020617] border border-[#D2CEBE] dark:border-white/10 rounded-xl px-3 py-2.5 text-xs font-bold"
                  >
                    {CROP_CATEGORIES.map((c) => (
                      <option key={c.id} value={c.id}>
                        {isBengali ? c.bn : c.id}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                    {isBengali ? 'এলাকা / ব্লক' : 'Area / Block'}
                  </label>
                  <input
                    type="text"
                    value={askArea}
                    onChange={(e) => setAskArea(e.target.value)}
                    placeholder="e.g. Maynaguri, Dhupguri, Malbazar"
                    className="w-full bg-[#FAF8F5] dark:bg-[#020617] border border-[#D2CEBE] dark:border-white/10 rounded-xl px-3 py-2.5 text-xs font-semibold"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                  {isBengali ? 'আপনার প্রশ্ন' : 'Your Question'}
                </label>
                <textarea
                  rows={3}
                  value={askQuestion}
                  onChange={(e) => setAskQuestion(e.target.value)}
                  placeholder={
                    isBengali
                      ? 'যেমন: চা পাতায় মরিচা দাগ পড়েছে বা আলু গাছে পচন ধরেছে, কী করণীয়?'
                      : 'e.g. Blister blight spots appearing on tea leaves after rain — safe initial steps?'
                  }
                  className="w-full bg-[#FAF8F5] dark:bg-[#020617] border border-[#D2CEBE] dark:border-white/10 rounded-2xl p-3 text-xs font-medium"
                />
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <label className="min-h-[44px] px-4 py-2 rounded-xl bg-sky-50 dark:bg-sky-950/60 border border-sky-200 dark:border-sky-800/50 text-[#0284C7] dark:text-sky-300 text-xs font-bold inline-flex items-center gap-2 cursor-pointer">
                  <Camera className="w-4 h-4" />
                  <span>{isBengali ? 'ছবি আপলোড করুন (≤ ৪ এমবি)' : 'Upload Photo (≤ 4 MB)'}</span>
                  <input type="file" accept="image/*" onChange={handlePhotoUpload} className="hidden" />
                </label>
                {askImageName && (
                  <span className="text-xs font-semibold text-emerald-700 dark:text-emerald-300 inline-flex items-center gap-1.5">
                    <span>{askImageName}</span>
                    <button
                      type="button"
                      onClick={() => {
                        setAskImageBase64(null);
                        setAskImageName('');
                      }}
                      className="p-1 rounded-full hover:bg-slate-200 dark:hover:bg-slate-800"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </span>
                )}
              </div>

              {askError && (
                <p role="alert" className="text-xs font-semibold text-red-600 dark:text-red-400">
                  {askError}
                </p>
              )}

              <button
                type="submit"
                disabled={askLoading}
                className="w-full min-h-[46px] rounded-2xl bg-[#007AFF] hover:bg-blue-700 text-white font-bold text-xs flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
              >
                {askLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                <span>
                  {askLoading
                    ? isBengali
                      ? 'পরামর্শ তৈরি হচ্ছে...'
                      : 'Generating Guidance...'
                    : isBengali
                      ? 'পরামর্শ দেখুন'
                      : 'Get Guidance'}
                </span>
              </button>
            </form>

            {askResult && (
              <div className="p-4 rounded-3xl bg-white dark:bg-[#0F172A] border border-emerald-200 dark:border-emerald-800/40 space-y-3">
                <div className="p-3 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/50 flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 text-amber-700 dark:text-amber-300 shrink-0 mt-0.5" />
                  <p className="text-xs font-semibold text-amber-900 dark:text-amber-200">
                    {askResult.uncertaintyWarning}
                  </p>
                </div>

                <div className="text-xs text-[#0F172A] dark:text-slate-100 leading-relaxed whitespace-pre-wrap">
                  {askResult.answer}
                </div>

                {askResult.kvkContact && (
                  <div className="pt-3 border-t border-slate-100 dark:border-white/10 text-xs space-y-1">
                    <div className="font-extrabold text-[#0F172A] dark:text-white inline-flex items-center gap-1.5">
                      <ShieldCheck className="w-4 h-4 text-emerald-600" />
                      <span>{askResult.kvkContact.name}</span>
                    </div>
                    <p className="text-slate-600 dark:text-slate-300">{askResult.kvkContact.note}</p>
                    <a
                      href={askResult.kvkContact.sourceUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-[#007AFF] dark:text-sky-400 font-bold inline-flex items-center gap-1 hover:underline"
                    >
                      <span>{isBengali ? 'সরকারি কেভিকে পোর্টাল' : 'Official KVK Portal'}</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  </div>
                )}
              </div>
            )}

            {/* Direct KVK Jalpaiguri Card (Always accessible, no automated dispatch promise) */}
            <div className="p-4 rounded-3xl bg-sky-50/70 dark:bg-sky-950/30 border border-sky-200 dark:border-sky-800/40 space-y-1.5">
              <h3 className="text-xs font-extrabold text-[#0F172A] dark:text-white">
                {isBengali
                  ? 'জলপাইগুড়ি কৃষি বিজ্ঞান কেন্দ্র (কেভিকে), রামশাই'
                  : 'Krishi Vigyan Kendra (KVK), Ramshai — Jalpaiguri'}
              </h3>
              <p className="text-xs text-slate-600 dark:text-slate-300">
                {isBengali
                  ? 'কীটনাশকের সঠিক মাত্রা ও মাটি পরীক্ষার জন্য সরাসরি স্থানীয় ব্লক কৃষি দপ্তর বা রামশাই কেভিকে-তে যোগাযোগ করুন।'
                  : 'For exact pesticide dosage, soil health cards, or diagnostic lab verification, contact your Block Agriculture Office (ADA) or KVK Ramshai directly.'}
              </p>
            </div>
          </div>
        )}

        {/* Section 4: Nearby Agricultural Services */}
        {section === 'services' && (
          <div className="space-y-4">
            <button
              type="button"
              onClick={() => setSection('landing')}
              className="min-h-[40px] px-3 rounded-xl bg-white dark:bg-[#0F172A] border border-[#E8E4DA] dark:border-white/10 text-xs font-bold text-[#007AFF] dark:text-sky-400 cursor-pointer"
            >
              ← {isBengali ? 'সকল কৃষি টুল' : 'All 4 Krishi Tools'}
            </button>

            <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
              {SERVICE_TYPES.map((st) => (
                <button
                  key={st.id}
                  type="button"
                  onClick={() => setServiceTypeFilter(st.id)}
                  className={`min-h-[38px] px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap cursor-pointer ${
                    serviceTypeFilter === st.id
                      ? 'bg-[#007AFF] text-white'
                      : 'bg-white dark:bg-[#0F172A] border border-[#E8E4DA] dark:border-white/10 text-slate-700 dark:text-slate-300'
                  }`}
                >
                  {isBengali ? st.bn : st.en}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {sortedCenters.map((c) => (
                <div
                  key={c.id}
                  className="p-4 rounded-3xl bg-white dark:bg-[#0F172A] border border-[#E8E4DA] dark:border-white/10 shadow-xs flex flex-col justify-between space-y-3"
                >
                  <div className="space-y-1">
                    <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                      <span className="font-bold text-indigo-700 dark:text-indigo-300">
                        {c.serviceType.replace(/_/g, ' ')}
                      </span>
                      <span>{c.distanceText}</span>
                    </div>
                    <h3 className="text-sm font-extrabold text-[#0F172A] dark:text-white">
                      {isBengali && c.nameBn ? c.nameBn : c.name}
                    </h3>
                    <p className="text-xs text-slate-600 dark:text-slate-300">{c.address}</p>
                    {c.openingHours && (
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">Hours: {c.openingHours}</p>
                    )}
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      {c.publisher} · Verified {c.lastCheckedAt}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100 dark:border-white/10">
                    {c.phone && (
                      <button
                        type="button"
                        onClick={() => openResidentContact(`tel:${c.phone!.replace(/\s+/g, '')}`)}
                        className="min-h-[40px] px-3 py-1.5 rounded-xl bg-sky-50 dark:bg-sky-950/60 text-[#0284C7] dark:text-sky-300 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <Phone className="w-3.5 h-3.5" />
                        <span>{c.phone}</span>
                      </button>
                    )}
                    {typeof c.lat === 'number' && typeof c.lng === 'number' && (
                      <button
                        type="button"
                        onClick={() =>
                          navigate('maps-explorer', {
                            viewMode: 'map',
                            autoRoute: true,
                            targetPlace: {
                              id: c.id,
                              name: c.name,
                              category: 'Agriculture & Services',
                              formattedAddress: c.address,
                              lat: c.lat,
                              lng: c.lng
                            }
                          })
                        }
                        className="min-h-[40px] px-3 py-1.5 rounded-xl bg-[#007AFF] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <Navigation className="w-3.5 h-3.5" />
                        <span>{isBengali ? 'দিকনির্দেশ' : 'Directions'}</span>
                      </button>
                    )}
                    {c.sourceUrl && (
                      <a
                        href={c.sourceUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="min-h-[40px] px-3 py-1.5 rounded-xl border border-slate-200 dark:border-white/10 text-xs font-bold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1"
                      >
                        <span>{isBengali ? 'পোর্টাল' : 'Portal'}</span>
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </main>
    </div>
  );
};
