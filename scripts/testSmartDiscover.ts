import assert from 'node:assert/strict';
import {
  DEFAULT_DISCOVER_CONFIG,
  DEFAULT_NOTIFICATION_POLICY,
  DEFAULT_USER_NOTIFICATION_PREFS
} from '../src/types/discover';
import {
  applyDiscoverSignal,
  buildDiscoverCandidates,
  canPersonalizeProfile,
  createEmptyDiscoverProfile,
  evaluateNotificationEligibility,
  headlineSimilarity,
  isSensitiveDiscoverToken,
  isWithinQuietHours,
  mapSearchQueryToDiscoverCategory,
  mapViewToDiscoverCategory,
  rankDiscoverRecommendations,
  resolveDiscoverDeepLink,
  resolveEffectiveLanguage,
  resolveEffectiveRatios,
  SIGNAL_WEIGHTS
} from '../src/utils/smartDiscoverEngine';
import {
  buildLocalFallbackCopy,
  validateGeminiCopyOutput
} from '../server/smartDiscoverCopy';

const NOW = Date.parse('2026-12-22T12:30:00+05:30'); // 12:30 PM IST (outside quiet hours)
const QUIET_NOW = Date.parse('2026-12-22T22:30:00+05:30'); // 10:30 PM IST (quiet hours)

let passed = 0;
function test(name: string, fn: () => void) {
  fn();
  passed += 1;
  console.log(`✓ ${name}`);
}

const sampleSources = {
  restaurants: [
    { id: 'r1', name: 'Teesta Spice Kitchen', category: 'Bengali Restaurant', locality: 'Station Road', lat: 26.521, lng: 88.719, rating: 4.5, status: 'approved', updatedAt: new Date(NOW - 2 * 86_400_000).toISOString() },
    { id: 'r2', name: 'Corner Chai & Momo', category: 'Cafe & Street Food', locality: 'Merchant Road', lat: 26.525, lng: 88.722, rating: 4.2, status: 'approved', updatedAt: new Date(NOW - 5 * 86_400_000).toISOString() },
    { id: 'r3', name: 'Draft Hidden Diner', category: 'Restaurant', status: 'draft' },
    { id: 'r4', name: 'Suspended Bistro', category: 'Restaurant', status: 'suspended' }
  ] as any,
  shops: [
    { id: 's1', name: 'Jalpaiguri Pet & Aquarium', category: 'Pet Shop', locality: 'Kadamtala', lat: 26.518, lng: 88.716, status: 'approved', updatedAt: new Date(NOW - 10 * 86_400_000).toISOString() },
    { id: 's2', name: 'Pending Shop', category: 'Grocery', status: 'pending' }
  ] as any,
  workers: [
    { id: 'w1', name: 'Raju Das', profession: 'Bike Mechanic', category: 'Mechanic', serviceArea: 'Dinbazar', lat: 26.522, lng: 88.72, status: 'approved', rating: 4.7 },
    { id: 'w2', name: 'Amit Roy', profession: 'Electrician', category: 'Electrician', serviceArea: 'Raikatpara', lat: 26.53, lng: 88.725, status: 'approved' },
    { id: 'w3', name: 'Inactive Worker', profession: 'Plumber', status: 'inactive' }
  ] as any,
  jobs: [
    { id: 'j1', title: 'Store Executive', company: 'North Bengal Mart', location: 'College Para', lat: 26.526, lng: 88.715, status: 'approved', postedAt: new Date(NOW - 3 * 86_400_000).toISOString() },
    { id: 'j2', title: 'Expired Vacancy', company: 'Old Co', status: 'approved', expiresAt: new Date(NOW - 86_400_000).toISOString() },
    { id: 'j3', title: 'Deleted Job', company: 'Gone Co', status: 'deleted' }
  ] as any,
  rentals: [
    { id: 'rt1', title: 'Scooty on Rent', type: 'Two-Wheeler', area: 'Station Road', lat: 26.521, lng: 88.719, status: 'approved' }
  ] as any,
  banks: [
    { id: 'b1', bankName: 'SBI', branchName: 'Jalpaiguri Main', type: 'Branch', locality: 'Court Para', latitude: 26.522, longitude: 88.718, is24x7: false, openingHours: '10am-4pm' },
    { id: 'b2', bankName: 'HDFC ATM', branchName: 'Merchant Road', type: 'ATM', locality: 'Merchant Road', latitude: 26.524, longitude: 88.721, is24x7: true, atm24x7: true, openingHours: '24x7' }
  ] as any,
  userLocation: { lat: 26.521, lng: 88.719, locality: 'Station Road' }
};

