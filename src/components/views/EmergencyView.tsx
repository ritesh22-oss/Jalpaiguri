import { openResidentContact } from '../../lib/developerTestMode';
import React, { useState, useEffect } from 'react';
import {
  ArrowLeft,
  AlertTriangle,
  Ambulance,
  Shield,
  Flame,
  PlusSquare,
  Droplet,
  Zap,
  Waves,
  MoreHorizontal,
  Navigation,
  Phone,
  Compass,
  MapPin,
  Globe,
  Camera,
  ExternalLink,
  X,
  ShieldAlert,
  Smartphone
} from 'lucide-react';
import { useNav } from '../../context/NavigationContext';
import { useAuth } from '../../context/AuthContext';
import { useLanguage } from '../../context/LanguageContext';
import { JPGLogo } from '../common/JPGLogo';
import { UploadPlacePhotoModal } from '../common/UploadPlacePhotoModal';
import { apiUrl } from '../../lib/apiUrl';
import { PoliceStationRecord } from '../../types/cityUpgrade';

export const EmergencyView: React.FC = () => {
  const { goBack, navigate } = useNav();
  const { user } = useAuth();
  const { isBengali, toggleLanguage, formatNumber } = useLanguage();
  const [uploadPlace, setUploadPlace] = useState<{ id: string; name: string; category: string } | null>(null);
  const [customThumbs, setCustomThumbs] = useState<Record<string, string>>({});
  const [policeStations, setPoliceStations] = useState<PoliceStationRecord[]>([]);
  const [pendingDial, setPendingDial] = useState<{ number: string; label: string } | null>(null);

  useEffect(() => {
    try {
      const stored = JSON.parse(localStorage.getItem('jpg_custom_thumbnails') || '{}');
      setCustomThumbs(stored);
    } catch {}
  }, []);

  useEffect(() => {
    let active = true;
    fetch(apiUrl('/api/city/tourism'))
      .then((res) => (res.ok ? res.json() : { policeStations: [] }))
      .then((data) => {
        if (active) setPoliceStations(Array.isArray(data?.policeStations) ? data.policeStations : []);
      })
      .catch(() => {
        if (active) setPoliceStations([]);
      });
    return () => {
      active = false;
    };
  }, []);

  const emergencyTiles = [
    {
      id: 'em-ambulance',
      label: isBengali ? 'অ্যাম্বুলেন্স' : 'Ambulance',
      icon: <Ambulance className="w-7 h-7 text-[#D9383A] dark:text-red-400" />,
      number: '108',
      bg: 'bg-[#FFEBEA] dark:bg-[#2A1516] border-[#FFCCD0] dark:border-red-900/40',
      textColor: 'text-[#D9383A] dark:text-red-400'
    },
    {
      id: 'em-police',
      label: isBengali ? 'পুলিশ' : 'Police',
      icon: <Shield className="w-7 h-7 text-[#0056b3] dark:text-sky-400" />,
      number: '112',
      bg: 'bg-white dark:bg-[#17231E] border-[#E8E4DA] dark:border-white/10',
      textColor: 'text-[#11241C] dark:text-white'
    },
    {
      id: 'em-fire',
      label: isBengali ? 'দমকল' : 'Fire',
      icon: <Flame className="w-7 h-7 text-[#DC2626] dark:text-red-400" />,
      number: '101',
      bg: 'bg-white dark:bg-[#17231E] border-[#E8E4DA] dark:border-white/10',
      textColor: 'text-[#11241C] dark:text-white'
    },
    {
      id: 'em-hospital',
      label: isBengali ? 'হাসপাতাল' : 'Hospital',
      icon: <PlusSquare className="w-7 h-7 text-[#15803D] dark:text-blue-400" />,
      number: '03561-224001',
      bg: 'bg-white dark:bg-[#17231E] border-[#E8E4DA] dark:border-white/10',
      textColor: 'text-[#11241C] dark:text-white'
    },
    {
      id: 'em-blood',
      label: isBengali ? 'ব্লাড ব্যাংক' : 'Blood Bank',
      icon: <Droplet className="w-7 h-7 text-[#D9383A] dark:text-rose-400" />,
      number: '03561-224005',
      bg: 'bg-white dark:bg-[#17231E] border-[#E8E4DA] dark:border-white/10',
      textColor: 'text-[#11241C] dark:text-white'
    },
    {
      id: 'em-electricity',
      label: isBengali ? 'বিদ্যুৎ দপ্তর' : 'Electricity',
      icon: <Zap className="w-7 h-7 text-[#0056b3] dark:text-blue-400" />,
      number: '19121',
      bg: 'bg-white dark:bg-[#17231E] border-[#E8E4DA] dark:border-white/10',
      textColor: 'text-[#11241C] dark:text-white'
    },
    {
      id: 'em-water',
      label: isBengali ? 'জল সরবরাহ' : 'Water',
      icon: <Waves className="w-7 h-7 text-[#0284C7] dark:text-cyan-400" />,
      number: '03561-224150',
      bg: 'bg-white dark:bg-[#17231E] border-[#E8E4DA] dark:border-white/10',
      textColor: 'text-[#11241C] dark:text-white'
    },
    {
      id: 'em-more',
      label: isBengali ? 'অন্যান্য জরুরি সেবা' : 'More Services',
      icon: <MoreHorizontal className="w-7 h-7 text-[#64748B] dark:text-slate-400" />,
      number: '1077',
      bg: 'bg-white dark:bg-[#17231E] border-[#E8E4DA] dark:border-white/10',
      textColor: 'text-[#11241C] dark:text-white'
    }
  ];

  const handleTileClick = (number: string, label: string) => {
    setPendingDial({ number, label });
  };

  return (
    <div className="w-full min-h-screen bg-[#FAF8F5] dark:bg-[#0F1A15] pb-28 select-none transition-colors">
      {/* Header matching Screenshot 6 */}
      <header className="w-full sticky top-0 z-30 bg-[#FAF8F5]/90 dark:bg-[#0F1A15]/90 backdrop-blur-md border-b border-[#E8E4DA]/40 dark:border-white/10 transition-colors">
        <div className="max-w-4xl mx-auto px-4 py-3 flex items-center justify-between">
        <button
          onClick={goBack}
          className="w-10 h-10 rounded-full bg-white dark:bg-[#17231E] border border-[#E8E4DA] dark:border-white/10 flex items-center justify-center text-[#11241C] dark:text-white shadow-sm hover:bg-[#F3F0E6] dark:hover:bg-[#1F312A] active:scale-95 transition-all cursor-pointer"
          aria-label="Go back"
        >
          <ArrowLeft className="w-5 h-5 stroke-[2]" />
        </button>

        <div onClick={() => navigate('home')} className="cursor-pointer">
          <JPGLogo size="sm" showText={false} />
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={toggleLanguage}
            className="h-8 px-2.5 rounded-full bg-white dark:bg-[#17231E] border border-[#E8E4DA] dark:border-white/10 text-xs font-bold text-[#007AFF] dark:text-[#38BDF8] flex items-center gap-1 shadow-xs cursor-pointer active:scale-95 transition-all"
            title={isBengali ? 'Switch to English' : 'বাংলায় দেখুন'}
          >
            <Globe className="w-3.5 h-3.5" />
            <span>{isBengali ? 'বাংলা' : 'EN'}</span>
          </button>

          <div
            onClick={() => navigate('profile')}
            className="w-9 h-9 rounded-full bg-[#007AFF] dark:bg-blue-700 text-white flex items-center justify-center font-bold text-xs shadow-xs cursor-pointer"
          >
            {user?.name ? user.name.charAt(0) : 'U'}
          </div>
        </div>
        </div>
      </header>

      <div className="max-w-4xl mx-auto p-5 space-y-6">
        {/* Emergency Assistance Heading with red alert icon */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <AlertTriangle className="w-7 h-7 text-[#D9383A] dark:text-red-400 stroke-[2.2]" />
              <h1 className="text-2xl font-extrabold text-[#11241C] dark:text-white tracking-tight">
                {isBengali ? 'জরুরি সহায়তা' : 'Emergency Assistance'}
              </h1>
            </div>
            <button
              onClick={() => navigate('safety-sos')}
              className="px-3 py-1 rounded-full bg-[#D92D20] text-white font-extrabold text-xs flex items-center gap-1 shadow-xs active:scale-95 cursor-pointer"
            >
              <span>{isBengali ? '🆘 সুরক্ষা এসওএস' : '🆘 Safety SOS'}</span>
            </button>
          </div>
          <p className="text-xs text-[#55685F] dark:text-[#A2B3AA] leading-relaxed">
            {isBengali
              ? 'জরুরি সেবায় সরাসরি যোগাযোগ। প্রাণঘাতী পরিস্থিতিতে সরাসরি জাতীয় জরুরি নম্বরে কল করুন।'
              : 'Immediate access to critical services. In a life-threatening emergency, call the national emergency number directly.'}
          </p>
        </div>

        {/* Prominent SAFETY SOS HUB CARD */}
        <div
          onClick={() => navigate('safety-sos')}
          className="bg-gradient-to-br from-[#FEF3F2] to-[#FFF0F0] dark:from-[#2A1516] dark:to-[#1F1012] border-2 border-[#FECDCA] dark:border-red-900/50 rounded-3xl p-5 shadow-sm space-y-3 cursor-pointer hover:border-[#D92D20] transition-all active:scale-98"
        >
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="w-3 h-3 rounded-full bg-[#D92D20] animate-ping" />
              <span className="text-xs font-black uppercase tracking-wider text-[#B42318] dark:text-red-400">
                {isBengali ? 'ব্যক্তিগত সুরক্ষা ব্যবস্থা' : 'Personal Safety System'}
              </span>
            </div>
            <span className="text-xs font-bold text-[#007AFF] dark:text-blue-400 bg-white dark:bg-[#17231E] border border-[#E8E4DA] dark:border-white/10 px-2.5 py-0.5 rounded-full">
              {isBengali ? 'হাব খুলুন →' : 'Open Hub →'}
            </span>
          </div>

          <div>
            <h2 className="text-base font-black text-[#11241C] dark:text-white">
              {isBengali ? '🆘 সুরক্ষা এসওএস: হোল্ড-এসওএস ও যোগাযোগ' : '🆘 Safety SOS: Hold-to-SOS & Contacts'}
            </h2>
            <p className="text-xs text-[#55685F] dark:text-[#A2B3AA] mt-1 leading-relaxed">
              {isBengali
                ? '১.৫ সেকেন্ড চেপে ধরে সক্রিয়করণ, ঝাঁকুনি শনাক্তকরণ, বিশ্বস্ত জরুরি পরিচিতিদের সতর্কতা ও স্থানীয় সুরক্ষা নোটিফিকেশন।'
                : 'Equipped with 1.5s hold-to-activate, Shake-to-SOS motion detection, verified trusted emergency contact notifications, and nearby community safety alerts.'}
            </p>
          </div>

          <div className="pt-1 flex items-center gap-2 text-xs font-bold flex-wrap">
            <span className="bg-white/80 dark:bg-[#17231E]/80 px-2.5 py-1 rounded-xl text-[#B42318] dark:text-red-400 border border-[#FECDCA] dark:border-red-900/40">
              {isBengali ? '• এসওএস চেপে ধরুন' : '• Hold for SOS'}
            </span>
            <span className="bg-white/80 dark:bg-[#17231E]/80 px-2.5 py-1 rounded-xl text-[#11241C] dark:text-white border border-[#E8E4DA] dark:border-white/10">
              {isBengali ? '• ফোন ঝাঁকান' : '• Shake Phone'}
            </span>
            <span className="bg-white/80 dark:bg-[#17231E]/80 px-2.5 py-1 rounded-xl text-[#007AFF] dark:text-blue-400 border border-[#E8E4DA] dark:border-white/10">
              {isBengali ? '• ১১২ কন্ট্রোল রুম' : '• 112 Dispatch'}
            </span>
          </div>
        </div>

        {/* Dedicated Sexual Violence & Assault Support Link */}
        <div
          onClick={() => navigate('sexual-violence-support')}
          className="bg-white dark:bg-[#17231E] border border-[#E8E4DA] dark:border-white/10 hover:border-[#007AFF] dark:hover:border-blue-500 rounded-3xl p-4 shadow-xs flex items-center justify-between cursor-pointer transition-all active:scale-98"
        >
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-[#FFF0F0] dark:bg-red-950/50 text-[#D92D20] dark:text-red-400 flex items-center justify-center shrink-0 border border-transparent dark:border-red-900/40">
              <Shield className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-extrabold text-sm text-[#11241C] dark:text-white">
                {isBengali ? '🛡️ যৌন সহিংসতা ও নিপীড়ন সহায়তা' : '🛡️ Sexual Violence & Assault Support'}
              </h3>
              <p className="text-xs text-[#55685F] dark:text-[#A2B3AA]">
                {isBengali
                  ? 'জরুরি সুরক্ষা সহায়তা, চিকিৎসা সেবা, আইনি সাহায্য ও গোপনীয় ডায়েরি'
                  : 'Immediate safety triage, medical care, legal aid, private diary'}
              </p>
            </div>
          </div>
          <span className="text-xs font-bold text-[#007AFF] dark:text-blue-400">{isBengali ? 'দেখুন →' : 'View →'}</span>
        </div>

        {/* 8 Grid Emergency Tiles */}
        <div className="grid grid-cols-2 gap-3">
          {emergencyTiles.map((tile) => (
            <button
              key={tile.id}
              onClick={() => handleTileClick(tile.number, tile.label)}
              className={`p-4 rounded-3xl border ${tile.bg} flex flex-col items-center justify-center text-center shadow-xs hover:shadow-sm active:scale-95 transition-all cursor-pointer min-h-[105px]`}
            >
              <div className="mb-2">{tile.icon}</div>
              <span className={`text-xs font-bold ${tile.textColor}`}>
                {tile.label}
              </span>
            </button>
          ))}
        </div>

        {/* Closest Services Section */}
        <div className="space-y-3.5 pt-2">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Navigation className="w-4 h-4 text-[#11241C] dark:text-white rotate-45" />
              <h2 className="text-base font-extrabold text-[#11241C] dark:text-white">
                {isBengali ? 'নিকটতম জরুরি পরিষেবা' : 'Closest Services'}
              </h2>
            </div>
            <span className="text-[11px] font-semibold text-[#8C9B93] dark:text-[#A2B3AA] bg-[#EFECE6] dark:bg-[#17231E] px-2.5 py-0.5 rounded-full border border-transparent dark:border-white/10">
              {isBengali ? 'অবস্থান শনাক্ত করা হচ্ছে...' : 'Auto-detecting location...'}
            </span>
          </div>

          {/* Service Card 1: Jalpaiguri District Hospital */}
          <div className="bg-white dark:bg-[#17231E] border border-[#E8E4DA] dark:border-white/10 rounded-3xl p-4 shadow-xs space-y-3.5 transition-colors">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-3">
                {customThumbs['hosp-jalpaiguri-district'] ? (
                  <img
                    src={customThumbs['hosp-jalpaiguri-district']}
                    alt="Jalpaiguri District Hospital"
                    className="w-12 h-12 rounded-2xl object-cover border border-emerald-500/30 shrink-0"
                  />
                ) : (
                  <div className="w-10 h-10 rounded-2xl bg-[#FFEBEA] dark:bg-red-950/50 text-[#D9383A] dark:text-red-400 flex items-center justify-center shrink-0 border border-transparent dark:border-red-900/40">
                    <PlusSquare className="w-5 h-5" />
                  </div>
                )}
                <div className="flex-1">
                  <h3 className="font-extrabold text-sm text-[#11241C] dark:text-white">
                    {isBengali ? 'জলপাইগুড়ি জেলা হাসপাতাল' : 'Jalpaiguri District Hospital'}
                  </h3>
                  <p className="text-xs font-semibold text-[#55685F] dark:text-[#A2B3AA] mt-0.5 flex items-center gap-2">
                    <span className="flex items-center gap-0.5">
                      <MapPin className="w-3 h-3 text-[#55685F] dark:text-[#A2B3AA]" />
                      <span>{isBengali ? `${formatNumber('2.4')} কিমি দূরে` : '2.4 km away'}</span>
                    </span>
                    <span>•</span>
                    <span className="text-[#007AFF] dark:text-blue-400 font-bold">
                      {isBengali ? '২৪/৭ খোলা' : 'Open 24/7'}
                    </span>
                  </p>
                </div>
              </div>
              <button
                onClick={() => setUploadPlace({ id: 'hosp-jalpaiguri-district', name: 'Jalpaiguri District Hospital', category: 'Healthcare - Hospital' })}
                className="p-2 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 text-emerald-600 dark:text-emerald-400 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 cursor-pointer transition-colors shrink-0"
                title="Upload Photo"
              >
                <Camera className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <button
                onClick={() => handleTileClick('03561-224001', isBengali ? 'জেলা হাসপাতাল জরুরি বিভাগ' : 'District Hospital Emergency')}
                className="py-2.5 px-3 rounded-2xl bg-[#B91C1C] hover:bg-[#991B1B] text-white font-bold text-xs flex items-center justify-center gap-2 shadow-xs active:scale-95 transition-all cursor-pointer"
              >
                <Phone className="w-3.5 h-3.5" />
                <span>{isBengali ? 'এখনই কল করুন' : 'Call Now'}</span>
              </button>

              <button
                onClick={() =>
                  navigate('maps-explorer', {
                    lat: 26.5204,
                    lng: 88.7186,
                    query: 'Jalpaiguri District Hospital'
                  })
                }
                className="py-2.5 px-3 rounded-2xl bg-[#FAF8F5] dark:bg-[#121E19] border border-[#D2CEBE] dark:border-white/10 text-[#11241C] dark:text-white font-bold text-xs flex items-center justify-center gap-2 hover:bg-[#F3F0E6] dark:hover:bg-[#1C2C24] active:scale-95 transition-all cursor-pointer"
              >
                <Compass className="w-3.5 h-3.5" />
                <span>{isBengali ? 'দিকনির্দেশ' : 'Directions'}</span>
              </button>
            </div>
          </div>

          {/* Service Card 2: Kotwali Police Station */}
          <div className="bg-white dark:bg-[#17231E] border border-[#E8E4DA] dark:border-white/10 rounded-3xl p-4 shadow-xs space-y-3.5 transition-colors">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-3">
                {customThumbs['police-kotwali-ps'] ? (
                  <img
                    src={customThumbs['police-kotwali-ps']}
                    alt="Kotwali Police Station"
                    className="w-12 h-12 rounded-2xl object-cover border border-emerald-500/30 shrink-0"
                  />
                ) : (
                  <div className="w-10 h-10 rounded-2xl bg-[#EBF2FC] dark:bg-blue-950/50 text-[#0056b3] dark:text-sky-400 flex items-center justify-center shrink-0 border border-transparent dark:border-blue-900/40">
                    <Shield className="w-5 h-5" />
                  </div>
                )}
                <div className="flex-1">
                  <h3 className="font-extrabold text-sm text-[#11241C] dark:text-white">
                    {isBengali ? 'কোতোয়ালি থানা' : 'Kotwali Police Station'}
                  </h3>
                  <p className="text-xs font-semibold text-[#55685F] dark:text-[#A2B3AA] mt-0.5 flex items-center gap-1">
                    <MapPin className="w-3 h-3 text-[#55685F] dark:text-[#A2B3AA]" />
                    <span>{isBengali ? `${formatNumber('3.1')} কিমি দূরে` : '3.1 km away'}</span>
                  </p>
                </div>
              </div>
              <button
                onClick={() => setUploadPlace({ id: 'police-kotwali-ps', name: 'Kotwali Police Station', category: 'Safety - Police Station' })}
                className="p-2 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 text-emerald-600 dark:text-emerald-400 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 cursor-pointer transition-colors shrink-0"
                title="Upload Photo"
              >
                <Camera className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <button
                onClick={() => handleTileClick('03561-224100', isBengali ? 'কোতোয়ালি থানা' : 'Kotwali Police Station')}
                className="py-2.5 px-3 rounded-2xl bg-[#007AFF] dark:bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs flex items-center justify-center gap-2 shadow-xs active:scale-95 transition-all cursor-pointer"
              >
                <Phone className="w-3.5 h-3.5" />
                <span>{isBengali ? 'এখনই কল করুন' : 'Call Now'}</span>
              </button>

              <button
                onClick={() =>
                  navigate('maps-explorer', {
                    lat: 26.5221,
                    lng: 88.7254,
                    query: 'Jalpaiguri Kotwali Police Station'
                  })
                }
                className="py-2.5 px-3 rounded-2xl bg-[#FAF8F5] dark:bg-[#121E19] border border-[#D2CEBE] dark:border-white/10 text-[#11241C] dark:text-white font-bold text-xs flex items-center justify-center gap-2 hover:bg-[#F3F0E6] dark:hover:bg-[#1C2C24] active:scale-95 transition-all cursor-pointer"
              >
                <Compass className="w-3.5 h-3.5" />
                <span>{isBengali ? 'দিকনির্দেশ' : 'Directions'}</span>
              </button>
            </div>
          </div>

          {/* Service Card 3: Jalpaiguri Fire Station */}
          <div className="bg-white dark:bg-[#17231E] border border-[#E8E4DA] dark:border-white/10 rounded-3xl p-4 shadow-xs space-y-3.5 transition-colors">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-3">
                {customThumbs['fire-jalpaiguri-station'] ? (
                  <img
                    src={customThumbs['fire-jalpaiguri-station']}
                    alt="Jalpaiguri Fire Station"
                    className="w-12 h-12 rounded-2xl object-cover border border-emerald-500/30 shrink-0"
                  />
                ) : (
                  <div className="w-10 h-10 rounded-2xl bg-[#FEE2E2] dark:bg-red-950/50 text-[#DC2626] dark:text-red-400 flex items-center justify-center shrink-0 border border-transparent dark:border-red-900/40">
                    <Flame className="w-5 h-5" />
                  </div>
                )}
                <div className="flex-1">
                  <h3 className="font-extrabold text-sm text-[#11241C] dark:text-white">
                    {isBengali ? 'জলপাইগুড়ি দমকল কেন্দ্র' : 'Jalpaiguri Fire Station'}
                  </h3>
                  <p className="text-xs font-semibold text-[#55685F] dark:text-[#A2B3AA] mt-0.5 flex items-center gap-1">
                    <MapPin className="w-3 h-3 text-[#55685F] dark:text-[#A2B3AA]" />
                    <span>{isBengali ? `${formatNumber('4.5')} কিমি দূরে` : '4.5 km away'}</span>
                  </p>
                </div>
              </div>
              <button
                onClick={() => setUploadPlace({ id: 'fire-jalpaiguri-station', name: 'Jalpaiguri Fire Station', category: 'Safety - Fire Station' })}
                className="p-2 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 text-emerald-600 dark:text-emerald-400 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 cursor-pointer transition-colors shrink-0"
                title="Upload Photo"
              >
                <Camera className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <button
                onClick={() => handleTileClick('03561-224101', isBengali ? 'দমকল জরুরি সেবা' : 'Fire Emergency')}
                className="py-2.5 px-3 rounded-2xl bg-[#007AFF] dark:bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs flex items-center justify-center gap-2 shadow-xs active:scale-95 transition-all cursor-pointer"
              >
                <Phone className="w-3.5 h-3.5" />
                <span>{isBengali ? 'এখনই কল করুন' : 'Call Now'}</span>
              </button>

              <button
                onClick={() =>
                  navigate('maps-explorer', {
                    lat: 26.5152,
                    lng: 88.7235,
                    query: 'Jalpaiguri Fire Station'
                  })
                }
                className="py-2.5 px-3 rounded-2xl bg-[#FAF8F5] dark:bg-[#121E19] border border-[#D2CEBE] dark:border-white/10 text-[#11241C] dark:text-white font-bold text-xs flex items-center justify-center gap-2 hover:bg-[#F3F0E6] dark:hover:bg-[#1C2C24] active:scale-95 transition-all cursor-pointer"
              >
                <Compass className="w-3.5 h-3.5" />
                <span>{isBengali ? 'দিকনির্দেশ' : 'Directions'}</span>
              </button>
            </div>
          </div>
        </div>

        {/* Cybercrime 1930 & Sanchar Saathi Digital Safety Section */}
        <section className="space-y-3 pt-2">
          <h2 className="text-base font-extrabold text-[#11241C] dark:text-white flex items-center gap-2">
            <ShieldAlert className="w-4 h-4 text-[#007AFF] dark:text-sky-400" />
            <span>{isBengali ? 'সাইবার সুরক্ষা ও হারানো মোবাইল ব্লক' : 'Cybercrime & Digital Safety Helplines'}</span>
          </h2>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="bg-white dark:bg-[#17231E] border border-[#E8E4DA] dark:border-white/10 rounded-3xl p-4 space-y-2.5 shadow-xs">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <span className="text-[10px] font-extrabold uppercase tracking-wider text-rose-600 dark:text-rose-400">
                    National Helpline · 1930
                  </span>
                  <h3 className="text-sm font-extrabold text-[#11241C] dark:text-white mt-0.5">
                    {isBengali ? 'জাতীয় সাইবার ক্রাইম ও আর্থিক জালিয়াতি' : 'National Cybercrime & UPI Fraud Helpline'}
                  </h3>
                </div>
              </div>
              <p className="text-xs text-[#55685F] dark:text-[#A2B3AA]">
                {isBengali
                  ? 'অনলাইন ব্যাংকিং বা UPI প্রতারণা হলে দ্রুত ১৯৩০ নম্বরে কল করুন এবং cybercrime.gov.in পোর্টালে অভিযোগ জানান।'
                  : 'Report UPI/online banking scams immediately on 1930 or file online at cybercrime.gov.in.'}
              </p>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => handleTileClick('1930', isBengali ? 'সাইবার ক্রাইম হেল্পলাইন ১৯৩০' : 'Cybercrime Helpline 1930')}
                  className="min-h-[40px] px-3 py-2 rounded-xl bg-[#007AFF] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Phone className="w-3.5 h-3.5" />
                  <span>Call 1930</span>
                </button>
                <a
                  href="https://cybercrime.gov.in/"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="min-h-[40px] px-3 py-2 rounded-xl bg-[#FAF8F5] dark:bg-white/5 border border-[#D2CEBE] dark:border-white/10 text-xs font-bold text-[#11241C] dark:text-white inline-flex items-center gap-1.5"
                >
                  <span>cybercrime.gov.in</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              </div>
            </div>

            <div className="bg-white dark:bg-[#17231E] border border-[#E8E4DA] dark:border-white/10 rounded-3xl p-4 space-y-2.5 shadow-xs">
              <div>
                <span className="text-[10px] font-extrabold uppercase tracking-wider text-[#007AFF] dark:text-sky-400">
                  DoT Official Portal
                </span>
                <h3 className="text-sm font-extrabold text-[#11241C] dark:text-white mt-0.5 flex items-center gap-1.5">
                  <Smartphone className="w-4 h-4 text-[#007AFF] dark:text-sky-400" />
                  <span>{isBengali ? 'সঞ্চার সাথী (চুরি বা হারানো ফোন ব্লক)' : 'Sanchar Saathi (Lost / Stolen Phone Block)'}</span>
                </h3>
              </div>
              <p className="text-xs text-[#55685F] dark:text-[#A2B3AA]">
                {isBengali
                  ? 'হারানো বা চুরি হওয়া মোবাইলের IMEI ব্লক করতে ও আপনার নামের সিম কার্ড যাচাই করতে সঞ্চার সাথী পোর্টাল ব্যবহার করুন।'
                  : 'Block lost/stolen mobile IMEI via CEIR and inspect mobile connections issued in your name officially.'}
              </p>
              <a
                href="https://sancharsaathi.gov.in/"
                target="_blank"
                rel="noopener noreferrer"
                className="min-h-[40px] px-3 py-2 rounded-xl bg-[#007AFF] text-white text-xs font-bold inline-flex items-center gap-1.5"
              >
                <span>Open Sanchar Saathi</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            </div>
          </div>
        </section>

        {/* Verified Police Stations Directory */}
        {policeStations.length > 0 && (
          <section className="space-y-3 pt-2">
            <h2 className="text-base font-extrabold text-[#11241C] dark:text-white flex items-center gap-2">
              <Shield className="w-4 h-4 text-[#007AFF] dark:text-sky-400" />
              <span>{isBengali ? 'জলপাইগুড়ি পুলিশ ও বিশেষ ডেস্ক' : 'Jalpaiguri Police & Safety Desks'}</span>
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {policeStations.map((ps) => (
                <div
                  key={ps.id}
                  className="bg-white dark:bg-[#17231E] border border-[#E8E4DA] dark:border-white/10 rounded-3xl p-4 space-y-2 shadow-xs"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-extrabold text-[#11241C] dark:text-white whitespace-normal break-words">
                        {isBengali && ps.nameBn ? ps.nameBn : ps.name}
                      </h3>
                      <p className="text-[11px] text-[#55685F] dark:text-[#A2B3AA]">{ps.jurisdiction}</p>
                    </div>
                  </div>
                  <p className="text-[11px] text-[#55685F] dark:text-[#A2B3AA]">{ps.address}</p>
                  <div className="flex flex-wrap gap-2 pt-1">
                    {ps.phone && (
                      <button
                        type="button"
                        onClick={() => handleTileClick(ps.phone!, ps.name)}
                        className="min-h-[38px] px-3 py-1.5 rounded-xl bg-[#007AFF] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <Phone className="w-3.5 h-3.5" />
                        <span>{ps.phone}</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => navigate('maps-explorer', { lat: ps.lat, lng: ps.lng, query: ps.name })}
                      className="min-h-[38px] px-3 py-1.5 rounded-xl bg-[#FAF8F5] dark:bg-white/5 border border-[#D2CEBE] dark:border-white/10 text-xs font-bold text-[#11241C] dark:text-white inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Compass className="w-3.5 h-3.5" />
                      <span>{isBengali ? 'দিকনির্দেশ' : 'Directions'}</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}
      </div>

      {/* In-UI Emergency Dial Confirmation Modal (Replaces window.confirm) */}
      {pendingDial && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          onClick={() => setPendingDial(null)}
        >
          <div
            className="w-full max-w-sm bg-white dark:bg-[#17231E] border border-[#E8E4DA] dark:border-white/10 rounded-3xl p-5 shadow-2xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <span className="text-[10px] font-extrabold uppercase tracking-wider text-rose-600 dark:text-rose-400">
                  {isBengali ? 'জরুরি কল নিশ্চিতকরণ' : 'Confirm Emergency Call'}
                </span>
                <h3 className="text-base font-extrabold text-[#11241C] dark:text-white mt-0.5 whitespace-normal break-words">
                  {pendingDial.label}
                </h3>
                <p className="text-sm font-black text-[#007AFF] dark:text-sky-400 mt-1 tabular-nums">
                  {pendingDial.number}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPendingDial(null)}
                className="w-8 h-8 rounded-full bg-slate-100 dark:bg-white/10 flex items-center justify-center text-slate-600 dark:text-slate-300 cursor-pointer"
                aria-label="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setPendingDial(null)}
                className="min-h-[44px] rounded-2xl bg-[#FAF8F5] dark:bg-white/5 border border-[#D2CEBE] dark:border-white/10 text-xs font-bold text-[#11241C] dark:text-white cursor-pointer"
              >
                {isBengali ? 'বাতিল' : 'Cancel'}
              </button>
              <button
                type="button"
                onClick={() => {
                  const target = pendingDial.number;
                  setPendingDial(null);
                  openResidentContact(`tel:${target}`);
                }}
                className="min-h-[44px] rounded-2xl bg-[#B91C1C] hover:bg-[#991B1B] text-white text-xs font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Phone className="w-3.5 h-3.5" />
                <span>{isBengali ? 'এখনই কল করুন' : 'Dial Now'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {uploadPlace && (
        <UploadPlacePhotoModal
          placeId={uploadPlace.id}
          placeName={uploadPlace.name}
          category={uploadPlace.category}
          isOpen={!!uploadPlace}
          onClose={() => setUploadPlace(null)}
          onUploaded={(url) => {
            setCustomThumbs(prev => ({ ...prev, [uploadPlace.id]: url }));
          }}
        />
      )}
    </div>
  );
};
