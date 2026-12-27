import { readableAddress } from './placeAddress';
import { Restaurant } from '../types';
import { apiUrl } from '../lib/apiUrl';
import { calculateHaversineDistance, formatDistanceString } from '../data/jalpaiguriLocalities';
import { classifyDiningCategories, matchesDiningCategory } from './diningCategories';
import { getOpenStreetMapDining } from '../services/localPlacesEngine';

export interface DiningSyncState {
  lastRefreshedAt: string | null;
  totalBusinesses: number;
  sourcesUsed: string[];
  failedRequests: number;
  lastError?: string | null;
  isRefreshing: boolean;
  note?: string;
}

export interface DiningDiscoveryResponse {
  businesses: Restaurant[];
  syncState: DiningSyncState;
}

const SESSION_CACHE_KEY = 'myjpg_dining_discovery_cache_v1';
const PERSIST_CACHE_KEY = 'myjpg_dining_discovery_persist_v1';
const PERSIST_CACHE_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const SAVED_RESTAURANTS_KEY = 'myjpg_saved_restaurants_v1';
const RECENT_RESTAURANTS_KEY = 'myjpg_recent_restaurants_v1';
const SANDBOX_RESTAURANTS_KEY = 'myjpg_dining_sandbox_v1';

let memCache: { businesses: Restaurant[]; syncState: DiningSyncState; fetchedAt: number } | null = null;
const MEMORY_TTL_MS = 3 * 60 * 1000;

async function withOpenStreetMapDining(businesses: Restaurant[]): Promise<Restaurant[]> {
  const openStreetMap = await getOpenStreetMapDining();
  return [...openStreetMap, ...businesses];
}

export function readPersistedDiningCache(): Restaurant[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw =
      window.localStorage.getItem(PERSIST_CACHE_KEY) ||
      window.sessionStorage.getItem(SESSION_CACHE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed?.businesses) || parsed.businesses.length === 0) return [];
    if (Date.now() - Number(parsed.fetchedAt || 0) > PERSIST_CACHE_TTL_MS) return [];
    return parsed.businesses as Restaurant[];
  } catch {
    return [];
  }
}

async function readFirestoreDiningCacheDoc(): Promise<Restaurant[]> {
  try {
    const { db } = await import('../lib/firebase');
    if (!db) return [];
    const { doc, getDoc } = await import('../lib/firestore');
    const snap = await getDoc(doc(db, 'dining_discovery_cache', 'jalpaiguri_food_v1'));
    if (!snap.exists()) return [];
    const data = snap.data() as any;
    return Array.isArray(data?.businesses) ? (data.businesses as Restaurant[]) : [];
  } catch {
    return [];
  }
}

