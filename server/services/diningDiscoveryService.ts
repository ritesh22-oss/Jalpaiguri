import { hasProviderFoodType } from '../../src/utils/foodIdentity';
import { readableAddress } from '../../src/utils/placeAddress';
import { FieldValue } from 'firebase-admin/firestore';
import { apiKeyService } from '../apiKeyService';
import { adminServices, isFirestorePermissionError } from '../firebaseAdmin';
import {
  JALPAIGURI_DISCOVERY_CENTERS,
  classifyDiningCategories,
  priceLevelToNumber,
  formatPriceLevel
} from '../../src/utils/diningCategories';

let db: any = null;
try {
  db = adminServices().db;
} catch (err) {
  console.warn('[DiningDiscovery] Firebase Admin DB unavailable:', (err as any)?.message || err);
}

export interface DiscoveredFoodBusiness {
  id: string;
  placeId: string;
  name: string;
  category: string;
  categories: string[];
  cuisineTypes: string[];
  description: string;
  locality: string;
  address: string;
  pincode: string;
  lat: number;
  lng: number;
  phone?: string;
  website?: string;
  googleMapsUri?: string;
  rating: number;
  reviewCount: number;
  isOpen?: boolean;
  openingHours?: {
    open: string;
    close: string;
    weekdayDescriptions?: string[];
  };
  priceLevel?: number;
  priceRangeText?: string;
  facilities?: {
    dineIn?: boolean;
    takeaway?: boolean;
    delivery?: boolean;
    outdoorSeating?: boolean;
    vegOptions?: boolean;
  };
  photoUrl?: string;
  photoRef?: string;
  source: 'google_places' | 'gemini_search';
  sourceAttribution: string;
  verificationStatus: 'verified' | 'needs_review';
  lastVerifiedAt: string;
  updatedAt: string;
  createdAt: string;
  types?: string[];
  primaryType?: string;
  businessStatus?: string;
}

export interface DiningDiscoverySyncState {
  lastRefreshedAt: string | null;
  lastAttemptAt?: string | null;
  totalBusinesses: number;
  sourcesUsed: string[];
  failedRequests: number;
  lastError?: string | null;
  isRefreshing: boolean;
  note: string;
}

const CACHE_TTL_MS = 6 * 60 * 60 * 1000; // 6 hours
const CACHE_DOC_ID = 'jalpaiguri_food_v1';

// Targeted discovery queries to ensure named & specialty Jalpaiguri establishments are checked
const TARGET_TEXT_QUERIES = [
  'Golden Tulip Jalpaiguri',
  'Golden Valley Jalpaiguri',
  'Ranjit Hotel Jalpaiguri',
  'Mio Amore Jalpaiguri',
  'sweet shop mishti bhandar Jalpaiguri',
  'bakery cake shop Jalpaiguri',
  'dhaba Jalpaiguri',
  'momo chinese restaurant Jalpaiguri',
  'biryani roll center Jalpaiguri',
  'tea stall snacks Jalpaiguri',
  'street food Jalpaiguri',
  'ice cream dessert Jalpaiguri',
  'cafe coffee shop Jalpaiguri',
  'family restaurant Jalpaiguri'
];

const NEARBY_TYPE_BATCHES: string[][] = [
  ['restaurant', 'indian_restaurant', 'family_restaurant'],
  ['cafe', 'coffee_shop', 'tea_house'],
  ['bakery', 'dessert_shop', 'ice_cream_shop'],
  ['fast_food_restaurant', 'chinese_restaurant', 'meal_takeaway']
];

const FIELD_MASK = [
  'places.id',
  'places.displayName',
  'places.formattedAddress',
  'places.shortFormattedAddress',
  'places.location',
  'places.primaryType',
  'places.businessStatus',
  'places.primaryTypeDisplayName',
  'places.types',
  'places.rating',
  'places.userRatingCount',
  'places.googleMapsUri',
  'places.currentOpeningHours',
  'places.regularOpeningHours',
  'places.priceLevel',
  'places.websiteUri',
  'places.nationalPhoneNumber',
  'places.dineIn',
  'places.takeout',
  'places.delivery',
  'places.outdoorSeating',
  'places.servesVegetarianFood',
  'places.photos'
].join(',');

