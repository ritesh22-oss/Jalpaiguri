import { hashFcmToken } from './smartDiscoverPush';
import { Router } from 'express';
import { FieldValue } from 'firebase-admin/firestore';
import { adminServices } from './firebaseAdmin';
import { requireFirebaseUser } from './phoneAuth';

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
  if (!Number.isFinite(Date.parse(process.env.WELCOME_REGISTRATION_START_AT || ''))) {
    return res.status(503).json({ error: 'Welcome notification setup is incomplete. Contact the administrator.' });
  }
  const created = await createWelcomeOnce(db, uid, isNewRegistration(user.metadata));
  return res.json({ success: true, created });
}));
router.use(requireFirebaseUser);
router.get('/preferences', handler(async (_req: any, res: any) => {
  const ref = adminServices().db.collection('users').doc(res.locals.firebaseUser.uid).collection('pushSettings').doc('preferences');
  res.json((await ref.get()).data() || {});
}));
router.post('/preferences', handler(async (req: any, res: any) => {
  const keys = Object.keys(req.body || {});
  if (keys.length !== 1) return res.sendStatus(400);
  const key = keys[0], value = req.body[key];
  const valid = ['quietStart','quietEnd'].includes(key) ? Number.isInteger(value) && value >= 0 && value < 24 :
    ['enabled','safety','emergency','weather','blood','community','health','jobs','news','government','personal','recommendations'].includes(key) && typeof value === 'boolean';
  if (!valid) return res.sendStatus(400);
  await adminServices().db.collection('users').doc(res.locals.firebaseUser.uid).collection('pushSettings')
    .doc('preferences').set(key === 'safety' ? {emergency:value,weather:value} : {[key]:value},{merge:true});
  res.json({saved:true});
}));
router.post('/device-status', handler(async (req: any, res: any) => {
  const key = req.body?.installationKey;
  if (typeof key !== 'string' || !/^[a-f0-9]{48,96}$/.test(key)) return res.sendStatus(400);
  const uid = res.locals.firebaseUser.uid;
  const { db } = adminServices();
  const installation = await db.collection('_pushInstallations').doc(hashFcmToken(key)).get();
  if (installation.get('uid') !== uid) return res.json({ registered: false });
  const record = await db.collection('users').doc(uid).collection('fcmDevices').doc(installation.get('deviceId')).get();
  return res.json({ registered: record.exists });
}));
router.use((_req, res, next) => {
  const user = res.locals.firebaseUser;
  if (!(user.admin === true || (user.email_verified === true && user.email === 'riteshganguly0911@gmail.com'))) return res.status(403).json({ error: 'Administrator permission required.' });
  next();
});
router.get('/devices', handler(async (_req: any, res: any) => {
  const user = adminServices().db.collection('users').doc(res.locals.firebaseUser.uid);
  const result = await user.collection('fcmDevices').where('platform', '==', 'android').get();
  res.json({firebaseAdminFirestore: true, devices: result.docs.map(d => ({
    id: d.id, maskedToken: '…' + String(d.get('token')).slice(-5), updatedAt: d.get('lastSeenMs')
  }))});
}));
router.post('/test', handler(async (req: any, res: any) => {
  const uid = res.locals.firebaseUser.uid;
  const {deviceId} = req.body || {};
  if (typeof deviceId !== 'string' || !/^[a-f0-9]{32}$/.test(deviceId)) return res.sendStatus(400);
  const { db } = adminServices();
  const user = db.collection('users').doc(uid);
  const ref = user.collection('notifications').doc();
  const now = Date.now();
  const throttled = db.collection('_notificationTestLimits').doc(uid);
  const result = await db.runTransaction(async tx => {
    const [device, previous] = await Promise.all([tx.get(user.collection('fcmDevices').doc(deviceId)), tx.get(throttled)]);
    if (!device.exists) return 404;
    if (now - Number(previous.get('lastSentAt') || 0) < 30000) return 429;
    tx.set(throttled, { lastSentAt: now });
    tx.create(ref, { userId: uid, type:'PUSH_TEST', title:'MYJPG notification test',
      message:'This is an administrator-requested Android delivery test.', testDeviceId: deviceId, deepLink:'/notifications',
      read:false, createdAt:FieldValue.serverTimestamp() });
    return 202;
  });
  if (result !== 202) return res.status(result).json({ error: result === 429 ? 'Wait 30 seconds before sending another test.' : 'Test device is no longer registered.' });
  res.status(202).json({status:'queued', eventId:ref.id});
}));
router.get('/test/:eventId/:deviceId', handler(async (req: any, res: any) => {
  const ref = adminServices().db.collection('users').doc(res.locals.firebaseUser.uid).collection('_pushEvents')
    .doc(req.params.eventId).collection('attempts').doc(req.params.deviceId);
  res.json((await ref.get()).data() || {status:'awaiting dispatch'});
}));
router.post('/dispatch', handler(async (req: any, res: any) => {
  const { userId, eventId, title, message, category } = req.body || {};
  if (typeof userId !== 'string' || !userId || userId.includes('/') || typeof title !== 'string' || !title.trim() || title.length > 200 || typeof message !== 'string' || !message.trim() || message.length > 5000) return res.status(400).json({ error: 'A user ID, title and message are required.' });
  const { auth, db } = adminServices();
  await auth.getUser(userId); // Recipient must be a real registered account.
  const notifications = db.collection('users').doc(userId).collection('notifications');
  const ref = typeof eventId === 'string' && /^[a-zA-Z0-9_-]{1,128}$/.test(eventId) ? notifications.doc(`event_${eventId}`) : notifications.doc();
  await db.runTransaction(async tx => {
    const marker = notifications.parent!.collection('_pushHistory').doc(ref.id);
    if ((await tx.get(marker)).exists || (await tx.get(ref)).exists) return;
    tx.create(marker, {createdAt: FieldValue.serverTimestamp()});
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
  return res.json({ success: true, broadcastId: broadcast.id, recordsCreated: delivered, pushDelivery: 'queued' });
}));
router.get('/analytics', handler(async (_req: any, res: any) => {
  const { db } = adminServices();
  const notifications = db.collectionGroup('notifications');
  const [total, read] = await Promise.all([notifications.count().get(), notifications.where('read', '==', true).count().get()]);
  return res.json({ success: true, stats: { totalGenerated: total.data().count, readCount: read.data().count,
    unreadCount: total.data().count - read.data().count, fcmDelivered: null, fcmFailed: null, lastEmergencyAlert: null } });
}));
export const notificationsRouter = router;
