import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Briefcase,
  Bus,
  ChevronDown,
  ChevronRight,
  HeartPulse,
  LayoutGrid,
  Loader2,
  LocateFixed,
  MapPin,
  Mic,
  MicOff,
  Search,
  Stethoscope,
  Store,
  UtensilsCrossed,
  Wrench
} from 'lucide-react';
import { DeveloperModePanel } from '../common/DeveloperAccess';
import { JPGLogo } from '../common/JPGLogo';
import { NotificationBell } from '../common/NotificationBell';
import { LanguageToggleButton } from '../common/LanguageToggleButton';
import { ProfileAvatarButton } from '../common/ProfileAvatarButton';
import { LiveJalpaiguriMap } from '../common/LiveJalpaiguriMap';
import { HomeMapSearchBar } from '../common/HomeMapSearchBar';
import { CityPulseCard } from '../common/CityPulseCard';
import { SmartDiscoverCarousel } from '../home/SmartDiscoverCarousel';
import { AllServicesDirectoryModal } from '../home/AllServicesDirectoryModal';
import { HomeGovernmentSection } from '../home/HomeGovernmentSection';
import { HomeTravelSafetySection } from '../home/HomeTravelSafetySection';
import { UniversalSearchOverlay } from '../search/UniversalSearchOverlay';
import { MapCategoryId } from '../map/mapCategories';
import { SelectedMapDestination } from '../map/MapPlacesAutocompleteBar';
import { useNav } from '../../context/NavigationContext';
import { useAuth } from '../../context/AuthContext';
import { useLocation } from '../../context/LocationContext';
import { useLanguage } from '../../context/LanguageContext';
import { NearbyCategoryType } from '../../types';
import {
  startVoiceRecognition,
  VoiceRecognitionController
} from '../../utils/voiceUtils';

function getJalpaiguriHourIst(): number {
  try {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone: 'Asia/Kolkata',
      hour: 'numeric',
      hour12: false
    }).formatToParts(new Date());
    const hourVal = Number(parts.find((p) => p.type === 'hour')?.value ?? new Date().getHours());
    return Number.isFinite(hourVal) ? hourVal % 24 : new Date().getHours();
  } catch {
    return new Date().getHours();
  }
}

