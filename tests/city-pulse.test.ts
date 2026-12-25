import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  classifyAndFilterJalpaiguri,
  deduplicateAndMergeItems,
  isCityNewsCacheStale,
  parseFlexiblePublishedDate,
  parseJalpaiguriGovNotices,
  parseRssFeedXml,
  selectProgressiveNewsWindow,
  type CityNewsItem,
} from '../server/services/cityPulseService';
import {
  formatRelativeTime,
  getFreshnessTierLabel,
  getScopeLabel,
  prioritizeCityPulseUpdates,
} from '../src/utils/cityPulseUtils';

test('news cache revalidation threshold is five minutes and preserves a fresh sync', () => {
  const now = Date.parse('2026-12-25T14:00:00Z');
  assert.equal(isCityNewsCacheStale(now - 4 * 60_000, now), false);
  assert.equal(isCityNewsCacheStale(now - 6 * 60_000, now), true);
  assert.equal(isCityNewsCacheStale(0, now), true);
});

test('parseRssFeedXml unwraps Bing apiclick URLs and cleans publisher suffixes', () => {
  const xml = `<?xml version="1.0" encoding="utf-8"?>
  <rss version="2.0" xmlns:News="http://www.bing.com/news">
    <channel>
      <item>
        <title>Teesta bridge repair update in Jalpaiguri - Telegraph India</title>
        <link>https://www.bing.com/news/apiclick.aspx?ref=FexRss&amp;url=https%3A%2F%2Fwww.telegraphindia.com%2Fwest-bengal%2Fjalpaiguri-teesta-update%2Fcid%2F12345&amp;c=abc</link>
        <pubDate>Sat, 19 Dec 2026 08:30:00 GMT</pubDate>
        <description>Traffic diversion announced near Teesta bridge in Jalpaiguri town.</description>
        <News:Source>Telegraph India</News:Source>
        <News:Image>https://www.telegraphindia.com/images/teesta.jpg</News:Image>
      </item>
      <item>
        <title>জলপাইগুড়িতে নতুন সরকারি বাস রুট চালু - Ei Samay</title>
        <link>https://eisamay.com/west-bengal-news/others/jalpaiguri-bus-route/articleshow/1234.cms</link>
        <pubDate>Fri, 18 Dec 2026 11:00:00 +0530</pubDate>
        <description>কদমতলা থেকে নতুন বাস রুট চালু হলো।</description>
        <source>Ei Samay</source>
      </item>
    </channel>
  </rss>`;

  const parsed = parseRssFeedXml(xml, {
    sourceChannel: 'test_rss',
    defaultLanguage: 'en',
  });

  assert.equal(parsed.length, 2);
  assert.equal(parsed[0].url, 'https://www.telegraphindia.com/west-bengal/jalpaiguri-teesta-update/cid/12345');
  assert.equal(parsed[0].title, 'Teesta bridge repair update in Jalpaiguri');
  assert.equal(parsed[0].publisher, 'Telegraph India');
  assert.equal(parsed[0].imageUrlCandidate, 'https://www.telegraphindia.com/images/teesta.jpg');
  assert.equal(parsed[0].languageOriginal, 'en');

  assert.equal(parsed[1].languageOriginal, 'bn');
  assert.equal(parsed[1].titleBn, 'জলপাইগুড়িতে নতুন সরকারি বাস রুট চালু');
});

