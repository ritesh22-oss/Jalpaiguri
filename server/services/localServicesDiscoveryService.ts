import { FieldValue } from 'firebase-admin/firestore';
import { apiKeyService } from '../apiKeyService';
import { adminServices, isFirestorePermissionError } from '../firebaseAdmin';
import {
  AnimalServiceItem,
  LocalServiceVertical,
  RentalListing,
  ServiceDiscoverySyncState,
  VehicleServiceItem
} from '../../src/types/localServices';
import {
  JALPAIGURI_SERVICE_LOCALITIES,
  classifyAnimalCategories,
  classifyRentalGroupAndCategory,
  classifyVehicleCategories,
  extractJalpaiguriLocality
} from '../../src/utils/localServicesShared';

let db: any = null;
try {
  db = adminServices().db;
} catch (err) {
  console.warn('[LocalServicesDiscovery] Firebase Admin DB unavailable:', (err as any)?.message || err);
}

const CACHE_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours (within GMP caching policy)

const FIELD_MASK = [
  'places.id',
  'places.displayName',
  'places.formattedAddress',
  'places.shortFormattedAddress',
  'places.location',
  'places.primaryType',
  'places.primaryTypeDisplayName',
  'places.types',
  'places.rating',
  'places.userRatingCount',
  'places.googleMapsUri',
  'places.currentOpeningHours',
  'places.regularOpeningHours',
  'places.websiteUri',
  'places.nationalPhoneNumber',
  'places.photos'
].join(',');

const VEHICLE_TEXT_QUERIES: Array<{ query: string }> = [
  { query: 'bike motorcycle repair mechanic workshop Jalpaiguri' },
  { query: 'scooty scooter repair service centre Jalpaiguri' },
  { query: 'car repair garage service centre Jalpaiguri' },
  { query: 'tyre puncture shop vulcanizing Jalpaiguri' },
  { query: 'wheel alignment balancing Jalpaiguri' },
  { query: 'car bike battery shop Exide Amaron Jalpaiguri' },
  { query: 'automobile spare parts shop Jalpaiguri' },
  { query: 'car wash bike washing detailing Jalpaiguri' },
  { query: 'petrol pump gas station Jalpaiguri' },
  { query: 'EV charging station Jalpaiguri' },
  { query: 'bike car showroom dealer Jalpaiguri' },
  { query: 'towing service roadside assistance Jalpaiguri' },
  { query: 'PUC emission testing centre Jalpaiguri' },
  { query: 'driving school motor training Jalpaiguri' },
  { query: 'bicycle cycle repair shop Jalpaiguri' },
  { query: 'auto rickshaw toto e-rickshaw repair Jalpaiguri' },
  { query: 'বাইক মেকানিক গ্যারেজ জলপাইগুড়ি' }
];

const ANIMAL_TEXT_QUERIES: Array<{ query: string }> = [
  { query: 'veterinary hospital polyclinic Jalpaiguri' },
  { query: 'veterinary doctor pet clinic Jalpaiguri' },
  { query: 'pet shop dog cat store Jalpaiguri' },
  { query: 'aquarium shop fish food accessories Jalpaiguri' },
  { query: 'pet food dog food store Jalpaiguri' },
  { query: 'pet medicine veterinary pharmacy Jalpaiguri' },
  { query: 'pet grooming boarding training Jalpaiguri' },
  { query: 'animal rescue shelter NGO welfare Jalpaiguri' },
  { query: 'পশু হাসপাতাল ভেটেরিনারি জলপাইগুড়ি' },
  { query: 'অ্যাকোয়ারিয়াম মাছের দোকান জলপাইগুড়ি' }
];

const RENTAL_TEXT_QUERIES: Array<{ query: string }> = [
  { query: 'bike scooty rental Jalpaiguri' },
  { query: 'car rental self drive travels Jalpaiguri' },
  { query: 'PG hostel paying guest Jalpaiguri' },
  { query: 'camera DSLR lens rental Jalpaiguri' },
  { query: 'sound system DJ speaker rental Jalpaiguri' },
  { query: 'tent house event decoration rental Jalpaiguri' },
  { query: 'generator construction equipment rental Jalpaiguri' }
];

