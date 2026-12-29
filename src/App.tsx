import { markNotificationRead } from './services/notificationService';
import { canExploreAsGuest, canExploreCommerceAsGuest } from './utils/guestAccess';
import { startupLocationGate } from './utils/startupLocation';
import { LocationVerificationView } from './components/views/LocationVerificationView';
import { isDeveloperTestMode, isActiveDeveloperTestSession, recordSandboxOperation } from './lib/developerTestMode';
import React, { Component, ErrorInfo, ReactNode } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { resolveDiscoverDeepLink } from './utils/smartDiscoverEngine';
import {
  consumePendingDeepLink, acknowledgePushLink, fetchNativeFcmToken, getNativeNotificationPermission, setPushAccount,
  NativeDeepLinkPayload,
  registerTokenWithBackend
} from './services/pushNotificationService';

interface Props {
  children?: ReactNode;
}

interface State {
  hasError: boolean;
  error: Error | null;
}

class ErrorBoundary extends Component<Props, State> {
  public state: State = {
    hasError: false,
    error: null
  };

  public static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error };
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('Uncaught error:', error, errorInfo);
  }

  public render() {
    if (this.state.hasError) {
      return <div className="min-h-screen flex items-center justify-center bg-[#FAF8F5] dark:bg-[#020617] p-6 text-center">
        <div className="max-w-sm space-y-3">
          <h1 className="text-lg font-extrabold text-slate-900 dark:text-white">MYJPG needs a quick refresh</h1>
          <p className="text-sm text-slate-600 dark:text-slate-300">Something interrupted this screen. Please try again.</p>
          <button type="button" className="rounded-xl bg-[#007AFF] px-4 py-2 text-sm font-bold text-white" onClick={() => window.location.reload()}>Retry</button>
        </div>
      </div>;
    }

    return this.props.children;
  }
}

import { AuthProvider, useAuth } from './context/AuthContext';
import { NavigationProvider, useNav } from './context/NavigationContext';
import { AppProvider, useApp } from './context/AppContext';
import { LocationProvider, useLocation } from './context/LocationContext';
import { SafetyProvider } from './context/SafetyContext';
import { ExpoProvider } from './context/ExpoContext';
import { LanguageProvider, useLanguage } from './context/LanguageContext';
import { ExpoDeviceShell } from './components/common/ExpoDeviceShell';

const lazyNamed = <T extends React.ComponentType<any>>(
  loader: () => Promise<Record<string, any>>,
  exportName: string
) =>
  React.lazy(async () => {
    let mod: Record<string, any> | undefined;
    let lastError: unknown;
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        mod = await loader();
        if (mod && typeof mod[exportName] === 'function') {
          return { default: mod[exportName] as T };
        }
        // Some React exports (memo/forwardRef) are objects with $$typeof
        if (mod && mod[exportName]) {
          return { default: mod[exportName] as T };
        }
        lastError = new Error(`Module export "${exportName}" was unavailable.`);
      } catch (err) {
        lastError = err;
      }
      if (attempt === 0) {
        await new Promise((resolve) => setTimeout(resolve, 800));
      }
    }
    throw lastError instanceof Error
      ? lastError
      : new Error(`Failed to load "${exportName}". Please retry.`);
  });

// Critical startup shell (static for instant paint & zero suspense flash)
import { SplashScreen, resolvePostSplashView } from './components/views/SplashScreen';
import { OutsideAreaView } from './components/views/OutsideAreaView';
import { LocationPermissionRequiredView } from './components/views/LocationPermissionRequiredView';
import { consumeHomeScrollPosition } from './services/cityPulseService';
import { smartDiscoverService } from './services/smartDiscoverService';
import { ThemeProvider } from './context/ThemeContext';
import { initializeUserNotifications } from './services/notificationService';
import { BottomNav } from './components/common/BottomNav';
import { Toast } from './components/common/Toast';
import { JPGLogo } from './components/common/JPGLogo';
import { useOnlineStatus } from './hooks/useOnlineStatus';
import { OfflineView } from './components/common/OfflineView';
import { BeautifulLoader } from './components/common/BeautifulLoader';

