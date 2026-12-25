import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Phone,
  Ambulance,
  Shield,
  Flame,
  PlusSquare,
  ShieldAlert,
  Baby,
  Lock,
  Waves,
  MoreHorizontal,
  MapPin,
  Copy,
  Check,
  Share2,
  ExternalLink,
  ChevronDown,
  ChevronUp,
  Volume2,
  VolumeX,
  WifiOff,
  AlertTriangle,
  Crosshair,
  Navigation,
  X,
  LogOut,
  ShieldCheck,
  Search
} from 'lucide-react';
import { useNav } from '../../context/NavigationContext';
import { useLanguage } from '../../context/LanguageContext';
import { useLocation } from '../../context/LocationContext';
import { useOnlineStatus } from '../../hooks/useOnlineStatus';
import { JPGLogo } from '../common/JPGLogo';
import { JALPAIGURI_LOCALITIES } from '../../data/jalpaiguriLocalities';
import {
  EMERGENCY_CATEGORY_META,
  EMERGENCY_OFFICIAL_PORTALS,
  EMERGENCY_SPECIAL_SECTIONS
} from '../../data/emergencyDirectoryData';
import {
  loadOfflineEmergencySnapshot,
  refreshEmergencyDirectory
} from '../../services/emergencyDirectoryService';
import {
  EmergencyAlternativePhone,
  EmergencyCategoryId,
  EmergencyContactRecord,
  EmergencyDirectorySnapshot
} from '../../types/emergencyDirectory';
import { EmergencyContactCard } from '../emergency/EmergencyContactCard';
import { EmergencyIssueModal } from '../emergency/EmergencyIssueModal';
import {
  buildEmergencyShareMessage,
  buildSafeExternalUrl,
  formatStraightLineDistance,
  haversineStraightLineKm,
  launchEmergencyDialer,
  shareEmergencyTextNativeOrWeb
} from '../../utils/emergencyContactUtils';

interface PendingDialState {
  phone: string;
  label: string;
  alternatives?: EmergencyAlternativePhone[];
}

interface ActiveCoords {
  lat: number;
  lng: number;
  label: string;
  source: 'gps' | 'manual';
}

const CATEGORY_ICONS: Record<EmergencyCategoryId, React.ReactNode> = {
  ambulance: <Ambulance className="w-6 h-6" />,
  police: <Shield className="w-6 h-6" />,
  fire: <Flame className="w-6 h-6" />,
  hospital: <PlusSquare className="w-6 h-6" />,
  women_safety: <ShieldAlert className="w-6 h-6" />,
  child_help: <Baby className="w-6 h-6" />,
  cybercrime: <Lock className="w-6 h-6" />,
  disaster: <Waves className="w-6 h-6" />,
  more_services: <MoreHorizontal className="w-6 h-6" />
};