function isInsideJalpaiguriArea(lat: number, lng: number): boolean {
  return lat >= 26.44 && lat <= 26.62 && lng >= 88.62 && lng <= 88.82;
}

function formatOpeningHours(place: any): { text?: string; isOpenNow?: boolean; is24Hours?: boolean } {
  const cur = place?.currentOpeningHours || place?.regularOpeningHours;
  const isOpenNow = typeof place?.currentOpeningHours?.openNow === 'boolean'
    ? place.currentOpeningHours.openNow
    : undefined;
  const desc: string[] = Array.isArray(cur?.weekdayDescriptions) ? cur.weekdayDescriptions : [];
  const joined = desc.join(' | ');
  const is24Hours = /open 24 hours|24 hours/i.test(joined);
  let text: string | undefined;
  if (desc.length > 0) {
    // Pick concise today's line or first line
    const todayName = new Date().toLocaleDateString('en-US', { weekday: 'long', timeZone: 'Asia/Kolkata' });
    const match = desc.find((line) => line.toLowerCase().startsWith(todayName.toLowerCase()));
    text = (match || desc[0]).slice(0, 120);
  }
  return { text, isOpenNow, is24Hours };
}

async function fetchPlacesTextSearch(apiKey: string, textQuery: string, center?: { lat: number; lng: number }): Promise<any[]> {
  const body: any = {
    textQuery,
    languageCode: 'en',
    regionCode: 'IN',
    maxResultCount: 20
  };
  if (center) {
    body.locationBias = {
      circle: {
        center: { latitude: center.lat, longitude: center.lng },
        radius: 8500
      }
    };
  }
  const resp = await fetch('https://places.googleapis.com/v1/places:searchText', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Goog-Api-Key': apiKey,
      'X-Goog-FieldMask': FIELD_MASK
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(12000)
  });
  if (!resp.ok) {
    const errText = await resp.text().catch(() => '');
    throw new Error(`Places API (${resp.status}): ${errText.slice(0, 180)}`);
  }
  const data = await resp.json();
  return Array.isArray(data?.places) ? data.places : [];
}

function cacheDocMeta(vertical: LocalServiceVertical) {
  return {
    cacheCol: `${vertical}_discovery_cache`,
    syncCol: `${vertical}_sync_state`,
    docId: 'jalpaiguri_v1'
  };
}

class LocalServicesDiscoveryService {
  private memoryCache: Record<LocalServiceVertical, { items: any[]; syncState: ServiceDiscoverySyncState; fetchedAt: number }> = {
    vehicle: {
      items: [],
      syncState: { vertical: 'vehicle', totalDiscovered: 0, status: 'idle' },
      fetchedAt: 0
    },
    animal: {
      items: [],
      syncState: { vertical: 'animal', totalDiscovered: 0, status: 'idle' },
      fetchedAt: 0
    },
    rentals: {
      items: [],
      syncState: { vertical: 'rentals', totalDiscovered: 0, status: 'idle' },
      fetchedAt: 0
    }
  };
  private inflight: Partial<Record<LocalServiceVertical, Promise<any>>> = {};
  private firestoreAvailable = Boolean(db);

  public isCacheStale(vertical: LocalServiceVertical): boolean {
    const mem = this.memoryCache[vertical];
    if (!mem.fetchedAt) return true;
    return Date.now() - mem.fetchedAt > CACHE_TTL_MS;
  }

