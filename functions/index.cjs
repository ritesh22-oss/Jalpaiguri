const { initializeApp } = require('firebase-admin/app');
const { getFirestore } = require('firebase-admin/firestore');
const { beforeSmsSent, HttpsError } = require('firebase-functions/v2/identity');
const { defineSecret, defineString } = require('firebase-functions/params');
const { createHmac } = require('node:crypto');
const { nextCounter } = require('./sms-policy.cjs');

initializeApp();
const hashSecret = defineSecret('AUTH_SMS_HASH_SECRET');
const databaseId = defineString('AUTH_DATABASE_ID', {
  default: 'ai-studio-jalpaiguri-c7f24f1b-1627-4ebc-b7c6-5ea86cab913a',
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
