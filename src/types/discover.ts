import { ViewType } from './index';

export type DiscoverCategoryId =
  | 'dining'
  | 'street_food'
  | 'vehicle_repair'
  | 'rentals'
  | 'workers'
  | 'pets_aquarium'
  | 'shops'
  | 'banks_atms'
  | 'education'
  | 'jobs'
  | 'government'
  | 'scholarships'
  | 'transport'
  | 'courier'
  | 'krishi'
  | 'lost_found'
  | 'civic_report'
  | 'community'
  | 'events'
  | 'medical';

export const ALL_DISCOVER_CATEGORIES: DiscoverCategoryId[] = [
  'dining',
  'street_food',
  'vehicle_repair',
  'rentals',
  'workers',
  'pets_aquarium',
  'shops',
  'banks_atms',
  'education',
  'jobs',
  'government',
  'scholarships',
  'transport',
  'courier',
  'krishi',
  'lost_found',
  'civic_report',
  'community',
  'events',
  'medical'
];

/** Categories that are always shown strictly contextually (never profiled, never pushed). */
export const NON_PROFILED_DISCOVER_CATEGORIES = new Set<DiscoverCategoryId>(['medical']);

export const FOOD_DISCOVER_CATEGORIES = new Set<DiscoverCategoryId>(['street_food', 'dining']);

export function isFoodDiscoverCategory(category?: string | null): boolean {
  return Boolean(category && FOOD_DISCOVER_CATEGORIES.has(category as DiscoverCategoryId));
}

export type DiscoverLanguage = 'en' | 'bn' | 'banglish';
export type DiscoverLanguagePreference = 'app' | DiscoverLanguage;

export type DiscoverSignalType =
  | 'category_open'
  | 'search_category'
  | 'search_select'
  | 'listing_view'
  | 'active_dwell'
  | 'save'
  | 'favorite'
  | 'impression'
  | 'click'
  | 'dismiss'
  | 'not_interested';

/** Strictly excluded from behavioral profiling, ranking, and AI copy generation. */
export const SENSITIVE_EXCLUSION_TOKENS = new Set([
  'sos',
  'safety-sos',
  'sexual-violence-support',
  'emergency',
  'blood',
  'blood-request',
  'blood-donors',
  'emergency-blood-finder',
  'donor-details',
  'donor-settings',
  'create-blood-request',
  'medical',
  'doctor',
  'doctor-detail',
  'hospital',
  'hospital-detail',
  'pharmacy',
  'healthcare',
  'clinic',
  'diagnostic',
  'ambulance',
  'police',
  'mental',
  'pregnancy',
  'bpl',
  'poverty',
  'hardship',
  'ration-card-bpl',
  'caste',
  'religion',
  'disability',
  'minor',
  'debt',
  'insolvency',
  'welfare-eligibility'
]);

export interface DiscoverWeights {
  interest: number;
  geo: number;
  context: number;
  quality: number;
  discovery: number;
  popularity: number;
}

export interface DiscoverNotificationPolicy {
  enabled: boolean;
  maxPerDay: number;
  maxPerWeek: number;
  minIntervalHours: number;
  quietHoursStart: number; // IST 0..23 (default 21 = 9 PM)
  quietHoursEnd: number;   // IST 0..23 (default 8 = 8 AM)
  minConfidenceForPush: number; // 0..1 (default 0.58)
}

export interface DiscoverChannelPreferences {
  emergencySafety: boolean;
  bloodRequests: boolean;
  cityPulse: boolean;
  governmentSchemes: boolean;
  recommendations: boolean;
  accountTransactional: boolean;
}

export interface DiscoverUserNotificationPrefs {
  recommendationsEnabled: boolean;
  maxPerDay: number;
  maxPerWeek: number;
  quietHoursStart: number;
  quietHoursEnd: number;
  channels: DiscoverChannelPreferences;
}

export const DEFAULT_CHANNEL_PREFERENCES: DiscoverChannelPreferences = {
  emergencySafety: true,
  bloodRequests: true,
  cityPulse: true,
  governmentSchemes: true,
  recommendations: false, // Explicit opt-in required for recommendation push notifications.
  accountTransactional: true
};

