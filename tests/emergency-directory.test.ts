import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import express from 'express';

import {
  buildEmergencyShareMessage,
  buildMailtoUri,
  buildSafeExternalUrl,
  buildTelUri,
  formatStraightLineDistance,
  haversineStraightLineKm,
  launchEmergencyDialer,
  normalizeEmergencyPhone
} from '../src/utils/emergencyContactUtils';
import {
  EMERGENCY_CATEGORY_META,
  EMERGENCY_OFFICIAL_PORTALS,
  EMERGENCY_SPECIAL_SECTIONS,
  VERIFIED_EMERGENCY_CONTACTS
} from '../src/data/emergencyDirectoryData';
import { VERIFIED_JALPAIGURI_POLICE_STATIONS } from '../src/data/cityUpgradeData';
import { emergencyDirectoryRouter } from '../server/emergencyDirectory';

const FORBIDDEN_PLACEHOLDER_NUMBERS = [
  '03561-224001',
  '03561224001',
  '03561-224005',
  '03561224005',
  '03561-224100',
  '03561224100',
  '03561-224101',
  '03561224101',
  '03561-224150',
  '03561224150'
];

const EXPECTED_POLICE_STATIONS: Array<{ id: string; phone: string; email?: string }> = [
  { id: 'ps-kotwali-sadar', phone: '7810900173', email: 'kotps2015@gmail.com' },
  { id: 'ps-women-jalpaiguri', phone: '7810900187', email: 'womenpsjpg@gmail.com' },
  { id: 'ps-cyber-crime-jpg', phone: '7810900188', email: 'cyberpsjpg@gmail.com' },
  { id: 'ps-rajganj', phone: '7810900175', email: 'rajganjps2015@gmail.com' },
  { id: 'ps-maynaguri', phone: '7810900177', email: 'maynagurips@gmail.com' },
  { id: 'ps-dhupguri', phone: '7810900178', email: 'dhupguripsjpg@gmail.com' },
  { id: 'ps-banarhat', phone: '7810900179', email: 'banarhatjpg@gmail.com' },
  { id: 'ps-nagrakata', phone: '7810900182', email: 'nagrakatapsjpg@gmail.com' },
  { id: 'ps-matelli', phone: '7810900183', email: 'matelipswb@gmail.com' },
  { id: 'ps-malbazar', phone: '7810900185', email: undefined }
];

test('normalizeEmergencyPhone preserves short codes, STD landlines, mobiles, and international numbers', () => {
  assert.equal(normalizeEmergencyPhone('112'), '112');
  assert.equal(normalizeEmergencyPhone('100'), '100');
  assert.equal(normalizeEmergencyPhone('101'), '101');
  assert.equal(normalizeEmergencyPhone('102'), '102');
  assert.equal(normalizeEmergencyPhone('108'), '108');
  assert.equal(normalizeEmergencyPhone('1091'), '1091');
  assert.equal(normalizeEmergencyPhone('181'), '181');
  assert.equal(normalizeEmergencyPhone('1098'), '1098');
  assert.equal(normalizeEmergencyPhone('1930'), '1930');
  assert.equal(normalizeEmergencyPhone('1077'), '1077');
  assert.equal(normalizeEmergencyPhone('19121'), '19121');
  assert.equal(normalizeEmergencyPhone('14567'), '14567');
  assert.equal(normalizeEmergencyPhone('03561-229611'), '03561229611');
  assert.equal(normalizeEmergencyPhone('7810900173'), '7810900173');
  assert.equal(normalizeEmergencyPhone('+91 89007 93503'), '+918900793503');

  // Never prefix short emergency numbers with +91
  assert.equal(buildTelUri('112'), 'tel:112');
  assert.equal(buildTelUri('1930'), 'tel:1930');

  // Reject malformed/injection inputs
  assert.equal(normalizeEmergencyPhone('javascript:alert(1)'), null);
  assert.equal(normalizeEmergencyPhone('112<script>'), null);
  assert.equal(normalizeEmergencyPhone(''), null);
  assert.equal(buildTelUri('call-now'), null);
});

