import React, { useState, useMemo } from 'react';
import {
  ArrowLeft,
  ChevronDown,
  MapPin,
  List,
  Map as MapIcon,
  Search,
  ShieldCheck,
  Star,
  Phone,
  MessageSquare,
  ChevronRight,
  Wrench,
  Stethoscope,
  Droplet,
  Briefcase,
  Store,
  Car,
  PawPrint,
  Home as HomeIcon,
  Landmark,
  Layers,
  X,
  Clock
} from 'lucide-react';
import { useNav } from '../../context/NavigationContext';
import { useLocation } from '../../context/LocationContext';
import { useApp } from '../../context/AppContext';
import { NearbyCategoryType, DistanceFilterType, NearbyItem } from '../../types';
import { calculateHaversineDistance, formatDistanceString } from '../../data/jalpaiguriLocalities';
import { NearbyGoogleMapPanel } from '../nearby/NearbyGoogleMapPanel';
import { isWorkerActive, isWorkerAvailable, resolveLocalityCoordinates, resolveWorkerCoordinates } from '../../utils/workerLocation';
import { openResidentContact } from '../../lib/developerTestMode';

export const NearbyView: React.FC = () => {
  const { navigate, replaceView, params } = useNav();
  const { location, setIsLocationSelectorOpen } = useLocation();
  const { workers, doctors, hospitals, bloodDonors, jobs, rentals, shops, restaurants } = useApp();

  const [activeTab, setActiveTab] = useState<'list' | 'map'>('list');
  const [selectedCategory, setSelectedCategory] = useState<NearbyCategoryType>(
    params?.category === 'Jobs' ? 'All' : (params?.category as NearbyCategoryType) || 'All'
  );
  const [distanceFilter, setDistanceFilter] = useState<DistanceFilterType>('Any distance');
  const [availableOnly, setAvailableOnly] = useState<boolean>(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedMarkerItem, setSelectedMarkerItem] = useState<NearbyItem | null>(null);

  React.useEffect(() => {
    if (params?.category === 'Jobs') {
      replaceView('jobs');
      return;
    }
    if (typeof params?.category === 'string' && params.category.trim()) {
      setSelectedCategory(params.category.trim() as NearbyCategoryType);
    }
    if (typeof params?.query === 'string' && params.query.trim()) {
      setSearchQuery(params.query.trim());
    }
  }, [params?.category, params?.query, replaceView]);

  const categories: { id: NearbyCategoryType; label: string; icon: React.ReactNode }[] = [
    { id: 'All', label: 'All', icon: <Layers className="w-3.5 h-3.5" /> },
    { id: 'Workers', label: 'Workers', icon: <Wrench className="w-3.5 h-3.5" /> },
    { id: 'Medical', label: 'Medical', icon: <Stethoscope className="w-3.5 h-3.5" /> },
    { id: 'Blood', label: 'Blood', icon: <Droplet className="w-3.5 h-3.5" /> },
    { id: 'Jobs', label: 'Jobs', icon: <Briefcase className="w-3.5 h-3.5" /> },
    { id: 'Shops', label: 'Shops', icon: <Store className="w-3.5 h-3.5" /> },
    { id: 'Vehicle', label: 'Vehicle', icon: <Car className="w-3.5 h-3.5" /> },
    { id: 'Animal', label: 'Animal', icon: <PawPrint className="w-3.5 h-3.5" /> },
    { id: 'Rentals', label: 'Rentals', icon: <HomeIcon className="w-3.5 h-3.5" /> },
    { id: 'Services', label: 'Services', icon: <Landmark className="w-3.5 h-3.5" /> }
  ];

  const distanceOptions: DistanceFilterType[] = [
    'Within 1 km',
    'Within 3 km',
    'Within 5 km',
    'Within 10 km',
    'Any distance'
  ];

  // Build real-time directory purely from live Firestore collections (no mock workers/services)
  const nearbyItemsWithDistance = useMemo(() => {
    const items: NearbyItem[] = [];

    // 1. Live Registered Workers
    workers.filter(isWorkerActive).forEach((w) => {
      const coords = resolveWorkerCoordinates(w);
      items.push({
        id: `worker-${w.id}`,
        name: w.name,
        category: 'Workers',
        subcategory: w.profession || w.category || 'Worker',
        area: coords.locality,
        lat: coords.lat,
        lng: coords.lng,
        verified: w.verified,
        availability: w.availability || 'Available Now',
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
      });
    });

    // 2. Live Registered Doctors
    doctors.forEach((d) => {
      if (((d as any).verificationStatus || '').toLowerCase() === 'rejected') return;
      const coords = resolveLocalityCoordinates(d.address || d.medicalCentre || d.clinic);
      items.push({
        id: `doctor-${d.id}`,
        name: d.name,
        category: 'Medical',
        subcategory: d.specialty || 'Doctor',
        area: coords.locality,
        lat: coords.lat,
        lng: coords.lng,
        verified: d.verified,
        availability: d.visitingHours || d.timing,
        rating: d.rating,
        startingPrice: d.fee,
        phone: d.phone,
        imageUrl: d.avatarUrl,
        description: d.medicalCentre ? `${d.medicalCentre} • ${d.address}` : d.address,
        primaryActionLabel: 'View Doctor',
        targetView: 'doctor-detail',
        targetParams: { doctorId: d.id }
      });
    });

    // 3. Live Registered Hospitals
    hospitals.forEach((h) => {
      const coords = resolveLocalityCoordinates(h.address);
      items.push({
        id: `hospital-${h.id}`,
        name: h.name,
        category: 'Medical',
        subcategory: h.hasEmergency ? 'Emergency Hospital' : 'Hospital',
        area: coords.locality,
        lat: coords.lat,
        lng: coords.lng,
        verified: true,
        availability: h.is24x7 ? '24x7 Open' : h.openHours || 'Open',
        phone: h.phone,
        description: h.address,
        primaryActionLabel: 'View Hospital',
        targetView: 'hospital-detail',
        targetParams: { hospitalId: h.id }
      });
    });

    // 4. Live Registered Blood Donors
    bloodDonors.forEach((b) => {
      if (b.isVisible === false || b.agreedToSearch === false) return;
      const coords =
        typeof b.lat === 'number' && typeof b.lng === 'number' && b.lat !== 0 && b.lng !== 0
          ? { lat: b.lat, lng: b.lng, locality: b.approximateArea || 'Jalpaiguri' }
          : resolveLocalityCoordinates(b.approximateArea);
      items.push({
        id: `donor-${b.id}`,
        name: b.name,
        category: 'Blood',
        subcategory: `${b.bloodGroup} Donor`,
        area: coords.locality,
        lat: coords.lat,
        lng: coords.lng,
        verified: b.verified,
        availability: b.availability,
        phone: b.phone,
        description: b.note || `Blood group ${b.bloodGroup}`,
        primaryActionLabel: 'View Donor',
        targetView: 'donor-details',
        targetParams: { donorId: b.id },
        recipientUserId: b.userId
      });
    });

    // 5. Live Registered Shops
    shops.forEach((s) => {
      if (s.status === 'rejected' || s.status === 'suspended') return;
      const coords =
        typeof s.lat === 'number' && typeof s.lng === 'number' && s.lat !== 0 && s.lng !== 0
          ? { lat: s.lat, lng: s.lng, locality: s.locality || s.address }
          : resolveLocalityCoordinates(s.locality || s.address);
      items.push({
        id: `shop-${s.id}`,
        name: s.name,
        category: 'Shops',
        subcategory: s.category || 'Local Shop',
        area: coords.locality,
        lat: coords.lat,
        lng: coords.lng,
        verified: s.isVerified,
        openStatus: s.isOpen ? 'Open Now' : undefined,
        rating: s.rating,
        reviewCount: s.reviewCount,
        phone: s.phone,
        description: s.description || s.address,
        primaryActionLabel: 'Visit Shop',
        targetView: 'shop-detail',
        targetParams: { shopId: s.id },
        recipientUserId: s.ownerId
      });
    });

    // 6. Live Registered Restaurants
    restaurants.forEach((r) => {
      if (r.status === 'rejected' || r.status === 'suspended') return;
      const coords =
        typeof r.lat === 'number' && typeof r.lng === 'number' && r.lat !== 0 && r.lng !== 0
          ? { lat: r.lat, lng: r.lng, locality: r.locality || r.address }
          : resolveLocalityCoordinates(r.locality || r.address);
      items.push({
        id: `restaurant-${r.id}`,
        name: r.name,
        category: 'Shops',
        subcategory: r.category || 'Dining',
        area: coords.locality,
        lat: coords.lat,
        lng: coords.lng,
        verified: r.isVerified,
        openStatus: r.isOpen ? 'Open Now' : undefined,
        rating: r.rating,
        reviewCount: r.reviewCount,
        phone: r.phone,
        description: r.description || r.address,
        primaryActionLabel: 'View Menu',
        targetView: 'restaurant-detail',
        targetParams: { restaurantId: r.id },
        recipientUserId: r.ownerId
      });
    });

    // 7. Live Jobs
    jobs.forEach((j) => {
      const coords = resolveLocalityCoordinates(j.location);
      items.push({
        id: `job-${j.id}`,
        name: j.title,
        category: 'Jobs',
        subcategory: j.company || j.employer || j.jobType,
        area: coords.locality,
        lat: coords.lat,
        lng: coords.lng,
        salary: j.salary,
        phone: j.phone,
        description: j.description,
        primaryActionLabel: 'View Job',
        targetView: 'job-detail',
        targetParams: { jobId: j.id }
      });
    });

    // 8. Live Rentals
    rentals.forEach((r) => {
      const coords = resolveLocalityCoordinates(r.area);
      items.push({
        id: `rental-${r.id}`,
        name: r.title,
        category: 'Rentals',
        subcategory: r.type || 'Property',
        area: coords.locality,
        lat: coords.lat,
        lng: coords.lng,
        rent: r.rent,
        phone: r.contact,
        description: r.description,
        primaryActionLabel: 'View Property',
        targetView: 'rental-detail',
        targetParams: { rentalId: r.id }
      });
    });

    return items
      .map((item) => {
        const dist = calculateHaversineDistance(location.lat, location.lng, item.lat, item.lng);
        return {
          ...item,
          distanceKm: dist,
          distanceText: `${formatDistanceString(dist)} away`
        };
      })
      .sort((a, b) => (a.distanceKm || 0) - (b.distanceKm || 0));
  }, [workers, doctors, hospitals, bloodDonors, jobs, rentals, shops, restaurants, location.lat, location.lng]);

  // Filter items by category, distance limit, availability, and search query
  const filteredItems = useMemo(() => {
    return nearbyItemsWithDistance.filter((item) => {
      if (selectedCategory !== 'All' && item.category !== selectedCategory) {
        return false;
      }

      if (availableOnly && !isWorkerAvailable(item.availability || item.openStatus)) {
        return false;
      }

      const dist = item.distanceKm || 0;
      if (distanceFilter === 'Within 1 km' && dist > 1.0) return false;
      if (distanceFilter === 'Within 3 km' && dist > 3.0) return false;
      if (distanceFilter === 'Within 5 km' && dist > 5.0) return false;
      if (distanceFilter === 'Within 10 km' && dist > 10.0) return false;

      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchesName = item.name.toLowerCase().includes(q);
        const matchesSub = item.subcategory.toLowerCase().includes(q);
        const matchesArea = item.area.toLowerCase().includes(q);
        const matchesDesc = item.description?.toLowerCase().includes(q) || false;
        if (!matchesName && !matchesSub && !matchesArea && !matchesDesc) {
          return false;
        }
      }

      return true;
    });
  }, [nearbyItemsWithDistance, selectedCategory, availableOnly, distanceFilter, searchQuery]);

  const getCategoryColor = (cat: NearbyCategoryType) => {
    switch (cat) {
      case 'Workers':
        return 'bg-blue-100 dark:bg-blue-900/40 text-blue-800 dark:text-blue-300 border-blue-300 dark:border-blue-800/50';
      case 'Medical':
        return 'bg-blue-100 dark:bg-blue-900/40 text-blue-800 dark:text-blue-300 border-blue-300 dark:border-blue-800/50';
      case 'Blood':
        return 'bg-rose-100 dark:bg-rose-950/40 text-rose-800 dark:text-rose-300 border-rose-300 dark:border-rose-900/50';
      case 'Jobs':
        return 'bg-amber-100 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 border-amber-300 dark:border-amber-900/50';
      case 'Shops':
        return 'bg-purple-100 dark:bg-purple-900/40 text-purple-800 dark:text-purple-300 border-purple-300 dark:border-purple-800/50';
      case 'Vehicle':
        return 'bg-slate-100 dark:bg-slate-800/40 text-slate-800 dark:text-slate-300 border-slate-300 dark:border-slate-700/50';
      case 'Animal':
        return 'bg-blue-100 dark:bg-blue-900/40 text-blue-800 dark:text-blue-300 border-blue-300 dark:border-blue-800/50';
      case 'Rentals':
        return 'bg-indigo-100 dark:bg-indigo-950/40 text-indigo-800 dark:text-indigo-300 border-indigo-300 dark:border-indigo-900/50';
      case 'Services':
        return 'bg-blue-50 dark:bg-blue-900/40 text-blue-800 dark:text-blue-300 border-blue-200 dark:border-blue-800/50';
      default:
        return 'bg-gray-100 dark:bg-gray-800/40 text-gray-800 dark:text-gray-300 border-gray-300 dark:border-gray-700/50';
    }
  };

  const handleAction = (item: NearbyItem) => {
    navigate(item.targetView, item.targetParams);
  };

  const handleCallItem = (item: NearbyItem, e?: React.MouseEvent) => {
    e?.stopPropagation();
    if (!item.phone) return;
    openResidentContact(`tel:${item.phone.replace(/\s+/g, '')}`);
  };

  const handleTextItem = (item: NearbyItem, e?: React.MouseEvent) => {
    e?.stopPropagation();
    const rawId = item.targetParams?.workerId || item.id.replace(/^(worker|doctor|donor|shop|restaurant)-/, '');
    navigate('chat', {
      recipientId: rawId,
      recipientName: item.name,
      profession: item.subcategory,
      phone: item.phone,
      recipientUserId: item.recipientUserId
    });
  };

  const registeredWorkerCount = workers.filter(isWorkerActive).length;

  return (
    <div className="w-full min-h-screen bg-[#FAF8F5] dark:bg-[#020617] pb-28 select-none transition-colors">
      {/* Top Location & Search Navbar */}
      <header className="w-full sticky top-0 z-30 bg-gradient-to-b from-sky-50/95 via-white/95 to-white/95 dark:from-[#0B172A]/95 dark:via-[#0B1224]/95 dark:to-[#0B1224]/95 backdrop-blur-xl border-b border-sky-200/70 dark:border-white/10 shadow-[0_6px_24px_-8px_rgba(2,132,199,0.14)] transition-colors">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 pt-3 pb-3.5 space-y-3">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 sm:gap-3 min-w-0 flex-1">
              <button
                type="button"
                onClick={() => navigate('home')}
                aria-label="Back to home"
                title="Back to Home"
                className="w-10 h-10 rounded-2xl bg-gradient-to-br from-sky-50 to-blue-50 dark:from-slate-800 dark:to-slate-900 border border-sky-200/80 dark:border-white/10 flex items-center justify-center text-[#0369A1] dark:text-sky-300 shadow-xs hover:from-sky-100 hover:to-blue-100 hover:border-sky-300 active:scale-95 transition-all cursor-pointer shrink-0"
              >
                <ArrowLeft className="w-[18px] h-[18px] stroke-[2.2]" />
              </button>

              <div className="min-w-0 flex-1">
                <span className="text-[10px] font-bold uppercase tracking-wider text-[#0284C7] dark:text-sky-400 flex items-center gap-1 leading-none mb-1">
                  <MapPin className="w-3 h-3 shrink-0" />
                  <span className="truncate">Discovery Radius</span>
                </span>
                <button
                  type="button"
                  onClick={() => setIsLocationSelectorOpen(true)}
                  className="flex items-center gap-1 text-left cursor-pointer group max-w-full"
                  title="Change Jalpaiguri locality"
                >
                  <h1 className="text-sm sm:text-base font-extrabold text-[#0F172A] dark:text-white tracking-tight group-hover:text-[#007AFF] dark:group-hover:text-[#38BDF8] truncate">
                    {location.name || `${location.locality}, Jalpaiguri`}
                  </h1>
                  <ChevronDown className="w-4 h-4 text-[#007AFF] dark:text-[#38BDF8] shrink-0 transition-transform duration-200 group-hover:translate-y-0.5" />
                </button>
              </div>
            </div>

            {/* List vs Map Segmented Toggle */}
            <div className="flex items-center gap-1 bg-sky-50/90 dark:bg-[#0F172A] p-1 rounded-2xl border border-sky-200/80 dark:border-white/10 shadow-inner shrink-0">
              <button
                type="button"
                onClick={() => setActiveTab('list')}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-extrabold transition-all duration-200 cursor-pointer ${
                  activeTab === 'list'
                    ? 'bg-gradient-to-r from-[#0284C7] to-[#007AFF] text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-[#0F172A] dark:hover:text-white hover:bg-white/70 dark:hover:bg-white/5 active:scale-95'
                }`}
              >
                <List className="w-3.5 h-3.5 shrink-0" />
                <span>List</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('map')}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-extrabold transition-all duration-200 cursor-pointer ${
                  activeTab === 'map'
                    ? 'bg-gradient-to-r from-[#0284C7] to-[#007AFF] text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-[#0F172A] dark:hover:text-white hover:bg-white/70 dark:hover:bg-white/5 active:scale-95'
                }`}
              >
                <MapIcon className="w-3.5 h-3.5 shrink-0" />
                <span>Map</span>
              </button>
            </div>
          </div>

          {/* Search Bar */}
          <div className="w-full bg-white dark:bg-[#0F172A] border border-sky-200/70 dark:border-white/10 rounded-2xl px-3.5 py-2.5 flex items-center gap-2.5 shadow-xs focus-within:border-[#007AFF] focus-within:ring-2 focus-within:ring-sky-100 dark:focus-within:ring-sky-900/40 transition-all">
            <Search className="w-4 h-4 text-[#0284C7] dark:text-sky-400 shrink-0" />
            <input
              type="text"
              placeholder="Search workers, doctors, blood, jobs, shops..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full text-xs font-semibold text-[#0F172A] dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none bg-transparent"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="text-slate-500 dark:text-slate-400 hover:text-[#0F172A] dark:hover:text-white cursor-pointer"
                aria-label="Clear search"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          {/* Category Chips Scrollable */}
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pt-0.5 pb-0.5">
            {categories.map((cat) => {
              const isSelected = selectedCategory === cat.id;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => {
                    if (cat.id === 'Jobs') {
                      navigate('jobs');
                    } else {
                      setSelectedCategory(cat.id);
                    }
                  }}
                  className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-bold whitespace-nowrap transition-all duration-200 cursor-pointer border ${
                    isSelected
                      ? 'bg-gradient-to-r from-[#0284C7] to-[#007AFF] text-white border-transparent shadow-xs'
                      : 'bg-white dark:bg-[#0F172A] text-slate-600 dark:text-slate-300 border-sky-200/70 dark:border-white/10 hover:border-[#007AFF] dark:hover:border-blue-500 active:scale-95'
                  }`}
                >
                  {cat.icon}
                  <span>{cat.label}</span>
                </button>
              );
            })}
          </div>

          {/* Distance & Availability Filters */}
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pt-0.5">
            <button
              onClick={() => setAvailableOnly((prev) => !prev)}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-bold whitespace-nowrap transition-all duration-200 cursor-pointer flex items-center gap-1 shrink-0 ${
                availableOnly
                  ? 'bg-sky-100 dark:bg-sky-950/70 text-[#0284C7] dark:text-[#38BDF8] font-extrabold ring-1 ring-[#0EA5E9]'
                  : 'bg-[#FAF8F5] dark:bg-[#0F172A] text-slate-600 dark:text-slate-300 border border-[#E8E4DA] dark:border-white/10 hover:bg-white dark:hover:bg-blue-900/20'
              }`}
            >
              <Clock className="w-3 h-3" />
              <span>Available Now</span>
            </button>

            <span className="text-[10px] font-extrabold text-slate-500 dark:text-slate-400 uppercase shrink-0 mx-1">
              Distance:
            </span>
            {distanceOptions.map((dist) => {
              const isSelected = distanceFilter === dist;
              return (
                <button
                  key={dist}
                  onClick={() => setDistanceFilter(dist)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold whitespace-nowrap transition-all duration-200 cursor-pointer ${
                    isSelected
                      ? 'bg-blue-50 dark:bg-blue-950/60 text-[#007AFF] dark:text-[#38BDF8] font-extrabold ring-1 ring-[#007AFF] dark:ring-blue-500 shadow-xs'
                      : 'bg-[#FAF8F5] dark:bg-[#0F172A] text-slate-500 dark:text-slate-400 border border-[#E8E4DA] dark:border-white/10 hover:bg-white dark:hover:bg-blue-900/20 active:scale-95'
                  }`}
                >
                  {dist}
                </button>
              );
            })}
          </div>
        </div>
      </header>

      {/* Main Content: LIST or MAP */}
      <div className="max-w-5xl mx-auto p-4 sm:p-6 space-y-4">
        {/* Results Header Info */}
        <div className="flex items-center justify-between px-1">
          <span className="text-xs font-extrabold text-[#0F172A] dark:text-white">
            {filteredItems.length} {selectedCategory === 'All' ? 'Services' : selectedCategory} Near You
          </span>
          <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
            Live registered • Nearest first
          </span>
        </div>

        {/* LIST VIEW */}
        {activeTab === 'list' && filteredItems.length > 0 && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {filteredItems.map((item) => (
              <div
                key={item.id}
                onClick={() => handleAction(item)}
                className="bg-white dark:bg-[#0F172A] rounded-2xl p-4 border border-[#E8E4DA] dark:border-white/10 shadow-xs hover:shadow-md hover:border-[#007AFF]/50 transition-all duration-200 ease-out space-y-3 cursor-pointer"
              >
                {/* Card Top: Category & Distance */}
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2 mb-1 flex-wrap">
                      <span
                        className={`px-2 py-0.5 rounded-md text-[10px] font-extrabold border uppercase ${getCategoryColor(
                          item.category
                        )}`}
                      >
                        {item.subcategory}
                      </span>

                      {item.verified && (
                        <span className="flex items-center gap-1 text-[11px] font-bold text-blue-700 dark:text-blue-300 bg-blue-50 dark:bg-blue-950/50 px-2 py-0.5 rounded-md">
                          <ShieldCheck className="w-3 h-3" />
                          <span>Verified</span>
                        </span>
                      )}

                      {item.availability && (
                        <span
                          className={`text-[10px] font-bold px-2 py-0.5 rounded-md ${
                            isWorkerAvailable(item.availability)
                              ? 'text-sky-700 dark:text-sky-300 bg-sky-50 dark:bg-sky-950/40'
                              : 'text-slate-600 dark:text-slate-400 bg-slate-100 dark:bg-slate-800/50'
                          }`}
                        >
                          {item.availability}
                        </span>
                      )}

                      {item.openStatus && (
                        <span className="text-[10px] font-bold text-blue-700 dark:text-blue-300 bg-blue-50 dark:bg-blue-950/40 px-2 py-0.5 rounded-md">
                          {item.openStatus}
                        </span>
                      )}
                    </div>

                    <h3 className="text-sm font-extrabold text-[#0F172A] dark:text-white leading-snug">
                      {item.name}
                    </h3>
                  </div>

                  {/* Distance Pill */}
                  <div className="bg-blue-50 dark:bg-blue-950/60 text-[#007AFF] dark:text-[#38BDF8] px-2.5 py-1 rounded-xl text-xs font-black shrink-0 flex items-center gap-1 shadow-xs">
                    <MapPin className="w-3 h-3 text-[#007AFF] dark:text-[#38BDF8]" />
                    <span>{item.distanceText}</span>
                  </div>
                </div>

                {/* Locality and Description */}
                <div className="space-y-1 text-xs">
                  <p className="text-slate-500 dark:text-slate-400 font-semibold flex items-center gap-1">
                    <span className="text-[#0F172A] dark:text-[#F8FAFC] font-bold">📍 {item.area}</span>
                  </p>
                  {item.description && (
                    <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed line-clamp-2">
                      {item.description}
                    </p>
                  )}
                </div>

                {/* Footer Pricing / Rating & Action Buttons */}
                <div className="pt-2 border-t border-[#F0ECE1] dark:border-white/10 flex items-center justify-between gap-2 flex-wrap">
                  <div className="flex items-center gap-3">
                    {typeof item.rating === 'number' && item.rating > 0 && (
                      <div className="flex items-center gap-1 text-xs font-extrabold text-[#0F172A] dark:text-white">
                        <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
                        <span>{item.rating}</span>
                        {item.reviewCount ? (
                          <span className="text-[11px] font-normal text-slate-500 dark:text-slate-400">
                            ({item.reviewCount})
                          </span>
                        ) : null}
                      </div>
                    )}

                    {item.startingPrice && (
                      <span className="text-xs font-black text-[#007AFF] dark:text-[#38BDF8]">
                        {item.startingPrice}
                      </span>
                    )}

                    {item.salary && (
                      <span className="text-xs font-black text-amber-800 dark:text-amber-300">
                        {item.salary}
                      </span>
                    )}

                    {item.rent && (
                      <span className="text-xs font-black text-purple-800 dark:text-purple-300">
                        {item.rent}
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-1.5 ml-auto">
                    {item.phone && (
                      <>
                        <button
                          type="button"
                          onClick={(e) => handleCallItem(item, e)}
                          className="px-2.5 py-1.5 rounded-xl bg-blue-50 dark:bg-blue-950/60 text-[#007AFF] dark:text-blue-300 hover:bg-blue-100 text-xs font-bold flex items-center gap-1 cursor-pointer"
                          title={`Call ${item.name}`}
                        >
                          <Phone className="w-3.5 h-3.5" />
                          <span>Call</span>
                        </button>
                        <button
                          type="button"
                          onClick={(e) => handleTextItem(item, e)}
                          className="px-2.5 py-1.5 rounded-xl bg-sky-50 dark:bg-sky-950/60 text-[#0284C7] dark:text-sky-300 hover:bg-sky-100 text-xs font-bold flex items-center gap-1 cursor-pointer"
                          title={`Text ${item.name}`}
                        >
                          <MessageSquare className="w-3.5 h-3.5" />
                          <span>Text</span>
                        </button>
                      </>
                    )}
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleAction(item);
                      }}
                      className="bg-[#007AFF] dark:bg-blue-600 text-white hover:bg-blue-700 active:scale-95 transition-all px-3 py-1.5 rounded-xl text-xs font-extrabold flex items-center gap-1 shadow-xs cursor-pointer"
                    >
                      <span>{item.primaryActionLabel}</span>
                      <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* MAP VIEW (always renders real-time map even when 0 registered items) */}
        {activeTab === 'map' && (
          <NearbyGoogleMapPanel
            items={filteredItems}
            userLat={location?.lat ?? 26.5265}
            userLng={location?.lng ?? 88.723}
            selectedMarkerItem={selectedMarkerItem}
            onSelectMarker={setSelectedMarkerItem}
            onAction={handleAction}
            onCallItem={(item) => handleCallItem(item)}
            onTextItem={(item) => handleTextItem(item)}
            emptyBannerText={
              selectedCategory === 'Workers' && registeredWorkerCount === 0
                ? 'No registered workers in this area yet'
                : 'No registered live services match your current filters'
            }
          />
        )}

        {/* Empty State when no nearby services found in List View */}
        {activeTab === 'list' && filteredItems.length === 0 && (
          <div className="bg-white dark:bg-[#0F172A] rounded-3xl p-6 text-center border border-[#E8E4DA] dark:border-white/10 shadow-xs space-y-4 my-4 transition-colors">
            <div className="w-12 h-12 rounded-2xl bg-blue-50 dark:bg-blue-950/50 text-[#007AFF] dark:text-[#38BDF8] flex items-center justify-center mx-auto">
              <MapPin className="w-6 h-6" />
            </div>
            <div>
              <h3 className="text-base font-extrabold text-[#0F172A] dark:text-white">
                {selectedCategory === 'Workers' && registeredWorkerCount === 0
                  ? 'No Workers Registered Yet'
                  : 'No live services found nearby'}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 max-w-xs mx-auto">
                {selectedCategory === 'Workers' && registeredWorkerCount === 0
                  ? 'Registered local workers in Jalpaiguri appear here in real time. No mock listings are shown.'
                  : `No registered results within ${distanceFilter}. Expand your radius or select another area in Jalpaiguri.`}
              </p>
            </div>

            <div className="flex flex-col gap-2 pt-2 max-w-xs mx-auto">
              {selectedCategory === 'Workers' && (
                <button
                  onClick={() => navigate('offer-services')}
                  className="w-full bg-[#007AFF] dark:bg-blue-600 text-white py-2.5 rounded-xl text-xs font-extrabold shadow-xs hover:bg-blue-700 cursor-pointer"
                >
                  Register as a Worker
                </button>
              )}
              <button
                onClick={() => {
                  setDistanceFilter('Any distance');
                  setAvailableOnly(false);
                }}
                className="w-full bg-[#FAF8F5] dark:bg-blue-900/20 text-[#0F172A] dark:text-white border border-[#D2CEBE] dark:border-white/10 py-2.5 rounded-xl text-xs font-bold hover:bg-white dark:hover:bg-blue-900/30 cursor-pointer"
              >
                Expand Search to Any Distance
              </button>
              <button
                onClick={() => setIsLocationSelectorOpen(true)}
                className="w-full text-xs font-bold text-[#007AFF] dark:text-[#38BDF8] py-1 cursor-pointer"
              >
                Change Location Area
              </button>
              {selectedCategory !== 'All' && (
                <button
                  onClick={() => {
                    setSelectedCategory('All');
                    setDistanceFilter('Any distance');
                    setAvailableOnly(false);
                    setSearchQuery('');
                  }}
                  className="w-full text-xs font-bold text-slate-500 dark:text-slate-400 py-1 hover:text-[#007AFF] dark:hover:text-[#38BDF8] cursor-pointer"
                >
                  Browse All Categories
                </button>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