function extractLocality(address: string, fallback: string): string {
  const known = [
    'Kadamtala',
    'Dinbazar',
    'Merchant Road',
    'DBC Road',
    'Nutan Para',
    'Rajbari Para',
    'Station Road',
    'Raikatpara',
    'Mohitnagar',
    'Hospital Para',
    'College Para',
    'Shanti Para',
    'Sadar',
    'Bowbazar',
    'Hakim Para',
    'Ashram Para',
    'Pandapara',
    'Goshala More',
    'Babupara',
    'Subhash Pally',
    'Kamarpara',
    'Naya Basti',
    'Silpasamiti Para'
  ];
  const lower = (address || '').toLowerCase();
  for (const loc of known) {
    if (lower.includes(loc.toLowerCase())) return loc;
  }
  const firstSegment = (address || '').split(',')[0]?.trim();
  if (firstSegment && firstSegment.length <= 36) return firstSegment;
  return fallback || 'Jalpaiguri';
}

function isInsideJalpaiguriArea(lat: number, lng: number): boolean {
  // Generous municipal + outskirts bounding box around Jalpaiguri town & Mohitnagar
  return lat >= 26.44 && lat <= 26.60 && lng >= 88.63 && lng <= 88.80;
}

function parseOpenClose(weekdayDescriptions?: string[]): { open: string; close: string } | null {
  if (!Array.isArray(weekdayDescriptions) || weekdayDescriptions.length === 0) return null;
  const sample = weekdayDescriptions.find((d) => /\d/.test(d)) || weekdayDescriptions[0];
  const parts = sample.split(':');
  if (parts.length < 2) return null;
  const hours = parts.slice(1).join(':').trim();
  if (hours.toLowerCase().includes('24 hours')) {
    return { open: '12:00 AM', close: '11:59 PM' };
  }
  const range = hours.split(/[–-]/).map((s) => s.trim());
  if (range.length >= 2) {
    return { open: range[0], close: range[1] };
  }
  return null;
}

function normalizePlace(raw: any, fallbackLocality: string, nowIso: string): DiscoveredFoodBusiness | null {
  const lat = raw?.location?.latitude;
  const lng = raw?.location?.longitude;
  const name = String(raw?.displayName?.text || '').trim();
  const placeId = String(raw?.id || '').trim();
  if (!placeId || !name || typeof lat !== 'number' || typeof lng !== 'number') return null;
  if (!isInsideJalpaiguriArea(lat, lng)) return null;
  if (!hasProviderFoodType(raw?.primaryType, Array.isArray(raw?.types) ? raw.types : []) || raw?.businessStatus === "CLOSED_PERMANENTLY") return null;

  const address = readableAddress(raw?.formattedAddress) || readableAddress(raw?.shortFormattedAddress) || 'Jalpaiguri';
  const locality = extractLocality(readableAddress(raw?.shortFormattedAddress) || address, 'Jalpaiguri');
  const categories = classifyDiningCategories({
    name,
    primaryType: raw?.primaryType,
    types: raw?.types,
    cuisineTypes: raw?.primaryTypeDisplayName?.text ? [raw.primaryTypeDisplayName.text] : []
  });

  const pinMatch = address.match(/\b735\d{3}\b/);
  const priceLevelNum = priceLevelToNumber(raw?.priceLevel);
  const weekdayDescriptions: string[] | undefined =
    raw?.regularOpeningHours?.weekdayDescriptions || raw?.currentOpeningHours?.weekdayDescriptions;
  const parsedHours = parseOpenClose(weekdayDescriptions);
  const photoName = raw?.photos?.[0]?.name;

  const facilities: DiscoveredFoodBusiness['facilities'] = {};
  if (typeof raw?.dineIn === 'boolean') facilities.dineIn = raw.dineIn;
  if (typeof raw?.takeout === 'boolean') facilities.takeaway = raw.takeout;
  if (typeof raw?.delivery === 'boolean') facilities.delivery = raw.delivery;
  if (typeof raw?.outdoorSeating === 'boolean') facilities.outdoorSeating = raw.outdoorSeating;
  if (typeof raw?.servesVegetarianFood === 'boolean') facilities.vegOptions = raw.servesVegetarianFood;

  return {
    id: `gp_${placeId}`,
    placeId,
    name,
    category: categories[0] || 'Restaurants',
    categories,
    cuisineTypes: raw?.primaryTypeDisplayName?.text ? [raw.primaryTypeDisplayName.text] : [],
    description: `${raw?.primaryTypeDisplayName?.text || categories[0]} in ${locality}, Jalpaiguri.`,
    locality,
    address,
    pincode: pinMatch ? pinMatch[0] : '735101',
    lat,
    lng,
    phone: raw?.nationalPhoneNumber || undefined,
    website: raw?.websiteUri || undefined,
    googleMapsUri: raw?.googleMapsUri || undefined,
    rating: typeof raw?.rating === 'number' ? raw.rating : 0,
    reviewCount: typeof raw?.userRatingCount === 'number' ? raw.userRatingCount : 0,
    isOpen:
      typeof raw?.currentOpeningHours?.openNow === 'boolean'
        ? raw.currentOpeningHours.openNow
        : undefined,
    openingHours: parsedHours
      ? { open: parsedHours.open, close: parsedHours.close, weekdayDescriptions }
      : weekdayDescriptions
      ? { open: '', close: '', weekdayDescriptions }
      : undefined,
    priceLevel: priceLevelNum,
    priceRangeText: formatPriceLevel(priceLevelNum) || undefined,
    facilities: Object.keys(facilities).length > 0 ? facilities : undefined,
    photoUrl: undefined,
    photoRef: photoName || undefined,
    source: 'google_places',
    sourceAttribution: 'Google Places API (New)',
    verificationStatus: 'verified',
    lastVerifiedAt: nowIso,
    updatedAt: nowIso,
    createdAt: nowIso,
    primaryType: raw?.primaryType,
    businessStatus: raw?.businessStatus,
    types: Array.isArray(raw?.types) ? raw.types : []
  };
}

