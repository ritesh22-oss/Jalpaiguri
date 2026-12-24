const { initializeApp } = require('firebase-admin/app');
const { getFirestore } = require('firebase-admin/firestore');
const { beforeSmsSent, HttpsError } = require('firebase-functions/v2/identity');
const { defineSecret, defineString } = require('firebase-functions/params');
const { createHmac } = require('node:crypto');
const { nextCounter } = require('./sms-policy.cjs');

initializeApp();
const hashSecret = defineSecret('AUTH_SMS_HASH_SECRET');
const notificationDatabase = 'ai-studio-jalpaiguri-c7f24f1b-1627-4ebc-b7c6-5ea86cab913a';
const databaseId = defineString('AUTH_DATABASE_ID', {
  default: notificationDatabase,
});

// This hook executes inside Firebase's SMS pipeline, including requests that bypass our UI/API.
// Requires Firebase Authentication with Identity Platform. Never override a fraud verdict to ALLOW.
exports.guardPhoneSms = beforeSmsSent({ secrets: [hashSecret], region: 'us-central1' }, async event => {
  const phone = event.additionalUserInfo?.phoneNumber;
  if (typeof phone !== 'string' || !/^\+91[6-9]\d{9}$/.test(phone)) {
    throw new HttpsError('permission-denied', 'Indian mobile numbers only.');
  }
  const secret = hashSecret.value();
  if (secret.length < 32) throw new HttpsError('internal', 'SMS protection unavailable.');
  const db = getFirestore(databaseId.value());
  const hash = key => createHmac('sha256', secret).update(key).digest('hex');
  const policies = [
    { key: `phone:${phone}`, max: 5, cooldown: 60_000 },
    { key: `ip:${event.ipAddress || 'unknown'}`, max: 20, cooldown: 0 },
  ];
  try {
    await db.runTransaction(async transaction => {
      const refs = policies.map(policy => db.collection('_authSmsLimits').doc(hash(policy.key)));
      const snapshots = await transaction.getAll(...refs);
      const now = Date.now();
      const updated = policies.map((policy, index) => nextCounter(snapshots[index].data(), policy, now, event.eventId));
      refs.forEach((ref, index) => transaction.set(ref, updated[index]));
    }, { maxAttempts: 3 });
  } catch (error) {
    if (error.message === 'SMS_RATE_LIMIT') throw new HttpsError('resource-exhausted', 'Too many SMS requests. Try again later.');
    if (error instanceof HttpsError) throw error;
    throw new HttpsError('internal', 'SMS protection unavailable.');
  }
});

exports.dispatchNativeNotification = require('./notification-dispatch.cjs').notificationDispatcher(notificationDatabase);
const camps = require('./camp-notifications.cjs');
exports.upcomingCampReminders = camps.campReminders(databaseId);
exports.healthCampAnnouncement = camps.healthAnnouncements(notificationDatabase);
exports.verifiedSafetyAlert = require('./safety-notifications.cjs')(notificationDatabase);

const {onDocumentCreated} = require('firebase-functions/v2/firestore');
exports.discussionMilestone = onDocumentCreated({database:notificationDatabase,region:'us-central1',retry:true,
  document:'communityPosts/{post}/milestones/{count}'}, async event => {
  const milestone = event.data;
  if (!milestone || Date.now()-milestone.createTime.toMillis()>86400000) return;
  const post = milestone.ref.parent.parent;
  if ((await post.get()).get('status') !== 'published') return;
  const db = post.firestore;
  const author = await db.collection('userPrivateCommunity').where('authorOpaqueId','==',milestone.get('author')).limit(1).get();
  const directlyNotified = milestone.get('directAuthor') ? await db.collection('userPrivateCommunity')
    .where('authorOpaqueId','==',milestone.get('directAuthor')).limit(1).get() : null;
  const excluded = new Set([milestone.get('actor'), directlyNotified?.docs[0]?.id]);
  async function notify(uid) {
    if (!uid || excluded.has(uid)) return;
    const user = db.collection('users').doc(uid);
    const day = new Date(milestone.createTime.toMillis() + 19800000).toISOString().slice(0,10);
    const id = 'discussion_' + post.id + '_' + day;
    const marker = user.collection('_pushHistory').doc(id);
    const route = '/connect-post-detail?id=' + encodeURIComponent(post.id);
    await db.runTransaction(async tx => {
      if ((await tx.get(marker)).exists) return;
      tx.create(marker,{createdAt:new Date()});
      tx.create(user.collection('notifications').doc(id),{notificationId:id,userId:uid,type:'COMMUNITY_DISCUSSION',
        category:'community',title:'JPG Connect discussion update',message:'This discussion has reached ' + milestone.get('count') +
        ' replies.',read:false,deepLink:route,actionType:route,createdAt:new Date()});
    });
  }
  await notify(author.docs[0]?.id);
  for await (const subscriber of post.collection('subscribers').stream()) await notify(subscriber.id);
});
