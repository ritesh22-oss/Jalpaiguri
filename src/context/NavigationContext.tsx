import React, { createContext, useContext, useState, useCallback, useEffect } from 'react';
import { ViewType } from '../types';

interface NavigationStackItem {
  view: ViewType;
  params?: Record<string, any>;
}

const isFileOrigin = (): boolean =>
  typeof window !== 'undefined' && (window.location.protocol === 'file:' || window.location.hostname === 'appassets.androidplatform.net');

const pathFor = (view: ViewType, params?: Record<string, any>) => {
  const pathMapping: Partial<Record<ViewType, string>> = {
    'shop-marketplace': '/shops',
    'connect': '/connect',
    'blood': '/blood',
    'discover': '/discover',
    'profile': '/profile',
    'home': '/home',
    'notifications': '/notifications',
    'admin-notifications': '/admin-notifications',
    'city-pulse': '/city-pulse',
    'vehicle-services': '/vehicle-services',
    'vehicle': '/vehicle-services',
    'animal-care': '/animal-care',
    'animal': '/animal-care',
    'rentals': '/rentals',
    'krishi-connect': '/krishi-connect'
  };

  if (['shop-detail', 'business-detail', 'restaurant-detail', 'dining-detail'].includes(view)) {
    const id = params?.id || params?.shopId || params?.restaurantId;
    if (typeof id === 'string') return `/${view}/${encodeURIComponent(id)}`;
  }
  if (view === 'virtual-store' || view === 'delivery-tracking') {
    const id = view === 'virtual-store' ? params?.storeId : params?.orderId;
    if (typeof id === 'string') return `/${view}/${encodeURIComponent(id)}`;
  }
  if (view === 'city-pulse-detail') {
    const newsId = typeof params?.newsId === 'string' ? params.newsId.trim() : '';
    return newsId ? `/city-pulse/news/${encodeURIComponent(newsId)}` : '/city-pulse';
  }
  if (view === 'admin-dashboard') {
    const section = typeof params?.section === 'string' ? params.section : '';
    return section ? `/admin-dashboard/${encodeURIComponent(section)}` : '/admin-dashboard';
  }
  if (view === 'job-detail') {
    const jobId = typeof params?.jobId === 'string' ? params.jobId.trim() : '';
    return jobId ? `/jobs/${encodeURIComponent(jobId)}` : '/jobs';
  }
  if (view === 'rental-detail') {
    const rentalId = typeof params?.rentalId === 'string' ? params.rentalId.trim() : '';
    return rentalId ? `/rentals/${encodeURIComponent(rentalId)}` : '/rentals';
  }
  if (view === 'blood-camp-detail') {
    const campId = typeof params?.campId === 'string' ? params.campId.trim() : '';
    return campId ? `/blood/camps/${encodeURIComponent(campId)}` : '/blood';
  }
  return pathMapping[view] || `/${view}`;
};

