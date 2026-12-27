import { notificationText, safeNotificationUrl } from './notificationText';
import fingerprints from '../data/legacyNotificationFingerprints.json';
import type { AppNotification } from '../types';
/** Exact content from the removed seeder; never infer fakes from an incident category. */
export function isLegacySampleNotification(data: any): boolean {
  return fingerprints.some(sample => data.title === sample.title && data.message === sample.message && data.referenceId === sample.referenceId);
}
export function normalizeNotification(id: string, data: any): AppNotification {
  const iso = (value: any) => typeof value?.toDate === 'function' ? value.toDate().toISOString() : typeof value === 'string' ? value : '';
  return {
    ...data, id, notificationId: id, createdAt: iso(data.createdAt), timestamp: iso(data.timestamp || data.createdAt),
    title: notificationText(data.title) || 'MYJPG update', message: notificationText(data.message),
    previewMessage: notificationText(data.previewMessage), detailedMessage: notificationText(data.detailedMessage),
    issuingAuthority: notificationText(data.issuingAuthority), senderName: notificationText(data.senderName),
    department: notificationText(data.department), sourceUrl: safeNotificationUrl(data.sourceUrl),
  };
}