export const HomeView: React.FC = () => {
  const { navigate } = useNav();
  const { user, firebaseUser } = useAuth();
  const { location, setIsLocationSelectorOpen, returnToRealGps } = useLocation();
  const { isBengali, tLocality } = useLanguage();

  const [placeholderIndex, setPlaceholderIndex] = useState(0);
  const [isDetectingLocation, setIsDetectingLocation] = useState(false);
  const [locationError, setLocationError] = useState<string | null>(null);
  const [mapSearchQuery, setMapSearchQuery] = useState('');
  const [activeMapCategory, setActiveMapCategory] = useState<MapCategoryId>('nearby');
  const [isUniversalSearchOpen, setIsUniversalSearchOpen] = useState(false);
  const [voiceInitialQuery, setVoiceInitialQuery] = useState('');
  const [isListeningVoice, setIsListeningVoice] = useState(false);
  const [voiceFeedback, setVoiceFeedback] = useState<string | null>(null);
  const [isAllServicesOpen, setIsAllServicesOpen] = useState(false);

  const recognitionRef = useRef<VoiceRecognitionController | null>(null);

  const handleCloseUniversalSearch = useCallback(() => {
    setIsUniversalSearchOpen(false);
    setVoiceInitialQuery('');
  }, []);

  const placeholders = useMemo(
    () =>
      isBengali
        ? [
            'যেকোনো কিছু খুঁজুন...',
            'ডাক্তার, ওষুধের দোকান বা হাসপাতাল...',
            'কদমতলায় মিস্ত্রি বা ইলেকট্রিশিয়ান...',
            'চাকরি, খাবার বা যাতায়াত...',
            'কৃষি বাজার দর বা সরকারি প্রকল্প...'
          ]
        : [
            'Search anything...',
            'Doctor, pharmacy, or hospital...',
            'Electrician or mechanic in Kadamtala...',
            'Food, cafés, jobs, or transport...',
            'Krishi rates or government schemes...'
          ],
    [isBengali]
  );

  useEffect(() => {
    if (isUniversalSearchOpen) return;
    const interval = window.setInterval(() => {
      setPlaceholderIndex((prev) => (prev + 1) % placeholders.length);
    }, 4500);
    return () => window.clearInterval(interval);
  }, [placeholders.length, isUniversalSearchOpen]);

  useEffect(() => {
    return () => {
      recognitionRef.current?.stop();
    };
  }, []);

  // Friendly Jalpaiguri-local IST greeting respecting user's selected language
  const greeting = useMemo(() => {
    const hour = getJalpaiguriHourIst();
    if (isBengali) {
      if (hour < 11) return 'সুপ্রভাত';
      if (hour < 17) return 'নমস্কার';
      if (hour < 21) return 'শুভ সন্ধ্যা';
      return 'নমস্কার';
    }
    if (hour < 11) return 'Suprabhat';
    if (hour < 17) return 'Nomoskar';
    if (hour < 21) return 'Shubho Sondhya';
    return 'Nomoskar';
  }, [isBengali]);

  const resolvedDisplayName = (user?.name || firebaseUser?.displayName || '').trim();
  const userName = resolvedDisplayName
    ? resolvedDisplayName.split(' ')[0]
    : isBengali
      ? 'বন্ধু'
      : 'Friend';

  // Never show raw lat/lng to ordinary citizens
  const safeLocalityLabel = useMemo(() => {
    const candidate = (location?.locality || location?.name || 'Jalpaiguri').trim();
    if (/^-?\d+\.\d+\s*,\s*-?\d+\.\d+$/.test(candidate)) {
      return isBengali ? 'জলপাইগুড়ি' : 'Jalpaiguri';
    }
    const city = (location?.city || 'Jalpaiguri').trim();
    const localized = tLocality(candidate);
    if (localized.toLowerCase().includes('jalpaiguri') || localized.includes('জলপাইগুড়ি')) {
      return localized;
    }
    return isBengali ? `${localized}, জলপাইগুড়ি` : `${localized}, ${city}`;
  }, [location?.locality, location?.name, location?.city, isBengali, tLocality]);

  const handleUseCurrentLocation = async (e: React.MouseEvent) => {
    e.stopPropagation();
    setIsDetectingLocation(true);
    setLocationError(null);
    try {
      const result = await returnToRealGps();
      if (!result.success) {
        setLocationError(
          result.error ||
            (isBengali
              ? 'আপনার অবস্থান শনাক্ত করা যায়নি।'
              : 'Unable to detect your device location.')
        );
      }
    } finally {
      setIsDetectingLocation(false);
    }
  };

  const handleVoiceSearchTrigger = (e: React.MouseEvent) => {
    e.stopPropagation();
    setVoiceFeedback(null);

    if (isListeningVoice) {
      recognitionRef.current?.stop();
      setIsListeningVoice(false);
      return;
    }

    setIsListeningVoice(true);
    recognitionRef.current = startVoiceRecognition({
      lang: isBengali ? 'bn-IN' : 'en-IN',
      onResult: (transcript) => {
        setIsListeningVoice(false);
        setVoiceInitialQuery(transcript);
        setIsUniversalSearchOpen(true);
      },
      onError: (msg) => {
        setIsListeningVoice(false);
        setVoiceFeedback(msg);
      },
      onEnd: () => {
        setIsListeningVoice(false);
      }
    });
  };

  // EXACTLY 6 Primary Daily Service Cards (3-column, 2-row grid)
  const primaryServices = useMemo(
    () => [
      {
        id: 'srv-doctor-medicine',
        titleEn: 'Doctor & Medicine',
        titleBn: 'ডাক্তার ও ওষুধ',
        icon: <Stethoscope className="w-6 h-6" />,
        iconBg: 'bg-cyan-500/15 text-cyan-700 dark:text-[#22D3EE]',
        onClick: () => navigate('medical')
      },
      {
        id: 'srv-food-cafes',
        titleEn: 'Food & Cafés',
        titleBn: 'খাবার',
        icon: <UtensilsCrossed className="w-6 h-6" />,
        iconBg: 'bg-amber-500/15 text-amber-700 dark:text-amber-300',
        onClick: () => navigate('dining-marketplace')
      },
      {
        id: 'srv-nearby-shops',
        titleEn: 'Nearby Shops',
        titleBn: 'দোকান',
        icon: <Store className="w-6 h-6" />,
        iconBg: 'bg-purple-500/15 text-purple-700 dark:text-purple-300',
        onClick: () => navigate('shop-marketplace')
      },
      {
        id: 'srv-find-workers',
        titleEn: 'Find Workers',
        titleBn: 'মিস্ত্রি',
        icon: <Wrench className="w-6 h-6" />,
        iconBg: 'bg-sky-500/15 text-sky-700 dark:text-[#38BDF8]',
        onClick: () => navigate('nearby', { category: 'Workers' as NearbyCategoryType })
      },
      {
        id: 'srv-find-jobs',
        titleEn: 'Find Jobs',
        titleBn: 'চাকরি',
        icon: <Briefcase className="w-6 h-6" />,
        iconBg: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300',
        onClick: () => navigate('jobs')
      },
      {
        id: 'srv-transport',
        titleEn: 'Transport',
        titleBn: 'যাতায়াত',
        icon: <Bus className="w-6 h-6" />,
        iconBg: 'bg-orange-500/15 text-orange-700 dark:text-rose-300',
        onClick: () => navigate('transport')
      }
    ],
    [navigate]
  );

  return (
    <div className="w-full min-h-full bg-[#F4F7FB] dark:bg-[#091524] pb-28 transition-colors overflow-x-clip">
      {/* 1. Minimal MYJPG Top Header */}
      <header
        data-header-surface="cool"
        className="sticky top-0 z-30 w-full shrink-0 bg-white/95 dark:bg-[#091524]/95 backdrop-blur-md border-b border-slate-200/75 dark:border-white/[0.06] transition-colors"
      >
        <div className="w-full max-w-5xl mx-auto px-4 h-14 flex items-center justify-between gap-2">
          {/* Left: Original MYJPG logo, wordmark & quiet subtitle */}
          <button
            id="home-top-logo"
            type="button"
            onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
            className="flex items-center text-left cursor-pointer min-w-0 min-h-[44px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#38BDF8] rounded-lg"
            aria-label="MYJPG home"
          >
            <JPGLogo size="sm" showText={true} hideSubtitleOnXs />
          </button>

          {/* Right: Horizontally aligned minimal actions (48dp touch targets) */}
          <div className="flex shrink-0 items-center gap-0.5 -mr-1.5">
            <DeveloperModePanel />

            <div id="home-notifications" data-tour-id="notifications" className="flex items-center">
              <NotificationBell userId={user?.id} />
            </div>

            <LanguageToggleButton id="home-language-toggle" />

            <ProfileAvatarButton id="home-profile-btn" />
          </div>
        </div>
      </header>

      {/* Secondary Current Location Row (scrolls naturally to preserve viewport height) */}
      <div className="w-full bg-white/75 dark:bg-[#091524] border-b border-slate-200/60 dark:border-white/[0.05]">
        <div className="w-full max-w-5xl mx-auto px-4 min-h-[40px] flex items-center justify-between gap-2">
          <button
            id="home-locality-btn"
            type="button"
            onClick={() => setIsLocationSelectorOpen(true)}
            className="flex items-center gap-1.5 min-w-0 min-h-[38px] text-[12.5px] font-medium text-slate-700 dark:text-[#CBD5E1] hover:text-[#0284C7] dark:hover:text-[#38BDF8] transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#38BDF8] rounded-md"
            aria-label={isBengali ? 'এলাকা পরিবর্তন করুন' : 'Change current locality'}
          >
            <MapPin className="w-3.5 h-3.5 text-[#0284C7] dark:text-[#38BDF8] shrink-0 stroke-[2]" />
            <span className="truncate">{safeLocalityLabel}</span>
            <ChevronDown className="w-3.5 h-3.5 text-slate-400 dark:text-[#91A5B9] shrink-0 stroke-[2]" />
          </button>

          <button
            id="home-gps-detect-btn"
            type="button"
            onClick={handleUseCurrentLocation}
            disabled={isDetectingLocation}
            aria-label={isBengali ? 'জিপিএস দিয়ে বর্তমান অবস্থান নিন' : 'Use current GPS location'}
            title={isBengali ? 'জিপিএস অবস্থান' : 'Use GPS'}
            className="min-w-[38px] min-h-[38px] -mr-2 rounded-full flex items-center justify-center text-[#0284C7] dark:text-[#38BDF8] hover:bg-sky-50 dark:hover:bg-white/[0.06] active:scale-[0.92] transition-[transform,colors] duration-150 cursor-pointer shrink-0 disabled:opacity-50"
          >
            {isDetectingLocation ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <LocateFixed className="w-3.5 h-3.5 stroke-[2]" />
            )}
          </button>
        </div>
      </div>

      {/* Main Content Stack — exact 12-item citizen-first sequence */}
      <main className="w-full">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 pt-4 pb-6 space-y-5">
          {locationError && (
            <p role="status" className="text-xs font-medium text-amber-700 dark:text-amber-300 px-1">
              {locationError}
            </p>
          )}

          {/* 2. Personalized Greeting */}
          <section className="space-y-1 px-0.5" aria-label={isBengali ? 'শুভেচ্ছা' : 'Greeting'}>
            <h1 className="text-[22px] sm:text-2xl font-extrabold text-[#0F172A] dark:text-[#F8FAFC] tracking-tight leading-snug">
              {greeting}, {userName}! <span aria-hidden="true">👋</span>
            </h1>
            <p className="text-[13px] text-slate-600 dark:text-[#A8BDD0] font-medium">
              {isBengali ? 'আজ কী খুঁজছেন?' : 'আজ কী খুঁজছেন? · What do you need today?'}
            </p>
          </section>

          {/* 3. Universal Search with Voice Search */}
          <section className="space-y-1.5" aria-label={isBengali ? 'সর্বজনীন অনুসন্ধান' : 'Universal Search'}>
            <div
              id="home-search-bar"
              className="w-full min-h-[52px] rounded-2xl bg-white dark:bg-[#102337] border border-slate-200 dark:border-[#009DDB]/30 flex items-center gap-2 pl-4 pr-1.5 shadow-2xs hover:border-[#009DDB] dark:hover:border-[#22D3EE]/70 transition-colors"
            >
              <button
                type="button"
                onClick={() => {
                  setVoiceInitialQuery('');
                  setIsUniversalSearchOpen(true);
                }}
                aria-label={isBengali ? 'সর্বজনীন অনুসন্ধান খুলুন' : 'Open universal search'}
                className="flex-1 min-w-0 min-h-[48px] flex items-center gap-3 text-left cursor-pointer"
              >
                <Search className="w-5 h-5 text-[#009DDB] dark:text-[#22D3EE] shrink-0" />
                <span className="text-sm text-slate-500 dark:text-[#A8BDD0] truncate">
                  {placeholders[placeholderIndex]}
                </span>
              </button>

              <button
                id="home-voice-search-btn"
                type="button"
                onClick={handleVoiceSearchTrigger}
                aria-label={
                  isListeningVoice
                    ? isBengali
                      ? 'ভয়েস সার্চ বন্ধ করুন'
                      : 'Stop voice search'
                    : isBengali
                      ? 'বাংলায় ভয়েস সার্চ করুন'
                      : 'Search with voice'
                }
                title={isBengali ? 'ভয়েস সার্চ' : 'Voice Search'}
                className={`min-w-[44px] min-h-[44px] rounded-xl flex items-center justify-center transition-colors cursor-pointer shrink-0 ${
                  isListeningVoice
                    ? 'bg-rose-600 text-white'
                    : 'bg-sky-50 dark:bg-[#0D1E31] text-[#009DDB] dark:text-[#22D3EE] hover:bg-sky-100 dark:hover:bg-[#16314F]'
                }`}
              >
                {isListeningVoice ? (
                  <MicOff className="w-5 h-5" />
                ) : (
                  <Mic className="w-5 h-5" />
                )}
              </button>
            </div>

            {isListeningVoice && (
              <p role="status" className="text-xs font-semibold text-[#009DDB] dark:text-[#22D3EE] px-1">
                {isBengali
                  ? 'শুনছি... এখন বলুন (যেমন: ডাক্তার, মিস্ত্রি, কদমতলা)'
                  : 'Listening... say something (e.g., Doctor, Mechanic, Kadamtala)'}
              </p>
            )}
            {voiceFeedback && !isListeningVoice && (
              <p role="status" className="text-xs font-medium text-amber-700 dark:text-amber-300 px-1">
                {voiceFeedback}
              </p>
            )}
          </section>

          {/* 4. Compact Emergency Assistance */}
          <button
            id="home-emergency-card"
            type="button"
            onClick={() => navigate('emergency')}
            className="w-full min-h-[60px] rounded-2xl px-4 py-3 bg-rose-50 dark:bg-[#2A1824] border border-rose-200/85 dark:border-rose-400/25 hover:border-rose-400 dark:hover:border-rose-400/60 flex items-center justify-between gap-3 text-left transition-colors cursor-pointer active:scale-[0.99]"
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
                  {isBengali
                    ? 'অ্যাম্বুলেন্স, পুলিশ, দমকল ও রক্ত'
                    : 'জরুরি সাহায্য · Ambulance, Police, Fire & Blood'}
                </span>
              </div>
            </div>
            <ChevronRight className="w-5 h-5 text-rose-600 dark:text-rose-300 shrink-0" />
          </button>

          {/* 5. What's happening in JPG? (existing City Pulse news feature) */}
          <div id="home-city-pulse" data-tour-id="city-pulse">
            <CityPulseCard onNavigate={navigate} />
          </div>

          {/* 6. What are you looking for? — EXACTLY 6 Primary Daily Service Cards (3x2 grid) */}
          <section id="home-city-services" className="space-y-3" aria-label={isBengali ? 'আপনি কী খুঁজছেন?' : 'What are you looking for?'}>
            <div className="px-0.5">
              <h2 className="text-[17px] font-extrabold text-[#0F172A] dark:text-[#F8FAFC] tracking-tight">
                {isBengali ? 'আপনি কী খুঁজছেন?' : 'What are you looking for?'}
              </h2>
            </div>

            <div className="grid grid-cols-3 gap-2.5 sm:gap-3.5">
              {primaryServices.map((srv) => (
                <button
                  key={srv.id}
                  id={srv.id}
                  type="button"
                  onClick={srv.onClick}
                  className="min-h-[112px] sm:min-h-[120px] rounded-[18px] p-3 sm:p-4 bg-white dark:bg-[#102337] border border-slate-200/80 dark:border-white/10 hover:border-[#009DDB] dark:hover:border-[#22D3EE]/55 flex flex-col items-center justify-center text-center gap-2 transition-all duration-150 active:scale-[0.97] cursor-pointer group"
                >
                  <span
                    className={`w-12 h-12 rounded-2xl flex items-center justify-center transition-transform duration-150 group-hover:scale-105 ${srv.iconBg}`}
                  >
                    {srv.icon}
                  </span>
                  <div className="space-y-0.5 min-w-0 w-full">
                    <span className="block text-[12px] sm:text-[13px] font-bold text-[#0F172A] dark:text-[#F8FAFC] leading-tight">
                      {isBengali ? srv.titleBn : srv.titleEn}
                    </span>
                    <span className="block text-[11px] text-slate-500 dark:text-[#A8BDD0] leading-tight">
                      {isBengali ? srv.titleEn : srv.titleBn}
                    </span>
                  </div>
                </button>
              ))}
            </div>

            {/* 7. See All Services compact button */}
            <button
              id="home-see-all-services-btn"
              type="button"
              onClick={() => setIsAllServicesOpen(true)}
              className="w-full min-h-[48px] px-4 py-2.5 rounded-2xl bg-white dark:bg-[#102337] border border-slate-200 dark:border-[#009DDB]/30 text-[#0077B6] dark:text-[#38BDF8] hover:border-[#009DDB] dark:hover:border-[#22D3EE]/60 font-bold text-[13px] flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <LayoutGrid className="w-4 h-4 shrink-0" />
              <span>
                {isBengali ? 'সব পরিষেবা · See All Services' : 'See All Services · সব পরিষেবা'}
              </span>
              <ChevronRight className="w-4 h-4 shrink-0" />
            </button>
          </section>

          {/* 8. Especially for You (Smart Discover Recommendation Carousel) */}
          <div id="home-smart-discover" data-tour-id="smart-discover">
            <SmartDiscoverCarousel />
          </div>

          {/* 9. Explore Jalpaiguri (Existing Google Maps Integration) */}
          <section
            id="home-live-map"
            className="space-y-3"
            aria-label={isBengali ? 'জলপাইগুড়ি ঘুরে দেখুন' : 'Explore Jalpaiguri'}
          >
            <div className="px-0.5">
              <h2 className="text-[17px] font-extrabold text-[#0F172A] dark:text-[#F8FAFC] tracking-tight">
                {isBengali ? 'জলপাইগুড়ি ঘুরে দেখুন' : 'Explore Jalpaiguri'}
              </h2>
              <p className="text-xs text-slate-500 dark:text-[#A8BDD0] mt-0.5">
                {isBengali ? 'আপনার আশেপাশে কী আছে দেখুন' : 'আপনার আশেপাশে কী আছে দেখুন · Discover places around you'}
              </p>
            </div>

            <HomeMapSearchBar
              searchValue={mapSearchQuery}
              onSearchChange={setMapSearchQuery}
              selectedCategory={activeMapCategory}
              onSelectCategory={setActiveMapCategory}
              origin={location ? { lat: location.lat, lng: location.lng } : null}
              onSelectDestination={(dest: SelectedMapDestination) => {
                navigate('maps-explorer', {
                  viewMode: 'map',
                  autoRoute: true,
                  category: activeMapCategory,
                  targetPlace: {
                    id: dest.placeId || `dest-${dest.lat}-${dest.lng}`,
                    placeId: dest.placeId || `dest-${dest.lat}-${dest.lng}`,
                    name: dest.name,
                    category: 'Commercial & Markets',
                    subcategory: dest.category || 'Destination',
                    formattedAddress: dest.formattedAddress,
                    lat: dest.lat,
                    lng: dest.lng,
                    rating: dest.rating ?? 0,
                    userRatingCount: dest.userRatingCount ?? 0,
                    phone: dest.phone,
                    openStatus: dest.openStatus,
                    googleMapsUri:
                      dest.googleMapsUri ||
                      `https://www.google.com/maps/search/?api=1&query=${dest.lat},${dest.lng}`
                  }
                });
              }}
            />

            <LiveJalpaiguriMap
              selectedCategory={activeMapCategory}
              onExploreFullMap={() =>
                navigate('maps-explorer', {
                  viewMode: 'map',
                  category: activeMapCategory
                })
              }
            />
          </section>

          {/* 10. Popular Government Services */}
          <div id="home-government-section">
            <HomeGovernmentSection />
          </div>

          {/* 11. Travel & Safety */}
          <div id="home-travel-safety">
            <HomeTravelSafetySection />
          </div>
        </div>
      </main>

      <AllServicesDirectoryModal
        isOpen={isAllServicesOpen}
        onClose={() => setIsAllServicesOpen(false)}
      />

      <UniversalSearchOverlay
        isOpen={isUniversalSearchOpen}
        onClose={handleCloseUniversalSearch}
        initialQuery={voiceInitialQuery}
      />
    </div>
  );
};
