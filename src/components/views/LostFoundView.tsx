import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Search,
  MapPin,
  Clock,
  Plus,
  X,
  SlidersHorizontal,
  List as ListIcon,
  Map as MapIcon,
  AlertCircle,
  CheckCircle2,
  Gift,
  ArrowRight
} from 'lucide-react';
import { collection, onSnapshot } from '../../lib/firestore';
import { db, isFirebaseConfigured } from '../../lib/firebase';
import { useNav } from '../../context/NavigationContext';
import { useAuth } from '../../context/AuthContext';
import { useLocation } from '../../context/LocationContext';
import { useLanguage } from '../../context/LanguageContext';
import { useApp } from '../../context/AppContext';
import { LostFoundItem } from '../../types';
import { calculateHaversineDistance } from '../../utils/serviceArea';
import {
  JALPAIGURI_LF_LOCALITIES,
  LOST_FOUND_CATEGORIES,
  formatRelativeReportTime,
  getCategoryMeta,
  getItemPhotos,
  getPublicLocationText,
  isItemRecovered,
  isItemVisibleToPublic,
  normalizeLostFoundCategory,
  sanitizePublicSensitiveText
} from '../../utils/lostFoundClient';
import { formatDistanceLabel, isValidCoord } from '../map/mapCategories';
import {
  LostFoundBannerIllustration,
  LostFoundEmptyIllustration,
  renderLostFoundCategoryIcon
} from '../lostFound/categoryIcons';
import { LostFoundMapPanel } from '../lostFound/LostFoundMapPanel';
import { LostFoundReportModal } from '../lostFound/LostFoundReportModal';
import { LostFoundDetailModal } from '../lostFound/LostFoundDetailModal';
import { Button } from '../common/Button';

type StatusFilter = 'all' | 'lost' | 'found' | 'recovered';
type DateFilter = 'all' | 'today' | '7d' | '30d';
type DistanceFilter = 'all' | '2' | '5' | '10';