export const EmergencyView: React.FC = () => {
  const { goBack, navigate } = useNav();
  const { isBengali, toggleLanguage } = useLanguage();
  const { realDeviceLocation, realLocationStatus } = useLocation();
  const { isOnline } = useOnlineStatus();

  // Instant offline-first snapshot (0ms, no network/auth/GPS dependency)
  const [snapshot, setSnapshot] = useState<EmergencyDirectorySnapshot>(() =>
    loadOfflineEmergencySnapshot()
  );
  const [selectedCategory, setSelectedCategory] = useState<'all' | EmergencyCategoryId>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [expandedSpecialId, setExpandedSpecialId] = useState<string | null>(null);
  const [pendingDial, setPendingDial] = useState<PendingDialState | null>(null);
  const [reportingContact, setReportingContact] = useState<EmergencyContactRecord | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // Location state with timeout + manual locality fallback
  const [gpsStatus, setGpsStatus] = useState<'idle' | 'locating' | 'found' | 'unavailable'>('idle');
  const [gpsCoords, setGpsCoords] = useState<ActiveCoords | null>(null);
  const [manualLocalityId, setManualLocalityId] = useState<string>('');
  const [includeCoordsInShare, setIncludeCoordsInShare] = useState(false);

  // Optional Voice Guidance (gracefully degrades if unsupported)
  const [voiceEnabled, setVoiceEnabled] = useState(false);
  const speechSupported =
    typeof window !== 'undefined' && typeof window.speechSynthesis !== 'undefined';

  const contactsSectionRef = useRef<HTMLElement | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => setToastMessage(null), 3200);
  };

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
      if (speechSupported) {
        try {
          window.speechSynthesis.cancel();
        } catch {
          // ignore
        }
      }
    };
  }, [speechSupported]);

  // Background refresh without blocking offline Call 112
  useEffect(() => {
    let active = true;
    void refreshEmergencyDirectory(4000).then((fresh) => {
      if (active) setSnapshot(fresh);
    });
    return () => {
      active = false;
    };
  }, []);

  // Adopt real device GPS if LocationContext already resolved one
  useEffect(() => {
    if (
      realLocationStatus === 'found' &&
      realDeviceLocation &&
      Number.isFinite(realDeviceLocation.lat) &&
      Number.isFinite(realDeviceLocation.lng)
    ) {
      setGpsCoords({
        lat: realDeviceLocation.lat,
        lng: realDeviceLocation.lng,
        label:
          realDeviceLocation.locality ||
          realDeviceLocation.name ||
          (isBengali ? 'বর্তমান অবস্থান' : 'Current location'),
        source: 'gps'
      });
      setGpsStatus('found');
    }
  }, [realDeviceLocation, realLocationStatus, isBengali]);

  const speakGuidance = (text: string) => {
    if (!voiceEnabled || !speechSupported) return;
    try {
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = isBengali ? 'bn-IN' : 'en-IN';
      window.speechSynthesis.speak(utterance);
    } catch {
      // Ignore synthesis errors on unsupported devices
    }
  };

  const handleToggleVoice = () => {
    if (!speechSupported) {
      showToast(
        isBengali
          ? 'এই ডিভাইসে ভয়েস নির্দেশনা সমর্থিত নয়।'
          : 'Voice guidance is not supported on this device.'
      );
      return;
    }
    const next = !voiceEnabled;
    setVoiceEnabled(next);
    if (next) {
      try {
        window.speechSynthesis.cancel();
        const u = new SpeechSynthesisUtterance(
          isBengali
            ? 'জরুরি সাহায্য চালু হয়েছে। তাৎক্ষণিক বিপদে লাল কল ১১২ বোতামে ট্যাপ করুন।'
            : 'Voice guidance enabled. For immediate danger, tap the red Call 112 button.'
        );
        u.lang = isBengali ? 'bn-IN' : 'en-IN';
        window.speechSynthesis.speak(u);
      } catch {
        // ignore
      }
    } else {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // ignore
      }
    }
  };

  const copyToClipboard = async (text: string, label: string) => {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
      } else {
        const el = document.createElement('textarea');
        el.value = text;
        el.setAttribute('readonly', '');
        el.style.position = 'fixed';
        el.style.opacity = '0';
        document.body.appendChild(el);
        el.select();
        document.execCommand('copy');
        document.body.removeChild(el);
      }
      showToast(label);
    } catch {
      showToast(isBengali ? 'কপি করা যায়নি।' : 'Could not copy automatically.');
    }
  };

  const handleDetectGps = () => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setGpsStatus('unavailable');
      showToast(
        isBengali
          ? 'GPS পাওয়া যায়নি। নিচে আপনার এলাকা নির্বাচন করুন।'
          : 'GPS unavailable. Please select your locality manually.'
      );
      return;
    }
    setGpsStatus('locating');
    let settled = false;
    const timeoutId = setTimeout(() => {
      if (!settled) {
        settled = true;
        setGpsStatus('unavailable');
      }
    }, 6000);

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        if (settled) return;
        settled = true;
        clearTimeout(timeoutId);
        const { latitude, longitude } = pos.coords;
        if (Number.isFinite(latitude) && Number.isFinite(longitude)) {
          // Match nearest known locality purely for readable label without fabricating precision
          let nearestLabel = isBengali ? 'জলপাইগুড়ি জেলা (GPS)' : 'Jalpaiguri District (GPS)';
          let minKm = 9999;
          for (const loc of JALPAIGURI_LOCALITIES) {
            const d = haversineStraightLineKm(latitude, longitude, loc.lat, loc.lng);
            if (d !== null && d < minKm) {
              minKm = d;
              nearestLabel =
                d <= 5
                  ? `Near ${loc.shortName}, Jalpaiguri`
                  : isBengali
                    ? 'জলপাইগুড়ি এলাকার বাইরে বা দূরে'
                    : 'Outside core Jalpaiguri town';
            }
          }
          setGpsCoords({
            lat: latitude,
            lng: longitude,
            label: nearestLabel,
            source: 'gps'
          });
          setManualLocalityId('');
          setGpsStatus('found');
          showToast(isBengali ? 'বর্তমান অবস্থান আপডেট হয়েছে।' : 'Current location updated.');
        } else {
          setGpsStatus('unavailable');
        }
      },
      () => {
        if (settled) return;
        settled = true;
        clearTimeout(timeoutId);
        setGpsStatus('unavailable');
      },
      { enableHighAccuracy: false, timeout: 5500, maximumAge: 60000 }
    );
  };

  const manualLocality = useMemo(
    () => JALPAIGURI_LOCALITIES.find((loc) => loc.id === manualLocalityId) || null,
    [manualLocalityId]
  );

  const activeCoords: ActiveCoords | null = manualLocality
    ? {
        lat: manualLocality.lat,
        lng: manualLocality.lng,
        label: `${manualLocality.name}, Jalpaiguri`,
        source: 'manual'
      }
    : gpsCoords;

  const activeContacts = useMemo(
    () => snapshot.contacts.filter((c) => c.verificationStatus !== 'archived'),
    [snapshot.contacts]
  );

  const universalHelplines = useMemo(
    () =>
      activeContacts
        .filter((c) => c.isUniversalHelpline)
        .sort((a, b) => a.priorityOrder - b.priorityOrder),
    [activeContacts]
  );

  const filteredLocalContacts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return activeContacts
      .filter((c) => !c.isUniversalHelpline)
      .filter((c) => {
        if (selectedCategory === 'all') return true;
        if (c.category === selectedCategory) return true;
        return Array.isArray(c.secondaryCategories) && c.secondaryCategories.includes(selectedCategory);
      })
      .filter((c) => {
        if (!q) return true;
        return (
          c.name.toLowerCase().includes(q) ||
          (c.nameBn && c.nameBn.toLowerCase().includes(q)) ||
          c.phone.toLowerCase().includes(q) ||
          c.locality.toLowerCase().includes(q) ||
          c.jurisdiction.toLowerCase().includes(q) ||
          c.address.toLowerCase().includes(q)
        );
      })
      .map((c) => {
        const hasVerifiedCoords =
          c.coordinatesVerified !== false &&
          typeof c.lat === 'number' &&
          Number.isFinite(c.lat) &&
          typeof c.lng === 'number' &&
          Number.isFinite(c.lng);
        const distanceKm =
          activeCoords && hasVerifiedCoords
            ? haversineStraightLineKm(activeCoords.lat, activeCoords.lng, c.lat!, c.lng!)
            : null;
        return { contact: c, distanceKm };
      })
      .sort((a, b) => {
        if (a.distanceKm !== null && b.distanceKm !== null) {
          return a.distanceKm - b.distanceKm;
        }
        if (a.distanceKm !== null) return -1;
        if (b.distanceKm !== null) return 1;
        return a.contact.priorityOrder - b.contact.priorityOrder;
      });
  }, [activeContacts, selectedCategory, searchQuery, activeCoords]);

  const closestVerifiedServices = useMemo(() => {
    if (!activeCoords) return [];
    return activeContacts
      .filter(
        (c) =>
          !c.isUniversalHelpline &&
          c.coordinatesVerified !== false &&
          typeof c.lat === 'number' &&
          Number.isFinite(c.lat) &&
          typeof c.lng === 'number' &&
          Number.isFinite(c.lng)
      )
      .map((c) => ({
        contact: c,
        distanceKm: haversineStraightLineKm(activeCoords.lat, activeCoords.lng, c.lat!, c.lng!)
      }))
      .filter((x): x is { contact: EmergencyContactRecord; distanceKm: number } => x.distanceKm !== null)
      .sort((a, b) => a.distanceKm - b.distanceKm)
      .slice(0, 3);
  }, [activeContacts, activeCoords]);

  const handleCall112Immediate = () => {
    speakGuidance(isBengali ? '১১২ ডায়াল করা হচ্ছে।' : 'Opening dialer for 112.');
    const res = launchEmergencyDialer('112');
    if (!res.ok) {
      void copyToClipboard('112', isBengali ? 'নম্বর ১১২ কপি হয়েছে।' : 'Copied 112. Please dial manually.');
    }
  };

  const handleDirections = (contact: EmergencyContactRecord) => {
    if (
      contact.coordinatesVerified === false ||
      typeof contact.lat !== 'number' ||
      typeof contact.lng !== 'number'
    ) {
      return;
    }
    const url = buildSafeExternalUrl(
      `https://maps.google.com/?q=${contact.lat.toFixed(5)},${contact.lng.toFixed(5)}`
    );
    if (!url) return;
    const link = document.createElement('a');
    link.href = url;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleSelectCategory = (catId: EmergencyCategoryId) => {
    setSelectedCategory(catId);
    const meta = EMERGENCY_CATEGORY_META.find((m) => m.id === catId);
    if (meta) {
      speakGuidance(
        isBengali
          ? `${meta.labelBn} যোগাযোগ তালিকা দেখানো হচ্ছে।`
          : `Showing ${meta.labelEn} contacts.`
      );
    }
    // Smooth scroll only to category results (never auto-dials)
    contactsSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const handleCopyLocation = () => {
    const msg = buildEmergencyShareMessage({
      locality: activeCoords?.label || 'Jalpaiguri District, West Bengal',
      lat: activeCoords?.lat,
      lng: activeCoords?.lng,
      includeCoordinates: includeCoordsInShare && Boolean(activeCoords)
    });
    void copyToClipboard(
      msg,
      isBengali ? 'অবস্থানের বার্তা কপি হয়েছে।' : 'Location message copied to clipboard.'
    );
  };

  const handleShareLocation = () => {
    const msg = buildEmergencyShareMessage({
      locality: activeCoords?.label || 'Jalpaiguri District, West Bengal',
      lat: activeCoords?.lat,
      lng: activeCoords?.lng,
      includeCoordinates: includeCoordsInShare && Boolean(activeCoords)
    });
    const mode = shareEmergencyTextNativeOrWeb('My Current Location (MYJPG)', msg);
    if (mode === 'clipboard_needed') {
      void copyToClipboard(
        msg,
        isBengali
          ? 'শেয়ার শিট নেই — বার্তা কপি হয়েছে।'
          : 'Share sheet unavailable — message copied.'
      );
    }
  };

  const handleQuickExit = () => {
    try {
      window.location.replace('https://www.google.com');
    } catch {
      navigate('home');
    }
  };

  const selectedCategoryMeta =
    selectedCategory === 'all'
      ? null
      : EMERGENCY_CATEGORY_META.find((m) => m.id === selectedCategory) || null;

  return (
    <div className="min-h-full bg-[#F0F6FC] dark:bg-[#09182A] text-slate-900 dark:text-[#F8FAFC] flex flex-col pb-12 transition-colors">
      {/* Sticky MYJPG Blue Header */}
      <header className="sticky top-0 z-30 bg-white/95 dark:bg-[#09182A]/95 backdrop-blur-md border-b border-sky-200/80 dark:border-sky-400/20 px-4 py-2.5 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={goBack}
            className="min-h-[44px] min-w-[44px] rounded-full hover:bg-sky-100 dark:hover:bg-[#153C5B] flex items-center justify-center cursor-pointer shrink-0"
            aria-label={isBengali ? 'পিছনে যান' : 'Go back'}
          >
            <ArrowLeft className="w-5 h-5 text-slate-900 dark:text-[#F8FAFC]" />
          </button>
          <JPGLogo size="sm" />
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleToggleVoice}
            aria-pressed={voiceEnabled}
            aria-label={voiceEnabled ? 'Disable voice guidance' : 'Enable voice guidance'}
            className={`min-h-[40px] px-2.5 rounded-full border text-xs font-bold inline-flex items-center gap-1 cursor-pointer transition-colors ${
              voiceEnabled
                ? 'bg-[#0284D6] text-white border-[#0284D6]'
                : 'bg-sky-50 dark:bg-[#102B44] text-sky-800 dark:text-[#7DD3FC] border-sky-200 dark:border-sky-400/25'
            }`}
          >
            {voiceEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
            <span className="hidden sm:inline">{isBengali ? 'ভয়েস' : 'Voice'}</span>
          </button>

          <button
            type="button"
            onClick={toggleLanguage}
            aria-label={isBengali ? 'Switch to English' : 'Switch to Bengali'}
            title={isBengali ? 'Switch to English' : 'Switch to Bengali'}
            className="w-[56px] min-h-[44px] rounded-full bg-sky-50 dark:bg-[#102B44] border border-sky-200 dark:border-sky-400/25 text-xs font-extrabold text-sky-900 dark:text-[#F8FAFC] flex items-center justify-center cursor-pointer shrink-0 whitespace-nowrap active:scale-[0.94] transition-transform duration-150"
          >
            {isBengali ? 'EN' : 'বাংলা'}
          </button>
        </div>
      </header>

      {/* Lightweight Toast Notification */}
      {toastMessage && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-5 left-1/2 -translate-x-1/2 z-50 max-w-[92vw] px-4 py-2.5 rounded-xl bg-[#0284D6] text-white text-xs font-bold shadow-lg"
        >
          {toastMessage}
        </div>
      )}

      <main className="w-full max-w-2xl mx-auto px-4 pt-4 space-y-5 flex-1">
        {/* Offline / Snapshot Freshness Strip */}
        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-semibold text-slate-600 dark:text-[#B3C9DD]">
          <div className="inline-flex items-center gap-1.5">
            <ShieldCheck className="w-3.5 h-3.5 text-[#0284D6] dark:text-[#22D3EE]" />
            <span>
              {isBengali
                ? `ডিরেক্টরি যাচাই: ${snapshot.lastCheckedAt}`
                : `Directory checked: ${snapshot.lastCheckedAt}`}
            </span>
          </div>
          {!isOnline ? (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-100 text-amber-900 dark:bg-amber-500/20 dark:text-amber-200 border border-amber-300/60">
              <WifiOff className="w-3 h-3" />
              <span>{isBengali ? 'অফলাইন স্ন্যাপশট সক্রিয়' : 'Offline snapshot active'}</span>
            </span>
          ) : (
            <span className="text-sky-700 dark:text-[#7DD3FC]">
              {snapshot.sourceMode === 'live'
                ? isBengali
                  ? 'লাইভ আপডেটেড'
                  : 'Live synced'
                : isBengali
                  ? 'অফলাইন-সুরক্ষিত কপি'
                  : 'Offline-ready copy'}
            </span>
          )}
        </div>

        {/* 1. Primary Compact Emergency Assistance Card */}
        <section
          aria-labelledby="emergency-hero-title"
          className="rounded-3xl bg-white dark:bg-[#102B44] border border-sky-200 dark:border-sky-400/25 p-5 shadow-sm space-y-4"
        >
          <div className="space-y-1">
            <h1
              id="emergency-hero-title"
              className="text-xl sm:text-2xl font-black tracking-tight text-slate-900 dark:text-[#F8FAFC]"
            >
              {isBengali ? 'জরুরি সাহায্য' : 'Emergency Assistance'}
            </h1>
            <p className="text-xs font-bold text-[#0284D6] dark:text-[#7DD3FC]">
              {isBengali ? 'Emergency Assistance · জলপাইগুড়ি জেলা' : 'জরুরি সাহায্য · Jalpaiguri District'}
            </p>
            <p className="text-xs sm:text-sm text-slate-600 dark:text-[#B3C9DD] leading-relaxed pt-1">
              {isBengali
                ? 'পুলিশ, দমকল ও চিকিৎসা জরুরি সহায়তার জন্য সরাসরি ১১২-এ কল করুন। ইন্টারনেট বা লগইন ছাড়াই কাজ করে।'
                : 'Unified Police, Fire, and Medical response (ERSS). Works offline, signed out, and without GPS.'}
            </p>
          </div>

          <button
            type="button"
            onClick={handleCall112Immediate}
            className="w-full min-h-[56px] rounded-2xl bg-red-600 hover:bg-red-700 active:bg-red-800 text-white font-black text-lg tracking-wide flex items-center justify-center gap-2.5 shadow-sm cursor-pointer transition-colors"
            aria-label="Call 112 unified emergency number for Police, Fire, and Medical response"
          >
            <Phone className="w-5 h-5" />
            <span>{isBengali ? 'কল 112 (জরুরি)' : 'Call 112'}</span>
          </button>

          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => navigate('safety-sos')}
              className="min-h-[44px] px-3 rounded-xl bg-sky-50 hover:bg-sky-100 dark:bg-[#153C5B] dark:hover:bg-[#1C4D73] border border-sky-200 dark:border-sky-400/25 text-xs font-bold text-sky-900 dark:text-[#F8FAFC] flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <ShieldAlert className="w-4 h-4 text-[#0284D6] dark:text-[#22D3EE] shrink-0" />
              <span className="truncate">{isBengali ? 'ব্যক্তিগত SOS' : 'Personal Safety SOS'}</span>
            </button>
            <button
              type="button"
              onClick={() => navigate('sexual-violence-support')}
              className="min-h-[44px] px-3 rounded-xl bg-sky-50 hover:bg-sky-100 dark:bg-[#153C5B] dark:hover:bg-[#1C4D73] border border-sky-200 dark:border-sky-400/25 text-xs font-bold text-sky-900 dark:text-[#F8FAFC] flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Lock className="w-4 h-4 text-[#0284D6] dark:text-[#7DD3FC] shrink-0" />
              <span className="truncate">{isBengali ? 'গোপনীয় সহায়তা' : 'Support & Safety'}</span>
            </button>
          </div>
        </section>

        {/* 2. Compact 3x3 Category Grid (never auto-dials) */}
        <section aria-label={isBengali ? 'জরুরি বিভাগ' : 'Emergency service categories'} className="space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-extrabold uppercase tracking-wider text-slate-700 dark:text-[#7DD3FC]">
              {isBengali ? 'বিভাগ নির্বাচন করুন' : 'Service Categories'}
            </h2>
            {selectedCategory !== 'all' && (
              <button
                type="button"
                onClick={() => setSelectedCategory('all')}
                className="text-xs font-bold text-[#0284D6] dark:text-[#22D3EE] hover:underline cursor-pointer min-h-[36px]"
              >
                {isBengali ? 'সব দেখুন' : 'Show all'}
              </button>
            )}
          </div>

          <div className="grid grid-cols-3 gap-2.5">
            {EMERGENCY_CATEGORY_META.map((cat) => {
              const isSelected = selectedCategory === cat.id;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => handleSelectCategory(cat.id)}
                  aria-pressed={isSelected}
                  className={`min-h-[84px] rounded-2xl p-2.5 border flex flex-col items-center justify-center text-center gap-1.5 cursor-pointer transition-colors ${
                    isSelected
                      ? 'bg-[#0284D6] text-white border-[#0284D6] shadow-sm'
                      : 'bg-white hover:bg-sky-50 dark:bg-[#102B44] dark:hover:bg-[#153C5B] border-sky-200/80 dark:border-sky-400/20 text-slate-900 dark:text-[#F8FAFC]'
                  }`}
                >
                  <span
                    className={`w-9 h-9 rounded-xl flex items-center justify-center border ${
                      isSelected
                        ? 'bg-white/15 border-white/25 text-white'
                        : `${cat.iconBgLight} ${cat.iconBgDark} ${cat.accentClass}`
                    }`}
                  >
                    {CATEGORY_ICONS[cat.id]}
                  </span>
                  <span className="text-[11px] font-extrabold leading-tight">
                    {isBengali ? cat.labelBn : cat.labelEn}
                  </span>
                  <span
                    className={`text-[10px] font-semibold leading-none ${
                      isSelected ? 'text-sky-100' : 'text-slate-500 dark:text-[#B3C9DD]'
                    }`}
                  >
                    {isBengali ? cat.labelEn : cat.labelBn}
                  </span>
                </button>
              );
            })}
          </div>
        </section>

        {/* 3. Universal / National & State Helplines (strictly separated from local stations) */}
        <section aria-labelledby="universal-helplines-title" className="space-y-2.5">
          <div>
            <h2
              id="universal-helplines-title"
              className="text-sm font-extrabold uppercase tracking-wider text-slate-700 dark:text-[#7DD3FC]"
            >
              {isBengali ? 'সার্বজনীন জরুরি হেল্পলাইন' : 'Universal Helplines'}
            </h2>
            <p className="text-xs text-slate-600 dark:text-[#B3C9DD]">
              {isBengali
                ? 'জাতীয় ও রাজ্য স্তরের শর্ট-কোড নম্বর (স্থানীয় থানার নম্বর নিচে আলাদাভাবে দেওয়া আছে)।'
                : 'National and state short-code helplines (kept separate from direct Jalpaiguri station lines).'}
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {universalHelplines.map((item) => (
              <div
                key={item.id}
                className="rounded-2xl bg-white dark:bg-[#102B44] border border-sky-200/80 dark:border-sky-400/20 p-3 flex items-center justify-between gap-2.5"
              >
                <div className="min-w-0">
                  <p className="text-xs font-extrabold text-slate-900 dark:text-[#F8FAFC] leading-snug break-words">
                    {isBengali && item.nameBn ? item.nameBn : item.name}
                  </p>
                  <p className="text-[11px] text-slate-600 dark:text-[#B3C9DD] leading-snug truncate">
                    {isBengali && item.phonePurposeBn ? item.phonePurposeBn : item.phonePurpose}
                  </p>
                  <p className="text-lg font-black text-[#0284D6] dark:text-[#7DD3FC] tabular-nums select-text mt-0.5">
                    {item.phone}
                  </p>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() =>
                      void copyToClipboard(
                        item.phone,
                        isBengali ? `${item.phone} কপি হয়েছে` : `Copied ${item.phone}`
                      )
                    }
                    className="min-h-[44px] min-w-[44px] rounded-xl bg-sky-50 dark:bg-[#153C5B] border border-sky-200 dark:border-sky-400/25 text-sky-800 dark:text-[#7DD3FC] flex items-center justify-center cursor-pointer"
                    aria-label={`Copy helpline ${item.phone}`}
                  >
                    <Copy className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (item.phone === '112') {
                        handleCall112Immediate();
                      } else {
                        setPendingDial({
                          phone: item.phone,
                          label: item.name,
                          alternatives: item.alternativePhones
                        });
                      }
                    }}
                    className={`min-h-[44px] px-3 rounded-xl text-xs font-extrabold text-white inline-flex items-center gap-1.5 cursor-pointer ${
                      item.phone === '112'
                        ? 'bg-red-600 hover:bg-red-700'
                        : 'bg-[#0284D6] hover:bg-[#0369A1]'
                    }`}
                    aria-label={`Call ${item.name} on ${item.phone}`}
                  >
                    <Phone className="w-3.5 h-3.5" />
                    <span>{isBengali ? `কল ${item.phone}` : `Call ${item.phone}`}</span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* 4. Closest Services + Manual Locality Fallback */}
        <section
          aria-labelledby="closest-services-title"
          className="rounded-2xl bg-white dark:bg-[#102B44] border border-sky-200/80 dark:border-sky-400/20 p-4 space-y-3"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2
                id="closest-services-title"
                className="text-sm font-extrabold text-slate-900 dark:text-[#F8FAFC] flex items-center gap-1.5"
              >
                <Navigation className="w-4 h-4 text-[#0284D6] dark:text-[#22D3EE]" />
                <span>{isBengali ? 'নিকটতম যাচাইকৃত সেবা' : 'Closest Verified Services'}</span>
              </h2>
              <p className="text-[11px] text-slate-600 dark:text-[#B3C9DD]">
                {isBengali
                  ? 'শুধুমাত্র যাচাইকৃত স্থানাঙ্ক থাকা সেবাগুলির সরাসরি দূরত্ব (straight-line) দেখানো হয়।'
                  : 'Straight-line distance shown only for services with verified coordinates (not driving distance).'}
              </p>
            </div>
            <button
              type="button"
              onClick={handleDetectGps}
              disabled={gpsStatus === 'locating'}
              className="min-h-[40px] px-3 rounded-xl bg-sky-100 hover:bg-sky-200/80 dark:bg-[#153C5B] dark:hover:bg-[#1C4D73] border border-sky-200 dark:border-sky-400/25 text-xs font-bold text-sky-900 dark:text-[#7DD3FC] inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
            >
              <Crosshair className="w-3.5 h-3.5" />
              <span>
                {gpsStatus === 'locating'
                  ? isBengali
                    ? 'খোঁজা হচ্ছে...'
                    : 'Locating...'
                  : isBengali
                    ? 'GPS অবস্থান নিন'
                    : 'Use GPS'}
              </span>
            </button>
          </div>

          <div className="space-y-2">
            <label
              htmlFor="emergency-manual-locality"
              className="block text-xs font-bold text-slate-700 dark:text-[#B3C9DD]"
            >
              {isBengali ? 'অথবা ম্যানুয়ালি এলাকা নির্বাচন করুন' : 'Or choose your locality manually'}
            </label>
            <select
              id="emergency-manual-locality"
              value={manualLocalityId}
              onChange={(e) => setManualLocalityId(e.target.value)}
              className="w-full min-h-[44px] px-3 rounded-xl border border-sky-200 dark:border-sky-400/30 bg-sky-50/50 dark:bg-[#09182A] text-sm text-slate-900 dark:text-[#F8FAFC]"
            >
              <option value="">
                {gpsCoords
                  ? isBengali
                    ? `GPS: ${gpsCoords.label}`
                    : `Using GPS: ${gpsCoords.label}`
                  : isBengali
                    ? 'জলপাইগুড়ি জেলা (সাধারণ তালিকা)'
                    : 'Jalpaiguri District (select locality for distance)'}
              </option>
              {JALPAIGURI_LOCALITIES.map((loc) => (
                <option key={loc.id} value={loc.id}>
                  {loc.name} ({loc.pincode})
                </option>
              ))}
            </select>
          </div>

          {gpsStatus === 'unavailable' && !activeCoords && (
            <p className="text-xs text-amber-800 dark:text-amber-200 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-500/30 rounded-xl p-2.5">
              {isBengali
                ? 'GPS বন্ধ বা উপলব্ধ নয়। আপনি উপরের তালিকা থেকে এলাকা বেছে নিতে পারেন অথবা সরাসরি ১১২-এ কল করতে পারেন।'
                : 'GPS permission was denied or timed out. Select a locality above or use the district directory below.'}
            </p>
          )}

          {closestVerifiedServices.length > 0 && (
            <div className="space-y-2 pt-1">
              {closestVerifiedServices.map(({ contact, distanceKm }) => (
                <div
                  key={`closest-${contact.id}`}
                  className="rounded-xl bg-sky-50/80 dark:bg-[#153C5B] border border-sky-200/70 dark:border-sky-400/20 p-3 flex flex-wrap items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-extrabold text-slate-900 dark:text-[#F8FAFC] break-words">
                      {isBengali && contact.nameBn ? contact.nameBn : contact.name}
                    </p>
                    <p className="text-[11px] font-semibold text-sky-800 dark:text-[#7DD3FC]">
                      {formatStraightLineDistance(distanceKm, isBengali)} ·{' '}
                      <span className="tabular-nums">{contact.phone}</span>
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      setPendingDial({
                        phone: contact.phone,
                        label: contact.name,
                        alternatives: contact.alternativePhones
                      })
                    }
                    className="min-h-[40px] px-3 rounded-xl bg-[#0284D6] hover:bg-[#0369A1] text-white text-xs font-extrabold inline-flex items-center gap-1 cursor-pointer shrink-0"
                  >
                    <Phone className="w-3.5 h-3.5" />
                    <span>{isBengali ? 'কল' : 'Call'}</span>
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* 5. Share Current Location Card (coordinate-free by default, voluntary only) */}
        <section
          aria-labelledby="share-location-title"
          className="rounded-2xl bg-white dark:bg-[#102B44] border border-sky-200/80 dark:border-sky-400/20 p-4 space-y-3"
        >
          <h2
            id="share-location-title"
            className="text-sm font-extrabold text-slate-900 dark:text-[#F8FAFC] flex items-center gap-1.5"
          >
            <MapPin className="w-4 h-4 text-[#0284D6] dark:text-[#22D3EE]" />
            <span>{isBengali ? 'বর্তমান অবস্থান শেয়ার করুন' : 'Share Current Location'}</span>
          </h2>

          <div className="rounded-xl bg-sky-50/80 dark:bg-[#153C5B] border border-sky-200/70 dark:border-sky-400/20 p-3 text-xs text-slate-800 dark:text-[#F8FAFC]">
            <p className="font-bold">
              {activeCoords ? activeCoords.label : isBengali ? 'জলপাইগুড়ি জেলা, পশ্চিমবঙ্গ' : 'Jalpaiguri District, West Bengal'}
            </p>
            <p className="text-[11px] text-slate-600 dark:text-[#B3C9DD] mt-0.5">
              {includeCoordsInShare && activeCoords
                ? `${activeCoords.lat.toFixed(5)}, ${activeCoords.lng.toFixed(5)}`
                : isBengali
                  ? 'ডিফল্টভাবে স্থানাঙ্ক (GPS সংখ্যা) লুকানো থাকে।'
                  : 'Coordinates are hidden by default until you opt in below.'}
            </p>
          </div>

          <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-[#B3C9DD] cursor-pointer min-h-[36px]">
            <input
              type="checkbox"
              checked={includeCoordsInShare}
              disabled={!activeCoords}
              onChange={(e) => setIncludeCoordsInShare(e.target.checked)}
              className="w-4 h-4 accent-[#0284D6]"
            />
            <span>
              {isBengali
                ? 'শেয়ার করা বার্তায় GPS স্থানাঙ্ক ও ম্যাপ লিংক যুক্ত করুন'
                : 'Include GPS coordinates & map link in shared message'}
            </span>
          </label>

          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={handleCopyLocation}
              className="min-h-[46px] rounded-xl bg-sky-100 hover:bg-sky-200/80 dark:bg-[#153C5B] dark:hover:bg-[#1C4D73] border border-sky-200 dark:border-sky-400/25 text-xs font-bold text-sky-900 dark:text-[#F8FAFC] inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Copy className="w-4 h-4" />
              <span>{isBengali ? 'অবস্থান কপি' : 'Copy Location'}</span>
            </button>
            <button
              type="button"
              onClick={handleShareLocation}
              className="min-h-[46px] rounded-xl bg-[#0284D6] hover:bg-[#0369A1] text-white text-xs font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Share2 className="w-4 h-4" />
              <span>{isBengali ? 'শেয়ার করুন' : 'Share Location'}</span>
            </button>
          </div>

          <p className="text-[11px] text-slate-600 dark:text-[#B3C9DD] leading-snug">
            {isBengali
              ? 'দ্রষ্টব্য: অবস্থান শেয়ার করলে জরুরি পরিষেবা স্বয়ংক্রিয়ভাবে পাঠানো হয় না। তাৎক্ষণিক সাহায্যের জন্য ১১২-এ কল করুন।'
              : 'Disclaimer: Sharing your location does not dispatch emergency services. Call 112 directly for urgent assistance.'}
          </p>
        </section>

        {/* 6. Local Verified Stations, Fire, Hospitals, Disaster & Civic Contacts */}
        <section ref={contactsSectionRef} aria-labelledby="local-contacts-title" className="space-y-3 pt-1">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2
                id="local-contacts-title"
                className="text-sm font-extrabold uppercase tracking-wider text-slate-700 dark:text-[#7DD3FC]"
              >
                {selectedCategoryMeta
                  ? isBengali
                    ? `${selectedCategoryMeta.labelBn} (${filteredLocalContacts.length})`
                    : `${selectedCategoryMeta.labelEn} (${filteredLocalContacts.length})`
                  : isBengali
                    ? `জলপাইগুড়ি স্থানীয় যোগাযোগ (${filteredLocalContacts.length})`
                    : `Local Jalpaiguri Directory (${filteredLocalContacts.length})`}
              </h2>
              <p className="text-xs text-slate-600 dark:text-[#B3C9DD]">
                {isBengali
                  ? 'সরকারি ওয়েবসাইট থেকে যাচাইকৃত থানা, দমকল, হাসপাতাল, EOC ও পুরসভা নম্বর।'
                  : 'Directly published district police stations, fire stations, hospitals, EOC & municipality contacts.'}
              </p>
            </div>
            {selectedCategory !== 'all' && (
              <button
                type="button"
                onClick={() => setSelectedCategory('all')}
                className="text-xs font-bold px-2.5 py-1 rounded-lg bg-sky-100 dark:bg-[#153C5B] text-[#0284D6] dark:text-[#7DD3FC] cursor-pointer"
              >
                {isBengali ? 'ফিল্টার সরান' : 'Clear filter'}
              </button>
            )}
          </div>

          {/* Local Directory Search */}
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 dark:text-[#7DD3FC] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={
                isBengali
                  ? 'থানা, হাসপাতাল, দমকল বা এলাকা খুঁজুন...'
                  : 'Search station, hospital, fire, area or phone...'
              }
              aria-label="Search emergency contacts"
              className="w-full min-h-[46px] pl-10 pr-4 rounded-xl bg-white dark:bg-[#102B44] border border-sky-200 dark:border-sky-400/25 text-sm text-slate-900 dark:text-[#F8FAFC] placeholder:text-slate-400 dark:placeholder:text-[#B3C9DD]/60"
            />
          </div>

          {filteredLocalContacts.length === 0 ? (
            <div className="rounded-2xl bg-white dark:bg-[#102B44] border border-sky-200/80 dark:border-sky-400/20 p-5 text-center space-y-2">
              <p className="text-sm font-bold text-slate-800 dark:text-[#F8FAFC]">
                {isBengali
                  ? 'এই বিভাগে কোনো স্থানীয় অফিস তালিকাভুক্ত নেই।'
                  : 'No separate local station record matches this filter.'}
              </p>
              <p className="text-xs text-slate-600 dark:text-[#B3C9DD]">
                {isBengali
                  ? 'উপরের সার্বজনীন হেল্পলাইন দেখুন অথবা ফিল্টার সরিয়ে সব স্থানীয় যোগাযোগ দেখুন।'
                  : 'Check the Universal Helplines above or clear your filter to browse all local contacts.'}
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {filteredLocalContacts.map(({ contact, distanceKm }) => (
                <EmergencyContactCard
                  key={contact.id}
                  contact={contact}
                  isBengali={isBengali}
                  distanceKm={distanceKm}
                  onDialRequest={(phone, label, alternatives) =>
                    setPendingDial({ phone, label, alternatives })
                  }
                  onCopy={(text, label) => void copyToClipboard(text, label)}
                  onReportIssue={(c) => setReportingContact(c)}
                  onDirections={handleDirections}
                />
              ))}
            </div>
          )}
        </section>

        {/* 7. Special Assistance Directory (9 compact expandable sections) */}
        <section aria-labelledby="special-assistance-title" className="space-y-2.5 pt-2">
          <div>
            <h2
              id="special-assistance-title"
              className="text-sm font-extrabold uppercase tracking-wider text-slate-700 dark:text-[#7DD3FC]"
            >
              {isBengali ? 'বিশেষ সহায়তা ডিরেক্টরি' : 'Special Assistance Directory'}
            </h2>
            <p className="text-xs text-slate-600 dark:text-[#B3C9DD]">
              {isBengali
                ? 'নারী ও শিশু সুরক্ষা, সাইবার প্রতারণা, প্রবীণ নাগরিক, দুর্যোগ ও বিদ্যুৎ সংক্রান্ত সহায়তা।'
                : 'Quick expandable guides for specialized emergencies, fraud, utilities, and safety.'}
            </p>
          </div>

          <div className="space-y-2">
            {EMERGENCY_SPECIAL_SECTIONS.map((sec) => {
              const isOpen = expandedSpecialId === sec.id;
              const safePortalUrl = buildSafeExternalUrl(sec.portalUrl);
              return (
                <div
                  key={sec.id}
                  className="rounded-2xl bg-white dark:bg-[#102B44] border border-sky-200/80 dark:border-sky-400/20 overflow-hidden"
                >
                  <button
                    type="button"
                    onClick={() => setExpandedSpecialId(isOpen ? null : sec.id)}
                    aria-expanded={isOpen}
                    className="w-full min-h-[52px] px-4 py-3 flex items-center justify-between gap-2 text-left cursor-pointer hover:bg-sky-50/70 dark:hover:bg-[#153C5B]/60"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-extrabold text-slate-900 dark:text-[#F8FAFC] break-words">
                        {isBengali ? sec.titleBn : sec.title}
                      </p>
                      <p className="text-[11px] font-semibold text-sky-700 dark:text-[#7DD3FC]">
                        {isBengali ? sec.title : sec.titleBn}
                      </p>
                    </div>
                    {isOpen ? (
                      <ChevronUp className="w-4 h-4 shrink-0 text-slate-500 dark:text-[#7DD3FC]" />
                    ) : (
                      <ChevronDown className="w-4 h-4 shrink-0 text-slate-500 dark:text-[#7DD3FC]" />
                    )}
                  </button>

                  {isOpen && (
                    <div className="px-4 pb-4 pt-1 border-t border-slate-100 dark:border-sky-400/15 space-y-3 text-xs text-slate-700 dark:text-[#B3C9DD]">
                      <p className="leading-relaxed">
                        {isBengali ? sec.summaryBn : sec.summary}
                      </p>

                      {(sec.safetyNote || sec.safetyNoteBn) && (
                        <p className="rounded-xl bg-sky-50 dark:bg-[#153C5B] border border-sky-200 dark:border-sky-400/20 p-2.5 text-[11px] font-semibold text-sky-900 dark:text-[#F8FAFC]">
                          {isBengali && sec.safetyNoteBn ? sec.safetyNoteBn : sec.safetyNote}
                        </p>
                      )}

                      <div className="space-y-2">
                        {sec.helplines.map((h) => (
                          <div
                            key={`${sec.id}-${h.number}`}
                            className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-50 dark:bg-[#0D2236] border border-slate-200 dark:border-sky-400/15 p-2.5"
                          >
                            <div>
                              <p className="font-bold text-slate-900 dark:text-[#F8FAFC]">
                                {isBengali ? h.labelBn : h.label}
                              </p>
                              <p className="text-sm font-black text-[#0284D6] dark:text-[#7DD3FC] tabular-nums">
                                {h.number}
                              </p>
                            </div>
                            <button
                              type="button"
                              onClick={() =>
                                setPendingDial({ phone: h.number, label: h.label })
                              }
                              className={`min-h-[40px] px-3 rounded-lg text-xs font-extrabold text-white inline-flex items-center gap-1 cursor-pointer ${
                                h.number === '112'
                                  ? 'bg-red-600 hover:bg-red-700'
                                  : 'bg-[#0284D6] hover:bg-[#0369A1]'
                              }`}
                            >
                              <Phone className="w-3.5 h-3.5" />
                              <span>{isBengali ? 'কল' : 'Call'}</span>
                            </button>
                          </div>
                        ))}
                      </div>

                      <div className="flex flex-wrap gap-2 pt-1">
                        {safePortalUrl && (
                          <a
                            href={safePortalUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="min-h-[40px] px-3 rounded-xl bg-sky-100 hover:bg-sky-200/80 dark:bg-[#153C5B] text-[#0284D6] dark:text-[#7DD3FC] font-bold inline-flex items-center gap-1.5"
                          >
                            <span>{sec.portalLabel || 'Official Portal'}</span>
                            <ExternalLink className="w-3.5 h-3.5" />
                          </a>
                        )}

                        {sec.navigateView && (
                          <button
                            type="button"
                            onClick={() => navigate(sec.navigateView as any)}
                            className="min-h-[40px] px-3 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-[#153C5B] text-slate-900 dark:text-[#F8FAFC] font-bold cursor-pointer"
                          >
                            {isBengali ? 'বিস্তারিত দেখুন' : 'Open full page'}
                          </button>
                        )}

                        {sec.discreet && (
                          <button
                            type="button"
                            onClick={handleQuickExit}
                            className="min-h-[40px] px-3 rounded-xl bg-slate-800 hover:bg-slate-900 text-white font-bold inline-flex items-center gap-1.5 cursor-pointer"
                          >
                            <LogOut className="w-3.5 h-3.5" />
                            <span>{isBengali ? 'দ্রুত বের হন' : 'Quick Exit'}</span>
                          </button>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>

        {/* 8. Official Online Portals */}
        <section aria-labelledby="official-portals-title" className="space-y-2.5 pt-2">
          <div>
            <h2
              id="official-portals-title"
              className="text-sm font-extrabold uppercase tracking-wider text-slate-700 dark:text-[#7DD3FC]"
            >
              {isBengali ? 'সরকারি অনলাইন পোর্টাল' : 'Official Online Portals'}
            </h2>
            <p className="text-[11px] font-semibold text-amber-800 dark:text-amber-200 bg-amber-50 dark:bg-amber-950/35 border border-amber-200 dark:border-amber-500/30 rounded-xl p-2.5 mt-1.5 flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>
                {isBengali
                  ? 'কখনোই MYJPG বা অচেনা কোনো লিংকে ব্যাংক পাসওয়ার্ড, পিন বা OTP দেবেন না। শুধুমাত্র নিচের সরকারি HTTPS পোর্টাল ব্যবহার করুন।'
                  : 'Never enter banking passwords, PINs, or OTPs inside MYJPG. Only submit sensitive reports directly on official government HTTPS portals.'}
              </span>
            </p>
          </div>

          <div className="space-y-2.5">
            {EMERGENCY_OFFICIAL_PORTALS.map((portal) => {
              const safeUrl = buildSafeExternalUrl(portal.url);
              if (!safeUrl) return null;
              return (
                <a
                  key={portal.id}
                  href={safeUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="block rounded-2xl bg-white dark:bg-[#102B44] hover:bg-sky-50/70 dark:hover:bg-[#153C5B] border border-sky-200/80 dark:border-sky-400/20 p-4 space-y-1 transition-colors"
                >
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="text-sm font-extrabold text-slate-900 dark:text-[#F8FAFC] leading-snug">
                      {isBengali ? portal.titleBn : portal.title}
                    </h3>
                    <ExternalLink className="w-4 h-4 shrink-0 text-[#0284D6] dark:text-[#7DD3FC] mt-0.5" />
                  </div>
                  <p className="text-xs text-slate-600 dark:text-[#B3C9DD] leading-relaxed">
                    {isBengali ? portal.descriptionBn : portal.description}
                  </p>
                  <p className="text-[11px] font-bold text-[#0284D6] dark:text-[#22D3EE] pt-0.5">
                    {portal.displayUrl} · {portal.authority}
                  </p>
                </a>
              );
            })}
          </div>
        </section>

        {/* Honest Transparency Footer */}
        <footer className="rounded-2xl bg-sky-100/70 dark:bg-[#102B44]/80 border border-sky-200/80 dark:border-sky-400/15 p-4 text-[11px] text-slate-700 dark:text-[#B3C9DD] space-y-1 leading-relaxed">
          <p className="font-bold text-slate-900 dark:text-[#F8FAFC]">
            {isBengali ? 'তথ্যের উৎস ও সীমাবদ্ধতা' : 'Data Source Transparency'}
          </p>
          <p>
            {isBengali
              ? 'এই ডিরেক্টরির নম্বরগুলো সরকারি ওয়েবসাইট (jalpaiguri.gov.in, jalpaiguripolice.wb.gov.in, jgmch.edu.in, 112.gov.in, cybercrime.gov.in, wbsedcl.in) থেকে সংগৃহীত। "সরকারিভাবে প্রকাশিত" মানে নম্বরটি সরকারি পোর্টালে তালিকাভুক্ত — লাইনের তাৎক্ষণিক সাড়া দেওয়ার নিশ্চয়তা নয়। তাৎক্ষণিক বিপদে ১১২-এ কল করুন।'
              : 'Contacts are compiled from official public portals (jalpaiguri.gov.in, jalpaiguripolice.wb.gov.in, jgmch.edu.in, 112.gov.in, cybercrime.gov.in, wbsedcl.in). "Officially published" confirms the listing source, not live phone pickup. In urgent danger, dial 112.'}
          </p>
        </footer>
      </main>

      {/* Safe In-UI Dial Confirmation Modal (zero window.confirm/alert) */}
      {pendingDial && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label={`Confirm call to ${pendingDial.label}`}
          onClick={() => setPendingDial(null)}
        >
          <div
            className="w-full max-w-sm rounded-2xl bg-white dark:bg-[#102B44] border border-sky-200 dark:border-sky-400/25 p-5 shadow-2xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-wider text-[#0284D6] dark:text-[#7DD3FC]">
                  {isBengali ? 'ডায়াল নিশ্চিত করুন' : 'Open Phone Dialer'}
                </p>
                <h3 className="text-base font-extrabold text-slate-900 dark:text-[#F8FAFC] mt-0.5 break-words">
                  {pendingDial.label}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setPendingDial(null)}
                aria-label="Close"
                className="w-10 h-10 rounded-full bg-slate-100 dark:bg-[#153C5B] text-slate-700 dark:text-[#F8FAFC] flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="rounded-xl bg-sky-50 dark:bg-[#153C5B] border border-sky-200 dark:border-sky-400/20 p-3 flex items-center justify-between gap-2">
              <span className="text-2xl font-black text-slate-900 dark:text-[#F8FAFC] tabular-nums select-text">
                {pendingDial.phone}
              </span>
              <button
                type="button"
                onClick={() =>
                  void copyToClipboard(
                    pendingDial.phone,
                    isBengali ? 'নম্বর কপি হয়েছে' : 'Number copied'
                  )
                }
                className="min-h-[40px] px-2.5 rounded-lg bg-white dark:bg-[#102B44] border border-sky-200 dark:border-sky-400/25 text-xs font-bold text-[#0284D6] dark:text-[#7DD3FC] inline-flex items-center gap-1 cursor-pointer"
              >
                <Check className="w-3.5 h-3.5 hidden" />
                <Copy className="w-3.5 h-3.5" />
                <span>{isBengali ? 'কপি' : 'Copy'}</span>
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setPendingDial(null)}
                className="min-h-[48px] rounded-xl bg-slate-100 dark:bg-[#153C5B] text-slate-800 dark:text-[#F8FAFC] text-xs font-bold cursor-pointer"
              >
                {isBengali ? 'বাতিল' : 'Cancel'}
              </button>
              <button
                type="button"
                onClick={() => {
                  const target = pendingDial.phone;
                  setPendingDial(null);
                  const res = launchEmergencyDialer(target);
                  if (!res.ok) {
                    void copyToClipboard(
                      target,
                      isBengali ? 'নম্বর কপি হয়েছে — ডায়ালারে বসান।' : 'Dialer unavailable — number copied.'
                    );
                  }
                }}
                className={`min-h-[48px] rounded-xl text-white text-xs font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer ${
                  pendingDial.phone === '112'
                    ? 'bg-red-600 hover:bg-red-700'
                    : 'bg-[#0284D6] hover:bg-[#0369A1]'
                }`}
              >
                <Phone className="w-4 h-4" />
                <span>{isBengali ? `ডায়াল ${pendingDial.phone}` : `Dial ${pendingDial.phone}`}</span>
              </button>
            </div>

            {pendingDial.alternatives && pendingDial.alternatives.length > 0 && (
              <div className="pt-2 border-t border-slate-100 dark:border-sky-400/15 space-y-1.5">
                <p className="text-[11px] font-bold text-slate-600 dark:text-[#B3C9DD]">
                  {isBengali ? 'বিকল্প নম্বর:' : 'Alternative numbers if unanswered:'}
                </p>
                {pendingDial.alternatives.slice(0, 3).map((alt) => (
                  <button
                    key={`modal-alt-${alt.number}`}
                    type="button"
                    onClick={() =>
                      setPendingDial({ phone: alt.number, label: `${pendingDial.label} — ${alt.label}` })
                    }
                    className="w-full min-h-[38px] px-2.5 rounded-lg bg-slate-50 dark:bg-[#0D2236] border border-slate-200 dark:border-sky-400/15 flex items-center justify-between text-xs cursor-pointer"
                  >
                    <span className="text-slate-700 dark:text-[#B3C9DD] truncate">
                      {isBengali && alt.labelBn ? alt.labelBn : alt.label}
                    </span>
                    <span className="font-black text-[#0284D6] dark:text-[#7DD3FC] tabular-nums shrink-0 ml-2">
                      {alt.number}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Citizen Issue Report Modal */}
      {reportingContact && (
        <EmergencyIssueModal
          contact={reportingContact}
          isBengali={isBengali}
          onClose={() => setReportingContact(null)}
          onSubmitted={(msg) => showToast(msg)}
        />
      )}
    </div>
  );
};