export const DEFAULT_USER_NOTIFICATION_PREFS: DiscoverUserNotificationPrefs = {
  recommendationsEnabled: false,
  maxPerDay: 1,
  maxPerWeek: 4,
  quietHoursStart: 21,
  quietHoursEnd: 8,
  channels: { ...DEFAULT_CHANNEL_PREFERENCES }
};

export interface DiscoverApprovedSources {
  listings: boolean;
  verifiedDirectories: boolean;
  govAndScholarships: boolean;
}

export interface DiscoverSafetyRules {
  blockDiscountClaims: boolean;
  blockSensitiveTopics: boolean;
  blockExternalUrls: boolean;
  maxNotificationChars: number;
}

export interface DiscoverConfig {
  enabled: boolean;
  killSwitch: boolean; // Emergency kill switch for personalized recommendations & push delivery.
  geminiCopyEnabled: boolean;
  weights: DiscoverWeights;
  establishedRatio: number; // default 0.65
  relatedRatio: number;     // default 0.25
  explorationRatio: number; // default 0.10
  minBanditFeedbackSamples: number; // default 40
  minCollaborativeCohortSize: number; // default 5
  enabledCategories: DiscoverCategoryId[];
  categoryRelationships: Record<DiscoverCategoryId, DiscoverCategoryId[]>;
  rotationIntervalSec: number; // 7..10 seconds
  maxCards: number; // 3..10
  maxPerCategory: number; // 1..3
  refreshDebounceMs: number;
  defaultLanguage: DiscoverLanguage;
  approvedIllustrations: Partial<Record<DiscoverCategoryId, string>>;
  notificationPolicy: DiscoverNotificationPolicy;
  approvedSources: DiscoverApprovedSources;
  safetyRules: DiscoverSafetyRules;
  updatedAt: string;
}

export interface DiscoverCategoryAffinity {
  score: number;
  count: number;
  lastAt: number;
  dwellSec: number;
  positiveEvents: number;
  negativeEvents: number;
}

export interface DiscoverDismissedEntry {
  id: string;
  category?: DiscoverCategoryId;
  reason?: 'dismiss' | 'not_interested';
  at: number;
}

export interface DiscoverEventEntry {
  cat: DiscoverCategoryId;
  sig: DiscoverSignalType;
  at: number;
}

export interface DiscoverUserProfile {
  personalizationEnabled: boolean;
  isMinorProfile?: boolean; // Known minors receive non-personalized contextual discovery only.
  languagePreference: DiscoverLanguagePreference;
  categoryScores: Partial<Record<DiscoverCategoryId, DiscoverCategoryAffinity>>;
  dismissedIds: DiscoverDismissedEntry[];
  dismissedCategories: Partial<Record<DiscoverCategoryId, number>>;
  recentImpressions: Record<string, { count: number; lastAt: number }>;
  recentHeadlines: string[]; // Used to avoid repetitive generated/template headlines.
  eventHistory: DiscoverEventEntry[]; // Bounded & retention-pruned (90 days max).
  savedEntityIds: string[];
  notificationPrefs: DiscoverUserNotificationPrefs;
  updatedAt: number;
}

export interface DiscoverCandidate {
  id: string;
  category: DiscoverCategoryId;
  kind: 'listing' | 'category';
  title: string;
  titleBn?: string;
  subtitle?: string;
  subtitleBn?: string;
  locality?: string;
  lat?: number;
  lng?: number;
  distanceKm?: number;
  rating?: number;
  updatedAt?: string;
  expiresAt?: string;
  status?: string;
  sourceLabel?: string;
  verifiedFresh?: boolean;
  isOpenNow?: boolean; // Only true when verified opening-hour data supports it.
  openingHoursKnown?: boolean;
  route: ViewType;
  routeParams?: Record<string, any>;
  popularityCount?: number;
  tags?: string[];
  illustrationUrl?: string;
  /** True only when illustrationUrl is an authentic photo from a real business/listing record. */
  isRealListingPhoto?: boolean;
  /** Verified opening hours summary from the actual listing record, if available. */
  hoursText?: string;
}