// Lazy-loaded views (prevents 180+ eager HTTP requests on startup in dev mode)
const OnboardingView = lazyNamed(() => import('./components/views/OnboardingView'), 'OnboardingView');
const HomeView = lazyNamed(() => import('./components/views/HomeView'), 'HomeView');
const AuthView = lazyNamed(() => import('./components/views/AuthView'), 'AuthView');
const PhoneAuthView = lazyNamed(() => import('./components/views/PhoneAuthView'), 'PhoneAuthView');
const WhatsAppAuthView = lazyNamed(() => import('./components/views/WhatsAppAuthView'), 'WhatsAppAuthView');
const OTPView = lazyNamed(() => import('./components/views/OTPView'), 'OTPView');
const ProfileSetupView = lazyNamed(() => import('./components/views/ProfileSetupView'), 'ProfileSetupView');
const NearbyView = lazyNamed(() => import('./components/views/NearbyView'), 'NearbyView');
const DiscoverView = lazyNamed(() => import('./components/views/DiscoverView'), 'DiscoverView');
const WorkersView = lazyNamed(() => import('./components/views/WorkersView'), 'WorkersView');
const WorkerDetailView = lazyNamed(() => import('./components/views/WorkerDetailView'), 'WorkerDetailView');
const WorkerRequestModalView = lazyNamed(() => import('./components/views/WorkerRequestModalView'), 'WorkerRequestModalView');
const ReportProblemView = lazyNamed(() => import('./components/views/ReportProblemView'), 'ReportProblemView');
const ReportTrackingView = lazyNamed(() => import('./components/views/ReportTrackingView'), 'ReportTrackingView');
const AlertsMapView = lazyNamed(() => import('./components/views/AlertsMapView'), 'AlertsMapView');
const EmergencyView = lazyNamed(() => import('./components/views/EmergencyView'), 'EmergencyView');
const MedicalView = lazyNamed(() => import('./components/views/MedicalView'), 'MedicalView');
const BloodView = lazyNamed(() => import('./components/views/BloodView'), 'BloodView');
const ConnectView = lazyNamed(() => import('./components/views/ConnectView'), 'ConnectView');
const CampDetailsView = lazyNamed(() => import('./components/blood/CampDetailsView'), 'CampDetailsView');
const JobsView = lazyNamed(() => import('./components/views/JobsView'), 'JobsView');
const VehicleServicesView = lazyNamed(() => import('./components/views/VehicleServicesView'), 'VehicleServicesView');
const AnimalCareView = lazyNamed(() => import('./components/views/AnimalCareView'), 'AnimalCareView');
const RentalsMarketplaceView = lazyNamed(() => import('./components/views/RentalsMarketplaceView'), 'RentalsMarketplaceView');
const GovernmentServicesView = lazyNamed(() => import('./components/views/GovernmentServicesView'), 'GovernmentServicesView');
const KrishiConnectView = lazyNamed(() => import('./components/views/KrishiConnectView'), 'KrishiConnectView');
const BanksAtmsView = lazyNamed(() => import('./components/views/BanksAtmsView'), 'BanksAtmsView');
const TransportView = lazyNamed(() => import('./components/transport/TransportView'), 'TransportView');
const CourierSectionView = lazyNamed(() => import('./components/courier/CourierView'), 'CourierSectionView');
const EducationView = lazyNamed(() => import('./components/education/EducationView'), 'EducationView');
const LostFoundView = lazyNamed(() => import('./components/views/LostFoundView'), 'LostFoundView');
const ChatView = lazyNamed(() => import('./components/views/ChatView'), 'ChatView');
const MapsExplorerView = lazyNamed(() => import('./components/views/MapsExplorerView'), 'MapsExplorerView');
const ProfileView = lazyNamed(() => import('./components/views/ProfileView'), 'ProfileView');
const OfferServicesView = lazyNamed(() => import('./components/views/OfferServicesView'), 'OfferServicesView');
const AdminDashboardView = lazyNamed(() => import('./components/views/AdminDashboardView'), 'AdminDashboardView');
const NotificationsView = lazyNamed(() => import('./components/views/NotificationsView'), 'NotificationsView');
const AdminNotificationsView = lazyNamed(() => import('./components/views/AdminNotificationsView'), 'AdminNotificationsView');
const FAQView = lazyNamed(() => import('./components/views/FAQView'), 'FAQView');
const CityPulseFeedView = lazyNamed(() => import('./components/views/CityPulseFeedView'), 'CityPulseFeedView');
const CityPulseDetailView = lazyNamed(() => import('./components/views/CityPulseDetailView'), 'CityPulseDetailView');
const SafetySosView = lazyNamed(() => import('./components/views/SafetySosView'), 'SafetySosView');
const SexualViolenceSupportView = lazyNamed(() => import('./components/views/SexualViolenceSupportView'), 'SexualViolenceSupportView');
const EmergencyBloodFinder = lazyNamed(() => import('./components/views/EmergencyBloodFinder'), 'EmergencyBloodFinder');
const CreateBloodRequestView = lazyNamed(() => import('./components/views/CreateBloodRequestView'), 'CreateBloodRequestView');
const DonorSettingsView = lazyNamed(() => import('./components/views/DonorSettingsView'), 'DonorSettingsView');
const DonorDetailsView = lazyNamed(() => import('./components/views/DonorDetailsView'), 'DonorDetailsView');

// Registered business marketplace
const MarketplaceView = lazyNamed(() => import('./components/marketplace/MarketplaceView'), 'MarketplaceView');
const BusinessDetail = lazyNamed(() => import('./components/marketplace/MarketplaceView'), 'BusinessDetail');

// Hyperlocal 3D Commerce & MYJPG Earn
import { CommerceProvider } from './context/CommerceContext';
import { CartProvider } from './context/CartContext';
const StoreExperienceView = lazyNamed(() => import('./components/commerce/StoreExperienceView'), 'StoreExperienceView');
const CheckoutView = lazyNamed(() => import('./components/commerce/CheckoutView'), 'CheckoutView');
const LiveDeliveryTrackingView = lazyNamed(() => import('./components/commerce/LiveDeliveryTrackingView'), 'LiveDeliveryTrackingView');
const EarnDashboardView = lazyNamed(() => import('./components/earn/EarnDashboardView'), 'EarnDashboardView');
const PartnerRegistrationView = lazyNamed(() => import('./components/earn/PartnerRegistrationView'), 'PartnerRegistrationView');
const SoftwareUpdateView = lazyNamed(() => import('./components/settings/SoftwareUpdateView'), 'SoftwareUpdateView');
import { installNativeUpdateListener, markWebBundleHealthy } from './services/updateManager';