const parseRouteString = (routeStr: string): NavigationStackItem | null => {
  const cleanPath = routeStr.replace(/^#?\/+|\/+$/g, '').split('?')[0];
  if (!cleanPath || cleanPath === 'index.html' || cleanPath.startsWith('android_asset')) {
    return null;
  }
  const [head, section, third] = cleanPath.split('/');
  if (['shop-detail', 'business-detail', 'restaurant-detail', 'dining-detail'].includes(head)) {
    const query = new URLSearchParams(routeStr.split('?')[1] || '');
    const id = section || query.get('id') || query.get('shopId') || query.get('restaurantId');
    return { view: head as ViewType, params: id ? { id } : {} };
  }
  if ((head === 'virtual-store' || head === 'delivery-tracking') && section && /^[\w-]+$/.test(section)) {
    return { view: head, params: { [head === 'virtual-store' ? 'storeId' : 'orderId']: section } };
  }
  const pathMapping: Record<string, ViewType> = {
    shops: 'shop-marketplace',
    connect: 'connect',
    blood: 'blood',
    discover: 'discover',
    profile: 'profile',
    home: 'home',
    notifications: 'notifications',
    'admin-notifications': 'admin-notifications',
    'city-pulse': 'city-pulse',
    'vehicle-services': 'vehicle-services',
    vehicle: 'vehicle-services',
    'animal-care': 'animal-care',
    animal: 'animal-care',
    rentals: 'rentals',
    'krishi-connect': 'krishi-connect',
    auth: 'auth',
    onboarding: 'onboarding'
  };
  if (head === 'blood' && section === 'camps' && third) {
    return {
      view: 'blood-camp-detail',
      params: { campId: decodeURIComponent(third) }
    };
  }
  if (head === 'blood' && section === 'organize') {
    return { view: 'blood', params: { action: 'organize' } };
  }
  if (head === 'blood' && section === 'activity') {
    return { view: 'blood', params: { action: 'activity' } };
  }
  if (head === 'city-pulse' && section === 'news' && third) {
    return {
      view: 'city-pulse-detail',
      params: { newsId: decodeURIComponent(third) }
    };
  }
  if (head === 'city-pulse') {
    return { view: 'city-pulse' };
  }
  if (head === 'jobs' && section) {
    return {
      view: 'job-detail',
      params: { jobId: decodeURIComponent(section) }
    };
  }
  if (head === 'rentals' && section) {
    return {
      view: 'rental-detail',
      params: { rentalId: decodeURIComponent(section) }
    };
  }
  if (head === 'admin-dashboard') {
    return {
      view: 'admin-dashboard',
      params: section ? { section: decodeURIComponent(section) } : {}
    };
  }
  const removedAssistantRoutes = new Set([
    'ai-chat',
    'gemini-chat',
    'assistant',
    'ai-assistant',
    'jpg-assistant',
    'jpg-ai'
  ]);
  if (removedAssistantRoutes.has(head)) {
    return { view: 'home' };
  }
  const view = pathMapping[head] || (head as ViewType);
  return { view: view || 'home' };
};

const itemFromLocation = (): NavigationStackItem | null => {
  if (typeof window === 'undefined') return null;
  if (window.location.hash && window.location.hash.startsWith('#/')) {
    const fromHash = parseRouteString(window.location.hash);
    if (fromHash) return fromHash;
  }
  if (isFileOrigin()) {
    return null;
  }
  return parseRouteString(window.location.pathname + window.location.search);
};

const formatHistoryUrl = (view: ViewType, params?: Record<string, any>): string => {
  const route = pathFor(view, params);
  if (isFileOrigin()) {
    return `#${route}`;
  }
  return route;
};

interface NavigationContextType {
  currentView: ViewType;
  startupRoute: NavigationStackItem | null;
  params: Record<string, any>;
  navParams: Record<string, any>;
  activeParams: Record<string, any>;
  navigate: (view: ViewType, params?: Record<string, any>) => void;
  goBack: () => void;
  resetToHome: () => void;
  replaceView: (view: ViewType, params?: Record<string, any>) => void;
  isFilterOpen: boolean;
  setIsFilterOpen: (open: boolean) => void;
  isEmergencyModalOpen: boolean;
  setIsEmergencyModalOpen: (open: boolean) => void;
  isAssistantOpen: boolean;
  setIsAssistantOpen: (open: boolean) => void;
  searchQuery: string;
  setSearchQuery: (query: string) => void;
}

const NavigationContext = createContext<NavigationContextType | undefined>(undefined);

export const NavigationProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const startupRoute = React.useRef(itemFromLocation());
  const [isAssistantOpen, setIsAssistantOpen] = useState(false);
  const [history, setHistory] = useState<NavigationStackItem[]>(() => {
    // A new webview/document means a cold launch. Always show the startup animation;
    // SplashScreen resolves auth and location to the correct destination afterward.
    return [{ view: 'splash' }];
  });

  const [isFilterOpen, setIsFilterOpen] = useState(false);
  const [isEmergencyModalOpen, setIsEmergencyModalOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  const currentItem = history[history.length - 1] || { view: 'home' };
  const currentView = currentItem.view;
  const params = currentItem.params || {};

  useEffect(() => {
    if (currentView && currentView !== 'splash') {
      try {
        sessionStorage.setItem('jpg_current_view', currentView);
        sessionStorage.setItem('jpg_current_params', JSON.stringify(params || {}));
      } catch (e) {}
    }
  }, [currentView, params]);

  useEffect(() => {
    const onPopState = (event: PopStateEvent) => {
      const state = event.state as NavigationStackItem | null;
      const next = state?.view ? state : itemFromLocation() || { view: 'home' as ViewType };
      setHistory([{ view: next.view, params: next.params }]);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const navigate = useCallback((view: ViewType, newParams?: Record<string, any>) => {
    setHistory((prev) => [...prev, { view, params: newParams }]);
    try {
      window.history.pushState({ view, params: newParams }, '', formatHistoryUrl(view, newParams));
    } catch (e) {
      console.warn('[MYJPG ROUTER] pushState warning:', e);
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const goBack = useCallback(() => {
    if (history.length > 1) {
      window.history.back();
    } else {
      const home: NavigationStackItem = { view: 'home' };
      setHistory([home]);
      try {
        window.history.replaceState(home, '', formatHistoryUrl(home.view));
      } catch (e) {}
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }, [history.length]);

  const resetToHome = useCallback(() => {
    setHistory([{ view: 'home' }]);
    try {
      window.history.replaceState({ view: 'home' }, '', formatHistoryUrl('home'));
    } catch (e) {}
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const replaceView = useCallback((view: ViewType, newParams?: Record<string, any>) => {
    setHistory((prev) => {
      const copy = [...prev];
      copy[copy.length - 1] = { view, params: newParams };
      return copy;
    });
    try {
      window.history.replaceState({ view, params: newParams }, '', formatHistoryUrl(view, newParams));
    } catch (e) {
      console.warn('[MYJPG ROUTER] replaceState warning:', e);
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  return (
    <NavigationContext.Provider
      value={{
        currentView,
        startupRoute: startupRoute.current,
        params,
        navParams: params,
        activeParams: params,
        navigate,
        goBack,
        resetToHome,
        replaceView,
        isFilterOpen,
        setIsFilterOpen,
        isEmergencyModalOpen,
        setIsEmergencyModalOpen,
        isAssistantOpen,
        setIsAssistantOpen,
        searchQuery,
        setSearchQuery
      }}
    >
      {children}
    </NavigationContext.Provider>
  );
};

export const useNav = () => {
  const context = useContext(NavigationContext);
  if (!context) {
    throw new Error('useNav must be used within a NavigationProvider');
  }
  return context;
};