export interface DiscoverScoreBreakdown {
  interest: number;
  geo: number;
  context: number;
  quality: number;
  discovery: number;
  popularity: number;
  collaborative: number;
  penalties: number;
  total: number;
}

export interface DiscoverRecommendationCopy {
  candidateId: string;
  language: DiscoverLanguage;
  headline: string;
  shortDescription: string;
  notificationTitle: string;
  notificationBody: string;
  actionLabel: string;
  reason: string;
  source: 'local_template' | 'gemini';
}

export type DiscoverTimeBucket = 'morning' | 'afternoon' | 'evening' | 'night';

export interface DiscoverBannerImageAsset {
  imageId: string;
  contentHash: string;
  category: DiscoverCategoryId;
  timeBucket: DiscoverTimeBucket;
  prompt: string;
  createdAt: string;
  batchId: string;
  storageUrl: string;
  mimeType: string;
  isAiGenerated: boolean;
  usageCount: number;
  lastUsedAt?: string;
}

export interface DiscoverBannerBatch {
  batchId: string;
  timeBucket: DiscoverTimeBucket;
  createdAt: string;
  expiresAt: string;
  status: 'active' | 'empty' | 'billing_required' | 'disabled';
  images: Partial<Record<DiscoverCategoryId, DiscoverBannerImageAsset>>;
}

export interface DiscoverImageGenStatus {
  status: 'ready' | 'billing_required' | 'disabled' | 'quota_limited' | 'error';
  model: string;
  enabledByConfig: boolean;
  hasApiKey: boolean;
  storageBucketConfigured: boolean;
  dailyGenerated: number;
  dailyLimit: number;
  lastBatchId?: string;
  lastError?: string;
  message: string;
}

export interface DiscoverRecommendation {
  id: string;
  candidate: DiscoverCandidate;
  language: DiscoverLanguage;
  placeName?: string;
  placeNameBn?: string;
  headlineEn: string;
  headlineBn: string;
  headlineBanglish: string;
  descriptionEn: string;
  descriptionBn: string;
  descriptionBanglish: string;
  notificationTitleEn: string;
  notificationTitleBn: string;
  notificationTitleBanglish: string;
  notificationBodyEn: string;
  notificationBodyBn: string;
  notificationBodyBanglish: string;
  reasonEn: string;
  reasonBn: string;
  reasonBanglish: string;
  ctaEn: string;
  ctaBn: string;
  ctaBanglish: string;
  slotType: 'established' | 'related' | 'exploration';
  isExploration: boolean;
  score: number;
  confidence: number; // 0..1 calibrated confidence score
  qualifiesForPush: boolean;
  scoreBreakdown: DiscoverScoreBreakdown;
  distanceText?: string;
  freshnessLabelEn?: string;
  freshnessLabelBn?: string;
  freshnessLabelBanglish?: string;
  deepLink: string;
  /** Explicit recommendation data contract metadata */
  listingId?: string;
  actualCategory: string;
  hasSpecificListing: boolean;
  isCategoryFallback: boolean;
  illustrationAssetId: string;
  directionCoords?: { lat: number; lng: number };
}

export interface DiscoverCategoryAggregateMetrics {
  impressions: number;
  clicks: number;
  dismissals: number;
  notInterested: number;
  notificationsSent: number;
  notificationsOpened: number;
  deliveryFailures: number;
  errors: number;
}

export type DiscoverMetricsMap = Partial<Record<DiscoverCategoryId, DiscoverCategoryAggregateMetrics>>;

/** Privacy-preserving aggregate co-occurrence counts (minimum cohort enforced before use). */
export type DiscoverCoOccurrenceMap = Partial<Record<DiscoverCategoryId, Partial<Record<DiscoverCategoryId, number>>>>;

export interface DiscoverSystemHealth {
  geminiStatus: 'available' | 'quota_limited' | 'disabled' | 'fallback_only';
  fallbackCount: number;
  geminiGeneratedCount: number;
  lastGeminiError?: string;
  pushConfigured: boolean;
  storageMode: 'firestore' | 'memory';
  lastEvaluatorRunAt?: string;
}