test('parseJalpaiguriGovNotices extracts DD/MM/YYYY notices with date precision', () => {
  const html = `
  <table>
    <thead><tr><th>Title</th><th>Description</th><th>Date</th></tr></thead>
    <tbody>
      <tr>
        <td><a href="/notice/emrs-nagrakata-admission">EMRS Nagrakata Admission Notice 2026</a></td>
        <td>Admission notice for Class VI in EMRS Nagrakata, Jalpaiguri</td>
        <td>17/12/2026</td>
      </tr>
      <tr>
        <td>জলপাইগুড়ি জেলা মেলা ঘোষণা</td>
        <td><a href="https://jalpaiguri.gov.in/files/mela.pdf">PDF</a></td>
        <td>15-12-2026</td>
      </tr>
    </tbody>
  </table>`;

  const notices = parseJalpaiguriGovNotices(html, {
    categoryHint: 'Government',
    isEvent: false,
    sourceUrl: 'https://jalpaiguri.gov.in/notice_category/announcements/',
    lang: 'en',
  });

  assert.equal(notices.length, 2);
  assert.equal(notices[0].url, 'https://jalpaiguri.gov.in/notice/emrs-nagrakata-admission');
  assert.equal(notices[0].publishedTimePrecision, 'date');
  assert.ok(notices[0].publishedAtMs && Number.isFinite(notices[0].publishedAtMs));
  assert.equal(notices[1].url, 'https://jalpaiguri.gov.in/files/mela.pdf');
});

test('parseFlexiblePublishedDate distinguishes datetime and date-only IST values', () => {
  const nowMs = Date.parse('2026-12-20T12:00:00+05:30');
  const dmy = parseFlexiblePublishedDate('18/12/2026', nowMs);
  assert.ok(dmy);
  assert.equal(dmy.precision, 'date');
  assert.equal(dmy.iso, new Date('2026-12-18T12:00:00+05:30').toISOString());

  const fullIso = parseFlexiblePublishedDate('2026-12-20T09:15:00+05:30', nowMs);
  assert.ok(fullIso);
  assert.equal(fullIso.precision, 'datetime');

  const farFuture = parseFlexiblePublishedDate('2030-01-01T10:00:00Z', nowMs);
  assert.equal(farFuture, null);
});

test('classifyAndFilterJalpaiguri classifies city vs district and rejects spam/outside cities', () => {
  const cityHit = classifyAndFilterJalpaiguri(
    'Kadamtala drainage repair begins today',
    'Jalpaiguri Municipality begins storm drain cleaning near Merchant Road.',
    '',
    'https://uttarbangasambad.com/kadamtala-drain'
  );
  assert.equal(cityHit.accepted, true);
  assert.equal(cityHit.scope, 'city');
  assert.equal(cityHit.locality, 'Kadamtala, Jalpaiguri');

  const districtHit = classifyAndFilterJalpaiguri(
    'Malbazar tea estate welfare camp organized',
    'District health team visits Malbazar in Jalpaiguri.',
    '',
    'https://anandabazar.com/malbazar-camp'
  );
  assert.equal(districtHit.accepted, true);
  assert.equal(districtHit.scope, 'district');
  assert.equal(districtHit.locality, 'Malbazar, Jalpaiguri');

  const autoSpam = classifyAndFilterJalpaiguri(
    'Honda Activa 6G On-Road Price in Jalpaiguri',
    'Check bike prices in Jalpaiguri',
    'Jalpaiguri',
    'https://www.bikewale.com/honda-bikes/activa-6g/price-in-jalpaiguri/'
  );
  assert.equal(autoSpam.accepted, false);

  const outsideCity = classifyAndFilterJalpaiguri(
    'Kolkata metro services delayed due to signal snag',
    'Commuters in Siliguri and Jalpaiguri also monitored regional rail bulletin.',
    '',
    'https://telegraphindia.com/kolkata-metro'
  );
  assert.equal(outsideCity.accepted, false);
});

