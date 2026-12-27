import { placeMarkerStyle } from '../map/placeMarkerStyle';
import React, { useState, useMemo, useEffect, useRef } from 'react';
import {
  Landmark,
  Building2,
  Search,
  MapPin,
  Clock,
  Phone,
  Globe,
  Navigation,
  CheckCircle2,
  Filter,
  ExternalLink,
  ChevronLeft,
  X,
  CreditCard,
  ShieldCheck,
  Calendar,
  UserCheck,
  SlidersHorizontal,
  Compass,
  Map,
  List,
  Info,
  DollarSign,
  Briefcase,
  AlertCircle,
  Copy,
  Check
} from 'lucide-react';
import {
  AdvancedMarker,
  Map as GoogleMapCanvas,
  Pin,
  useMap
} from '@vis.gl/react-google-maps';
import { useNav } from '../../context/NavigationContext';
import { useApp } from '../../context/AppContext';
import { useLocation } from '../../context/LocationContext';
import { useLanguage } from '../../context/LanguageContext';
import { useTheme } from '../../context/ThemeContext';
import {
  BankEntity,
  VERIFIED_JALPAIGURI_BANKS_AND_ATMS,
  isOfficialBankUrl
} from '../../data/banksData';
import { calculateHaversineDistance, formatDistanceString } from '../../data/jalpaiguriLocalities';
import { getAdminPlaceThumbnails } from '../../utils/placesPhotoClient';
import {
  DEFAULT_GOOGLE_MAP_ID,
  GMP_SOLUTION_CHANNEL,
  MyJpgMapsProvider,
  useGoogleMapsApiKey
} from '../../utils/googleMapsHelpers';

const BanksBoundsFitter: React.FC<{
  items: BankEntity[];
  userLat: number;
  userLng: number;
}> = ({ items, userLat, userLng }) => {
  const map = useMap();
  useEffect(() => {
    if (!map || typeof google === 'undefined' || !google.maps?.LatLngBounds) return;
    if (items.length === 0) return;
    const bounds = new google.maps.LatLngBounds();
    bounds.extend({ lat: userLat, lng: userLng });
    items.forEach((it) => bounds.extend({ lat: it.latitude, lng: it.longitude }));
    map.fitBounds(bounds, { top: 40, right: 40, bottom: 40, left: 40 });
  }, [map, items, userLat, userLng]);
  return null;
};

type TabType = 'BANKS' | 'ATMs' | 'ALL';
type SubViewMode = 'list' | 'map';
type SortOption = 'nearest' | 'bank' | 'open' | 'cdm';