test('Event weights match Smart Discover 2.0 specification', () => {
  assert.equal(SIGNAL_WEIGHTS.category_open, 1);
  assert.equal(SIGNAL_WEIGHTS.search_select, 3);
  assert.equal(SIGNAL_WEIGHTS.listing_view, 2);
  assert.equal(SIGNAL_WEIGHTS.active_dwell, 2);
  assert.equal(SIGNAL_WEIGHTS.save, 5);
  assert.equal(SIGNAL_WEIGHTS.favorite, 5);
  assert.equal(SIGNAL_WEIGHTS.click, 4);
  assert.equal(SIGNAL_WEIGHTS.dismiss, -5);
  assert.equal(SIGNAL_WEIGHTS.not_interested, -10);
});

test('Sensitive tokens (health, blood, SOS, hardship, eligibility) are strictly blocked', () => {
  const blocked = [
    'sos', 'safety-sos', 'blood-request', 'doctor-detail', 'hospital',
    'pharmacy', 'mental', 'bpl', 'ration-card-bpl', 'hardship', 'caste',
    'disability', 'welfare-eligibility'
  ];
  for (const token of blocked) {
    assert.equal(isSensitiveDiscoverToken(token), true, `Expected sensitive token blocked: ${token}`);
  }
  assert.equal(mapViewToDiscoverCategory('doctor-detail'), null);
  assert.equal(mapSearchQueryToDiscoverCategory('urgent O+ blood donor near hospital'), null);
  assert.equal(mapSearchQueryToDiscoverCategory('bpl hardship assistance'), null);
  // Word-boundary check: "mechanic" must NOT match "cha"
  assert.equal(mapSearchQueryToDiscoverCategory('bike mechanic near me'), 'vehicle_repair');
  assert.equal(mapSearchQueryToDiscoverCategory('hot cha near station'), 'street_food');
});

test('Blocked, draft, pending, suspended, inactive, deleted, and expired listings excluded', () => {
  const candidates = buildDiscoverCandidates(sampleSources, DEFAULT_DISCOVER_CONFIG, NOW);
  const ids = new Set(candidates.map((c) => c.id));
  assert.equal(ids.has('rest_r1'), true);
  assert.equal(ids.has('rest_r3'), false);
  assert.equal(ids.has('rest_r4'), false);
  assert.equal(ids.has('shop_s2'), false);
  assert.equal(ids.has('worker_w3'), false);
  assert.equal(ids.has('job_j2'), false);
  assert.equal(ids.has('job_j3'), false);
  assert.equal(ids.has('bank_b1'), true);
  assert.equal(ids.has('bank_b2'), true);
});

test('Minor profiles and opt-out users never accumulate behavioral affinity', () => {
  const minor = createEmptyDiscoverProfile(true, { isMinorProfile: true });
  assert.equal(canPersonalizeProfile(minor), false);
  const afterMinor = applyDiscoverSignal(minor, 'jobs', 'save', { entityId: 'job_j1', now: NOW });
  assert.equal(afterMinor.categoryScores.jobs, undefined);

  const optedOut = createEmptyDiscoverProfile(false);
  assert.equal(canPersonalizeProfile(optedOut), false);
  const afterOptOut = applyDiscoverSignal(optedOut, 'dining', 'click', { entityId: 'rest_r1', now: NOW });
  assert.equal(afterOptOut.categoryScores.dining, undefined);
});