  public async getCached(vertical: LocalServiceVertical): Promise<{
    items: any[];
    syncState: ServiceDiscoverySyncState;
    apiAvailable: boolean;
  }> {
    const mem = this.memoryCache[vertical];
    const hasKey = Boolean(apiKeyService.getGoogleMapsApiKey());
    if (mem.items.length > 0 && !this.isCacheStale(vertical)) {
      return { items: mem.items, syncState: mem.syncState, apiAvailable: hasKey || mem.items.length > 0 };
    }
    if (db && this.firestoreAvailable) {
      try {
        const meta = cacheDocMeta(vertical);
        const snap = await db.collection(meta.cacheCol).doc(meta.docId).get();
        if (snap.exists) {
          const data = snap.data();
          if (Array.isArray(data?.items) && data.items.length > 0) {
            const syncSnap = await db.collection(meta.syncCol).doc('latest').get().catch(() => null);
            const syncState: ServiceDiscoverySyncState = syncSnap?.exists
              ? (syncSnap.data() as ServiceDiscoverySyncState)
              : {
                  vertical,
                  lastSyncedAt: data.syncedAt,
                  totalDiscovered: data.items.length,
                  status: 'ready'
                };
            this.memoryCache[vertical] = {
              items: data.items,
              syncState,
              fetchedAt: data.syncedAtMs || Date.now()
            };
            return { items: data.items, syncState, apiAvailable: true };
          }
        }
      } catch (err: any) {
        if (isFirestorePermissionError(err)) {
          this.firestoreAvailable = false;
          console.info('[LocalServicesDiscovery] Firestore Admin cache unavailable; using in-memory cache.');
        } else {
          console.warn(`[LocalServicesDiscovery:${vertical}] Cache read error:`, err?.message || err);
        }
      }
    }
    return {
      items: mem.items,
      syncState: mem.syncState,
      apiAvailable: hasKey
    };
  }

