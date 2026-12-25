import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bell,
  Bookmark,
  Briefcase,
  Camera,
  ChevronRight,
  Droplet,
  Edit3,
  FileSpreadsheet,
  FileText,
  Globe,
  Heart,
  HelpCircle,
  Info,
  Landmark,
  LayoutDashboard,
  Loader2,
  LogIn,
  LogOut,
  MapPin,
  MessageSquare,
  Monitor,
  Moon,
  PackageSearch,
  Radio,
  RefreshCw,
  Settings,
  ShieldAlert,
  Sparkles,
  Store,
  Sun,
  Wrench
} from 'lucide-react';
import { collection, doc, getDoc, getDocs, limit, query, where } from '../../lib/firestore';
import { db, isFirebaseConfigured } from '../../lib/firebase';
import { useAuth } from '../../context/AuthContext';
import { useNav } from '../../context/NavigationContext';
import { useApp } from '../../context/AppContext';
import { useTheme, ThemeMode } from '../../context/ThemeContext';
import { useLanguage } from '../../context/LanguageContext';
import { useAdminGuard } from '../../hooks/useAdminGuard';
import { DeveloperAccess } from '../common/DeveloperAccess';
import {
  deleteProfileAvatarFromStorage,
  uploadProfileAvatar
} from '../../utils/profileAvatar';
import {
  EditProfileSheet,
  HelpdeskSheet,
  InfoDocumentSheet,
  InfoSheetKind,
  SavedItemsSheet,
  SignOutConfirmSheet
} from '../profile/ProfileSheets';
import { DISCOVER_UPDATED_EVENT, smartDiscoverService } from '../../services/smartDiscoverService';
import { requestPermissionAndRegister } from '../../services/pushNotificationService';
import { DiscoverUserProfile } from '../../types/discover';

interface ActivityCounts {
  applications: number | null;
  savedJobs: number;
  savedSchemes: number;
  savedHealthcare: number;
  lostFoundReports: number | null;
  loading: boolean;
}

interface UserRolesDetected {
  hasWorker: boolean;
  hasShop: boolean;
  hasEmployer: boolean;
}