test('Distinct users receive distinct personalized rankings', () => {
  const candidates = buildDiscoverCandidates(sampleSources, DEFAULT_DISCOVER_CONFIG, NOW);

  let foodUser = createEmptyDiscoverProfile(true);
  foodUser = applyDiscoverSignal(foodUser, 'dining', 'save', { entityId: 'rest_r1', now: NOW });
  foodUser = applyDiscoverSignal(foodUser, 'street_food', 'search_select', { now: NOW });

  let jobUser = createEmptyDiscoverProfile(true);
  jobUser = applyDiscoverSignal(jobUser, 'jobs', 'save', { entityId: 'job_j1', now: NOW });
  jobUser = applyDiscoverSignal(jobUser, 'jobs', 'click', { entityId: 'job_j1', now: NOW });

  const foodRecs = rankDiscoverRecommendations({ candidates, profile: foodUser, config: DEFAULT_DISCOVER_CONFIG, nowMs: NOW });
  const jobRecs = rankDiscoverRecommendations({ candidates, profile: jobUser, config: DEFAULT_DISCOVER_CONFIG, nowMs: NOW });

  assert.notEqual(foodRecs[0].candidate.category, jobRecs[0].candidate.category);
  assert.ok(['dining', 'street_food'].includes(foodRecs[0].candidate.category));
  assert.equal(jobRecs[0].candidate.category, 'jobs');
});

test('Three-language copy generation (EN / BN / Banglish) & similarity dedup work', () => {
  const candidates = buildDiscoverCandidates(sampleSources, DEFAULT_DISCOVER_CONFIG, NOW);
  const recs = rankDiscoverRecommendations({
    candidates,
    profile: createEmptyDiscoverProfile(true, { languagePreference: 'banglish' }),
    config: DEFAULT_DISCOVER_CONFIG,
    nowMs: NOW
  });
  assert.ok(recs.length > 0);
  assert.equal(recs[0].language, 'banglish');
  assert.ok(recs[0].headlineEn.length > 0);
  assert.ok(recs[0].headlineBn.length > 0);
  assert.ok(recs[0].headlineBanglish.length > 0);
  assert.equal(resolveEffectiveLanguage('app', true, 'en'), 'bn');
  assert.equal(resolveEffectiveLanguage('app', false, 'en'), 'en');
  assert.equal(resolveEffectiveLanguage('banglish', true, 'en'), 'banglish');
  assert.ok(headlineSimilarity('Food around Jalpaiguri', 'Food around Jalpaiguri') === 1);
});

test('Cohort-gated collaborative filtering ignores cohorts < 5 and boosts >= 5', () => {
  const candidates = buildDiscoverCandidates(sampleSources, DEFAULT_DISCOVER_CONFIG, NOW);
  let profile = createEmptyDiscoverProfile(true);
  profile = applyDiscoverSignal(profile, 'dining', 'save', { entityId: 'rest_r1', now: NOW });

  const smallCohort = rankDiscoverRecommendations({
    candidates,
    profile,
    coOccurrence: { dining: { courier: 3 } },
    config: { ...DEFAULT_DISCOVER_CONFIG, minCollaborativeCohortSize: 5 },
    nowMs: NOW
  });
  const courierSmall = smallCohort.find((r) => r.candidate.category === 'courier');
  if (courierSmall) assert.equal(courierSmall.scoreBreakdown.collaborative, 0);

  const largeCohort = rankDiscoverRecommendations({
    candidates,
    profile,
    coOccurrence: { dining: { jobs: 20 } },
    config: { ...DEFAULT_DISCOVER_CONFIG, minCollaborativeCohortSize: 5, maxCards: 10 },
    nowMs: NOW
  });
  const jobLarge = largeCohort.find((r) => r.candidate.category === 'jobs');
  assert.ok(jobLarge && jobLarge.scoreBreakdown.collaborative > 0);
});

test('Bandit readiness activates only after feedback threshold', () => {
  const cold = resolveEffectiveRatios(DEFAULT_DISCOVER_CONFIG, {});
  assert.equal(cold.banditActive, false);
  const warm = resolveEffectiveRatios(DEFAULT_DISCOVER_CONFIG, {
    dining: { impressions: 200, clicks: 4, dismissals: 20, notInterested: 20, notificationsSent: 0, notificationsOpened: 0, deliveryFailures: 0, errors: 0 }
  });
  assert.equal(warm.banditActive, true);
  assert.ok(warm.exploration > cold.exploration);
});