// Lazy-loaded overlays & modals
const FiltersBottomSheet = lazyNamed(() => import('./components/common/FiltersBottomSheet'), 'FiltersBottomSheet');
const LocationSelectorModal = lazyNamed(() => import('./components/common/LocationSelectorModal'), 'LocationSelectorModal');
const WelcomeNotificationPopup = lazyNamed(() => import('./components/common/WelcomeNotificationPopup'), 'WelcomeNotificationPopup');
const AppTour = lazyNamed(() => import('./components/common/AppTour'), 'AppTour');
const CommerceCartView = lazyNamed(() => import('./components/commerce/CommerceCartView'), 'CommerceCartView');
const CommerceOrdersView = lazyNamed(() => import('./components/commerce/CommerceOrdersView'), 'CommerceOrdersView');
import { BasketLauncher } from './components/commerce/BasketLauncher';
import { MarketplaceBottomNav } from './components/commerce/MarketplaceBottomNav';
import { isAuthorizedAdminEmail, ViewType } from './types';

const MARKETPLACE_NAV_VIEWS = new Set<ViewType>([
  'shop-marketplace', 'businesses', 'business-detail', 'shop-detail', 'smart-shopping-search',
  'dining', 'dining-marketplace', 'restaurant-detail', 'dining-detail', 'smart-dining-search',
]);