class DiningDiscoveryService {
  private memoryCache: DiscoveredFoodBusiness[] = [];
  private syncState: DiningDiscoverySyncState = {
    lastRefreshedAt: null,
    totalBusinesses: 0,
    sourcesUsed: [],
    failedRequests: 0,
    lastError: null,
    isRefreshing: false,
    note: 'Covers online-discoverable businesses within Jalpaiguri municipal service area; add missing local stalls anytime.'
  };
  private refreshPromise: Promise<{ businesses: DiscoveredFoodBusiness[]; syncState: DiningDiscoverySyncState }> | null = null;
  private schedulerTimer: NodeJS.Timeout | null = null;
  private firestoreAvailable = Boolean(db);
  private lastAttemptAtMs = 0;

  public getSyncState(): DiningDiscoverySyncState {
    return { ...this.syncState };
  }

  public isCacheStale(): boolean {
    if (this.syncState.lastError && Date.now() - this.lastAttemptAtMs < 5 * 60 * 1000) return false;
    if (!this.syncState.lastRefreshedAt || this.memoryCache.length === 0) return true;
    return Date.now() - new Date(this.syncState.lastRefreshedAt).getTime() > CACHE_TTL_MS;
  }

  public async loadFromFirestore(): Promise<void> {
    if (!db || !this.firestoreAvailable) return;
    try {
      const snap = await db.collection('dining_discovery_cache').doc(CACHE_DOC_ID).get();
      if (snap.exists) {
        const data = snap.data();
        if (Array.isArray(data?.businesses) && data.businesses.length > 0) {
          const allowedCachedBusinesses = data.businesses.filter((business: DiscoveredFoodBusiness) => business?.source !== 'google_places');
          this.memoryCache = allowedCachedBusinesses;
          this.syncState = {
            ...this.syncState,
            lastRefreshedAt: data.lastRefreshedAt || null,
            totalBusinesses: allowedCachedBusinesses.length,
            sourcesUsed: Array.isArray(data.sourcesUsed) ? data.sourcesUsed : ['Google Places API (New)'],
            failedRequests: Number(data.failedRequests || 0),
            isRefreshing: false
          };
        }
      }
      const stateSnap = await db.collection('dining_sync_state').doc('latest').get();
      if (stateSnap.exists) {
        const state = stateSnap.data() || {};
        this.syncState = { ...this.syncState, ...state, isRefreshing: false };
        const lastAttemptAt = Date.parse(String(state.lastAttemptAt || ''));
        if (Number.isFinite(lastAttemptAt)) this.lastAttemptAtMs = lastAttemptAt;
      }
    } catch (err) {
      if (isFirestorePermissionError(err)) {
        this.firestoreAvailable = false;
        console.info('[DiningDiscovery] Firestore Admin cache unavailable; using in-memory cache.');
      } else {
        console.warn('[DiningDiscovery] Failed to load Firestore cache:', (err as any)?.message || err);
      }
    }
  }

