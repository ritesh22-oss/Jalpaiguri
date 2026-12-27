import { hasProviderFoodType } from './foodIdentity';
import { readableAddress } from './placeAddress';
import { calculateHaversineDistance } from './serviceArea';
import {
  ALL_DISCOVER_CATEGORIES,
  CATEGORY_LABELS,
  DEFAULT_DISCOVER_CONFIG,
  DEFAULT_USER_NOTIFICATION_PREFS,
  DiscoverCandidate,
  DiscoverCategoryId,
  DiscoverConfig,
  DiscoverCoOccurrenceMap,
  DiscoverLanguage,
  DiscoverLanguagePreference,
  DiscoverMetricsMap,
  DiscoverNotificationPolicy,
  DiscoverRecommendation,
  DiscoverScoreBreakdown,
  DiscoverSignalType,
  DiscoverUserProfile,
  DiscoverWeights,
  FOOD_DISCOVER_CATEGORIES,
  NON_PROFILED_DISCOVER_CATEGORIES,
  SENSITIVE_EXCLUSION_TOKENS
} from '../types/discover';
import { BankEntity } from '../data/banksData';
import { Job, RentalProperty, Restaurant, Shop, Worker } from '../types';

const HALF_LIFE_HOURS = 168; // 7-day exponential decay half-life
const DISMISS_LISTING_TTL_MS = 30 * 24 * 60 * 60 * 1000;
const DISMISS_CATEGORY_HALF_LIFE_HOURS = 72;
const REPETITION_WINDOW_MS = 4 * 60 * 60 * 1000;
const STALE_THRESHOLD_DAYS = 90;
const EVENT_RETENTION_MS = 90 * 24 * 60 * 60 * 1000;
const MAX_STORED_EVENTS = 120;
const MAX_RECENT_HEADLINES = 18;
const MAX_SCORE_CAP = 35;

const BLOCKED_STATUSES = new Set([
  'pending',
  'draft',
  'rejected',
  'suspended',
  'deleted',
  'closed',
  'expired',
  'archived',
  'hidden',
  'inactive',
  'unavailable'
]);

/** Smart Discover 2.0 initial configurable event weights. */
export const SIGNAL_WEIGHTS: Record<DiscoverSignalType, number> = {
  category_open: 1.0,
  search_category: 1.5,
  search_select: 3.0,
  listing_view: 2.0,
  active_dwell: 2.0,
  save: 5.0,
  favorite: 5.0,
  impression: 0,
  click: 4.0,
  dismiss: -5.0,
  not_interested: -10.0
};

export function createEmptyDiscoverProfile(
  personalizationEnabled = true,
  options?: { isMinorProfile?: boolean; languagePreference?: DiscoverLanguagePreference }
): DiscoverUserProfile {
  return {
    personalizationEnabled: options?.isMinorProfile ? false : personalizationEnabled,
    isMinorProfile: Boolean(options?.isMinorProfile),
    languagePreference: options?.languagePreference || 'app',
    categoryScores: {},
    dismissedIds: [],
    dismissedCategories: {},
    recentImpressions: {},
    recentHeadlines: [],
    eventHistory: [],
    savedEntityIds: [],
    notificationPrefs: {
      ...DEFAULT_USER_NOTIFICATION_PREFS,
      channels: { ...DEFAULT_USER_NOTIFICATION_PREFS.channels }
    },
    updatedAt: Date.now()
  };
}

export function resolveEffectiveLanguage(
  preference: DiscoverLanguagePreference | undefined,
  appIsBengali: boolean,
  fallback: DiscoverLanguage = 'en'
): DiscoverLanguage {
  if (preference === 'en' || preference === 'bn' || preference === 'banglish') {
    return preference;
  }
  if (preference === 'app') {
    return appIsBengali ? 'bn' : 'en';
  }
  return appIsBengali ? 'bn' : fallback;
}

/** Strict privacy filter: returns true if a route, query, or token belongs to sensitive categories. */
export function isSensitiveDiscoverToken(input?: string | null): boolean {
  if (!input) return false;
  const normalized = input.toLowerCase().trim();
  if (!normalized) return false;
  if (SENSITIVE_EXCLUSION_TOKENS.has(normalized)) return true;
  for (const token of SENSITIVE_EXCLUSION_TOKENS) {
    if (token.length >= 4 && normalized.includes(token)) return true;
  }
  return false;
}

/** Map an MYJPG view or category string to a non-sensitive DiscoverCategoryId (or null if excluded). */
export function mapViewToDiscoverCategory(view: string, params?: Record<string, any>): DiscoverCategoryId | null {
  if (isSensitiveDiscoverToken(view)) return null;
  const cat = String(params?.category || '').toLowerCase();
  if (cat && isSensitiveDiscoverToken(cat)) return null;

  switch (view) {
    case 'dining':
    case 'dining-marketplace':
    case 'restaurant-detail':
    case 'dining-detail':
    case 'smart-dining-search':
      return /street|bakery|snack|cafe|café|tea|sweet/.test(cat) ? 'street_food' : 'dining';
    case 'vehicle':
    case 'vehicle-services':
    case 'vehicle-request':
      return 'vehicle_repair';
    case 'rentals':
    case 'rental-detail':
    case 'list-property':
      return 'rentals';
    case 'animal':
    case 'animal-care':
      return 'pets_aquarium';
    case 'workers':
    case 'worker-detail':
    case 'worker-request':
      return 'workers';
    case 'jobs':
    case 'job-detail':
    case 'job-apply':
    case 'saved-jobs':
      return 'jobs';
    case 'education':
    case 'education-detail':
      return 'education';
    case 'government':
      return /scholarship|loan|student/.test(cat) ? 'scholarships' : 'government';
    case 'banks-atms':
      return 'banks_atms';
    case 'businesses':
    case 'business-detail':
    case 'shop-marketplace':
    case 'shop-detail':
    case 'smart-shopping-search':
      return 'shops';
    case 'transport':
    case 'transport-detail':
      return 'transport';
    case 'courier':
    case 'courier-detail':
      return 'courier';
    default:
      return null;
  }
}

/** Map free-text non-sensitive search term to a Discover category. Returns null for sensitive searches. */
export function mapSearchQueryToDiscoverCategory(rawQuery: string): DiscoverCategoryId | null {
  const q = rawQuery.toLowerCase().trim();
  if (!q || isSensitiveDiscoverToken(q)) return null;

  if (/(\bmomo\b|\btea\b|\bsnack\b|\bbakery\b|\bcake\b|\bsweet\b|street food|\broll\b|\bcha\b|\bcafe\b|café|coffee|মিষ্টি|মোমো|বেকারি|চা|ক্যাফে)/.test(q)) {
    return 'street_food';
  }
  if (/(restaurant|biryani|dining|\bfood\b|lunch|dinner|breakfast|khawar|খাবার|রেস্তোরাঁ)/.test(q)) {
    return 'dining';
  }
  if (/(mechanic|garage|tyre|tire|puncture|bike repair|car repair|spare|service center|মেকানিক|গ্যারেজ|টায়ার)/.test(q)) {
    return 'vehicle_repair';
  }
  if (/(\brent\b|scooty|rental|\broom\b|\bflat\b|\bpg\b|bike rent|car rent|bhara|ভাড়া|রুম|ফ্ল্যাট)/.test(q)) {
    return 'rentals';
  }
  if (/(\bpet\b|aquarium|\bfish\b|\bdog\b|\bcat\b|\bvet\b|\bbird\b|পোষ্য|অ্যাকোয়ারিয়াম)/.test(q)) {
    return 'pets_aquarium';
  }
  if (/(electrician|plumber|carpenter|painter|mason|\bac\b|\bmasi\b|\bcook\b|cleaner|worker|ইলেকট্রিশিয়ান|প্লাম্বার|কর্মী)/.test(q)) {
    return 'workers';
  }
  if (/(\bjob\b|\bjobs\b|vacancy|hiring|salary|career|recruitment|chakri|চাকরি|নিয়োগ)/.test(q)) {
    return 'jobs';
  }
  if (/(scholarship|education loan|student loan|stipend|বৃত্তি|শিক্ষা ঋণ)/.test(q)) {
    return 'scholarships';
  }
  if (/(school|college|tuition|coaching|course|study|exam|porashona|স্কুল|কলেজ|কোচিং|শিক্ষা)/.test(q)) {
    return 'education';
  }
  if (/(scheme|\btax\b|certificate|ration|aadhaar|\bpan\b|\bgov\b|municipality|sorkari|প্রকল্প|সরকারি)/.test(q)) {
    return 'government';
  }
  if (/(\bbank\b|\batm\b|\bifsc\b|\bsbi\b|\bhdfc\b|\bicici\b|\baxis\b|branch|ব্যাংক|এটিএম)/.test(q)) {
    return 'banks_atms';
  }
  if (/(courier|parcel|delivery|\bdtdc\b|speed post|কুরিয়ার|পার্সেল)/.test(q)) {
    return 'courier';
  }
  if (/(\bbus\b|\btrain\b|\bauto\b|\btoto\b|\bcab\b|transport|station|বাস|ট্রেন|টোটো)/.test(q)) {
    return 'transport';
  }
  if (/(\bshop\b|market|grocery|electronics|clothes|apparel|saree|hardware|\bstore\b|dokan|দোকান|বাজার|মুদি)/.test(q)) {
    return 'shops';
  }

  return null;
}

/** Check whether user is eligible for behavioral personalization (never profile minors or opt-outs). */
export function canPersonalizeProfile(profile: DiscoverUserProfile): boolean {
  return profile.personalizationEnabled === true && profile.isMinorProfile !== true;
}

/** Update user profile with one validated, non-sensitive interaction event. */
export function applyDiscoverSignal(
  profile: DiscoverUserProfile,
  category: DiscoverCategoryId,
  signal: DiscoverSignalType,
  options?: { entityId?: string; dwellSec?: number; now?: number }
): DiscoverUserProfile {
  const now = options?.now ?? Date.now();
  const next: DiscoverUserProfile = {
    ...profile,
    categoryScores: { ...profile.categoryScores },
    dismissedIds: profile.dismissedIds.filter((d) => now - d.at < DISMISS_LISTING_TTL_MS),
    dismissedCategories: { ...profile.dismissedCategories },
    recentImpressions: { ...profile.recentImpressions },
    recentHeadlines: [...(profile.recentHeadlines || [])].slice(0, MAX_RECENT_HEADLINES),
    eventHistory: (profile.eventHistory || []).filter((e) => now - e.at < EVENT_RETENTION_MS),
    savedEntityIds: [...(profile.savedEntityIds || [])],
    notificationPrefs: profile.notificationPrefs || {
      ...DEFAULT_USER_NOTIFICATION_PREFS,
      channels: { ...DEFAULT_USER_NOTIFICATION_PREFS.channels }
    },
    updatedAt: now
  };

  if (signal === 'impression') {
    if (options?.entityId) {
      const prev = next.recentImpressions[options.entityId];
      next.recentImpressions[options.entityId] = {
        count: prev && now - prev.lastAt < REPETITION_WINDOW_MS ? prev.count + 1 : 1,
        lastAt: now
      };
      const keys = Object.keys(next.recentImpressions);
      if (keys.length > 120) {
        keys
          .sort((a, b) => next.recentImpressions[a].lastAt - next.recentImpressions[b].lastAt)
          .slice(0, keys.length - 120)
          .forEach((k) => delete next.recentImpressions[k]);
      }
    }
    return next;
  }

  if (signal === 'dismiss' || signal === 'not_interested') {
    if (options?.entityId) {
      next.dismissedIds = [
        { id: options.entityId, category, reason: signal, at: now },
        ...next.dismissedIds.filter((d) => d.id !== options.entityId)
      ].slice(0, 150);
    }
    next.dismissedCategories[category] = now;
  }

  // Known minors, opted-out users, and non-profiled categories (e.g. medical) never accumulate behavioral profiles.
  if (
    NON_PROFILED_DISCOVER_CATEGORIES.has(category) ||
    (!canPersonalizeProfile(profile) && signal !== 'dismiss' && signal !== 'not_interested')
  ) {
    return next;
  }

  const prevAffinity = next.categoryScores[category] || {
    score: 0,
    count: 0,
    lastAt: now,
    dwellSec: 0,
    positiveEvents: 0,
    negativeEvents: 0
  };
  const hoursElapsed = Math.max(0, (now - prevAffinity.lastAt) / 3_600_000);
  const decayedScore = prevAffinity.score * Math.exp(-hoursElapsed / HALF_LIFE_HOURS);

  let delta = SIGNAL_WEIGHTS[signal] ?? 0;
  if (signal === 'active_dwell') {
    const secs = Math.min(180, Math.max(0, Number(options?.dwellSec) || 0));
    if (secs < 5) return next; // Ignore accidental instant bounces.
    // Scaled smoothly around the +2 meaningful active engagement baseline.
    delta = secs >= 30 ? Math.min(2.5, (secs / 45) * 2.0) : Math.max(0.6, (secs / 30) * 1.4);
  }

  const updatedScore = Math.max(0, Math.min(MAX_SCORE_CAP, decayedScore + delta));
  next.categoryScores[category] = {
    score: Number(updatedScore.toFixed(3)),
    count: prevAffinity.count + (delta > 0 ? 1 : 0),
    lastAt: now,
    dwellSec:
      prevAffinity.dwellSec + (signal === 'active_dwell' ? Math.min(180, Number(options?.dwellSec) || 0) : 0),
    positiveEvents: (prevAffinity.positiveEvents || 0) + (delta > 0 ? 1 : 0),
    negativeEvents: (prevAffinity.negativeEvents || 0) + (delta < 0 ? 1 : 0)
  };

  if (canPersonalizeProfile(profile)) {
    next.eventHistory = [{ cat: category, sig: signal, at: now }, ...next.eventHistory].slice(0, MAX_STORED_EVENTS);
  }

  if ((signal === 'save' || signal === 'favorite') && options?.entityId) {
    if (!next.savedEntityIds.includes(options.entityId)) {
      next.savedEntityIds = [options.entityId, ...next.savedEntityIds].slice(0, 100);
    }
  }

  return next;
}