test('deduplicateAndMergeItems merges matching stories across publishers', () => {
  const baseNow = '2026-12-20T06:00:00.000Z';
  const itemA: CityNewsItem = {
    id: 'cp_1',
    title: 'Jalpaiguri Municipality announces winter water pipeline maintenance',
    summary: 'Supply hours adjusted across Dinbazar and Kadamtala.',
    category: 'Utilities',
    locality: 'Dinbazar, Jalpaiguri',
    scope: 'city',
    freshnessTier: 'latest',
    city: 'Jalpaiguri',
    publishedAt: baseNow,
    publishedTimePrecision: 'datetime',
    discoveredAt: baseNow,
    updatedAt: baseNow,
    sourceVerificationAt: baseNow,
    sources: [{ title: 'Item A', publisher: 'Uttarbanga Sambad', url: 'https://uttarbangasambad.com/water-1' }],
    priority: 'important',
    verificationStatus: 'verified',
    hasVerifiedImage: false,
    revision: 1,
    deduplicationKey: 'k1',
  };

  const itemB: CityNewsItem = {
    ...itemA,
    id: 'cp_2',
    title: 'Winter water pipeline maintenance announced by Jalpaiguri Municipality',
    titleBn: 'জলপাইগুড়ি পুরসভার পানীয় জলের লাইন মেরামতির ঘোষণা',
    sources: [{ title: 'Item B', publisher: 'Ei Samay', url: 'https://eisamay.com/water-1?utm_source=gn' }],
    imageUrl: 'https://eisamay.com/img/water.jpg',
    imageSource: 'og:image',
    hasVerifiedImage: true,
  };

  const merged = deduplicateAndMergeItems([itemA], [itemB]);
  assert.equal(merged.length, 1);
  assert.equal(merged[0].sources.length, 2);
  assert.equal(merged[0].hasVerifiedImage, true);
  assert.equal(merged[0].titleBn, 'জলপাইগুড়ি পুরসভার পানীয় জলের লাইন মেরামতির ঘোষণা');
});

test('selectProgressiveNewsWindow keeps today news separate from older updates', () => {
  const nowMs = Date.parse('2026-12-20T12:00:00+05:30');
  const makeItem = (idx: number, hoursAgo: number, isEvent = false): CityNewsItem => {
    const pubIso = new Date(nowMs - hoursAgo * 3600 * 1000).toISOString();
    return {
      id: `cp_${idx}`,
      title: `Jalpaiguri civic update #${idx}`,
      summary: `Summary ${idx}`,
      category: isEvent ? 'Events' : 'Latest',
      locality: 'Jalpaiguri City',
      scope: 'city',
      freshnessTier: 'latest',
      city: 'Jalpaiguri',
      publishedAt: pubIso,
      publishedTimePrecision: 'datetime',
      discoveredAt: pubIso,
      updatedAt: pubIso,
      sourceVerificationAt: pubIso,
      sources: [{ title: `Story ${idx}`, publisher: 'Telegraph India', url: `https://telegraphindia.com/s-${idx}` }],
      priority: 'normal',
      verificationStatus: 'verified',
      isEvent,
      eventStartAt: isEvent ? new Date(nowMs + 24 * 3600 * 1000).toISOString() : undefined,
      hasVerifiedImage: false,
      revision: 1,
      deduplicationKey: `k_${idx}`,
    };
  };

  // Two stories were published today; older stories should not be mixed into today's feed.
  const samplePool = [
    makeItem(1, 3),
    makeItem(2, 12),
    makeItem(3, 72),
    makeItem(4, 96),
    makeItem(5, 120),
    makeItem(6, 130),
    makeItem(7, 150),
    makeItem(8, 300),
    makeItem(9, 200, true),
  ];

  const windowRes = selectProgressiveNewsWindow(samplePool, nowMs);
  assert.equal(windowRes.activeWindowHours, 24);
  assert.equal(windowRes.items.length, 3); // 2 current stories plus one upcoming event
  assert.equal(windowRes.items.find((i) => i.id === 'cp_1')?.freshnessTier, 'latest');
  assert.equal(windowRes.items.some((i) => i.id === 'cp_3'), false);
  assert.equal(windowRes.items.find((i) => i.id === 'cp_9')?.freshnessTier, 'event');

  const clientPreferred = prioritizeCityPulseUpdates(samplePool, nowMs);
  assert.deepEqual(clientPreferred.map((item) => item.id), ['cp_1', 'cp_2', 'cp_9']);
});

