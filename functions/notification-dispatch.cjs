const { onDocumentCreated } = require('firebase-functions/v2/firestore');
const { getMessaging } = require('firebase-admin/messaging');

function categoryFor(record) {
  const type = String(record.type || '').toUpperCase();
  if (type === 'CITY_PULSE_NEWS') return record.sourceUrl && ['emergency','government'].includes(record.category) ? record.category : 'news';
  if (record.category === 'government' || /GOVERNMENT|OFFICIAL_NOTICE/i.test(type)) return 'government';
  if (type.includes('BLOOD')) return 'blood';
  if (type.includes('HEALTH')) return 'health';
  if (type.includes('COMMUNITY')) return 'community';
  if (/JOB|APPLICATION|INTERVIEW/.test(type) || record.senderName === 'MYJPG Jobs & Recruitment') return 'jobs';
  if (type.includes('RECOMMEND')) return 'recommendations';
  if (/WEATHER|FLOOD/.test(type)) return 'weather';
  if (type.includes('DISASTER') || record.category === 'emergency') return 'emergency';
  return /SYSTEM|PUSH_TEST/.test(type) ? 'system' : 'personal';
}

function compose(record, uid, id, created, expires) {
  const category = categoryFor(record);
  const urgent = ['blood', 'emergency', 'weather'].includes(category) && ['critical', 'high'].includes(record.priority);
  let route = record.deepLink || record.actionType || '/notifications';
  if (typeof route !== 'string' || !/^(?:\/?)(?:home|notifications|alerts|emergency|medical|blood|connect|connect-post-detail|jobs|job-detail|my-applications|government|profile|city-pulse|city-pulse-detail|worker-detail|workers|shop-detail|shop-marketplace|dining-marketplace|restaurant-detail|krishi-connect|education|lost-found|banks-atms|rentals|rental-detail|vehicle-services|animal-care)(?:\/[a-zA-Z0-9_.-]+){0,2}(?:\?[a-zA-Z0-9%=&_.+\-]+)?$/.test(route)) route = '/notifications';
  if (route === 'job-detail' && record.actionData?.jobId) route += '?jobId=' + encodeURIComponent(record.actionData.jobId);
  const sensitive = ['blood', 'health', 'jobs', 'personal', 'community', 'recommendations'].includes(category) && record.type !== 'PUSH_TEST';
  return {
    data: { notificationId: id, recipientUid: uid, category, channelId: 'myjpg_' + category,
      title: sensitive ? 'MYJPG ' + (category === 'general' ? 'update' : category + ' update') : String(record.title).slice(0, 120),
      body: sensitive ? 'Open MYJPG to view your update.' : String(record.message || '').slice(0, 240),
      deepLink: String(route).slice(0, 300), type: String(record.type || 'UPDATE').slice(0, 80),
      ...(category === 'news' && record.hasVerifiedImage && typeof record.imageUrl === 'string' && record.imageUrl.length <= 800 ? {imageUrl:record.imageUrl} : {}),
      entityId: String(record.entityId || record.actionData?.newsId || '').replace(/[^a-zA-Z0-9_.-]/g, '').slice(0, 120),
      createdAt: String(created), expiresAt: String(expires), urgent: String(urgent) },
    android: { priority: urgent ? 'high' : 'normal', ttl: Math.max(0, expires - Date.now()) }
  };
}

function isQuiet(prefs, now) {
  const hour = new Date(now + 19800000).getUTCHours();
  const {quietStart: start, quietEnd: end} = prefs;
  if (!Number.isInteger(start) || !Number.isInteger(end) || start === end) return false;
  return start < end ? hour >= start && hour < end : hour >= start || hour < end;
}

async function dispatchEvent(event, send) {
    const snapshot = event.data;
    if (!snapshot) return;
    const {uid, id} = event.params;
    const user = snapshot.ref.parent.parent;
    const db = snapshot.ref.firestore;
    const record = snapshot.data();
    const created = snapshot.createTime.toMillis();
    const expires = Math.min(created + 86400000, Date.parse(record.expiresAt || '') || Infinity);
    if (Date.now() >= expires || record.userId && record.userId !== uid || record.pushEnabled === false) return;
    const payload = compose(record, uid, id, created, expires);
    const [account, settings, devices] = await Promise.all([user.get(),
      user.collection('pushSettings').doc('preferences').get(), user.collection('fcmDevices').where('platform','==','android').get()]);
    const prefs = settings.data() || {};
    const test = record.type === 'PUSH_TEST' && Boolean(record.testDeviceId);
    if (!account.exists || account.get('status') === 'suspended') return;
    if (!test && (prefs.enabled === false || prefs[payload.data.category] === false ||
        payload.data.urgent !== 'true' && isQuiet(prefs, Date.now()))) return;
    for (const device of devices.docs) {
      if (record.testDeviceId && record.testDeviceId !== device.id) continue;
      if (device.get('lastSeenMs') && Date.now() - device.get('lastSeenMs') > 90 * 86400000) {
        await db.runTransaction(async tx => {
          const ownerRef = db.collection('_pushDeviceOwners').doc(device.id);
          const [current, owner] = await tx.getAll(device.ref, ownerRef);
          if (current.exists && current.get('lastSeenMs') === device.get('lastSeenMs')) {
            tx.delete(device.ref);
            if (owner.get('uid') === uid) tx.delete(ownerRef);
          }
        });
        continue;
      }
      const attempt = user.collection('_pushEvents').doc(id).collection('attempts').doc(device.id);
      const token = await db.runTransaction(async tx => {
        const [state, owner, current, notice] = await tx.getAll(attempt, db.collection('_pushDeviceOwners').doc(device.id), device.ref, snapshot.ref);
        if (!notice.exists || owner.get('uid') !== uid || !current.exists ||
            ['accepted','invalid','failed'].includes(state.get('status'))) return;
        if ((state.get('count') || 0) >= 5) {tx.update(attempt,{status:'failed', code:'attempt-limit'}); return;}
        if (state.get('leaseUntil') > Date.now()) throw new Error('Dispatch already in progress');
        tx.set(attempt, {status:'sending', count:(state.get('count') || 0) + 1, attemptedAt:new Date(), leaseUntil:Date.now()+90000});
        return current.get('token');
      });
      if (!token) continue;
      let messageId;
      try {
        messageId = await send({...payload, token});
      } catch (error) {
        const code = String(error.code || 'unknown');
        const invalid = ['messaging/registration-token-not-registered','messaging/invalid-registration-token'].includes(code);
        const transient = ['messaging/internal-error','messaging/server-unavailable','messaging/quota-exceeded','app/network-error'].includes(code);
        await db.runTransaction(async tx => {
          const current = await tx.get(device.ref);
          if (invalid && current.get('token') === token) tx.delete(device.ref);
          tx.update(attempt, {status:invalid ? 'invalid' : transient ? 'retry' : 'failed', code, leaseUntil:0});
        });
        if (transient) throw error;
        continue;
      }
      await attempt.update({status:'accepted', messageId, leaseUntil:0});
    }
}

function notificationDispatcher(database) {
  return onDocumentCreated({database, document:'users/{uid}/notifications/{id}', retry:true,
    region:'us-central1', maxInstances:5}, event => dispatchEvent(event, message => getMessaging().send(message)));
}

module.exports = { notificationDispatcher, dispatchEvent, compose, isQuiet };