/** Smart Discover 2.0 default hybrid ranking weights (sum = 1.0). */
export const DEFAULT_DISCOVER_WEIGHTS: DiscoverWeights = {
  interest: 0.30,   // Behavioural relevance: 30%
  geo: 0.25,        // Geographic relevance: 25%
  context: 0.15,    // Context & IST time relevance: 15%
  quality: 0.15,    // Listing freshness & quality: 15%
  discovery: 0.10,  // Discovery & diversity: 10%
  popularity: 0.05  // Genuine aggregate popularity: 5%
};

export const DEFAULT_NOTIFICATION_POLICY: DiscoverNotificationPolicy = {
  enabled: true,
  maxPerDay: 1,
  maxPerWeek: 4,
  minIntervalHours: 12,
  quietHoursStart: 21,
  quietHoursEnd: 8,
  minConfidenceForPush: 0.58
};

export const DEFAULT_CATEGORY_RELATIONSHIPS: Record<DiscoverCategoryId, DiscoverCategoryId[]> = {
  dining: ['street_food', 'shops', 'transport'],
  street_food: ['dining', 'shops', 'banks_atms'],
  vehicle_repair: ['rentals', 'shops', 'transport'],
  rentals: ['vehicle_repair', 'transport', 'jobs'],
  pets_aquarium: ['shops', 'workers', 'dining'],
  workers: ['shops', 'rentals', 'jobs'],
  jobs: ['education', 'scholarships', 'government'],
  education: ['scholarships', 'jobs', 'government'],
  government: ['scholarships', 'education', 'banks_atms'],
  scholarships: ['education', 'government', 'jobs'],
  banks_atms: ['government', 'shops', 'dining'],
  shops: ['dining', 'street_food', 'courier'],
  transport: ['rentals', 'courier', 'vehicle_repair'],
  courier: ['transport', 'shops', 'banks_atms'],
  krishi: ['shops', 'transport', 'government'],
  lost_found: ['community', 'civic_report', 'transport'],
  civic_report: ['community', 'lost_found', 'government'],
  community: ['events', 'lost_found', 'civic_report'],
  events: ['community', 'dining', 'street_food'],
  medical: []
};

export const DEFAULT_DISCOVER_CONFIG: DiscoverConfig = {
  enabled: true,
  killSwitch: false,
  geminiCopyEnabled: false,
  weights: { ...DEFAULT_DISCOVER_WEIGHTS },
  establishedRatio: 0.65,
  relatedRatio: 0.25,
  explorationRatio: 0.10,
  minBanditFeedbackSamples: 40,
  minCollaborativeCohortSize: 5,
  enabledCategories: [...ALL_DISCOVER_CATEGORIES],
  categoryRelationships: { ...DEFAULT_CATEGORY_RELATIONSHIPS },
  rotationIntervalSec: 9,
  maxCards: 6,
  maxPerCategory: 2,
  refreshDebounceMs: 1200,
  defaultLanguage: 'en',
  approvedIllustrations: {},
  notificationPolicy: { ...DEFAULT_NOTIFICATION_POLICY },
  approvedSources: {
    listings: true,
    verifiedDirectories: true,
    govAndScholarships: true
  },
  safetyRules: {
    blockDiscountClaims: true,
    blockSensitiveTopics: true,
    blockExternalUrls: true,
    maxNotificationChars: 140
  },
  updatedAt: new Date(0).toISOString()
};

export const CATEGORY_LABELS: Record<
  DiscoverCategoryId,
  {
    en: string;
    bn: string;
    banglish: string;
    ctaEn: string;
    ctaBn: string;
    ctaBanglish: string;
    route: ViewType;
    routeParams?: Record<string, any>;
    deepLinkPath: string;
  }