  public async refreshDiscovery(
    vertical: LocalServiceVertical,
    opts?: { force?: boolean; centerLat?: number; centerLng?: number }
  ): Promise<{ items: any[]; syncState: ServiceDiscoverySyncState; apiAvailable: boolean; error?: string }> {
    if (this.inflight[vertical]) {
      return this.inflight[vertical]!;
    }
    const run = async () => {
      const apiKey = apiKeyService.getGoogleMapsApiKey();
      if (!apiKey) {
        const syncState: ServiceDiscoverySyncState = {
          vertical,
          totalDiscovered: this.memoryCache[vertical].items.length,
          status: 'missing_api_key',
          message: 'Google Maps Places API key is not configured on the server.'
        };
        this.memoryCache[vertical].syncState = syncState;
        return { items: this.memoryCache[vertical].items, syncState, apiAvailable: false, error: syncState.message };
      }

      const center =
        typeof opts?.centerLat === 'number' && typeof opts?.centerLng === 'number' && isInsideJalpaiguriArea(opts.centerLat, opts.centerLng)
          ? { lat: opts.centerLat, lng: opts.centerLng }
          : JALPAIGURI_SERVICE_LOCALITIES[0];

      const queries =
        vertical === 'vehicle'
          ? VEHICLE_TEXT_QUERIES
          : vertical === 'animal'
          ? ANIMAL_TEXT_QUERIES
          : RENTAL_TEXT_QUERIES;

      const byPlaceId = new Map<string, any>();
      const nowIso = new Date().toISOString();
      let successCount = 0;
      let lastError = '';

      // Batch queries sequentially in small groups to stay gentle on quotas
      for (let i = 0; i < queries.length; i += 4) {
        const chunk = queries.slice(i, i + 4);
        const results = await Promise.allSettled(chunk.map((q) => fetchPlacesTextSearch(apiKey, q.query, center)));
        for (const r of results) {
          if (r.status === 'fulfilled') {
            successCount++;
            for (const p of r.value) {
              const pid = String(p?.id || '').trim();
              const lat = p?.location?.latitude;
              const lng = p?.location?.longitude;
              const name = String(p?.displayName?.text || '').trim();
              if (!pid || !name || typeof lat !== 'number' || typeof lng !== 'number') continue;
              if (!isInsideJalpaiguriArea(lat, lng)) continue;
              if (byPlaceId.has(pid)) continue;

              const address = String(p?.formattedAddress || p?.shortFormattedAddress || 'Jalpaiguri, West Bengal').trim();
              const locality = extractJalpaiguriLocality(address);
              const hours = formatOpeningHours(p);
              const photoRef = Array.isArray(p?.photos) && p.photos[0]?.name ? String(p.photos[0].name) : undefined;
              const primaryType = String(p?.primaryType || '');
              const types: string[] = Array.isArray(p?.types) ? p.types : [];

              if (vertical === 'vehicle') {
                const cls = classifyVehicleCategories(name, primaryType, types);
                const item: VehicleServiceItem = {
                  id: `gp_veh_${pid}`,
                  placeId: pid,
                  name,
                  primaryCategory: cls.primary,
                  categories: cls.all,
                  vehicleTypesSupported: cls.vehicleTypes,
                  address,
                  locality,
                  lat,
                  lng,
                  phone: typeof p?.nationalPhoneNumber === 'string' ? p.nationalPhoneNumber : undefined,
                  website: typeof p?.websiteUri === 'string' ? p.websiteUri : undefined,
                  openingHoursText: hours.text,
                  isOpenNow: hours.isOpenNow,
                  is24Hours: hours.is24Hours,
                  hasRoadsideAssistance: cls.all.includes('Roadside Assistance') || cls.all.includes('Towing Services'),
                  rating: typeof p?.rating === 'number' ? p.rating : undefined,
                  reviewCount: typeof p?.userRatingCount === 'number' ? p.userRatingCount : undefined,
                  photoRef,
                  googleMapsUri: typeof p?.googleMapsUri === 'string' ? p.googleMapsUri : undefined,
                  isRegisteredProvider: false,
                  verificationStatus: 'pending_verification',
                  source: {
                    sourceType: 'google_places',
                    sourceName: 'Google Places',
                    sourceUrl: typeof p?.googleMapsUri === 'string' ? p.googleMapsUri : undefined,
                    placeId: pid,
                    retrievedAt: nowIso,
                    sourcePriority: 4
                  },
                  published: true
                };
                byPlaceId.set(pid, item);
              } else if (vertical === 'animal') {
                const cls = classifyAnimalCategories(name, primaryType, types);
                const item: AnimalServiceItem = {
                  id: `gp_ani_${pid}`,
                  placeId: pid,
                  name,
                  primaryCategory: cls.primary,
                  categories: cls.all,
                  animalsSupported: cls.species,
                  address,
                  locality,
                  lat,
                  lng,
                  phone: typeof p?.nationalPhoneNumber === 'string' ? p.nationalPhoneNumber : undefined,
                  website: typeof p?.websiteUri === 'string' ? p.websiteUri : undefined,
                  openingHoursText: hours.text,
                  isOpenNow: hours.isOpenNow,
                  hasVaccination: cls.all.includes('Vaccination Centres'),
                  hasEmergencyCare: /24|emergency/i.test(`${name} ${hours.text || ''}`),
                  rating: typeof p?.rating === 'number' ? p.rating : undefined,
                  reviewCount: typeof p?.userRatingCount === 'number' ? p.userRatingCount : undefined,
                  photoRef,
                  googleMapsUri: typeof p?.googleMapsUri === 'string' ? p.googleMapsUri : undefined,
                  verificationStatus: 'pending_verification',
                  source: {
                    sourceType: 'google_places',
                    sourceName: 'Google Places',
                    sourceUrl: typeof p?.googleMapsUri === 'string' ? p.googleMapsUri : undefined,
                    placeId: pid,
                    retrievedAt: nowIso,
                    sourcePriority: 4
                  },
                  published: true
                };
                byPlaceId.set(pid, item);
              } else {
                const cls = classifyRentalGroupAndCategory(name, primaryType, types);
                const item: RentalListing = {
                  id: `gp_ren_${pid}`,
                  ownerUid: 'external_directory',
                  ownerName: name,
                  ownerVerified: false,
                  ownerPhone: typeof p?.nationalPhoneNumber === 'string' ? p.nationalPhoneNumber : undefined,
                  sharePhoneBeforeBooking: Boolean(p?.nationalPhoneNumber),
                  title: name,
                  group: cls.group,
                  category: cls.category,
                  description: 'External rental provider discovered via Google Places. Contact the provider directly to confirm item availability, pricing, and rental terms.',
                  photos: [],
                  price: 0,
                  priceUnit: cls.group === 'property' ? 'monthly' : 'daily',
                  isAvailableNow: false, // Never claim live item availability for external directories
                  locality,
                  publicAddress: address,
                  lat,
                  lng,
                  isExternalBusiness: true,
                  placeId: pid,
                  photoRef,
                  rating: typeof p?.rating === 'number' ? p.rating : undefined,
                  reviewCount: typeof p?.userRatingCount === 'number' ? p.userRatingCount : undefined,
                  googleMapsUri: typeof p?.googleMapsUri === 'string' ? p.googleMapsUri : undefined,
                  source: {
                    sourceType: 'google_places',
                    sourceName: 'Google Places',
                    sourceUrl: typeof p?.googleMapsUri === 'string' ? p.googleMapsUri : undefined,
                    placeId: pid,
                    retrievedAt: nowIso,
                    sourcePriority: 4
                  },
                  status: 'approved',
                  createdAt: nowIso,
                  updatedAt: nowIso
                };
                byPlaceId.set(pid, item);
              }
            }
          } else {
            lastError = r.reason?.message || 'Places query failed';
          }
        }
      }

      const items = Array.from(byPlaceId.values());
      const syncState: ServiceDiscoverySyncState = {
        vertical,
        lastSyncedAt: nowIso,
        totalDiscovered: items.length,
        status: successCount > 0 ? 'ready' : 'error',
        message: successCount === 0 ? lastError || 'Discovery failed.' : undefined
      };

      if (items.length > 0 || opts?.force) {
        this.memoryCache[vertical] = { items, syncState, fetchedAt: Date.now() };
        if (db && this.firestoreAvailable && items.length > 0) {
          try {
            const meta = cacheDocMeta(vertical);
            await db.collection(meta.cacheCol).doc(meta.docId).set({
              items,
              syncedAt: nowIso,
              syncedAtMs: Date.now()
            });
            await db.collection(meta.syncCol).doc('latest').set({
              ...syncState,
              updatedAt: FieldValue.serverTimestamp()
            });
          } catch (err: any) {
            if (isFirestorePermissionError(err)) {
              this.firestoreAvailable = false;
              console.info('[LocalServicesDiscovery] Firestore Admin cache unavailable; using in-memory cache.');
            } else {
              console.warn(`[LocalServicesDiscovery:${vertical}] Cache write warning:`, err?.message || err);
            }
          }
        }
      }

      return { items, syncState, apiAvailable: successCount > 0, error: successCount === 0 ? lastError : undefined };
    };

    const promise = run().finally(() => {
      delete this.inflight[vertical];
    });
    this.inflight[vertical] = promise;
    return promise;
  }

