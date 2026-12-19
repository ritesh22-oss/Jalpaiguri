import { Router } from 'express';
import { FieldValue } from 'firebase-admin/firestore';
import { adminServices } from './firebaseAdmin';
import { requireFirebaseUser } from './phoneAuth';
import { isLegacySampleNotification } from '../src/utils/notifications';

export const WELCOME_TITLE = 'Welcome to MYJPG!';
export const WELCOME_MESSAGE = 'Welcome to your connected Jalpaiguri community. Discover local services, shops, healthcare and civic resources in one place.';
export function isNewRegistration(metadata: { creationTime?: string; lastSignInTime?: string }, now = Date.now(), startedAt = process.env.WELCOME_REGISTRATION_START_AT) {
  const created = Date.parse(metadata.creationTime || '');
  const rollout = Date.parse(startedAt || '');
  // A stable rollout boundary distinguishes existing accounts from registrations
  // made after this feature launched, even after delayed login or backend outages.
  return Number.isFinite(created) && Number.isFinite(rollout) && created >= rollout && created <= now;
}

export async function createWelcomeOnce(db: ReturnType<typeof adminServices>['db'], uid: string, eligible: boolean) {
  const marker = db.collection('_registrationEvents').doc(uid);
  const welcome = db.collection('users').doc(uid).collection('notifications').doc('welcome');
  return db.runTransaction(async tx => {
    const event = await tx.get(marker);
    if (event.exists) return false;
    // This tombstone survives notification deletion and never trusts localStorage.
    tx.create(marker, { welcomeCreated: eligible, processedAt: FieldValue.serverTimestamp() });
    if (!eligible) return false;
    tx.set(welcome, { notificationId: 'welcome', id: 'welcome', userId: uid, type: 'WELCOME', category: 'system',
      title: WELCOME_TITLE, message: WELCOME_MESSAGE, read: false, source: 'registration',
      createdAt: FieldValue.serverTimestamp(), timestamp: FieldValue.serverTimestamp(), actionType: 'home' });
    const adminNotice = db.collection('adminNotifications').doc(`registration_${uid}`);
    tx.set(adminNotice, { notificationId: adminNotice.id, type: 'NEW_USER', title: 'New user registered',
      message: 'A new Firebase account registered with MYJPG.', actorUid: uid, entityId: uid, entityType: 'user',
      source: 'registration', read: false, createdAt: FieldValue.serverTimestamp() });
    return true;
  });
}
const handler = (fn: Function) => (req: any, res: any) => Promise.resolve(fn(req, res)).catch(() => res.status(503).json({ error: 'Notification service unavailable. Please retry.' }));
const router = Router();
router.use((_req, res, next) => { res.setHeader('Cache-Control', 'no-store'); next(); });
router.post('/initialize', requireFirebaseUser, handler(async (_req: any, res: any) => {
  const uid = res.locals.firebaseUser.uid;
  const { auth, db } = adminServices();
  const user = await auth.getUser(uid);
  // Lazy migration removes ONLY exact payloads produced by the old sample seeder.
  const migration = db.collection('_notificationMigrations').doc(uid);
  if (!(await migration.get()).exists) {
    const records = await db.collection('users').doc(uid).collection('notifications').get();
    const samples = records.docs.filter(record => isLegacySampleNotification(record.data()));
    for (let i = 0; i < samples.length; i += 400) {
      const batch = db.batch();
      samples.slice(i, i + 400).forEach(record => batch.delete(record.ref));
      await batch.commit();
    }
    await migration.set({ cleanedAt: FieldValue.serverTimestamp(), removed: samples.length });
  }
  if (!Number.isFinite(Date.parse(process.env.WELCOME_REGISTRATION_START_AT || ''))) {
    return res.status(503).json({ error: 'Welcome notification setup is incomplete. Contact the administrator.' });
  }
  const created = await createWelcomeOnce(db, uid, isNewRegistration(user.metadata));
  return res.json({ success: true, created });
}));
router.use(requireFirebaseUser);
router.use((_req, res, next) => {
  const user = res.locals.firebaseUser;
  if (!(user.admin === true || (user.email_verified === true && user.email === 'riteshganguly0911@gmail.com'))) return res.status(403).json({ error: 'Administrator permission required.' });
  next();
});
router.post('/dispatch', handler(async (req: any, res: any) => {
  const { userId, eventId, title, message, category } = req.body || {};
  if (typeof userId !== 'string' || !userId || userId.includes('/') || typeof title !== 'string' || !title.trim() || title.length > 200 || typeof message !== 'string' || !message.trim() || message.length > 5000) return res.status(400).json({ error: 'A user ID, title and message are required.' });
  const { auth, db } = adminServices();
  await auth.getUser(userId); // Recipient must be a real registered account.
  const notifications = db.collection('users').doc(userId).collection('notifications');
  const ref = typeof eventId === 'string' && /^[a-zA-Z0-9_-]{1,128}$/.test(eventId) ? notifications.doc(`event_${eventId}`) : notifications.doc();
  await db.runTransaction(async tx => {
    if ((await tx.get(ref)).exists) return;
    tx.set(ref, { notificationId: ref.id, userId, title, message, category: category || 'system', read: false,
      source: 'administrator', createdBy: res.locals.firebaseUser.uid, createdAt: FieldValue.serverTimestamp() });
  });
  return res.json({ success: true, notificationId: ref.id });
}));
router.post('/broadcast', handler(async (req: any, res: any) => {
  const { title, message, category } = req.body || {};
  if (typeof title !== 'string' || !title.trim() || title.length > 200 || typeof message !== 'string' || !message.trim() || message.length > 5000) return res.status(400).json({ error: 'A title and message are required.' });
  const { auth, db } = adminServices();
  const broadcast = db.collection('_notificationBroadcasts').doc();
  let nextPageToken: string | undefined;
  let delivered = 0;
  do {
    const page = await auth.listUsers(400, nextPageToken);
    const batch = db.batch();
    for (const user of page.users) {
      if (user.disabled) continue;
      const ref = db.collection('users').doc(user.uid).collection('notifications').doc(broadcast.id);
      batch.set(ref, { notificationId: ref.id, userId: user.uid, title, message, category: category || 'government', read: false,
        source: 'administrator', createdBy: res.locals.firebaseUser.uid, createdAt: FieldValue.serverTimestamp() });
      delivered++;
    }
    await batch.commit();
    nextPageToken = page.pageToken;
  } while (nextPageToken);
  await broadcast.set({ title, message, delivered, createdAt: FieldValue.serverTimestamp() });
  return res.json({ success: true, broadcastId: broadcast.id, recordsCreated: delivered, pushDelivery: 'not_configured' });
}));
router.get('/analytics', handler(async (_req: any, res: any) => {
  const { db } = adminServices();
  const notifications = db.collectionGroup('notifications');
  const [total, read] = await Promise.all([notifications.count().get(), notifications.where('read', '==', true).count().get()]);
  return res.json({ success: true, stats: { totalGenerated: total.data().count, readCount: read.data().count,
    unreadCount: total.data().count - read.data().count, fcmDelivered: null, fcmFailed: null, lastEmergencyAlert: null } });
}));
export const notificationsRouter = router;
