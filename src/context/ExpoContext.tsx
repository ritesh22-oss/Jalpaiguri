import { apiUrl } from '../lib/apiUrl';
import React from 'react';
import { ExpoHaptics } from '../utils/expoHaptics';

export type ExpoDeviceType = 'iphone-16-pro' | 'pixel-9' | 'compact' | 'fullscreen';

export interface ExpoPushNotificationData {
  id: string;
  appTitle: string;
  category: 'SMS' | 'ALERT' | 'CIVIC' | 'BLOOD';
  title: string;
  body: string;
  timeText: string;
  actionLabel?: string;
  onAction?: () => void;
}

interface ExpoContextType {
  deviceType: ExpoDeviceType;
  setDeviceType: (device: ExpoDeviceType) => void;
  // Push Notification state
  pushNotification: ExpoPushNotificationData | null;
  triggerPushNotification: (notification: Omit<ExpoPushNotificationData, 'id' | 'timeText'>) => void;
  dismissPushNotification: () => void;
  // Dev Menu & QR Modal
  isDevMenuOpen: boolean;
  setDevMenuOpen: (open: boolean) => void;
  isQrModalOpen: boolean;
  setQrModalOpen: (open: boolean) => void;
  // Settings
  isSoundEnabled: boolean;
  toggleSound: () => void;
  triggerHaptic: (style?: 'light' | 'medium' | 'heavy' | 'success' | 'warning' | 'error') => void;
  // Live Simulated Status
  simulatedTime: string;
  batteryLevel: number;
}

const ExpoContext = React.createContext<ExpoContextType | undefined>(undefined);