  public async getCachedBusinesses(): Promise<{
    businesses: DiscoveredFoodBusiness[];
    syncState: DiningDiscoverySyncState;
  }> {
    if (this.memoryCache.length === 0) {
      await this.loadFromFirestore();
    }
    const ownerListings = await this.loadApprovedRestaurantListings();
    const businesses = [...ownerListings, ...this.memoryCache.filter((place) =>
      !ownerListings.some((listing) => listing.placeId && listing.placeId === place.placeId)
    )];
    return {
      businesses,
      syncState: { ...this.getSyncState(), totalBusinesses: businesses.length, sourcesUsed: ownerListings.length
        ? [...new Set([...this.syncState.sourcesUsed, 'Approved MYJPG restaurant listings'])]
        : this.syncState.sourcesUsed }
    };
  }

  /** Public restaurant fields only. Owner contact credentials and private account data are never returned. */
  private async loadApprovedRestaurantListings(): Promise<DiscoveredFoodBusiness[]> {
    if (!db || !this.firestoreAvailable) return [];
    try {
      const snapshot = await db.collection('restaurants').get();
      return snapshot.docs.flatMap((doc: any) => {
        const data = doc.data() || {};
        const status = String(data.status || data.moderationStatus || '').toLowerCase();
        const approved = data.isVerified === true || status === 'verified' || status === 'approved';
        if (!approved || ['rejected', 'suspended', 'closed', 'pending'].includes(status) || data.isClosed === true) return [];
        const name = String(data.name || '').trim();
        if (!name) return [];
        const coordinate = (value: unknown) => typeof value === 'number' && Number.isFinite(value);
        const lat = coordinate(data.lat) ? data.lat : coordinate(data.latitude) ? data.latitude : undefined;
        const lng = coordinate(data.lng) ? data.lng : coordinate(data.longitude) ? data.longitude : undefined;
        const categories = Array.isArray(data.categories) && data.categories.length
          ? data.categories.map((value: unknown) => String(value))
          : classifyDiningCategories({ name, category: data.category, cuisineTypes: data.cuisineTypes, description: data.description });
        const publicRecord: Record<string, unknown> = {
          id: doc.id,
          placeId: data.placeId ? String(data.placeId) : undefined,
          name,
          category: categories[0] || String(data.category || 'Restaurants'),
          categories,
          cuisineTypes: Array.isArray(data.cuisineTypes) ? data.cuisineTypes : [],
          description: String(data.description || ''),
          locality: String(data.locality || data.city || 'Jalpaiguri'),
          address: String(data.address || ''),
          pincode: String(data.pincode || ''),
          phone: typeof data.phone === 'string' ? data.phone : undefined,
          website: typeof data.website === 'string' ? data.website : undefined,
          googleMapsUri: typeof data.googleMapsUri === 'string' ? data.googleMapsUri : undefined,
          rating: typeof data.rating === 'number' ? data.rating : 0,
          reviewCount: typeof data.reviewCount === 'number' ? data.reviewCount : 0,
          isOpen: typeof data.isOpen === 'boolean' ? data.isOpen : undefined,
          openingHours: data.openingHours,
          priceLevel: typeof data.priceLevel === 'number' ? data.priceLevel : undefined,
          facilities: data.facilities,
          photoUrl: typeof data.photoUrl === 'string' ? data.photoUrl : undefined,
          source: 'myjpg',
          sourceAttribution: 'MYJPG verified restaurant listing',
          verificationStatus: 'verified',
          isVerified: true,
          status: 'verified',
          lastVerifiedAt: String(data.lastVerifiedAt || data.updatedAt || data.createdAt || ''),
          updatedAt: String(data.updatedAt || data.createdAt || ''),
          createdAt: String(data.createdAt || ''),
          ...(lat !== undefined && lng !== undefined ? { lat, lng } : {})
        };
        return [publicRecord as unknown as DiscoveredFoodBusiness];
      });
    } catch (err) {
      if (isFirestorePermissionError(err)) this.firestoreAvailable = false;
      console.warn('[DiningDiscovery] Approved restaurant fallback unavailable:', (err as any)?.message || err);
      return [];
    }
  }

