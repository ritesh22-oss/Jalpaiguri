import React, { useState, useMemo, useEffect } from 'react';
import {
  Search,
  Wrench,
  Stethoscope,
  Droplet,
  Briefcase,
  Car,
  Home as HomeIcon,
  Store,
  Landmark,
  AlertTriangle,
  ChevronRight,
  MapPin,
  Sun,
  Moon,
  Navigation,
  PhoneCall,
  Pill,
  ArrowRight,
  Globe,
  ShoppingBag,
  PackageSearch,
  Sprout,
  Compass,
  Clock,
  ExternalLink
} from 'lucide-react';
import { useNav } from '../../context/NavigationContext';
import { useTheme } from '../../context/ThemeContext';
import { useLanguage } from '../../context/LanguageContext';
import { useApp } from '../../context/AppContext';
import { useOnlineStatus } from '../../hooks/useOnlineStatus';
import { isVerifiedPublishedWorker } from '../../utils/workerLocation';
import { TourismDirectory } from '../tourism/TourismDirectory';

export const DiscoverView: React.FC = () => {
  const { navigate } = useNav();
  const { isDarkMode, toggleTheme } = useTheme();
  const { isBengali, toggleLanguage } = useLanguage();
  const [searchQuery, setSearchQuery] = useState('');
  const { workers, directoryStatus } = useApp();
  const { isOnline } = useOnlineStatus();
  const workerCount = (category: string) => {
    if (!isOnline || directoryStatus.workers === 'offline') return isBengali ? 'অফলাইন' : 'Offline';
    if (directoryStatus.workers === 'error') return isBengali ? 'তালিকা লোড করা যায়নি' : 'Unable to load listings';
    if (directoryStatus.workers !== 'ready') return isBengali ? 'লোড হচ্ছে…' : 'Loading listings…';
    const count = workers.filter(worker => worker.category === category && isVerifiedPublishedWorker(worker)).length;
    if (!count) return isBengali ? 'এখনও যাচাইকৃত তালিকা নেই' : 'No verified listings yet';
    return isBengali ? `${count.toLocaleString('bn-IN')}টি যাচাইকৃত তালিকা` : `${count} verified ${category.toLowerCase()}${count === 1 ? '' : 's'}`;
  };

  const directoryCategories = useMemo(() => [
    {
      title: isBengali ? 'উৎসব ও নাগরিক পরিষেবা' : 'Festivals & Civic Services',
      items: [
        {
          name: isBengali ? 'স্থান অন্বেষণ ও মানচিত্র' : 'Explore Places & Map Grounding',
          count: isBengali ? 'ক্লিনিক, দোকান ও দর্শনীয় স্থান' : 'Clinics, stores & tourist spots',
          view: 'maps-explorer' as const,
          icon: MapPin,
          isHighlight: true
        },
        {
          name: isBengali ? 'লাইভ ট্রাফিক ও জলজট' : 'Live Traffic & Waterlogging',
          count: isBengali ? 'রিয়েল-টাইম রাস্তার যান চলাচল' : 'Real-time road flow',
          view: 'alerts' as const,
          icon: Navigation,
          isHighlight: true
        },
        {
          name: isBengali ? 'নাগরিক সমস্যা জানান' : 'Report Civic Issue',
          count: isBengali ? 'সরাসরি ওয়ার্ড পরিদর্শককে' : 'Direct to ward inspector',
          view: 'report-problem' as const,
          icon: AlertTriangle
        },
        {
          name: isBengali ? 'পৌরসভা ও সরকারি প্রকল্প' : 'Municipal Schemes',
          count: isBengali ? 'সরকারি প্রকল্প দেখুন' : 'Browse government schemes',
          view: 'government' as const,
          icon: Landmark
        },
        {
          name: isBengali ? 'হারানো ও প্রাপ্তি সামগ্রী' : 'Lost & Found Items',
          count: isBengali ? 'কমিউনিটির হারানো জিনিসপত্র' : 'Community lost items',
          view: 'lost-found' as const,
          icon: MapPin
        }
      ]
    },
    {
      title: isBengali ? 'হোম ও কারিগরি সেবা' : 'Home & Technical Services',
      items: [
        {
          name: isBengali ? 'ইলেকট্রিশিয়ান' : 'Electricians',
          count: workerCount('Electrician'), params: { category: 'Electrician', verifiedListings: true },
          view: 'workers' as const,
          icon: Wrench
        },
        {
          name: isBengali ? 'প্লাম্বার' : 'Plumbers',
          count: workerCount('Plumber'), params: { category: 'Plumber', verifiedListings: true },
          view: 'workers' as const,
          icon: Wrench
        },
        {
          name: isBengali ? 'ছুতোর ও আসবাবপত্র মিস্ত্রি' : 'Carpenters & Furniture',
          count: workerCount('Carpenter'), params: { category: 'Carpenter', verifiedListings: true },
          view: 'workers' as const,
          icon: Wrench
        },
        {
          name: isBengali ? 'রংমিস্ত্রি' : 'Painters',
          count: workerCount('Painter'), params: { category: 'Painter', verifiedListings: true },
          view: 'workers' as const,
          icon: Wrench
        }
      ]
    },
    {
      title: isBengali ? 'জরুরি ও স্বাস্থ্যসেবা' : 'Emergency & Healthcare',
      items: [
        {
          name: isBengali ? 'বিশেষজ্ঞ চিকিৎসক' : 'Specialist Doctors',
          count: isBengali ? 'চিকিৎসকের তালিকা' : 'Browse doctors', params: { tab: 'doctors' },
          view: 'medical' as const,
          icon: Stethoscope
        },
        {
          name: isBengali ? 'ব্লাড ব্যাংক ও রক্তদাতা' : 'Blood Bank & Donors',
          count: isBengali ? 'ব্লাড ব্যাংক ও দাতা খুঁজুন' : 'Find blood banks and donors',
          view: 'blood' as const,
          icon: Droplet
        },
        {
          name: isBengali ? 'ফার্মেসি' : 'Pharmacies',
          count: isBengali ? 'ফার্মেসি খুঁজুন' : 'Find pharmacies', params: { tab: 'pharmacies' },
          view: 'medical' as const,
          icon: Pill
        },
        {
          name: isBengali ? 'অ্যাম্বুলেন্স ও হাসপাতাল ডেস্ক' : 'Ambulance & Hospital Desk',
          count: isBengali ? 'জরুরি নম্বর' : 'Emergency contacts',
          view: 'emergency' as const,
          icon: PhoneCall
        }
      ]
    },
    {
      title: isBengali ? 'জীবিকা, কৃষি ও ব্যবসা-বাণিজ্য' : 'Livelihood, Krishi & Commerce',
      items: [
        {
          name: isBengali ? 'কৃষি সংযোগ (চা, ধান ও বাজার দর)' : 'Krishi Connect (Tea, Crops & Mandis)',
          count: isBengali ? 'কেভিকে পরামর্শ, মাটি পরীক্ষা ও বাজার দর' : 'KVK advisory, eNAM & soil lab',
          view: 'krishi-connect' as const,
          icon: Sprout,
          isHighlight: true
        },
        {
          name: isBengali ? 'জলপাইগুড়ি স্থানীয় বাজার ও দোকান' : 'Local Marketplace & Shops',
          count: isBengali ? 'দোকান, পানীয় জল ও সাপ্তাহিক হাট' : 'Shops, Water Jar Suppliers & Local Haats',
          view: 'shop-marketplace' as const,
          icon: ShoppingBag
        },
        {
          name: isBengali ? 'স্মার্ট পণ্য সন্ধান (কোথায় পাওয়া যাবে)' : 'Smart Product Finder',
          count: isBengali ? 'পণ্যের দাম ও প্রাপ্যতা' : 'Live price & store locator',
          view: 'smart-shopping-search' as const,
          icon: PackageSearch
        },
        {
          name: isBengali ? 'দোকানদার প্ল্যাটফর্ম ও মার্চেন্ট হাব' : 'Shop Owner & Merchant Hub',
          count: isBengali ? 'দোকান পরিচালনা ও নতুন দোকান যোগ' : 'Manage catalog or add shop',
          view: 'merchant-dashboard' as const,
          icon: Store
        },
        {
          name: isBengali ? 'স্থানীয় চাকরি, টিউটর ও দক্ষতা' : 'Local Jobs & Skill Training',
          count: isBengali ? 'চাকরি ও উৎকর্ষ বাংলা প্রশিক্ষণ' : 'Vacancies & Utkarsh Bangla',
          view: 'jobs' as const,
          icon: Briefcase
        },
        {
          name: isBengali ? 'অটো / টোটো ও পাবলিক ট্রান্সপোর্ট' : 'Auto / Toto & Transit Hubs',
          count: isBengali ? 'স্টেশন, এনবিএসটিসি ও দিনবাজার রুট' : 'Station, NBSTC & local routes',
          view: 'vehicle' as const,
          icon: Car
        },
        {
          name: isBengali ? 'বাড়ি, হল ও রুম ভাড়া' : 'Rentals & Event Halls',
          count: isBengali ? 'বাসা, যানবাহন ও অনুষ্ঠান ভবন' : 'Rooms, bikes & event hall rentals',
          view: 'rentals' as const,
          icon: HomeIcon
        }
      ]
    }
  ], [isBengali, workers, directoryStatus.workers, isOnline]);

  // Filter sections and items based on search query
  const filteredCategories = useMemo(() => {
    if (!searchQuery.trim()) return directoryCategories;
    const query = searchQuery.toLowerCase().trim();
    return directoryCategories
      .map((sec) => ({
        ...sec,
        items: sec.items.filter(
          (item) =>
            item.name.toLowerCase().includes(query) ||
            item.count.toLowerCase().includes(query) ||
            sec.title.toLowerCase().includes(query)
        )
      }))
      .filter((sec) => sec.items.length > 0);
  }, [searchQuery, directoryCategories]);

  return (
    <div className="w-full min-h-full bg-[#FAF8F5] dark:bg-[#020617] text-[#0F172A] dark:text-[#E2E8F0] pb-32 select-none transition-colors duration-200">
      {/* Attached Top Header */}
      <header className="w-full sticky top-0 z-30 bg-[#FAF8F5]/95 dark:bg-[#020617]/95 backdrop-blur-md border-b border-[#E8E4DA] dark:border-white/10 shadow-2xs">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 py-3 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0 flex-1">
              <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight text-[#0F172A] dark:text-white truncate">
                {isBengali ? 'অন্বেষণ' : 'Discover'}
              </h1>
              <p className="text-[10px] sm:text-[11px] font-semibold text-slate-500 dark:text-slate-400 truncate">
                {isBengali ? 'জলপাইগুড়ির নাগরিক ও স্থানীয় পরিমণ্ডল' : 'Jalpaiguri civic & local ecosystem'}
              </p>
            </div>

            <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
              <button
                onClick={() => navigate('home')}
                className="w-8 h-8 rounded-full bg-white dark:bg-[#1E293B] border border-[#E8E4DA] dark:border-white/10 flex items-center justify-center text-[#007AFF] dark:text-blue-400 shadow-2xs hover:bg-blue-50 dark:hover:bg-blue-900/20 hover:scale-105 active:scale-95 transition-all duration-300 cursor-pointer"
                aria-label="Home"
                title="Return to Dashboard"
              >
                <HomeIcon className="w-4 h-4 stroke-[2.5]" />
              </button>

              {/* Language Switcher */}
              <button
                type="button"
                onClick={toggleLanguage}
                className="min-w-[60px] h-9 px-2.5 rounded-full bg-white dark:bg-[#1E293B] border border-[#E8E4DA] dark:border-white/10 text-xs font-bold text-[#007AFF] dark:text-[#60A5FA] flex items-center justify-center gap-1 shadow-2xs cursor-pointer active:scale-[0.94] transition-transform duration-150 shrink-0 whitespace-nowrap"
                title={isBengali ? 'Switch to English' : 'Switch to Bengali'}
                aria-label={isBengali ? 'Switch to English' : 'Switch to Bengali'}
              >
                <Globe className="w-3.5 h-3.5 shrink-0" />
                <span>{isBengali ? 'EN' : 'বাংলা'}</span>
              </button>

              {/* Theme Toggle Button */}
              <button
                onClick={toggleTheme}
                className="w-8 h-8 rounded-xl bg-white dark:bg-[#1E293B] border border-[#E8E4DA] dark:border-white/10 flex items-center justify-center text-slate-500 dark:text-slate-400 shadow-2xs hover:bg-[#F2EFE9] dark:hover:bg-white/5 hover:scale-105 active:scale-95 transition-all duration-300 cursor-pointer"
                title="Toggle Light/Dark Theme"
              >
                {isDarkMode ? (
                  <Sun className="w-4 h-4 text-amber-400" />
                ) : (
                  <Moon className="w-4 h-4 text-[#007AFF]" />
                )}
              </button>

            </div>
          </div>

          {/* Search input */}
          <div className="w-full bg-white dark:bg-[#1E293B] border border-[#D2CEBE] dark:border-white/10 rounded-xl px-3.5 py-2 flex items-center gap-2.5 shadow-2xs focus-within:border-[#007AFF] dark:focus-within:border-[#60A5FA] transition-all">
            <Search className="w-4 h-4 text-slate-400 dark:text-slate-500 shrink-0" />
            <input
              type="text"
              placeholder={isBengali ? 'ট্রাফিক, সেবা, ডাক্তার, চাকরি, ওয়ার্ড খুঁজুন...' : 'Search traffic, services, doctors, jobs, wards...'}
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full text-xs font-semibold text-[#0F172A] dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none bg-transparent"
            />
            {searchQuery && (
              <button
                onClick={() => setSearchQuery('')}
                className="text-slate-400 hover:text-[#0F172A] dark:hover:text-white"
              >
                ×
              </button>
            )}
          </div>
        </div>
      </header>

      <div className="max-w-5xl mx-auto p-4 sm:p-6 space-y-6">
        {/* Featured Live Traffic & Waterlogging Card */}
        <div
          onClick={() => navigate('alerts')}
          className="p-4 rounded-3xl bg-gradient-to-br from-[#007AFF] to-[#0056b3] dark:from-[#1e3a8a] dark:to-[#0f172a] text-white shadow-md border border-[#007AFF]/20 dark:border-white/10 space-y-3 cursor-pointer group hover:scale-[1.02] active:scale-[0.98] transition-all duration-300 ease-out"
        >
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-blue-400/20 text-blue-300 text-[10px] font-extrabold tracking-wide uppercase border border-blue-400/30">
              <span className="w-1.5 h-1.5 rounded-full bg-blue-400 animate-ping"></span>
              <span>{isBengali ? 'লাইভ তথ্য' : 'Live Telemetry'}</span>
            </span>
            <span className="text-[11px] font-bold text-blue-200 group-hover:translate-x-0.5 transition-transform flex items-center gap-1">
              <span>{isBengali ? 'মানচিত্র খুলুন' : 'Open Map'}</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </span>
          </div>

          <div>
            <h2 className="text-base font-extrabold tracking-tight text-white flex items-center gap-2">
              <Navigation className="w-4 h-4 text-blue-400" />
              <span>{isBengali ? 'লাইভ ট্রাফিক ও জলজট' : 'Live Traffic & Waterlogging'}</span>
            </h2>
            <p className="text-xs text-blue-100/80 mt-1 leading-relaxed">
              {isBengali
                ? 'জলপাইগুড়ির প্রধান ট্রানজিট রুটে রিয়েল-টাইম গুগল ম্যাপস ট্রাফিক ও পুরসভার জলজট পর্যবেক্ষণ।'
                : 'Real-time Google Maps Traffic Layer on Jalpaiguri transit corridors + official waterlogging & precipitation telemetry.'}
            </p>
          </div>

          <div className="pt-2 flex items-center gap-4 text-[11px] font-semibold text-blue-200/90 border-t border-white/10">
            <div className="flex items-center gap-1">
              <span className="w-2 h-2 rounded-full bg-blue-400"></span>
              <span>{isBengali ? 'এনএইচ-২৭ ও তিস্তা' : 'NH-27 & Teesta'}</span>
            </div>
            <div className="flex items-center gap-1">
              <span className="w-2 h-2 rounded-full bg-blue-400"></span>
              <span>{isBengali ? 'দিনবাজার ডিবি রোড' : 'Dinbazar DB Road'}</span>
            </div>
            <div className="flex items-center gap-1">
              <span className="w-2 h-2 rounded-full bg-blue-400"></span>
              <span>{isBengali ? 'কদমতলা' : 'Kadamtala'}</span>
            </div>
          </div>
        </div>

        <TourismDirectory isBengali={isBengali} />

        {/* Directory Categorized Sections */}
        {filteredCategories.map((sec, idx) => (
          <div key={idx} className="space-y-2.5">
            <h2 className="text-xs font-extrabold text-slate-500 dark:text-slate-400 uppercase tracking-wider px-1">
              {sec.title}
            </h2>
            <div className="bg-white dark:bg-[#0B1224] rounded-3xl border border-[#E8E4DA] dark:border-white/10 divide-y divide-[#F0ECE1] dark:divide-white/5 shadow-xs overflow-hidden">
              {sec.items.map((item, i) => {
                const IconComponent = item.icon || ChevronRight;
                return (
                   <div
                    key={i}
                    onClick={() => navigate(item.view, 'params' in item ? item.params : undefined)}
                    className="p-3.5 flex items-center justify-between hover:bg-blue-50 dark:hover:bg-blue-900/30 transition-all duration-300 ease-out cursor-pointer group active:bg-blue-100 dark:active:bg-blue-900/40"
                  >
                    <div className="flex items-center gap-3">
                      <div className="w-9 h-9 rounded-2xl bg-blue-50 dark:bg-blue-900/40 text-[#007AFF] dark:text-blue-400 flex items-center justify-center shrink-0 group-hover:scale-110 group-hover:bg-blue-100 dark:group-hover:bg-blue-800/60 transition-all">
                        <IconComponent className="w-4 h-4" />
                      </div>
                      <div>
                        <h3 className="text-xs font-extrabold text-[#0F172A] dark:text-white group-hover:text-[#007AFF] dark:group-hover:text-blue-400 transition-colors">
                          {item.name}
                        </h3>
                        <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 group-hover:text-blue-600/70 dark:group-hover:text-blue-300/70 transition-colors">
                          {item.count}
                        </span>
                      </div>
                    </div>
                    <ChevronRight className="w-4 h-4 text-slate-400 dark:text-slate-500 group-hover:text-[#007AFF] dark:group-hover:text-blue-400 group-hover:translate-x-1 transition-all" />
                  </div>
                );
              })}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