export const ProfileView: React.FC = () => {
  const { user, firebaseUser, logout, updateProfile } = useAuth();
  const { navigate } = useNav();
  const { civicReports, lostFound, savedItemIds } = useApp();
  const { language, setLanguage, isBengali, tLocality, formatNumber } = useLanguage();
  const { themeMode, isDarkMode, toggleTheme, setThemeMode } = useTheme();
  const { isAdmin } = useAdminGuard();

  const preferencesRef = useRef<HTMLElement | null>(null);
  const avatarInputRef = useRef<HTMLInputElement | null>(null);

  const [isEditOpen, setIsEditOpen] = useState(false);
  const [isSavedOpen, setIsSavedOpen] = useState(false);
  const [isHelpdeskOpen, setIsHelpdeskOpen] = useState(false);
  const [infoSheet, setInfoSheet] = useState<InfoSheetKind>(null);
  const [isSignOutOpen, setIsSignOutOpen] = useState(false);
  const [isSigningOut, setIsSigningOut] = useState(false);
  const [avatarBusy, setAvatarBusy] = useState(false);
  const [avatarError, setAvatarError] = useState<string | null>(null);
  const [prefMessage, setPrefMessage] = useState<string | null>(null);
  const [showDevTools, setShowDevTools] = useState(false);

  const [cityPulseAlerts, setCityPulseAlerts] = useState<boolean>(() => {
    if (typeof user?.cityPulseNotifications === 'boolean') return user.cityPulseNotifications;
    try {
      return localStorage.getItem('myjpg_city_pulse_notifications') !== 'false';
    } catch {
      return true;
    }
  });

  useEffect(() => {
    if (typeof user?.cityPulseNotifications === 'boolean') {
      setCityPulseAlerts(user.cityPulseNotifications);
    }
  }, [user?.cityPulseNotifications]);

  const [discoverProfile, setDiscoverProfile] = useState<DiscoverUserProfile>(() =>
    smartDiscoverService.getProfile()
  );

  useEffect(() => {
    const isMinorProfile = typeof user?.age === 'number' && user.age < 18;
    void smartDiscoverService
      .loadProfile(firebaseUser?.uid || null, { isMinorProfile })
      .then(setDiscoverProfile)
      .catch(() => {});
    const onUpdated = () => setDiscoverProfile(smartDiscoverService.getProfile());
    window.addEventListener(DISCOVER_UPDATED_EVENT, onUpdated);
    return () => window.removeEventListener(DISCOVER_UPDATED_EVENT, onUpdated);
  }, [firebaseUser?.uid, user?.age]);

  useEffect(() => {
    if (user?.themePreference && user.themePreference !== themeMode) {
      setThemeMode(user.themePreference);
    }
    // Sync only when an authenticated user profile loads from Firestore.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id, user?.themePreference]);

  const [activityCounts, setActivityCounts] = useState<ActivityCounts>({
    applications: null,
    savedJobs: 0,
    savedSchemes: 0,
    savedHealthcare: 0,
    lostFoundReports: null,
    loading: false
  });

  const [roles, setRoles] = useState<UserRolesDetected>({
    hasWorker: false,
    hasShop: false,
    hasEmployer: false
  });

  // Load real user-scoped counts and registered roles (no fabricated numbers).
  useEffect(() => {
    const uid = firebaseUser?.uid;
    if (!uid || !isFirebaseConfigured || !db) {
      setActivityCounts({
        applications: null,
        savedJobs: 0,
        savedSchemes: 0,
        savedHealthcare: 0,
        lostFoundReports: null,
        loading: false
      });
      setRoles({ hasWorker: false, hasShop: false, hasEmployer: false });
      return;
    }

    let cancelled = false;
    setActivityCounts((prev) => ({ ...prev, loading: true }));

    const loadStats = async () => {
      try {
        const [
          appsSnap,
          savedJobsSnap,
          savedSchemesSnap,
          savedDocsSnap,
          savedPharmsSnap,
          workerSnap,
          shopSnap,
          employerSnap
        ] = await Promise.all([
          getDocs(query(collection(db, 'jobApplications'), where('applicantUid', '==', uid), limit(100))).catch(() => null),
          getDocs(query(collection(db, 'savedJobs'), where('userId', '==', uid), limit(100))).catch(() => null),
          getDoc(doc(db, 'users', uid, 'savedSchemes', 'list')).catch(() => null),
          getDocs(query(collection(db, 'savedDoctors'), where('userId', '==', uid), limit(100))).catch(() => null),
          getDocs(query(collection(db, 'savedPharmacies'), where('userId', '==', uid), limit(100))).catch(() => null),
          getDocs(query(collection(db, 'workers'), where('userId', '==', uid), limit(1))).catch(() => null),
          getDocs(query(collection(db, 'shops'), where('ownerId', '==', uid), limit(1))).catch(() => null),
          getDocs(query(collection(db, 'employerProfiles'), where('ownerUid', '==', uid), limit(1))).catch(() => null)
        ]);

        if (cancelled) return;

        const schemeData = savedSchemesSnap?.exists() ? savedSchemesSnap.data() : null;
        const savedSchemesCount = Array.isArray(schemeData?.schemeIds)
          ? schemeData.schemeIds.length
          : Array.isArray(schemeData?.items)
          ? schemeData.items.length
          : 0;

        setActivityCounts({
          applications: appsSnap ? appsSnap.size : null,
          savedJobs: savedJobsSnap ? savedJobsSnap.size : 0,
          savedSchemes: savedSchemesCount,
          savedHealthcare: (savedDocsSnap?.size || 0) + (savedPharmsSnap?.size || 0),
          lostFoundReports: null,
          loading: false
        });

        setRoles({
          hasWorker: Boolean(workerSnap && !workerSnap.empty),
          hasShop: Boolean(shopSnap && !shopSnap.empty),
          hasEmployer: Boolean(employerSnap && !employerSnap.empty)
        });
      } catch {
        if (!cancelled) {
          setActivityCounts((prev) => ({ ...prev, loading: false }));
        }
      }
    };

    void loadStats();
    return () => {
      cancelled = true;
    };
  }, [firebaseUser?.uid]);

  const myCivicReportsCount = useMemo(() => {
    const uid = firebaseUser?.uid || user?.id;
    if (!uid) return 0;
    return civicReports.filter((r) => r.userId === uid).length;
  }, [civicReports, firebaseUser?.uid, user?.id]);

  const myLostFoundCount = useMemo(() => {
    const uid = firebaseUser?.uid || user?.id;
    if (!uid) return 0;
    return lostFound.filter((item) => item.ownerUid === uid).length;
  }, [lostFound, firebaseUser?.uid, user?.id]);

  const totalSavedCount = useMemo(
    () =>
      savedItemIds.length +
      activityCounts.savedJobs +
      activityCounts.savedSchemes +
      activityCounts.savedHealthcare,
    [savedItemIds.length, activityCounts.savedJobs, activityCounts.savedSchemes, activityCounts.savedHealthcare]
  );

  const flashPrefNote = (text: string) => {
    setPrefMessage(text);
    setTimeout(() => setPrefMessage(null), 2600);
  };

  const handleQuickAvatarUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !user?.id) return;
    setAvatarError(null);
    setAvatarBusy(true);
    try {
      const uploadedUrl = await uploadProfileAvatar(user.id, file);
      const prevUrl = user.avatarUrl;
      const ok = await updateProfile({ avatarUrl: uploadedUrl });
      if (!ok) {
        setAvatarError(isBengali ? 'ছবি সংরক্ষণ করা যায়নি।' : 'Could not save your new photo.');
        return;
      }
      if (prevUrl && prevUrl !== uploadedUrl) {
        await deleteProfileAvatarFromStorage(prevUrl);
      }
    } catch (err: any) {
      setAvatarError(
        err?.code === 'storage/unauthorized'
          ? isBengali
            ? 'ছবি আপলোডের অনুমতি নেই। Firebase Storage rules ডিপ্লয় করুন।'
            : 'Upload blocked by Storage permissions. Deploy updated storage.rules.'
          : err?.message || (isBengali ? 'ছবি আপলোড করা যায়নি।' : 'Could not upload profile photo.')
      );
    } finally {
      setAvatarBusy(false);
    }
  };

  const handleToggleCityPulse = async () => {
    const previous = cityPulseAlerts;
    const next = !previous;
    setCityPulseAlerts(next);
    try {
      localStorage.setItem('myjpg_city_pulse_notifications', next ? 'true' : 'false');
    } catch {
      // ignore storage errors
    }
    if (user && firebaseUser) {
      const ok = await updateProfile({ cityPulseNotifications: next });
        if (!ok) {
        setCityPulseAlerts(previous);
        try {
          localStorage.setItem('myjpg_city_pulse_notifications', previous ? 'true' : 'false');
        } catch {
          // ignore
        }
        flashPrefNote(isBengali ? 'পরিবর্তন সংরক্ষণ করা যায়নি।' : 'Could not save notification preference.');
      }
    }
  };

  const handleLanguageChange = async (lang: 'en' | 'bn') => {
    setLanguage(lang);
    if (user && firebaseUser) {
      const ok = await updateProfile({ language: lang === 'en' ? 'English' : 'বাংলা' });
      if (!ok) {
        flashPrefNote(
          isBengali
            ? 'এই ডিভাইসে ভাষা সংরক্ষিত হয়েছে; প্রোফাইল সিঙ্ক পরে চেষ্টা করা হবে।'
            : 'Language saved on this device; profile sync will retry when online.'
        );
      }
    }
  };

  const handleThemeModeChange = async (mode: ThemeMode) => {
    const previousMode = themeMode;
    setThemeMode(mode);
    if (user && firebaseUser) {
      const ok = await updateProfile({ themePreference: mode });
      if (!ok) {
        setThemeMode(previousMode);
        flashPrefNote(isBengali ? 'থিম সংরক্ষণ করা যায়নি।' : 'Could not save appearance preference.');
      }
    }
  };

  const handleSwitchAccount = async () => {
    await logout();
    navigate('auth');
  };

  const handleConfirmSignOut = async () => {
    setIsSigningOut(true);
    try {
      await logout();
      setIsSignOutOpen(false);
      navigate('onboarding');
    } finally {
      setIsSigningOut(false);
    }
  };

  const handleScrollToPreferences = () => {
    preferencesRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const displayName = user?.name || firebaseUser?.displayName || (isBengali ? 'জলপাইগুড়ি নাগরিক' : 'Jalpaiguri Resident');
  const displayAvatar = user?.avatarUrl || firebaseUser?.photoURL || '';
  const displayInitial = displayName.trim().charAt(0).toUpperCase() || 'M';
  const displayLocality = user?.location ? tLocality(user.location) : isBengali ? 'জলপাইগুড়ি, পঃবঃ' : 'Jalpaiguri, WB';
  const phoneLocked = Boolean(firebaseUser?.phoneNumber);
  const hasManagedServices = roles.hasWorker || roles.hasShop || roles.hasEmployer;

  const manageServicesTarget = roles.hasShop
    ? 'merchant-dashboard'
    : roles.hasEmployer
    ? 'employer-dashboard'
    : 'offer-services';

  return (
    <div className="w-full min-h-full bg-[#F5F9FF] dark:bg-[#080E1E] pb-28 sm:pb-16 transition-colors duration-200">
      {/* Compact Sticky Header */}
      <header className="sticky top-0 z-30 bg-[#F5F9FF]/90 dark:bg-[#080E1E]/90 backdrop-blur-md border-b border-sky-100/80 dark:border-white/10 transition-colors">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-3">
          <h1 className="text-lg sm:text-xl font-bold text-slate-900 dark:text-white tracking-tight truncate">
            {isBengali ? 'আমার প্রোফাইল' : 'My Profile'}
          </h1>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={isDarkMode ? 'Switch to light mode' : 'Switch to dark mode'}
              title={isDarkMode ? (isBengali ? 'লাইট মোড' : 'Light mode') : (isBengali ? 'ডার্ক মোড' : 'Dark mode')}
              className="w-10 h-10 rounded-xl flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-sky-100/70 dark:hover:bg-white/10 active:scale-95 transition-all duration-150 cursor-pointer"
            >
              {isDarkMode ? <Sun className="w-[18px] h-[18px] text-amber-400" /> : <Moon className="w-[18px] h-[18px]" />}
            </button>
            <button
              type="button"
              onClick={handleScrollToPreferences}
              aria-label={isBengali ? 'পছন্দসমূহ' : 'Preferences'}
              title={isBengali ? 'পছন্দসমূহ' : 'Preferences'}
              className="w-10 h-10 rounded-xl flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-sky-100/70 dark:hover:bg-white/10 active:scale-95 transition-all duration-150 cursor-pointer"
            >
              <Settings className="w-[18px] h-[18px]" />
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-4 sm:px-6 pt-4 pb-8 space-y-5">
        {/* Personal Profile Card or Guest Card */}
        {user ? (
          <section className="rounded-2xl bg-white dark:bg-[#101A2C] border border-sky-100 dark:border-white/10 overflow-hidden shadow-xs transition-colors">
            <div className="p-4 sm:p-5 bg-gradient-to-br from-[#EBF5FF] via-white to-[#F0FDFA] dark:from-[#0C213D] dark:via-[#101A2C] dark:to-[#0C2232]">
              <div className="flex items-center gap-3.5 sm:gap-4">
                {/* Circular Avatar with Quick Upload */}
                <div className="relative shrink-0">
                  {displayAvatar ? (
                    <img
                      src={displayAvatar}
                      alt={displayName}
                      referrerPolicy="no-referrer"
                      className="w-16 h-16 sm:w-[72px] sm:h-[72px] rounded-full object-cover ring-2 ring-[#38BDF8]/50 dark:ring-[#38BDF8]/35 bg-sky-100 dark:bg-slate-800 transition-opacity duration-200"
                    />
                  ) : (
                    <div className="w-16 h-16 sm:w-[72px] sm:h-[72px] rounded-full bg-gradient-to-br from-[#0284C7] via-[#0EA5E9] to-[#06B6D4] text-white flex items-center justify-center text-2xl font-bold ring-2 ring-[#38BDF8]/40">
                      {displayInitial}
                    </div>
                  )}
                  <button
                    type="button"
                    disabled={avatarBusy}
                    onClick={() => avatarInputRef.current?.click()}
                    aria-label={isBengali ? 'প্রোফাইল ছবি পরিবর্তন করুন' : 'Change profile photo'}
                    title={isBengali ? 'প্রোফাইল ছবি পরিবর্তন করুন' : 'Upload or replace photo'}
                    className="absolute -bottom-0.5 -right-0.5 w-7 h-7 rounded-full bg-[#0284C7] text-white ring-2 ring-white dark:ring-[#101A2C] flex items-center justify-center shadow-sm hover:bg-[#0369A1] active:scale-95 transition-all cursor-pointer disabled:opacity-60"
                  >
                    {avatarBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Camera className="w-3.5 h-3.5" />}
                  </button>
                  <input
                    ref={avatarInputRef}
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={handleQuickAvatarUpload}
                    className="hidden"
                  />
                </div>

                {/* User Name & Locality */}
                <div className="flex-1 min-w-0">
                  <h2 className="text-[17px] sm:text-xl font-bold text-slate-900 dark:text-white tracking-tight truncate">
                    {displayName}
                  </h2>
                  <p className="mt-0.5 flex items-center gap-1.5 text-xs sm:text-[13px] text-slate-600 dark:text-slate-300 truncate">
                    <MapPin className="w-3.5 h-3.5 text-[#0284C7] dark:text-[#38BDF8] shrink-0" />
                    <span className="truncate">{displayLocality}</span>
                  </p>
                </div>

                {/* Small Edit Icon Button */}
                <button
                  type="button"
                  onClick={() => setIsEditOpen(true)}
                  aria-label={isBengali ? 'প্রোফাইল সম্পাদনা করুন' : 'Edit profile'}
                  title={isBengali ? 'ব্যক্তিগত তথ্য সম্পাদনা' : 'Edit personal information'}
                  className="w-10 h-10 rounded-xl bg-white/80 dark:bg-white/5 border border-sky-200/70 dark:border-white/10 text-[#0284C7] dark:text-[#38BDF8] hover:bg-sky-50 dark:hover:bg-white/10 active:scale-95 flex items-center justify-center shrink-0 transition-all duration-150 cursor-pointer"
                >
                  <Edit3 className="w-4 h-4" />
                </button>
              </div>

              {avatarError && (
                <p className="mt-3 text-xs font-medium text-rose-600 dark:text-rose-400">{avatarError}</p>
              )}

              {/* Compact Activity Shortcuts */}
              <div className="mt-4 pt-4 border-t border-sky-200/60 dark:border-white/10 grid grid-cols-3 gap-2.5">
                <ShortcutTile
                  label={isBengali ? 'আমার অভিযোগ' : 'My Reports'}
                  count={formatNumber(myCivicReportsCount)}
                  loading={false}
                  icon={FileSpreadsheet}
                  onClick={() => navigate('report-tracking')}
                />
                <ShortcutTile
                  label={isBengali ? 'সংরক্ষিত' : 'Saved Items'}
                  count={formatNumber(totalSavedCount)}
                  loading={activityCounts.loading}
                  icon={Bookmark}
                  onClick={() => setIsSavedOpen(true)}
                />
                <ShortcutTile
                  label={isBengali ? 'আবেদনসমূহ' : 'Applications'}
                  count={activityCounts.applications === null ? '—' : formatNumber(activityCounts.applications)}
                  loading={activityCounts.loading}
                  icon={Briefcase}
                  onClick={() => navigate('my-applications')}
                />
              </div>
            </div>
          </section>
        ) : (
          <section className="rounded-2xl bg-gradient-to-br from-[#0284C7] via-[#0EA5E9] to-[#06B6D4] text-white p-5 sm:p-6 shadow-sm">
            <p className="text-xs font-medium text-sky-100">MYJPG</p>
            <h2 className="mt-1 text-lg sm:text-xl font-bold tracking-tight">
              {isBengali ? 'আপনার জলপাইগুড়ি অ্যাকাউন্টে প্রবেশ করুন' : 'Sign in to your MYJPG account'}
            </h2>
            <p className="mt-1.5 text-xs sm:text-sm text-sky-50/90 max-w-xl leading-relaxed">
              {isBengali
                ? 'অভিযোগ ট্র্যাক করতে, সংরক্ষিত তালিকা দেখতে এবং স্থানীয় সেবা পরিচালনা করতে Google বা ফোন নম্বর দিয়ে সাইন ইন করুন।'
                : 'Sign in with Google or your phone number to track reports, save items, and manage local services.'}
            </p>
            <button
              type="button"
              onClick={() => navigate('auth')}
              className="mt-4 h-11 px-5 rounded-xl bg-white text-[#0284C7] text-xs font-bold inline-flex items-center gap-2 hover:bg-sky-50 active:scale-[0.98] transition-all cursor-pointer"
            >
              <LogIn className="w-4 h-4" />
              <span>{isBengali ? 'সাইন ইন / সাইন আপ' : 'Sign In / Sign Up'}</span>
            </button>
          </section>
        )}

        {prefMessage && (
          <div className="px-4 py-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/50 text-xs font-medium text-rose-700 dark:text-rose-300">
            {prefMessage}
          </div>
        )}

        {/* Grouped Sections: 1 column on mobile, clean 2-column grid on desktop */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 sm:gap-5 items-start">
          {/* Column 1 */}
          <div className="space-y-4 sm:space-y-5">
            {/* My Activity */}
            <SettingsSection title={isBengali ? 'আমার কার্যক্রম' : 'My Activity'}>
              <SettingsRow
                icon={FileSpreadsheet}
                iconClass="bg-sky-50 text-[#0284C7] dark:bg-sky-500/15 dark:text-[#38BDF8]"
                title={isBengali ? 'আমার পৌর অভিযোগ' : 'My Civic Reports'}
                meta={user ? `${formatNumber(myCivicReportsCount)} ${isBengali ? 'টি' : ''}`.trim() : undefined}
                onClick={() => navigate('report-tracking')}
              />
              <SettingsRow
                icon={Bookmark}
                iconClass="bg-cyan-50 text-[#0891B2] dark:bg-cyan-500/15 dark:text-[#22D3EE]"
                title={isBengali ? 'সংরক্ষিত আইটেম' : 'Saved Items'}
                meta={user ? formatNumber(totalSavedCount) : undefined}
                onClick={() => setIsSavedOpen(true)}
              />
              <SettingsRow
                icon={Briefcase}
                iconClass="bg-indigo-50 text-indigo-600 dark:bg-indigo-500/15 dark:text-indigo-300"
                title={isBengali ? 'আমার আবেদনসমূহ' : 'My Applications'}
                meta={
                  user && activityCounts.applications !== null
                    ? formatNumber(activityCounts.applications)
                    : undefined
                }
                onClick={() => navigate('my-applications')}
              />
              <SettingsRow
                icon={PackageSearch}
                iconClass="bg-sky-50 text-[#0284C7] dark:bg-sky-500/15 dark:text-[#38BDF8]"
                title={isBengali ? 'আমার হারানো ও প্রাপ্তি রিপোর্ট' : 'My Lost & Found Reports'}
                meta={user && myLostFoundCount > 0 ? formatNumber(myLostFoundCount) : undefined}
                onClick={() => navigate('lost-found')}
              />
            </SettingsSection>

            {/* Business & Services */}
            <SettingsSection title={isBengali ? 'ব্যবসা ও সেবা' : 'Business & Services'}>
              <SettingsRow
                icon={Store}
                iconClass="bg-sky-50 text-[#0284C7] dark:bg-sky-500/15 dark:text-[#38BDF8]"
                title={isBengali ? 'মার্চেন্ট হাব' : 'Merchant Hub'}
                onClick={() => navigate('merchant-dashboard')}
              />
              <SettingsRow
                icon={Wrench}
                iconClass="bg-cyan-50 text-[#0891B2] dark:bg-cyan-500/15 dark:text-[#22D3EE]"
                title={isBengali ? 'কর্মী নিবন্ধন' : 'Worker Registration'}
                onClick={() => navigate('offer-services')}
              />
              {user && hasManagedServices && (
                <SettingsRow
                  icon={Briefcase}
                  iconClass="bg-blue-50 text-blue-600 dark:bg-blue-500/15 dark:text-blue-300"
                  title={isBengali ? 'আমার সেবা পরিচালনা' : 'Manage My Services'}
                  onClick={() => navigate(manageServicesTarget)}
                />
              )}
              {isAdmin && (
                <SettingsRow
                  icon={LayoutDashboard}
                  iconClass="bg-sky-100 text-[#0284C7] dark:bg-[#0284C7]/25 dark:text-[#38BDF8]"
                  title={isBengali ? 'অ্যাডমিন ড্যাশবোর্ড' : 'Admin Dashboard'}
                  onClick={() => navigate('admin-dashboard')}
                />
              )}
            </SettingsSection>

            {/* Safety & Community */}
            <SettingsSection title={isBengali ? 'সুরক্ষা ও কমিউনিটি' : 'Safety & Community'}>
              <SettingsRow
                icon={Radio}
                iconClass="bg-rose-50 text-rose-600 dark:bg-rose-500/15 dark:text-rose-400"
                title={isBengali ? 'সুরক্ষা এসওএস হাব' : 'Safety SOS Hub'}
                meta="112"
                metaClass="text-rose-600 dark:text-rose-400 font-semibold"
                onClick={() => navigate('safety-sos')}
              />
              <SettingsRow
                icon={Droplet}
                iconClass="bg-rose-50 text-rose-600 dark:bg-rose-500/15 dark:text-rose-400"
                title={isBengali ? 'জরুরি রক্ত অনুসন্ধান' : 'Emergency Blood Finder'}
                onClick={() => navigate('emergency-blood-finder')}
              />
              <SettingsRow
                icon={Heart}
                iconClass="bg-rose-50 text-rose-600 dark:bg-rose-500/15 dark:text-rose-400"
                title={isBengali ? 'রক্তদাতা হিসেবে যোগ দিন' : 'Become a Blood Donor'}
                meta={user?.isBloodDonor ? (isBengali ? 'সক্রিয়' : 'Active') : undefined}
                metaClass="text-rose-600 dark:text-rose-400"
                onClick={() => navigate('donor-settings')}
              />
            </SettingsSection>
          </div>

          {/* Column 2 */}
          <div className="space-y-4 sm:space-y-5">
            {/* Preferences */}
            <section ref={preferencesRef} className="scroll-mt-20">
              <SettingsSection title={isBengali ? 'পছন্দসমূহ' : 'Preferences'}>
                <SettingsRow
                  icon={Bell}
                  iconClass="bg-sky-50 text-[#0284C7] dark:bg-sky-500/15 dark:text-[#38BDF8]"
                  title={isBengali ? 'বিজ্ঞপ্তি' : 'Notifications'}
                  onClick={() => navigate('notifications')}
                />

                {/* City Pulse Alerts Toggle */}
                <div className="px-4 py-3 flex items-center justify-between gap-3 min-h-[54px]">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-8 h-8 rounded-xl bg-cyan-50 dark:bg-cyan-500/15 text-[#0891B2] dark:text-[#22D3EE] flex items-center justify-center shrink-0">
                      <Bell className="w-4 h-4" />
                    </div>
                    <span className="text-[13.5px] font-medium text-slate-900 dark:text-slate-100 truncate">
                      {isBengali ? 'সিটি পালস সংবাদ সতর্কতা' : 'City Pulse News Alerts'}
                    </span>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={cityPulseAlerts}
                    aria-label={isBengali ? 'সিটি পালস সংবাদ সতর্কতা' : 'City Pulse News Alerts'}
                    onClick={handleToggleCityPulse}
                    className={`relative inline-flex h-6 w-11 shrink-0 rounded-full border-2 border-transparent transition-colors duration-200 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0284C7] ${
                      cityPulseAlerts ? 'bg-[#0284C7]' : 'bg-slate-300 dark:bg-slate-700'
                    }`}
                  >
                    <span
                      className={`pointer-events-none inline-block h-5 w-5 rounded-full bg-white shadow-sm transform transition-transform duration-200 ${
                        cityPulseAlerts ? 'translate-x-5' : 'translate-x-0'
                      }`}
                    />
                  </button>
                </div>

                {/* Personalized Discover Alerts Toggle */}
                <div className="px-4 py-3 flex items-center justify-between gap-3 min-h-[54px]">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-8 h-8 rounded-xl bg-sky-50 dark:bg-sky-500/15 text-[#0284C7] dark:text-[#38BDF8] flex items-center justify-center shrink-0">
                      <Sparkles className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <span className="text-[13.5px] font-medium text-slate-900 dark:text-slate-100 block truncate">
                        {isBengali ? 'ব্যক্তিগত ডিসকভার সতর্কতা' : 'Smart Discover Alerts'}
                      </span>
                      {discoverProfile.isMinorProfile && (
                        <span className="text-[10px] text-slate-500 dark:text-slate-400 block truncate">
                          {isBengali ? 'অপ্রাপ্তবয়স্ক প্রোফাইলের জন্য বন্ধ' : 'Disabled for minor profiles'}
                        </span>
                      )}
                    </div>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    disabled={discoverProfile.isMinorProfile}
                    aria-checked={
                      discoverProfile.notificationPrefs.recommendationsEnabled &&
                      !discoverProfile.isMinorProfile
                    }
                    aria-label={isBengali ? 'ব্যক্তিগত ডিসকভার সতর্কতা' : 'Smart Discover Alerts'}
                    onClick={async () => {
                      if (discoverProfile.isMinorProfile) return;
                      const nextEnabled = !discoverProfile.notificationPrefs.recommendationsEnabled;
                      if (nextEnabled) {
                        if (!firebaseUser) {
                          flashPrefNote(
                            isBengali
                              ? 'মোবাইল অ্যালার্টের জন্য অনুগ্রহ করে সাইন ইন করুন।'
                              : 'Sign in to enable Smart Discover alerts.'
                          );
                          return;
                        }
                        try {
                          const idToken = await firebaseUser.getIdToken();
                          const res = await requestPermissionAndRegister(idToken);
                          if (res.supported && !res.granted) {
                            flashPrefNote(
                              isBengali
                                ? 'ডিভাইসে বিজ্ঞপ্তির অনুমতি দেওয়া হয়নি।'
                                : 'Notification permission declined on this device.'
                            );
                            return;
                          }
                        } catch {
                          // Still persist preference locally/account
                        }
                      }
                      const updated = await smartDiscoverService.updateNotificationPrefs({
                        recommendationsEnabled: nextEnabled,
                        channels: {
                          ...discoverProfile.notificationPrefs.channels,
                          recommendations: nextEnabled
                        }
                      });
                      setDiscoverProfile(updated);
                      flashPrefNote(
                        nextEnabled
                          ? isBengali
                            ? 'স্মার্ট ডিসকভার অ্যালার্ট চালু হয়েছে'
                            : 'Smart Discover alerts enabled'
                          : isBengali
                            ? 'স্মার্ট ডিসকভার অ্যালার্ট বন্ধ হয়েছে'
                            : 'Smart Discover alerts paused'
                      );
                    }}
                    className={`relative inline-flex h-6 w-11 shrink-0 rounded-full border-2 border-transparent transition-colors duration-200 cursor-pointer disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0284C7] ${
                      discoverProfile.notificationPrefs.recommendationsEnabled &&
                      !discoverProfile.isMinorProfile
                        ? 'bg-[#0284C7]'
                        : 'bg-slate-300 dark:bg-slate-700'
                    }`}
                  >
                    <span
                      className={`pointer-events-none inline-block h-5 w-5 rounded-full bg-white shadow-sm transform transition-transform duration-200 ${
                        discoverProfile.notificationPrefs.recommendationsEnabled &&
                        !discoverProfile.isMinorProfile
                          ? 'translate-x-5'
                          : 'translate-x-0'
                      }`}
                    />
                  </button>
                </div>

                {/* Language Switch */}
                <div className="px-4 py-3 flex items-center justify-between gap-3 min-h-[54px]">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-8 h-8 rounded-xl bg-sky-50 dark:bg-sky-500/15 text-[#0284C7] dark:text-[#38BDF8] flex items-center justify-center shrink-0">
                      <Globe className="w-4 h-4" />
                    </div>
                    <span className="text-[13.5px] font-medium text-slate-900 dark:text-slate-100 truncate">
                      {isBengali ? 'ভাষা' : 'Language'}
                    </span>
                  </div>
                  <div className="flex items-center p-0.5 rounded-xl bg-[#F5F9FF] dark:bg-[#080E1E] border border-sky-100 dark:border-white/10 shrink-0">
                    <button
                      type="button"
                      onClick={() => void handleLanguageChange('en')}
                      className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-all duration-150 cursor-pointer whitespace-nowrap ${
                        language === 'en'
                          ? 'bg-[#0284C7] text-white shadow-2xs'
                          : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      English
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleLanguageChange('bn')}
                      className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-all duration-150 cursor-pointer whitespace-nowrap ${
                        language === 'bn'
                          ? 'bg-[#0284C7] text-white shadow-2xs'
                          : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      বাংলা
                    </button>
                  </div>
                </div>

                {/* Appearance: Light / Dark / System */}
                <div className="px-4 py-3 flex items-center justify-between gap-2 min-h-[54px]">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-8 h-8 rounded-xl bg-sky-50 dark:bg-sky-500/15 text-[#0284C7] dark:text-[#38BDF8] flex items-center justify-center shrink-0">
                      {isDarkMode ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" />}
                    </div>
                    <span className="text-[13.5px] font-medium text-slate-900 dark:text-slate-100 truncate">
                      {isBengali ? 'থিম' : 'Appearance'}
                    </span>
                  </div>
                  <div className="flex items-center p-0.5 rounded-xl bg-[#F5F9FF] dark:bg-[#080E1E] border border-sky-100 dark:border-white/10 shrink-0">
                    {(
                      [
                        { id: 'light', label: isBengali ? 'লাইট' : 'Light', Icon: Sun },
                        { id: 'dark', label: isBengali ? 'ডার্ক' : 'Dark', Icon: Moon },
                        { id: 'system', label: isBengali ? 'সিস্টেম' : 'System', Icon: Monitor }
                      ] as const
                    ).map(({ id, label }) => (
                      <button
                        key={id}
                        type="button"
                        onClick={() => void handleThemeModeChange(id)}
                        className={`px-2 py-1.5 rounded-lg text-[11px] font-semibold transition-all duration-150 cursor-pointer whitespace-nowrap ${
                          themeMode === id
                            ? 'bg-[#0284C7] text-white shadow-2xs'
                            : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>
              </SettingsSection>
            </section>

            {/* Help & Support */}
            <SettingsSection title={isBengali ? 'সহায়তা ও তথ্য' : 'Help & Support'}>
              <SettingsRow
                icon={Landmark}
                iconClass="bg-sky-50 text-[#0284C7] dark:bg-sky-500/15 dark:text-[#38BDF8]"
                title={isBengali ? 'সরকারি সেবাসমূহ' : 'Government Services'}
                onClick={() => navigate('government')}
              />
              <SettingsRow
                icon={HelpCircle}
                iconClass="bg-sky-50 text-[#0284C7] dark:bg-sky-500/15 dark:text-[#38BDF8]"
                title={isBengali ? 'সাধারণ জিজ্ঞাসা' : 'Frequently Asked Questions'}
                onClick={() => navigate('faq')}
              />
              <SettingsRow
                icon={MessageSquare}
                iconClass="bg-cyan-50 text-[#0891B2] dark:bg-cyan-500/15 dark:text-[#22D3EE]"
                title={isBengali ? 'হেল্পডেস্ক যোগাযোগ' : 'Contact Helpdesk'}
                meta="+91 90915 63912"
                onClick={() => setIsHelpdeskOpen(true)}
              />
              <SettingsRow
                icon={ShieldAlert}
                iconClass="bg-slate-100 text-slate-600 dark:bg-white/10 dark:text-slate-300"
                title={isBengali ? 'গোপনীয়তা নীতি' : 'Privacy Policy'}
                onClick={() => setInfoSheet('privacy')}
              />
              <SettingsRow
                icon={FileText}
                iconClass="bg-slate-100 text-slate-600 dark:bg-white/10 dark:text-slate-300"
                title={isBengali ? 'শর্তাবলী' : 'Terms & Conditions'}
                onClick={() => setInfoSheet('terms')}
              />
              <SettingsRow
                icon={Info}
                iconClass="bg-slate-100 text-slate-600 dark:bg-white/10 dark:text-slate-300"
                title={isBengali ? 'MYJPG সম্পর্কে' : 'About MYJPG'}
                onClick={() => setInfoSheet('about')}
              />
            </SettingsSection>

            {/* Account Section */}
            {user && (
              <SettingsSection title={isBengali ? 'অ্যাকাউন্ট' : 'Account'}>
                <SettingsRow
                  icon={RefreshCw}
                  iconClass="bg-sky-50 text-[#0284C7] dark:bg-sky-500/15 dark:text-[#38BDF8]"
                  title={isBengali ? 'অ্যাকাউন্ট পরিবর্তন করুন' : 'Switch Account'}
                  onClick={() => void handleSwitchAccount()}
                />
              </SettingsSection>
            )}

            {/* Developer Test Mode: Hidden from regular citizens, visible only to verified admin */}
            {isAdmin && (
              <div className="space-y-2">
                <button
                  type="button"
                  onClick={() => setShowDevTools((v) => !v)}
                  className="text-xs font-medium text-slate-500 dark:text-slate-400 hover:text-[#0284C7] dark:hover:text-[#38BDF8] px-1 cursor-pointer transition-colors"
                >
                  {showDevTools ? 'Hide developer testing tools' : 'Developer testing tools'}
                </button>
                {showDevTools && <DeveloperAccess />}
              </div>
            )}
          </div>
        </div>

        {/* Minimal Sign Out Text Action at Bottom */}
        {user && (
          <div className="pt-2 flex justify-center">
            <button
              type="button"
              onClick={() => setIsSignOutOpen(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-sm font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 active:scale-95 transition-all cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
              <span>{isBengali ? 'সাইন আউট' : 'Sign Out'}</span>
            </button>
          </div>
        )}

        {/* Quiet Footer */}
        <footer className="text-center pt-1 pb-2 space-y-0.5">
          <p className="text-[11px] font-medium text-slate-400 dark:text-slate-500">
            MYJPG · Your Jalpaiguri, Connected
          </p>
        </footer>
      </main>

      {/* Bottom Sheets */}
      <EditProfileSheet
        isOpen={isEditOpen}
        user={user}
        firebasePhotoUrl={firebaseUser?.photoURL}
        phoneLocked={phoneLocked}
        isBengali={isBengali}
        formatNumber={formatNumber}
        onClose={() => setIsEditOpen(false)}
        onSave={updateProfile}
      />

      <SavedItemsSheet
        isOpen={isSavedOpen}
        isBengali={isBengali}
        formatNumber={formatNumber}
        counts={{
          places: savedItemIds.length,
          jobs: activityCounts.savedJobs,
          schemes: activityCounts.savedSchemes,
          healthcare: activityCounts.savedHealthcare
        }}
        onClose={() => setIsSavedOpen(false)}
        onNavigate={navigate}
      />

      <HelpdeskSheet
        isOpen={isHelpdeskOpen}
        isBengali={isBengali}
        onClose={() => setIsHelpdeskOpen(false)}
      />

      <InfoDocumentSheet
        kind={infoSheet}
        isBengali={isBengali}
        onClose={() => setInfoSheet(null)}
      />

      <SignOutConfirmSheet
        isOpen={isSignOutOpen}
        isBengali={isBengali}
        busy={isSigningOut}
        onClose={() => setIsSignOutOpen(false)}
        onConfirm={() => void handleConfirmSignOut()}
      />
    </div>
  );
};

interface ShortcutTileProps {
  label: string;
  count: string;
  loading: boolean;
  icon: React.ComponentType<{ className?: string }>;
  onClick: () => void;
}

const ShortcutTile: React.FC<ShortcutTileProps> = ({ label, count, loading, icon: Icon, onClick }) => (
  <button
    type="button"
    onClick={onClick}
    className="group rounded-xl bg-white/85 dark:bg-[#080E1E]/60 border border-sky-100/90 dark:border-white/10 px-2.5 py-2.5 text-left hover:border-[#38BDF8] dark:hover:border-[#38BDF8]/50 active:scale-[0.98] transition-all duration-150 cursor-pointer min-h-[60px] flex flex-col justify-between"
  >
    <div className="flex items-center justify-between gap-1">
      <Icon className="w-4 h-4 text-[#0284C7] dark:text-[#38BDF8]" />
      {loading ? (
        <span className="h-4 w-5 rounded bg-sky-100 dark:bg-white/10 animate-pulse" />
      ) : (
        <span className="text-sm font-bold text-slate-900 dark:text-white tabular-nums">{count}</span>
      )}
    </div>
    <span className="text-[11px] font-medium text-slate-600 dark:text-slate-300 truncate mt-1">{label}</span>
  </button>
);

interface SettingsSectionProps {
  title: string;
  children: React.ReactNode;
}

const SettingsSection: React.FC<SettingsSectionProps> = ({ title, children }) => (
  <section className="space-y-1.5">
    <h2 className="px-1 text-xs font-semibold text-slate-500 dark:text-slate-400 tracking-tight">{title}</h2>
    <div className="rounded-2xl bg-white dark:bg-[#101A2C] border border-sky-100 dark:border-white/10 divide-y divide-sky-100/80 dark:divide-white/[0.07] overflow-hidden shadow-2xs transition-colors">
      {children}
    </div>
  </section>
);

interface SettingsRowProps {
  icon: React.ComponentType<{ className?: string }>;
  iconClass: string;
  title: string;
  meta?: string;
  metaClass?: string;
  onClick: () => void;
}

const SettingsRow: React.FC<SettingsRowProps> = ({ icon: Icon, iconClass, title, meta, metaClass, onClick }) => (
  <button
    type="button"
    onClick={onClick}
    className="w-full px-4 py-3 flex items-center justify-between gap-3 min-h-[52px] text-left hover:bg-sky-50/70 dark:hover:bg-white/[0.04] active:bg-sky-100/60 dark:active:bg-white/[0.08] transition-colors duration-150 cursor-pointer focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-[#0284C7]"
  >
    <div className="flex items-center gap-3 min-w-0">
      <div className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${iconClass}`}>
        <Icon className="w-4 h-4" />
      </div>
      <span className="text-[13.5px] font-medium text-slate-900 dark:text-slate-100 truncate">{title}</span>
    </div>
    <div className="flex items-center gap-1.5 shrink-0">
      {meta && (
        <span className={`text-xs tabular-nums ${metaClass || 'text-slate-500 dark:text-slate-400'}`}>{meta}</span>
      )}
      <ChevronRight className="w-4 h-4 text-slate-400 dark:text-slate-500" />
    </div>
  </button>
);