export const LostFoundView: React.FC = () => {
  const { goBack, navigate } = useNav();
  const { firebaseUser } = useAuth();
  const { location } = useLocation();
  const { isBengali } = useLanguage();
  const { lostFound: contextLostFound, showToast } = useApp();

  // Direct stable Firestore subscription (with context fallback while hydrating)
  const [liveItems, setLiveItems] = useState<LostFoundItem[]>(contextLostFound);
  const [isLoading, setIsLoading] = useState<boolean>(contextLostFound.length === 0 && Boolean(db && isFirebaseConfigured));

  useEffect(() => {
    if (!isFirebaseConfigured || !db) {
      setLiveItems(contextLostFound);
      setIsLoading(false);
      return;
    }
    const unsub = onSnapshot(
      collection(db, 'lost_found'),
      (snap) => {
        const rows = snap.docs.map((d) => ({ ...(d.data() as any), id: d.id })) as LostFoundItem[];
        rows.sort((a, b) => {
          const ta = Date.parse(a.createdAt || a.incidentDate || '') || 0;
          const tb = Date.parse(b.createdAt || b.incidentDate || '') || 0;
          return tb - ta;
        });
        setLiveItems(rows);
        setIsLoading(false);
      },
      () => {
        setLiveItems(contextLostFound);
        setIsLoading(false);
      }
    );
    return () => unsub();
  }, []);

  const allPublicItems = useMemo(
    () =>
      liveItems.filter(
        (item) =>
          isItemVisibleToPublic(item) ||
          Boolean(firebaseUser && item.ownerUid && item.ownerUid === firebaseUser.uid)
      ),
    [liveItems, firebaseUser]
  );

  // Filters & view state
  const [viewMode, setViewMode] = useState<'list' | 'map'>('list');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [localityFilter, setLocalityFilter] = useState<string>('all');
  const [dateFilter, setDateFilter] = useState<DateFilter>('all');
  const [distanceFilter, setDistanceFilter] = useState<DistanceFilter>('all');
  const [showAdvancedFilters, setShowAdvancedFilters] = useState(false);

  const [search, setSearch] = useState('');
  const [isSearchFocused, setIsSearchFocused] = useState(false);
  const searchWrapRef = useRef<HTMLDivElement | null>(null);

  // Modals
  const [isReportModalOpen, setIsReportModalOpen] = useState(false);
  const [reportInitialType, setReportInitialType] = useState<'Lost' | 'Found'>('Lost');
  const [editingItem, setEditingItem] = useState<LostFoundItem | null>(null);
  const [detailItem, setDetailItem] = useState<LostFoundItem | null>(null);

  useEffect(() => {
    const handleOutside = (e: MouseEvent | TouchEvent) => {
      if (searchWrapRef.current && !searchWrapRef.current.contains(e.target as Node)) {
        setIsSearchFocused(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('touchstart', handleOutside);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('touchstart', handleOutside);
    };
  }, []);

  const userCoords = useMemo(
    () => (location && isValidCoord(location.lat, location.lng) ? { lat: location.lat, lng: location.lng } : null),
    [location?.lat, location?.lng]
  );

  const getItemDistanceKm = (item: LostFoundItem): number | null => {
    if (!userCoords || !isValidCoord(item.lat, item.lng)) return null;
    return calculateHaversineDistance(userCoords.lat, userCoords.lng, Number(item.lat), Number(item.lng));
  };

  // Search autocomplete suggestions from categories, localities & actual Firestore records
  const searchSuggestions = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return [];
    const seen = new Set<string>();
    const out: Array<{ label: string; kind: 'Category' | 'Locality' | 'Item'; apply: () => void }> = [];

    for (const cat of LOST_FOUND_CATEGORIES) {
      const label = isBengali ? cat.labelBn : cat.label;
      if (label.toLowerCase().includes(q) || cat.id.toLowerCase().includes(q)) {
        const key = `cat:${cat.id}`;
        if (!seen.has(key)) {
          seen.add(key);
          out.push({
            label,
            kind: 'Category',
            apply: () => {
              setCategoryFilter(cat.id);
              setSearch('');
              setIsSearchFocused(false);
            }
          });
        }
      }
    }

    for (const loc of JALPAIGURI_LF_LOCALITIES) {
      if (loc.toLowerCase().includes(q)) {
        const key = `loc:${loc}`;
        if (!seen.has(key)) {
          seen.add(key);
          out.push({
            label: loc,
            kind: 'Locality',
            apply: () => {
              setLocalityFilter(loc);
              setSearch('');
              setIsSearchFocused(false);
            }
          });
        }
      }
    }

    for (const item of allPublicItems) {
      if (item.title.toLowerCase().includes(q) && !seen.has(`item:${item.title.toLowerCase()}`)) {
        seen.add(`item:${item.title.toLowerCase()}`);
        out.push({
          label: item.title,
          kind: 'Item',
          apply: () => {
            setSearch(item.title);
            setIsSearchFocused(false);
          }
        });
      }
    }

    return out.slice(0, 6);
  }, [search, allPublicItems, isBengali]);

  // Real Firestore filtering across status, category, locality, date, distance & search
  const filteredItems = useMemo(() => {
    const now = Date.now();
    const q = search.trim().toLowerCase();

    return allPublicItems.filter((item) => {
      const recovered = isItemRecovered(item);
      if (statusFilter === 'lost' && (item.type !== 'Lost' || recovered)) return false;
      if (statusFilter === 'found' && (item.type !== 'Found' || recovered)) return false;
      if (statusFilter === 'recovered' && !recovered) return false;

      if (categoryFilter !== 'all' && normalizeLostFoundCategory(item.category) !== categoryFilter) {
        return false;
      }

      if (localityFilter !== 'all') {
        const hay = `${item.locality || ''} ${item.location || ''} ${item.approximateLocation || ''}`.toLowerCase();
        if (!hay.includes(localityFilter.toLowerCase())) return false;
      }

      if (dateFilter !== 'all') {
        const itemMs = Date.parse(item.createdAt || item.incidentDate || '');
        if (!Number.isFinite(itemMs)) return false;
        const ageDays = (now - itemMs) / 86400000;
        if (dateFilter === 'today' && ageDays > 1) return false;
        if (dateFilter === '7d' && ageDays > 7) return false;
        if (dateFilter === '30d' && ageDays > 30) return false;
      }

      if (distanceFilter !== 'all') {
        const km = getItemDistanceKm(item);
        if (km === null || km > Number(distanceFilter)) return false;
      }

      if (q) {
        const hay = `${item.title} ${item.description} ${item.location} ${item.locality || ''} ${item.category}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }

      return true;
    });
  }, [allPublicItems, statusFilter, categoryFilter, localityFilter, dateFilter, distanceFilter, search, userCoords]);

  const activeFilterCount =
    (categoryFilter !== 'all' ? 1 : 0) +
    (localityFilter !== 'all' ? 1 : 0) +
    (dateFilter !== 'all' ? 1 : 0) +
    (distanceFilter !== 'all' ? 1 : 0);

  const openCreateModal = (nextType: 'Lost' | 'Found') => {
    if (!firebaseUser) {
      showToast(isBengali ? 'রিপোর্ট পোস্ট করতে সাইন ইন করুন।' : 'Please sign in to post a Lost & Found report.', 'info');
      navigate('auth');
      return;
    }
    setEditingItem(null);
    setReportInitialType(nextType);
    setIsReportModalOpen(true);
  };

  const resetAllFilters = () => {
    setStatusFilter('all');
    setCategoryFilter('all');
    setLocalityFilter('all');
    setDateFilter('all');
    setDistanceFilter('all');
    setSearch('');
  };

  const statusTabs: Array<{ id: StatusFilter; label: string }> = [
    { id: 'all', label: isBengali ? 'সব আইটেম' : 'All Items' },
    { id: 'lost', label: isBengali ? 'হারানো' : 'Lost' },
    { id: 'found', label: isBengali ? 'প্রাপ্ত' : 'Found' },
    { id: 'recovered', label: isBengali ? 'উদ্ধার' : 'Recovered' }
  ];

  return (
    <div className="w-full min-h-full bg-gradient-to-b from-sky-50/90 via-[#F4F8FC] to-[#F4F8FC] dark:from-[#061329] dark:via-[#040D21] dark:to-[#040D21] pb-24 transition-colors duration-200">
      {/* Compact Sticky Header */}
      <header className="sticky top-0 z-30 bg-[#F4F8FC]/95 dark:bg-[#061329]/95 backdrop-blur-md border-b border-sky-200/60 dark:border-sky-500/15">
        <div className="max-w-5xl mx-auto px-4 py-2.5 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <Button
              variant="icon"
              onClick={goBack}
              className="w-10 h-10 bg-white dark:bg-[#0D1B35] border-sky-200/70 dark:border-white/10 shadow-xs shrink-0"
              aria-label={isBengali ? 'ফিরে যান' : 'Go back'}
            >
              <ArrowLeft className="w-4.5 h-4.5" />
            </Button>
            <div className="min-w-0">
              <h1 className="text-base sm:text-lg font-extrabold text-slate-900 dark:text-white tracking-tight truncate leading-tight">
                {isBengali ? 'হারানো ও প্রাপ্তি' : 'Lost & Found'}
              </h1>
              <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400 truncate leading-tight">
                {isBengali ? 'আপনার হারিয়ে যাওয়া জিনিস খুঁজে পান।' : 'Reconnect with your belongings.'}
              </p>
            </div>
          </div>

          <Button
            variant="primary"
            size="sm"
            onClick={() => openCreateModal('Lost')}
            className="h-9 px-3.5 rounded-xl shrink-0"
          >
            <Plus className="w-4 h-4" />
            <span>{isBengali ? 'রিপোর্ট' : 'Report'}</span>
          </Button>
        </div>
      </header>

      <div className="max-w-5xl mx-auto px-4 pt-3.5 space-y-4">
        {/* Compact Illustrated Community Banner */}
        <section className="relative overflow-hidden rounded-2xl bg-gradient-to-r from-[#0284C7] via-[#007AFF] to-[#06B6D4] px-4 py-3.5 sm:px-5 sm:py-4 text-white shadow-sm flex items-center justify-between gap-3">
          <div className="space-y-0.5 min-w-0 z-10">
            <h2 className="text-base sm:text-lg font-extrabold tracking-tight leading-snug">
              {isBengali ? 'কিছু হারিয়েছে?' : 'Lost something?'}
            </h2>
            <p className="text-xs sm:text-[13px] text-sky-50/95 leading-snug max-w-md">
              {isBengali
                ? 'জলপাইগুড়ি কমিউনিটিকে আপনাকে তা খুঁজে পেতে সাহায্য করতে দিন।'
                : 'Let the Jalpaiguri community help you find it.'}
            </p>
          </div>
          <LostFoundBannerIllustration className="w-16 h-16 sm:w-20 sm:h-20 shrink-0 -my-1" />
        </section>

        {/* Two Dedicated Side-by-Side Action Cards */}
        <div className="grid grid-cols-2 gap-2.5 sm:gap-3">
          <button
            type="button"
            onClick={() => openCreateModal('Lost')}
            className="text-left p-3.5 rounded-2xl bg-white dark:bg-[#0D1B35] border border-sky-200/80 dark:border-sky-500/20 hover:border-[#007AFF] dark:hover:border-sky-400 active:scale-[0.98] transition-[transform,border-color,background-color] duration-150 cursor-pointer flex flex-col gap-2 shadow-2xs"
          >
            <div className="w-10 h-10 rounded-xl bg-rose-50 dark:bg-rose-500/15 text-rose-500 dark:text-rose-400 flex items-center justify-center">
              <AlertCircle className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white leading-snug">
                {isBengali ? 'আমি হারিয়েছি' : 'I Lost Something'}
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 leading-snug">
                {isBengali ? 'হারানো জিনিসের নোটিশ দিন' : 'Report missing belongings'}
              </p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => openCreateModal('Found')}
            className="text-left p-3.5 rounded-2xl bg-white dark:bg-[#0D1B35] border border-sky-200/80 dark:border-sky-500/20 hover:border-[#007AFF] dark:hover:border-sky-400 active:scale-[0.98] transition-[transform,border-color,background-color] duration-150 cursor-pointer flex flex-col gap-2 shadow-2xs"
          >
            <div className="w-10 h-10 rounded-xl bg-sky-50 dark:bg-sky-500/20 text-[#007AFF] dark:text-sky-400 flex items-center justify-center">
              <CheckCircle2 className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white leading-snug">
                {isBengali ? 'আমি পেয়েছি' : 'I Found Something'}
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 leading-snug">
                {isBengali ? 'পাওয়া জিনিস ফিরিয়ে দিন' : 'Report items you found'}
              </p>
            </div>
          </button>
        </div>

        {/* Functional Search Bar with Autocomplete */}
        <div ref={searchWrapRef} className="relative z-20">
          <div className="flex items-center gap-2">
            <div className="flex-1 flex items-center h-11 px-3.5 gap-2 rounded-xl bg-white dark:bg-[#0D1B35] border border-sky-200/80 dark:border-white/12 focus-within:border-[#007AFF] dark:focus-within:border-sky-400 transition-colors shadow-2xs">
              <Search className="w-4 h-4 text-slate-400 shrink-0" />
              <input
                type="text"
                value={search}
                onFocus={() => setIsSearchFocused(true)}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={isBengali ? 'মানিব্যাগ, ফোন, চাবি, এলাকা খুঁজুন...' : 'Search wallets, phones, keys, locality...'}
                className="flex-1 min-w-0 bg-transparent text-sm text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 outline-none"
              />
              {search && (
                <button
                  type="button"
                  onClick={() => setSearch('')}
                  className="p-1 rounded-full text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
                  aria-label="Clear search"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>

            <Button
              variant="outline"
              active={showAdvancedFilters || activeFilterCount > 0}
              onClick={() => setShowAdvancedFilters((v) => !v)}
              className="h-11 px-3 rounded-xl shrink-0"
              aria-label="Toggle filters"
            >
              <SlidersHorizontal className="w-4 h-4" />
              {activeFilterCount > 0 && (
                <span className="text-xs font-bold tabular-nums">{activeFilterCount}</span>
              )}
            </Button>
          </div>

          {isSearchFocused && searchSuggestions.length > 0 && (
            <div className="absolute left-0 right-0 top-[calc(100%+6px)] rounded-xl bg-white dark:bg-[#0D1B35] border border-sky-200/80 dark:border-white/12 shadow-xl overflow-hidden animate-fade-up z-30">
              <ul className="divide-y divide-sky-100 dark:divide-white/5">
                {searchSuggestions.map((s, idx) => (
                  <li key={`${s.kind}-${s.label}-${idx}`}>
                    <button
                      type="button"
                      onClick={s.apply}
                      className="w-full px-3.5 py-2.5 flex items-center justify-between gap-3 text-left hover:bg-sky-50 dark:hover:bg-white/5 transition-colors cursor-pointer"
                    >
                      <span className="text-xs font-semibold text-slate-800 dark:text-white truncate">{s.label}</span>
                      <span className="text-[11px] font-medium text-slate-400 shrink-0">{s.kind}</span>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>

        {/* Status Tabs + List/Map View Toggle */}
        <div className="flex items-center justify-between gap-2">
          <div className="scroll-x-smooth flex items-center gap-1.5 flex-1 min-w-0 pr-2">
            {statusTabs.map((tab) => {
              const active = statusFilter === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setStatusFilter(tab.id)}
                  className={`shrink-0 h-9 px-3.5 rounded-xl text-xs font-semibold transition-all duration-150 cursor-pointer border active:scale-[0.98] ${
                    active
                      ? 'bg-gradient-to-r from-[#007AFF] to-[#0EA5E9] border-transparent text-white shadow-xs'
                      : 'bg-white dark:bg-[#0D1B35] border-sky-200/70 dark:border-white/10 text-slate-700 dark:text-slate-200 hover:bg-sky-50 dark:hover:bg-[#13284D]'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          <div className="flex items-center p-0.5 rounded-xl bg-sky-100/80 dark:bg-[#0D1B35] border border-sky-200/70 dark:border-white/10 shrink-0">
            <button
              type="button"
              onClick={() => setViewMode('list')}
              className={`h-8 px-2.5 rounded-lg flex items-center gap-1 text-xs font-semibold transition-colors cursor-pointer ${
                viewMode === 'list'
                  ? 'bg-white dark:bg-[#007AFF] text-[#007AFF] dark:text-white shadow-2xs'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
              aria-label="List view"
            >
              <ListIcon className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">{isBengali ? 'তালিকা' : 'List'}</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('map')}
              className={`h-8 px-2.5 rounded-lg flex items-center gap-1 text-xs font-semibold transition-colors cursor-pointer ${
                viewMode === 'map'
                  ? 'bg-white dark:bg-[#007AFF] text-[#007AFF] dark:text-white shadow-2xs'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
              aria-label="Map view"
            >
              <MapIcon className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">{isBengali ? 'ম্যাপ' : 'Map'}</span>
            </button>
          </div>
        </div>

        {/* 10 Category Filter Chips */}
        <div className="scroll-x-smooth flex items-center gap-2 pb-0.5 pr-4">
          <button
            type="button"
            onClick={() => setCategoryFilter('all')}
            className={`shrink-0 h-9 px-3 rounded-xl text-xs font-medium border transition-all duration-150 cursor-pointer active:scale-[0.98] ${
              categoryFilter === 'all'
                ? 'bg-gradient-to-r from-[#007AFF] to-[#0EA5E9] border-transparent text-white shadow-xs'
                : 'bg-white dark:bg-[#0D1B35] border-sky-200/70 dark:border-white/10 text-slate-700 dark:text-slate-200 hover:bg-sky-50'
            }`}
          >
            {isBengali ? 'সব বিভাগ' : 'All Categories'}
          </button>

          {LOST_FOUND_CATEGORIES.map((cat) => {
            const active = categoryFilter === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => setCategoryFilter(active ? 'all' : cat.id)}
                className={`shrink-0 h-9 px-3 rounded-xl text-xs font-medium border flex items-center gap-1.5 transition-all duration-150 cursor-pointer active:scale-[0.98] ${
                  active
                    ? 'bg-gradient-to-r from-[#007AFF] to-[#0EA5E9] border-transparent text-white shadow-xs'
                    : 'bg-white dark:bg-[#0D1B35] border-sky-200/70 dark:border-white/10 text-slate-700 dark:text-slate-200 hover:bg-sky-50 dark:hover:bg-[#13284D]'
                }`}
              >
                <span className={active ? 'text-white' : cat.iconClass}>
                  {renderLostFoundCategoryIcon(cat.id, 'w-3.5 h-3.5')}
                </span>
                <span className="whitespace-nowrap">{isBengali ? cat.labelBn : cat.label}</span>
              </button>
            );
          })}
        </div>

        {/* Collapsible Additional Filters: Locality, Date, Distance */}
        {showAdvancedFilters && (
          <div className="rounded-2xl bg-white dark:bg-[#0D1B35] border border-sky-200/70 dark:border-white/10 p-3.5 grid grid-cols-1 sm:grid-cols-3 gap-3 animate-fade-up">
            <div className="space-y-1">
              <label className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                {isBengali ? 'এলাকা' : 'Locality'}
              </label>
              <select
                value={localityFilter}
                onChange={(e) => setLocalityFilter(e.target.value)}
                className="w-full h-10 rounded-xl border border-sky-200/80 dark:border-white/12 bg-sky-50/40 dark:bg-[#071124] px-2.5 text-xs font-medium text-slate-900 dark:text-white outline-none focus:border-[#007AFF]"
              >
                <option value="all">{isBengali ? 'সব এলাকা' : 'All localities'}</option>
                {JALPAIGURI_LF_LOCALITIES.map((loc) => (
                  <option key={loc} value={loc}>
                    {loc}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1">
              <label className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                {isBengali ? 'রিপোর্টের তারিখ' : 'Reporting Date'}
              </label>
              <select
                value={dateFilter}
                onChange={(e) => setDateFilter(e.target.value as DateFilter)}
                className="w-full h-10 rounded-xl border border-sky-200/80 dark:border-white/12 bg-sky-50/40 dark:bg-[#071124] px-2.5 text-xs font-medium text-slate-900 dark:text-white outline-none focus:border-[#007AFF]"
              >
                <option value="all">{isBengali ? 'যেকোনো সময়' : 'Any time'}</option>
                <option value="today">{isBengali ? 'আজকে' : 'Today'}</option>
                <option value="7d">{isBengali ? 'গত ৭ দিন' : 'Last 7 days'}</option>
                <option value="30d">{isBengali ? 'গত ৩০ দিন' : 'Last 30 days'}</option>
              </select>
            </div>

            <div className="space-y-1">
              <label className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                {isBengali ? 'দূরত্ব' : 'Distance'}
              </label>
              <select
                value={distanceFilter}
                onChange={(e) => setDistanceFilter(e.target.value as DistanceFilter)}
                className="w-full h-10 rounded-xl border border-sky-200/80 dark:border-white/12 bg-sky-50/40 dark:bg-[#071124] px-2.5 text-xs font-medium text-slate-900 dark:text-white outline-none focus:border-[#007AFF]"
              >
                <option value="all">{isBengali ? 'যেকোনো দূরত্ব' : 'Any distance'}</option>
                <option value="2">{isBengali ? '২ কিমি-র মধ্যে' : 'Within 2 km'}</option>
                <option value="5">{isBengali ? '৫ কিমি-র মধ্যে' : 'Within 5 km'}</option>
                <option value="10">{isBengali ? '১০ কিমি-র মধ্যে' : 'Within 10 km'}</option>
              </select>
            </div>

            {activeFilterCount > 0 && (
              <div className="sm:col-span-3 flex justify-end">
                <button
                  type="button"
                  onClick={resetAllFilters}
                  className="text-xs font-semibold text-[#007AFF] dark:text-sky-400 hover:underline cursor-pointer"
                >
                  {isBengali ? 'সব ফিল্টার রিসেট করুন' : 'Reset all filters'}
                </button>
              </div>
            )}
          </div>
        )}

        {/* Content Area: Map View or List View */}
        {viewMode === 'map' ? (
          <LostFoundMapPanel
            items={filteredItems}
            userLocation={userCoords}
            onSelectItem={(item) => setDetailItem(item)}
          />
        ) : isLoading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {[0, 1, 2, 3].map((i) => (
              <div
                key={i}
                className="rounded-2xl bg-white dark:bg-[#0D1B35] border border-sky-100 dark:border-white/10 overflow-hidden animate-pulse"
              >
                <div className="h-44 bg-sky-100/70 dark:bg-white/5" />
                <div className="p-4 space-y-2.5">
                  <div className="h-3 w-24 bg-sky-100 dark:bg-white/10 rounded" />
                  <div className="h-4 w-3/4 bg-sky-100 dark:bg-white/10 rounded" />
                  <div className="h-3 w-1/2 bg-sky-100 dark:bg-white/10 rounded" />
                </div>
              </div>
            ))}
          </div>
        ) : filteredItems.length === 0 ? (
          /* Compact, Friendly Blue Empty State */
          <div className="rounded-2xl bg-white dark:bg-[#0D1B35] border border-sky-200/70 dark:border-sky-500/15 px-5 py-8 text-center flex flex-col items-center gap-3 animate-fade-up">
            <LostFoundEmptyIllustration className="w-24 h-20" />
            <div className="space-y-1 max-w-xs">
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                {allPublicItems.length === 0
                  ? isBengali ? 'এখনও কোনো নোটিশ নেই' : 'No items reported yet'
                  : isBengali ? 'কোনো মিল পাওয়া যায়নি' : 'No matching notices'}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                {allPublicItems.length === 0
                  ? isBengali
                    ? 'জলপাইগুড়িতে কিছু হারালে বা পেলে প্রথম নোটিশটি পোস্ট করুন।'
                    : 'Start Jalpaiguri’s community board by posting a lost or found notice.'
                  : isBengali
                  ? 'আপনার বর্তমান ফিল্টার বা অনুসন্ধানের সাথে কোনো রিপোর্ট মেলেনি।'
                  : 'Try broadening your search or clearing the active filters.'}
              </p>
            </div>
            <Button
              variant="primary"
              size="sm"
              onClick={() => (allPublicItems.length === 0 ? openCreateModal('Lost') : resetAllFilters())}
              className="h-10 px-4 rounded-xl"
            >
              {allPublicItems.length === 0
                ? isBengali ? 'নোটিশ পোস্ট করুন' : 'Post a Notice'
                : isBengali ? 'ফিল্টার মুছুন' : 'Clear Filters'}
            </Button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {filteredItems.map((item) => {
              const photos = getItemPhotos(item);
              const catMeta = getCategoryMeta(item.category);
              const recovered = isItemRecovered(item);
              const km = getItemDistanceKm(item);
              const distLabel = km !== null ? formatDistanceLabel(km) : '';

              return (
                <article
                  key={item.id}
                  onClick={() => setDetailItem(item)}
                  className="rounded-2xl bg-white dark:bg-[#0D1B35] border border-sky-200/75 dark:border-white/10 hover:border-[#007AFF] dark:hover:border-sky-400 overflow-hidden shadow-2xs transition-[transform,border-color,box-shadow] duration-150 hover:shadow-sm cursor-pointer flex flex-col animate-fade-up"
                >
                  {/* Photo or Category-Specific Placeholder */}
                  <div className="relative w-full h-44 bg-sky-50 dark:bg-[#071124] overflow-hidden shrink-0">
                    {photos.length > 0 ? (
                      <img
                        src={photos[0]}
                        alt={item.title}
                        loading="lazy"
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center bg-gradient-to-br from-sky-50 via-cyan-50/60 to-blue-50 dark:from-[#0A1830] dark:via-[#0D2140] dark:to-[#071124]">
                        <div className={`w-14 h-14 rounded-2xl flex items-center justify-center ${catMeta.iconBgClass} ${catMeta.iconClass}`}>
                          {renderLostFoundCategoryIcon(item.category, 'w-7 h-7')}
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Card Body */}
                  <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                    <div className="space-y-1.5">
                      <div className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                        <span
                          className={`font-semibold ${
                            recovered
                              ? 'text-teal-600 dark:text-teal-400'
                              : item.type === 'Lost'
                              ? 'text-rose-600 dark:text-rose-400'
                              : 'text-[#007AFF] dark:text-sky-400'
                          }`}
                        >
                          {recovered ? (isBengali ? 'উদ্ধার হয়েছে' : 'Recovered') : item.type}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="truncate">{isBengali ? catMeta.labelBn : catMeta.label}</span>
                        <span aria-hidden="true">·</span>
                        <span className="flex items-center gap-1 shrink-0">
                          <Clock className="w-3 h-3" />
                          {formatRelativeReportTime(item, isBengali)}
                        </span>
                      </div>

                      <h3 className="text-sm sm:text-[15px] font-bold text-slate-900 dark:text-white line-clamp-2 leading-snug">
                        {sanitizePublicSensitiveText(item.title)}
                      </h3>

                      <p className="text-xs text-slate-600 dark:text-slate-300 flex items-center gap-1.5">
                        <MapPin className="w-3.5 h-3.5 text-[#007AFF] dark:text-sky-400 shrink-0" />
                        <span className="truncate">
                          {getPublicLocationText(item)}
                          {distLabel ? ` · ${distLabel}` : ''}
                        </span>
                      </p>

                      {item.reward && item.type === 'Lost' && !recovered && (
                        <p className="text-[11px] font-medium text-amber-700 dark:text-amber-300 flex items-center gap-1 pt-0.5">
                          <Gift className="w-3.5 h-3.5 shrink-0" />
                          <span className="truncate">{sanitizePublicSensitiveText(item.reward)}</span>
                        </p>
                      )}
                    </div>

                    <div className="pt-2.5 border-t border-sky-100 dark:border-white/10 flex items-center justify-between gap-2">
                      <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 truncate">
                        {item.locality || 'Jalpaiguri'}
                      </span>
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={(e) => {
                          e.stopPropagation();
                          setDetailItem(item);
                        }}
                        className="h-9 px-3 rounded-xl shrink-0"
                      >
                        <span>{isBengali ? 'বিস্তারিত দেখুন' : 'View Details'}</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </Button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>

      {/* Report / Edit Bottom Sheet */}
      <LostFoundReportModal
        isOpen={isReportModalOpen}
        initialType={reportInitialType}
        editingItem={editingItem}
        existingItems={allPublicItems}
        onClose={() => {
          setIsReportModalOpen(false);
          setEditingItem(null);
        }}
        onSaved={(item) => {
          showToast(
            editingItem
              ? isBengali ? 'রিপোর্ট আপডেট হয়েছে।' : 'Report updated.'
              : isBengali ? `${item.type} নোটিশ প্রকাশিত হয়েছে!` : `${item.type} report published.`,
            'success'
          );
        }}
        onOpenMatch={(matched) => setDetailItem(matched)}
      />

      {/* Item Detail Modal */}
      <LostFoundDetailModal
        item={detailItem}
        allItems={allPublicItems}
        distanceLabel={
          detailItem && getItemDistanceKm(detailItem) !== null
            ? formatDistanceLabel(getItemDistanceKm(detailItem)!)
            : undefined
        }
        onClose={() => setDetailItem(null)}
        onEdit={(it) => {
          setDetailItem(null);
          setEditingItem(it);
          setReportInitialType(it.type);
          setIsReportModalOpen(true);
        }}
        onSelectOther={(other) => setDetailItem(other)}
      />
    </div>
  );
};
