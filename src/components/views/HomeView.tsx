import { DeveloperModePanel } from '../common/DeveloperAccess';
import React, { useState, useEffect, useMemo } from 'react';
import {
  Bus, Package, GraduationCap,
  Coffee, Search,
  MapPin,
  AlertTriangle,
  Wrench,
  Stethoscope,
  Droplet,
  Briefcase,
  Car,
  PawPrint,
  Pill,
  Home as HomeIcon,
  Store,
  Landmark,
  Building2,
  HelpCircle,
  ChevronRight,
  ShieldCheck,
  BadgeCheck,
  ExternalLink,
  Star,
  Clock,
  Radio,
  Navigation,
  Loader2,
  Check,
  ShoppingBag,
  Sprout
} from 'lucide-react';
import { useNav } from '../../context/NavigationContext';
import { useAuth } from '../../context/AuthContext';
import { useApp } from '../../context/AppContext';
import { JPGLogo } from '../common/JPGLogo';
import { NotificationBell } from '../common/NotificationBell';
import { useLocation } from '../../context/LocationContext';
import { useLanguage } from '../../context/LanguageContext';
import { LiveJalpaiguriMap } from '../common/LiveJalpaiguriMap';
import { HomeMapSearchBar } from '../common/HomeMapSearchBar';
import { MapCategoryId } from '../map/mapCategories';
import { SelectedMapDestination } from '../map/MapPlacesAutocompleteBar';
import { CityPulseCard } from '../common/CityPulseCard';
import { SmartDiscoverCarousel } from '../home/SmartDiscoverCarousel';
import { UniversalSearchOverlay } from '../search/UniversalSearchOverlay';
import { UNIFIED_NEARBY_DIRECTORY } from '../../data/nearbyServicesDirectory';
import { calculateHaversineDistance, formatDistanceString } from '../../data/jalpaiguriLocalities';
import { NearbyCategoryType } from '../../types';