export function normalizeWeights(raw?: Partial<DiscoverWeights>): DiscoverWeights {
  const merged: DiscoverWeights = {
    interest: Number.isFinite(raw?.interest) ? Math.max(0, Number(raw!.interest)) : DEFAULT_DISCOVER_CONFIG.weights.interest,
    geo: Number.isFinite(raw?.geo) ? Math.max(0, Number(raw!.geo)) : DEFAULT_DISCOVER_CONFIG.weights.geo,
    context: Number.isFinite(raw?.context) ? Math.max(0, Number(raw!.context)) : DEFAULT_DISCOVER_CONFIG.weights.context,
    quality: Number.isFinite(raw?.quality) ? Math.max(0, Number(raw!.quality)) : DEFAULT_DISCOVER_CONFIG.weights.quality,
    discovery: Number.isFinite(raw?.discovery) ? Math.max(0, Number(raw!.discovery)) : DEFAULT_DISCOVER_CONFIG.weights.discovery,
    popularity: Number.isFinite(raw?.popularity) ? Math.max(0, Number(raw!.popularity)) : DEFAULT_DISCOVER_CONFIG.weights.popularity
  };
  const sum =
    merged.interest + merged.geo + merged.context + merged.quality + merged.discovery + merged.popularity;
  if (sum <= 0) return { ...DEFAULT_DISCOVER_CONFIG.weights };
  return {
    interest: merged.interest / sum,
    geo: merged.geo / sum,
    context: merged.context / sum,
    quality: merged.quality / sum,
    discovery: merged.discovery / sum,
    popularity: merged.popularity / sum
  };
}

export function getIstParts(date: Date = new Date()): { hour: number; dayKey: string; weekKey: string } {
  try {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Kolkata',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: 'numeric',
      hour12: false
    }).formatToParts(date);
    const get = (type: string) => parts.find((p) => p.type === type)?.value || '';
    const y = Number(get('year') || date.getUTCFullYear());
    const m = Number(get('month') || date.getUTCMonth() + 1);
    const d = Number(get('day') || date.getUTCDate());
    const hour = (parseInt(get('hour'), 10) || 0) % 24;
    const dayKey = `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    const utcMidnight = new Date(Date.UTC(y, m - 1, d));
    const weekStart = new Date(utcMidnight);
    weekStart.setUTCDate(utcMidnight.getUTCDate() - utcMidnight.getUTCDay());
    const weekKey = `${weekStart.getUTCFullYear()}-${String(weekStart.getUTCMonth() + 1).padStart(2, '0')}-${String(weekStart.getUTCDate()).padStart(2, '0')}`;
    return { hour, dayKey, weekKey };
  } catch {
    const shifted = new Date(date.getTime() + 330 * 60 * 1000);
    const y = shifted.getUTCFullYear();
    const m = shifted.getUTCMonth() + 1;
    const d = shifted.getUTCDate();
    const dayKey = `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    return { hour: shifted.getUTCHours(), dayKey, weekKey: dayKey.slice(0, 7) };
  }
}

export function getIstHour(date: Date = new Date()): number {
  return getIstParts(date).hour;
}

export function isWithinQuietHours(istHour: number, startHour = 21, endHour = 8): boolean {
  const s = ((startHour % 24) + 24) % 24;
  const e = ((endHour % 24) + 24) % 24;
  if (s === e) return false;
  if (s > e) {
    // Overnight window, e.g. 21:00 -> 08:00
    return istHour >= s || istHour < e;
  }
  return istHour >= s && istHour < e;
}

export function getTimeContextScore(category: DiscoverCategoryId, istHour: number): number {
  // Morning: 6–11 IST
  if (istHour >= 6 && istHour < 11) {
    if (['dining', 'street_food', 'krishi', 'transport', 'workers', 'education'].includes(category)) return 0.94;
    if (['shops', 'government', 'scholarships', 'jobs', 'rentals', 'civic_report', 'events'].includes(category)) return 0.78;
    if (['community', 'lost_found', 'medical', 'vehicle_repair', 'courier'].includes(category)) return 0.7;
    if (category === 'banks_atms') return 0.52;
    return 0.62;
  }
  // Midday / Office hours: 11–16 IST
  if (istHour >= 11 && istHour < 16) {
    if (['government', 'jobs', 'dining', 'shops', 'scholarships', 'education', 'workers'].includes(category)) return 0.92;
    if (['street_food', 'krishi', 'civic_report', 'community', 'lost_found', 'events', 'medical', 'vehicle_repair', 'rentals', 'transport', 'courier', 'pets_aquarium'].includes(category)) return 0.78;
    if (category === 'banks_atms') return 0.56;
    return 0.64;
  }
  // Evening: 16–21 IST
  if (istHour >= 16 && istHour < 21) {
    if (['street_food', 'dining', 'community', 'events', 'shops', 'pets_aquarium'].includes(category)) return 0.95;
    if (['lost_found', 'civic_report', 'vehicle_repair', 'rentals', 'jobs', 'transport', 'krishi', 'medical'].includes(category)) return 0.76;
    if (category === 'banks_atms') return 0.44;
    return 0.6;
  }
  // Night: 21–6 IST
  if (['dining', 'street_food', 'transport', 'community', 'medical'].includes(category)) return 0.8;
  if (['jobs', 'education', 'scholarships', 'government', 'lost_found', 'rentals'].includes(category)) return 0.62;
  if (category === 'banks_atms') return 0.34;
  return 0.48;
}

export function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  return calculateHaversineDistance(lat1, lng1, lat2, lng2);
}

function pickRealPhotoUrl(item: Record<string, any>): string | undefined {
  const candidates = [
    item.photoUrl,
    item.insidePhotoUrl,
    item.imageUrl,
    item.bannerUrl,
    ...(Array.isArray(item.photos) ? item.photos : [])
  ];
  for (const raw of candidates) {
    if (typeof raw !== 'string') continue;
    const trimmed = raw.trim();
    if (!trimmed) continue;
    if (/^https:\/\//i.test(trimmed) || trimmed.startsWith('/assets/')) {
      return trimmed;
    }
  }
  return undefined;
}

function extractVerifiedHours(item: Record<string, any>): string | undefined {
  const open = item.openingHours?.open || item.openingTime;
  const close = item.openingHours?.close || item.closingTime;
  if (typeof open === 'string' && typeof close === 'string' && open.trim() && close.trim()) {
    return `${open.trim()} – ${close.trim()}`;
  }
  if (typeof item.openingHours === 'string' && item.openingHours.trim()) {
    return item.openingHours.trim().slice(0, 40);
  }
  if (Array.isArray(item.weekdayDescriptions) && item.weekdayDescriptions.length > 0) {
    const first = item.weekdayDescriptions.find((d: unknown) => typeof d === 'string' && d.trim());
    if (typeof first === 'string') {
      const cleaned = first.replace(/^[A-Za-z]+:\s*/, '').trim();
      if (cleaned) return cleaned.slice(0, 40);
    }
  }
  return undefined;
}

const GENERIC_CATEGORY_LABELS = new Set([
  'cafes & dining',
  'cafés & dining',
  'street food & cafes',
  'street food & cafés',
  'food & cafes',
  'food & cafés',
  'food & dining',
  'cafes & snacks',
  'cafés & snacks',
  'restaurants',
  'restaurant',
  'cafe',
  'café',
  'dining',
  'all dining'
]);

export function isValidSpecificListingName(name?: string | null): boolean {
  if (!name || typeof name !== 'string') return false;
  const trimmed = name.trim();
  if (trimmed.length < 2) return false;
  return !GENERIC_CATEGORY_LABELS.has(trimmed.toLowerCase());
}

function hasValidCoords(lat?: number, lng?: number): boolean {
  return (
    typeof lat === 'number' &&
    Number.isFinite(lat) &&
    lat >= -90 &&
    lat <= 90 &&
    typeof lng === 'number' &&
    Number.isFinite(lng) &&
    lng >= -180 &&
    lng <= 180 &&
    !(lat === 0 && lng === 0)
  );
}

function pickCleanLocality(item: Record<string, any>): string | undefined {
  const raw = [item.locality, item.area, item.shortFormattedAddress, item.address].map(readableAddress).find(Boolean);
  if (typeof raw !== 'string') return undefined;
  const trimmed = raw.trim();
  if (!trimmed) return undefined;
  const firstPart = trimmed.split(',')[0].trim();
  return (firstPart || trimmed).slice(0, 42);
}

function stableIllustrationHash(input: string): number {
  let hash = 0;
  for (let i = 0; i < input.length; i++) {
    hash = (hash * 31 + input.charCodeAt(i)) >>> 0;
  }
  return hash;
}

const PURE_CATEGORY_ILLUSTRATION_POOLS: Record<DiscoverCategoryId, string[]> = {
  street_food: [
    'food_morning_coffee_croissant',
    'food_clay_chai_singara',
    'food_bakery_pastries',
    'food_evening_cafe_adda',
    'food_momos_chutney',
    'food_bengali_sweets',
    'food_street_snacks_roll'
  ],
  dining: [
    'food_bengali_breakfast_luchi',
    'food_biryani_handi',
    'food_bengali_lunch_thali',
    'food_dhaba_tandoor',
    'food_night_dinner_lantern',
    'food_morning_coffee_croissant',
    'food_evening_cafe_adda'
  ],
  krishi: ['krishi_paddy_sunrise', 'krishi_tea_garden', 'krishi_harvest_basket'],
  lost_found: ['lost_found_wallet_keys', 'lost_found_bag_phone'],
  jobs: ['jobs_work_desk', 'jobs_briefcase_office'],
  transport: ['transport_bus_highway', 'transport_toto_avenue'],
  medical: ['medical_pharmacy_shelves', 'medical_consultation_desk'],
  government: ['government_service_desk', 'government_civic_hall'],
  scholarships: ['scholarships_study_desk'],
  civic_report: ['civic_street_lights', 'civic_road_care'],
  workers: ['workers_workbench', 'workers_toolbox'],
  shops: ['shops_local_storefront', 'shops_market_shelves'],
  vehicle_repair: ['vehicle_repair_garage'],
  rentals: ['rentals_sunny_room'],
  pets_aquarium: ['pets_planted_aquarium'],
  banks_atms: ['banks_portico'],
  education: [
    'education_college_campus',
    'education_college_science_block',
    'education_school_campus',
    'education_coaching_classroom'
  ],
  courier: ['courier_parcels'],
  community: ['community_park_adda'],
  events: ['events_marigold_lanterns']
};