test('buildMailtoUri and buildSafeExternalUrl block injection and insecure schemes', () => {
  const validMailto = buildMailtoUri('dm-jlp@nic.in', 'Inquiry\r\nBcc:evil@example.com');
  assert.ok(validMailto);
  assert.ok(validMailto!.startsWith('mailto:dm-jlp@nic.in?'));
  assert.ok(!validMailto!.includes('\r') && !validMailto!.includes('\n'));

  assert.equal(buildMailtoUri('evil@example.com\r\nBcc:x@y.com'), null);
  assert.equal(buildMailtoUri('not-an-email'), null);

  assert.equal(buildSafeExternalUrl('https://cybercrime.gov.in/'), 'https://cybercrime.gov.in/');
  assert.equal(buildSafeExternalUrl('https://ceir.sancharsaathi.gov.in/'), 'https://ceir.sancharsaathi.gov.in/');
  assert.equal(buildSafeExternalUrl('javascript:alert(1)'), null);
  assert.equal(buildSafeExternalUrl('data:text/html,hi'), null);
  assert.equal(buildSafeExternalUrl('http://cybercrime.gov.in/'), null);
});

test('VERIFIED_EMERGENCY_CONTACTS audits all 10 police stations and forbids wrong/placeholder numbers', () => {
  const serialized = JSON.stringify(VERIFIED_EMERGENCY_CONTACTS);
  for (const bad of FORBIDDEN_PLACEHOLDER_NUMBERS) {
    assert.ok(!serialized.includes(bad), `Found forbidden placeholder number ${bad}`);
  }

  // Exact 10 Jalpaiguri District Police stations
  for (const expected of EXPECTED_POLICE_STATIONS) {
    const rec = VERIFIED_EMERGENCY_CONTACTS.find((c) => c.id === expected.id);
    assert.ok(rec, `Missing police station ${expected.id}`);
    assert.equal(rec!.isUniversalHelpline, false, `${expected.id} must be separate from universal helplines`);
    assert.equal(rec!.phone, expected.phone, `Wrong phone for ${expected.id}`);
    assert.equal(rec!.email, expected.email, `Unexpected email for ${expected.id}`);
  }

  // Explicit regression guards for previously wrong police numbers
  assert.notEqual(VERIFIED_EMERGENCY_CONTACTS.find((c) => c.id === 'ps-rajganj')?.phone, '112');
  assert.notEqual(VERIFIED_EMERGENCY_CONTACTS.find((c) => c.id === 'ps-women-jalpaiguri')?.phone, '1091');
  assert.notEqual(VERIFIED_EMERGENCY_CONTACTS.find((c) => c.id === 'ps-cyber-crime-jpg')?.phone, '1930');
  assert.equal(VERIFIED_EMERGENCY_CONTACTS.find((c) => c.id === 'ps-malbazar')?.email, undefined);

  // Also verify cityUpgradeData mirrors the 10 verified police stations cleanly
  assert.equal(VERIFIED_JALPAIGURI_POLICE_STATIONS.length, 10);
  const citySerialized = JSON.stringify(VERIFIED_JALPAIGURI_POLICE_STATIONS);
  for (const bad of FORBIDDEN_PLACEHOLDER_NUMBERS) {
    assert.ok(!citySerialized.includes(bad), `cityUpgradeData contains placeholder ${bad}`);
  }
  assert.equal(VERIFIED_JALPAIGURI_POLICE_STATIONS.find((s) => s.id === 'ps-malbazar')?.email, undefined);
});

test('Universal helplines are strictly separated and all contacts dial exact displayed number (mocked)', () => {
  const helplines = VERIFIED_EMERGENCY_CONTACTS.filter((c) => c.isUniversalHelpline);
  const codes = new Set(helplines.map((h) => h.phone));
  for (const code of ['112', '100', '101', '102', '108', '1091', '181', '1098', '1930', '1077', '14567', '19121']) {
    assert.ok(codes.has(code), `Missing universal helpline ${code}`);
  }

  for (const contact of VERIFIED_EMERGENCY_CONTACTS) {
    let dialedUri: string | null = null;
    const res = launchEmergencyDialer(contact.phone, (uri) => {
      dialedUri = uri;
    });
    assert.equal(res.ok, true, `Failed to normalize ${contact.id}: ${contact.phone}`);
    assert.equal(dialedUri, `tel:${normalizeEmergencyPhone(contact.phone)}`);
    assert.ok(contact.sourceUrl.startsWith('https://'), `${contact.id} missing https sourceUrl`);
    assert.ok(contact.lastCheckedAt, `${contact.id} missing lastCheckedAt`);
  }

  assert.equal(EMERGENCY_CATEGORY_META.length, 9);
  assert.equal(EMERGENCY_SPECIAL_SECTIONS.length, 9);
  const portalUrls = EMERGENCY_OFFICIAL_PORTALS.map((p) => p.displayUrl);
  for (const host of ['cybercrime.gov.in', 'ceir.sancharsaathi.gov.in', '112.gov.in', 'wbsedcl.in']) {
    assert.ok(portalUrls.includes(host), `Missing official portal ${host}`);
  }
});