test('selectProgressiveNewsWindow falls back to the last seven days only when today has no news', () => {
  const nowMs = Date.parse('2026-12-20T12:00:00+05:30');
  const oldWeekStory = {
    id: 'week-old', title: 'Older verified Jalpaiguri story', summary: 'A verified story.',
    category: 'Latest' as const, locality: 'Jalpaiguri City', scope: 'city' as const,
    freshnessTier: 'recent' as const, city: 'Jalpaiguri' as const,
    publishedAt: new Date(nowMs - 6 * 24 * 60 * 60 * 1000).toISOString(),
    publishedTimePrecision: 'datetime' as const,
    discoveredAt: new Date(nowMs).toISOString(), updatedAt: new Date(nowMs).toISOString(),
    sourceVerificationAt: new Date(nowMs).toISOString(),
    sources: [{ title: 'Story', publisher: 'Verified Source', url: 'https://example.org/story' }],
    priority: 'normal' as const, verificationStatus: 'verified' as const,
    hasVerifiedImage: false, revision: 1, deduplicationKey: 'old-week-story',
  } satisfies CityNewsItem;
  const result = selectProgressiveNewsWindow([oldWeekStory], nowMs);
  assert.equal(result.activeWindowHours, 168);
  assert.equal(result.items[0].id, 'week-old');
});

test('formatRelativeTime and labels obey IST datetime vs date-only precision rules', () => {
  const nowMs = Date.parse('2026-12-20T15:00:00+05:30');
  assert.equal(formatRelativeTime('2026-12-20T14:59:40+05:30', false, 'datetime', nowMs), 'Just now');
  assert.equal(formatRelativeTime('2026-12-20T14:40:00+05:30', false, 'datetime', nowMs), '20m ago');
  assert.equal(formatRelativeTime('2026-12-20T11:00:00+05:30', false, 'datetime', nowMs), '4h ago');
  assert.equal(formatRelativeTime('2026-12-19T18:00:00+05:30', false, 'datetime', nowMs), 'Yesterday');
  assert.equal(formatRelativeTime('2026-12-20T12:00:00+05:30', false, 'date', nowMs), 'Today');
  assert.equal(formatRelativeTime('2026-12-17T12:00:00+05:30', false, 'date', nowMs), '3 days ago');
  assert.equal(formatRelativeTime('2026-12-12T12:00:00+05:30', false, 'date', nowMs), '1 week ago');

  assert.equal(getFreshnessTierLabel('latest', false), 'Latest News');
  assert.equal(getFreshnessTierLabel('event', true), 'আসন্ন অনুষ্ঠান');
  assert.equal(getScopeLabel('city', false), 'City');
  assert.equal(getScopeLabel('district', true), 'জলপাইগুড়ি জেলা');
});

test('Express API serves GET /api/news and protects /api/internal/news/sync', async () => {
  process.env.VERCEL = '1';
  process.env.NODE_ENV = 'test';
  process.env.NEWS_SYNC_SECRET = 'test-cron-secret-123';
  const { default: app } = await import('../server');
  const server = app.listen(0, '127.0.0.1');
  await new Promise<void>((resolve) => server.once('listening', resolve));
  const base = `http://127.0.0.1:${(server.address() as { port: number }).port}`;

  try {
    const newsRes = await fetch(`${base}/api/news`);
    assert.equal(newsRes.status, 200);
    const newsJson = await newsRes.json();
    assert.ok(Array.isArray(newsJson.items));
    assert.ok(newsJson.syncStatus);
    assert.equal(typeof newsJson.syncStatus.status, 'string');
    assert.equal(typeof newsJson.syncStatus.activeWindowHours, 'number');

    const unauthSync = await fetch(`${base}/api/internal/news/sync`, { method: 'POST' });
    assert.equal(unauthSync.status, 401);
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});
