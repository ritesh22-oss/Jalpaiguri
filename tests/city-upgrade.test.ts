import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  buildDynamicSearchIndex,
  resolveSearchIntent,
  searchUniversalIndex
} from '../src/utils/universalSearchEngine';
import { CORE_SEARCH_REGISTRY } from '../src/data/universalSearchRegistry';
import { ALLOWED_SEARCH_VIEWS } from '../src/types/universalSearch';

test('Universal Search intent resolution routes all English, Bengali & Banglish city upgrade queries accurately', () => {
  const cases: Array<{ query: string; expectedView: string; expectedKind?: string }> = [
    { query: 'tea farming', expectedView: 'krishi-connect', expectedKind: 'krishi' },
    { query: 'মাটি পরীক্ষা', expectedView: 'krishi-connect', expectedKind: 'krishi' },
    { query: 'water jar', expectedView: 'shop-marketplace', expectedKind: 'water_haat' },
    { query: 'dinbazar haat', expectedView: 'shop-marketplace', expectedKind: 'water_haat' },
    { query: 'maths tuition', expectedView: 'workers', expectedKind: 'worker' },
    { query: 'electricity bill', expectedView: 'government', expectedKind: 'government' },
    { query: 'bsk', expectedView: 'government', expectedKind: 'government' },
    { query: 'ration dealer', expectedView: 'government', expectedKind: 'government' },
    { query: 'train timing', expectedView: 'transport', expectedKind: 'transport' },
    { query: 'cake', expectedView: 'dining-marketplace', expectedKind: 'dining' },
    { query: 'scholarship', expectedView: 'government', expectedKind: 'government' },
    { query: 'blood donor O+', expectedView: 'blood', expectedKind: 'blood_donor' },
    { query: 'khawar', expectedView: 'dining-marketplace', expectedKind: 'dining' },
    { query: 'oshudh', expectedView: 'pharmacy', expectedKind: 'pharmacy' },
    { query: 'doctor', expectedView: 'medical', expectedKind: 'medical' },
    { query: 'mechanic', expectedView: 'vehicle-services', expectedKind: 'vehicle_service' },
    { query: 'gorumara', expectedView: 'discover', expectedKind: 'tourism' },
    { query: 'cybercrime 1930', expectedView: 'emergency', expectedKind: 'emergency' },
    { query: 'event hall', expectedView: 'rentals', expectedKind: 'rental' },
    { query: 'flood alert', expectedView: 'alerts', expectedKind: 'disaster_alert' }
  ];

  for (const c of cases) {
    const res = resolveSearchIntent(c.query);
    assert.equal(res.target?.view, c.expectedView, `Expected "${c.query}" -> ${c.expectedView}, got ${res.target?.view}`);
    assert.ok(ALLOWED_SEARCH_VIEWS.has(res.target!.view), `Route ${res.target?.view} must be in ALLOWED_SEARCH_VIEWS`);
    if (c.expectedKind) {
      assert.equal(res.kind, c.expectedKind, `Expected kind ${c.expectedKind} for "${c.query}"`);
    }
  }
});

test('Universal Search index scores Banglish "rokto" & Bengali "কৃষি" without falling back to unrelated items', () => {
  const index = buildDynamicSearchIndex({});
  const rokto = searchUniversalIndex(index, 'rokto');
  assert.ok(rokto.flat.length > 0, 'Expected matches for rokto');
  assert.equal(rokto.flat[0].item.route.view, 'blood');

  const krishiBn = searchUniversalIndex(index, 'কৃষি');
  assert.ok(krishiBn.flat.length > 0, 'Expected matches for কৃষি');
  assert.equal(krishiBn.flat[0].item.route.view, 'krishi-connect');

  assert.ok(CORE_SEARCH_REGISTRY.some((i) => i.id === 'svc-bsk-kendra'));
  assert.ok(CORE_SEARCH_REGISTRY.some((i) => i.id === 'svc-water-jar-suppliers'));
  assert.ok(CORE_SEARCH_REGISTRY.some((i) => i.id === 'svc-home-tutors'));
});

test('Android NotificationChannels registers disaster, krishi, and service request channels', () => {
  const ktPath = path.resolve(
    process.cwd(),
    'MYJPG/androidApp/src/main/java/com/myjpg/app/notifications/NotificationChannels.kt'
  );
  const src = fs.readFileSync(ktPath, 'utf8');
  for (const id of [
    'myjpg_emergency_safety',
    'myjpg_disaster_alerts',
    'myjpg_blood_requests',
    'myjpg_city_pulse',
    'myjpg_government_schemes',
    'myjpg_krishi_alerts',
    'myjpg_service_requests',
    'myjpg_recommendations',
    'myjpg_account_transactional'
  ]) {
    assert.ok(src.includes(id), `Missing FCM channel ID ${id} in NotificationChannels.kt`);
  }
});

test('Express /api/krishi/* and /api/city/* endpoints enforce zero-fabrication and admin auth', async () => {
  process.env.VERCEL = '1';
  process.env.NODE_ENV = 'test';
  delete process.env.DATA_GOV_API_KEY;
  const { default: app } = await import('../server');
  const server = app.listen(0, '127.0.0.1');
  await new Promise<void>((resolve) => server.once('listening', resolve));
  const base = `http://127.0.0.1:${(server.address() as { port: number }).port}`;

  try {
    const [advRes, priceRes, ctrRes, srcRes, disRes, bloodRes, govRes, comRes, trnRes, tourRes] = await Promise.all([
      fetch(`${base}/api/krishi/advisories`),
      fetch(`${base}/api/krishi/prices`),
      fetch(`${base}/api/krishi/centers`),
      fetch(`${base}/api/city/sources`),
      fetch(`${base}/api/city/alerts/disaster`),
      fetch(`${base}/api/city/blood-hub`),
      fetch(`${base}/api/city/government-extras`),
      fetch(`${base}/api/city/commerce-extras`),
      fetch(`${base}/api/city/public-transport`),
      fetch(`${base}/api/city/tourism`)
    ]);

    for (const r of [advRes, priceRes, ctrRes, srcRes, disRes, bloodRes, govRes, comRes, trnRes, tourRes]) {
      assert.equal(r.status, 200, `Expected 200 OK for ${r.url}`);
    }

    const priceData = await priceRes.json();
    assert.ok(Array.isArray(priceData.officialLinks) && priceData.officialLinks.length > 0);
    assert.equal(priceData.source, 'verified_sources_unavailable');

    const advData = await advRes.json();
    assert.ok(Array.isArray(advData.items) && advData.items.length > 0);

    const bloodData = await bloodRes.json();
    assert.ok(Array.isArray(bloodData.bloodBanks) && bloodData.bloodBanks.length > 0);
    assert.equal(bloodData.eraktkoshPortal, 'https://eraktkosh.mohfw.gov.in/');

    const tourData = await tourRes.json();
    assert.ok(Array.isArray(tourData.places) && tourData.places.length > 0);
    assert.ok(Array.isArray(tourData.policeStations) && tourData.policeStations.length > 0);

    // Protected admin endpoints must reject unauthenticated writes
    const unauthKrishi = await fetch(`${base}/api/krishi/admin/advisories`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ crop: 'Tea', title: 'Test', summary: 'Test' })
    });
    assert.ok([401, 403].includes(unauthKrishi.status));

    const unauthDisaster = await fetch(`${base}/api/city/admin/alerts/disaster`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title: 'Test', affectedLocality: 'Jalpaiguri', sourceName: 'DDMA', description: 'Test' })
    });
    assert.ok([401, 403].includes(unauthDisaster.status));
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});