> = {
  dining: {
    en: 'Cafés & Dining',
    bn: 'ক্যাফে ও রেস্তোরাঁ',
    banglish: 'Cafe o Restaurant',
    ctaEn: 'Explore Food',
    ctaBn: 'খাবার দেখুন',
    ctaBanglish: 'Khabar dekho',
    route: 'dining-marketplace',
    deepLinkPath: '/dining-marketplace'
  },
  street_food: {
    en: 'Street Food & Cafés',
    bn: 'স্ট্রিট ফুড ও ক্যাফে',
    banglish: 'Street Food o Cafe',
    ctaEn: 'Explore Food',
    ctaBn: 'খাবার দেখুন',
    ctaBanglish: 'Khabar dekho',
    route: 'dining-marketplace',
    routeParams: { category: 'Street Food' },
    deepLinkPath: '/dining-marketplace?category=Street%20Food'
  },
  vehicle_repair: {
    en: 'Mechanics & Vehicle Repair',
    bn: 'মেকানিক ও গ্যারেজ',
    banglish: 'Mechanic o Garage',
    ctaEn: 'Find Mechanic',
    ctaBn: 'মেকানিক খুঁজুন',
    ctaBanglish: 'Mechanic khojo',
    route: 'vehicle-services',
    deepLinkPath: '/vehicle-services'
  },
  rentals: {
    en: 'Vehicle & Room Rentals',
    bn: 'যানবাহন ও রুম ভাড়া',
    banglish: 'Gari o Room Bhara',
    ctaEn: 'Find a Ride',
    ctaBn: 'ভাড়া দেখুন',
    ctaBanglish: 'Bhara dekho',
    route: 'rentals',
    deepLinkPath: '/rentals'
  },
  workers: {
    en: 'Home Workers & Technicians',
    bn: 'কর্মী ও টেকনিশিয়ান',
    banglish: 'Worker o Service',
    ctaEn: 'Find Workers',
    ctaBn: 'কর্মী খুঁজুন',
    ctaBanglish: 'Worker khojo',
    route: 'workers',
    deepLinkPath: '/workers'
  },
  pets_aquarium: {
    en: 'Pet Shops & Aquarium Care',
    bn: 'পেট শপ ও পোষ্য সেবা',
    banglish: 'Pet Shop o Care',
    ctaEn: 'Explore Pet Shops',
    ctaBn: 'পেট শপ দেখুন',
    ctaBanglish: 'Pet shop dekho',
    route: 'animal-care',
    deepLinkPath: '/animal-care'
  },
  shops: {
    en: 'Local Neighbourhood Shops',
    bn: 'স্থানীয় দোকান ও বাজার',
    banglish: 'Local Dokan o Bazar',
    ctaEn: 'Discover Nearby',
    ctaBn: 'দোকান দেখুন',
    ctaBanglish: 'Dokan dekho',
    route: 'shop-marketplace',
    deepLinkPath: '/shop-marketplace'
  },
  banks_atms: {
    en: 'Banks & ATMs',
    bn: 'ব্যাংক ও এটিএম',
    banglish: 'Bank o ATM',
    ctaEn: 'Locate ATMs',
    ctaBn: 'এটিএম খুঁজুন',
    ctaBanglish: 'ATM khojo',
    route: 'banks-atms',
    deepLinkPath: '/banks-atms'
  },
  education: {
    en: 'Schools & Coaching',
    bn: 'শিক্ষা ও কোচিং',
    banglish: 'Shiksha o Coaching',
    ctaEn: 'View Details',
    ctaBn: 'বিস্তারিত দেখুন',
    ctaBanglish: 'Dekhe nao',
    route: 'education',
    deepLinkPath: '/education'
  },
  jobs: {
    en: 'Local Jobs & Careers',
    bn: 'স্থানীয় চাকরির সুযোগ',
    banglish: 'Local Chakri',
    ctaEn: 'View Opportunities',
    ctaBn: 'সুযোগ দেখুন',
    ctaBanglish: 'Chakri dekho',
    route: 'jobs',
    deepLinkPath: '/jobs'
  },
  government: {
    en: 'Government Services',
    bn: 'সরকারি পরিষেবা',
    banglish: 'Sorkari Porisheba',
    ctaEn: 'View Details',
    ctaBn: 'বিস্তারিত দেখুন',
    ctaBanglish: 'Service dekho',
    route: 'government',
    deepLinkPath: '/government'
  },
  scholarships: {
    en: 'Scholarships & Student Loans',
    bn: 'বৃত্তি ও শিক্ষা ঋণ',
    banglish: 'Scholarship o Loan',
    ctaEn: 'View Opportunities',
    ctaBn: 'বৃত্তি দেখুন',
    ctaBanglish: 'Scheme dekho',
    route: 'government',
    routeParams: { category: 'Scholarships' },
    deepLinkPath: '/government?category=Scholarships'
  },
  transport: {
    en: 'City Transport & Routes',
    bn: 'শহরের যাতায়াত ও রুট',
    banglish: 'Jatayat o Transport',
    ctaEn: 'Check Routes',
    ctaBn: 'রুট দেখুন',
    ctaBanglish: 'Route dekho',
    route: 'transport',
    deepLinkPath: '/transport'
  },
  courier: {
    en: 'Courier & Parcel Hubs',
    bn: 'কুরিয়ার ও পার্সেল',
    banglish: 'Courier Service',
    ctaEn: 'Discover Nearby',
    ctaBn: 'কুরিয়ার দেখুন',
    ctaBanglish: 'Courier dekho',
    route: 'courier',
    deepLinkPath: '/courier'
  },
  krishi: {
    en: 'Krishi & Market Rates',
    bn: 'কৃষি ও বাজারদর',
    banglish: 'Krishi o Bajar Dor',
    ctaEn: 'Check Rates',
    ctaBn: 'বাজারদর দেখুন',
    ctaBanglish: 'Bajar dor dekho',
    route: 'krishi-connect',
    deepLinkPath: '/krishi-connect'
  },
  lost_found: {
    en: 'Lost & Found',
    bn: 'হারানো ও প্রাপ্তি',
    banglish: 'Lost & Found',
    ctaEn: 'Open Board',
    ctaBn: 'বোর্ড দেখুন',
    ctaBanglish: 'Board dekho',
    route: 'lost-found',
    deepLinkPath: '/lost-found'
  },
  civic_report: {
    en: 'Civic Reporting',
    bn: 'নাগরিক সমস্যা জানান',
    banglish: 'Civic Report',
    ctaEn: 'Report Issue',
    ctaBn: 'সমস্যা জানান',
    ctaBanglish: 'Report koro',
    route: 'report-problem',
    deepLinkPath: '/report-problem'
  },
  community: {
    en: 'JPG Connect',
    bn: 'জলপাইগুড়ি কমিউনিটি',
    banglish: 'JPG Community',
    ctaEn: 'Join Discussion',
    ctaBn: 'আলোচনা দেখুন',
    ctaBanglish: 'Adda dekho',
    route: 'connect',
    deepLinkPath: '/connect'
  },
  events: {
    en: 'City Events & Updates',
    bn: 'শহরের অনুষ্ঠান ও খবর',
    banglish: 'Local Events',
    ctaEn: 'View Updates',
    ctaBn: 'আপডেট দেখুন',
    ctaBanglish: 'Event dekho',
    route: 'city-pulse',
    deepLinkPath: '/city-pulse'
  },
  medical: {
    en: 'Healthcare & Pharmacy',
    bn: 'স্বাস্থ্য ও ফার্মেসি',
    banglish: 'Health & Pharmacy',
    ctaEn: 'Open Health',
    ctaBn: 'স্বাস্থ্য দেখুন',
    ctaBanglish: 'Health dekho',
    route: 'medical',
    deepLinkPath: '/medical'
  }
};

export const ANDROID_NOTIFICATION_CHANNELS = [
  {
    id: 'myjpg_emergency_safety',
    name: 'Emergency and Safety',
    description: 'Urgent safety alerts and emergency citizen advisories.'
  },
  {
    id: 'myjpg_blood_requests',
    name: 'Blood Requests',
    description: 'Verified urgent blood donor requests around Jalpaiguri.'
  },
  {
    id: 'myjpg_city_pulse',
    name: 'City Pulse Updates',
    description: 'Local civic news, traffic, weather, and public notices.'
  },
  {
    id: 'myjpg_government_schemes',
    name: 'Government Scheme Updates',
    description: 'Verified schemes, scholarships, and public service updates.'
  },
  {
    id: 'myjpg_recommendations',
    name: 'Personalized Recommendations',
    description: 'Helpful nearby places and MYJPG discoveries (normal priority).'
  },
  {
    id: 'myjpg_account_transactional',
    name: 'Account and Transactional Updates',
    description: 'Account activity, saved listing updates, and confirmations.'
  }
] as const;