export const ExpoProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [deviceType, setDeviceTypeState] = React.useState<ExpoDeviceType>('fullscreen');

  const [pushNotification, setPushNotification] = React.useState<ExpoPushNotificationData | null>(null);
  const [isDevMenuOpen, setDevMenuOpen] = React.useState<boolean>(false);
  const [isQrModalOpen, setQrModalOpen] = React.useState<boolean>(false);
  const [isSoundEnabled, setIsSoundEnabled] = React.useState<boolean>(true);
  const [simulatedTime, setSimulatedTime] = React.useState<string>('9:41');
  const [batteryLevel] = React.useState<number>(94);

  const setDeviceType = (type: ExpoDeviceType) => {
    setDeviceTypeState(type);
    localStorage.setItem('expo_device_type', type);
    ExpoHaptics.impactAsync('light');
  };

  // Update clock every minute
  React.useEffect(() => {
    const updateTime = () => {
      const now = new Date();
      let hours = now.getHours();
      const minutes = now.getMinutes().toString().padStart(2, '0');
      const ampm = hours >= 12 ? 'PM' : 'AM';
      hours = hours % 12 || 12;
      setSimulatedTime(`${hours}:${minutes}`);
    };
    updateTime();
    const interval = setInterval(updateTime, 30000);
    return () => clearInterval(interval);
  }, []);

  // Real-time sync: use SSE in persistent dev/Node environments and lightweight polling on Vercel serverless
  React.useEffect(() => {
    if (typeof window !== 'undefined' && window.location.hostname === 'appassets.androidplatform.net') return;
    const isLocalHost =
      typeof window !== 'undefined' &&
      (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1');

    const dispatchNewsSyncEvent = (payload: any) => {
      try {
        window.dispatchEvent(new CustomEvent('myjpg-news-synced', { detail: payload }));
        const fresh = payload?.freshAlert;
        const optIn = localStorage.getItem('myjpg_city_pulse_notifications') !== 'false';
        if (fresh?.title && optIn) {
          triggerPushNotification({
            appTitle: 'MYJPG City Pulse',
            category: 'CIVIC',
            title: fresh.title,
            body: fresh.summary || fresh.locality || 'Fresh Jalpaiguri update available',
            actionLabel: 'Read Story',
            onAction: () => {
              if (fresh.id) {
                const isAndroidOrigin =
                  window.location.protocol === 'file:' ||
                  window.location.hostname === 'appassets.androidplatform.net';
                const route = `/city-pulse/news/${encodeURIComponent(fresh.id)}`;
                const navState = {
                  view: 'city-pulse-detail',
                  params: { newsId: fresh.id },
                };
                try {
                  window.history.pushState(navState, '', isAndroidOrigin ? `#${route}` : route);
                } catch (_) {}
                window.dispatchEvent(new PopStateEvent('popstate', { state: navState }));
              }
            },
          });
        }
      } catch (_) {}
    };

    if (isLocalHost) {
      let evtSource: EventSource | null = null;
      try {
        evtSource = new EventSource('/api/realtime/stream');
        evtSource.addEventListener('alert_created', (e: MessageEvent) => {
          try {
            const alert = JSON.parse(e.data);
            triggerPushNotification({
              appTitle: 'MYJPG',
              category: 'ALERT',
              title: alert.title || 'Local Alert',
              body: alert.description || 'New civic announcement for your area.',
              actionLabel: 'View Alert'
            });
          } catch (_) {}
        });
        evtSource.addEventListener('news_synced', (e: MessageEvent) => {
          try {
            dispatchNewsSyncEvent(JSON.parse(e.data));
          } catch (_) {}
        });
      } catch (err) {
        console.warn('SSE initialization note:', err);
      }
      return () => {
        if (evtSource) evtSource.close();
      };
    }

    let since = Date.now();
    let cancelled = false;
    let backoffUntil = 0;
    const pollEvents = async () => {
      if (cancelled || document.visibilityState === 'hidden' || Date.now() < backoffUntil) return;
      try {
        const res = await fetch(apiUrl(`/api/realtime/events?since=${since}`), { cache: 'no-store' });
        if (res.status === 429) {
          backoffUntil = Date.now() + 120_000;
          return;
        }
        if (!res.ok) return;
        const data = await res.json().catch(() => null);
        if (typeof data?.serverTime === 'number') since = data.serverTime;
        if (Array.isArray(data?.events)) {
          for (const evt of data.events) {
            if (evt?.type === 'alert_created' && evt.data) {
              triggerPushNotification({
                appTitle: 'MYJPG',
                category: 'ALERT',
                title: evt.data.title || 'Local Alert',
                body: evt.data.description || 'New civic announcement for your area.',
                actionLabel: 'View Alert'
              });
            } else if (evt?.type === 'news_synced' && evt.data) {
              dispatchNewsSyncEvent(evt.data);
            }
          }
        }
      } catch (_) {}
    };

    const timer = setInterval(pollEvents, 60_000);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, []);

  const triggerPushNotification = (
    notif: Omit<ExpoPushNotificationData, 'id' | 'timeText'>
  ) => {
    const newNotif: ExpoPushNotificationData = {
      ...notif,
      id: `expo_push_${Date.now()}`,
      timeText: 'now'
    };

    setPushNotification(newNotif);
    ExpoHaptics.playPushNotificationChime();
    ExpoHaptics.impactAsync('medium');

    // Auto dismiss after 9 seconds if not interacted
    setTimeout(() => {
      setPushNotification((current) => (current?.id === newNotif.id ? null : current));
    }, 9000);
  };

  const dismissPushNotification = () => {
    setPushNotification(null);
    ExpoHaptics.impactAsync('light');
  };

  const toggleSound = () => {
    const next = !isSoundEnabled;
    setIsSoundEnabled(next);
    ExpoHaptics.setSoundEnabled(next);
    if (next) ExpoHaptics.impactAsync('medium');
  };

  const triggerHaptic = (style: 'light' | 'medium' | 'heavy' | 'success' | 'warning' | 'error' = 'light') => {
    if (style === 'success' || style === 'warning' || style === 'error') {
      ExpoHaptics.notificationAsync(style);
    } else {
      ExpoHaptics.impactAsync(style);
    }
  };

  return (
    <ExpoContext.Provider
      value={{
        deviceType,
        setDeviceType,
        pushNotification,
        triggerPushNotification,
        dismissPushNotification,
        isDevMenuOpen,
        setDevMenuOpen,
        isQrModalOpen,
        setQrModalOpen,
        isSoundEnabled,
        toggleSound,
        triggerHaptic,
        simulatedTime,
        batteryLevel
      }}
    >
      {children}
    </ExpoContext.Provider>
  );
};

export const useExpo = () => {
  const context = React.useContext(ExpoContext);
  if (!context) {
    throw new Error('useExpo must be used within an ExpoProvider');
  }
  return context;
};