  public async getBusinessById(id: string): Promise<DiscoveredFoodBusiness | null> {
    if (this.memoryCache.length === 0) {
      await this.loadFromFirestore();
    }
    const clean = id.replace(/^gp_/, '');
    return (
      this.memoryCache.find((b) => b.id === id || b.placeId === clean || b.placeId === id) || null
    );
  }

  private async queryGoogleNearby(
    apiKey: string,
    lat: number,
    lng: number,
    radiusMeters: number,
    includedTypes: string[]
  ): Promise<any[]> {
    const resp = await fetch('https://places.googleapis.com/v1/places:searchNearby', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Goog-Api-Key': apiKey,
        'X-Goog-FieldMask': FIELD_MASK,
        'X-Goog-Maps-Solution-ID': 'gmp_mcp_codeassist_v1_aistudio'
      },
      body: JSON.stringify({
        maxResultCount: 20,
        rankPreference: 'DISTANCE',
        languageCode: 'en',
        regionCode: 'IN',
        includedTypes,
        locationRestriction: {
          circle: {
            center: { latitude: lat, longitude: lng },
            radius: radiusMeters
          }
        }
      })
    });
    if (!resp.ok) {
      throw new Error(`searchNearby HTTP ${resp.status}`);
    }
    const data = await resp.json().catch(() => ({}));
    return Array.isArray(data?.places) ? data.places : [];
  }

  private async queryGoogleText(apiKey: string, textQuery: string): Promise<any[]> {
    const resp = await fetch('https://places.googleapis.com/v1/places:searchText', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Goog-Api-Key': apiKey,
        'X-Goog-FieldMask': FIELD_MASK,
        'X-Goog-Maps-Solution-ID': 'gmp_mcp_codeassist_v1_aistudio'
      },
      body: JSON.stringify({
        textQuery,
        maxResultCount: 20,
        languageCode: 'en',
        regionCode: 'IN',
        locationBias: {
          circle: {
            center: { latitude: 26.5228, longitude: 88.7245 },
            radius: 7500
          }
        }
      })
    });
    if (!resp.ok) {
      throw new Error(`searchText HTTP ${resp.status}`);
    }
    const data = await resp.json().catch(() => ({}));
    return Array.isArray(data?.places) ? data.places : [];
  }

  private async enrichCategoriesWithGemini(businesses: DiscoveredFoodBusiness[]): Promise<boolean> {
    if (!apiKeyService.hasGeminiKey() || businesses.length === 0) return false;
    try {
      const client = await apiKeyService.getGeminiClient();
      if (!client) return false;
      // Only run lightweight classification on items lacking clear subcategory metadata
      const ambiguous = businesses
        .filter((b) => b.categories.length === 1 && b.categories[0] === 'Restaurants')
        .slice(0, 35);
      if (ambiguous.length === 0) return false;

      const prompt = `Classify these real Jalpaiguri food establishments into one or more of these EXACT categories ONLY:
["Restaurants","Cafés & Coffee Shops","Dhaba","Bakeries","Sweets & Mishti Shops","Street Food","Fast Food","Hotels & Dining","Ice Cream & Desserts","Tea & Snacks","Biryani & Rolls","Chinese & Momos"]
Return strict JSON array: [{"id":"...","categories":["..."]}]. Never invent new names or details.
Items: ${JSON.stringify(ambiguous.map((b) => ({ id: b.id, name: b.name, address: b.address, types: b.types })))}`;

      const resp = await client.models.generateContent({
        model: apiKeyService.getGeminiModel(),
        contents: prompt,
        config: { responseMimeType: 'application/json' }
      });
      const text = resp?.text || '[]';
      const parsed = JSON.parse(text);
      if (!Array.isArray(parsed)) return false;

      const validCats = new Set([
        'Restaurants',
        'Cafés & Coffee Shops',
        'Dhaba',
        'Bakeries',
        'Sweets & Mishti Shops',
        'Street Food',
        'Fast Food',
        'Hotels & Dining',
        'Ice Cream & Desserts',
        'Tea & Snacks',
        'Biryani & Rolls',
        'Chinese & Momos'
      ]);
      const byId = new Map(businesses.map((b) => [b.id, b]));
      for (const row of parsed) {
        const target = byId.get(row?.id);
        if (!target || !Array.isArray(row?.categories)) continue;
        const clean = row.categories.filter((c: string) => validCats.has(c));
        if (clean.length > 0) {
          target.categories = Array.from(new Set([...clean]));
          target.category = target.categories[0];
        }
      }
      return true;
    } catch (err) {
      console.warn('[DiningDiscovery] Gemini classification skipped:', (err as any)?.message || err);
      return false;
    }
  }

  public async refreshDiscovery(options?: { force?: boolean }): Promise<{
    businesses: DiscoveredFoodBusiness[];
    syncState: DiningDiscoverySyncState;
  }> {
    if (this.refreshPromise) return this.refreshPromise;
    if (!options?.force && this.syncState.lastError && Date.now() - this.lastAttemptAtMs < 5 * 60 * 1000) {
      return { businesses: this.memoryCache, syncState: this.getSyncState() };
    }
    if (!options?.force && !this.isCacheStale()) {
      return { businesses: this.memoryCache, syncState: this.getSyncState() };
    }

    const apiKey = apiKeyService.getGoogleMapsApiKey();
    if (!apiKey) {
      this.syncState = {
        ...this.syncState,
        lastError: 'GOOGLE_MAPS_API_KEY is not configured on the server.',
        isRefreshing: false
      };
      return { businesses: this.memoryCache, syncState: this.getSyncState() };
    }

    this.syncState = { ...this.syncState, isRefreshing: true, lastError: null };
    this.lastAttemptAtMs = Date.now();
    this.syncState.lastAttemptAt = new Date(this.lastAttemptAtMs).toISOString();

    this.refreshPromise = (async () => {
      const nowIso = new Date().toISOString();
      const dedupByPlaceId = new Map<string, DiscoveredFoodBusiness>();
      const sourcesUsed = new Set<string>(['Google Places API (New)']);
      let failedRequests = 0;
      let successfulRequests = 0;
      let quotaExhausted = false;

      const handleDiscoveryError = (err: unknown) => {
        failedRequests += 1;
        const msg = String((err as any)?.message || '');
        if (/429|RESOURCE_EXHAUSTED|quota/i.test(msg)) {
          quotaExhausted = true;
        }
      };

      // 1. Multi-center nearby discovery across Jalpaiguri municipal localities
      const tasks: Array<() => Promise<void>> = [];
      for (const center of JALPAIGURI_DISCOVERY_CENTERS) {
        for (const types of NEARBY_TYPE_BATCHES) {
          tasks.push(() =>
            this.queryGoogleNearby(apiKey, center.lat, center.lng, center.radiusMeters, types)
              .then((places) => {
                successfulRequests += 1;
                for (const p of places) {
                  const norm = normalizePlace(p, center.name, nowIso);
                  if (norm && !dedupByPlaceId.has(norm.placeId)) {
                    dedupByPlaceId.set(norm.placeId, norm);
                  }
                }
              })
              .catch(handleDiscoveryError)
          );
        }
      }

      // Run nearby queries in small batches and bail immediately on 429 quota exhaustion
      for (let i = 0; i < tasks.length; i += 4) {
        if (quotaExhausted) break;
        await Promise.allSettled(tasks.slice(i, i + 4).map((fn) => fn()));
      }

      // 2. Targeted category & named establishment text searches (skip if already quota-limited)
      for (let i = 0; i < TARGET_TEXT_QUERIES.length; i += 4) {
        if (quotaExhausted) break;
        const batch = TARGET_TEXT_QUERIES.slice(i, i + 4);
        await Promise.allSettled(
          batch.map((q) =>
            this.queryGoogleText(apiKey, q)
              .then((places) => {
                successfulRequests += 1;
                for (const p of places) {
                  const norm = normalizePlace(p, 'Jalpaiguri', nowIso);
                  if (norm && !dedupByPlaceId.has(norm.placeId)) {
                    dedupByPlaceId.set(norm.placeId, norm);
                  }
                }
              })
              .catch(handleDiscoveryError)
          )
        );
      }

      const discovered = Array.from(dedupByPlaceId.values());

      // Never erase valid cached businesses if a temporary API outage returns nothing
      if (discovered.length === 0 && failedRequests > 0 && successfulRequests === 0) {
        this.syncState = {
          ...this.syncState,
          lastAttemptAt: new Date(this.lastAttemptAtMs).toISOString(),
          failedRequests,
          lastError: quotaExhausted
            ? 'Google Places quota exceeded (429); retaining previous cached listings.'
            : 'Temporary discovery API failure; retaining previous verified cache.',
          isRefreshing: false
        };
        if (db && this.firestoreAvailable) {
          try {
            await db.collection('dining_sync_state').doc('latest').set(
              { ...this.syncState, updatedAt: FieldValue.serverTimestamp() },
              { merge: true }
            );
          } catch (err) {
            if (isFirestorePermissionError(err)) this.firestoreAvailable = false;
          }
        }
        return { businesses: this.memoryCache, syncState: this.getSyncState() };
      }

      // 3. Optional Gemini classification pass (runs only on backend refresh, never per user tap)
      const usedGemini = !quotaExhausted ? await this.enrichCategoriesWithGemini(discovered) : false;
      if (usedGemini) sourcesUsed.add('Gemini Classification');

      discovered.sort((a, b) => (b.rating * Math.log10((b.reviewCount || 0) + 10)) - (a.rating * Math.log10((a.reviewCount || 0) + 10)));

      if (discovered.length > 0) {
        this.memoryCache = discovered;
      }
      this.syncState = {
        lastRefreshedAt: nowIso,
        lastAttemptAt: new Date(this.lastAttemptAtMs).toISOString(),
        totalBusinesses: this.memoryCache.length,
        sourcesUsed: Array.from(sourcesUsed),
        failedRequests,
        lastError: quotaExhausted
          ? 'Google Places API quota exceeded (429). Retry later or use cached/database listings.'
          : failedRequests > 0
            ? `${failedRequests} partial discovery requests failed.`
            : null,
        isRefreshing: false,
        note: 'Covers online-discoverable businesses within Jalpaiguri municipal service area; add missing local stalls anytime.'
      };

      const persistentBusinesses = discovered.filter((business) => business.source !== 'google_places');
      if (db && this.firestoreAvailable && persistentBusinesses.length > 0) {
        try {
          await db.collection('dining_discovery_cache').doc(CACHE_DOC_ID).set(
            {
              businesses: persistentBusinesses,
              lastRefreshedAt: nowIso,
              totalBusinesses: persistentBusinesses.length,
              sourcesUsed: this.syncState.sourcesUsed,
              failedRequests,
              updatedAt: FieldValue.serverTimestamp()
            },
            { merge: true }
          );
          await db.collection('dining_sync_state').doc('latest').set(
            {
              ...this.syncState,
              updatedAt: FieldValue.serverTimestamp()
            },
            { merge: true }
          );
        } catch (err) {
          if (isFirestorePermissionError(err)) {
            this.firestoreAvailable = false;
            console.info('[DiningDiscovery] Firestore Admin cache unavailable; using in-memory cache.');
          } else {
            console.warn('[DiningDiscovery] Firestore cache persist failed:', (err as any)?.message || err);
          }
        }
      }

      return { businesses: this.memoryCache, syncState: this.getSyncState() };
    })().finally(() => {
      this.refreshPromise = null;
    });

    return this.refreshPromise;
  }

  public startScheduler(): void {
    if (this.schedulerTimer || process.env.NODE_ENV === 'test') return;
    // Initial warm load + background refresh after server boots
    setTimeout(() => {
      void this.loadFromFirestore()
        .then(() => {
          if (this.isCacheStale()) {
            void this.refreshDiscovery().catch((err) => {
              console.warn('[DiningDiscovery] Scheduled refresh failed:', err?.message || err);
            });
          }
        })
        .catch((err) => {
          console.warn('[DiningDiscovery] Initial cache load failed:', err?.message || err);
        });
    }, 8000);

    this.schedulerTimer = setInterval(() => {
      if (this.isCacheStale()) {
        void this.refreshDiscovery().catch((err) => {
          console.warn('[DiningDiscovery] Periodic refresh failed:', err?.message || err);
        });
      }
    }, CACHE_TTL_MS);
  }
}

export const diningDiscoveryService = new DiningDiscoveryService();