test('Straight-line distance and voluntary share message follow safety rules', () => {
  const km = haversineStraightLineKm(26.52537, 88.7203, 26.5204, 88.7186);
  assert.ok(km !== null && km > 0.4 && km < 0.8);
  const label = formatStraightLineDistance(km, false);
  assert.ok(label && label.toLowerCase().includes('straight-line'));
  assert.ok(!label!.toLowerCase().includes('driving'));

  // Share message hides coordinates by default
  const defaultMsg = buildEmergencyShareMessage({
    locality: 'Kadamtala, Jalpaiguri',
    lat: 26.52537,
    lng: 88.7203,
    includeCoordinates: false
  });
  assert.ok(defaultMsg.includes('Kadamtala, Jalpaiguri'));
  assert.ok(!defaultMsg.includes('26.52537'));
  assert.ok(defaultMsg.toLowerCase().includes('does not dispatch'));

  // Share message includes coordinates only on explicit opt-in
  const optInMsg = buildEmergencyShareMessage({
    locality: 'Kadamtala, Jalpaiguri',
    lat: 26.52537,
    lng: 88.7203,
    includeCoordinates: true
  });
  assert.ok(optInMsg.includes('26.52537'));
  assert.ok(optInMsg.includes('https://maps.google.com/?q=26.52537,88.72030'));
});

test('EmergencyView uses MYJPG blue theme and Android native dialer enforces ACTION_DIAL without CALL_PHONE', () => {
  const viewSource = fs.readFileSync('src/components/views/EmergencyView.tsx', 'utf8');
  for (const greenHex of ['#0F1A15', '#17231E', '#11241C']) {
    assert.ok(!viewSource.includes(greenHex), `EmergencyView still contains green theme color ${greenHex}`);
  }
  assert.ok(viewSource.includes('#09182A'), 'EmergencyView missing blue dark background #09182A');
  assert.ok(viewSource.includes('#102B44'), 'EmergencyView missing blue card surface #102B44');
  assert.ok(!viewSource.includes('Auto-detecting location...'), 'EmergencyView should never stick on Auto-detecting location...');
  assert.ok(!viewSource.includes('window.alert('), 'EmergencyView must not use window.alert');
  assert.ok(!viewSource.includes('window.confirm('), 'EmergencyView must not use window.confirm');

  const ktSource = fs.readFileSync('MYJPG/androidApp/src/main/java/com/myjpg/app/MainActivity.kt', 'utf8');
  assert.ok(ktSource.includes('Intent.ACTION_DIAL'), 'MainActivity.kt missing Intent.ACTION_DIAL');
  assert.ok(ktSource.includes('Intent.ACTION_SENDTO'), 'MainActivity.kt missing Intent.ACTION_SENDTO');
  assert.ok(ktSource.includes('MYJPGEmergency'), 'MainActivity.kt missing MYJPGEmergency bridge');

  const manifestSource = fs.readFileSync('MYJPG/androidApp/src/main/AndroidManifest.xml', 'utf8');
  assert.ok(!manifestSource.includes('android.permission.CALL_PHONE'), 'AndroidManifest.xml must NOT request CALL_PHONE');
});

test('/api/emergency-directory serves offline-safe contacts and enforces auth on reports/admin', async () => {
  const app = express();
  app.use(express.json());
  app.use('/api/emergency-directory', emergencyDirectoryRouter);

  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  assert.ok(address && typeof address === 'object');
  const baseUrl = `http://127.0.0.1:${address.port}`;

  try {
    const publicRes = await fetch(`${baseUrl}/api/emergency-directory/contacts`);
    assert.equal(publicRes.status, 200);
    const data = (await publicRes.json()) as { contacts: Array<{ phone: string }> };
    assert.ok(Array.isArray(data.contacts) && data.contacts.length >= 20);
    assert.ok(data.contacts.some((c) => c.phone === '112'));

    const unauthReport = await fetch(`${baseUrl}/api/emergency-directory/reports`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ contactId: 'ps-kotwali-jalpaiguri', issueType: 'unanswered' })
    });
    assert.equal(unauthReport.status, 401);

    const unauthAdmin = await fetch(`${baseUrl}/api/emergency-directory/admin/contacts`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Test', phone: '112', sourceUrl: 'https://jalpaiguri.gov.in/' })
    });
    assert.equal(unauthAdmin.status, 401);
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});