  /**
   * Admin-only Gemini Google Search grounding for discovering public Jalpaiguri
   * business leads. Never fabricates data and always marks pending_verification.
   */
  public async discoverLeadsWithGeminiSearch(
    vertical: LocalServiceVertical,
    opts?: { query?: string; locality?: string }
  ): Promise<{ leads: any[]; sources: Array<{ url: string; title?: string }>; error?: string }> {
    if (!apiKeyService.hasGeminiKey()) {
      return { leads: [], sources: [], error: 'GEMINI_API_KEY is not configured on the server.' };
    }
    const ai = await apiKeyService.getGeminiClientAsync();
    if (!ai) {
      return { leads: [], sources: [], error: 'Unable to initialize Gemini client.' };
    }

    const topicLabel =
      vertical === 'vehicle'
        ? 'mechanics, bike/scooty/car garages, tyre puncture shops, battery shops, towing services, EV charging stations'
        : vertical === 'animal'
        ? 'veterinary doctors, veterinary clinics/hospitals, pet shops, aquarium shops, pet food stores, animal rescue NGOs'
        : 'bike/scooty/car rental providers, PG/hostel accommodations, camera/sound/tent/event equipment rental businesses';

    const locText = opts?.locality ? `${opts.locality}, Jalpaiguri` : 'Jalpaiguri, West Bengal';
    const prompt = `${opts?.query ? `Search for REAL publicly listed "${opts.query}" in ${locText}.` : `Search for REAL publicly listed ${topicLabel} in ${locText}.`}
STRICT RULES:
- Return ONLY real businesses explicitly confirmed in live search results.
- NEVER fabricate names, phone numbers, addresses, prices, or opening hours.
- Leave any unconfirmed field as "".
- Return a strict JSON array ONLY (no markdown fences):
[
  {
    "name": "Exact Business Name",
    "category": "Matching category",
    "address": "Full address if found",
    "locality": "Kadamtala / Dinbazar / Mohitnagar / etc.",
    "phone": "",
    "openingHoursText": "",
    "sourceName": "Source website name",
    "sourceUrl": "https://..."
  }
]`;

    try {
      const interaction = await ai.interactions.create({
        model: apiKeyService.getGeminiModel(),
        input: prompt,
        tools: [{ type: 'google_search' }],
        store: false
      });

      const sources: Array<{ url: string; title?: string }> = [];
      for (const step of interaction.steps ?? []) {
        if (step.type === 'model_output') {
          for (const block of step.content ?? []) {
            if (block.type === 'text') {
              for (const ann of block.annotations ?? []) {
                if (ann.type === 'url_citation' && ann.url) {
                  sources.push({ url: ann.url, title: ann.title });
                }
              }
            }
          }
        }
      }

      const rawText = String(interaction.output_text || '').trim();
      const match = rawText.match(/\[[\s\S]*\]/);
      if (!match) return { leads: [], sources };
      const parsed = JSON.parse(match[0]);
      if (!Array.isArray(parsed)) return { leads: [], sources };

      const nowIso = new Date().toISOString();
      const leads = parsed
        .filter((row) => typeof row?.name === 'string' && row.name.trim().length >= 3)
        .map((row, idx) => ({
          id: `lead_${vertical}_${Date.now()}_${idx}`,
          name: String(row.name).trim().slice(0, 120),
          category: String(row.category || '').trim().slice(0, 80),
          address: String(row.address || 'Jalpaiguri, West Bengal').trim().slice(0, 240),
          locality: extractJalpaiguriLocality(String(row.locality || row.address || '')),
          phone: String(row.phone || '').trim().slice(0, 32),
          openingHoursText: String(row.openingHoursText || '').trim().slice(0, 120),
          source: {
            sourceType: 'gemini_search',
            sourceName: String(row.sourceName || sources[0]?.title || 'Gemini Google Search Grounding').trim(),
            sourceUrl: String(row.sourceUrl || sources[0]?.url || '').trim() || undefined,
            retrievedAt: nowIso,
            sourcePriority: 4
          },
          verificationStatus: 'pending_verification'
        }));

      return { leads, sources };
    } catch (err: any) {
      return { leads: [], sources: [], error: err?.message || 'Gemini search grounding failed.' };
    }
  }

  public startScheduler() {
    if (process.env.VERCEL || process.env.NODE_ENV === 'test') return;
    // Gentle staggered Places-only warm-up on boot (never calls Gemini automatically)
    setTimeout(() => {
      void this.refreshDiscovery('vehicle');
    }, 18_000);
    setTimeout(() => {
      void this.refreshDiscovery('animal');
    }, 28_000);
    setTimeout(() => {
      void this.refreshDiscovery('rentals');
    }, 38_000);
  }
}

export const localServicesDiscoveryService = new LocalServicesDiscoveryService();