test('Kill switch halts recommendations and push eligibility', () => {
  const candidates = buildDiscoverCandidates(sampleSources, DEFAULT_DISCOVER_CONFIG, NOW);
  const recs = rankDiscoverRecommendations({
    candidates,
    profile: createEmptyDiscoverProfile(true),
    config: { ...DEFAULT_DISCOVER_CONFIG, killSwitch: true },
    nowMs: NOW
  });
  assert.equal(recs.length, 0);

  const check = evaluateNotificationEligibility({
    policy: DEFAULT_NOTIFICATION_POLICY,
    userPrefs: { ...DEFAULT_USER_NOTIFICATION_PREFS, recommendationsEnabled: true, channels: { ...DEFAULT_USER_NOTIFICATION_PREFS.channels, recommendations: true } },
    killSwitch: true,
    recommendation: null,
    nowMs: NOW
  });
  assert.equal(check.eligible, false);
  assert.equal(check.reason, 'kill_switch_active');
});

test('Notification policy enforces quiet hours, opt-in, daily/weekly caps, 12h gap, and recent category suppression', () => {
  const candidates = buildDiscoverCandidates(sampleSources, DEFAULT_DISCOVER_CONFIG, NOW);
  let profile = createEmptyDiscoverProfile(true);
  profile = applyDiscoverSignal(profile, 'dining', 'save', { entityId: 'rest_r1', now: NOW });
  profile = applyDiscoverSignal(profile, 'dining', 'click', { entityId: 'rest_r1', now: NOW });
  const rec = rankDiscoverRecommendations({ candidates, profile, config: DEFAULT_DISCOVER_CONFIG, nowMs: NOW })[0];
  rec.confidence = 0.82;

  const optedInPrefs = {
    ...DEFAULT_USER_NOTIFICATION_PREFS,
    recommendationsEnabled: true,
    channels: { ...DEFAULT_USER_NOTIFICATION_PREFS.channels, recommendations: true }
  };

  assert.equal(isWithinQuietHours(22, 21, 8), true);
  assert.equal(isWithinQuietHours(7, 21, 8), true);
  assert.equal(isWithinQuietHours(12, 21, 8), false);

  assert.equal(
    evaluateNotificationEligibility({ policy: DEFAULT_NOTIFICATION_POLICY, userPrefs: optedInPrefs, recommendation: rec, nowMs: NOW }).eligible,
    true
  );
  assert.equal(
    evaluateNotificationEligibility({ policy: DEFAULT_NOTIFICATION_POLICY, userPrefs: optedInPrefs, recommendation: rec, nowMs: QUIET_NOW }).reason,
    'quiet_hours'
  );
  assert.equal(
    evaluateNotificationEligibility({ policy: DEFAULT_NOTIFICATION_POLICY, userPrefs: optedInPrefs, recommendation: rec, sentTodayCount: 1, nowMs: NOW }).reason,
    'daily_limit_reached'
  );
  assert.equal(
    evaluateNotificationEligibility({ policy: DEFAULT_NOTIFICATION_POLICY, userPrefs: optedInPrefs, recommendation: rec, sentThisWeekCount: 4, nowMs: NOW }).reason,
    'weekly_limit_reached'
  );
  assert.equal(
    evaluateNotificationEligibility({ policy: DEFAULT_NOTIFICATION_POLICY, userPrefs: optedInPrefs, recommendation: rec, lastSentAtMs: NOW - 6 * 3_600_000, nowMs: NOW }).reason,
    'min_interval_not_elapsed'
  );
  assert.equal(
    evaluateNotificationEligibility({ policy: DEFAULT_NOTIFICATION_POLICY, userPrefs: optedInPrefs, recommendation: rec, recentSentCategories: [rec.candidate.category], nowMs: NOW }).reason,
    'recent_category_suppressed'
  );
});