export async function fetchDiscoveredDining(options?: {
  force?: boolean;
  signal?: AbortSignal;
}): Promise<DiningDiscoveryResponse> {
  if (!options?.force && memCache && memCache.businesses.length > 0 && Date.now() - memCache.fetchedAt < MEMORY_TTL_MS) {
    return { businesses: await withOpenStreetMapDining(memCache.businesses), syncState: memCache.syncState };
  }

  if (!options?.force && (!memCache || memCache.businesses.length === 0)) {
    try {
      const raw = sessionStorage.getItem(SESSION_CACHE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (
          Array.isArray(parsed?.businesses) &&
          parsed.businesses.length > 0 &&
          Date.now() - (parsed.fetchedAt || 0) < 10 * 60 * 1000
        ) {
          memCache = parsed;
          return { businesses: await withOpenStreetMapDining(parsed.businesses), syncState: parsed.syncState };
        }
      }
    } catch {}
  }

  const endpoint = options?.force ? '/api/dining/discover?force=1' : '/api/dining/discover';
  try {
    const resp = await fetch(apiUrl(endpoint), { signal: options?.signal });
    if (!resp.ok) {
      throw new Error(`Discovery HTTP ${resp.status}`);
    }
    const data = await resp.json();
    let businesses = Array.isArray(data?.businesses) ? (data.businesses as Restaurant[]) : [];
    const syncState = (data?.syncState || {
      lastRefreshedAt: null,
      totalBusinesses: businesses.length,
      sourcesUsed: [],
      failedRequests: 0,
      isRefreshing: false
    }) as DiningSyncState;

    // If backend returned empty (e.g., cold start or Places 429), fall back to Firestore cache doc or persisted client cache
    if (businesses.length === 0) {
      const fsBusinesses = await readFirestoreDiningCacheDoc();
      if (fsBusinesses.length > 0) {
        businesses = fsBusinesses;
      } else {
        const persisted = readPersistedDiningCache();
        if (persisted.length > 0) businesses = persisted;
      }
    }

    const payload = { businesses, syncState, fetchedAt: Date.now() };
    memCache = payload;
    if (businesses.length > 0) {
      try {
        const persistentPayload = { ...payload, businesses: businesses.filter((business) => business.source !== 'google_places') };
        const serialized = JSON.stringify(persistentPayload);
        sessionStorage.setItem(SESSION_CACHE_KEY, serialized);
        localStorage.setItem(PERSIST_CACHE_KEY, serialized);
      } catch {}
    }
    return { businesses: await withOpenStreetMapDining(payload.businesses), syncState: payload.syncState };
  } catch (err) {
    // Graceful outage recovery: Firestore cache doc -> persistent local cache -> rethrow only if nothing exists
    const fsBusinesses = await readFirestoreDiningCacheDoc();
    if (fsBusinesses.length > 0) {
      return {
        businesses: await withOpenStreetMapDining(fsBusinesses.filter((business) => business.source !== 'google_places')),
        syncState: {
          lastRefreshedAt: null,
          totalBusinesses: fsBusinesses.length,
          sourcesUsed: ['Firestore cache'],
          failedRequests: 1,
          lastError: 'Live discovery unavailable; using cached directory.',
          isRefreshing: false
        }
      };
    }
    const persisted = readPersistedDiningCache();
    if (persisted.length > 0) {
      return {
        businesses: await withOpenStreetMapDining(persisted.filter((business) => business.source !== 'google_places')),
        syncState: {
          lastRefreshedAt: null,
          totalBusinesses: persisted.length,
          sourcesUsed: ['Cached listings'],
          failedRequests: 1,
          lastError: 'Live discovery unavailable; using saved local cache.',
          isRefreshing: false
        }
      };
    }
    if ((err as { name?: string })?.name === 'AbortError') throw err;
    const places = await getOpenStreetMapDining();
    if (!places.length) throw err;
    return {
      businesses: places,
      syncState: { lastRefreshedAt: null, totalBusinesses: places.length,
        sourcesUsed: ['OpenStreetMap'], failedRequests: 1,
        lastError: 'Live dining updates are temporarily unavailable.', isRefreshing: false },
    };
  }
}

export async function fetchDiscoveredPlaceById(id: string): Promise<Restaurant | null> {
  if (memCache) {
    const clean = id.replace(/^gp_/, '');
    const hit = memCache.businesses.find((b) => b.id === id || b.placeId === clean || b.placeId === id);
    if (hit) return hit;
  }
  try {
    const resp = await fetch(apiUrl(`/api/dining/place/${encodeURIComponent(id)}`));
    if (!resp.ok) return null;
    const data = await resp.json();
    return (data?.business as Restaurant) || null;
  } catch {
    return null;
  }
}

export function mergeAndDedupeRestaurants(
  firestoreRestaurants: Restaurant[],
  discoveredBusinesses: Restaurant[],
  userLat: number,
  userLng: number
): Restaurant[] {
  const byPlaceId = new Set<string>();
  const byNameAndCoord = new Set<string>();
  const merged: Restaurant[] = [];

  const add = (r: Restaurant, prefer: boolean) => {
    if (r.status === 'rejected' || r.status === 'suspended') return;
    if (r.isClosed || r.status === 'closed') {
      if (!prefer) return;
    }

    const cleanPlaceId = r.placeId ? r.placeId.replace(/^gp_/, '') : '';
    const normName = (r.name || '').toLowerCase().replace(/[^a-z0-9]/g, '');
    const hasCoordinates =
      typeof r.lat === 'number' && Number.isFinite(r.lat) &&
      typeof r.lng === 'number' && Number.isFinite(r.lng);
    const rLat = hasCoordinates ? r.lat : undefined;
    const rLng = hasCoordinates ? r.lng : undefined;
    // Keep separate branches distinct using 3 decimal precision (~110m)
    const coordKey = hasCoordinates ? `${normName}_${rLat!.toFixed(3)}_${rLng!.toFixed(3)}` : '';

    if (cleanPlaceId && byPlaceId.has(cleanPlaceId)) return;
    if (coordKey && byNameAndCoord.has(coordKey)) return;

    if (cleanPlaceId) byPlaceId.add(cleanPlaceId);
    if (coordKey) byNameAndCoord.add(coordKey);

    const distanceKm = hasCoordinates ? calculateHaversineDistance(userLat, userLng, rLat!, rLng!) : NaN;
    const categories =
      Array.isArray(r.categories) && r.categories.length > 0
        ? r.categories
        : classifyDiningCategories({
            name: r.name,
            category: r.category,
            cuisineTypes: r.cuisineTypes,
            description: r.description
          });

    merged.push({
      ...r,
      address: readableAddress(r.address) || readableAddress(r.locality) || "Detailed address unavailable",
      locality: readableAddress(r.locality),
      ...(hasCoordinates ? { lat: rLat, lng: rLng } : {}),
      categories,
      category: categories[0] || r.category || 'Restaurants',
      ...(Number.isFinite(distanceKm) ? { distanceKm, distanceText: formatDistanceString(distanceKm) } : { distanceKm: undefined, distanceText: undefined })
    });
  };

  // Prefer verified MYJPG owner-registered entries over raw discovered duplicates
  (firestoreRestaurants || []).forEach((r) => add({ ...r, source: r.source || 'myjpg' }, true));
  (discoveredBusinesses || []).forEach((d) => add(d, false));

  return merged;
}