export const BanksAtmsView: React.FC = () => {
  const { goBack, navigate } = useNav();
  const { placeThumbnails } = useApp();
  const { location } = useLocation();
  const { isBengali } = useLanguage();

  const [activeTab, setActiveTab] = useState<TabType>('ALL');
  const [viewMode, setViewMode] = useState<SubViewMode>('list');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedFilter, setSelectedFilter] = useState<string>('All');
  const [sortBy, setSortBy] = useState<SortOption>('nearest');
  const [selectedEntity, setSelectedEntity] = useState<BankEntity | null>(null);

  const { isDarkMode } = useTheme();
  const { apiKey: mapsApiKey, isLoading: isMapsKeyLoading } = useGoogleMapsApiKey();

  const [redirectModalUrl, setRedirectModalUrl] = useState<string | null>(null);
  const [redirectModalTitle, setRedirectModalTitle] = useState<string>('');
  const [linkWarning, setLinkWarning] = useState<string | null>(null);
  const [copiedIfscId, setCopiedIfscId] = useState<string | null>(null);

  // Calculate distances & filter items
  const processedData = useMemo(() => {
    return VERIFIED_JALPAIGURI_BANKS_AND_ATMS.map((item) => {
      const dist = calculateHaversineDistance(location?.lat ?? NaN, location?.lng ?? NaN, item.latitude, item.longitude);
      return {
        ...item,
        distanceKm: dist,
        distanceText: Number.isFinite(dist) ? `Approx. ${formatDistanceString(dist)}` : ''
      };
    });
  }, [location?.lat, location?.lng]);

  const filteredItems = useMemo(() => {
    let result = processedData;

    // Filter by Tab
    if (activeTab === 'BANKS') {
      result = result.filter((item) => item.type === 'BANK');
    } else if (activeTab === 'ATMs') {
      result = result.filter((item) => item.type === 'ATM');
    }

    // Filter by Selected Filter Chip
    if (selectedFilter === 'Government Bank') {
      result = result.filter((item) => item.category === 'Government Bank');
    } else if (selectedFilter === 'Private Bank') {
      result = result.filter((item) => item.category === 'Private Bank');
    } else if (selectedFilter === 'Small Finance Bank') {
      result = result.filter((item) => item.category === 'Small Finance Bank');
    } else if (selectedFilter === 'Cash Deposit') {
      result = result.filter((item) => item.cashDeposit);
    } else if (selectedFilter === '24×7 ATM') {
      result = result.filter((item) => item.atm24x7 || item.is24x7);
    } else if (selectedFilter === 'Locker') {
      result = result.filter((item) => item.services.includes('Locker Facility') || item.services.includes('Locker'));
    } else if (selectedFilter === 'Loans') {
      result = result.filter((item) => item.services.some(s => s.toLowerCase().includes('loan')));
    } else if (selectedFilter === 'Forex') {
      result = result.filter((item) => item.services.some(s => s.toLowerCase().includes('forex')));
    } else if (selectedFilter === 'Open Now') {
      result = result.filter((item) => item.isOpenNow);
    }

    // Filter by Search Query
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim();
      result = result.filter(
        (item) =>
          item.bankName.toLowerCase().includes(q) ||
          item.branchName.toLowerCase().includes(q) ||
          item.address.toLowerCase().includes(q) ||
          item.locality.toLowerCase().includes(q) ||
          (item.ifsc && item.ifsc.toLowerCase().includes(q)) ||
          item.services.some((s) => s.toLowerCase().includes(q))
      );
    }

    // Sort Items
    if (sortBy === 'nearest') {
      result.sort((a, b) => a.distanceKm - b.distanceKm);
    } else if (sortBy === 'bank') {
      result.sort((a, b) => a.bankName.localeCompare(b.bankName));
    } else if (sortBy === 'open') {
      result.sort((a, b) => (b.isOpenNow ? 1 : 0) - (a.isOpenNow ? 1 : 0));
    } else if (sortBy === 'cdm') {
      result.sort((a, b) => (b.cashDeposit ? 1 : 0) - (a.cashDeposit ? 1 : 0));
    }

    return result;
  }, [processedData, activeTab, selectedFilter, searchQuery, sortBy]);

  const handleSeeInMap = (item: BankEntity) => {
    navigate('maps-explorer', {
      viewMode: 'map',
      autoRoute: true,
      targetPlace: {
        id: `bank-${item.id}`,
        placeId: item.id,
        name: `${item.bankName} — ${item.branchName}`,
        category: 'Commercial & Markets',
        subcategory: item.type === 'ATM' ? (isBengali ? 'ব্যাংক এটিএম' : 'Bank ATM') : (isBengali ? 'ব্যাংক শাখা' : 'Bank Branch'),
        formattedAddress: item.address,
        lat: item.latitude,
        lng: item.longitude,
        phone: item.phone || item.customerCare,
        openingHours: item.is24x7 ? 'Open 24×7' : item.openingHours,
        features: item.services,
        distanceText: item.distanceText,
        description: item.ifsc
          ? `IFSC: ${item.ifsc}${item.branchCode ? ` • Branch Code: ${item.branchCode}` : ''} • ${item.workingDays} (${item.openingHours})`
          : `${item.workingDays} (${item.openingHours})`
      }
    });
  };

  const handleCopyIfsc = async (id: string, ifsc: string) => {
    try {
      await navigator.clipboard.writeText(ifsc);
      setCopiedIfscId(id);
      window.setTimeout(() => {
        setCopiedIfscId((prev) => (prev === id ? null : prev));
      }, 1800);
    } catch {
      // Fallback ignored if clipboard is restricted
    }
  };

  const handleOpenExternal = (url: string, title: string) => {
    if (!url) return;
    if (isOfficialBankUrl(url)) {
      setLinkWarning(null);
      setRedirectModalUrl(url);
      setRedirectModalTitle(title);
    } else {
      setLinkWarning(isBengali ? 'অননুমোদিত ব্যাংক লিংক।' : 'Unverified bank link prevented for safety.');
    }
  };

  const filterChips = [
    'All',
    'Government Bank',
    'Private Bank',
    'Small Finance Bank',
    'Open Now',
    '24×7 ATM',
    'Cash Deposit',
    'Locker',
    'Loans',
    'Forex'
  ];

  return (
    <div className="w-full min-h-screen bg-[#FAF8F5] dark:bg-[#0B132B] pb-28 select-none transition-colors">
      {/* Top Header */}
      <div className="w-full bg-white dark:bg-[#121E2C] border-b border-gray-100 dark:border-white/10 sticky top-0 z-30 shadow-2xs">
        <div className="max-w-4xl mx-auto px-4 pt-3 pb-3 space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <button
              id="btn-banks-back"
              onClick={goBack}
              className="p-1.5 rounded-xl bg-gray-50 dark:bg-white/5 text-gray-700 dark:text-gray-200 hover:bg-gray-100 dark:hover:bg-white/10 active:scale-95 transition-all cursor-pointer"
            >
              <ChevronLeft className="w-5 h-5" />
            </button>
            <div>
              <h1 className="text-base font-black text-gray-900 dark:text-white flex items-center gap-1.5">
                <Landmark className="w-5 h-5 text-[#007AFF] dark:text-blue-400" />
                <span>{isBengali ? 'ব্যাঙ্ক ও এটিএম নির্দেশিকা' : 'Banks & ATMs Jalpaiguri'}</span>
              </h1>
              <p className="text-[10px] font-medium text-gray-500 dark:text-gray-400">
                {isBengali ? 'জলপাইগুড়ির সমস্ত ভেরিফায়েড ব্যাঙ্ক ও এটিএম' : 'Verified Branches & 24x7 ATMs'}
              </p>
            </div>
          </div>

          {/* Toggle View Mode: List / Map */}
          <div className="flex items-center p-0.5 rounded-xl bg-gray-100 dark:bg-white/5 border border-gray-200/80 dark:border-white/10">
            <button
              id="btn-view-list"
              onClick={() => setViewMode('list')}
              className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer flex items-center gap-1 ${
                viewMode === 'list'
                  ? 'bg-[#007AFF] text-white shadow-2xs'
                  : 'text-gray-600 dark:text-gray-400 hover:text-gray-900'
              }`}
            >
              <List className="w-3.5 h-3.5" />
              <span>{isBengali ? 'তালিকা' : 'List'}</span>
            </button>
            <button
              id="btn-view-map"
              onClick={() => setViewMode('map')}
              className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer flex items-center gap-1 ${
                viewMode === 'map'
                  ? 'bg-[#007AFF] text-white shadow-2xs'
                  : 'text-gray-600 dark:text-gray-400 hover:text-gray-900'
              }`}
            >
              <Map className="w-3.5 h-3.5" />
              <span>{isBengali ? 'ম্যাপ' : 'Map'}</span>
            </button>
          </div>
        </div>

        {/* Search Input Box */}
        <div className="relative">
          <Search className="w-4 h-4 text-gray-400 absolute left-3.5 top-3" />
          <input
            id="input-banks-search"
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={
              isBengali
                ? 'SBI, HDFC, Axis, কদমতলা, দিনবাজার বা এটিএম খুঁজুন...'
                : 'Search SBI, HDFC, Axis, Kadamtala, Dinbazar, ATM...'
            }
            className="w-full pl-10 pr-9 py-2.5 rounded-xl bg-gray-50 dark:bg-white/5 border border-gray-200 dark:border-white/10 text-xs font-medium text-gray-900 dark:text-white placeholder-gray-400 focus:outline-none focus:border-[#007AFF] dark:focus:border-blue-500 transition-all"
          />
          {searchQuery && (
            <button
              onClick={() => setSearchQuery('')}
              className="absolute right-3 top-3 text-gray-400 hover:text-gray-600 dark:hover:text-gray-200"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* Primary Category Tabs: BANKS | ATMs | ALL */}
        <div className="grid grid-cols-3 gap-1.5 p-1 rounded-xl bg-gray-100/90 dark:bg-white/5 border border-gray-200/60 dark:border-white/10">
          <button
            id="tab-banks-all"
            onClick={() => setActiveTab('ALL')}
            className={`py-1.5 rounded-lg text-xs font-black transition-all cursor-pointer flex items-center justify-center gap-1 ${
              activeTab === 'ALL'
                ? 'bg-white dark:bg-blue-900/60 text-[#007AFF] dark:text-blue-300 shadow-2xs'
                : 'text-gray-600 dark:text-gray-400 hover:text-gray-900'
            }`}
          >
            <span>{isBengali ? 'সবগুলো' : 'All'}</span>
            <span className="text-[10px] px-1.5 py-0.2 rounded-full bg-blue-50 dark:bg-blue-950/80 font-extrabold">
              {processedData.length}
            </span>
          </button>
          <button
            id="tab-banks-only"
            onClick={() => setActiveTab('BANKS')}
            className={`py-1.5 rounded-lg text-xs font-black transition-all cursor-pointer flex items-center justify-center gap-1 ${
              activeTab === 'BANKS'
                ? 'bg-[#007AFF] text-white shadow-2xs'
                : 'text-gray-600 dark:text-gray-400 hover:text-gray-900'
            }`}
          >
            <Building2 className="w-3.5 h-3.5" />
            <span>{isBengali ? 'ব্যাঙ্ক' : 'Banks'}</span>
          </button>
          <button
            id="tab-atms-only"
            onClick={() => setActiveTab('ATMs')}
            className={`py-1.5 rounded-lg text-xs font-black transition-all cursor-pointer flex items-center justify-center gap-1 ${
              activeTab === 'ATMs'
                ? 'bg-blue-600 text-white shadow-2xs'
                : 'text-gray-600 dark:text-gray-400 hover:text-gray-900'
            }`}
          >
            <CreditCard className="w-3.5 h-3.5" />
            <span>{isBengali ? 'এটিএম' : 'ATMs'}</span>
          </button>
        </div>

        {/* Filter Chips Horizontal Scroll */}
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pt-1 pb-0.5">
          <div className="flex items-center gap-1 text-[10px] font-bold text-gray-400 shrink-0 uppercase tracking-wider pr-1">
            <Filter className="w-3 h-3" />
            <span>{isBengali ? 'ফিল্টার' : 'Filter'}</span>
          </div>
          {filterChips.map((chip) => {
            const isSelected = selectedFilter === chip;
            return (
              <button
                key={chip}
                onClick={() => setSelectedFilter(chip)}
                className={`px-3 py-1 rounded-full text-[11px] font-bold whitespace-nowrap transition-all cursor-pointer shrink-0 border ${
                  isSelected
                    ? 'bg-[#007AFF] text-white border-[#007AFF] shadow-2xs'
                    : 'bg-white dark:bg-white/5 text-gray-700 dark:text-gray-300 border-gray-200 dark:border-white/10 hover:border-[#007AFF]'
                }`}
              >
                {chip}
              </button>
            );
          })}
        </div>
        </div>
      </div>

      {/* Main Content Area */}
      <div className="max-w-4xl mx-auto p-4 space-y-4">
        {/* Results Header Count & Sort options */}
        <div className="flex items-center justify-between text-xs font-extrabold text-gray-500 dark:text-gray-400 px-0.5">
          <span>
            {isBengali
              ? `${filteredItems.length} টি ভেরিফায়েড কেন্দ্র পাওয়া গেছে`
              : `Found ${filteredItems.length} verified branches & ATMs`}
          </span>

          <div className="flex items-center gap-1">
            <SlidersHorizontal className="w-3.5 h-3.5 text-gray-400" />
            <select
              id="select-banks-sort"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as SortOption)}
              className="bg-transparent text-xs font-bold text-[#007AFF] dark:text-blue-400 focus:outline-none cursor-pointer"
            >
              <option value="nearest">{isBengali ? 'নিকটতম (GPS)' : 'Nearest'}</option>
              <option value="bank">{isBengali ? 'ব্যাঙ্ক নাম' : 'Bank Name'}</option>
              <option value="open">{isBengali ? 'খোলা আছে' : 'Open Now'}</option>
              <option value="cdm">{isBengali ? 'ক্যাশ ডিপোজিট' : 'Cash Deposit'}</option>
            </select>
          </div>
        </div>

        {linkWarning && (
          <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-200 text-xs font-semibold text-amber-800 flex items-center justify-between">
            <span>{linkWarning}</span>
            <button onClick={() => setLinkWarning(null)} className="cursor-pointer"><X className="w-3.5 h-3.5" /></button>
          </div>
        )}

        {/* MAP VIEW */}
        {viewMode === 'map' && (
          <div className="space-y-3">
            <div className="w-full h-80 rounded-2xl border border-gray-200 dark:border-white/10 shadow-sm overflow-hidden relative z-10 bg-slate-100">
              {isMapsKeyLoading ? (
                <div className="w-full h-full flex items-center justify-center text-xs font-bold text-gray-500">
                  Loading Google Maps...
                </div>
              ) : !mapsApiKey ? (
                <div className="w-full h-full flex items-center justify-center text-xs font-bold text-gray-600 p-4 text-center">
                  Google Maps API key is required to display Jalpaiguri banks & ATMs map.
                </div>
              ) : (
                <MyJpgMapsProvider apiKey={mapsApiKey}>
                  <GoogleMapCanvas
                    mapId={DEFAULT_GOOGLE_MAP_ID}
                    defaultCenter={{ lat: location?.lat ?? 26.5228, lng: location?.lng ?? 88.7245 }}
                    defaultZoom={14}
                    colorScheme={isDarkMode ? 'DARK' : 'LIGHT'}
                    gestureHandling="greedy"
                    disableDefaultUI={false}
                    streetViewControl={false}
                    mapTypeControl={false}
                    internalUsageAttributionIds={[GMP_SOLUTION_CHANNEL]}
                    className="w-full h-full"
                  >
                    <BanksBoundsFitter
                      items={filteredItems}
                      userLat={location?.lat ?? 26.5228}
                      userLng={location?.lng ?? 88.7245}
                    />
                    <AdvancedMarker
                      position={{ lat: location?.lat ?? 26.5228, lng: location?.lng ?? 88.7245 }}
                      title={isBengali ? 'আপনার অবস্থান' : 'Your Current Location'}
                    >
                      <Pin background="#0F172A" borderColor="#FFFFFF" glyphColor="#38BDF8" />
                    </AdvancedMarker>

                    {filteredItems.map(item => {
                      const { Icon, brand, color, label } = placeMarkerStyle(item.type === 'BANK' ? 'bank' : 'atm', item.bankName);
                      return <AdvancedMarker key={item.id} position={{ lat: item.latitude, lng: item.longitude }}
                        title={`${label} · ${item.bankName} · ${item.branchName}`}
                        onClick={() => setSelectedEntity(item)}>
                        <div className="flex items-center gap-1 rounded-full border-2 border-white px-2 py-1 text-white shadow"
                          style={{ backgroundColor: color, outline: selectedEntity?.id === item.id ? '3px solid #67e8f9' : undefined }}>
                          <Icon className="size-4" aria-hidden />
                          <span className="text-xs font-bold">{brand || label}</span>
                        </div>
                      </AdvancedMarker>;
                    })}
                  </GoogleMapCanvas>
                </MyJpgMapsProvider>
              )}
            </div>
            {selectedEntity ? (
              <div className="bg-white dark:bg-[#111A2E] border border-sky-200 dark:border-sky-800/60 rounded-3xl p-4 shadow-md space-y-3 relative">
                <button
                  onClick={() => setSelectedEntity(null)}
                  className="absolute top-3.5 right-3.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
                <div className="flex items-start gap-3 pr-6">
                  <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-sky-50 to-blue-100/80 dark:from-sky-950/80 dark:to-blue-900/50 text-[#007AFF] dark:text-sky-300 flex items-center justify-center shrink-0 border border-sky-200/70 dark:border-sky-800/50">
                    {selectedEntity.type === 'BANK' ? <Building2 className="w-5 h-5" /> : <CreditCard className="w-5 h-5" />}
                  </div>
                  <div className="min-w-0">
                    <p className="text-[11px] font-bold text-[#0284C7] dark:text-sky-400 truncate">
                      {selectedEntity.bankName} · {selectedEntity.type === 'ATM' ? 'ATM' : selectedEntity.category}
                    </p>
                    <h3 className="font-extrabold text-sm text-slate-900 dark:text-white mt-0.5 truncate">
                      {selectedEntity.branchName}
                    </h3>
                    <p className="text-xs text-slate-600 dark:text-slate-300 mt-1 leading-snug">
                      {selectedEntity.address}
                    </p>
                  </div>
                </div>

                <div className="flex items-center justify-between text-xs pt-2.5 border-t border-slate-100 dark:border-slate-800">
                  <span className="font-extrabold text-[#007AFF] dark:text-sky-400 flex items-center gap-1">
                    <Navigation className="w-3.5 h-3.5" />
                    <span>{selectedEntity.distanceText}</span>
                  </span>
                  <button
                    onClick={() => handleSeeInMap(selectedEntity)}
                    className="py-2 px-3.5 rounded-xl bg-gradient-to-r from-[#007AFF] to-blue-600 text-white font-bold text-xs flex items-center gap-1.5 shadow-2xs hover:from-blue-600 hover:to-blue-700 cursor-pointer"
                  >
                    <MapPin className="w-3.5 h-3.5" />
                    <span>{isBengali ? 'ম্যাপে রুট দেখুন' : 'See in Map'}</span>
                  </button>
                </div>
              </div>
            ) : (
              <p className="text-xs text-center text-gray-500 font-medium">
                {isBengali ? 'ম্যাপের পিন চেপে বিস্তারিত কার্ড দেখুন।' : 'Tap any map marker to view branch / ATM card.'}
              </p>
            )}
          </div>
        )}

        {/* LIST VIEW */}
        {viewMode === 'list' && (
          <div className={filteredItems.length === 0 ? "space-y-3.5" : "grid grid-cols-1 md:grid-cols-2 gap-3.5"}>
            {filteredItems.length === 0 ? (
              /* EMPTY STATE */
              <div className="bg-white dark:bg-[#121E2C] border border-gray-200 dark:border-white/10 rounded-2xl p-8 text-center space-y-4 shadow-2xs">
                <div className="w-14 h-14 rounded-full bg-blue-50 dark:bg-blue-950/80 text-[#007AFF] dark:text-blue-400 flex items-center justify-center mx-auto border border-blue-100 dark:border-blue-900/40">
                  <AlertCircle className="w-7 h-7" />
                </div>
                <div>
                  <h3 className="font-black text-sm text-gray-900 dark:text-white">
                    {isBengali ? 'কোনো ভেরিফায়েড ব্যাঙ্ক বা এটিএম পাওয়া যায়নি' : 'No verified bank or ATM found nearby.'}
                  </h3>
                  <p className="text-xs text-gray-500 dark:text-gray-400 mt-1 max-w-xs mx-auto">
                    {isBengali
                      ? 'অন্য ফিল্টার ব্যবহার করুন অথবা ম্যাপ ভিউ খুলুন।'
                      : 'Try resetting your search query, or explore using Map View.'}
                  </p>
                </div>
                <div className="flex items-center justify-center gap-2 pt-2">
                  <button
                    id="btn-empty-reset"
                    onClick={() => {
                      setSearchQuery('');
                      setSelectedFilter('All');
                      setActiveTab('ALL');
                    }}
                    className="py-2 px-4 rounded-xl bg-gray-100 dark:bg-white/10 text-gray-800 dark:text-gray-200 font-bold text-xs hover:bg-gray-200 cursor-pointer"
                  >
                    {isBengali ? 'পুনরায় খুঁজুন' : 'Search Again'}
                  </button>
                  <button
                    id="btn-empty-open-map"
                    onClick={() => setViewMode('map')}
                    className="py-2 px-4 rounded-xl bg-[#007AFF] text-white font-bold text-xs shadow-2xs hover:bg-blue-600 cursor-pointer flex items-center gap-1"
                  >
                    <Map className="w-3.5 h-3.5" />
                    <span>{isBengali ? 'ম্যাপ খুলুন' : 'Open Map'}</span>
                  </button>
                </div>
              </div>
            ) : (
              filteredItems.map((item) => {
                const isBank = item.type === 'BANK';
                const adminMedia = placeThumbnails[item.id];
                const fallbackThumbs = getAdminPlaceThumbnails(item.id);
                const galleryPhotos =
                  adminMedia?.images && adminMedia.images.length > 0
                    ? adminMedia.images
                    : fallbackThumbs;
                const activeThumb = adminMedia?.imageUrl || galleryPhotos[0] || null;
                const activeBanner = adminMedia?.bannerUrl || null;
                const visibleServices = item.services ? item.services.slice(0, 4) : [];
                const extraServicesCount = item.services && item.services.length > 4 ? item.services.length - 4 : 0;

                return (
                  <div
                    key={item.id}
                    id={`card-bank-${item.id}`}
                    className="bg-white dark:bg-[#111A2E] border border-slate-200/90 dark:border-slate-800 rounded-3xl p-4 sm:p-5 shadow-xs hover:shadow-md hover:border-[#007AFF]/60 dark:hover:border-blue-500/60 transition-all flex flex-col justify-between gap-3.5"
                  >
                    <div className="space-y-3.5">
                      {/* Admin-Uploaded Bank Banner */}
                      {activeBanner && (
                        <div className="overflow-hidden rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-slate-100 dark:bg-slate-900">
                          <img
                            src={activeBanner}
                            alt={`${item.bankName} ${item.branchName} banner`}
                            className="w-full h-32 sm:h-36 object-cover"
                            referrerPolicy="no-referrer"
                          />
                        </div>
                      )}

                      {/* Header: Icon/Thumbnail + Bank & Branch Title + Distance */}
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-start gap-3 min-w-0">
                          {activeThumb ? (
                            <img
                              src={activeThumb}
                              alt={item.branchName}
                              className="w-11 h-11 rounded-2xl object-cover border border-sky-200 dark:border-sky-800/60 shrink-0"
                              referrerPolicy="no-referrer"
                            />
                          ) : (
                            <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-sky-50 to-blue-100/80 dark:from-sky-950/80 dark:to-blue-900/50 text-[#007AFF] dark:text-sky-300 border border-sky-200/70 dark:border-sky-800/50 flex items-center justify-center shrink-0">
                              {isBank ? <Building2 className="w-5 h-5" /> : <CreditCard className="w-5 h-5" />}
                            </div>
                          )}

                          <div className="min-w-0 flex-1 space-y-1">
                            <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
                              <span className="inline-block text-[13px] sm:text-sm font-black tracking-tight text-[#005BB5] dark:text-sky-300 bg-sky-50 dark:bg-sky-950/80 px-2 py-0.5 rounded-lg border border-sky-200/80 dark:border-sky-800/60 leading-snug">
                                {item.bankName}
                              </span>
                              <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                                {isBank ? item.category : (isBengali ? 'এটিএম কেন্দ্র' : 'ATM')}
                              </span>
                            </div>
                            <h3 className="text-[15px] sm:text-base font-extrabold text-slate-900 dark:text-white leading-snug break-words">
                              {item.branchName}
                            </h3>
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => handleSeeInMap(item)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-sky-50 dark:bg-sky-950/70 text-[#007AFF] dark:text-sky-300 text-xs font-extrabold border border-sky-200/70 dark:border-sky-800/50 hover:bg-sky-100 dark:hover:bg-sky-900/60 transition-colors cursor-pointer shrink-0"
                          title={isBengali ? 'ম্যাপে দেখুন' : 'See in Map'}
                        >
                          <Navigation className="w-3 h-3" />
                          <span>{item.distanceText}</span>
                        </button>
                      </div>

                      {/* Address */}
                      <div className="flex items-start gap-2 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                        <MapPin className="w-4 h-4 text-[#007AFF] dark:text-sky-400 shrink-0 mt-0.5" />
                        <span>{item.address}</span>
                      </div>

                      {/* Hours & Live Availability (Highlighted 2-Line Mobile-Friendly Timings) */}
                      <div className="rounded-2xl bg-gradient-to-r from-sky-50/90 to-blue-50/70 dark:from-sky-950/50 dark:to-blue-950/40 border border-sky-200/75 dark:border-sky-800/50 px-3 py-2.5">
                        <div className="flex items-start gap-2">
                          <Clock className="w-4 h-4 shrink-0 text-[#007AFF] dark:text-sky-400 mt-0.5" />
                          <div className="flex-1 min-w-0 space-y-0.5">
                            {/* Line 1: Highlighted Opening Hours + Live Status */}
                            <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
                              <span className="text-xs font-extrabold text-slate-900 dark:text-white leading-snug">
                                {item.openingHours}
                              </span>
                              {(item.is24x7 || item.isOpenNow) && (
                                <span className="inline-flex items-center gap-1.5 text-[11px] font-extrabold text-[#0284C7] dark:text-sky-300 shrink-0">
                                  <span className="w-1.5 h-1.5 rounded-full bg-[#007AFF] dark:bg-sky-400 animate-pulse" />
                                  <span>
                                    {item.is24x7
                                      ? isBengali ? '২৪×৭ খোলা' : '24×7 Open'
                                      : isBengali ? 'এখন খোলা' : 'Open Now'}
                                  </span>
                                </span>
                              )}
                            </div>
                            {/* Line 2: Working Days */}
                            <p className="text-[11px] font-bold text-[#0369A1] dark:text-sky-300/90 leading-snug">
                              {item.workingDays}
                            </p>
                          </div>
                        </div>
                      </div>

                      {/* Admin-Uploaded Branch & ATM Photos */}
                      {galleryPhotos.length > 0 && (
                        <div className="space-y-1.5 pt-2 border-t border-slate-100 dark:border-slate-800/80">
                          <span className="text-[10px] uppercase font-bold tracking-wider text-slate-400">
                            {isBengali ? `ব্যাংক ছবি (${galleryPhotos.length})` : `Verified Photos (${galleryPhotos.length})`}
                          </span>
                          <div className="flex gap-2 overflow-x-auto no-scrollbar py-0.5">
                            {galleryPhotos.map((url, uidx) => (
                              <img
                                key={uidx}
                                src={url}
                                alt={`${item.branchName} photo ${uidx + 1}`}
                                className="w-12 h-12 rounded-xl object-cover border border-slate-200 dark:border-slate-700 shrink-0"
                                referrerPolicy="no-referrer"
                              />
                            ))}
                          </div>
                        </div>
                      )}

                      {/* Technical Codes: IFSC (with copy) & Branch Code */}
                      {(item.ifsc || item.branchCode) && (
                        <div className="flex items-center justify-between gap-4 py-2.5 px-3.5 rounded-2xl bg-slate-50/90 dark:bg-slate-900/70 border border-slate-100 dark:border-slate-800 text-xs">
                          {item.ifsc && (
                            <div className="flex items-center gap-2 min-w-0">
                              <div>
                                <span className="text-[9px] font-bold uppercase tracking-wider text-slate-400 block">
                                  IFSC Code
                                </span>
                                <span className="font-extrabold text-slate-800 dark:text-slate-100 font-mono tracking-tight">
                                  {item.ifsc}
                                </span>
                              </div>
                              <button
                                type="button"
                                onClick={() => void handleCopyIfsc(item.id, item.ifsc!)}
                                className="p-1.5 rounded-lg text-slate-400 hover:text-[#007AFF] hover:bg-sky-50 dark:hover:bg-sky-950/60 transition-colors cursor-pointer"
                                title={isBengali ? 'IFSC কপি করুন' : 'Copy IFSC'}
                              >
                                {copiedIfscId === item.id ? (
                                  <Check className="w-3.5 h-3.5 text-[#007AFF]" />
                                ) : (
                                  <Copy className="w-3.5 h-3.5" />
                                )}
                              </button>
                            </div>
                          )}
                          {item.branchCode && (
                            <div className="text-right shrink-0">
                              <span className="text-[9px] font-bold uppercase tracking-wider text-slate-400 block">
                                {isBengali ? 'ব্রাঞ্চ কোড' : 'Branch Code'}
                              </span>
                              <span className="font-extrabold text-slate-800 dark:text-slate-100 font-mono">
                                {item.branchCode}
                              </span>
                            </div>
                          )}
                        </div>
                      )}

                      {/* Services Summary (Clean unboxed typographic strip) */}
                      {visibleServices.length > 0 && (
                        <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 leading-relaxed">
                          {visibleServices.join(' · ')}
                          {extraServicesCount > 0 ? ` · +${extraServicesCount} more` : ''}
                        </p>
                      )}

                      {/* Branch Manager (only shown when verified name exists) */}
                      {isBank && item.managerName && (
                        <div className="flex items-center gap-2 text-[11px] text-slate-600 dark:text-slate-300 pt-1">
                          <UserCheck className="w-3.5 h-3.5 text-[#007AFF] dark:text-sky-400 shrink-0" />
                          <span>
                            <strong className="font-bold">{isBengali ? 'শাখা প্রবন্ধক:' : 'Manager:'}</strong>{' '}
                            {item.managerName}
                          </span>
                        </div>
                      )}

                      {/* Customer Care / Helpdesk Row */}
                      {item.customerCare && (
                        <div className="flex items-center justify-between gap-2 pt-2.5 border-t border-slate-100 dark:border-slate-800/80 text-xs">
                          <div className="flex items-center gap-2 min-w-0">
                            <Phone className="w-3.5 h-3.5 text-[#007AFF] dark:text-sky-400 shrink-0" />
                            <div className="min-w-0">
                              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                                {isBengali ? 'হেল্পডেস্ক' : 'Helpdesk'}
                              </span>
                              <span className="font-extrabold text-slate-800 dark:text-slate-200 text-xs truncate block">
                                {item.customerCare}
                              </span>
                            </div>
                          </div>
                          <a
                            href={`tel:${item.customerCare.split('/')[0].trim()}`}
                            className="py-1.5 px-3 rounded-xl bg-sky-50 dark:bg-sky-950/60 hover:bg-sky-100 dark:hover:bg-sky-900/60 text-[#0284C7] dark:text-sky-300 font-bold text-[11px] border border-sky-200/70 dark:border-sky-800/50 transition-colors flex items-center gap-1 shrink-0"
                          >
                            <Phone className="w-3 h-3" />
                            <span>{isBengali ? 'কল' : 'Call'}</span>
                          </a>
                        </div>
                      )}
                    </div>

                    {/* Primary Action Buttons & Verification Footer */}
                    <div className="space-y-2.5 pt-2.5 border-t border-slate-100 dark:border-slate-800/80">
                      <div className={`grid gap-2 ${item.officialWebsite ? 'grid-cols-2' : 'grid-cols-1'}`}>
                        <button
                          type="button"
                          onClick={() => handleSeeInMap(item)}
                          className="py-2.5 px-3 rounded-2xl bg-gradient-to-r from-[#007AFF] to-blue-600 hover:from-blue-600 hover:to-blue-700 text-white font-extrabold text-xs flex items-center justify-center gap-1.5 shadow-sm active:scale-98 transition-all cursor-pointer"
                        >
                          <Map className="w-3.5 h-3.5" />
                          <span>{isBengali ? 'ম্যাপে দেখুন' : 'See in Map'}</span>
                        </button>

                        {item.officialWebsite && (
                          <button
                            type="button"
                            onClick={() => handleOpenExternal(item.officialWebsite, item.bankName)}
                            className="py-2.5 px-3 rounded-2xl bg-sky-50/70 dark:bg-slate-800/80 text-[#0284C7] dark:text-sky-300 font-bold text-xs flex items-center justify-center gap-1.5 hover:bg-sky-100 dark:hover:bg-slate-700/80 active:scale-98 transition-all cursor-pointer border border-sky-200/70 dark:border-slate-700"
                          >
                            <Globe className="w-3.5 h-3.5" />
                            <span>{isBengali ? 'ওয়েবসাইট' : 'Official Site'}</span>
                          </button>
                        )}
                      </div>

                      <div className="flex items-center justify-between text-[10px] text-slate-400 font-medium">
                        <div className="flex items-center gap-1 text-[#0284C7] dark:text-sky-400 font-bold">
                          <ShieldCheck className="w-3.5 h-3.5" />
                          <span>{isBengali ? 'ভেরিফায়েড অফিসিয়াল ডেটা' : 'Verified Official Data'}</span>
                        </div>
                        <span>
                          {isBengali ? `আপডেট: ${item.lastVerified}` : `Verified ${item.lastVerified}`}
                        </span>
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        )}
      </div>

      {/* EXTERNAL REDIRECT CONFIRMATION MODAL */}
      {redirectModalUrl && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-[#121E2C] border border-gray-200 dark:border-white/10 rounded-2xl p-5 max-w-sm w-full shadow-2xl space-y-4 animate-in fade-in zoom-in-95 duration-150">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-blue-50 dark:bg-blue-950/80 text-[#007AFF] dark:text-blue-400 flex items-center justify-center shrink-0 border border-blue-100 dark:border-blue-900/40">
                <Globe className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-extrabold text-sm text-gray-900 dark:text-white">
                  {isBengali ? 'অফিসিয়াল ওয়েবসাইটে প্রবেশ করছেন' : 'Leaving MYJPG Portal'}
                </h3>
                <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
                  {redirectModalTitle}
                </p>
              </div>
            </div>

            <p className="text-xs text-gray-600 dark:text-gray-300 leading-relaxed bg-gray-50 dark:bg-white/5 p-3 rounded-xl border border-gray-100 dark:border-white/5 font-medium">
              {isBengali
                ? `আপনি MYJPG থেকে বেরিয়ে ব্যাঙ্কটির অফিসিয়াল সিকিউর পোর্টালে যাচ্ছেন:\n${redirectModalUrl}`
                : `You are leaving MYJPG and opening the official bank website:\n${redirectModalUrl}`}
            </p>

            <div className="grid grid-cols-2 gap-2 pt-1">
              <button
                onClick={() => setRedirectModalUrl(null)}
                className="py-2.5 px-3 rounded-xl bg-gray-100 dark:bg-white/10 text-gray-700 dark:text-gray-300 font-bold text-xs hover:bg-gray-200 cursor-pointer"
              >
                {isBengali ? 'বাতিল' : 'Cancel'}
              </button>
              <button
                onClick={() => {
                  const target = redirectModalUrl;
                  setRedirectModalUrl(null);
                  window.open(target, '_blank', 'noopener,noreferrer');
                }}
                className="py-2.5 px-3 rounded-xl bg-[#007AFF] text-white font-bold text-xs shadow-2xs hover:bg-blue-600 cursor-pointer flex items-center justify-center gap-1"
              >
                <span>{isBengali ? 'চালিয়ে যান' : 'Continue ↗'}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
