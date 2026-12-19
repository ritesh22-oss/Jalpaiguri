import { isDeveloperTestMode, recordSandboxOperation } from './lib/developerTestMode';
import { DeveloperModePanel } from './components/common/DeveloperAccess';
import React, { Component, ErrorInfo, ReactNode } from 'react';
import { AnimatePresence, motion } from 'motion/react';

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
      return (
        <div style={{ padding: '20px', color: 'red', backgroundColor: 'white', zIndex: 9999, position: 'absolute', inset: 0 }}>
          <h1>Something went wrong.</h1>
          <pre>{this.state.error?.message}</pre>
          <pre>{this.state.error?.stack}</pre>
        </div>
      );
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

// Views
import { SplashScreen, resolvePostSplashView } from './components/views/SplashScreen';
import { OnboardingView } from './components/views/OnboardingView';
import { AuthView } from './components/views/AuthView';
import { PhoneAuthView } from './components/views/PhoneAuthView';
import { OTPView } from './components/views/OTPView';
import { ProfileSetupView } from './components/views/ProfileSetupView';
import { ProfileOnboardingView } from './components/views/ProfileOnboardingView';
import { HomeView } from './components/views/HomeView';
import { NearbyView } from './components/views/NearbyView';
import { DiscoverView } from './components/views/DiscoverView';
import { WorkersView } from './components/views/WorkersView';
import { WorkerDetailView } from './components/views/WorkerDetailView';
import { WorkerRequestModalView } from './components/views/WorkerRequestModalView';
import { ReportProblemView } from './components/views/ReportProblemView';
import { ReportTrackingView } from './components/views/ReportTrackingView';
import { AlertsMapView } from './components/views/AlertsMapView';
import { EmergencyView } from './components/views/EmergencyView';
import { MedicalView } from './components/views/MedicalView';
import { BloodView } from './components/views/BloodView';
import { JobsView } from './components/views/JobsView';
import { VehicleView } from './components/views/VehicleView';
import { RentalsView } from './components/views/RentalsView';
import { BusinessesView } from './components/views/BusinessesView';
import { GovernmentServicesView } from './components/views/GovernmentServicesView';
import { BanksAtmsView } from './components/views/BanksAtmsView';
import { TransportView } from './components/transport/TransportView';
import { CourierSectionView } from './components/courier/CourierView';
import { EducationView } from './components/education/EducationView';
import { LostFoundView } from './components/views/LostFoundView';
import { ChatView } from './components/views/ChatView';
import { MapsExplorerView } from './components/views/MapsExplorerView';
import { ProfileView } from './components/views/ProfileView';
import { OfferServicesView } from './components/views/OfferServicesView';
import { AdminDashboardView } from './components/views/AdminDashboardView';
import { NotificationsView } from './components/views/NotificationsView';
import { AdminNotificationsView } from './components/views/AdminNotificationsView';
import { WelcomeNotificationPopup } from './components/common/WelcomeNotificationPopup';
import { checkAndCreateWelcomeNotification } from './services/notificationService';
import { FAQView } from './components/views/FAQView';
import { OutsideAreaView } from './components/views/OutsideAreaView';
import { LocationPermissionRequiredView } from './components/views/LocationPermissionRequiredView';
import { SafetySosView } from './components/views/SafetySosView';
import { SexualViolenceSupportView } from './components/views/SexualViolenceSupportView';
import { EmergencyBloodFinder } from './components/views/EmergencyBloodFinder';
import { CreateBloodRequestView } from './components/views/CreateBloodRequestView';
import { DonorSettingsView } from './components/views/DonorSettingsView';
import { DonorDetailsView } from './components/views/DonorDetailsView';
import { ThemeProvider } from './context/ThemeContext';

// Shop Marketplace & Merchant Platform

// Dining Marketplace & Restaurant Owner Platform
import { DiningMarketplaceView } from './components/dining/DiningMarketplaceView';
import { RestaurantDetailView } from './components/dining/RestaurantDetailView';
import { AddRestaurantWizardView } from './components/dining/AddRestaurantWizardView';
import { RestaurantDashboardView } from './components/dining/RestaurantDashboardView';

import { ShopMarketplaceView } from './components/shops/ShopMarketplaceView';
import { ShopDetailView } from './components/shops/ShopDetailView';
import { AddShopWizardView } from './components/shops/AddShopWizardView';
import { MerchantDashboardView } from './components/shops/MerchantDashboardView';
import { SmartShoppingSearchView } from './components/shops/SmartShoppingSearchView';

