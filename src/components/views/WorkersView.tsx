import { openResidentContact } from '../../lib/developerTestMode';
import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  Search,
  SlidersHorizontal,
  Phone,
  MessageSquare,
  Wrench,
  CheckCircle2,
  Clock,
  MapPin,
  Star,
  Plus,
  List,
  Map as MapIcon
} from 'lucide-react';
import { useNav } from '../../context/NavigationContext';
import { useApp } from '../../context/AppContext';
import { useLocation } from '../../context/LocationContext';
import { EmptyState } from '../common/EmptyState';
import { NearbyItem, Worker as AppWorker } from '../../types';
import { NearbyGoogleMapPanel } from '../nearby/NearbyGoogleMapPanel';
import { getWorkerDistance, isWorkerActive, isWorkerAvailable, isVerifiedPublishedWorker } from '../../utils/workerLocation';

export const WorkersView: React.FC = () => {
  const { goBack, navigate, setIsFilterOpen, activeParams } = useNav();
  const { workers, workerFilters, setWorkerFilters, serviceRequests, updateServiceRequestStatus } = useApp();
  const { location } = useLocation();

  const [search, setSearch] = useState('');

  React.useEffect(() => {
    if (typeof activeParams?.category === 'string' && activeParams.category.trim()) {
      setWorkerFilters((prev) => ({ ...prev, category: activeParams.category.trim() }));
    }
    if (typeof activeParams?.query === 'string' && activeParams.query.trim()) {
      setSearch(activeParams.query.trim());
    }
  }, [activeParams?.category, activeParams?.query, setWorkerFilters]);
  const [viewMode, setViewMode] = useState<'list' | 'map'>('list');
  const [selectedMarkerItem, setSelectedMarkerItem] = useState<NearbyItem | null>(null);
  const [tutorSubjectFilter, setTutorSubjectFilter] = useState('');
  const [tutorClassFilter, setTutorClassFilter] = useState('');
  const [tutorBoardFilter, setTutorBoardFilter] = useState('All');
  const [tutorModeFilter, setTutorModeFilter] = useState<'All' | 'Online' | 'Offline'>('All');

  const categories = [
    'All',
    'Home Tutors & Coaching',
    'Electrician',
    'Plumber',
    'Carpenter',
    'Painter',
    'AC Repair',
    'Computer & Mobile Repair',
    'Drivers & Mechanics',
    'Beauticians & Photographers',
    'Cleaning & Pest Control',
    'Packers & Movers',
    'Event Services',
    'Masi / Household Helper',
    'Maid / Domestic Helper',
    'Cook / Maharaj',
    'Elderly Care / Patient Attendant',
    'Cleaner'
  ];

  // Enrich active registered workers with live Haversine distance & coordinates
  const liveWorkersWithDistance = useMemo(() => {
    return workers
      .filter(activeParams?.verifiedListings ? isVerifiedPublishedWorker : isWorkerActive)
      .map((w) => {
        const geo = getWorkerDistance(w, location.lat, location.lng);
        return {
          worker: w,
          ...geo
        };
      })
      .sort((a, b) => {
        const distDiff = a.distanceKm - b.distanceKm;
        if (Math.abs(distDiff) > 0.25) return distDiff;
        const aAvail = a.worker.availability === 'Available Now' ? 0 : 1;
        const bAvail = b.worker.availability === 'Available Now' ? 0 : 1;
        return aAvail - bAvail;
      });
  }, [workers, location.lat, location.lng, activeParams?.verifiedListings]);

  // Apply filters
  const filteredWorkers = useMemo(() => {
    const isTutorCat = workerFilters.category === 'Home Tutors & Coaching';
    return liveWorkersWithDistance.filter(({ worker: w, distanceKm, locality }) => {
      if (workerFilters.category !== 'All' && w.category !== workerFilters.category) {
        return false;
      }
      if (search.trim()) {
        const q = search.toLowerCase();
        const matchName = w.name.toLowerCase().includes(q);
        const matchProf = w.profession.toLowerCase().includes(q);
        const matchArea = locality.toLowerCase().includes(q) || (w.serviceArea || '').toLowerCase().includes(q);
        const matchSkills = (w.skills || []).some((s) => s.toLowerCase().includes(q));
        const matchTutor = (w.tutorProfile?.subjects || []).some((s) => s.toLowerCase().includes(q));
        if (!matchName && !matchProf && !matchArea && !matchSkills && !matchTutor) return false;
      }
      if (isTutorCat) {
        if (tutorSubjectFilter.trim()) {
          const subQ = tutorSubjectFilter.toLowerCase().trim();
          const subHay = `${(w.tutorProfile?.subjects || []).join(' ')} ${(w.skills || []).join(' ')} ${w.profession}`.toLowerCase();
          if (!subHay.includes(subQ)) return false;
        }
        if (tutorClassFilter.trim()) {
          const clsQ = tutorClassFilter.toLowerCase().trim();
          const clsHay = `${(w.tutorProfile?.classes || []).join(' ')} ${w.description || ''}`.toLowerCase();
          if (!clsHay.includes(clsQ)) return false;
        }
        if (tutorBoardFilter !== 'All') {
          const b = (w.tutorProfile?.board || '').toLowerCase();
          if (!b.includes(tutorBoardFilter.toLowerCase())) return false;
        }
        if (tutorModeFilter !== 'All') {
          const m = w.tutorProfile?.mode || (w.tutorProfile?.homeTuition ? 'Offline' : 'Both');
          if (m !== 'Both' && m !== tutorModeFilter) return false;
        }
      }
      if (workerFilters.distance === '< 2 km' && distanceKm > 2.0) return false;
      if (workerFilters.distance === '< 5 km' && distanceKm > 5.0) return false;
      if (workerFilters.distance === '< 10 km' && distanceKm > 10.0) return false;

      if (workerFilters.availableNowOnly && w.availability !== 'Available Now') {
        return false;
      }
      if (
        workerFilters.availableTodayOnly &&
        w.availability !== 'Available Today' &&
        w.availability !== 'Available Now'
      ) {
        return false;
      }
      if ((w.rating || 0) < workerFilters.minRating) {
        return false;
      }
      return true;
    });
  }, [liveWorkersWithDistance, workerFilters, search, tutorSubjectFilter, tutorClassFilter, tutorBoardFilter, tutorModeFilter]);

  const mapItems: NearbyItem[] = useMemo(() => {
    return filteredWorkers.map(({ worker: w, distanceKm, distanceText, lat, lng, locality }) => ({
      id: w.id,
      name: w.name,
      category: 'Workers',
      subcategory: w.profession || w.category,
      area: locality,
      lat,
      lng,
      distanceKm,
      distanceText,
      verified: w.verified,
      availability: w.availability,
      rating: w.rating,
      reviewCount: w.reviewCount,
      startingPrice: w.startingPrice,
      phone: w.phone,
      whatsapp: w.whatsapp,
      imageUrl: w.avatarUrl,
      description: w.description || w.bio,
      primaryActionLabel: 'View Profile',
      targetView: 'worker-detail',
      targetParams: { workerId: w.id },
      recipientUserId: w.userId
    }));
  }, [filteredWorkers]);

  const handleCall = (worker: AppWorker, e?: React.MouseEvent) => {
    e?.stopPropagation();
    openResidentContact(`tel:${worker.phone.replace(/\s+/g, '')}`);
  };

  const handleMessage = (worker: AppWorker, e?: React.MouseEvent) => {
    e?.stopPropagation();
    navigate('chat', {
      recipientId: worker.id,
      recipientName: worker.name,
      profession: worker.profession,
      phone: worker.phone,
      recipientUserId: worker.userId
    });
  };

  const handleRequest = (worker: AppWorker, e?: React.MouseEvent) => {
    e?.stopPropagation();
    navigate('worker-request', { workerId: worker.id });
  };

  const activeWorkerCount = workers.filter(isWorkerActive).length;
  const availableWorkerCount = filteredWorkers.filter(({ worker: w }) => w.availability === 'Available Now').length;

  return (
    <div className="w-full min-h-screen bg-[#FAF8F5] dark:bg-[#0B1224] pb-28 select-none transition-colors">
      {/* Header */}
      <header className="w-full sticky top-0 z-30 bg-[#FAF8F5]/95 dark:bg-[#0B1224]/95 backdrop-blur-md border-b border-[#E8E4DA] dark:border-white/10 transition-colors">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 py-3 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              onClick={goBack}
              className="w-10 h-10 rounded-full bg-white dark:bg-[#0F172A] border border-[#E8E4DA] dark:border-white/10 flex items-center justify-center text-[#0F172A] dark:text-white shadow-sm hover:bg-[#F3F0E6] dark:hover:bg-slate-800 active:scale-95 transition-all cursor-pointer shrink-0"
              aria-label="Go back"
            >
              <ArrowLeft className="w-5 h-5 stroke-[2]" />
            </button>
            <div className="min-w-0">
              <h1 className="text-lg sm:text-xl font-extrabold text-[#0B2A4A] dark:text-white tracking-tight truncate">
                Local Workers
              </h1>
              <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 truncate">
                {availableWorkerCount} available near {location.locality || 'Jalpaiguri'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {/* List vs Map Toggle */}
            <div className="flex items-center gap-1 bg-white dark:bg-[#0F172A] p-1 rounded-xl border border-[#D2CEBE] dark:border-white/10">
              <button
                type="button"
                onClick={() => setViewMode('list')}
                className={`flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                  viewMode === 'list'
                    ? 'bg-[#007AFF] dark:bg-blue-600 text-white shadow-xs'
                    : 'text-slate-500 dark:text-slate-400 hover:text-[#0F172A] dark:hover:text-white'
                }`}
              >
                <List className="w-3.5 h-3.5 shrink-0" />
                <span>List</span>
              </button>
              <button
                type="button"
                onClick={() => setViewMode('map')}
                className={`flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                  viewMode === 'map'
                    ? 'bg-[#007AFF] dark:bg-blue-600 text-white shadow-xs'
                    : 'text-slate-500 dark:text-slate-400 hover:text-[#0F172A] dark:hover:text-white'
                }`}
              >
                <MapIcon className="w-3.5 h-3.5 shrink-0" />
                <span>Map</span>
              </button>
            </div>

            <button
              onClick={() => navigate('offer-services')}
              className="px-3 py-2 rounded-full bg-[#007AFF] dark:bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold flex items-center gap-1 shadow-xs active:scale-95 transition-all cursor-pointer"
              title="Add your work & profile"
            >
              <Plus className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Add Work</span>
            </button>
          </div>
        </div>
      </header>

      <div className="max-w-4xl mx-auto p-4 sm:p-6 space-y-4">
        {/* Search Bar + Filter Button */}
        <div className="flex items-center gap-2.5">
          <div className="flex-1 bg-white dark:bg-[#0F172A] border border-[#D2CEBE] dark:border-white/10 rounded-2xl px-3.5 py-3 flex items-center gap-2.5 shadow-xs transition-colors">
            <Search className="w-4 h-4 text-slate-400 dark:text-slate-500" />
            <input
              id="worker-search-input"
              type="text"
              placeholder="Search electrician, plumber, area, or name..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full text-xs font-semibold text-[#0F172A] dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 bg-transparent focus:outline-none"
            />
          </div>

          <button
            id="filter-trigger-btn"
            onClick={() => setIsFilterOpen(true)}
            className="w-12 h-12 bg-white dark:bg-[#0F172A] border border-[#D2CEBE] dark:border-white/10 rounded-2xl flex items-center justify-center text-[#0F172A] dark:text-white shadow-xs hover:bg-[#FAF8F5] dark:hover:bg-slate-800 active:scale-95 transition-all cursor-pointer shrink-0"
            title="Open Filters"
          >
            <SlidersHorizontal className="w-5 h-5 stroke-[1.8]" />
          </button>
        </div>

        {/* Availability + Category Pills */}
        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar py-1">
          <button
            type="button"
            onClick={() =>
              setWorkerFilters((prev) => ({ ...prev, availableNowOnly: !prev.availableNowOnly }))
            }
            className={`px-3.5 py-2 rounded-full text-xs font-extrabold whitespace-nowrap transition-all cursor-pointer flex items-center gap-1.5 border ${
              workerFilters.availableNowOnly
                ? 'bg-sky-100 dark:bg-sky-950/70 text-[#0284C7] dark:text-[#38BDF8] border-[#0EA5E9]'
                : 'bg-white dark:bg-[#0F172A] text-slate-700 dark:text-slate-200 border-[#D2CEBE] dark:border-white/10 hover:bg-[#FAF8F5]'
            }`}
          >
            <Clock className="w-3.5 h-3.5" />
            <span>Available Now</span>
          </button>

          {categories.map((cat) => {
            const isSelected = workerFilters.category === cat;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => setWorkerFilters((prev) => ({ ...prev, category: cat }))}
                className={`px-4 py-2 rounded-full text-xs font-bold whitespace-nowrap transition-all cursor-pointer ${
                  isSelected
                    ? 'bg-[#007AFF] dark:bg-blue-600 text-white shadow-xs'
                    : 'bg-white dark:bg-[#0F172A] text-[#0F172A] dark:text-white border border-[#D2CEBE] dark:border-white/10 hover:bg-[#FAF8F5] dark:hover:bg-slate-800'
                }`}
              >
                {cat}
              </button>
            );
          })}
        </div>

        {/* Conditional Home Tutors & Coaching Discovery Filter Strip */}
        {workerFilters.category === 'Home Tutors & Coaching' && (
          <div className="bg-sky-50/80 dark:bg-[#0F172A] border border-sky-200 dark:border-sky-800/50 rounded-2xl p-3 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-extrabold text-[#0284C7] dark:text-sky-300">
                Tutor Discovery Filters • Self-declared tutor profiles
              </span>
              {(tutorSubjectFilter || tutorClassFilter || tutorBoardFilter !== 'All' || tutorModeFilter !== 'All') && (
                <button
                  type="button"
                  onClick={() => {
                    setTutorSubjectFilter('');
                    setTutorClassFilter('');
                    setTutorBoardFilter('All');
                    setTutorModeFilter('All');
                  }}
                  className="text-[11px] font-bold text-[#007AFF] hover:underline cursor-pointer"
                >
                  Clear
                </button>
              )}
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              <input
                type="text"
                value={tutorSubjectFilter}
                onChange={(e) => setTutorSubjectFilter(e.target.value)}
                placeholder="Subject (Maths, Science...)"
                className="bg-white dark:bg-[#1E293B] border border-[#D2CEBE] dark:border-white/10 rounded-xl px-2.5 py-2 text-xs font-semibold text-[#0F172A] dark:text-white focus:outline-none"
              />
              <input
                type="text"
                value={tutorClassFilter}
                onChange={(e) => setTutorClassFilter(e.target.value)}
                placeholder="Class (6-10, HS...)"
                className="bg-white dark:bg-[#1E293B] border border-[#D2CEBE] dark:border-white/10 rounded-xl px-2.5 py-2 text-xs font-semibold text-[#0F172A] dark:text-white focus:outline-none"
              />
              <select
                value={tutorBoardFilter}
                onChange={(e) => setTutorBoardFilter(e.target.value)}
                className="bg-white dark:bg-[#1E293B] border border-[#D2CEBE] dark:border-white/10 rounded-xl px-2.5 py-2 text-xs font-bold text-[#0F172A] dark:text-white focus:outline-none"
              >
                <option value="All">All Boards</option>
                <option value="WBBSE">WBBSE</option>
                <option value="WBCHSE">WBCHSE</option>
                <option value="CBSE">CBSE</option>
                <option value="ICSE">ICSE</option>
              </select>
              <select
                value={tutorModeFilter}
                onChange={(e) => setTutorModeFilter(e.target.value as 'All' | 'Online' | 'Offline')}
                className="bg-white dark:bg-[#1E293B] border border-[#D2CEBE] dark:border-white/10 rounded-xl px-2.5 py-2 text-xs font-bold text-[#0F172A] dark:text-white focus:outline-none"
              >
                <option value="All">Online & Offline</option>
                <option value="Offline">Offline / Home Tuition</option>
                <option value="Online">Online</option>
              </select>
            </div>
          </div>
        )}

        {/* Active Service Requests Summary Strip */}
        {serviceRequests.length > 0 && (
          <div className="bg-white dark:bg-[#0F172A] border border-[#E8E4DA] dark:border-white/10 rounded-2xl p-3 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-extrabold text-[#0B2A4A] dark:text-white">
                Service Requests ({serviceRequests.length})
              </span>
              <span className="text-[10px] font-semibold text-slate-500 dark:text-slate-400">
                Approx. locality shared first
              </span>
            </div>
            <div className="space-y-1.5">
              {serviceRequests.slice(0, 3).map((req) => (
                <div
                  key={req.id}
                  className="flex flex-wrap items-center justify-between gap-2 text-xs bg-[#FAF8F5] dark:bg-slate-900/70 rounded-xl px-3 py-2 border border-[#E8E4DA] dark:border-white/5"
                >
                  <div className="min-w-0">
                    <span className="font-bold text-[#0F172A] dark:text-white">
                      {req.workerName || req.serviceCategory}
                    </span>
                    <span className="text-[11px] text-slate-500 dark:text-slate-400 ml-1.5">
                      • {req.approximateLocality || req.location}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span className="text-[10px] font-extrabold px-2 py-0.5 rounded-full bg-sky-100 dark:bg-sky-900/50 text-[#0284C7] dark:text-sky-300">
                      {req.status}
                    </span>
                    {req.status === 'Pending' && (
                      <button
                        type="button"
                        onClick={() => void updateServiceRequestStatus(req.id, 'Cancelled')}
                        className="text-[10px] font-bold text-rose-600 hover:underline cursor-pointer"
                      >
                        Cancel
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* MAP VIEW */}
        {viewMode === 'map' && (
          <NearbyGoogleMapPanel
            items={mapItems}
            userLat={location.lat}
            userLng={location.lng}
            selectedMarkerItem={selectedMarkerItem}
            onSelectMarker={setSelectedMarkerItem}
            onAction={(item) => navigate(item.targetView, item.targetParams)}
            emptyBannerText={
              activeWorkerCount === 0
                ? 'No workers registered yet in this area'
                : 'No workers match your active filters'
            }
          />
        )}

        {/* LIST VIEW */}
        {viewMode === 'list' && (
          <div className="space-y-4 pt-1">
            {filteredWorkers.length === 0 ? (
              <EmptyState
                icon={Wrench}
                title={activeWorkerCount === 0 ? 'No Workers Registered Yet' : 'No Match Found'}
                description={
                  activeWorkerCount === 0
                    ? 'Registered local workers in Jalpaiguri appear here in real time. No mock listings are shown.'
                    : "Try adjusting your trade category or search filters to find what you're looking for."
                }
                actionLabel={activeWorkerCount === 0 ? 'Join as Worker' : 'Reset Filters'}
                onAction={() => {
                  if (activeWorkerCount === 0) {
                    navigate('offer-services');
                  } else {
                    setSearch('');
                    setWorkerFilters({
                      category: 'All',
                      distance: 'Any',
                      availableNowOnly: false,
                      availableTodayOnly: false,
                      minRating: 0
                    });
                  }
                }}
              />
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                {filteredWorkers.map(({ worker, distanceText, locality }) => (
                  <div
                    key={worker.id}
                    onClick={() => navigate('worker-detail', { workerId: worker.id })}
                    className="bg-white dark:bg-[#0F172A] border border-[#E8E4DA] dark:border-white/10 rounded-3xl p-4 shadow-xs hover:border-[#007AFF] dark:hover:border-blue-500 transition-all cursor-pointer space-y-3.5"
                  >
                    {/* Top Worker Profile Info */}
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-start gap-3">
                        <img
                          src={worker.avatarUrl}
                          alt={worker.name}
                          className="w-14 h-14 rounded-2xl object-cover border border-[#E8E4DA] dark:border-white/10 shrink-0"
                        />
                        <div>
                          <h3 className="font-extrabold text-base text-[#0F172A] dark:text-white leading-tight">
                            {worker.name}
                          </h3>
                          <p className="text-xs font-semibold text-slate-500 dark:text-slate-400 flex items-center gap-1 mt-0.5">
                            <span>{worker.profession}</span>
                            {worker.verified && (
                              <CheckCircle2 className="w-3.5 h-3.5 text-[#007AFF] dark:text-blue-400 fill-blue-50 dark:fill-blue-950/60" />
                            )}
                          </p>
                          <div className="flex items-center gap-2 text-[11px] font-semibold text-slate-500 dark:text-slate-400 mt-1 flex-wrap">
                            <span className="flex items-center gap-0.5">
                              <MapPin className="w-3 h-3 text-[#007AFF] dark:text-blue-400" />
                              <span>{locality} • {distanceText}</span>
                            </span>
                            <span
                              className={`flex items-center gap-0.5 px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                isWorkerAvailable(worker.availability)
                                  ? 'bg-sky-100 text-sky-900 dark:bg-sky-950/70 dark:text-sky-300'
                                  : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
                              }`}
                            >
                              <Clock className="w-2.5 h-2.5" />
                              <span>{worker.availability}</span>
                            </span>
                          </div>
                        </div>
                      </div>

                      {/* Rating pill */}
                      <div className="bg-[#FAF8F5] dark:bg-slate-900 border border-[#E2DED4] dark:border-white/10 px-2 py-1 rounded-xl flex items-center gap-1 shrink-0">
                        <Star className="w-3 h-3 fill-[#007AFF] dark:fill-blue-400 text-[#007AFF] dark:text-blue-400" />
                        <span className="text-xs font-extrabold text-[#0F172A] dark:text-white">
                          {worker.rating || 5.0}
                        </span>
                        <span className="text-[10px] text-slate-500 dark:text-slate-400">
                          ({worker.reviewCount || 0})
                        </span>
                      </div>
                    </div>

                    {/* Tutor metadata or pricing row */}
                    {worker.tutorProfile && (
                      <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-bold">
                        <span className="px-2 py-0.5 rounded-full bg-sky-50 dark:bg-sky-950/60 text-[#0284C7] dark:text-sky-300 border border-sky-200 dark:border-sky-800/50">
                          {worker.tutorProfile.subjects.slice(0, 3).join(', ')}
                        </span>
                        <span className="px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                          {worker.tutorProfile.board} • {worker.tutorProfile.mode}
                        </span>
                        <span className="px-2 py-0.5 rounded-full bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300">
                          Self-registered tutor
                        </span>
                      </div>
                    )}

                    {/* Pricing row */}
                    <div className="flex items-center justify-between text-xs font-bold text-[#0F172A] dark:text-white px-0.5">
                      <div className="flex items-center gap-2">
                        <span className="text-[#007AFF] dark:text-blue-400">
                          {worker.tutorProfile?.feeRange || worker.startingPrice}
                        </span>
                        {worker.monthlyRate && (
                          <span className="text-[11px] text-slate-500 dark:text-slate-400 font-semibold bg-[#FAF8F5] dark:bg-white/5 px-2 py-0.5 rounded-md border border-[#E8E4DA] dark:border-white/10">
                            {worker.monthlyRate}
                          </span>
                        )}
                      </div>
                      {worker.completedJobs > 0 && (
                        <span className="text-[10px] text-slate-500 dark:text-slate-400 font-normal">
                          {worker.completedJobs}+ jobs completed
                        </span>
                      )}
                    </div>

                    {/* 3 Action Buttons: Call, Message, Request */}
                    <div className="grid grid-cols-3 gap-2 pt-1">
                      <button
                        type="button"
                        onClick={(e) => handleCall(worker, e)}
                        className="py-2.5 px-3 rounded-2xl bg-blue-50 dark:bg-blue-950/60 text-[#007AFF] dark:text-blue-300 font-bold text-xs flex items-center justify-center gap-1.5 hover:bg-blue-100 dark:hover:bg-blue-900/60 active:scale-95 transition-all cursor-pointer border border-transparent dark:border-blue-800/40"
                      >
                        <Phone className="w-3.5 h-3.5" />
                        <span>Call</span>
                      </button>

                      <button
                        type="button"
                        onClick={(e) => handleMessage(worker, e)}
                        className="py-2.5 px-3 rounded-2xl bg-sky-50 dark:bg-sky-950/60 text-[#0284C7] dark:text-sky-300 font-bold text-xs flex items-center justify-center gap-1.5 hover:bg-sky-100 dark:hover:bg-sky-900/60 active:scale-95 transition-all cursor-pointer border border-transparent dark:border-sky-800/40"
                      >
                        <MessageSquare className="w-3.5 h-3.5" />
                        <span>Text</span>
                      </button>

                      <button
                        type="button"
                        onClick={(e) => handleRequest(worker, e)}
                        className="py-2.5 px-3 rounded-2xl bg-[#007AFF] dark:bg-blue-600 text-white font-bold text-xs flex items-center justify-center gap-1.5 hover:bg-blue-700 active:scale-95 transition-all shadow-xs cursor-pointer"
                      >
                        <Wrench className="w-3.5 h-3.5" />
                        <span>Request</span>
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Offer Services promotion card */}
        <div
          onClick={() => navigate('offer-services')}
          className="mt-6 bg-gradient-to-r from-blue-50 to-sky-100 dark:from-[#0F172A] dark:to-[#172554] border border-blue-200 dark:border-blue-800/40 rounded-3xl p-4 shadow-xs flex items-center justify-between cursor-pointer transition-colors"
        >
          <div>
            <h4 className="font-extrabold text-sm text-[#007AFF] dark:text-blue-400">
              Are you a skilled professional?
            </h4>
            <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
              Register your trade & get direct calls and messages in Jalpaiguri.
            </p>
          </div>
          <button className="px-3.5 py-2 rounded-xl bg-[#007AFF] dark:bg-blue-600 text-white text-xs font-bold shrink-0">
            Join
          </button>
        </div>
      </div>
    </div>
  );
};