const AppContent: React.FC = () => {
  // 1. ALL HOOKS MUST BE AT THE VERY TOP, UNCONDITIONAL
  const { startupRoute, currentView, replaceView, navigate, goBack, params, isFilterOpen } = useNav();
  const { user, firebaseUser, isAuthenticated, isProfileComplete, isLoading, isRedirectPending, isAuthUnavailable } = useAuth();
  const { isWithinServiceRegion, serviceAreaStatus, status: locationStatus, location, locationMode, developerAuthPending, canUseDevSimulation, isSimulating, serverSandboxLocked, isLocationSelectorOpen } = useLocation();
  const { pujaPandals, addPujaPandal, reportPandalInfo } = useApp();
  const { isBengali } = useLanguage();
  const { isOnline } = useOnlineStatus();
  const [mapsIssueReason, setMapsIssueReason] = React.useState<string | null>(null);
  const [showWelcomePopup, setShowWelcomePopup] = React.useState(false);
  const contentScrollRef = React.useRef<HTMLElement>(null);

  // A guest who chose to sign in at checkout returns to that exact step after Firebase
  // restores the session. This is an allowlisted internal route, never an arbitrary URL.
  React.useEffect(() => {
    if (isLoading || isAuthUnavailable || !isAuthenticated || !firebaseUser || !isProfileComplete) return;
    try {
      if (sessionStorage.getItem('myjpg_after_auth_route') !== 'commerce-checkout') return;
      sessionStorage.removeItem('myjpg_after_auth_route');
      if (currentView !== 'commerce-checkout') replaceView('commerce-checkout');
    } catch { /* Navigation remains available if session storage is disabled. */ }
  }, [isLoading, isAuthUnavailable, isAuthenticated, firebaseUser?.uid, isProfileComplete, currentView, replaceView]);

  React.useEffect(() => {
    installNativeUpdateListener();
    markWebBundleHealthy();
    const onQuotaExceeded = (event: Event) => {
      const reason = (event as CustomEvent<{ reason?: string }>)?.detail?.reason || 'quota';
      setMapsIssueReason(reason);
    };
    window.addEventListener('gmp-quota-exceeded', onQuotaExceeded);
    return () => window.removeEventListener('gmp-quota-exceeded', onQuotaExceeded);
  }, []);

  React.useEffect(() => {
    const guardContact = (event: MouseEvent) => {
      if (!isActiveDeveloperTestSession()) return;
      const anchor = event.target instanceof Element ? event.target.closest('a[href]') : null;
      const href = anchor?.getAttribute('href') || '';
      if (/^(tel:|sms:|mailto:|https?:\/\/(wa\.me|api\.whatsapp\.com)\/)/i.test(href)) {
        event.preventDefault();
        event.stopPropagation();
        recordSandboxOperation('contact', href);
      }
    };
    document.addEventListener('click', guardContact, true);
    return () => document.removeEventListener('click', guardContact, true);
  }, []);

  const scrollPositionsRef = React.useRef<Map<string, number>>(new Map());
  const prevViewRef = React.useRef<string>(currentView);

  // Save the active view's scroll position passively so scrolling stays 60fps on mobile.
  React.useEffect(() => {
    const el = contentScrollRef.current;
    if (!el) return;
    const onScroll = () => {
      scrollPositionsRef.current.set(prevViewRef.current, el.scrollTop);
    };
    el.addEventListener('scroll', onScroll, { passive: true });
    return () => el.removeEventListener('scroll', onScroll);
  }, []);

  // The application has one scroll owner. Reset it cleanly on route changes with instant
  // scrollTo so smooth CSS scroll-behavior never animates awkwardly from a prior route offset.
  // Restore saved Home position (City Pulse return) or the previous route scroll position.
  React.useLayoutEffect(() => {
    const scrollContainer = contentScrollRef.current;
    prevViewRef.current = currentView;
    if (!scrollContainer) return;
    if (currentView === 'home') {
      const savedCityPulseTop = consumeHomeScrollPosition();
      if (savedCityPulseTop !== null) {
        requestAnimationFrame(() => {
          contentScrollRef.current?.scrollTo({ top: savedCityPulseTop, left: 0, behavior: 'auto' });
        });
        return;
      }
      const savedHomeTop = scrollPositionsRef.current.get('home');
      if (typeof savedHomeTop === 'number' && savedHomeTop > 0) {
        requestAnimationFrame(() => {
          contentScrollRef.current?.scrollTo({ top: savedHomeTop, left: 0, behavior: 'auto' });
        });
        return;
      }
    }
    scrollContainer.scrollTo({ top: 0, left: 0, behavior: 'auto' });
  }, [currentView]);

  React.useEffect(() => {
    if (user?.role === 'admin' && currentView === 'admin-dashboard') {
      sessionStorage.setItem('jpg_splash_shown', 'true');
    }
  }, [currentView, user?.role]);

  React.useEffect(() => {
    if (serviceAreaStatus !== 'inside' || !isAuthenticated || !firebaseUser || developerAuthPending || isDeveloperTestMode()) return;
    let active = true;
    initializeUserNotifications().then(created => {
      if (active && created) setShowWelcomePopup(true);
    }).catch(() => { /* The durable server event can be retried at the next login. */ });
    return () => { active = false; };
  }, [serviceAreaStatus, isAuthenticated, firebaseUser?.uid, developerAuthPending, isSimulating, serverSandboxLocked]);

  // Smart Discover: sync profile on auth switch and capture non-sensitive view & dwell signals.
  const discoverViewRef = React.useRef<{ view: string; params: Record<string, any>; enteredAt: number }>({
    view: currentView,
    params: params || {},
    enteredAt: Date.now()
  });

  React.useEffect(() => {
    const isMinorProfile = typeof user?.age === 'number' && user.age > 0 && user.age < 18;
    void smartDiscoverService.loadProfile(firebaseUser?.uid || null, { isMinorProfile });
  }, [firebaseUser?.uid, user?.age]);

  React.useEffect(() => {
    const prev = discoverViewRef.current;
    const now = Date.now();
    if (prev.view !== currentView) {
      const dwellSec = (now - prev.enteredAt) / 1000;
      if (dwellSec >= 5) {
        smartDiscoverService.trackDwell(prev.view, dwellSec, prev.params);
      }
      discoverViewRef.current = { view: currentView, params: params || {}, enteredAt: now };
    }
    if (currentView && currentView !== 'splash') {
      smartDiscoverService.trackViewOpen(currentView, params);
    }
  }, [currentView, params]);

  const [foregroundNotice, setForegroundNotice] = React.useState<any>(null);
  const handledPush = React.useRef<string | undefined>(undefined);
  React.useEffect(() => {
    if (isLoading) return;
    let active = true;
    const uid = firebaseUser?.uid || '';
    async function reconcile() {
      await setPushAccount(uid);
      if (!active || !firebaseUser || !await getNativeNotificationPermission()) return;
      const token = await fetchNativeFcmToken();
      const credential = await firebaseUser.getIdToken();
      if (active && token) await registerTokenWithBackend(token, credential);
    }
    const refresh = () => { if (!document.hidden) void reconcile().catch(() => {}); };
    refresh();
    window.addEventListener('online', refresh);
    window.addEventListener('myjpg-native-resume', refresh);
    document.addEventListener('visibilitychange', refresh);
    return () => { active = false; window.removeEventListener('online', refresh); window.removeEventListener('myjpg-native-resume', refresh); document.removeEventListener('visibilitychange', refresh); };
  }, [isLoading, firebaseUser?.uid]);
  React.useEffect(() => {
    if (!foregroundNotice) return;
    const timer = window.setTimeout(() => setForegroundNotice(null), 8000);
    return () => window.clearTimeout(timer);
  }, [foregroundNotice]);

  const allowPushNavigation = isProfileComplete && serviceAreaStatus === 'inside' &&
    !isSimulating && !['splash','auth','onboarding','otp','phone-auth','whatsapp-auth','location-verification','location-permission-required'].includes(currentView);
  // Native Android FCM token refresh & cold/warm notification deep-link handling.
  React.useEffect(() => {
    if (isLoading || !isAuthenticated || !firebaseUser) return;

    const handleDeepLinkPayload = (payload: NativeDeepLinkPayload | null | undefined) => {
      if (!payload?.deepLink || !allowPushNavigation) return;
      if (!payload.recipientUid || payload.recipientUid !== firebaseUser.uid) return;
      const key = `${firebaseUser.uid}:${payload.notificationId || payload.deepLink}`;
      if (handledPush.current === key) return;
      handledPush.current = key;
      void acknowledgePushLink(payload.notificationId);
      if (payload.notificationId) void markNotificationRead(firebaseUser.uid, payload.notificationId).catch(() => {});
      if (payload.type === 'SMART_DISCOVER' || payload.type === 'recommendation' || payload.category) {
        smartDiscoverService.trackNotificationOpened(payload.category || null);
      }
      const parsed = payload.type === 'CITY_SAFETY'
        ? {view:'alerts',params:{id:payload.entityId}}
        : resolveDiscoverDeepLink(payload.deepLink);
      if (parsed) {
        navigate(parsed.view as ViewType, parsed.params);
      } else {
        navigate('notifications');
      }
    };

    (window as any).onMYJPGReceipt = (payload: any) => {
      if (!document.hidden && payload.recipientUid === firebaseUser.uid) setForegroundNotice(payload);
    };
    (window as any).onMYJPGDeepLink = (payload: NativeDeepLinkPayload) => {
      handleDeepLinkPayload(payload);
    };

    (window as any).onMYJPGPushToken = (newToken: string) => {
      if (typeof newToken === 'string' && newToken.length >= 20) {
        firebaseUser
          .getIdToken()
          .then((idToken) => registerTokenWithBackend(newToken, idToken))
          .catch(() => {});
      }
    };

    let active = true;
    consumePendingDeepLink()
      .then((pending) => {
        if (active && pending) handleDeepLinkPayload(pending);
      })
      .catch(() => {});

    return () => {
      active = false;
      delete (window as any).onMYJPGReceipt;
      if ((window as any).onMYJPGDeepLink) delete (window as any).onMYJPGDeepLink;
      if ((window as any).onMYJPGPushToken) delete (window as any).onMYJPGPushToken;
    };
  }, [isLoading, isAuthenticated, firebaseUser?.uid, navigate, allowPushNavigation]);

  // Unified Router & Protection State Machine
  React.useEffect(() => {
    // 1. Wait for Firebase Auth & Profile restore and active test-mode transitions to finish
    if (isLoading || isAuthUnavailable || developerAuthPending || locationMode === 'TEST_INITIALIZING' || locationMode === 'TEST_EXITING') return;

    // SplashScreen owns its timed transition so its branded three-dot animation is always
    // visible. Do not replace it immediately when Firebase restores its initial state.
    if (currentView === 'splash') return;

    const publicAuthViews = ['onboarding', 'auth', 'phone-auth', 'whatsapp-auth', 'otp'];
    const isPublicAuthView = publicAuthViews.includes(currentView);
    console.info(`[AUTH ${new Date().toISOString()}] route guard`, {
      currentView,
      uid: firebaseUser?.uid || null,
      authenticated: isAuthenticated,
      profileComplete: isProfileComplete,
      locationStatus: serviceAreaStatus,
      developerTestMode: isSimulating,
    });

    if (['safety-sos', 'sexual-violence-support', 'emergency'].includes(currentView)) return;
    if (serviceAreaStatus !== 'inside') return;
    if (['outside-area', 'location-verification', 'location-permission-required'].includes(currentView)) {
      replaceView(!isAuthenticated ? 'onboarding' : !isProfileComplete ? 'profile-setup' : 'home');
      return;
    }

    // B. Unauthenticated Users trying to access protected views
    if (!isAuthenticated) {
      if (!isPublicAuthView && currentView !== 'outside-area' && !canExploreCommerceAsGuest(currentView) &&
          !canExploreAsGuest(currentView, isSimulating || sessionStorage.getItem('myjpg_guest_browsing') === 'true')) {
        console.log(`[AUTH] routing decision: ${currentView} (unauthenticated) -> onboarding`);
        replaceView('onboarding');
      }
      return;
    }

    // Approved developers can inspect existing authentication screens without signing out.
    if (canUseDevSimulation && params.developerInspect === true && isPublicAuthView) return;

    // C. Authenticated Citizens with Incomplete Profile
    if (!isProfileComplete) {
      if (currentView !== 'profile-setup' && currentView !== 'profile-onboarding') {
        console.log(`[AUTH] routing decision: ${currentView} (profile incomplete) -> profile-setup`);
        replaceView('profile-setup');
      }
      return;
    }

    if (isPublicAuthView) replaceView('home');

  }, [isLoading, isAuthUnavailable, isAuthenticated, isProfileComplete, currentView, replaceView, serviceAreaStatus, locationMode, developerAuthPending, canUseDevSimulation, isSimulating, params.developerInspect]);

  const isOfficialAdmin = user?.role === 'admin' || isAuthorizedAdminEmail(user?.email || firebaseUser?.email);
  const isSplashActive = currentView === 'splash';
  const postSplashView = resolvePostSplashView({
    isAuthenticated,
    isOfficialAdmin,
    isProfileComplete,
    serviceAreaStatus
  });
  const shouldBypassAuthView =
    !isLoading &&
    isAuthenticated &&
    serviceAreaStatus === 'inside' &&
    ['onboarding', 'auth', 'phone-auth', 'whatsapp-auth', 'otp'].includes(currentView) &&
    !(canUseDevSimulation && params.developerInspect === true);

  const activeMainView: ViewType = isSplashActive
    ? (isLoading ? 'splash' : postSplashView)
    : shouldBypassAuthView
      ? (isProfileComplete ? 'home' : 'profile-setup')
      : currentView;

  const hideBottomNavViews = [
    'splash',
    'onboarding',
    'auth',
    'phone-auth',
    'whatsapp-auth',
    'otp',
    'profile-setup',
    'profile-onboarding',
    'location-permission',
    'outside-area',
    'location-permission-required',
    'location-verification',
    'safety-sos',
    'sexual-violence-support',
    'chat',
    'admin-dashboard',
    'admin-notifications',
    'maps-explorer',
    'virtual-store', 'commerce-cart', 'commerce-checkout', 'delivery-tracking',
    'shop-marketplace', 'businesses', 'business-detail', 'shop-detail', 'smart-shopping-search',
    'dining', 'dining-marketplace', 'restaurant-detail', 'dining-detail', 'smart-dining-search'
  ];
  const showBottomNav = !hideBottomNavViews.includes(activeMainView);

  const isExemptView =
    ['onboarding', 'auth', 'phone-auth', 'whatsapp-auth', 'otp', 'profile-setup', 'profile-onboarding'].includes(currentView) ||
    currentView === 'outside-area' ||
    currentView === 'safety-sos' ||
    currentView === 'sexual-violence-support' ||
    currentView === 'splash' ||
    currentView === 'admin-dashboard' ||
    currentView === 'admin-notifications';

  // 3. CONDITIONAL EARLY RETURNS (Must be AFTER all hooks)

  const locationGate = startupLocationGate(serviceAreaStatus, locationStatus);
  React.useEffect(() => {
    if (import.meta.env.DEV) console.debug('[location] route decision', { currentView, locationGate, locationStatus, isSimulating });
  }, [currentView, locationGate, locationStatus, isSimulating]);
  const emergencyResourceView = ['safety-sos', 'sexual-violence-support', 'emergency'].includes(currentView);
  // The location provider resolves in parallel with auth under the branded cold-start
  // splash. Returning the location gate here used to cover the splash on Android.
  if (!isSplashActive && !emergencyResourceView && locationGate) {
    return <div className="w-full min-h-screen flex flex-col">
      <main className="flex-1 w-full">
        {locationGate === 'verifying' ? <LocationVerificationView /> : locationGate === 'permission'
          ? <LocationPermissionRequiredView onNavigate={navigate} /> : <OutsideAreaView onNavigate={navigate} />}
      </main>
      {foregroundNotice && foregroundNotice.recipientUid === firebaseUser?.uid && !isSplashActive && (
        <aside role="status" className="absolute inset-x-3 top-[max(0.75rem,env(safe-area-inset-top))] z-50 mx-auto max-w-md rounded-2xl border border-blue-200 bg-white p-4 text-blue-950 shadow-lg dark:border-blue-800 dark:bg-slate-900 dark:text-white animate-in slide-in-from-top">
          <button aria-label="Dismiss notification" className="float-right px-2" onClick={() => setForegroundNotice(null)}>×</button>
          <strong>{foregroundNotice.title}</strong><p className="text-sm">{foregroundNotice.body}</p>
          <button className="mt-2 text-sm font-semibold text-blue-600 dark:text-blue-300" onClick={() => {
            (window as any).onMYJPGDeepLink?.(foregroundNotice);
            setForegroundNotice(null);
          }}>View update</button>
        </aside>
      )}
      <React.Suspense fallback={null}>{isLocationSelectorOpen && <LocationSelectorModal />}</React.Suspense>
      <Toast />
    </div>;
  }

  // Loading / Redirect states (avoid flashing Get Started / Sign In while a persisted account restores)
  const hasPersistedProfile = (() => {
    try {
      return Boolean(localStorage.getItem('jpg_user_profile'));
    } catch {
      return false;
    }
  })();
  const isAuthScreenLoading = isLoading && ['onboarding', 'auth', 'phone-auth', 'whatsapp-auth', 'otp'].includes(currentView) && hasPersistedProfile && params.developerInspect !== true;
  if ((isLoading && !emergencyResourceView && isRedirectPending) || isAuthScreenLoading) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-[#FAF8F5] dark:bg-[#020617] transition-colors">
        <div className="flex flex-col items-center gap-6">
          <div className="relative flex flex-col items-center">
            <div className="relative mb-8">
              <BeautifulLoader size={120} className="scale-110" />
              <div className="absolute inset-0 flex items-center justify-center">
                <JPGLogo size="md" showText={false} outline={false} />
              </div>
            </div>
          </div>
          <div className="text-center space-y-3">
            <p className="text-sm font-black text-blue-600 dark:text-blue-400 animate-pulse tracking-[0.2em] uppercase">
              {isRedirectPending ? 'Authenticating' : 'Loading'}
            </p>
            <h2 className="text-lg font-bold text-slate-800 dark:text-slate-200">
              {isRedirectPending ? 'Completing Sign-in' : 'Restoring Your Session'}
            </h2>
          </div>
        </div>
      </div>
    );
  }

  const renderView = (viewToRender: ViewType) => {
    switch (viewToRender) {
      case 'splash':
        return <div className="w-full min-h-full flex-1 bg-[#0A3B99]" />;
      case 'onboarding':
        return <OnboardingView />;
      case 'auth':
        return <AuthView />;
      case 'phone-auth':
        return <PhoneAuthView />;
      case 'whatsapp-auth':
        return <WhatsAppAuthView />;
      case 'otp':
        return <OTPView />;
      case 'profile-setup':
        return <ProfileSetupView />;
      case 'profile-onboarding':
      case 'location-permission':
        return <ProfileSetupView />;
      case 'outside-area':
        return <OutsideAreaView onNavigate={navigate} />;
      case 'location-verification':
        return <LocationVerificationView />;
      case 'location-permission-required':
        return <LocationPermissionRequiredView onNavigate={navigate} />;
      case 'safety-sos':
        return <SafetySosView onBack={goBack} onNavigate={navigate} />;
      case 'sexual-violence-support':
        return <SexualViolenceSupportView onBack={goBack} onNavigate={navigate} />;
      case 'home':
        return <HomeView />;
      case 'nearby':
        return <NearbyView />;
      case 'discover':
        return <DiscoverView />;
      case 'workers':
        return <WorkersView />;
      case 'worker-detail':
        return <WorkerDetailView />;
      case 'worker-request':
      case 'worker-request-tracking':
        return <WorkerRequestModalView />;
      case 'report-problem':
        return <ReportProblemView />;
      case 'report-tracking':
        return <ReportTrackingView />;
      case 'alerts':
        return <AlertsMapView />;
      case 'emergency':
        return <EmergencyView />;
      case 'medical':
      case 'doctor-detail':
      case 'hospital-detail':
      case 'pharmacy':
        return <MedicalView />;
      case 'connect':
      case 'connect-post-detail':
        return <ConnectView />;
      case 'blood':
      case 'blood-request':
      case 'blood-donors':
        return <BloodView />;
      case 'blood-camp-detail':
        return <CampDetailsView />;
      case 'emergency-blood-finder':
        return <EmergencyBloodFinder />;
      case 'create-blood-request':
        return <CreateBloodRequestView />;
      case 'donor-settings':
        return <DonorSettingsView />;
      case 'donor-details':
        return <DonorDetailsView />;
      case 'jobs':
      case 'job-detail':
      case 'job-apply':
      case 'post-job':
      case 'my-applications':
      case 'employer-dashboard':
      case 'saved-jobs':
      case 'job-seeker-profile':
        return <JobsView />;
      case 'vehicle':
      case 'vehicle-services':
      case 'vehicle-request':
        return <VehicleServicesView />;
      case 'animal':
      case 'animal-care':
        return <AnimalCareView />;
      case 'rentals':
      case 'rental-detail':
      case 'list-property':
        return <RentalsMarketplaceView />;

      case 'dining':
      case 'dining-marketplace':
      case 'smart-dining-search':
      case 'add-restaurant':
      case 'restaurant-dashboard':
        return <MarketplaceView key="food" type="food" />;
      case 'restaurant-detail':
      case 'dining-detail':
        return <BusinessDetail key="food" type="food" />;

      case 'businesses':
      case 'shop-marketplace':
      case 'add-shop':
      case 'merchant-dashboard':
      case 'smart-shopping-search':
        return <MarketplaceView key="shop" type="shop" />;
      case 'business-detail':
      case 'shop-detail':
        return <BusinessDetail key="shop" type="shop" />;
      case 'virtual-store':
        return <StoreExperienceView />;
      case 'commerce-cart':
        return <CommerceCartView />;
      case 'commerce-checkout':
        return <CheckoutView />;
      case 'commerce-orders':
        return <CommerceOrdersView />;
      case 'delivery-tracking':
        return <LiveDeliveryTrackingView />;
      case 'earn-dashboard':
        return <EarnDashboardView />;
      case 'earn-register':
        return <PartnerRegistrationView />;
      case 'software-update':
        return <SoftwareUpdateView />;
      case 'transport':
        return <TransportView />;
      case 'courier':
        return <CourierSectionView />;
      case 'education':
        return <EducationView />;
      case 'government':
        return <GovernmentServicesView />;
      case 'krishi-connect':
        return <KrishiConnectView />;
      case 'banks-atms':
        return <BanksAtmsView />;
      case 'lost-found':
        return <LostFoundView />;
      case 'maps-explorer':
        return <MapsExplorerView />;
      case 'chat':
      case 'messages':
        return <ChatView />;
      case 'profile':
      case 'volunteer':
      case 'settings':
        return <ProfileView />;
      case 'notifications':
        return <NotificationsView />;
      case 'offer-services':
        return <OfferServicesView />;
      case 'admin-dashboard':
        return <AdminDashboardView />;
      case 'admin-notifications':
        return <AdminNotificationsView />;
      case 'faq':
        return <FAQView />;
      case 'city-pulse':
        return <CityPulseFeedView onBack={goBack} onNavigate={navigate} />;
      case 'city-pulse-detail':
        return <CityPulseDetailView />;
      default:
        return <HomeView />;
    }
  };

  const isPostLogin = !['splash', 'onboarding', 'auth', 'phone-auth', 'whatsapp-auth', 'otp', 'profile-setup', 'profile-onboarding'].includes(currentView);

  // Admin Dashboard uses its own dedicated desktop/mobile sidebar + scroll layout without motion transforms
  if (currentView === 'admin-dashboard') {
    return (
      <div id="app-root-scroll" className="app-root-safe-area w-full h-screen h-[100dvh] bg-[#FAF8F5] text-[#0F172A] flex flex-col relative overflow-hidden">
        <AnimatePresence>
          {!isOnline && <OfflineView />}
        </AnimatePresence>
        <div className={`flex-1 min-h-0 w-full overflow-hidden ${!isOnline ? 'hidden' : ''}`}>
          <React.Suspense fallback={<div className="w-full h-full flex items-center justify-center"><BeautifulLoader size={64} /></div>}>
            <AdminDashboardView />
          </React.Suspense>
        </div>

        {foregroundNotice && foregroundNotice.recipientUid === firebaseUser?.uid && !isSplashActive && (
        <aside role="status" className="absolute inset-x-3 top-[max(0.75rem,env(safe-area-inset-top))] z-50 mx-auto max-w-md rounded-2xl border border-blue-200 bg-white p-4 text-blue-950 shadow-lg dark:border-blue-800 dark:bg-slate-900 dark:text-white animate-in slide-in-from-top">
          <button aria-label="Dismiss notification" className="float-right px-2" onClick={() => setForegroundNotice(null)}>×</button>
          <strong>{foregroundNotice.title}</strong><p className="text-sm">{foregroundNotice.body}</p>
          <button className="mt-2 text-sm font-semibold text-blue-600 dark:text-blue-300" onClick={() => {
            (window as any).onMYJPGDeepLink?.(foregroundNotice);
            setForegroundNotice(null);
          }}>View update</button>
        </aside>
      )}
      <Toast />
      </div>
    );
  }

  return (
    <div id="app-root-scroll" className="app-root-safe-area w-full h-screen h-[100dvh] bg-[#FAF8F5] dark:bg-[#020617] text-[#0F172A] dark:text-[#F8FAFC] flex flex-col relative transition-colors overflow-hidden">
      {mapsIssueReason && mapsIssueReason !== 'quota' && (
        <div
          role="alert"
          className="sticky top-0 z-50 flex items-center justify-between gap-4 bg-amber-100 border-b border-amber-300 px-4 py-2.5 text-sm text-amber-950 shrink-0"
        >
          <span>
            {mapsIssueReason === 'referer' ? (
              <>
                <strong>Maps Access Restricted:</strong> This origin is not yet authorized on the Google Maps API key. Other MYJPG features continue to work normally.
              </>
            ) : mapsIssueReason === 'key' || mapsIssueReason === 'auth' ? (
              <>
                <strong>Maps Key Issue:</strong> Google Maps could not authenticate the configured API key. Other MYJPG features continue to work normally.
              </>
            ) : mapsIssueReason === 'billing' ? (
              <>
                <strong>Maps Billing Unavailable:</strong> Google Maps billing is inactive for this project. Other MYJPG features continue to work normally.
              </>
            ) : (
              <>
                <strong>Maps Limit Reached:</strong> Google Maps temporarily reached a rate or billing limit. Other MYJPG features continue to work normally.
              </>
            )}
          </span>
          <button
            type="button"
            onClick={() => setMapsIssueReason(null)}
            className="shrink-0 rounded px-2 py-0.5 text-xs font-medium text-amber-900 hover:bg-amber-200 cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      <AnimatePresence>
        {!isOnline && <OfflineView />}
      </AnimatePresence>

      <main
        ref={contentScrollRef}
        className={`app-content-scroll flex-1 min-h-0 w-full overflow-x-hidden overflow-y-auto ${isBengali ? 'font-bengali' : ''} ${!isOnline ? 'hidden' : ''}`}
        data-lang={isBengali ? 'bn' : 'en'}
      >
        <AnimatePresence mode="wait">
          <motion.div
            key={activeMainView}
            initial={isSplashActive ? false : { opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16, ease: 'easeOut' }}
            className="app-route w-full min-h-full flex flex-col"
          >
            <React.Suspense fallback={<div className="w-full flex-1 flex items-center justify-center py-20"><BeautifulLoader size={56} /></div>}>
              {renderView(activeMainView)}
            </React.Suspense>
          </motion.div>
        </AnimatePresence>
      </main>

      {MARKETPLACE_NAV_VIEWS.has(currentView) &&
        <BasketLauncher aboveBottomNav={isOnline} />}

      {isOnline && MARKETPLACE_NAV_VIEWS.has(activeMainView) && <MarketplaceBottomNav />}
      {showBottomNav && isOnline && <BottomNav />}

      {/* Seamless Branded Splash Overlay on Fresh Launch */}
      {isSplashActive && (
        <SplashScreen
          onComplete={(nextView) => {
            const requested = startupRoute?.view === 'discover' ? { view: 'discover', params: {} }
              : resolveDiscoverDeepLink(startupRoute?.view);
            if (nextView === 'home' && requested && startupRoute) {
              replaceView(requested.view as ViewType, { ...requested.params, ...startupRoute.params });
            } else {
              replaceView(nextView);
            }
          }}
        />
      )}

      {/* Global Modals & Sheets */}
      <React.Suspense fallback={null}>{isLocationSelectorOpen && <LocationSelectorModal />}</React.Suspense>
      {isOnline && (
        <React.Suspense fallback={null}>
          {isFilterOpen && <FiltersBottomSheet />}
          {!isSplashActive && <AppTour />}
          {!isSplashActive && showWelcomePopup && user && (
            <WelcomeNotificationPopup
              userName={user.name || 'Citizen'}
              onClose={() => setShowWelcomePopup(false)}
              isBengali={isBengali}
            />
          )}
        </React.Suspense>
      )}

      {foregroundNotice && foregroundNotice.recipientUid === firebaseUser?.uid && !isSplashActive && (
        <aside role="status" className="absolute inset-x-3 top-[max(0.75rem,env(safe-area-inset-top))] z-50 mx-auto max-w-md rounded-2xl border border-blue-200 bg-white p-4 text-blue-950 shadow-lg dark:border-blue-800 dark:bg-slate-900 dark:text-white animate-in slide-in-from-top">
          <button aria-label="Dismiss notification" className="float-right px-2" onClick={() => setForegroundNotice(null)}>×</button>
          <strong>{foregroundNotice.title}</strong><p className="text-sm">{foregroundNotice.body}</p>
          <button className="mt-2 text-sm font-semibold text-blue-600 dark:text-blue-300" onClick={() => {
            (window as any).onMYJPGDeepLink?.(foregroundNotice);
            setForegroundNotice(null);
          }}>View update</button>
        </aside>
      )}
      <Toast />
    </div>
  );
};

export default function App() {
  return (
    <ErrorBoundary>
      <ExpoProvider>
        <ThemeProvider>
          <LanguageProvider>
            <AuthProvider>
              <LocationProvider>
                <SafetyProvider>
                  <NavigationProvider>
                    <AppProvider>
                      <CartProvider>
                        <CommerceProvider><AppContent /></CommerceProvider>
                      </CartProvider>
                    </AppProvider>
                  </NavigationProvider>
                </SafetyProvider>
              </LocationProvider>
            </AuthProvider>
          </LanguageProvider>
        </ThemeProvider>
      </ExpoProvider>
    </ErrorBoundary>
  );
}