test('Deep-link parser blocks unsafe protocols & unknown routes and normalizes detail IDs', () => {
  assert.equal(resolveDiscoverDeepLink('javascript:alert(1)'), null);
  assert.equal(resolveDiscoverDeepLink('https://evil.example/dining'), null);
  assert.equal(resolveDiscoverDeepLink('/admin-dashboard'), null);
  assert.deepEqual(resolveDiscoverDeepLink('/restaurant-detail?id=r1'), {
    view: 'restaurant-detail',
    params: { id: 'r1', restaurantId: 'r1' }
  });
  assert.deepEqual(resolveDiscoverDeepLink('/shop-detail?id=s1'), {
    view: 'shop-detail',
    params: { id: 's1', shopId: 's1' }
  });
  assert.deepEqual(resolveDiscoverDeepLink('/worker-detail?id=w1'), {
    view: 'worker-detail',
    params: { id: 'w1', workerId: 'w1' }
  });
  assert.deepEqual(resolveDiscoverDeepLink('/job-detail?id=j1'), {
    view: 'job-detail',
    params: { id: 'j1', jobId: 'j1' }
  });
  assert.deepEqual(resolveDiscoverDeepLink('/rental-detail?id=rt1'), {
    view: 'rental-detail',
    params: { id: 'rt1', rentalId: 'rt1' }
  });
  const pulse = resolveDiscoverDeepLink('/city-pulse/news/abc123');
  assert.deepEqual(pulse, { view: 'city-pulse-detail', params: { newsId: 'abc123' } });
});

test('Gemini copy validator enforces safetyRules (altered ID, discounts, sensitive words, external URLs, char cap)', () => {
  const valid = validateGeminiCopyOutput(
    {
      candidateId: 'rest_r1',
      language: 'banglish',
      headline: 'Teesta Spice Kitchen kachakachi',
      shortDescription: 'Station Road-er bhalo Bengali khabar dekhe nao.',
      notificationTitle: 'Teesta Spice Kitchen nearby',
      notificationBody: 'Station Road-e local dining option.',
      actionLabel: 'Dekhe nao',
      reason: 'Tomar interest onujayi'
    },
    { candidateId: 'rest_r1', language: 'banglish' }
  );
  assert.ok(valid && valid.source === 'gemini');

  const wrongId = validateGeminiCopyOutput(
    { candidateId: 'other_id', language: 'en', headline: 'Hi', shortDescription: 'Desc', notificationTitle: 'T', notificationBody: 'B', actionLabel: 'Open' },
    { candidateId: 'rest_r1', language: 'en' }
  );
  assert.equal(wrongId, null);

  const hallucinatedDiscount = validateGeminiCopyOutput(
    { candidateId: 'rest_r1', language: 'en', headline: '50% OFF today!', shortDescription: 'Use discount code', notificationTitle: 'Deal', notificationBody: 'Free delivery guaranteed', actionLabel: 'Open' },
    { candidateId: 'rest_r1', language: 'en' }
  );
  assert.equal(hallucinatedDiscount, null);

  const sensitiveLeak = validateGeminiCopyOutput(
    { candidateId: 'rest_r1', language: 'en', headline: 'Nearby blood hospital', shortDescription: 'Emergency clinic', notificationTitle: 'Alert', notificationBody: 'Medical', actionLabel: 'Open' },
    { candidateId: 'rest_r1', language: 'en' }
  );
  assert.equal(sensitiveLeak, null);

  const externalUrlLeak = validateGeminiCopyOutput(
    { candidateId: 'rest_r1', language: 'en', headline: 'Check deals', shortDescription: 'Visit site', notificationTitle: 'Deal', notificationBody: 'Go to https://evil.example/claim now', actionLabel: 'Open' },
    { candidateId: 'rest_r1', language: 'en', safetyRules: { blockExternalUrls: true } }
  );
  assert.equal(externalUrlLeak, null);

  const capped = validateGeminiCopyOutput(
    {
      candidateId: 'rest_r1',
      language: 'en',
      headline: 'Teesta Spice Kitchen',
      shortDescription: 'Fresh Bengali dishes near Station Road.',
      notificationTitle: 'Nearby dining',
      notificationBody: 'A'.repeat(130),
      actionLabel: 'Explore'
    },
    { candidateId: 'rest_r1', language: 'en', safetyRules: { maxNotificationChars: 100 } }
  );
  assert.ok(capped && capped.notificationBody.length <= 100);

  const fallback = buildLocalFallbackCopy({
    candidateId: 'cat_street_food',
    category: 'street_food',
    generalLocality: 'Jalpaiguri',
    timeBucket: 'evening',
    language: 'bn',
    approvedReason: 'জনপ্রিয়'
  });
  assert.equal(fallback.source, 'local_template');
  assert.equal(fallback.language, 'bn');
});

