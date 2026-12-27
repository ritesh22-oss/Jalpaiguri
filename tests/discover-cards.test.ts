import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  applyDiscoverSignal,
  buildDiscoverCandidates,
  createEmptyDiscoverProfile,
  evaluateNotificationEligibility,
  isMixedBengaliEnglishHeadline,
  isValidSpecificListingName,
  pickDiscoverIllustrationAssetId,
  rankDiscoverRecommendations
} from '../src/utils/smartDiscoverEngine';
import {
  DEFAULT_DISCOVER_CONFIG,
  isFoodDiscoverCategory,
  NON_PROFILED_DISCOVER_CATEGORIES
} from '../src/types/discover';
import {
  buildLocalFallbackCopy,
  validateGeminiCopyOutput
} from '../server/smartDiscoverCopy';
import {
  getActiveBannerBatch,
  getCurrentTimeBucketIst,
  getDiscoverImageLifecycleStatus,
  isImageGenerationEnabledByConfig,
  refreshBannerBatchInBackground
} from '../server/smartDiscoverImages';

const NOW_MS = Date.parse('2026-12-25T05:30:00Z'); // 11:00 IST

test('Gemini AI image generation is fully disabled with zero external SDK dependency', async () => {
  const prevFlag = process.env.DISCOVER_AI_IMAGES_ENABLED;
  try {
    delete process.env.DISCOVER_AI_IMAGES_ENABLED;
    assert.equal(isImageGenerationEnabledByConfig(), false);
    const status = getDiscoverImageLifecycleStatus();
    assert.equal(status.status, 'disabled');
    assert.equal(status.enabledByConfig, false);
    assert.equal(status.model, 'local-vector-svg');
    assert.equal(status.dailyGenerated, 0);

    const activeBatch = getActiveBannerBatch();
    assert.equal(activeBatch.status, 'disabled');
    assert.equal(Object.keys(activeBatch.images).length, 0);

    const refresh = await refreshBannerBatchInBackground(['street_food', 'dining']);
    assert.equal(refresh.generatedCount, 0);
    assert.equal(refresh.status.status, 'disabled');
  } finally {
    if (prevFlag !== undefined) process.env.DISCOVER_AI_IMAGES_ENABLED = prevFlag;
  }

  const imgSrc = fs.readFileSync('server/smartDiscoverImages.ts', 'utf8');
  assert.doesNotMatch(imgSrc, /@google\/genai/);
  assert.doesNotMatch(imgSrc, /firebase-admin\/storage/);

  assert.equal(getCurrentTimeBucketIst(new Date('2026-12-25T02:30:00Z')), 'morning');
  assert.equal(getCurrentTimeBucketIst(new Date('2026-12-25T07:30:00Z')), 'afternoon');
  assert.equal(getCurrentTimeBucketIst(new Date('2026-12-25T12:30:00Z')), 'evening');
  assert.equal(getCurrentTimeBucketIst(new Date('2026-12-25T16:30:00Z')), 'night');
});

