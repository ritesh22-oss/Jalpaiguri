import { 
  collection, 
  doc, 
  setDoc, 
  getDocs, 
  updateDoc, 
  deleteDoc, 
  onSnapshot, 
  query, 
  orderBy, 
  where, limit, writeBatch, serverTimestamp, documentId, startAfter
} from '../lib/firestore';
import { auth, db, authenticatedFetch } from '../lib/firebase';
import { assertProductionOperation } from '../lib/developerTestMode';
import { AppNotification } from '../types';

export async function createUserNotification(
  userId: string, 
  data: Partial<AppNotification> & {
    title: string;
    message: string;
    type?: string;
  }
) {
  if (!userId || !db) return;
  try {
    const notifRef = collection(db, 'users', userId, 'notifications');
    const newDoc = doc(notifRef);
    const notificationId = data.notificationId || newDoc.id;
    const now = new Date().toISOString();

    const notifPayload: AppNotification = {
      notificationId,
      id: notificationId,
      userId,
      type: data.type || (data.category ? String(data.category).toUpperCase() : 'SYSTEM'),
      title: data.title,
      message: data.message,
      previewMessage: data.previewMessage || (data.message.length > 110 ? data.message.slice(0, 107) + '...' : data.message),
      detailedMessage: data.detailedMessage || data.message,
      category: data.category || 'system',
      subcategory: data.subcategory || '',
      priority: data.priority || 'normal',
      senderName: data.senderName || 'MYJPG Administration',
      department: data.department || '',
      issuingAuthority: data.issuingAuthority || 'Jalpaiguri District Administration',
      createdAt: data.createdAt || now,
      timestamp: data.timestamp || now,
      expiresAt: data.expiresAt || '',
      read: false,
      deliveryStatus: 'delivered',
      language: data.language || 'en',
      icon: data.icon || 'bell',
      imageUrl: data.imageUrl || '',
      attachmentUrl: data.attachmentUrl || '',
      referenceId: data.referenceId || '',
      currentStatus: data.currentStatus || 'Delivered',
      previousStatus: data.previousStatus || '',
      actionRequired: data.actionRequired ?? false,
      primaryAction: data.primaryAction || (data.actionType ? {
        label: 'View Details',
        actionType: data.actionType,
        actionData: data.actionData
      } : undefined),
      secondaryAction: data.secondaryAction,
      deepLink: data.deepLink || '',
      timeline: data.timeline || [
        {
          title: 'Event Triggered',
          time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          status: data.currentStatus || 'Completed',
          note: 'Recorded by MYJPG Central Notification Gateway.'
        }
      ],
      contactInfo: data.contactInfo,
      actionType: data.actionType || data.primaryAction?.actionType || null as any,
      actionData: data.actionData || data.primaryAction?.actionData || null
    };

    await setDoc(newDoc, { ...JSON.parse(JSON.stringify(notifPayload)), createdAt: serverTimestamp(), timestamp: serverTimestamp() });
    return notifPayload;
  } catch (e) {
    console.error('Error creating user notification:', e);
  }
}

export async function createAdminNotification(
  data: {
    type: string;
    title: string;
    message: string;
    actorUid?: string;
    actorName?: string;
    entityId?: string;
    entityType?: string;
    actionType?: string;
    actionData?: Record<string, any>;
  }
) {
  if (!db) return;
  try {
    const adminNotifRef = collection(db, 'adminNotifications');
    const newDoc = doc(adminNotifRef);
    await setDoc(newDoc, {
      notificationId: newDoc.id,
      type: data.type || 'ADMIN_ALERT',
      title: data.title,
      message: data.message,
      createdAt: new Date().toISOString(),
      read: false,
      actorUid: data.actorUid || '',
      actorName: data.actorName || 'User',
      entityId: data.entityId || '',
      entityType: data.entityType || '',
      actionType: data.actionType || null,
      actionData: data.actionData || null
    });
  } catch (e) {
    console.error('Error creating admin notification:', e);
  }
}

export async function markNotificationRead(userId: string, notificationId: string) {
  requireOwnNotifications(userId);
  if (!userId || !notificationId || !db) return;
  try {
    const ref = doc(db, 'users', userId, 'notifications', notificationId);
    await updateDoc(ref, { read: true });
  } catch (e) {
    console.error('Error marking user notification read:', e);
    throw e;
  }
}

export async function markAdminNotificationRead(notificationId: string) {
  if (!notificationId || !db) return;
  try {
    const ref = doc(db, 'adminNotifications', notificationId);
    await updateDoc(ref, { read: true });
  } catch (e) {
    console.error('Error marking admin notification read:', e);
    throw e;
  }
}

export async function deleteUserNotification(userId: string, notificationId: string, notifType?: string) {
  requireOwnNotifications(userId);
  if (!userId || !notificationId || !db) return;
  try {
    const ref = doc(db, 'users', userId, 'notifications', notificationId);
    await deleteDoc(ref);
  } catch (e) {
    console.error('Error deleting user notification:', e);
    throw e;
  }
}

export async function deleteAdminNotification(notificationId: string) {
  if (!notificationId || !db) return;
  try {
    const ref = doc(db, 'adminNotifications', notificationId);
    await deleteDoc(ref);
  } catch (e) {
    console.error('Error deleting admin notification:', e);
    throw e;
  }
}

export async function deleteAllUserNotifications(userId: string) {
  requireOwnNotifications(userId);
  if (!userId || !db) return;
  try {
    await mutateAllNotifications(collection(db, 'users', userId, 'notifications'), 'delete');
  } catch (e) {
    console.error('Error deleting all user notifications:', e);
    throw e;
  }
}

export async function deleteAllAdminNotifications() {
  if (!db) return;
  try {
    assertProductionOperation();
    await mutateAllNotifications(collection(db, 'adminNotifications'), 'delete');
  } catch (e) {
    console.error('Error deleting all admin notifications:', e);
    throw e;
  }
}


function requireOwnNotifications(userId: string) {
  assertProductionOperation();
  if (!userId || auth.currentUser?.uid !== userId) throw new Error('You can only change your own notifications.');
}
async function mutateAllNotifications(ref: ReturnType<typeof collection>, operation: 'delete' | 'read') {
  let cursor: any;
  while (true) {
    const page = await getDocs(operation === 'read'
      ? query(ref, orderBy(documentId()), ...(cursor ? [startAfter(cursor)] : []), limit(400))
      : query(ref, limit(400)));
    if (page.empty) return;
    const batch = writeBatch(db);
    let changes = 0;
    for (const item of page.docs) {
      if (operation === 'delete') { batch.delete(item.ref); changes++; }
      else if (item.data().read !== true) { batch.update(item.ref, { read: true }); changes++; }
    }
    if (changes) await batch.commit();
    if (operation === 'read') cursor = page.docs[page.docs.length - 1];
  }
}

export async function markAllUserNotificationsRead(userId: string) {
  requireOwnNotifications(userId);
  await mutateAllNotifications(collection(db, 'users', userId, 'notifications'), 'read');
}
/** The backend decides whether this is a genuine new registration. */
export async function initializeUserNotifications() {
  const response = await authenticatedFetch('/api/notifications/initialize', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
  const body = await response.json();
  if (!response.ok) throw new Error(body.error || 'Could not initialize notifications.');
  return body.created === true;
}