export interface DiningRecommendationSection {
  id: string;
  titleEn: string;
  titleBn: string;
  subtitleEn: string;
  subtitleBn: string;
  items: Restaurant[];
}

export function buildRecommendationSections(
  allItems: Restaurant[],
  selectedCategory: string
): DiningRecommendationSection[] {
  const pool =
    selectedCategory && selectedCategory !== 'All Dining' && selectedCategory !== 'All'
      ? allItems.filter((item) => matchesDiningCategory(item, selectedCategory))
      : allItems;

  const byDist = [...pool].sort((a, b) => (a.distanceKm ?? 99) - (b.distanceKm ?? 99));
  const nearby = byDist.filter((i) => (i.distanceKm ?? 99) <= 3.5);
  const recommendedBase = nearby.length >= 4 ? nearby : byDist;

  const recommended = [...recommendedBase]
    .sort((a, b) => {
      const scoreA = (a.rating || 3.5) * 2 - (a.distanceKm || 0) * 0.8 + (a.isOpen ? 0.8 : 0) + (a.isVerified ? 0.6 : 0);
      const scoreB = (b.rating || 3.5) * 2 - (b.distanceKm || 0) * 0.8 + (b.isOpen ? 0.8 : 0) + (b.isVerified ? 0.6 : 0);
      return scoreB - scoreA;
    })
    .slice(0, 12);

  const popular = [...pool]
    .filter((i) => (i.reviewCount || 0) > 0)
    .sort((a, b) => (b.reviewCount || 0) - (a.reviewCount || 0))
    .slice(0, 10);

  const bestRated = [...pool]
    .filter((i) => (i.rating || 0) >= 4.0)
    .sort((a, b) => (b.rating || 0) - (a.rating || 0) || (b.reviewCount || 0) - (a.reviewCount || 0))
    .slice(0, 10);

  const openNow = [...byDist].filter((i) => i.isOpen === true).slice(0, 10);

  const budget = [...byDist]
    .filter((i) => i.priceLevel === 1 || i.priceRangeText === '₹' || matchesDiningCategory(i, 'Street Food') || matchesDiningCategory(i, 'Tea & Snacks'))
    .slice(0, 10);

  const hiddenGems = [...pool]
    .filter((i) => (i.rating || 0) >= 4.3 && (i.reviewCount || 0) > 0 && (i.reviewCount || 0) <= 120)
    .sort((a, b) => (b.rating || 0) - (a.rating || 0))
    .slice(0, 10);

  const cafesNearYou = byDist
    .filter((i) => matchesDiningCategory(i, 'Cafés & Coffee Shops'))
    .slice(0, 10);

  const streetFoodNearYou = byDist
    .filter((i) => matchesDiningCategory(i, 'Street Food') || matchesDiningCategory(i, 'Chinese & Momos') || matchesDiningCategory(i, 'Sweets & Mishti Shops'))
    .slice(0, 10);

  const recentlyAdded = [...pool]
    .filter((i) => i.source === 'myjpg' || i.source === 'user_submitted')
    .sort((a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime())
    .slice(0, 10);

  const familyDining = [...byDist]
    .filter(
      (i) =>
        matchesDiningCategory(i, 'Restaurants') ||
        matchesDiningCategory(i, 'Hotels & Dining') ||
        (i.facilities?.dineIn && (i.rating || 0) >= 3.8)
    )
    .slice(0, 10);

  const sections: DiningRecommendationSection[] = [
    { id: 'recommended', titleEn: 'Recommended Near You', titleBn: 'আপনার কাছাকাছি সেরা', subtitleEn: 'Ranked by distance, rating & availability', subtitleBn: 'দূরত্ব ও রেটিং অনুযায়ী', items: recommended },
    { id: 'popular', titleEn: 'Popular in Your Area', titleBn: 'এলাকায় জনপ্রিয়', subtitleEn: 'Most reviewed local spots', subtitleBn: 'সবচেয়ে বেশি রিভিউ পাওয়া', items: popular },
    { id: 'best-rated', titleEn: 'Best Rated Nearby', titleBn: 'সর্বোচ্চ রেটিং', subtitleEn: 'Rated 4.0★ and above', subtitleBn: '৪.০★ ও তার বেশি রেটিং', items: bestRated },
    { id: 'open-now', titleEn: 'Open Right Now', titleBn: 'এখন খোলা আছে', subtitleEn: 'Verified currently open places', subtitleBn: 'বর্তমানে খোলা দোকানসমূহ', items: openNow },
    { id: 'cafes', titleEn: 'Cafés Near You', titleBn: 'কাছাকাছি ক্যাফে', subtitleEn: 'Coffee, brews & cozy hangouts', subtitleBn: 'কফি ও আড্ডার জায়গা', items: cafesNearYou },
    { id: 'street-food', titleEn: 'Explore Local Street Food', titleBn: 'স্ট্রিট ফুড ও মিষ্টি', subtitleEn: 'Momos, snacks & mishti shops', subtitleBn: 'মোমো, স্ন্যাকস ও মিষ্টি', items: streetFoodNearYou },
    { id: 'budget', titleEn: 'Budget-Friendly Food', titleBn: 'সাশ্রয়ী খাবার', subtitleEn: 'Great taste on a light budget', subtitleBn: 'কম খরচে ভালো খাবার', items: budget },
    { id: 'gems', titleEn: 'Hidden Local Gems', titleBn: 'লুকানো স্থানীয় রত্ন', subtitleEn: 'High rating, fewer reviews yet', subtitleBn: 'ভালো রেটিংসহ কম পরিচিত জায়গা', items: hiddenGems },
    { id: 'family', titleEn: 'Family Dining', titleBn: 'ফ্যামিলি ডাইনিং', subtitleEn: 'Comfortable sit-down dining', subtitleBn: 'পরিবার নিয়ে বসার জায়গা', items: familyDining },
    { id: 'recent', titleEn: 'Recently Added Places', titleBn: 'সদ্য যুক্ত হয়েছে', subtitleEn: 'Registered by owners & residents', subtitleBn: 'মালিক ও নাগরিকদের দ্বারা যুক্ত', items: recentlyAdded }
  ];

  return sections.filter((s) => s.items.length > 0);
}

// Local preferences (saved / recently viewed / sandbox isolation)
export function getLocalSavedRestaurantIds(): string[] {
  try {
    const raw = localStorage.getItem(SAVED_RESTAURANTS_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

export function setLocalSavedRestaurantIds(ids: string[]): void {
  try {
    localStorage.setItem(SAVED_RESTAURANTS_KEY, JSON.stringify(ids));
  } catch {}
}

export function getRecentlyViewedRestaurantIds(): string[] {
  try {
    const raw = localStorage.getItem(RECENT_RESTAURANTS_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

export function pushRecentlyViewedRestaurantId(id: string): void {
  try {
    const prev = getRecentlyViewedRestaurantIds().filter((x) => x !== id);
    localStorage.setItem(RECENT_RESTAURANTS_KEY, JSON.stringify([id, ...prev].slice(0, 12)));
  } catch {}
}

export function getSandboxRestaurants(): Restaurant[] {
  try {
    const raw = localStorage.getItem(SANDBOX_RESTAURANTS_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

export function saveSandboxRestaurant(item: Restaurant): void {
  try {
    const prev = getSandboxRestaurants().filter((r) => r.id !== item.id);
    localStorage.setItem(SANDBOX_RESTAURANTS_KEY, JSON.stringify([item, ...prev]));
  } catch {}
}