test('Approved sources and non-sensitive education/corridor/scholarship catalog filter properly', () => {
  const richSources = {
    ...sampleSources,
    education: [
      { id: 'edu1', name: 'Ananda Chandra College', category: 'College', locality: 'Rajbari', lat: 26.516, lng: 88.717, isVerified: true }
    ],
    corridors: [
      { id: 'cor1', origin: 'Jalpaiguri', destination: 'Siliguri', serviceWindow: '05:40-20:00', frequency: '10-15 min' }
    ],
    schemes: [
      { id: 'sch1', kind: 'scholarship', name: 'Swami Vivekananda Merit Scholarship', categories: ['scholarships'], implementationStatus: 'Ongoing' },
      { id: 'sch_med', kind: 'scheme', name: 'Swasthya Sathi Health Insurance', categories: ['health', 'medical'], implementationStatus: 'Ongoing' },
      { id: 'sch_bpl', kind: 'scheme', name: 'Ration Card BPL Relief', categories: ['welfare'], implementationStatus: 'Ongoing' }
    ]
  };
  const all = buildDiscoverCandidates(richSources, DEFAULT_DISCOVER_CONFIG, NOW);
  const allIds = new Set(all.map((c) => c.id));
  assert.equal(allIds.has('edu_edu1'), true);
  assert.equal(allIds.has('transport_cor1'), true);
  assert.equal(allIds.has('gov_sch1'), true);
  assert.equal(allIds.has('gov_sch_med'), false);
  assert.equal(allIds.has('gov_sch_bpl'), false);

  const noGov = buildDiscoverCandidates(
    richSources,
    {
      ...DEFAULT_DISCOVER_CONFIG,
      approvedSources: { listings: true, verifiedDirectories: false, govAndScholarships: false }
    },
    NOW
  );
  const noGovIds = new Set(noGov.map((c) => c.id));
  assert.equal(noGovIds.has('rest_r1'), true);
  assert.equal(noGovIds.has('bank_b1'), false);
  assert.equal(noGovIds.has('edu_edu1'), false);
  assert.equal(noGovIds.has('gov_sch1'), false);
});

test('Minor profile is blocked from push notifications even when opted-in preferences exist', () => {
  const candidates = buildDiscoverCandidates(sampleSources, DEFAULT_DISCOVER_CONFIG, NOW);
  const rec = rankDiscoverRecommendations({ candidates, profile: createEmptyDiscoverProfile(true), config: DEFAULT_DISCOVER_CONFIG, nowMs: NOW })[0];
  rec.confidence = 0.9;
  const check = evaluateNotificationEligibility({
    policy: DEFAULT_NOTIFICATION_POLICY,
    userPrefs: { ...DEFAULT_USER_NOTIFICATION_PREFS, recommendationsEnabled: true, channels: { ...DEFAULT_USER_NOTIFICATION_PREFS.channels, recommendations: true } },
    isMinorProfile: true,
    recommendation: rec,
    nowMs: NOW
  });
  assert.equal(check.eligible, false);
  assert.equal(check.reason, 'minor_profile_excluded');
});

test('Not interested penalty (-10) suppresses category harder than dismiss (-5)', () => {
  const candidates = buildDiscoverCandidates(sampleSources, DEFAULT_DISCOVER_CONFIG, NOW);
  let p = createEmptyDiscoverProfile(true);
  p = applyDiscoverSignal(p, 'dining', 'save', { entityId: 'rest_r1', now: NOW });
  p = applyDiscoverSignal(p, 'dining', 'save', { entityId: 'rest_r1', now: NOW });
  const afterDismiss = applyDiscoverSignal(p, 'dining', 'dismiss', { now: NOW });
  const afterNotInt = applyDiscoverSignal(p, 'dining', 'not_interested', { now: NOW });
  assert.ok((afterNotInt.categoryScores.dining?.score ?? 0) <= (afterDismiss.categoryScores.dining?.score ?? 0));
  const recs = rankDiscoverRecommendations({ candidates, profile: afterNotInt, config: DEFAULT_DISCOVER_CONFIG, nowMs: NOW });
  assert.notEqual(recs[0].candidate.category, 'dining');
});