/** Pure (JSX-free) deterministic selector matching local SVG IDs in FoodIllustrations, EducationIllustrations & CategoryIllustrations. */
export function pickDiscoverIllustrationAssetId(
  candidate: { id: string; category: DiscoverCategoryId; title?: string; subtitle?: string },
  istHour: number
): string {
  const text = `${candidate.title || ''} ${candidate.subtitle || ''}`.toLowerCase();
  if (candidate.category === 'government' && /certificate|সনদ/.test(text)) return 'government_certificate';
  const isMorning = istHour >= 6 && istHour < 11;
  const isAfternoon = istHour >= 11 && istHour < 16;
  const isEvening = istHour >= 16 && istHour < 21;

  if (candidate.category === 'dining' || candidate.category === 'street_food') {
    if (/sweet|mishti|mistanna|mithai|rosogolla|sandesh|bhandar/.test(text)) return 'food_bengali_sweets';
    if (/momo|chinese|noodle|chowmein|dumpling/.test(text)) return 'food_momos_chutney';
    if (/biryani|biriyani|pulao|mughlai|kebab/.test(text)) return 'food_biryani_handi';
    if (/bakery|bake|cake|pastry|mio amore|monginis|bread|patisserie/.test(text)) return 'food_bakery_pastries';
    if (/roll|fuchka|phuchka|chaat|street food|fast food|burger|pizza/.test(text)) return 'food_street_snacks_roll';
    if (/dhaba|tandoor|punjabi|highway/.test(text)) return 'food_dhaba_tandoor';
    if (/tea|chai|\bcha\b|singara|samosa|tiffin/.test(text)) return 'food_clay_chai_singara';
    if (/cafe|café|coffee|brew|espresso|roast/.test(text)) {
      return isEvening || (!isMorning && !isAfternoon) ? 'food_evening_cafe_adda' : 'food_morning_coffee_croissant';
    }
    const morningPool = ['food_morning_coffee_croissant', 'food_clay_chai_singara', 'food_bengali_breakfast_luchi', 'food_bakery_pastries'];
    const afternoonPool = ['food_bengali_lunch_thali', 'food_biryani_handi', 'food_dhaba_tandoor'];
    const eveningPool = ['food_evening_cafe_adda', 'food_clay_chai_singara', 'food_momos_chutney', 'food_street_snacks_roll', 'food_bengali_sweets'];
    const nightPool = ['food_night_dinner_lantern', 'food_biryani_handi', 'food_dhaba_tandoor'];
    const bucket = isMorning ? morningPool : isAfternoon ? afternoonPool : isEvening ? eveningPool : nightPool;
    return bucket[stableIllustrationHash(candidate.id) % bucket.length];
  }

  if (candidate.category === 'education') {
    if (/(coaching|tuition|tutorial|vocational|training|\biti\b|academy|institute|skill)/.test(text) && !/(engineering|college|university|polytechnic)/.test(text)) {
      return 'education_coaching_classroom';
    }
    if (/(school|vidyalaya|primary|high school|girls' high|public school|institution|collegiate|academy)/.test(text) && !/(college|university|polytechnic|engineering)/.test(text)) {
      return 'education_school_campus';
    }
    if (/(college|university|mahavidyalaya|polytechnic|engineering|law|science)/.test(text)) {
      return /(engineering|polytechnic|jgec|science|technology)/.test(text) || (stableIllustrationHash(candidate.id) % 2 === 1)
        ? 'education_college_science_block'
        : 'education_college_campus';
    }
    return 'education_college_campus';
  }

  if (candidate.category === 'medical') {
    if (/(pharmacy|store|chemist|medicine|drug|medical hall|medicos)/.test(text)) {
      return 'medical_pharmacy_shelves';
    }
    if (/(clinic|hospital|doctor|health|diagnostic|nursing|dispensary)/.test(text)) {
      return 'medical_consultation_desk';
    }
  }

  if (candidate.category === 'transport') {
    if (/(bus|siliguri|highway|corridor|express|route|nbstc|malbazar|dhupguri|alipurduar|cooch)/.test(text)) {
      return 'transport_bus_highway';
    }
    if (/(toto|auto|rickshaw|local|e-rickshaw|stand)/.test(text)) {
      return 'transport_toto_avenue';
    }
  }

  if (candidate.category === 'shops') {
    if (/(market|bazar|bazaar|vegetable|produce|haat|sabji|sabzi|fruit|grocery|fish)/.test(text)) {
      return 'shops_market_shelves';
    }
    if (text.trim().length > 0 && candidate.id !== 'cat_shops') {
      return 'shops_local_storefront';
    }
  }

  if (candidate.category === 'krishi') {
    if (/(tea|dooars|garden|estate|cha bagan)/.test(text)) {
      return 'krishi_tea_garden';
    }
    if (/(harvest|mandi|price|market|haat|crop|vegetable|potato)/.test(text)) {
      return 'krishi_harvest_basket';
    }
    if (/(paddy|rice|dhan|field|farm|seed|fertilizer)/.test(text)) {
      return 'krishi_paddy_sunrise';
    }
  }

  const pool = PURE_CATEGORY_ILLUSTRATION_POOLS[candidate.category] || PURE_CATEGORY_ILLUSTRATION_POOLS.shops;
  if (pool.length === 1) return pool[0];
  return pool[(stableIllustrationHash(candidate.id) + Math.floor(istHour / 6)) % pool.length];
}

function isListingActive(
  item: { status?: string; expiresAt?: string; isDeleted?: boolean; deleted?: boolean; active?: boolean },
  nowMs: number
): boolean {
  if (item.isDeleted === true || item.deleted === true) return false;
  if (item.active === false) return false;
  const status = String(item.status || '').toLowerCase().trim();
  if (status && BLOCKED_STATUSES.has(status)) return false;
  if (item.expiresAt) {
    const expMs = Date.parse(item.expiresAt);
    if (Number.isFinite(expMs) && expMs < nowMs) return false;
  }
  return true;
}

/** Simple token Jaccard similarity to detect repetitive recommendation headlines. */
export function headlineSimilarity(a: string, b: string): number {
  const tokenize = (s: string) =>
    new Set(
      s
        .toLowerCase()
        .replace(/[^\p{L}\p{N}\s]/gu, ' ')
        .split(/\s+/)
        .filter((w) => w.length >= 2)
    );
  const setA = tokenize(a);
  const setB = tokenize(b);
  if (setA.size === 0 || setB.size === 0) return 0;
  let inter = 0;
  for (const w of setA) {
    if (setB.has(w)) inter += 1;
  }
  return inter / (setA.size + setB.size - inter);
}

/**
 * Mandatory presentation rule: recommendation headlines must combine Bengali script
 * AND natural English words (never English-only, Bengali-only, or Romanized-only).
 */
export function isMixedBengaliEnglishHeadline(text?: string | null): boolean {
  if (!text || typeof text !== 'string') return false;
  const trimmed = text.trim();
  if (trimmed.length < 6) return false;
  const hasBengaliScript = /[\u0980-\u09FF]/.test(trimmed);
  const hasEnglishWord = /\b[A-Za-z]{2,}\b/.test(trimmed);
  return hasBengaliScript && hasEnglishWord;
}

export function buildDeepLink(candidate: Pick<DiscoverCandidate, 'category' | 'route' | 'routeParams' | 'id'>): string {
  const meta = CATEGORY_LABELS[candidate.category];
  if (candidate.route === 'restaurant-detail' && candidate.routeParams?.id) {
    return `/restaurant-detail?id=${encodeURIComponent(String(candidate.routeParams.id))}`;
  }
  if (candidate.route === 'shop-detail' && candidate.routeParams?.id) {
    return `/shop-detail?id=${encodeURIComponent(String(candidate.routeParams.id))}`;
  }
  if (candidate.route === 'worker-detail' && candidate.routeParams?.id) {
    return `/worker-detail?id=${encodeURIComponent(String(candidate.routeParams.id))}`;
  }
  if (candidate.route === 'job-detail' && candidate.routeParams?.id) {
    return `/job-detail?id=${encodeURIComponent(String(candidate.routeParams.id))}`;
  }
  if (candidate.route === 'rental-detail' && candidate.routeParams?.id) {
    return `/rental-detail?id=${encodeURIComponent(String(candidate.routeParams.id))}`;
  }
  return meta.deepLinkPath;
}

/** Parse any MYJPG Discover deep-link URL into a safe existing ViewType + params. */
export function resolveDiscoverDeepLink(rawDeepLink?: string | null): { view: string; params: Record<string, any> } | null {
  if (!rawDeepLink || typeof rawDeepLink !== 'string') return null;
  const trimmed = rawDeepLink.trim();
  if (!trimmed || /^https?:/i.test(trimmed) || /^javascript:/i.test(trimmed)) return null;

  const [pathPart, queryPart] = trimmed.replace(/^\/+/, '').split('?');
  const params: Record<string, any> = {};
  if (queryPart) {
    const sp = new URLSearchParams(queryPart);
    sp.forEach((v, k) => {
      if (['id', 'restaurantId', 'shopId', 'workerId', 'postId', 'jobId', 'rentalId', 'category', 'newsId', 'locality', 'schemeId', 'campId'].includes(k)) {
        params[k] = v.slice(0, 120);
      }
    });
  }

  if (/%(?![0-9a-f]{2})/i.test(pathPart)) return null;
  const health = pathPart.match(/^medical\/camps\/([a-zA-Z0-9_-]+)$/);
  if (health) return {view:'medical', params:{tab:'camps', campId:health[1]}};
  const campMatch = pathPart.match(/^blood\/camps\/([a-zA-Z0-9_.-]+)$/);
  if (campMatch) {
    return { view: 'blood-camp-detail', params: { campId: decodeURIComponent(campMatch[1]) } };
  }
  if (pathPart === 'blood/organize') {
    return { view: 'blood', params: { action: 'organize' } };
  }
  if (pathPart === 'blood/activity') {
    return { view: 'blood', params: { action: 'activity' } };
  }

  const newsMatch = pathPart.match(/^city-pulse\/news\/([a-zA-Z0-9_.-]+)$/);
  if (newsMatch) {
    return { view: 'city-pulse-detail', params: { newsId: decodeURIComponent(newsMatch[1]) } };
  }

  const ALLOWED_VIEWS = new Set([
    'home',
    'connect-post-detail', 'my-applications', 'employer-dashboard', 'medical', 'connect', 'profile', 'lost-found',
    'alerts',
    'dining-marketplace',
    'restaurant-detail',
    'vehicle-services',
    'rentals',
    'rental-detail',
    'animal-care',
    'workers',
    'worker-detail',
    'jobs',
    'job-detail',
    'education',
    'government',
    'krishi-connect',
    'banks-atms',
    'shop-marketplace',
    'shop-detail',
    'transport',
    'courier',
    'notifications',
    'city-pulse',
    'city-pulse-detail',
    'alerts',
    'blood',
    'blood-camp-detail',
    'emergency'
  ]);

  if (!ALLOWED_VIEWS.has(pathPart)) return null;

  if (pathPart === 'restaurant-detail') {
    const rid = params.restaurantId || params.id;
    if (rid) {
      params.restaurantId = rid;
      params.id = rid;
    }
  } else if (pathPart === 'shop-detail') {
    const sid = params.shopId || params.id;
    if (sid) {
      params.shopId = sid;
      params.id = sid;
    }
  } else if (pathPart === 'worker-detail') {
    const wid = params.workerId || params.id;
    if (wid) {
      params.workerId = wid;
      params.id = wid;
    }
  } else if (pathPart === 'job-detail') {
    const jid = params.jobId || params.id;
    if (jid) {
      params.jobId = jid;
      params.id = jid;
    }
  } else if (pathPart === 'rental-detail') {
    const rtid = params.rentalId || params.id;
    if (rtid) {
      params.rentalId = rtid;
      params.id = rtid;
    }
  }

  return { view: pathPart, params };
}

export interface DiscoverDataSources {
  restaurants?: Restaurant[];
  /** Real Jalpaiguri cafés/restaurants from MYJPG's dining discovery pipeline (/api/dining/discover + cache). */
  discoveredDining?: Restaurant[];
  shops?: Shop[];
  workers?: Worker[];
  jobs?: Job[];
  rentals?: RentalProperty[];
  banks?: BankEntity[];
  education?: Array<{
    id: string;
    name: string;
    nameBn?: string;
    category?: string;
    locality?: string;
    openingHours?: string;
    lat?: number;
    lng?: number;
    isVerified?: boolean;
  }>;
  schemes?: Array<{
    id: string;
    kind?: string;
    name: string;
    bengaliName?: string;
    department?: string;
    financialBenefitSummary?: string;
    categories?: string[];
    implementationStatus?: string;
    wbApplicability?: string;
  }>;
  corridors?: Array<{
    id: string;
    origin: string;
    destination: string;
    serviceWindow?: string;
    frequency?: string;
  }>;
  userLocation?: { lat?: number; lng?: number; locality?: string } | null;
}

/** Build real, live recommendation candidates exclusively from actual MYJPG sources. */
export function buildDiscoverCandidates(
  sources: DiscoverDataSources,
  config: DiscoverConfig = DEFAULT_DISCOVER_CONFIG,
  nowMs: number = Date.now()
): DiscoverCandidate[] {
  const allowed = new Set<DiscoverCategoryId>(config.enabledCategories || ALL_DISCOVER_CATEGORIES);
  const srcPolicy = config.approvedSources || { listings: true, verifiedDirectories: true, govAndScholarships: true };
  const userLat = sources.userLocation?.lat;
  const userLng = sources.userLocation?.lng;
  const hasUserCoords = Number.isFinite(userLat) && Number.isFinite(userLng);

  const computeDist = (lat?: number, lng?: number): number | undefined => {
    if (!hasUserCoords || !Number.isFinite(lat) || !Number.isFinite(lng)) return undefined;
    const d = haversineKm(userLat!, userLng!, lat!, lng!);
    return Number.isFinite(d) && d >= 0 && d <= 200 ? d : undefined;
  };

  const candidates: DiscoverCandidate[] = [];
  const populatedCategories = new Set<DiscoverCategoryId>();

  // 1. Restaurants, Cafés, Bakeries, Sweets & Street Food (Firestore + discovered dining merged & deduped)
  if (srcPolicy.listings !== false) {
    const ownerRestaurants = Array.isArray(sources.restaurants) ? sources.restaurants : [];
    const discoveredRestaurants = Array.isArray(sources.discoveredDining) ? sources.discoveredDining : [];
    const seenPlaceIds = new Set<string>();
    const seenNameCoords = new Set<string>();

    const addFoodCandidate = (r: Restaurant, isOwnerEntry: boolean) => {
      if (!r?.id || !isValidSpecificListingName(r.name)) return;
      if (!isListingActive(r as any, nowMs)) return;
      if (r.isClosed || ['CLOSED_PERMANENTLY', 'CLOSED_TEMPORARILY'].includes(r.businessStatus || '')) return;
      if (r.source === 'gemini_search' || (r.source === 'google_places' || r.placeId?.startsWith('ChIJ')) && !hasProviderFoodType(r.primaryType, r.types)) return;

      const cleanPlaceId = (r as any).placeId ? String((r as any).placeId).replace(/^gp_/, '') : '';
      const normName = r.name.toLowerCase().replace(/[^a-z0-9]/g, '');
      const validCoord = hasValidCoords(r.lat, r.lng);
      const coordKey = validCoord
        ? `${normName}_${Number(r.lat).toFixed(3)}_${Number(r.lng).toFixed(3)}`
        : `${normName}_${(r.locality || '').toLowerCase().trim()}`;

      if (cleanPlaceId && seenPlaceIds.has(cleanPlaceId)) return;
      if (normName && seenNameCoords.has(coordKey)) return;
      if (cleanPlaceId) seenPlaceIds.add(cleanPlaceId);
      if (normName) seenNameCoords.add(coordKey);

      const multiCats = Array.isArray((r as any).categories) ? (r as any).categories.join(' ') : '';
      const catText = `${r.category || ''} ${multiCats}`.toLowerCase();
      const isStreet = /(street|bakery|bake|cake|pastry|snack|sweet|mishti|mithai|tea|chai|\bcha\b|cafe|café|coffee|momo|roll|fast food|ice cream|dessert|fuchka|phuchka|tiffin|breakfast)/.test(catText);
      const category: DiscoverCategoryId = isStreet ? 'street_food' : 'dining';
      if (!allowed.has(category)) return;

      const dKm = validCoord ? computeDist(r.lat, r.lng) : undefined;
      const realPhoto = pickRealPhotoUrl(r as any);
      const hoursText = extractVerifiedHours(r as any);
      const displaySub =
        (Array.isArray((r as any).categories) && (r as any).categories[0]) ||
        r.category ||
        (category === 'street_food' ? 'Cafés & Snacks' : 'Restaurant');
      const cleanLocality = pickCleanLocality(r as any);
      const isOpenVal =
        typeof (r as any).isOpenNow === 'boolean'
          ? (r as any).isOpenNow
          : typeof (r as any).isOpen === 'boolean'
            ? (r as any).isOpen
            : undefined;

      candidates.push({
        id: `rest_${r.id}`,
        category,
        kind: 'listing',
        title: r.name.trim(),
        titleBn: (r as any).nameBn || (r as any).titleBn || undefined,
        subtitle: displaySub,
        locality: cleanLocality,
        lat: validCoord ? r.lat : undefined,
        lng: validCoord ? r.lng : undefined,
        distanceKm: dKm,
        rating: typeof r.rating === 'number' && r.rating > 0 ? r.rating : undefined,
        updatedAt: (r as any).updatedAt || (r as any).createdAt || undefined,
        status: (r as any).status,
        sourceLabel: isOwnerEntry ? 'MYJPG Dining' : 'Nearby Dining',
        verifiedFresh: Boolean((r as any).isVerified || (r as any).status === 'approved' || (r as any).status === 'verified'),
        isOpenNow: isOpenVal,
        openingHoursKnown: Boolean(hoursText || typeof isOpenVal === 'boolean'),
        hoursText,
        route: 'restaurant-detail',
        routeParams: { restaurantId: r.id, id: r.id, restaurantData: r },
        illustrationUrl: realPhoto || config.approvedIllustrations[category],
        isRealListingPhoto: Boolean(realPhoto)
      });
      populatedCategories.add(category);
    };

    // Prefer owner-registered Firestore listings over discovered duplicates
    for (const r of ownerRestaurants) addFoodCandidate(r, true);
    for (const r of discoveredRestaurants) addFoodCandidate(r, false);
  }

  // 2. Local Shops, Pet Shops & Auto Spares/Repair
  if (srcPolicy.listings !== false && Array.isArray(sources.shops)) {
    for (const s of sources.shops) {
      if (!s?.id || !s.name) continue;
      if (!isListingActive(s as any, nowMs)) continue;
      const catText = String(s.category || '').toLowerCase();
      const isPet = /pet|aquarium|fish|vet|animal/.test(catText);
      const isRepair = /auto|bike|car|tyre|tire|spare|garage|mechanic|motor/.test(catText);
      const category: DiscoverCategoryId = isPet ? 'pets_aquarium' : isRepair ? 'vehicle_repair' : 'shops';
      if (!allowed.has(category)) continue;

      const dKm = computeDist(s.lat, s.lng);
      const realPhoto = pickRealPhotoUrl(s as any);
      const hoursText = extractVerifiedHours(s as any);
      candidates.push({
        id: `shop_${s.id}`,
        category,
        kind: 'listing',
        title: s.name,
        titleBn: (s as any).nameBn || (s as any).titleBn || undefined,
        subtitle: s.category || undefined,
        locality: s.locality || undefined,
        lat: Number.isFinite(s.lat) ? s.lat : undefined,
        lng: Number.isFinite(s.lng) ? s.lng : undefined,
        distanceKm: dKm,
        rating: typeof (s as any).rating === 'number' && (s as any).rating > 0 ? (s as any).rating : undefined,
        updatedAt: (s as any).updatedAt || (s as any).createdAt || undefined,
        status: (s as any).status,
        sourceLabel: 'MYJPG Shops',
        verifiedFresh: Boolean((s as any).isVerified || (s as any).status === 'approved' || (s as any).status === 'verified'),
        isOpenNow: typeof (s as any).isOpen === 'boolean' ? (s as any).isOpen : undefined,
        openingHoursKnown: Boolean(hoursText || typeof (s as any).isOpen === 'boolean'),
        hoursText,
        route: 'shop-detail',
        routeParams: { shopId: s.id, id: s.id },
        illustrationUrl: realPhoto || config.approvedIllustrations[category],
        isRealListingPhoto: Boolean(realPhoto)
      });
      populatedCategories.add(category);
    }
  }

  // 3. Workers & Vehicle Repair Specialists
  if (srcPolicy.listings !== false && Array.isArray(sources.workers)) {
    for (const w of sources.workers) {
      if (!w?.id || !w.name) continue;
      if (!isListingActive(w as any, nowMs)) continue;
      const status = String(w.status || '').toLowerCase();
      if (status && status !== 'approved' && status !== 'active' && status !== 'verified') continue;
      const wCatText = `${w.category || ''} ${w.profession || ''}`.toLowerCase();
      const category: DiscoverCategoryId = /mechanic|tyre|garage|auto|vehicle/.test(wCatText) ? 'vehicle_repair' : 'workers';
      if (!allowed.has(category)) continue;

      const dKm = computeDist((w as any).lat, (w as any).lng);
      const realPhoto = pickRealPhotoUrl(w as any);
      candidates.push({
        id: `worker_${w.id}`,
        category,
        kind: 'listing',
        title: w.name,
        subtitle: w.profession || w.category || undefined,
        locality: (w as any).locality || w.serviceArea || undefined,
        lat: Number.isFinite((w as any).lat) ? (w as any).lat : undefined,
        lng: Number.isFinite((w as any).lng) ? (w as any).lng : undefined,
        distanceKm: dKm,
        rating: typeof w.rating === 'number' && w.rating > 0 ? w.rating : undefined,
        updatedAt: (w as any).updatedAt || (w as any).createdAt || undefined,
        status: w.status,
        sourceLabel: 'Registered Worker',
        verifiedFresh: status === 'approved' || status === 'verified',
        route: 'worker-detail',
        routeParams: { workerId: w.id, id: w.id },
        illustrationUrl: realPhoto || config.approvedIllustrations[category],
        isRealListingPhoto: Boolean(realPhoto)
      });
      populatedCategories.add(category);
    }
  }

  // 4. Active Approved Jobs
  if (srcPolicy.listings !== false && Array.isArray(sources.jobs)) {
    for (const j of sources.jobs) {
      if (!j?.id || !j.title) continue;
      if (!isListingActive(j as any, nowMs)) continue;
      const status = String((j as any).status || '').toLowerCase();
      if (status && !['active', 'approved', 'published', 'open'].includes(status)) continue;
      if (!allowed.has('jobs')) continue;

      const dKm = computeDist((j as any).lat, (j as any).lng);
      candidates.push({
        id: `job_${j.id}`,
        category: 'jobs',
        kind: 'listing',
        title: j.title,
        subtitle: (j as any).company || (j as any).employerName || j.category || undefined,
        locality: (j as any).locality || j.location || undefined,
        lat: Number.isFinite((j as any).lat) ? (j as any).lat : undefined,
        lng: Number.isFinite((j as any).lng) ? (j as any).lng : undefined,
        distanceKm: dKm,
        updatedAt: (j as any).updatedAt || (j as any).postedAt || (j as any).createdAt || undefined,
        expiresAt: (j as any).expiresAt,
        status: (j as any).status,
        sourceLabel: 'MYJPG Jobs',
        verifiedFresh: status === 'approved' || status === 'active',
        route: 'job-detail',
        routeParams: { jobId: j.id, id: j.id },
        illustrationUrl: config.approvedIllustrations.jobs
      });
      populatedCategories.add('jobs');
    }
  }

  // 5. Rentals (rooms, bikes, scooty, vehicles)
  if (srcPolicy.listings !== false && Array.isArray(sources.rentals)) {
    for (const rt of sources.rentals) {
      if (!rt?.id || !rt.title) continue;
      if (!isListingActive(rt as any, nowMs)) continue;
      if (!allowed.has('rentals')) continue;

      const dKm = computeDist((rt as any).lat, (rt as any).lng);
      const realPhoto = pickRealPhotoUrl(rt as any);
      candidates.push({
        id: `rental_${rt.id}`,
        category: 'rentals',
        kind: 'listing',
        title: rt.title,
        titleBn: (rt as any).titleBn || undefined,
        subtitle: rt.type || (rt as any).propertyType || (rt as any).category || undefined,
        locality: (rt as any).locality || rt.area || undefined,
        lat: Number.isFinite((rt as any).lat) ? (rt as any).lat : undefined,
        lng: Number.isFinite((rt as any).lng) ? (rt as any).lng : undefined,
        distanceKm: dKm,
        updatedAt: (rt as any).updatedAt || (rt as any).createdAt || undefined,
        status: (rt as any).status,
        sourceLabel: 'MYJPG Rentals',
        verifiedFresh: String((rt as any).status || '').toLowerCase() === 'approved',
        route: 'rental-detail',
        routeParams: { rentalId: rt.id, id: rt.id },
        illustrationUrl: realPhoto || config.approvedIllustrations.rentals,
        isRealListingPhoto: Boolean(realPhoto)
      });
      populatedCategories.add('rentals');
    }
  }

  // 6. Verified Jalpaiguri Banks & ATMs
  if (srcPolicy.verifiedDirectories !== false && Array.isArray(sources.banks) && allowed.has('banks_atms')) {
    for (const b of sources.banks.slice(0, 12)) {
      const displayName = b?.branchName ? `${b.bankName} — ${b.branchName}` : b?.bankName;
      if (!b?.id || !displayName) continue;
      const dKm = computeDist(b.latitude, b.longitude);
      candidates.push({
        id: `bank_${b.id}`,
        category: 'banks_atms',
        kind: 'listing',
        title: displayName,
        subtitle: b.type === 'ATM' ? (b.is24x7 || b.atm24x7 ? '24×7 ATM' : 'ATM') : b.category || 'Bank Branch',
        locality: b.locality || b.address || undefined,
        lat: Number.isFinite(b.latitude) ? b.latitude : undefined,
        lng: Number.isFinite(b.longitude) ? b.longitude : undefined,
        distanceKm: dKm,
        sourceLabel: 'Verified Directory',
        verifiedFresh: true,
        isOpenNow: b.type === 'ATM' && (b.is24x7 || b.atm24x7) ? true : undefined,
        openingHoursKnown: Boolean(b.openingHours),
        route: 'banks-atms',
        illustrationUrl: config.approvedIllustrations.banks_atms
      });
      populatedCategories.add('banks_atms');
    }
  }

  // 6b. Verified Education Institutions (strictly excluding medical colleges)
  if (srcPolicy.verifiedDirectories !== false && Array.isArray(sources.education) && allowed.has('education')) {
    for (const edu of sources.education.slice(0, 12)) {
      if (!edu?.id || !edu.name) continue;
      if (isSensitiveDiscoverToken(`${edu.name} ${edu.category || ''}`)) continue;
      const dKm = computeDist(edu.lat, edu.lng);
      const eduHours = extractVerifiedHours(edu as Record<string, any>);
      candidates.push({
        id: `edu_${edu.id}`,
        category: 'education',
        kind: 'listing',
        title: edu.name,
        titleBn: edu.nameBn,
        subtitle: edu.category || 'Education',
        locality: edu.locality || 'Jalpaiguri',
        lat: Number.isFinite(edu.lat) ? edu.lat : undefined,
        lng: Number.isFinite(edu.lng) ? edu.lng : undefined,
        distanceKm: dKm,
        openingHoursKnown: Boolean(eduHours),
        hoursText: eduHours,
        sourceLabel: 'Verified Education Directory',
        verifiedFresh: edu.isVerified !== false,
        route: 'education',
        illustrationUrl: config.approvedIllustrations.education
      });
      populatedCategories.add('education');
    }
  }

  // 6c. Verified City Transport Corridors
  if (srcPolicy.verifiedDirectories !== false && Array.isArray(sources.corridors) && allowed.has('transport')) {
    for (const cor of sources.corridors.slice(0, 6)) {
      if (!cor?.id || !cor.origin || !cor.destination) continue;
      candidates.push({
        id: `transport_${cor.id}`,
        category: 'transport',
        kind: 'listing',
        title: `${cor.origin} ↔ ${cor.destination}`,
        subtitle: cor.frequency || cor.serviceWindow || 'Local Route',
        locality: cor.origin,
        sourceLabel: 'Verified Transport Guide',
        verifiedFresh: true,
        route: 'transport',
        illustrationUrl: config.approvedIllustrations.transport
      });
      populatedCategories.add('transport');
    }
  }

  // 6d. Verified Public Government Services & Scholarships (strictly excluding health/hardship/caste/BPL/welfare-eligibility tokens)
  if (srcPolicy.govAndScholarships !== false && Array.isArray(sources.schemes)) {
    for (const sc of sources.schemes.slice(0, 16)) {
      if (!sc?.id || !sc.name) continue;
      if (sc.wbApplicability === 'not_applicable') continue;
      const cats = Array.isArray(sc.categories) ? sc.categories : [];
      const blob = `${sc.name} ${sc.department || ''} ${cats.join(' ')}`;
      if (isSensitiveDiscoverToken(blob) || /health|medical|swasthya|pension|ration|minority|sc-st/i.test(blob)) continue;
      const isScholarship = sc.kind === 'scholarship' || sc.kind === 'education_loan' || cats.includes('scholarships') || cats.includes('education-loans');
      const category: DiscoverCategoryId = isScholarship ? 'scholarships' : 'government';
      if (!allowed.has(category)) continue;

      candidates.push({
        id: `gov_${sc.id}`,
        category,
        kind: 'listing',
        title: sc.name,
        titleBn: sc.bengaliName,
        subtitle: sc.financialBenefitSummary || sc.department || 'Verified Public Service',
        locality: 'Jalpaiguri',
        sourceLabel: 'Verified Public Guide',
        verifiedFresh: true,
        route: 'government',
        routeParams: { schemeId: sc.id },
        illustrationUrl: config.approvedIllustrations[category]
      });
      populatedCategories.add(category);
    }
  }

  // 7. Functional real MYJPG service sections (never pretending to be fabricated businesses)
  for (const cat of ALL_DISCOVER_CATEGORIES) {
    if (!allowed.has(cat)) continue;
    const meta = CATEGORY_LABELS[cat];
    candidates.push({
      id: `cat_${cat}`,
      category: cat,
      kind: 'category',
      title: meta.en,
      titleBn: meta.bn,
      locality: sources.userLocation?.locality || 'Jalpaiguri',
      sourceLabel: populatedCategories.has(cat) ? 'MYJPG Section' : 'Explore Service',
      route: meta.route,
      routeParams: meta.routeParams,
      illustrationUrl: config.approvedIllustrations[cat]
    });
  }

  return candidates;
}

function getDecayedInterestScore(
  profile: DiscoverUserProfile,
  category: DiscoverCategoryId,
  config: DiscoverConfig,
  coOccurrence: DiscoverCoOccurrenceMap | undefined,
  nowMs: number
): {
  score: number;
  collaborativeBoost: number;
  matchedRelatedFrom?: DiscoverCategoryId;
  directAffinity: number;
} {
  // Never profile non-profiled contextual categories such as medical.
  if (!canPersonalizeProfile(profile) || NON_PROFILED_DISCOVER_CATEGORIES.has(category)) {
    return { score: 0, collaborativeBoost: 0, directAffinity: 0 };
  }

  const readDecayed = (cat: DiscoverCategoryId): number => {
    const entry = profile.categoryScores[cat];
    if (!entry || entry.score <= 0) return 0;
    const hours = Math.max(0, (nowMs - entry.lastAt) / 3_600_000);
    return entry.score * Math.exp(-hours / HALF_LIFE_HOURS);
  };

  const direct = readDecayed(category);

  // Content-based related-category similarity
  let bestRelated = 0;
  let matchedRelatedFrom: DiscoverCategoryId | undefined;
  const relMap = config.categoryRelationships || DEFAULT_DISCOVER_CONFIG.categoryRelationships;
  for (const [sourceCat, targets] of Object.entries(relMap) as Array<[DiscoverCategoryId, DiscoverCategoryId[]]>) {
    if (sourceCat === category || !targets.includes(category)) continue;
    const sourceVal = readDecayed(sourceCat);
    const boosted = sourceVal * 0.55;
    if (boosted > bestRelated) {
      bestRelated = boosted;
      matchedRelatedFrom = sourceCat;
    }
  }

  // Privacy-preserving aggregate collaborative filtering (requires minimum cohort size)
  let collaborativeBoost = 0;
  const minCohort = Math.max(5, config.minCollaborativeCohortSize || 5);
  if (coOccurrence) {
    let bestCo = 0;
    for (const [srcCat, targets] of Object.entries(coOccurrence) as Array<[DiscoverCategoryId, Partial<Record<DiscoverCategoryId, number>>]>) {
      if (srcCat === category || !targets) continue;
      const cohortCount = targets[category] || 0;
      if (cohortCount < minCohort) continue;
      const srcAffinity = readDecayed(srcCat);
      if (srcAffinity <= 0.3) continue;
      const signal = (1 - Math.exp(-cohortCount / 15)) * (1 - Math.exp(-srcAffinity / 6));
      if (signal > bestCo) {
        bestCo = signal;
        if (direct < bestRelated && bestCo > 0.25) matchedRelatedFrom = srcCat;
      }
    }
    collaborativeBoost = bestCo * 0.35;
  }

  const rawCombined = Math.max(direct, bestRelated);
  const normalized = rawCombined > 0 ? 1 - Math.exp(-rawCombined / 5.5) : 0;

  return {
    score: Math.min(1, Math.max(0, normalized + collaborativeBoost)),
    collaborativeBoost,
    matchedRelatedFrom: direct < bestRelated && bestRelated > 0.25 ? matchedRelatedFrom : undefined,
    directAffinity: direct
  };
}

function formatDistanceBadge(distanceKm?: number): string | undefined {
  if (typeof distanceKm !== 'number' || !Number.isFinite(distanceKm)) return undefined;
  if (distanceKm < 1) return `${Math.round(distanceKm * 1000)} m`;
  return `${distanceKm.toFixed(1)} km`;
}

function formatFreshness(
  candidate: DiscoverCandidate,
  nowMs: number
): { en?: string; bn?: string; banglish?: string; score: number } {
  if (candidate.updatedAt) {
    const ts = Date.parse(candidate.updatedAt);
    if (Number.isFinite(ts)) {
      const days = Math.max(0, (nowMs - ts) / 86_400_000);
      if (days <= 7) return { en: 'Recently updated', bn: 'সম্প্রতি আপডেট', banglish: 'Notun update', score: 1 };
      if (days <= 30) return { en: 'Updated this month', bn: 'এই মাসে আপডেট', banglish: 'Ei mashe update', score: 0.8 };
      if (days <= STALE_THRESHOLD_DAYS) return { en: 'Active listing', bn: 'সক্রিয় তালিকা', banglish: 'Active ache', score: 0.58 };
      return { en: 'Check availability', bn: 'উপলব্ধতা যাচাই করুন', banglish: 'Availability check koro', score: 0.28 };
    }
  }
  if (candidate.verifiedFresh) {
    return { en: 'Verified directory', bn: 'যাচাইকৃত তালিকা', banglish: 'Verified list', score: 0.82 };
  }
  if (candidate.kind === 'category') return { score: 0.55 };
  return { score: 0.42 };
}

function getTimeLabel(istHour: number): { en: string; bn: string; banglish: string } {
  if (istHour >= 6 && istHour < 11) return { en: 'this morning', bn: 'আজ সকালে', banglish: 'aj shokale' };
  if (istHour >= 11 && istHour < 16) return { en: 'this afternoon', bn: 'আজ দুপুরে', banglish: 'aj dupure' };
  if (istHour >= 16 && istHour < 21) return { en: 'this evening', bn: 'আজ সন্ধ্যায়', banglish: 'aj sondhyay' };
  return { en: 'right now', bn: 'এই মুহূর্তে', banglish: 'ekhon' };
}

function pickNonRepeating(options: string[], recentHeadlines: string[]): string {
  for (const candidate of options) {
    const tooSimilar = recentHeadlines.some((prev) => headlineSimilarity(candidate, prev) >= 0.72);
    if (!tooSimilar) return candidate;
  }
  return options[0];
}

/** Build dynamic, varied catchy headline options per category, IST time bucket, and locality. */
function buildCatchyHeadlines(
  candidate: DiscoverCandidate,
  istHour: number,
  loc: string
): { en: string[]; bn: string[]; banglish: string[]; ctaEn: string; ctaBn: string; ctaBanglish: string } {
  const meta = CATEGORY_LABELS[candidate.category];
  const subText = `${candidate.subtitle || ''} ${candidate.title || ''}`.toLowerCase();

  let ctaEn = meta.ctaEn;
  let ctaBn = meta.ctaBn;
  let ctaBanglish = meta.ctaBanglish;

  if (candidate.category === 'rentals') {
    const isProperty = /\broom\b|\bflat\b|\bpg\b|house|apartment|hostel/.test(subText);
    if (isProperty) {
      ctaEn = 'View Details';
      ctaBn = 'ভাড়া দেখুন';
      ctaBanglish = 'Bhara dekho';
    } else {
      ctaEn = 'Find a Ride';
      ctaBn = 'রাইড খুঁজুন';
      ctaBanglish = 'Ride khojo';
    }
  } else if (candidate.category === 'workers' && /mechanic|garage|bike|car|auto/.test(subText)) {
    ctaEn = 'Find Mechanic';
    ctaBn = 'মেকানিক খুঁজুন';
    ctaBanglish = 'Mechanic khojo';
  }

  const isMorning = istHour >= 6 && istHour < 11;
  const isAfternoon = istHour >= 11 && istHour < 16;
  const isEvening = istHour >= 16 && istHour < 21;

  // Ground dish mentions strictly in actual listing metadata so we never claim "Biriyani" for a bakery or generic restaurant.
  const hasBiryani = /biryani|biriyani|pulao|mughlai|kebab/.test(subText);
  const hasMomo = /momo|chinese|noodle|chowmein|dumpling/.test(subText);
  const hasBakery = /bakery|bake|cake|pastry|bread|patisserie/.test(subText);
  const hasSweets = /sweet|mishti|mistanna|mithai|rosogolla|sandesh|bhandar/.test(subText);
  const hasTeaOrCoffee = /cafe|café|coffee|tea|chai|\bcha\b|brew/.test(subText);

  const diningHeadlines = isMorning
    ? [
        'ঘুম থেকে উঠতে Late হয়ে গেছে? আজ Breakfast বাইরে করা যাক!',
        `${loc}-এ সকালের Fresh Breakfast আর Tea খুঁজছেন?`,
        'সকালটা শুরু হোক tasty Breakfast দিয়ে!'
      ]
    : isAfternoon
      ? [
          ...(hasBiryani ? ['আজ দুপুরে একটু Biriyani হয়ে যাক?', 'গরম Biriyani-র প্ল্যান আছে নাকি আজ?'] : []),
          'দুপুরে Lunch-এর জন্য ভালো কোনো Restaurant খুঁজছেন?',
          `${loc}-এ Quick Lunch-এর দারুণ অপশন দেখে নিন!`,
          'আজ Lunch-এ একটু অন্যরকম কিছু Try করবেন?'
        ]
      : isEvening
        ? [
            'আজ Dinner-এ কোথায় যাওয়া যায়?',
            'সন্ধ্যার পর Warm Dinner হলে কেমন হয়?',
            `${loc}-এ দারুণ Dinner Spot দেখে নিন!`
          ]
        : [
            ...(hasBiryani ? ['রাতে একটু Biriyani হয়ে যাক?'] : []),
            'রাতে Late Dinner দরকার? কাছাকাছি Restaurant দেখুন!',
            'আজকের Dinner বাইরে করার মুড আছে?'
          ];

  const streetFoodHeadlines = hasSweets
    ? [
        'মিষ্টি মুখ করার মুড? কাছাকাছি Fresh Sweets দেখুন!',
        `${loc}-এ দারুণ Mishti আর Dessert-এর ঠিকানা`
      ]
    : hasBakery
      ? [
          'টাটকা Cake বা Bakery Snacks নিয়ে বাড়ি ফিরবেন?',
          `${loc}-এ দারুণ Bakery আর Pastry খুঁজে নিন!`
        ]
      : hasMomo
        ? [
            'বিকেলে গরম Momo আর আড্ডা হলে কেমন হয়?',
            `${loc}-এ tasty Momo ও Snacks spot দেখে নিন!`
          ]
        : isMorning
          ? [
              ...(hasTeaOrCoffee ? ['সকালে গরম Tea বা Morning Coffee হলে কেমন হয়?'] : []),
              'সকালের Fresh Snacks আর নাস্তার ঠিকানা দেখুন!',
              `${loc}-এ সকালের Coffee ও তাজা নাস্তা`
            ]
          : isAfternoon
            ? [
                'কাজের ফাঁকে একটু Coffee Break নেবেন?',
                'দুপুরে হালকা Snacks আর Refreshment খুঁজছেন?'
              ]
            : isEvening
              ? [
                  'বিকেলে একটু Coffee আর আড্ডা হলে কেমন হয়?',
                  'বিকেলে গরম চা আর Snacks হলে কেমন হয়?',
                  'আজ নতুন কোনো Café ঘুরে আসা যাক!'
                ]
              : [
                  'রাতে হালকা Snacks বা Tea খুঁজছেন?',
                  'আজ Café-তে একটু আড্ডা হয়ে যাক!'
                ];

  const pools: Record<DiscoverCategoryId, string[]> = {
    dining: diningHeadlines,
    street_food: streetFoodHeadlines,
    vehicle_repair: [
      'Bike বা Car-এর Service বাকি আছে?',
      `${loc}-এ বিশ্বস্ত Mechanic খুঁজছেন?`
    ],
    rentals: /\broom\b|\bflat\b|\bpg\b|house|apartment|hostel/.test(subText)
      ? [
          `${loc}-এ Room বা Flat ভাড়া খুঁজছেন?`,
          'নতুন PG বা Rental Stay দেখে নিন!'
        ]
      : [
          'আজ Scooty বা Car ভাড়া লাগবে?',
          `${loc}-এ সহজ Ride Rental দেখে নিন!`
        ],
    workers: [
      'বাড়ির কোনো Repair-এর কাজ বাকি আছে?',
      'দক্ষ Electrician বা Plumber দরকার? এখনই দেখুন!'
    ],
    pets_aquarium: [
      'Pet বা Aquarium-এর জন্য কিছু লাগবে?',
      `${loc}-এ কাছাকাছি Pet Shop দেখে নিন!`
    ],
    shops: [
      `${loc}-এর Local Shop ঘুরে দেখবেন?`,
      'দরকারি জিনিস Nearby Store-এই পেয়ে যান!'
    ],
    banks_atms: [
      `${loc}-এ Bank Branch বা ATM খুঁজছেন?`,
      'কাছাকাছি 24×7 ATM তালিকা Check করুন!'
    ],
    education: [
      `পড়াশোনার জন্য ${loc}-এ Coaching বা College খুঁজছেন?`,
      'ভালো School ও Course অপশন দেখে নিন!'
    ],
    jobs: [
      'নতুন Job খুঁজছেন? একবার দেখেই নিন!',
      `${loc}-এ নতুন Career Opportunity হাতের কাছেই!`
    ],
    government: [
      'আপনার জন্য কোনো সরকারি Scheme আছে কি?',
      'সরকারি পরিষেবা ও প্রকল্পের তথ্য দেখুন।'
    ],
    scholarships: [
      'পড়াশোনার জন্য সরকারি Scholarship আছে কিনা দেখুন!',
      'Student Support আর Loan Guide জেনে নিন!'
    ],
    transport: [
      'আজ বেরোবেন? Travel Route ও সময় Check করুন!',
      `${loc}-এ Bus আর Local Transport দেখে নিন!`
    ],
    courier: [
      'Parcel পাঠাবেন? কাছাকাছি Courier Hub দেখুন!',
      `${loc}-থেকে Fast Delivery অপশন Check করুন!`
    ],
    krishi: [
      'আজকের বাজারদর Check করেছেন?',
      'নতুন Crop Rate ও Weather Update জেনে নিন!'
    ],
    lost_found: [
      'কোনো জিনিস হারিয়ে ফেলেছেন? Community-কে জানান!',
      'Lost & Found বোর্ডে একবার Check করে নিন!'
    ],
    civic_report: [
      'এলাকার Road বা Drain সমস্যা চোখে পড়েছে?',
      'ছোট একটা Report করে পাড়াকে সাহায্য করুন!'
    ],
    community: [
      'আজ Jalpaiguri-তে সবাই কী নিয়ে আড্ডা দিচ্ছে?',
      'পাড়ার Local Update ও আলোচনা দেখে নিন!'
    ],
    events: [
      'শহরের নতুন Event ও Notice Check করেছেন?',
      'Jalpaiguri-র আজকের Highlight দেখে নিন!'
    ],
    medical: [
      'কাছাকাছি Hospital, Doctor বা Pharmacy খুঁজে নিন।',
      `${loc}-এর Verified Health Directory দেখে নিন।`
    ]
  };

  const mixedPool = pools[candidate.category];
  return {
    en: mixedPool,
    bn: mixedPool,
    banglish: mixedPool,
    ctaEn,
    ctaBn,
    ctaBanglish
  };
}

/** Generate friendly, non-advertising EN, BN, and Banglish copy strictly grounded in real candidate data. */
export function buildMultilingualCopy(
  candidate: DiscoverCandidate,
  opts: {
    istHour: number;
    userLocality?: string;
    slotType: 'established' | 'related' | 'exploration';
    directAffinity: number;
    matchedRelatedFrom?: DiscoverCategoryId;
    distanceText?: string;
    hasPersonalization: boolean;
    recentHeadlines?: string[];
  }
) {
  const meta = CATEGORY_LABELS[candidate.category];
  const loc = candidate.locality || opts.userLocality || 'Jalpaiguri';
  const timeWord = getTimeLabel(opts.istHour);
  const recent = opts.recentHeadlines || [];

  let reasonEn = `Popular around ${loc} ${timeWord.en}`;
  let reasonBn = `${loc}-এ ${timeWord.bn} জনপ্রিয়`;
  let reasonBanglish = `${loc}-e ${timeWord.banglish} popular`;

  if (opts.hasPersonalization && opts.directAffinity >= 0.8) {
    reasonEn = `Based on your interest in ${meta.en}`;
    reasonBn = `আপনার ${meta.bn} দেখার ওপর ভিত্তি করে`;
    reasonBanglish = `Tumi recently ${meta.banglish} dekhecho bole`;
  } else if (opts.hasPersonalization && opts.matchedRelatedFrom) {
    const srcMeta = CATEGORY_LABELS[opts.matchedRelatedFrom];
    reasonEn = `Related to ${srcMeta.en}`;
    reasonBn = `${srcMeta.bn}-এর সাথে সম্পর্কিত`;
    reasonBanglish = `${srcMeta.banglish} dekhar por tomar jonno`;
  } else if (opts.slotType === 'exploration') {
    reasonEn = `Discover local options around ${loc}`;
    reasonBn = `${loc}-এর আশেপাশে নতুন সেবা দেখুন`;
    reasonBanglish = `Ajke ${loc}-e ektu notun kichu explore korbe?`;
  } else if (opts.distanceText) {
    reasonEn = `Nearby in ${loc} · ${opts.distanceText}`;
    reasonBn = `${loc}-এর কাছে · ${opts.distanceText}`;
    reasonBanglish = `${loc}-er kachakachi · ${opts.distanceText}`;
  }

  const catchy = buildCatchyHeadlines(candidate, opts.istHour, loc);
  const namedService = candidate.kind === 'listing' && (candidate.category === 'government' || candidate.category === 'scholarships');
  const headlineEn = namedService ? candidate.title : pickNonRepeating(catchy.en, recent);
  const headlineBn = namedService ? (candidate.titleBn || candidate.title) : pickNonRepeating(catchy.bn, recent);
  const headlineBanglish = namedService ? candidate.title : pickNonRepeating(catchy.banglish, recent);

  if (candidate.kind === 'listing') {
    const partsEn = [candidate.subtitle || meta.en];
    const partsBn = [candidate.subtitleBn || meta.bn];
    const partsBanglish = [candidate.subtitle || meta.banglish];
    if (candidate.locality) {
      partsEn.push(candidate.locality);
      partsBn.push(candidate.locality);
      partsBanglish.push(candidate.locality);
    }
    if (opts.distanceText) {
      partsEn.push(opts.distanceText);
      partsBn.push(opts.distanceText);
      partsBanglish.push(opts.distanceText);
    }
    if (candidate.rating) {
      partsEn.push(`${candidate.rating.toFixed(1)}★`);
      partsBn.push(`${candidate.rating.toFixed(1)}★`);
      partsBanglish.push(`${candidate.rating.toFixed(1)}★`);
    }
    if (candidate.isOpenNow === true && candidate.openingHoursKnown) {
      partsEn.push('Open now');
      partsBn.push('এখন খোলা');
      partsBanglish.push('Ekhon khola');
    }

    const bnPlace = candidate.titleBn || candidate.title;
    return {
      placeName: candidate.title,
      placeNameBn: bnPlace,
      headlineEn,
      headlineBn,
      headlineBanglish,
      descriptionEn: partsEn.join(' · '),
      descriptionBn: partsBn.join(' · '),
      descriptionBanglish: partsBanglish.join(' · '),
      notificationTitleEn: `${candidate.title} nearby`,
      notificationTitleBn: `কাছাকাছি ${bnPlace}`,
      notificationTitleBanglish: `Kachakachi ${candidate.title}`,
      notificationBodyEn: `${partsEn.slice(0, 3).join(' · ')}. ${reasonEn}.`,
      notificationBodyBn: `${partsBn.slice(0, 3).join(' · ')}। ${reasonBn}।`,
      notificationBodyBanglish: `${partsBanglish.slice(0, 3).join(' · ')}. Cholo dekhe ni!`,
      reasonEn,
      reasonBn,
      reasonBanglish,
      ctaEn: catchy.ctaEn,
      ctaBn: catchy.ctaBn,
      ctaBanglish: catchy.ctaBanglish
    };
  }

  return {
    placeName: undefined,
    placeNameBn: undefined,
    headlineEn,
    headlineBn,
    headlineBanglish,
    descriptionEn: `Discover ${meta.en.toLowerCase()} around ${loc}.`,
    descriptionBn: `${loc}-এর আশেপাশে ${meta.bn} দেখুন।`,
    descriptionBanglish: `${loc}-er aashepash-e ${meta.banglish} dekhe nao.`,
    notificationTitleEn: headlineEn,
    notificationTitleBn: headlineBn,
    notificationTitleBanglish: headlineBanglish,
    notificationBodyEn: `Discover ${meta.en.toLowerCase()} around ${loc}.`,
    notificationBodyBn: `${loc}-এর আশেপাশে ${meta.bn} দেখুন।`,
    notificationBodyBanglish: `${loc}-er aashepash-e ${meta.banglish} dekhe nao.`,
    reasonEn,
    reasonBn,
    reasonBanglish,
    ctaEn: catchy.ctaEn,
    ctaBn: catchy.ctaBn,
    ctaBanglish: catchy.ctaBanglish
  };
}

/** Decide if bandit-adjusted weights are ready based on measured feedback sample size. */
export function resolveEffectiveRatios(
  config: DiscoverConfig,
  metrics?: DiscoverMetricsMap
): { established: number; related: number; exploration: number; banditActive: boolean } {
  let feedbackCount = 0;
  if (metrics) {
    for (const m of Object.values(metrics)) {
      if (m) feedbackCount += (m.clicks || 0) + (m.dismissals || 0) + (m.notInterested || 0);
    }
  }
  const baseEst = Math.max(0.3, Math.min(0.85, config.establishedRatio ?? 0.65));
  const baseRel = Math.max(0.05, Math.min(0.5, config.relatedRatio ?? 0.25));
  const baseExp = Math.max(0.05, Math.min(0.4, config.explorationRatio ?? 0.10));
  const sum = baseEst + baseRel + baseExp;

  let est = baseEst / sum;
  let rel = baseRel / sum;
  let exp = baseExp / sum;

  const minSamples = Math.max(20, config.minBanditFeedbackSamples || 40);
  const banditActive = feedbackCount >= minSamples;

  // Lightweight feedback-driven ratio shift once real feedback threshold is met.
  if (banditActive && metrics) {
    let totalImp = 0;
    let totalClicks = 0;
    for (const m of Object.values(metrics)) {
      if (!m) continue;
      totalImp += m.impressions || 0;
      totalClicks += m.clicks || 0;
    }
    const ctr = totalImp > 0 ? totalClicks / totalImp : 0;
    if (ctr < 0.05) {
      // Lower CTR encourages slightly more exploration.
      exp = Math.min(0.25, exp + 0.06);
      est = Math.max(0.45, est - 0.06);
    } else if (ctr > 0.15) {
      est = Math.min(0.75, est + 0.05);
      exp = Math.max(0.08, exp - 0.05);
    }
  }

  return { established: est, related: rel, exploration: exp, banditActive };
}

export interface RankDiscoverOptions {
  candidates: DiscoverCandidate[];
  profile: DiscoverUserProfile;
  config?: DiscoverConfig;
  metrics?: DiscoverMetricsMap;
  coOccurrence?: DiscoverCoOccurrenceMap;
  userLocality?: string;
  appIsBengali?: boolean;
  prioritizeFoodFirst?: boolean;
  nowMs?: number;
}

/**
 * Smart Discover 2.0 Hybrid Recommendation Engine:
 * - Content-based + contextual + geographic + freshness + discovery + aggregate popularity
 * - Privacy-preserving aggregate collaborative filtering (cohort-gated)
 * - 65% established / 25% related / 10% exploration configurable balance
 * - Calibrated confidence score determining homepage display and push qualification
 * - Strictly excludes sensitive data and known minors from behavioral profiling
 */
export function rankDiscoverRecommendations(opts: RankDiscoverOptions): DiscoverRecommendation[] {
  const nowMs = opts.nowMs ?? Date.now();
  const config = opts.config || DEFAULT_DISCOVER_CONFIG;
  if (!config.enabled || config.killSwitch) return [];

  const weights = normalizeWeights(config.weights);
  const istHour = getIstHour(new Date(nowMs));
  const language = resolveEffectiveLanguage(
    opts.profile.languagePreference,
    Boolean(opts.appIsBengali),
    config.defaultLanguage || 'en'
  );
  const dismissedIds = new Set(
    (opts.profile.dismissedIds || [])
      .filter((d) => nowMs - d.at < DISMISS_LISTING_TTL_MS)
      .map((d) => d.id)
  );

  let maxPopClicks = 0;
  if (opts.metrics) {
    for (const m of Object.values(opts.metrics)) {
      if (m && m.clicks > maxPopClicks) maxPopClicks = m.clicks;
    }
  }

  const personalizedAllowed = canPersonalizeProfile(opts.profile);
  const historyEventsCount = personalizedAllowed
    ? Object.values(opts.profile.categoryScores).reduce((sum, entry) => sum + (entry?.count || 0), 0)
    : 0;
  const hasPersonalization = personalizedAllowed && historyEventsCount > 0;
  const localityNorm = String(opts.userLocality || '').toLowerCase().trim();
  const minPushConfidence = config.notificationPolicy?.minConfidenceForPush ?? 0.58;

  type ScoredEntry = {
    candidate: DiscoverCandidate;
    breakdown: DiscoverScoreBreakdown;
    confidence: number;
    directAffinity: number;
    matchedRelatedFrom?: DiscoverCategoryId;
    distanceText?: string;
    freshness: { en?: string; bn?: string; banglish?: string; score: number };
    slotBucket: 'established' | 'related' | 'exploration';
  };

  const scored: ScoredEntry[] = [];

  for (const candidate of opts.candidates) {
    if (dismissedIds.has(candidate.id)) continue;
    // Allow non-profiled contextual 'medical' section entry, while keeping all other sensitive tokens excluded.
    if (
      isSensitiveDiscoverToken(candidate.category) &&
      !NON_PROFILED_DISCOVER_CATEGORIES.has(candidate.category)
    ) {
      continue;
    }

    // 1. Behavioural / Content-based + Cohort-gated Collaborative Affinity (30%)
    const interestInfo = getDecayedInterestScore(
      opts.profile,
      candidate.category,
      config,
      opts.coOccurrence,
      nowMs
    );

    // 2. Geographic Relevance (25%)
    let geoScore = 0.42;
    let hasGeoPrecision = false;
    if (typeof candidate.distanceKm === 'number') {
      geoScore = Math.max(0.08, Math.exp(-candidate.distanceKm / 4.5));
      hasGeoPrecision = true;
    } else if (localityNorm && candidate.locality) {
      const candLoc = candidate.locality.toLowerCase();
      if (candLoc.includes(localityNorm) || localityNorm.includes(candLoc)) {
        geoScore = 0.85;
        hasGeoPrecision = true;
      } else if (candLoc.includes('jalpaiguri')) {
        geoScore = 0.6;
      }
    }

    // 3. Time & Context Relevance in Asia/Kolkata (15%)
    const contextScore = getTimeContextScore(candidate.category, istHour);

    // 4. Listing Freshness & Quality (15%)
    const freshness = formatFreshness(candidate, nowMs);
    const kindBoost = candidate.kind === 'listing' ? 0.22 : 0;
    const ratingBoost = candidate.rating ? Math.min(0.12, (candidate.rating / 5) * 0.12) : 0;
    const qualityScore = Math.min(1, freshness.score * 0.68 + kindBoost + ratingBoost);

    // 5. Discovery & Diversity (10%)
    const catStats = personalizedAllowed ? opts.profile.categoryScores[candidate.category] : undefined;
    const seenCount = catStats?.count || 0;
    const discoveryScore = seenCount === 0 ? 1.0 : Math.max(0.1, Math.exp(-seenCount / 4.5));

    // 6. Genuine Aggregate Popularity (5%)
    const agg = opts.metrics?.[candidate.category];
    const popScore = maxPopClicks > 0 && agg ? Math.min(1, agg.clicks / maxPopClicks) : 0;

    // Penalties: dismissed category decay, repetition, stale listing, negative feedback ratio
    let penalties = 0;
    const catDismissAt = opts.profile.dismissedCategories[candidate.category];
    if (catDismissAt) {
      const hoursSinceDismiss = Math.max(0, (nowMs - catDismissAt) / 3_600_000);
      penalties += 0.42 * Math.exp(-hoursSinceDismiss / DISMISS_CATEGORY_HALF_LIFE_HOURS);
    }
    const imp = opts.profile.recentImpressions[candidate.id];
    if (imp && nowMs - imp.lastAt < REPETITION_WINDOW_MS) {
      penalties += Math.min(0.3, imp.count * 0.07);
    }
    if (candidate.updatedAt) {
      const ts = Date.parse(candidate.updatedAt);
      if (Number.isFinite(ts) && (nowMs - ts) / 86_400_000 > STALE_THRESHOLD_DAYS) {
        penalties += 0.16;
      }
    }
    if (catStats && (catStats.negativeEvents || 0) > (catStats.positiveEvents || 0)) {
      penalties += 0.18;
    }

    // Gentle cold-start penalty for Banks/ATMs when user hasn't actively engaged with banking so lifestyle/local discovery shines earlier.
    if (candidate.category === 'banks_atms' && interestInfo.directAffinity < 0.8) {
      penalties += 0.22;
    }

    const total = Math.max(
      0,
      interestInfo.score * weights.interest +
        geoScore * weights.geo +
        contextScore * weights.context +
        qualityScore * weights.quality +
        discoveryScore * weights.discovery +
        popScore * weights.popularity -
        penalties
    );

    // Calibrated Recommendation Confidence Score (0..1)
    const signalStrength = Math.min(1, historyEventsCount / 8);
    const completeness = candidate.kind === 'listing' ? (hasGeoPrecision ? 0.92 : 0.72) : 0.55;
    const feedbackFactor = penalties > 0.25 ? 0.4 : 1.0;
    const confidence = Number(
      Math.max(
        0,
        Math.min(
          1,
          (interestInfo.score * 0.30 +
            signalStrength * 0.15 +
            geoScore * 0.20 +
            contextScore * 0.10 +
            freshness.score * 0.15 +
            completeness * 0.10) *
            feedbackFactor
        )
      ).toFixed(3)
    );

    const slotBucket: 'established' | 'related' | 'exploration' =
      hasPersonalization && interestInfo.directAffinity >= 0.8
        ? 'established'
        : hasPersonalization && interestInfo.matchedRelatedFrom
          ? 'related'
          : 'exploration';

    scored.push({
      candidate,
      breakdown: {
        interest: Number(interestInfo.score.toFixed(3)),
        geo: Number(geoScore.toFixed(3)),
        context: Number(contextScore.toFixed(3)),
        quality: Number(qualityScore.toFixed(3)),
        discovery: Number(discoveryScore.toFixed(3)),
        popularity: Number(popScore.toFixed(3)),
        collaborative: Number(interestInfo.collaborativeBoost.toFixed(3)),
        penalties: Number(penalties.toFixed(3)),
        total: Number(total.toFixed(4))
      },
      confidence,
      directAffinity: interestInfo.directAffinity,
      matchedRelatedFrom: interestInfo.matchedRelatedFrom,
      distanceText: formatDistanceBadge(candidate.distanceKm),
      freshness,
      slotBucket
    });
  }

  scored.sort((a, b) => b.breakdown.total - a.breakdown.total);

  const maxCards = Math.min(10, Math.max(3, config.maxCards || 6));
  const maxPerCat = Math.min(3, Math.max(1, config.maxPerCategory || 2));
  const ratios = resolveEffectiveRatios(config, opts.metrics);
  const targetEstablished = Math.max(1, Math.round(maxCards * ratios.established));
  const targetRelated = Math.round(maxCards * ratios.related);

  const selected: Array<{ entry: ScoredEntry; slotType: 'established' | 'related' | 'exploration' }> = [];
  const usedIds = new Set<string>();
  const pickedCats = new Set<DiscoverCategoryId>();
  const catCounts = new Map<DiscoverCategoryId, number>();

  const canPick = (entry: ScoredEntry) =>
    !usedIds.has(entry.candidate.id) && (catCounts.get(entry.candidate.category) || 0) < maxPerCat;

  const isConsecutiveRepeat = (entry: ScoredEntry) => {
    const prev = selected[selected.length - 1];
    return Boolean(prev && prev.entry.candidate.category === entry.candidate.category);
  };

  const pick = (entry: ScoredEntry, slotType: 'established' | 'related' | 'exploration') => {
    selected.push({ entry, slotType });
    usedIds.add(entry.candidate.id);
    pickedCats.add(entry.candidate.category);
    catCounts.set(entry.candidate.category, (catCounts.get(entry.candidate.category) || 0) + 1);
  };

  // MANDATORY FOOD-FIRST RULE (Position 0):
  // The first slide of Especially for You MUST ALWAYS belong to Food & Cafés (street_food or dining)
  // whenever any food candidate exists — regardless of personalization state, time of day, or updates.
  // Match time-of-day suitability:
  //   Morning (6-11 IST): breakfast, tea, bakery, café
  //   Afternoon (11-16 IST): lunch, restaurant, quick meals, dhaba
  //   Evening (16-21 IST): tea, coffee, snacks, street food, momo, café
  //   Night (21-6 IST): dinner, restaurant, biriyani
  const foodTimeAffinity = (entry: ScoredEntry): number => {
    const text = `${entry.candidate.title} ${entry.candidate.subtitle || ''}`.toLowerCase();
    const isMorning = istHour >= 6 && istHour < 11;
    const isAfternoon = istHour >= 11 && istHour < 16;
    const isEvening = istHour >= 16 && istHour < 21;
    if (isMorning && /(breakfast|tea|cha|bakery|bake|cafe|café|coffee|sweet|misti|snack)/.test(text)) return 2;
    if (isAfternoon && /(lunch|restaurant|thali|dhaba|biryani|biriyani|meal|rice|dining)/.test(text)) return 2;
    if (isEvening && /(tea|cha|coffee|cafe|café|snack|momo|roll|street|fast food|bakery|sweet)/.test(text)) return 2;
    if (!isMorning && !isAfternoon && !isEvening && /(dinner|restaurant|biryani|biriyani|dhaba|tandoor|dining)/.test(text)) return 2;
    if (isEvening && entry.candidate.category === 'street_food') return 1;
    if (isMorning && entry.candidate.category === 'street_food') return 1;
    if ((isAfternoon || (!isMorning && !isAfternoon && !isEvening)) && entry.candidate.category === 'dining') return 1;
    return 0;
  };

  const foodPool = scored.filter((e) => FOOD_DISCOVER_CATEGORIES.has(e.candidate.category));
  if (foodPool.length > 0) {
    const sortFood = (a: ScoredEntry, b: ScoredEntry) => {
      const aListing = a.candidate.kind === 'listing' ? 1 : 0;
      const bListing = b.candidate.kind === 'listing' ? 1 : 0;
      if (aListing !== bListing) return bListing - aListing;
      const aTime = foodTimeAffinity(a);
      const bTime = foodTimeAffinity(b);
      if (aTime !== bTime) return bTime - aTime;
      return b.breakdown.total - a.breakdown.total;
    };
    const sortedFood = [...foodPool].sort(sortFood);
    const topFood = sortedFood[0];
    pick(topFood, hasPersonalization ? topFood.slotBucket : 'exploration');
  } else {
    // Even if all food listings were dismissed or absent from scored, inject a genuine Food & Cafés exploration card at Position 0.
    const foodFallback = opts.candidates.find((c) => FOOD_DISCOVER_CATEGORIES.has(c.category));
    if (foodFallback) {
      pick(
        {
          candidate: foodFallback,
          breakdown: {
            interest: 0,
            geo: 0.5,
            context: 0.9,
            quality: 0.6,
            discovery: 0.5,
            popularity: 0.5,
            collaborative: 0,
            penalties: 0,
            total: 0.95
          },
          confidence: 0.62,
          directAffinity: 0,
          freshness: formatFreshness(foodFallback, nowMs),
          slotBucket: 'exploration'
        },
        'exploration'
      );
    }
  }

  // Fallback guard if pool has zero food candidates at all: never put banks_atms on Slide 1.
  if (selected.length === 0) {
    const nonFinancialFirst = scored.find((e) => e.candidate.category !== 'banks_atms' && canPick(e));
    if (nonFinancialFirst) {
      pick(nonFinancialFirst, hasPersonalization ? nonFinancialFirst.slotBucket : 'exploration');
    }
  }

  // Pass 1: Established interests (~65%)
  for (const entry of scored) {
    if (selected.length >= targetEstablished) break;
    if (!canPick(entry) || pickedCats.has(entry.candidate.category) || isConsecutiveRepeat(entry)) continue;
    if (selected.length === 0 && entry.candidate.category === 'banks_atms') continue;
    if (hasPersonalization && entry.slotBucket !== 'established') continue;
    pick(entry, hasPersonalization ? 'established' : 'exploration');
  }

  // Pass 2: Related-category discovery (~25%)
  for (const entry of scored) {
    if (selected.length >= targetEstablished + targetRelated) break;
    if (!canPick(entry) || pickedCats.has(entry.candidate.category) || isConsecutiveRepeat(entry)) continue;
    if (selected.length === 0 && entry.candidate.category === 'banks_atms') continue;
    if (hasPersonalization && entry.slotBucket !== 'related') continue;
    pick(entry, hasPersonalization ? 'related' : 'exploration');
  }

  // Pass 3: Diverse exploration (~10% or fill remaining without fabricating)
  for (const entry of scored) {
    if (selected.length >= maxCards) break;
    if (!canPick(entry) || pickedCats.has(entry.candidate.category) || isConsecutiveRepeat(entry)) continue;
    if (selected.length === 0 && entry.candidate.category === 'banks_atms') continue;
    pick(entry, 'exploration');
  }

  // Pass 4: Fill any remaining slots without repeating consecutive categories where possible
  for (const entry of scored) {
    if (selected.length >= maxCards) break;
    if (!canPick(entry) || isConsecutiveRepeat(entry)) continue;
    if (selected.length === 0 && entry.candidate.category === 'banks_atms') continue;
    pick(entry, entry.slotBucket);
  }

  // Final pass if pool is tiny and consecutive repeat is mathematically unavoidable
  for (const entry of scored) {
    if (selected.length >= maxCards) break;
    if (!canPick(entry)) continue;
    pick(entry, entry.slotBucket);
  }

  const usedHeadlines = [...(opts.profile.recentHeadlines || [])];

  return selected.map(({ entry, slotType }) => {
    const copy = buildMultilingualCopy(entry.candidate, {
      istHour,
      userLocality: opts.userLocality,
      slotType,
      directAffinity: entry.directAffinity,
      matchedRelatedFrom: entry.matchedRelatedFrom,
      distanceText: entry.distanceText,
      hasPersonalization,
      recentHeadlines: usedHeadlines
    });
    usedHeadlines.unshift(language === 'bn' ? copy.headlineBn : language === 'banglish' ? copy.headlineBanglish : copy.headlineEn);

    const isSpecificListing =
      entry.candidate.kind === 'listing' && isValidSpecificListingName(entry.candidate.title);
    const rawListingId = isSpecificListing
      ? String(entry.candidate.routeParams?.id || entry.candidate.id)
      : undefined;
    const validDirectionCoords = hasValidCoords(entry.candidate.lat, entry.candidate.lng)
      ? { lat: Number(entry.candidate.lat), lng: Number(entry.candidate.lng) }
      : undefined;
    const illustrationAssetId = pickDiscoverIllustrationAssetId(entry.candidate, istHour);

    return {
      id: entry.candidate.id,
      candidate: entry.candidate,
      language,
      ...copy,
      slotType,
      isExploration: slotType === 'exploration',
      score: entry.breakdown.total,
      confidence: entry.confidence,
      qualifiesForPush:
        !config.killSwitch &&
        !NON_PROFILED_DISCOVER_CATEGORIES.has(entry.candidate.category) &&
        entry.confidence >= minPushConfidence &&
        entry.breakdown.penalties < 0.25,
      scoreBreakdown: entry.breakdown,
      distanceText: entry.distanceText,
      freshnessLabelEn: entry.freshness.en,
      freshnessLabelBn: entry.freshness.bn,
      freshnessLabelBanglish: entry.freshness.banglish,
      deepLink: buildDeepLink(entry.candidate),
      listingId: rawListingId,
      actualCategory: entry.candidate.subtitle || CATEGORY_LABELS[entry.candidate.category].en,
      hasSpecificListing: isSpecificListing,
      isCategoryFallback: entry.candidate.kind === 'category',
      illustrationAssetId,
      directionCoords: validDirectionCoords
    };
  });
}

export interface NotificationEligibilityInput {
  policy: DiscoverNotificationPolicy;
  userPrefs: DiscoverUserProfile['notificationPrefs'];
  isMinorProfile?: boolean;
  killSwitch?: boolean;
  recommendation: DiscoverRecommendation | null;
  lastSentAtMs?: number;
  sentTodayCount?: number;
  sentThisWeekCount?: number;
  recentSentCategories?: DiscoverCategoryId[];
  nowMs?: number;
}

export function evaluateNotificationEligibility(input: NotificationEligibilityInput): {
  eligible: boolean;
  reason: string;
} {
  const nowMs = input.nowMs ?? Date.now();
  if (input.killSwitch) return { eligible: false, reason: 'kill_switch_active' };
  if (!input.policy.enabled) return { eligible: false, reason: 'global_policy_disabled' };
  if (input.isMinorProfile) return { eligible: false, reason: 'minor_profile_excluded' };
  if (!input.userPrefs.recommendationsEnabled || !input.userPrefs.channels.recommendations) {
    return { eligible: false, reason: 'user_opted_out' };
  }
  if (!input.recommendation) return { eligible: false, reason: 'no_recommendation' };
  if (
    isSensitiveDiscoverToken(input.recommendation.candidate.category) ||
    NON_PROFILED_DISCOVER_CATEGORIES.has(input.recommendation.candidate.category)
  ) {
    return { eligible: false, reason: 'sensitive_category_blocked' };
  }

  const minConf = Math.max(0.4, input.policy.minConfidenceForPush ?? 0.58);
  if (input.recommendation.confidence < minConf) {
    return { eligible: false, reason: 'confidence_below_threshold' };
  }

  const istHour = getIstHour(new Date(nowMs));
  const qStart = input.userPrefs.quietHoursStart ?? input.policy.quietHoursStart ?? 21;
  const qEnd = input.userPrefs.quietHoursEnd ?? input.policy.quietHoursEnd ?? 8;
  if (isWithinQuietHours(istHour, qStart, qEnd)) {
    return { eligible: false, reason: 'quiet_hours' };
  }

  const maxDay = Math.min(input.policy.maxPerDay || 1, input.userPrefs.maxPerDay || 1);
  if ((input.sentTodayCount || 0) >= maxDay) {
    return { eligible: false, reason: 'daily_limit_reached' };
  }

  const maxWeek = Math.min(input.policy.maxPerWeek || 4, input.userPrefs.maxPerWeek || 4);
  if ((input.sentThisWeekCount || 0) >= maxWeek) {
    return { eligible: false, reason: 'weekly_limit_reached' };
  }

  const minGapMs = (input.policy.minIntervalHours || 12) * 3_600_000;
  if (input.lastSentAtMs && nowMs - input.lastSentAtMs < minGapMs) {
    return { eligible: false, reason: 'min_interval_not_elapsed' };
  }

  if (
    Array.isArray(input.recentSentCategories) &&
    input.recentSentCategories.slice(0, 2).includes(input.recommendation.candidate.category)
  ) {
    return { eligible: false, reason: 'recent_category_suppressed' };
  }

  return { eligible: true, reason: 'eligible' };
}