// Common Components & Modals
import { BottomNav } from './components/common/BottomNav';
import { FiltersBottomSheet } from './components/common/FiltersBottomSheet';
import { LocationSelectorModal } from './components/common/LocationSelectorModal';
import { Toast } from './components/common/Toast';
import { Loader2 } from 'lucide-react';
import { JPGLogo } from './components/common/JPGLogo';
import { useOnlineStatus } from './hooks/useOnlineStatus';
import { OfflineView } from './components/common/OfflineView';
import { BeautifulLoader } from './components/common/BeautifulLoader';
import { AppTour } from './components/common/AppTour';
import { isAuthorizedAdminEmail, ViewType } from './types';

const AppContent: React.FC = () => {
  // 1. ALL HOOKS MUST BE AT THE VERY TOP, UNCONDITIONAL
  const { currentView, replaceView, navigate, goBack, params } = useNav();
  const { user, firebaseUser, isAuthenticated, isProfileComplete, isLoading, isRedirectPending } = useAuth();
  const { isWithinServiceRegion, serviceAreaStatus, status: locationStatus, location, developerAuthPending, canUseDevSimulation, isSimulating } = useLocation();
  const { pujaPandals, addPujaPandal, reportPandalInfo } = useApp();
  const { isBengali } = useLanguage();
  const { isOnline } = useOnlineStatus();
  const [quotaExceeded, setQuotaExceeded] = React.useState(false);
  const [showWelcomePopup, setShowWelcomePopup] = React.useState(false);
  const contentScrollRef = React.useRef<HTMLElement>(null);

  React.useEffect(() => {
    const onQuotaExceeded = () => setQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', onQuotaExceeded);
    return () => window.removeEventListener('gmp-quota-exceeded', onQuotaExceeded);
  }, []);

  React.useEffect(() => {
    const guardContact = (event: MouseEvent) => {
      if (!isDeveloperTestMode()) return;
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

  // The application has one scroll owner. Reset it when changing routes so content from a
  // previously scrolled route can never appear behind the next route's sticky header.
  React.useLayoutEffect(() => {
    const scrollContainer = contentScrollRef.current;
    if (scrollContainer) {
      scrollContainer.scrollTop = 0;
      scrollContainer.scrollLeft = 0;
    }
  }, [currentView]);

  React.useEffect(() => {
    if (user?.role === 'admin' && currentView === 'admin-dashboard') {
      sessionStorage.setItem('jpg_splash_shown', 'true');
    }
  }, [currentView, user?.role]);

  React.useEffect(() => {
    const isTourDone = user?.tourCompleted || localStorage.getItem('jpg_has_seen_tour') === 'true';
    if (isAuthenticated && isProfileComplete && user && user.id && isTourDone) {
      checkAndCreateWelcomeNotification({
        id: user.id,
        name: user.name || 'Citizen',
        language: isBengali ? 'বাংলা' : 'English'
      }).then((isNew) => {
        if (isNew) {
          setShowWelcomePopup(true);
        }
      });
    }
  }, [isAuthenticated, isProfileComplete, user, user?.tourCompleted, isBengali]);

  // Unified Router & Protection State Machine
  React.useEffect(() => {
    // 1. Wait for Firebase Auth & Profile restore to finish
    if (isLoading || developerAuthPending) return;

    // SplashScreen owns its timed transition so its branded three-dot animation is always
    // visible. Do not replace it immediately when Firebase restores its initial state.
    if (currentView === 'splash') return;

    const publicAuthViews = ['onboarding', 'auth', 'phone-auth', 'otp'];
    const isPublicAuthView = publicAuthViews.includes(currentView);

    // B. Unauthenticated Users trying to access protected views
    if (!isAuthenticated) {
      if (!isPublicAuthView && currentView !== 'outside-area') {
        console.log(`[AUTH] routing decision: ${currentView} (unauthenticated) -> onboarding`);
        replaceView('onboarding');
      }
      return;
    }

    if (canUseDevSimulation && !isSimulating && ['onboarding', 'outside-area', 'auth'].includes(currentView)) return;

    // Approved developers can inspect existing authentication screens without signing out.
    if (canUseDevSimulation && params.developerInspect === true && isPublicAuthView) return;

    // Check if authenticated user is the designated municipal administrator
    const isOfficialAdmin = user?.role === 'admin' || isAuthorizedAdminEmail(user?.email || firebaseUser?.email);

    // D. Designated Municipal Administrator: Always route directly to Admin Dashboard from auth screens,
    // and exempt from citizen profile setup & service area geofence.
    if (isOfficialAdmin) {
      if (isPublicAuthView) {
        console.log(`[AUTH] routing decision: ${currentView} (municipal admin) -> admin-dashboard`);
        replaceView('admin-dashboard');
      }
      return;
    }

    // C. Authenticated Citizens with Incomplete Profile
    if (!isProfileComplete) {
      if (currentView !== 'profile-setup' && currentView !== 'profile-onboarding') {
        console.log(`[AUTH] routing decision: ${currentView} (profile incomplete) -> profile-setup`);
        replaceView('profile-setup');
      }
      return;
    }

    // D. Authenticated Citizens with Complete Profile on Auth/Onboarding Screens
    if (isPublicAuthView) {
      if (serviceAreaStatus === 'outside') {
        console.log(`[AUTH] routing decision: ${currentView} (authenticated outside) -> outside-area`);
        replaceView('outside-area');
      } else {
        console.log(`[AUTH] routing decision: ${currentView} (authenticated inside) -> home`);
        replaceView('home');
      }
      return;
    }

    // E. Service Area Guard: Route authenticated users outside Jalpaiguri to outside-area unless on exempt views
    const exemptFromOutsideView = [
      'outside-area',
      'profile-setup',
      'profile-onboarding',
      'safety-sos',
      'sexual-violence-support',
      'profile',
      'admin-dashboard',
      'admin-notifications'
    ];
    if (serviceAreaStatus === 'outside' && !exemptFromOutsideView.includes(currentView)) {
      console.log(`[AUTH] routing decision: ${currentView} (outside service area) -> outside-area`);
      replaceView('outside-area');
      return;
    }

    // F. Service Area Transition (User on outside-area screen moves inside Jalpaiguri)
    if (serviceAreaStatus === 'inside' && currentView === 'outside-area') {
      console.log(`[AUTH] routing decision: outside-area (entered service area) -> home`);
      replaceView('home');
    }
  }, [isLoading, isAuthenticated, isProfileComplete, currentView, replaceView, user?.role, user?.email, firebaseUser?.email, serviceAreaStatus, developerAuthPending, canUseDevSimulation, isSimulating, params.developerInspect]);
  
  const isOfficialAdmin = user?.role === 'admin' || isAuthorizedAdminEmail(user?.email || firebaseUser?.email);
  const isSplashActive = currentView === 'splash';
  const postSplashView = resolvePostSplashView({
    isAuthenticated,
    isOfficialAdmin,
    isProfileComplete,
    serviceAreaStatus
  });
  const activeMainView: ViewType = isSplashActive
    ? (isLoading ? 'splash' : postSplashView)
    : currentView;

  const hideBottomNavViews = [
    'splash',
    'onboarding',
    'auth',
    'phone-auth',
    'otp',
    'profile-setup',
    'profile-onboarding',
    'location-permission',
    'outside-area',
    'location-permission-required',
    'safety-sos',
    'sexual-violence-support',
    'chat',
    'admin-dashboard',
    'admin-notifications',
    'add-shop'
  ];
  const showBottomNav = !hideBottomNavViews.includes(activeMainView);

  const isExemptView =
    ['onboarding', 'auth', 'phone-auth', 'otp', 'profile-setup', 'profile-onboarding'].includes(currentView) ||
    currentView === 'outside-area' ||
    currentView === 'safety-sos' ||
    currentView === 'sexual-violence-support' ||
    currentView === 'splash' ||
    currentView === 'admin-dashboard' ||
    currentView === 'admin-notifications';

  // 3. CONDITIONAL EARLY RETURNS (Must be AFTER all hooks)
  
  // Location bypass (admins and exempt routes are never blocked)
  if (!isLoading && !developerAuthPending && serviceAreaStatus === 'outside' && !isExemptView && !isOfficialAdmin) {
    return (
      <div className="w-full min-h-screen flex flex-col">
        <main className="flex-1 w-full">
          <OutsideAreaView onNavigate={navigate} />
        </main>
        <DeveloperModePanel />
        <Toast />
      </div>
    );
  }

  if (!isLoading && !developerAuthPending && (locationStatus === 'denied' || locationStatus === 'permission_denied') && !isExemptView && !isOfficialAdmin) {
    return (
      <div className="w-full min-h-screen flex flex-col">
        <main className="flex-1 w-full">
          <LocationPermissionRequiredView onNavigate={navigate} />
        </main>
        <DeveloperModePanel />
        <Toast />
      </div>
    );
  }

  if (!isExemptView && !isOfficialAdmin && serviceAreaStatus === 'pending') {
    return <div className="min-h-screen flex items-center justify-center"><p>Verifying device location…</p><DeveloperModePanel /></div>;
  }

  // Loading / Redirect states
  if (isLoading) {
    if (isRedirectPending) {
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
                {isRedirectPending ? 'Completing Sign-in' : 'Loading App'}
              </h2>
            </div>
          </div>
        </div>
      );
    }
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
      case 'otp':
        return <OTPView />;
      case 'profile-setup':
        return <ProfileSetupView />;
      case 'profile-onboarding':
      case 'location-permission':
        return <ProfileSetupView />;
      case 'outside-area':
        return <OutsideAreaView onNavigate={navigate} />;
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
      case 'blood':
      case 'blood-request':
      case 'blood-donors':
        return <BloodView />;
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
        return <JobsView />;
      case 'vehicle':
      case 'vehicle-request':
      case 'animal':
        return <VehicleView />;
      case 'rentals':
      case 'rental-detail':
      case 'list-property':
        return <RentalsView />;

      case 'dining':
      case 'dining-marketplace':
        return <DiningMarketplaceView />;
      case 'restaurant-detail':
      case 'dining-detail':
        return <RestaurantDetailView />;
      case 'add-restaurant':
        return <AddRestaurantWizardView />;
      case 'restaurant-dashboard':
        return <RestaurantDashboardView />;

      case 'businesses':
      case 'shop-marketplace':
        return <ShopMarketplaceView />;
      case 'business-detail':
      case 'shop-detail':
        return <ShopDetailView />;
      case 'add-shop':
        return <AddShopWizardView />;
      case 'merchant-dashboard':
        return <MerchantDashboardView />;
      case 'smart-shopping-search':
        return <SmartShoppingSearchView />;
      case 'transport':
        return <TransportView />;
      case 'courier':
        return <CourierSectionView />;
      case 'education':
        return <EducationView />;
      case 'government':
        return <GovernmentServicesView />;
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
      default:
        return <HomeView />;
    }
  };

  const isPostLogin = !['splash', 'onboarding', 'auth', 'phone-auth', 'otp', 'profile-setup', 'profile-onboarding'].includes(currentView);

  // Admin Dashboard uses its own dedicated desktop/mobile sidebar + scroll layout without motion transforms
  if (currentView === 'admin-dashboard') {
    return (
      <div id="app-root-scroll" className="app-root-safe-area w-full h-screen h-[100dvh] bg-[#FAF8F5] text-[#0F172A] flex flex-col relative overflow-hidden">
        <AnimatePresence>
          {!isOnline && <OfflineView />}
        </AnimatePresence>
        <div className={`flex-1 min-h-0 w-full overflow-hidden ${!isOnline ? 'hidden' : ''}`}>
          <AdminDashboardView />
        </div>
        <DeveloperModePanel />
        <Toast />
      </div>
    );
  }

  return (
    <div id="app-root-scroll" className="app-root-safe-area w-full h-screen h-[100dvh] bg-[#FAF8F5] dark:bg-[#020617] text-[#0F172A] dark:text-[#F8FAFC] flex flex-col relative transition-colors overflow-hidden">
      {quotaExceeded && (
        <div
          role="alert"
          className="sticky top-0 z-50 flex items-center justify-between gap-4 bg-amber-100 border-b border-amber-300 px-4 py-2.5 text-sm text-amber-950 shrink-0"
        >
          <span>
            <strong>Demo Quota Reached:</strong> This session&apos;s demo Google Maps key has reached its usage limit. If you plan to deploy or continue developing this app, ask the agent to switch to a Google Cloud project with billing enabled or configure your own Maps API key.
          </span>
          <button
            type="button"
            onClick={() => setQuotaExceeded(false)}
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
            {renderView(activeMainView)}
          </motion.div>
        </AnimatePresence>
      </main>

      {showBottomNav && isOnline && <BottomNav />}

      {/* Seamless Branded Splash Overlay on Fresh Launch */}
      {isSplashActive && (
        <SplashScreen
          onComplete={(nextView) => {
            replaceView(nextView);
          }}
        />
      )}

      {/* Global Modals & Sheets */}
      {isOnline && (
        <>
          <LocationSelectorModal />
          <FiltersBottomSheet />
          {!isSplashActive && <AppTour />}
          {!isSplashActive && showWelcomePopup && user && (
            <WelcomeNotificationPopup
              userName={user.name || 'Citizen'}
              onClose={() => setShowWelcomePopup(false)}
              isBengali={isBengali}
            />
          )}
        </>
      )}
      <DeveloperModePanel />
      <Toast />
    </div>
  );
};

export default function App() {
  return (
    <ExpoProvider>
      <ThemeProvider>
        <LanguageProvider>
          <AuthProvider>
            <LocationProvider>
              <SafetyProvider>
                <NavigationProvider>
                  <AppProvider>
                    <ErrorBoundary><AppContent /></ErrorBoundary>
                  </AppProvider>
                </NavigationProvider>
              </SafetyProvider>
            </LocationProvider>
          </AuthProvider>
        </LanguageProvider>
      </ThemeProvider>
    </ExpoProvider>
  );
}