test('local editorial SVG illustration library has 12 food, 4 education, 28 other scenes (44 total), zero <text>, zero external URLs, zero base64 rasters', () => {
  const foodSrc = fs.readFileSync('src/components/home/illustrations/FoodIllustrations.tsx', 'utf8');
  const eduSrc = fs.readFileSync('src/components/home/illustrations/EducationIllustrations.tsx', 'utf8');
  const catSrc = fs.readFileSync('src/components/home/illustrations/CategoryIllustrations.tsx', 'utf8');
  const indexSrc = fs.readFileSync('src/components/home/SmartDiscoverIllustrations.tsx', 'utf8');
  const engineSrc = fs.readFileSync('src/utils/smartDiscoverEngine.ts', 'utf8');

  const foodCases = Array.from(foodSrc.matchAll(/case '([a-z0-9_]+)':/g)).map((m) => m[1]);
  const eduCases = Array.from(eduSrc.matchAll(/case '([a-z0-9_]+)':/g)).map((m) => m[1]);
  const catCases = Array.from(catSrc.matchAll(/case '([a-z0-9_]+)':/g)).map((m) => m[1]);
  assert.equal(foodCases.length, 12);
  assert.equal(eduCases.length, 4);
  assert.equal(catCases.length, 28);
  assert.equal(foodCases.length + eduCases.length + catCases.length, 44);

  for (const [label, src] of [
    ['FoodIllustrations', foodSrc],
    ['EducationIllustrations', eduSrc],
    ['CategoryIllustrations', catSrc],
    ['SmartDiscoverIllustrations', indexSrc]
  ] as const) {
    assert.doesNotMatch(src, /<text\b/i, `${label} must not embed <text> elements in SVG`);
    assert.doesNotMatch(src, /https?:\/\//i, `${label} must not reference external URLs`);
    assert.doesNotMatch(src, /data:image\//i, `${label} must not embed base64 raster images`);
    assert.doesNotMatch(src, /education_library/, `${label} must not reference removed bookshelf education_library`);
  }
  assert.doesNotMatch(engineSrc, /education_library/, 'smartDiscoverEngine must not reference removed education_library');
  assert.match(indexSrc, /EducationIllustrationSvg/);

  assert.equal(pickDiscoverIllustrationAssetId({ id: 'fixture', category: 'government', title: 'Residence Certificate' }, 12), 'government_certificate');

  // Keyword & IST time-bucket selection maps deterministically to bundled IDs
  assert.equal(
    pickDiscoverIllustrationAssetId({ id: 'r1', category: 'street_food', title: 'Sweet Bhandar', subtitle: 'Sweets' }, 18),
    'food_bengali_sweets'
  );
  assert.equal(
    pickDiscoverIllustrationAssetId({ id: 'r2', category: 'street_food', title: 'Mountain Momo', subtitle: 'Momos' }, 18),
    'food_momos_chutney'
  );
  assert.equal(
    pickDiscoverIllustrationAssetId({ id: 'r3', category: 'dining', title: 'Royal Biryani', subtitle: 'Biryani' }, 13),
    'food_biryani_handi'
  );
  assert.equal(
    pickDiscoverIllustrationAssetId({ id: 'r4', category: 'street_food', title: 'Baker Street', subtitle: 'Bakery' }, 10),
    'food_bakery_pastries'
  );
  assert.equal(
    pickDiscoverIllustrationAssetId({ id: 'r5', category: 'street_food', title: 'Roast House', subtitle: 'Cafe' }, 9),
    'food_morning_coffee_croissant'
  );
  assert.equal(
    pickDiscoverIllustrationAssetId({ id: 'r5', category: 'street_food', title: 'Roast House', subtitle: 'Cafe' }, 19),
    'food_evening_cafe_adda'
  );
  assert.ok(foodCases.includes(pickDiscoverIllustrationAssetId({ id: 'r6', category: 'dining', title: 'River Dine' }, 22)));
});

test('education and service category subtype matching selects authentic Jalpaiguri scenes and preserves real names and hours', () => {
  // Education subtypes
  const acCollege = pickDiscoverIllustrationAssetId(
    { id: 'edu_c1', category: 'education', title: 'Ananda Chandra College', subtitle: 'College' },
    11
  );
  assert.ok(
    acCollege === 'education_college_campus' || acCollege === 'education_college_science_block',
    `Expected college scene for Ananda Chandra College, got ${acCollege}`
  );
  assert.equal(
    pickDiscoverIllustrationAssetId(
      { id: 'edu_c2', category: 'education', title: 'Jalpaiguri Government Engineering College (JGEC)', subtitle: 'College' },
      11
    ),
    'education_college_science_block'
  );
  assert.equal(
    pickDiscoverIllustrationAssetId(
      { id: 'edu_s1', category: 'education', title: 'Jalpaiguri Zilla School', subtitle: 'School' },
      10
    ),
    'education_school_campus'
  );
  assert.equal(
    pickDiscoverIllustrationAssetId(
      { id: 'edu_v1', category: 'education', title: 'Raninagar ITI', subtitle: 'Vocational' },
      15
    ),
    'education_coaching_classroom'
  );
  assert.equal(
    pickDiscoverIllustrationAssetId(
      { id: 'edu_v2', category: 'education', title: 'North Bengal Science Coaching Centre', subtitle: 'Coaching' },
      17
    ),
    'education_coaching_classroom'
  );

  // Medical, Transport, Shops & Krishi subtypes
  assert.equal(
    pickDiscoverIllustrationAssetId({ id: 'med_1', category: 'medical', title: 'Dinbazar Pharmacy', subtitle: 'Medicine Store' }, 12),
    'medical_pharmacy_shelves'
  );
  assert.equal(
    pickDiscoverIllustrationAssetId({ id: 'med_2', category: 'medical', title: 'Station Road Clinic', subtitle: 'Doctor Consultation' }, 12),
    'medical_consultation_desk'
  );
  assert.equal(
    pickDiscoverIllustrationAssetId({ id: 'tr_1', category: 'transport', title: 'Jalpaiguri ↔ Siliguri', subtitle: 'Every 20 min' }, 9),
    'transport_bus_highway'
  );
  assert.equal(
    pickDiscoverIllustrationAssetId({ id: 'tr_2', category: 'transport', title: 'Dinbazar Toto Stand', subtitle: 'Local Auto' }, 9),
    'transport_toto_avenue'
  );
  assert.equal(
    pickDiscoverIllustrationAssetId({ id: 'sh_1', category: 'shops', title: 'Dinbazar Vegetable Market', subtitle: 'Produce Bazar' }, 8),
    'shops_market_shelves'
  );
  assert.equal(
    pickDiscoverIllustrationAssetId({ id: 'sh_2', category: 'shops', title: 'Saha General Store', subtitle: 'Retail' }, 8),
    'shops_local_storefront'
  );
  assert.equal(
    pickDiscoverIllustrationAssetId({ id: 'kr_1', category: 'krishi', title: 'Dooars Tea Advisory', subtitle: 'Tea Garden' }, 7),
    'krishi_tea_garden'
  );
  assert.equal(
    pickDiscoverIllustrationAssetId({ id: 'kr_2', category: 'krishi', title: 'Jalpaiguri Mandi Prices', subtitle: 'Harvest Market' }, 7),
    'krishi_harvest_basket'
  );
  assert.equal(
    pickDiscoverIllustrationAssetId({ id: 'kr_3', category: 'krishi', title: 'Aman Paddy Guide', subtitle: 'Paddy Farming' }, 7),
    'krishi_paddy_sunrise'
  );

  // Education candidate preserves real institution name & extracts openingHours
  const candidates = buildDiscoverCandidates(
    {
      education: [
        {
          id: 'edu-c-1',
          name: 'Jalpaiguri Government Engineering College (JGEC)',
          category: 'College',
          locality: 'Danguajhar',
          openingHours: '10:00 AM - 05:00 PM',
          lat: 26.545,
          lng: 88.703,
          isVerified: true
        }
      ]
    },
    DEFAULT_DISCOVER_CONFIG,
    NOW_MS
  );
  const edu = candidates.find((c) => c.id === 'edu_edu-c-1');
  assert.ok(edu);
  assert.equal(edu.title, 'Jalpaiguri Government Engineering College (JGEC)');
  assert.notEqual(edu.title, 'Education');
  assert.equal(edu.hoursText, '10:00 AM - 05:00 PM');
  assert.equal(edu.openingHoursKnown, true);
});

test('discoveredDining merges with Firestore restaurants, dedupes duplicates, preserves real names, and forwards restaurantData', () => {
  const candidates = buildDiscoverCandidates(
    {
      restaurants: [
        {
          id: 'owner-1',
          placeId: 'gp_shared_1',
          name: 'Teesta Brew Cafe',
          category: 'Cafe',
          locality: 'Dinbazar',
          lat: 26.524,
          lng: 88.721,
          photoUrl: 'https://cdn.example.com/teesta.jpg',
          openingTime: '09:00',
          closingTime: '22:00',
          status: 'approved'
        } as any
      ],
      discoveredDining: [
        {
          id: 'gp_shared_1',
          placeId: 'shared_1',
          name: 'Teesta Brew Cafe',
          categories: ['Cafés & Coffee Shops'],
          shortFormattedAddress: 'Dinbazar, Jalpaiguri',
          lat: 26.524,
          lng: 88.721,
          isOpen: true
        } as any,
        {
          id: 'gp_momo_2',
          placeId: 'momo_2',
          name: 'Hillside Momo Corner',
          categories: ['Chinese & Momos'],
          shortFormattedAddress: 'Kadamtala, Jalpaiguri',
          lat: 26.528,
          lng: 88.719,
          weekdayDescriptions: ['Monday: 4:00 PM – 9:30 PM'],
          isOpen: true
        } as any,
        {
          id: 'gp_generic',
          name: 'Cafés & Dining',
          categories: ['Cafés & Coffee Shops']
        } as any,
        {
          id: 'gp_blank',
          name: '   ',
          categories: ['Restaurants']
        } as any
      ],
      userLocation: null
    },
    DEFAULT_DISCOVER_CONFIG,
    NOW_MS
  );

  // Deduplicated: owner-1 wins over gp_shared_1
  const shared = candidates.filter((c) => c.title === 'Teesta Brew Cafe');
  assert.equal(shared.length, 1);
  assert.equal(shared[0].id, 'rest_owner-1');
  assert.equal(shared[0].isRealListingPhoto, true);
  assert.equal(shared[0].hoursText, '09:00 – 22:00');
  assert.ok(shared[0].routeParams?.restaurantData);

  // Discovered café/momo included via categories[] array with clean locality & weekdayDescriptions
  const momo = candidates.find((c) => c.id === 'rest_gp_momo_2');
  assert.ok(momo);
  assert.equal(momo.category, 'street_food');
  assert.equal(momo.title, 'Hillside Momo Corner');
  assert.equal(momo.locality, 'Kadamtala');
  assert.equal(momo.hoursText, '4:00 PM – 9:30 PM');
  assert.equal(momo.routeParams?.restaurantData?.id, 'gp_momo_2');
  // Location denied -> NO fabricated distance
  assert.equal(momo.distanceKm, undefined);

  // Generic category labels & blank names never masquerade as listings
  assert.equal(candidates.find((c) => c.id === 'rest_gp_generic'), undefined);
  assert.equal(candidates.find((c) => c.id === 'rest_gp_blank'), undefined);
  assert.equal(isValidSpecificListingName('Cafés & Dining'), false);
  assert.equal(isValidSpecificListingName('Hillside Momo Corner'), true);
});

test('missing coordinates never produce fabricated distance or directionCoords, while valid coords populate contract fields', () => {
  const noCoordCandidates = buildDiscoverCandidates(
    {
      discoveredDining: [
        { id: 'd_nocoord', name: 'Corner Tea House', categories: ['Tea & Snacks'], locality: 'Station Road' } as any
      ],
      userLocation: { lat: 26.523, lng: 88.720, locality: 'Dinbazar' }
    },
    DEFAULT_DISCOVER_CONFIG,
    NOW_MS
  );
  const noCoordRanked = rankDiscoverRecommendations({
    candidates: noCoordCandidates,
    profile: createEmptyDiscoverProfile(true),
    config: DEFAULT_DISCOVER_CONFIG,
    nowMs: NOW_MS
  });
  const noCoord = noCoordRanked.find((r) => r.id === 'rest_d_nocoord');
  assert.ok(noCoord);
  assert.equal(noCoord.hasSpecificListing, true);
  assert.equal(noCoord.isCategoryFallback, false);
  assert.equal(noCoord.listingId, 'd_nocoord');
  assert.equal(noCoord.distanceText, undefined);
  assert.equal(noCoord.directionCoords, undefined);
  assert.ok(noCoord.illustrationAssetId);
  assert.ok(noCoord.actualCategory);

  const withCoordCandidates = buildDiscoverCandidates(
    {
      discoveredDining: [
        { id: 'd_coord', name: 'Park Bakery', categories: ['Bakery & Cake Shops'], locality: 'Raikatpara', lat: 26.526, lng: 88.725 } as any
      ],
      userLocation: { lat: 26.523, lng: 88.720, locality: 'Dinbazar' }
    },
    DEFAULT_DISCOVER_CONFIG,
    NOW_MS
  );
  const withCoordRanked = rankDiscoverRecommendations({
    candidates: withCoordCandidates,
    profile: createEmptyDiscoverProfile(true),
    config: DEFAULT_DISCOVER_CONFIG,
    nowMs: NOW_MS
  });
  const withCoord = withCoordRanked.find((r) => r.id === 'rest_d_coord');
  assert.ok(withCoord);
  assert.equal(withCoord.hasSpecificListing, true);
  assert.equal(withCoord.directionCoords?.lat, 26.526);
  assert.equal(withCoord.directionCoords?.lng, 88.725);
  assert.ok(withCoord.distanceText);
});

test('extracts genuine https listing photos and rejects unsafe URLs', () => {
  const candidates = buildDiscoverCandidates(
    {
      restaurants: [
        {
          id: 'r-photo',
          name: 'Karala River Cafe',
          category: 'Cafe',
          locality: 'Dinbazar',
          lat: 26.523,
          lng: 88.72,
          photoUrl: 'https://cdn.example.com/karala-cafe.jpg',
          openingTime: '09:00',
          closingTime: '22:00',
          status: 'approved'
        } as any,
        {
          id: 'r-unsafe',
          name: 'Local Tea Stall',
          category: 'Tea',
          locality: 'Kadamtala',
          photoUrl: 'javascript:alert(1)',
          status: 'approved'
        } as any
      ]
    },
    DEFAULT_DISCOVER_CONFIG,
    NOW_MS
  );

  const cafe = candidates.find((c) => c.id === 'rest_r-photo');
  assert.ok(cafe);
  assert.equal(cafe.isRealListingPhoto, true);
  assert.equal(cafe.illustrationUrl, 'https://cdn.example.com/karala-cafe.jpg');

  const unsafeTea = candidates.find((c) => c.id === 'rest_r-unsafe');
  assert.ok(unsafeTea);
  assert.equal(unsafeTea.isRealListingPhoto, false);
  assert.notEqual(unsafeTea.illustrationUrl, 'javascript:alert(1)');
});

test('Slide 0 is ALWAYS Food & Cafés regardless of personalization across all 4 IST time buckets', () => {
  const candidates = buildDiscoverCandidates(
    {
      restaurants: [
        { id: 'r-cafe', name: 'Morning Roast Cafe', category: 'Bakery & Cafe', locality: 'Dinbazar', status: 'approved' } as any,
        { id: 'r-biryani', name: 'Teesta Biryani House', category: 'Restaurant Biryani', locality: 'Station Road', status: 'approved' } as any
      ],
      jobs: [{ id: 'j1', title: 'Store Manager', company: 'North Bengal Mart', locality: 'Raikatpara', status: 'active' } as any],
      education: [{ id: 'e1', name: 'Jalpaiguri High School', category: 'School', locality: 'Station Road', isVerified: true }],
      schemes: [{ id: 'sc1', name: 'Student Merit Scholarship', kind: 'scholarship', categories: ['scholarships'] }],
      corridors: [{ id: 'c1', origin: 'Jalpaiguri', destination: 'Siliguri', frequency: 'Every 20 min' }]
    },
    DEFAULT_DISCOVER_CONFIG,
    NOW_MS
  );

  let heavyProfile = createEmptyDiscoverProfile(true, { languagePreference: 'en' });
  for (let i = 0; i < 6; i++) {
    heavyProfile = applyDiscoverSignal(heavyProfile, 'jobs', 'click', { entityId: `j${i}`, now: NOW_MS });
    heavyProfile = applyDiscoverSignal(heavyProfile, 'government', 'save', { entityId: `g${i}`, now: NOW_MS });
    heavyProfile = applyDiscoverSignal(heavyProfile, 'krishi', 'listing_view', { entityId: `k${i}`, now: NOW_MS });
  }

  for (const [iso, expectedId] of [
    ['2026-12-25T02:30:00Z', 'rest_r-cafe'],    // 08:00 IST morning
    ['2026-12-25T07:30:00Z', 'rest_r-biryani'], // 13:00 IST afternoon
    ['2026-12-25T12:30:00Z', 'rest_r-cafe'],    // 18:00 IST evening
    ['2026-12-25T16:30:00Z', 'rest_r-biryani']  // 22:00 IST night
  ] as const) {
    const ranked = rankDiscoverRecommendations({
      candidates,
      profile: heavyProfile,
      config: DEFAULT_DISCOVER_CONFIG,
      nowMs: Date.parse(iso),
      prioritizeFoodFirst: true
    });
    assert.ok(ranked.length >= 4);
    assert.equal(isFoodDiscoverCategory(ranked[0].candidate.category), true);
    assert.equal(ranked[0].id, expectedId);
    assert.equal(ranked[0].hasSpecificListing, true);
    assert.equal(ranked[0].isCategoryFallback, false);
    for (let i = 1; i < ranked.length; i++) {
      assert.notEqual(ranked[i].candidate.category, ranked[i - 1].candidate.category);
    }
  }
});

test('when zero verified food listings exist, Slide 0 falls back cleanly without fabricating businesses', () => {
  const candidates = buildDiscoverCandidates(
    {
      jobs: [{ id: 'j1', title: 'Accountant', locality: 'Dinbazar', status: 'active' } as any],
      banks: [{ id: 'b1', bankName: 'SBI', type: 'Branch', locality: 'Kadamtala' } as any]
    },
    DEFAULT_DISCOVER_CONFIG,
    NOW_MS
  );
  const ranked = rankDiscoverRecommendations({
    candidates,
    profile: createEmptyDiscoverProfile(true),
    config: DEFAULT_DISCOVER_CONFIG,
    nowMs: NOW_MS
  });
  assert.ok(ranked.length >= 2);
  assert.equal(isFoodDiscoverCategory(ranked[0].candidate.category), true);
  assert.equal(ranked[0].candidate.kind, 'category');
  assert.equal(ranked[0].hasSpecificListing, false);
  assert.equal(ranked[0].isCategoryFallback, true);
  assert.equal(ranked[0].placeName, undefined);
  assert.ok(ranked[0].illustrationAssetId.startsWith('food_'));
});

test('headlines mix Bengali script and English across all modes and stay grounded to listing category', () => {
  assert.equal(isMixedBengaliEnglishHeadline('বিকেলে একটু Coffee আর আড্ডা হলে কেমন হয়?'), true);
  assert.equal(isMixedBengaliEnglishHeadline('Discover popular cafés near you.'), false);
  assert.equal(isMixedBengaliEnglishHeadline('বিকেলে একটু কফি আর আড্ডা হলে কেমন হয়?'), false);
  assert.equal(isMixedBengaliEnglishHeadline('Bikle ektu coffee ar adda hole kemon hoy?'), false);

  const candidates = buildDiscoverCandidates(
    {
      discoveredDining: [
        { id: 'bk1', name: 'Sweet Oven Bakery', categories: ['Bakery & Cake Shops'], locality: 'Dinbazar' } as any,
        { id: 'dn1', name: 'Riverbank Family Dining', categories: ['Restaurants'], locality: 'Station Road' } as any
      ]
    },
    DEFAULT_DISCOVER_CONFIG,
    NOW_MS
  );
  const ranked = rankDiscoverRecommendations({
    candidates,
    profile: createEmptyDiscoverProfile(true, { languagePreference: 'en' }),
    config: { ...DEFAULT_DISCOVER_CONFIG, maxCards: 10 },
    nowMs: Date.parse('2026-12-25T07:30:00Z') // Afternoon IST
  });

  for (const rec of ranked) {
    assert.equal(isMixedBengaliEnglishHeadline(rec.headlineEn), true, `Expected mixed BN+EN: ${rec.headlineEn}`);
    assert.equal(isMixedBengaliEnglishHeadline(rec.headlineBn), true);
    assert.equal(isMixedBengaliEnglishHeadline(rec.headlineBanglish), true);
  }

  // Must NOT claim Biriyani for a generic restaurant or bakery
  const bakery = ranked.find((r) => r.id === 'rest_bk1');
  assert.ok(bakery);
  assert.doesNotMatch(bakery.headlineEn, /biriyani|biryani/i);
  const genericRest = ranked.find((r) => r.id === 'rest_dn1');
  assert.ok(genericRest);
  assert.doesNotMatch(genericRest.headlineEn, /biriyani|biryani/i);

  for (const lang of ['en', 'bn', 'banglish'] as const) {
    const fb = buildLocalFallbackCopy({
      candidateId: 'cat_street_food',
      category: 'street_food',
      generalLocality: 'Dinbazar',
      timeBucket: 'evening',
      language: lang,
      approvedReason: 'Nearby'
    });
    assert.equal(isMixedBengaliEnglishHeadline(fb.headline), true);
  }

  const basePayload = {
    candidateId: 'rest_1',
    language: 'en' as const,
    shortDescription: 'Cafes in Dinbazar',
    notificationTitle: 'Tea time',
    notificationBody: 'Fresh tea options nearby.',
    actionLabel: 'View Details'
  };
  assert.equal(validateGeminiCopyOutput({ ...basePayload, headline: 'Explore cafes in Jalpaiguri.' }, { candidateId: 'rest_1', language: 'en' }), null);
  assert.ok(validateGeminiCopyOutput({ ...basePayload, headline: 'বিকেলে একটু Coffee আর আড্ডা হলে কেমন হয়?' }, { candidateId: 'rest_1', language: 'en' }));
});

test('carousel uses local SVG illustrations & real dining discovery with zero AI image-batch calls', () => {
  const carouselSrc = fs.readFileSync('src/components/home/SmartDiscoverCarousel.tsx', 'utf8');
  assert.match(carouselSrc, /SmartDiscoverIllustration/);
  assert.match(carouselSrc, /fetchDiscoveredDining/);
  assert.match(carouselSrc, /readPersistedDiningCache/);
  assert.doesNotMatch(carouselSrc, /fetchActiveBannerBatch/);
  assert.doesNotMatch(carouselSrc, /enhanceCopyInBackground/);
  assert.doesNotMatch(carouselSrc, /AI illustration/);
  assert.doesNotMatch(carouselSrc, /Category artwork/i);
  assert.doesNotMatch(carouselSrc, /Official guide/i);

  const clientSrc = fs.readFileSync('src/utils/diningDiscoveryClient.ts', 'utf8');
  assert.match(clientSrc, /myjpg_dining_discovery_persist_v1/);
  assert.match(clientSrc, /dining_discovery_cache/);
});

test('medical category remains strictly non-profiled and blocked from push notifications', () => {
  assert.ok(NON_PROFILED_DISCOVER_CATEGORIES.has('medical'));

  let profile = createEmptyDiscoverProfile(true);
  profile = applyDiscoverSignal(profile, 'medical', 'click', { entityId: 'cat_medical', now: NOW_MS });
  profile = applyDiscoverSignal(profile, 'medical', 'listing_view', { entityId: 'cat_medical', now: NOW_MS + 1000 });
  profile = applyDiscoverSignal(profile, 'medical', 'save', { entityId: 'cat_medical', now: NOW_MS + 2000 });

  assert.equal(profile.categoryScores.medical, undefined);
  assert.equal(profile.eventHistory.length, 0);

  const medicalOnlyConfig = { ...DEFAULT_DISCOVER_CONFIG, enabledCategories: ['medical' as const] };
  const candidates = buildDiscoverCandidates({}, medicalOnlyConfig, NOW_MS);
  const medicalRec = rankDiscoverRecommendations({
    candidates,
    profile,
    config: medicalOnlyConfig,
    nowMs: NOW_MS
  }).find((r) => r.candidate.category === 'medical');

  assert.ok(medicalRec);
  assert.equal(medicalRec.qualifiesForPush, false);

  const eligibility = evaluateNotificationEligibility({
    policy: { ...DEFAULT_DISCOVER_CONFIG.notificationPolicy, enabled: true },
    userPrefs: {
      ...profile.notificationPrefs,
      recommendationsEnabled: true,
      channels: { ...profile.notificationPrefs.channels, recommendations: true }
    },
    recommendation: { ...medicalRec, confidence: 0.99 },
    nowMs: Date.parse('2026-12-25T07:00:00Z')
  });

  assert.equal(eligibility.eligible, false);
  assert.equal(eligibility.reason, 'sensitive_category_blocked');
});
