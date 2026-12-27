export type SearchEntityType =
  | 'service'
  | 'category'
  | 'place'
  | 'shop'
  | 'product'
  | 'restaurant'
  | 'cafe'
  | 'doctor'
  | 'pharmacy'
  | 'hospital'
  | 'worker'
  | 'job'
  | 'rental'
  | 'vehicle'
  | 'animal'
  | 'blood'
  | 'gov_scheme'
  | 'gov_scholarship'
  | 'gov_loan'
  | 'gov_document'
  | 'gov_website'
  | 'news'
  | 'alert'
  | 'bank'
  | 'education'
  | 'transport'
  | 'civic'
  | 'krishi'
  | 'tourism'
  | 'emergency';

export type SearchGroupKey =
  | 'services'
  | 'places'
  | 'businesses'
  | 'jobs'
  | 'healthcare'
  | 'government'
  | 'news';

export type SearchIconKey =
  | 'car'
  | 'wrench'
  | 'bus'
  | 'coffee'
  | 'cake'
  | 'utensils'
  | 'heart'
  | 'stethoscope'
  | 'pill'
  | 'droplet'
  | 'paw'
  | 'home'
  | 'store'
  | 'shopping-bag'
  | 'briefcase'
  | 'landmark'
  | 'graduation-cap'
  | 'file-text'
  | 'globe'
  | 'map-pin'
  | 'navigation'
  | 'package'
  | 'building'
  | 'alert'
  | 'shield'
  | 'newspaper'
  | 'sprout'
  | 'search';

export interface SearchRouteTarget {
  view: string;
  params?: Record<string, any>;
}

export interface UniversalSearchItem {
  id: string;
  title: string;
  titleBn?: string;
  subtitle: string;
  subtitleBn?: string;
  entityType: SearchEntityType;
  group: SearchGroupKey;
  icon: SearchIconKey;
  route: SearchRouteTarget;
  keywords: string[];
  synonyms?: string[];
  bengaliAliases?: string[];
  romanizedAliases?: string[];
  abbreviations?: string[];
  priority?: number; // higher ranks earlier (0-100)
  source: 'registry' | 'firestore' | 'google_places' | 'gov_data' | 'local_landmark' | 'admin' | 'openstreetmap';
  placeId?: string;
  lat?: number;
  lng?: number;
  address?: string;
  area?: string;
  distanceKm?: number;
  isPopularShortcut?: boolean;
  isMapDestination?: boolean;
  autoRouteOnSelect?: boolean;
  badge?: string;
  published?: boolean;
}

export interface SearchMatchRange {
  start: number;
  end: number;
}

export interface ScoredSearchResult {
  item: UniversalSearchItem;
  score: number;
  matchType: 'exact' | 'prefix' | 'word_prefix' | 'substring' | 'alias' | 'fuzzy';
  matchedText?: string;
  highlightRanges: SearchMatchRange[];
}

export interface GroupedSearchResults {
  group: SearchGroupKey;
  label: string;
  labelBn: string;
  items: ScoredSearchResult[];
}

export interface ResolvedSearchIntent {
  rawQuery: string;
  normalizedQuery: string;
  kind:
    | 'route_to_place'
    | 'blood_donor'
    | 'blood_bank'
    | 'vehicle_service'
    | 'rental'
    | 'animal_care'
    | 'dining'
    | 'medical'
    | 'pharmacy'
    | 'government'
    | 'job'
    | 'shop'
    | 'worker'
    | 'transport'
    | 'bank'
    | 'education'
    | 'courier'
    | 'civic'
    | 'news'
    | 'krishi'
    | 'water_haat'
    | 'disaster_alert'
    | 'tourism'
    | 'emergency'
    | 'ambiguous';
  confidence: number;
  target?: SearchRouteTarget;
  extractedEntity?: string;
  extractedArea?: string;
  extractedBloodGroup?: string;
  reason?: string;
}

export interface SearchHistoryEntry {
  id: string;
  query: string;
  selectedTitle?: string;
  selectedEntityType?: SearchEntityType;
  target?: SearchRouteTarget;
  timestamp: string;
}

export interface AdminSynonymRule {
  id: string;
  term: string;
  synonyms: string[];
  bengaliAliases: string[];
  romanizedAliases: string[];
  category?: string;
  enabled: boolean;
}

export interface AdminDestinationOverride {
  id: string;
  query: string;
  title: string;
  subtitle: string;
  view: string;
  params?: Record<string, any>;
  enabled: boolean;
}

export interface AdminSearchConfig {
  synonymRules: AdminSynonymRule[];
  popularShortcutIds: string[];
  disabledEntryIds: string[];
  overrides: AdminDestinationOverride[];
  lastIndexRebuildAt?: string;
  updatedAt?: string;
  updatedBy?: string;
}

export interface UnsuccessfulSearchLog {
  id: string;
  query: string;
  count: number;
  lastSearchedAt: string;
}

export const SEARCH_GROUP_META: Record<SearchGroupKey, { label: string; labelBn: string; order: number }> = {
  services: { label: 'Services', labelBn: 'পরিষেবা', order: 1 },
  places: { label: 'Places', labelBn: 'স্থান ও এলাকা', order: 2 },
  businesses: { label: 'Shops & Businesses', labelBn: 'দোকান ও ব্যবসা', order: 3 },
  healthcare: { label: 'Healthcare', labelBn: 'স্বাস্থ্যসেবা', order: 4 },
  government: { label: 'Government Schemes', labelBn: 'সরকারি প্রকল্প ও সেবা', order: 5 },
  jobs: { label: 'Jobs', labelBn: 'চাকরি', order: 6 },
  news: { label: 'News & Alerts', labelBn: 'খবর ও সতর্কতা', order: 7 }
};

export const ALLOWED_SEARCH_VIEWS = new Set([
  'nearby',
  'workers',
  'worker-detail',
  'medical',
  'doctor-detail',
  'hospital-detail',
  'pharmacy',
  'blood',
  'emergency-blood-finder',
  'jobs',
  'job-detail',
  'vehicle-services',
  'animal-care',
  'rentals',
  'rental-detail',
  'dining-marketplace',
  'restaurant-detail',
  'shop-marketplace',
  'shop-detail',
  'smart-shopping-search',
  'transport',
  'courier',
  'education',
  'government',
  'banks-atms',
  'lost-found',
  'report-problem',
  'alerts',
  'maps-explorer',
  'city-pulse',
  'city-pulse-detail',
  'krishi-connect',
  'emergency',
  'discover'
]);