export const HomeView: React.FC = () => {
  const { navigate } = useNav();
  const { user, firebaseUser, isAuthenticated, isLoading: authLoading } = useAuth();
  const [avatarLoadError, setAvatarLoadError] = useState(false);
  const { workers, doctors, localAlerts, civicReports, isRealtimeConnected, refreshData } = useApp();
  const { location, status, setIsLocationSelectorOpen, returnToRealGps } = useLocation();
  const { isBengali, t, tLocality, tCategory } = useLanguage();

  const [placeholderIndex, setPlaceholderIndex] = useState(0);
  const [isDetectingLocation, setIsDetectingLocation] = useState(false);
  const [locationError, setLocationError] = useState<string | null>(null);
  const [mapSearchQuery, setMapSearchQuery] = useState('');
  const [activeMapCategory, setActiveMapCategory] = useState<MapCategoryId>('nearby');
  const [isUniversalSearchOpen, setIsUniversalSearchOpen] = useState(false);

  const handleCloseUniversalSearch = React.useCallback(() => {
    setIsUniversalSearchOpen(false);
  }, []);

  const placeholders = isBengali
    ? [
        'কর্মী, ডাক্তার, দোকান বা পরিষেবা খুঁজুন...',
        'কদমতলায় ইলেকট্রিশিয়ান প্রয়োজন?',
        '২৪x৭ রক্তদাতা বা হাসপাতাল প্রয়োজন?',
        'স্থানীয় দোকান বা কাজের সুযোগ খুঁজুন...',
        'নিকটস্থ অটো/টোটো বা বাইক মেকানিক...'
      ]
    : [
        'Find a worker, doctor, shop or service...',
        'Need an electrician in Kadamtala?',
        'Need 24x7 blood donor or hospital?',
        'Find local shop or job vacancies...',
        'Auto / Toto or bike mechanic near you...'
      ];

  useEffect(() => {
    if (isUniversalSearchOpen) return;
    const interval = setInterval(() => {
      setPlaceholderIndex((prev) => (prev + 1) % placeholders.length);
    }, 4000);
    return () => clearInterval(interval);
  }, [placeholders.length, isUniversalSearchOpen]);

  // Calculate dynamic time of day greeting
  const greeting = useMemo(() => {
    const hour = new Date().getHours();
    if (isBengali) {
      if (hour < 12) return 'সুপ্রভাত';
      if (hour < 17) return 'শুভ অপরাহ্ন';
      return 'শুভ সন্ধ্যা';
    }
    if (hour < 12) return 'Good morning';
    if (hour < 17) return 'Good afternoon';
    return 'Good evening';
  }, [isBengali]);

  const resolvedDisplayName = (user?.name || firebaseUser?.displayName || '').trim();
  const userName = resolvedDisplayName ? resolvedDisplayName.split(' ')[0] : (isBengali ? 'নাগরিক' : 'Citizen');
  const avatarUrl = !avatarLoadError ? (user?.avatarUrl || firebaseUser?.photoURL || '') : '';
  const hasSession = Boolean(isAuthenticated || firebaseUser || user);

  // Calculate dynamic nearby items for horizontal scroll
  const nearbyFeatured = useMemo(() => {
    return UNIFIED_NEARBY_DIRECTORY.map((item) => {
      const dist = calculateHaversineDistance(location.lat, location.lng, item.lat, item.lng);
      return {
        ...item,
        distanceKm: dist,
        distanceText: formatDistanceString(dist)
      };
    })
      .sort((a, b) => (a.distanceKm || 0) - (b.distanceKm || 0))
      .slice(0, 8);
  }, [location.lat, location.lng]);

  const handleUseCurrentLocation = async (e: React.MouseEvent) => {
    e.stopPropagation();
    setIsDetectingLocation(true);
    setLocationError(null);
    try {
      const result = await returnToRealGps();
      if (!result.success) setLocationError(result.error || 'Unable to detect your device location.');
    } finally {
      setIsDetectingLocation(false);
    }
  };

  const quickServices = [
    { id: 'srv-transport', label: isBengali ? 'পরিবহন' : 'Transport', icon: <Bus className="w-5 h-5 text-blue-600 dark:text-blue-300" />, view: 'transport' as const, cat: 'Services' as NearbyCategoryType, bg: 'bg-blue-50 dark:bg-blue-900/30' },
    { id: 'srv-courier', label: isBengali ? 'কুরিয়ার' : 'Courier', icon: <Package className="w-5 h-5 text-blue-600 dark:text-blue-300" />, view: 'courier' as const, cat: 'Services' as NearbyCategoryType, bg: 'bg-blue-50 dark:bg-blue-900/30' },
    { id: 'srv-education', label: isBengali ? 'শিক্ষা' : 'Education', icon: <GraduationCap className="w-5 h-5 text-indigo-600 dark:text-indigo-300" />, view: 'education' as const, cat: 'Services' as NearbyCategoryType, bg: 'bg-indigo-50 dark:bg-indigo-950/40' },
    { id: 'srv-workers', label: isBengali ? 'কর্মী' : 'Workers', icon: <Wrench className="w-5 h-5 text-blue-600 dark:text-blue-300" />, view: 'nearby' as const, cat: 'Workers' as NearbyCategoryType, bg: 'bg-blue-50 dark:bg-blue-900/30' },
    { id: 'srv-medical', label: isBengali ? 'চিকিৎসা' : 'Medical', icon: <Stethoscope className="w-5 h-5 text-sky-700 dark:text-sky-200" />, view: 'medical' as const, cat: 'Medical' as NearbyCategoryType, bg: 'bg-sky-100/70 dark:bg-sky-900/40' },
    { id: 'srv-banks', label: isBengali ? 'ব্যাঙ্ক ও এটিএম' : 'Banks & ATMs', icon: <Building2 className="w-5 h-5 text-blue-600 dark:text-blue-300" />, view: 'banks-atms' as const, cat: 'Services' as NearbyCategoryType, bg: 'bg-blue-50 dark:bg-blue-900/30' },
    { id: 'srv-jobs', label: isBengali ? 'চাকরি' : 'Jobs', icon: <Briefcase className="w-5 h-5 text-sky-700 dark:text-sky-300" />, view: 'jobs' as const, cat: 'Jobs' as NearbyCategoryType, bg: 'bg-sky-50 dark:bg-sky-950/40' },
    { id: 'srv-vehicle', label: isBengali ? 'যানবাহন' : 'Vehicle', icon: <Car className="w-5 h-5 text-sky-700 dark:text-sky-300" />, view: 'vehicle-services' as const, cat: 'Vehicle' as NearbyCategoryType, bg: 'bg-sky-50 dark:bg-sky-950/40' },
    { id: 'srv-animal', label: isBengali ? 'প্রাণী সেবা' : 'Animal Help', icon: <PawPrint className="w-5 h-5 text-cyan-700 dark:text-cyan-300" />, view: 'animal-care' as const, cat: 'Animal' as NearbyCategoryType, bg: 'bg-cyan-50 dark:bg-cyan-950/40' },
    { id: 'srv-rentals', label: isBengali ? 'ভাড়া' : 'Rentals', icon: <HomeIcon className="w-5 h-5 text-blue-700 dark:text-blue-300" />, view: 'rentals' as const, cat: 'Rentals' as NearbyCategoryType, bg: 'bg-blue-50 dark:bg-blue-950/40' },
    { id: 'srv-dining', label: isBengali ? 'ক্যাফে ও রেস্তোরাঁ' : 'Cafés & Dining', icon: <Coffee className="w-5 h-5 text-amber-600 dark:text-amber-300" />, view: 'dining-marketplace' as const, cat: 'Dining' as NearbyCategoryType, bg: 'bg-amber-100/50 dark:bg-amber-900/40' },
    { id: 'srv-businesses', label: isBengali ? 'দোকান ও বাজার' : 'Shops & Mart', icon: <Store className="w-5 h-5 text-rose-700 dark:text-rose-300" />, view: 'shop-marketplace' as const, cat: 'Shops' as NearbyCategoryType, bg: 'bg-rose-50 dark:bg-rose-950/40' },
    { id: 'srv-govt', label: isBengali ? 'সরকারি' : 'Government', icon: <Landmark className="w-5 h-5 text-indigo-700 dark:text-indigo-300" />, view: 'government' as const, cat: 'Services' as NearbyCategoryType, bg: 'bg-indigo-50 dark:bg-indigo-950/40' },
    { id: 'srv-krishi', label: isBengali ? 'কৃষি সংযোগ' : 'Krishi Connect', icon: <Sprout className="w-5 h-5 text-emerald-700 dark:text-emerald-300" />, view: 'krishi-connect' as const, cat: 'Services' as NearbyCategoryType, bg: 'bg-emerald-50 dark:bg-emerald-950/40' },
    { id: 'srv-lostfound', label: isBengali ? 'হারানো ও প্রাপ্তি' : 'Lost & Found', icon: <HelpCircle className="w-5 h-5 text-orange-700 dark:text-orange-300" />, view: 'lost-found' as const, cat: 'Services' as NearbyCategoryType, bg: 'bg-orange-50 dark:bg-orange-950/40' },
    { id: 'srv-report', label: isBengali ? 'অভিযোগ' : 'Report Issue', icon: <AlertTriangle className="w-5 h-5 text-red-700 dark:text-red-400" />, view: 'report-problem' as const, cat: 'Services' as NearbyCategoryType, bg: 'bg-red-100/50 dark:bg-red-950/60' }
  ];

  return (
    <div className="w-full min-h-full bg-[#FAF8F5] dark:bg-[#020617] pb-32 select-none transition-colors overflow-x-hidden">
      {/* 1. MYJPG Top Header Bar (Compact 56px Sticky Bar) */}
      <header className="relative z-30 w-full shrink-0 bg-[#FAF8F5] dark:bg-[#0B1224] border-b border-[#E8E4DA] dark:border-white/10 sticky top-0 transition-colors">
        <div className="w-full max-w-5xl mx-auto px-4 sm:px-6 py-2.5 flex items-center justify-between gap-3 min-h-[56px]">
          {/* Logo & Branding */}
          <div
            id="home-top-logo"
            onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
            className="flex min-w-0 items-center cursor-pointer select-none group"
            title="MYJPG - Jalpaiguri Connect"
          >
            <JPGLogo size="sm" showText={true} />
          </div>

          {/* Notifications & Profile Avatar */}
          <div className="flex shrink-0 items-center gap-2">
            <DeveloperModePanel />
            <div id="home-notifications" data-tour-id="notifications">
              <NotificationBell userId={user?.id} />
            </div>
            {authLoading ? (
              <div
                className="w-9 h-9 sm:w-10 sm:h-10 rounded-full bg-slate-200 dark:bg-slate-700 animate-pulse"
                aria-label="Loading profile"
              />
            ) : hasSession ? (
              <button
                id="home-profile-btn"
                onClick={() => navigate('profile')}
                className="w-9 h-9 sm:w-10 sm:h-10 rounded-full bg-[#007AFF] dark:bg-blue-600 text-white flex items-center justify-center font-bold text-xs shadow-2xs cursor-pointer hover:ring-4 hover:ring-blue-300/50 hover:scale-105 active:scale-95 overflow-hidden transition-all duration-300 ease-out"
                title="View Profile"
              >
                {avatarUrl ? (
                  <img
                    src={avatarUrl}
                    alt={resolvedDisplayName || 'User'}
                    className="w-full h-full object-cover"
                    referrerPolicy="no-referrer"
                    onError={() => setAvatarLoadError(true)}
                  />
                ) : (
                  <span>{(resolvedDisplayName ? resolvedDisplayName.charAt(0) : 'C').toUpperCase()}</span>
                )}
              </button>
            ) : (
              <button
                id="home-signin-btn"
                onClick={() => navigate('auth')}
                className="min-h-9 text-xs font-extrabold text-white bg-[#007AFF] dark:bg-blue-600 px-3.5 py-1.5 rounded-full shadow-2xs hover:bg-blue-700 hover:scale-105 active:scale-95 transition-all duration-300 ease-out cursor-pointer"
              >
                {isBengali ? 'সাইন ইন' : 'Sign In'}
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Main Dashboard Content Stack */}
      <main className="relative z-0 w-full">
        <div className="max-w-5xl mx-auto p-4 sm:p-6 space-y-4">
          {/* 2. User Greeting Section */}
          <div className="flex items-center justify-between">
            <h2 className="text-base font-extrabold text-[#0F172A] dark:text-white tracking-tight flex items-center gap-1.5">
              <span className="truncate">{greeting}, {userName}</span>
              <span>👋</span>
            </h2>
          </div>

          {/* 3. Location & GPS Section */}
          <div className="flex items-center gap-2">
            <div
              id="home-locality-btn"
              onClick={() => setIsLocationSelectorOpen(true)}
              className="flex items-center gap-1 text-xs font-bold text-[#007AFF] dark:text-blue-400 cursor-pointer hover:underline hover:scale-[1.02] active:scale-[0.98] transition-all duration-200"
            >
              <MapPin className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate max-w-[180px] sm:max-w-[240px]">{tLocality(location.name || `${location.locality}, ${location.city || ''}`)}</span>
            </div>
            <button
              id="home-gps-detect-btn"
              onClick={handleUseCurrentLocation}
              disabled={isDetectingLocation}
              className="min-h-7 flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-blue-50 dark:bg-blue-950/60 text-[#007AFF] dark:text-blue-300 text-[10px] font-bold cursor-pointer hover:bg-blue-100 dark:hover:bg-blue-900 hover:scale-105 active:scale-95 transition-all duration-300 border border-blue-200/60 dark:border-blue-800/40"
              title="Use GPS to detect location"
            >
              {isDetectingLocation ? (
                <Loader2 className="w-3 h-3 animate-spin" />
              ) : (
                <Navigation className="w-3 h-3" />
              )}
              <span>{isBengali ? 'জিপিএস' : 'GPS'}</span>
            </button>
          </div>
          {locationError && <p role="status" className="text-[11px] font-semibold text-amber-700 dark:text-amber-300">{locationError}</p>}

          {/* 4. Search Section */}
          <div className="space-y-1.5 pt-0.5">
            <h3 className="text-xs font-extrabold text-gray-500 dark:text-gray-400 uppercase tracking-wider px-0.5">
              {isBengali ? 'আজ আপনার কি প্রয়োজন?' : 'What do you need today?'}
            </h3>
            <button
              type="button"
              onClick={() => setIsUniversalSearchOpen(true)}
              id="home-search-bar"
              aria-label={isBengali ? 'সর্বজনীন অনুসন্ধান খুলুন' : 'Open universal search'}
              className="w-full text-left bg-white dark:bg-[#0B1730] border border-sky-200/80 dark:border-sky-800/60 rounded-2xl px-4 py-3 flex items-center gap-3 shadow-2xs cursor-pointer hover:border-[#007AFF] dark:hover:border-sky-400 hover:shadow-md hover:scale-[1.01] active:scale-[0.99] transition-all duration-300 ease-out"
            >
              <Search className="w-4 h-4 text-[#007AFF] dark:text-sky-400 shrink-0" />
              <span className="text-xs font-medium text-gray-600 dark:text-gray-300 flex-1 truncate">
                {placeholders[placeholderIndex]}
              </span>
              <ChevronRight className="w-4 h-4 text-gray-400 dark:text-gray-500 shrink-0" />
            </button>
          </div>

        {/* MYJPG Smart Discover — Real-Time Personalized Recommendations */}
        <div id="home-smart-discover" data-tour-id="smart-discover">
          <SmartDiscoverCarousel />
        </div>

        {/* MYJPG Live City Pulse Widget */}
        <div id="home-city-pulse" data-tour-id="city-pulse">
          <CityPulseCard onNavigate={navigate} />
        </div>

        {/* 12 Quick Services Icon Grid */}
        <div id="home-city-services">
          <div className="flex items-center justify-between mb-3 px-1">
            <h3 className="text-sm font-extrabold text-[#0F172A] dark:text-white tracking-tight">
              {isBengali ? 'শহরের পরিষেবা' : 'City Services'}
            </h3>
            <button
              onClick={() => navigate('nearby')}
              className="text-xs font-bold text-[#007AFF] dark:text-[#38BDF8] hover:underline cursor-pointer"
            >
              {isBengali ? 'সব দেখুন' : 'View all'}
            </button>
          </div>

          <div className="grid grid-cols-4 sm:grid-cols-6 md:grid-cols-6 lg:grid-cols-6 gap-2.5 sm:gap-3">
            {quickServices.map((srv) => (
              <button
                key={srv.id}
                id={srv.id}
                onClick={() => {
                  if (srv.view === 'nearby') {
                    navigate('nearby', { category: srv.cat });
                  } else {
                    navigate(srv.view);
                  }
                }}
                className="bg-white dark:bg-[#0F172A] border border-[#E8E4DA] dark:border-white/10 rounded-2xl p-2.5 flex flex-col items-center justify-center text-center shadow-xs hover:border-[#007AFF] dark:hover:border-blue-500 hover:shadow-md hover:scale-105 active:scale-95 transition-all duration-300 ease-out cursor-pointer group"
              >
                <div
                  className={`w-11 h-11 rounded-xl ${srv.bg} dark:bg-blue-900/30 border border-transparent dark:border-blue-800/50 flex items-center justify-center mb-1.5 transition-transform group-hover:scale-105`}
                >
                  {srv.icon}
                </div>
                <span className="text-[11px] font-bold text-[#0F172A] dark:text-white leading-tight line-clamp-1">
                  {srv.label}
                </span>
              </button>
            ))}
          </div>
        </div>

        {/* Popular Government Services Section (Only 2 cards + View All) */}
        <div>
          <div className="flex items-center justify-between mb-3 px-1">
            <div className="flex items-center gap-1.5">
              <Landmark className="w-4 h-4 text-[#007AFF] dark:text-[#38BDF8]" />
              <h3 className="text-sm font-extrabold text-[#0F172A] dark:text-white tracking-tight">
                {isBengali ? 'জনপ্রিয় সরকারি পরিষেবা' : 'Popular Government Services'}
              </h3>
            </div>
            <button
              onClick={() => navigate('government')}
              className="text-xs font-bold text-[#007AFF] dark:text-[#38BDF8] hover:underline cursor-pointer flex items-center gap-0.5"
            >
              <span>{isBengali ? 'সব দেখুন' : 'View All'}</span>
              <ChevronRight className="w-3 h-3" />
            </button>
          </div>

          {/* Exactly 2 Government Service Cards */}
          <div className="grid grid-cols-2 gap-2.5">
            <div
              onClick={() => navigate('government')}
              className="bg-white dark:bg-[#0F172A] border border-[#E8E4DA] dark:border-white/10 rounded-2xl p-3.5 shadow-2xs hover:border-[#007AFF] dark:hover:border-blue-500 hover:shadow-md hover:scale-[1.02] active:scale-[0.98] transition-all duration-300 ease-out cursor-pointer flex flex-col justify-between"
            >
              <div>
                <div className="flex items-center justify-between gap-1 mb-2">
                  <span className="text-[9px] font-extrabold px-1.5 py-0.5 rounded-md bg-blue-50 dark:bg-blue-950/60 text-[#007AFF] dark:text-[#38BDF8] uppercase tracking-wider">
                    {isBengali ? 'অনলাইন পেমেন্ট' : 'Pay Online'}
                  </span>
                  <BadgeCheck className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />
                </div>
                <h4 className="font-extrabold text-xs text-[#0F172A] dark:text-white leading-snug">
                  {isBengali ? 'সম্পত্তি কর ও মিউটেশন' : 'Property Tax & Mutation'}
                </h4>
                <p className="text-[10px] text-slate-500 dark:text-slate-400 line-clamp-2 mt-1 font-medium">
                  {isBengali ? 'হোল্ডিং ট্যাক্স ও রসিদের জন্য জলপাইগুড়ি পুরসভার পোর্টাল' : 'Jalpaiguri Municipality portal for ward holding tax & receipts'}
                </p>
              </div>

              <div className="pt-2.5 mt-2 border-t border-[#F0ECE1] dark:border-white/10 flex items-center justify-between text-[10px] font-bold text-[#007AFF] dark:text-[#38BDF8]">
                <span>{isBengali ? 'অফিসিয়াল সরকারি পোর্টাল' : 'Official Government Portal'}</span>
                <ExternalLink className="w-3 h-3" />
              </div>
            </div>

            <div
              onClick={() => navigate('government')}
              className="bg-white dark:bg-[#0F172A] border border-[#E8E4DA] dark:border-white/10 rounded-2xl p-3.5 shadow-2xs hover:border-[#007AFF] dark:hover:border-blue-500 hover:shadow-md hover:scale-[1.02] active:scale-[0.98] transition-all duration-300 ease-out cursor-pointer flex flex-col justify-between"
            >
              <div>
                <div className="flex items-center justify-between gap-1 mb-2">
                  <span className="text-[9px] font-extrabold px-1.5 py-0.5 rounded-md bg-[#E0F2FE] dark:bg-[#153448] text-[#0369A1] dark:text-[#70C1FF] uppercase tracking-wider">
                    {isBengali ? 'অফিসিয়াল' : 'Official'}
                  </span>
                  <BadgeCheck className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />
                </div>
                <h4 className="font-extrabold text-xs text-[#0F172A] dark:text-white leading-snug">
                  {isBengali ? 'জন্ম ও মৃত্যু শংসাপত্র' : 'Birth & Death Certificates'}
                </h4>
                <p className="text-[10px] text-slate-500 dark:text-slate-400 line-clamp-2 mt-1 font-medium">
                  {isBengali ? 'জন্ম-মৃত্যু তথ্য পশ্চিমবঙ্গ ডিজিটাল নাগরিক শংসাপত্র' : 'Janma-Mrityu Tathya WB verified digital civic certificates'}
                </p>
              </div>

              <div className="pt-2.5 mt-2 border-t border-[#F0ECE1] dark:border-white/10 flex items-center justify-between text-[10px] font-bold text-[#007AFF] dark:text-[#38BDF8]">
                <span>{isBengali ? 'অফিসিয়াল সরকারি পোর্টাল' : 'Official Government Portal'}</span>
                <ExternalLink className="w-3 h-3" />
              </div>
            </div>
          </div>

          <div className="mt-2.5">
            <button
              onClick={() => navigate('government')}
              className="w-full py-2.5 rounded-2xl bg-[#FAF8F5] dark:bg-[#0F172A] border border-[#D2CEBE] dark:border-white/10 text-[#007AFF] dark:text-[#38BDF8] font-extrabold text-xs hover:bg-blue-50 dark:hover:bg-blue-900/20 hover:scale-[1.01] active:scale-[0.99] transition-all duration-300 cursor-pointer flex items-center justify-center gap-1.5 shadow-xs"
            >
              <Landmark className="w-3.5 h-3.5 text-[#007AFF] dark:text-[#38BDF8]" />
              <span>{isBengali ? 'সকল সরকারি পরিষেবা দেখুন' : 'View All Government Services'}</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Explore Jalpaiguri Map Section */}
        <section id="home-live-map" className="space-y-3">
          <div className="px-0.5">
            <h3 className="text-[17px] font-extrabold text-[#0F172A] dark:text-white tracking-tight leading-snug">
              {isBengali ? 'জলপাইগুড়ি ঘুরে দেখুন' : 'Explore Jalpaiguri'}
            </h3>
            <p className="text-xs sm:text-[13px] text-slate-500 dark:text-slate-400 mt-0.5">
              {isBengali ? 'আপনার চারপাশের জায়গা খুঁজুন' : 'Discover places around you'}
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

        {/* Live Traffic & Waterlogging Highlights */}
        <div id="home-traffic-card">
          <div className="flex items-center justify-between mb-3 px-1">
            <div className="flex items-center gap-2">
              <h3 className="text-sm font-extrabold text-[#0F172A] dark:text-white tracking-tight flex items-center gap-1.5">
                <Navigation className="w-4 h-4 text-[#007AFF] dark:text-[#38BDF8]" />
                <span>{isBengali ? 'লাইভ ট্রাফিক ও জলজট' : 'Live Traffic & Waterlogging'}</span>
              </h3>
              <span className="flex items-center gap-1 px-2 py-0.5 rounded-full bg-blue-500/10 border border-blue-500/30 text-blue-700 dark:text-blue-400 text-[10px] font-black uppercase tracking-wider">
                <span className="w-1.5 h-1.5 rounded-full bg-blue-500 animate-ping"></span>
                <span>{isBengali ? 'লাইভ' : 'Live'}</span>
              </span>
            </div>
            <button
              onClick={() => navigate('alerts')}
              className="text-xs font-bold text-[#007AFF] dark:text-[#38BDF8] hover:underline cursor-pointer flex items-center gap-0.5"
            >
              <span>{isBengali ? 'সম্পূর্ণ মানচিত্র' : 'Full Map'}</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div
            onClick={() => navigate('alerts')}
            className="bg-white dark:bg-[#0F172A] border border-[#E8E4DA] dark:border-white/10 rounded-3xl p-4 shadow-xs hover:border-[#007AFF] dark:hover:border-blue-500 hover:shadow-md hover:scale-[1.01] active:scale-[0.99] transition-all duration-300 ease-out cursor-pointer group space-y-2.5"
          >
            <div className="flex items-center justify-between text-xs font-bold">
              <span className="text-[#007AFF] dark:text-[#60A5FA] bg-blue-50 dark:bg-blue-950/60 px-2.5 py-0.5 rounded-full">
                {isBengali ? 'গুগল ট্রাফিক লেয়ার' : 'Google Traffic Layer'}
              </span>
              <span className="text-[11px] text-slate-400 dark:text-slate-500 font-medium flex items-center gap-1">
                <span>{isBengali ? 'রিয়েল-টাইম গতি' : 'Real-time Speeds'}</span>
              </span>
            </div>
            <h4 className="font-extrabold text-sm text-[#0F172A] dark:text-white group-hover:text-[#007AFF] dark:group-hover:text-[#38BDF8] transition-colors">
              {isBengali ? 'নজরদারিকৃত ট্রানজিট ও নিকাশী পথ' : 'Monitored Transit Corridors & Drainage'}
            </h4>
            <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
              {isBengali
                ? 'এনএইচ-২৭ তিস্তা সেতু, দিনবাজার, কদমতলা ও মোহিতনগরে রিয়েল-টাইম ট্রাফিক ও পুরসভার জলজটের তথ্য।'
                : 'Real-time Google Maps traffic on NH-27 Teesta Bridge, Dinbazar, Kadamtala & Mohitnagar. Verified municipal flood & waterlogging telemetry.'}
            </p>
            <div className="pt-2 border-t border-[#F0ECE1] dark:border-white/10 flex items-center justify-between text-[11px] font-bold text-[#007AFF] dark:text-[#38BDF8]">
              <span>{isBengali ? 'ট্রাফিক ও জলজট ওভারলে দেখুন' : 'Toggle Traffic & Waterlogging Overlays'}</span>
              <ChevronRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
            </div>
          </div>
        </div>

      </div>
      </main>
      <UniversalSearchOverlay
        isOpen={isUniversalSearchOpen}
        onClose={handleCloseUniversalSearch}
      />
    </div>
  );
};
