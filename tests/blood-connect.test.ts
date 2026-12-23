import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BLOOD_CAMPS_CHANNEL_ID,
  CRITICAL_CAMP_FIELDS,
  buildMultilingualCampNotificationCopy,
  detectCriticalCampFieldChanges,
  getFirebaseAdminDiagnostics
} from '../server/bloodConnect';
import { resolveDiscoverDeepLink } from '../src/utils/smartDiscoverEngine';

test('detectCriticalCampFieldChanges triggers re-moderation on critical edits only', () => {
  const baseCamp = {
    title: 'Jalpaiguri Youth Blood Drive',
    description: 'Annual community blood camp',
    venueName: 'Rabindra Bhavan',
    address: 'Race Course Road',
    locality: 'Hakim Para',
    lat: 26.523,
    lng: 88.726,
    eventDate: '2026-12-28',
    startTime: '09:30',
    endTime: '14:30',
    partnerBloodBankId: 'bb-jalpaiguri-medical-college',
    partnerBloodBankName: 'Jalpaiguri Government Medical College & Hospital Blood Bank'
  };

  assert.ok(CRITICAL_CAMP_FIELDS.includes('venueName'));
  assert.ok(CRITICAL_CAMP_FIELDS.includes('partnerBloodBankName'));

  // Non-critical edits (description, refresh list) should NOT trigger critical re-moderation
  const safeChanges = detectCriticalCampFieldChanges(baseCamp, {
    ...baseCamp,
    description: 'Updated description with donor breakfast timing'
  });
  assert.deepEqual(safeChanges, []);

  // Changing venue, date, or partner blood centre triggers re-moderation
  const criticalChanges = detectCriticalCampFieldChanges(baseCamp, {
    ...baseCamp,
    venueName: 'Town Club Auditorium',
    eventDate: '2026-12-29'
  });
  assert.deepEqual(criticalChanges, ['venueName', 'eventDate']);
});

test('buildMultilingualCampNotificationCopy produces en, bn, and banglish camp messages cleanly', () => {
  const camp = {
    title: 'Hakim Para Voluntary Camp',
    locality: 'Hakim Para',
    eventDate: '2026-12-28',
    startTime: '09:30'
  };

  const enCopy = buildMultilingualCampNotificationCopy('published', camp, 'en');
  assert.match(enCopy.title, /Blood Donation Camp/i);
  assert.match(enCopy.body, /Hakim Para Voluntary Camp/);

  const bnCopy = buildMultilingualCampNotificationCopy('reminder', camp, 'bn');
  assert.match(bnCopy.title, /রক্তদান শিবির/);
  assert.match(bnCopy.body, /Hakim Para/);

  const banglishCopy = buildMultilingualCampNotificationCopy('started', camp, 'banglish');
  assert.match(banglishCopy.title, /Live Now/i);
  assert.match(banglishCopy.body, /ekhon shuru hoye geche/i);
});

test('resolveDiscoverDeepLink routes Blood Connect camp detail, organize, and activity links', () => {
  assert.deepEqual(resolveDiscoverDeepLink('/blood/camps/camp-xyz-123'), {
    view: 'blood-camp-detail',
    params: { campId: 'camp-xyz-123' }
  });
  assert.deepEqual(resolveDiscoverDeepLink('/blood/organize'), {
    view: 'blood',
    params: { action: 'organize' }
  });
  assert.deepEqual(resolveDiscoverDeepLink('/blood/activity'), {
    view: 'blood',
    params: { action: 'activity' }
  });
  assert.equal(BLOOD_CAMPS_CHANNEL_ID, 'myjpg_blood_camps');
});

test('getFirebaseAdminDiagnostics reports honest credential availability', () => {
  const diag = getFirebaseAdminDiagnostics();
  assert.equal(typeof diag.firebaseAdminConfigured, 'boolean');
  assert.equal(typeof diag.pushReady, 'boolean');
  assert.ok(diag.reason.length > 10);
});