test('Homepage carousel prioritizes Cafés & Dining on Slide 1, never shows Banks/ATMs first, and avoids consecutive duplicate categories', () => {
  const coldProfile = createEmptyDiscoverProfile(true);
  const candidates = buildDiscoverCandidates(sampleSources, DEFAULT_DISCOVER_CONFIG, NOW);
  const homeRecs = rankDiscoverRecommendations({
    candidates,
    profile: coldProfile,
    config: DEFAULT_DISCOVER_CONFIG,
    prioritizeFoodFirst: true,
    nowMs: NOW
  });
  assert.ok(homeRecs.length >= 3);
  assert.ok(['dining', 'street_food'].includes(homeRecs[0].candidate.category), `Expected Slide 1 food, got ${homeRecs[0].candidate.category}`);
  assert.equal(homeRecs[0].candidate.kind, 'listing');
  assert.notEqual(homeRecs[0].candidate.category, 'banks_atms');

  for (let i = 1; i < homeRecs.length; i += 1) {
    assert.notEqual(homeRecs[i].candidate.category, homeRecs[i - 1].candidate.category, `Consecutive duplicate category at ${i}`);
  }

  // Even when dining & street_food categories are disabled, Slide 1 must still not be banks_atms
  const noFoodConfig = {
    ...DEFAULT_DISCOVER_CONFIG,
    enabledCategories: DEFAULT_DISCOVER_CONFIG.enabledCategories.filter((c) => c !== 'dining' && c !== 'street_food')
  };
  const noFoodCandidates = buildDiscoverCandidates(sampleSources, noFoodConfig, NOW);
  const noFoodRecs = rankDiscoverRecommendations({
    candidates: noFoodCandidates,
    profile: coldProfile,
    config: noFoodConfig,
    prioritizeFoodFirst: true,
    nowMs: NOW
  });
  assert.ok(noFoodRecs.length > 0);
  assert.notEqual(noFoodRecs[0].candidate.category, 'banks_atms');
});

test('Full long English & Bengali place names are preserved separately from catchy headlines and rotation defaults 7–10s', () => {
  assert.ok(DEFAULT_DISCOVER_CONFIG.rotationIntervalSec >= 7 && DEFAULT_DISCOVER_CONFIG.rotationIntervalSec <= 10);

  const longEn = 'Jalpaiguri Government Engineering College Heritage Riverview Canteen & Café';
  const longBn = 'জলপাইগুড়ি সরকারি ইঞ্জিনিয়ারিং কলেজ নদীর পাড়ের ক্যান্টিন ও ক্যাফেটেরিয়া';
  const longSources = {
    ...sampleSources,
    restaurants: [
      {
        id: 'long_1',
        name: longEn,
        nameBn: longBn,
        category: 'Cafe & Street Food',
        locality: 'Danguajhar',
        lat: 26.545,
        lng: 88.704,
        rating: 4.8,
        status: 'approved',
        isOpenNow: true,
        updatedAt: new Date(NOW).toISOString()
      }
    ] as any
  };
  const candidates = buildDiscoverCandidates(longSources, DEFAULT_DISCOVER_CONFIG, NOW);
  const recs = rankDiscoverRecommendations({
    candidates,
    profile: createEmptyDiscoverProfile(true),
    config: DEFAULT_DISCOVER_CONFIG,
    prioritizeFoodFirst: true,
    nowMs: NOW
  });
  assert.equal(recs[0].placeName, longEn);
  assert.equal(recs[0].placeNameBn, longBn);
  assert.notEqual(recs[0].headlineEn, longEn);
  assert.notEqual(recs[0].headlineBn, longBn);
  assert.equal(recs[0].ctaEn, 'Explore Food');
});

console.log(`\nAll ${passed} Smart Discover 2.0 tests passed.`);

