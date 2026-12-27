import { useEffect, useState } from 'react';
import { collection, onSnapshot } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { isLegacySampleNotification, normalizeNotification } from '../utils/notifications';
import type { AppNotification } from '../types';

export function useUserNotifications(userId?: string) {
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    setNotifications([]); setError(null); setIsLoading(Boolean(userId));
    if (!userId) return;
    return onSnapshot(collection(db, 'users', userId, 'notifications'), snapshot => {
      setNotifications(snapshot.docs.filter(item => item.get('type') !== 'PUSH_TEST' && !isLegacySampleNotification(item.data()))
        .map(item => normalizeNotification(item.id, item.data()))
        .sort((a, b) => (Date.parse(b.createdAt) || 0) - (Date.parse(a.createdAt) || 0)));
      setIsLoading(false); setError(null);
    }, () => { setNotifications([]); setError('Could not load notifications. Check your connection and retry.'); setIsLoading(false); });
  }, [userId, retry]);
  return { notifications, isLoading, error, retry: () => setRetry(value => value + 1), unreadCount: notifications.filter(item => !item.read).length };
}
