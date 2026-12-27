import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import {initializeApp, deleteApp} from 'firebase-admin/app';
import {getFirestore} from 'firebase-admin/firestore';
import {createNotificationOnce} from '../server/notificationRecord';
const require = createRequire(import.meta.url);
const {compose, isQuiet, dispatchEvent} = require('../functions/notification-dispatch.cjs');

test('Android payload selects urgent channels, confines sensitive copy to the inbox, and respects IST quiet hours', () => {
  const now = Date.now();
  const payload = compose({type:'BLOOD_REQUEST',priority:'high',title:'Personal details',message:'Private hospital',deepLink:'/blood/activity'},'owner','event',now,now+60000);
  assert.equal(payload.android.priority,'high');
  assert.equal(payload.data.channelId,'myjpg_blood');
  assert.equal(payload.data.deepLink,'/blood/activity');
  assert.doesNotMatch(JSON.stringify(payload),/Private hospital|Personal details/);
  assert.equal(compose({type:'COMMUNITY_REPLY'},'owner','event',now,now+60000).android.priority,'normal');
  assert.equal(isQuiet({quietStart:22,quietEnd:7},Date.parse('2026-12-23T23:00:00+05:30')),true);
  assert.equal(isQuiet({quietStart:22,quietEnd:7},Date.parse('2026-12-23T07:00:00+05:30')),false);
});

test('isolated Firestore transaction deduplicates events after delete and removes only an unregistered device', {skip:!process.env.FIRESTORE_EMULATOR_HOST}, async () => {
  const app = initializeApp({projectId:'demo-myjpg-notifications'},'push-test');
  const db = getFirestore(app);
  const user = db.collection('users').doc('push-owner');
  const notice = user.collection('notifications').doc('case');
  try {
    await user.set({ status: 'active' });
    const fields = {type:'PUSH_TEST',title:'Isolated test',message:'Dispatch contract'};
    const results = await Promise.all([createNotificationOnce(notice,fields),createNotificationOnce(notice,fields)]);
    assert.equal(results.filter(Boolean).length,1);
    for (const id of ['invalid','other']) {
      await user.collection('fcmDevices').doc(id).set({platform:'android',token:id});
      await db.collection('_pushDeviceOwners').doc(id).set({uid:id === 'invalid' ? user.id : 'previously-reassigned'});
    }
    const event = {data:await notice.get(),params:{uid:user.id,id:notice.id}};
    let calls = 0;
    const rejected = async (message: {token:string}) => {
      calls++; assert.equal(message.token,'invalid');
      throw Object.assign(new Error('Isolated permanent failure'),{code:'messaging/registration-token-not-registered'});
    };
    await dispatchEvent(event,rejected);
    await dispatchEvent(event,rejected);
    assert.equal(calls,1);
    assert.equal((await user.collection('fcmDevices').doc('invalid').get()).exists,false);
    assert.equal((await user.collection('fcmDevices').doc('other').get()).exists,true);
    await notice.delete();
    assert.equal(await createNotificationOnce(notice,fields),false);
  } finally {await deleteApp(app);}
});

test('legacy news stays on the news channel and uses normal priority', () => {
  const now = Date.now();
  const legacy = compose({ type: 'CITY_PULSE_NEWS', category: 'government', priority: 'high', deepLink: 'https://untrusted.example' }, 'owner', 'news', now, now + 60000);
  assert.equal(legacy.data.channelId, 'myjpg_news');
  assert.equal(legacy.android.priority, 'normal');
  assert.equal(legacy.data.deepLink, '/notifications');
  const official = compose({ type: 'CITY_PULSE_NEWS', category: 'government', sourceUrl: 'https://jalpaiguri.gov.in/notice/', deepLink: '/city-pulse/news/official' }, 'owner', 'news', now, now + 60000);
  assert.equal(official.data.channelId, 'myjpg_government');
});
