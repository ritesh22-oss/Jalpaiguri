import { FieldValue } from 'firebase-admin/firestore';
import { apiKeyService } from '../apiKeyService';
import { adminServices, isFirestorePermissionError } from '../firebaseAdmin';
import {
  DoctorProfile,
  HealthcareDiscoverySyncState,
  HealthcareEstablishment,
  HealthcareFacilityType
} from '../../src/types/healthcare';
import {
  JALPAIGURI_HEALTH_LOCALITIES,
  classifyDoctorSpecialty,
  facilityTypeLabel
} from '../../src/utils/healthcareShared';

let db: any = null;
try {
  db = adminServices().db;
} catch (err) {
  console.warn('[HealthcareDiscovery] Firebase Admin DB unavailable:', (err as any)?.message || err);
}

const CACHE_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours (well within GMP 30-day cache limit)
const CACHE_DOC_ID = 'jalpaiguri_health_v1';

const NEARBY_TYPE_BATCHES: Array<{ types: string[]; fallbackType: HealthcareFacilityType }> = [
  { types: ['pharmacy', 'drugstore'], fallbackType: 'pharmacy' },
  { types: ['hospital'], fallbackType: 'hospital' },
  { types: ['medical_clinic', 'doctor'], fallbackType: 'private_clinic' },
  { types: ['dental_clinic', 'physiotherapist'], fallbackType: 'private_clinic' }
];

const TARGET_TEXT_QUERIES: Array<{ query: string; fallbackType: HealthcareFacilityType }> = [
  { query: 'Jalpaiguri Government Medical College Hospital', fallbackType: 'government_hospital' },
  { query: 'Jalpaiguri Sadar Hospital', fallbackType: 'government_hospital' },
  { query: 'nursing home Jalpaiguri', fallbackType: 'nursing_home' },
  { query: 'pharmacy medical store Kadamtala Dinbazar Jalpaiguri', fallbackType: 'pharmacy' },
  { query: '24 hour medical store pharmacy Jalpaiguri', fallbackType: 'pharmacy' },
  { query: 'diagnostic centre pathology lab Jalpaiguri', fallbackType: 'diagnostic_centre' },
  { query: 'polyclinic doctor chamber Jalpaiguri', fallbackType: 'polyclinic' },
  { query: 'eye hospital clinic Jalpaiguri', fallbackType: 'private_clinic' },
  { query: 'skin dermatologist clinic Jalpaiguri', fallbackType: 'private_clinic' },
  { query: 'ডাক্তার চেম্বার জলপাইগুড়ি', fallbackType: 'private_clinic' },
  { query: 'ফার্মেসি ওষুধের দোকান জলপাইগুড়ি', fallbackType: 'pharmacy' }
];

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

function extractLocality(address: string, fallback: string): string {
  const known: string[] = [
    ...JALPAIGURI_HEALTH_LOCALITIES.map((l) => l.name),
    'DBC Road',
    'Nutan Para',
    'Shanti Para',
    'Bowbazar',
    'Ashram Para',
    'Babupara',
    'Subhash Pally',
    'Kamarpara',
    'Naya Basti',
    'Silpasamiti Para',
    'Sadar'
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
  return lat >= 26.44 && lat <= 26.60 && lng >= 88.63 && lng <= 88.80;
}

function classifyEstablishmentType(
  name: string,
  primaryType: string,
  types: string[],
  fallback: HealthcareFacilityType
): HealthcareFacilityType {
  const hay = `${name} ${primaryType} ${types.join(' ')}`.toLowerCase();
  if (
    /government|district hospital|sadar hospital|medical college|super speciality|primary health|sub-?centre/.test(hay) &&
    /hospital|medical college|health/.test(hay)
  ) {
    return 'government_hospital';
  }
  if (/nursing home|nursinghome/.test(hay)) return 'nursing_home';
  if (/diagnostic|pathology|xray|x-ray|imaging|scan|ultrasound|\blab\b|laboratory/.test(hay)) {
    return 'diagnostic_centre';
  }
  if (/pharmacy|medical store|chemist|druggist|drugstore|medicine|aushadh|ফার্মেসি|ওষুধ/.test(hay)) {
    return 'pharmacy';
  }
  if (/polyclinic/.test(hay)) return 'polyclinic';
  if (types.includes('hospital') || primaryType === 'hospital' || /\bhospital\b/.test(hay)) {
    return 'hospital';
  }
  if (types.includes('pharmacy') || types.includes('drugstore')) return 'pharmacy';
  if (types.includes('medical_clinic') || types.includes('dental_clinic') || /\bclinic\b|\bchamber\b/.test(hay)) {
    return 'private_clinic';
  }
  return fallback;
}

function parseOpenClose(weekdayDescriptions?: string[]): { open?: string; close?: string; is24Hours?: boolean } {
  if (!Array.isArray(weekdayDescriptions) || weekdayDescriptions.length === 0) return {};
  const sample = weekdayDescriptions.find((d) => /24 hours|\d/.test(d)) || weekdayDescriptions[0];
  const parts = sample.split(':');
  if (parts.length < 2) return {};
  const hours = parts.slice(1).join(':').trim();
  if (/open 24 hours|24 hours/i.test(hours)) {
    return { open: '12:00 AM', close: '11:59 PM', is24Hours: true };
  }
  const range = hours.split(/[–-]/).map((s) => s.trim());
  if (range.length >= 2) {
    return { open: range[0], close: range[1], is24Hours: false };
  }
  return {};
}

function normalizePlace(
  raw: any,
  fallbackLocality: string,
  fallbackType: HealthcareFacilityType,
  nowIso: string
): HealthcareEstablishment | null {
  const lat = raw?.location?.latitude;
  const lng = raw?.location?.longitude;
  const name = String(raw?.displayName?.text || '').trim();
  const placeId = String(raw?.id || '').trim();
  if (!placeId || !name || typeof lat !== 'number' || typeof lng !== 'number') return null;
  if (!isInsideJalpaiguriArea(lat, lng)) return null;

  const address = String(raw?.formattedAddress || raw?.shortFormattedAddress || `${fallbackLocality}, Jalpaiguri`).trim();
  const locality = extractLocality(raw?.shortFormattedAddress || address, fallbackLocality);
  const types: string[] = Array.isArray(raw?.types) ? raw.types : [];
  const type = classifyEstablishmentType(name, String(raw?.primaryType || ''), types, fallbackType);
  const pinMatch = address.match(/\b735\d{3}\b/);
  const weekdayDescriptions: string[] | undefined =
    raw?.regularOpeningHours?.weekdayDescriptions || raw?.currentOpeningHours?.weekdayDescriptions;
  const parsedHours = parseOpenClose(weekdayDescriptions);
  const photoName = raw?.photos?.[0]?.name;

  return {
    id: `gp_${placeId}`,
    placeId,
    name,
    type,
    categoryLabel: facilityTypeLabel(type),
    description: `${raw?.primaryTypeDisplayName?.text || facilityTypeLabel(type)} in ${locality}, Jalpaiguri.`,
    coverPhotoUrl: undefined,
    photoRef: photoName || undefined,
    address,
    locality,
    pincode: pinMatch ? pinMatch[0] : '735101',
    lat,
    lng,
    phone: raw?.nationalPhoneNumber || undefined,
    website: raw?.websiteUri || undefined,
    googleMapsUri: raw?.googleMapsUri || undefined,
    openingHours: weekdayDescriptions
      ? {
          open: parsedHours.open,
          close: parsedHours.close,
          weekdayDescriptions
        }
      : undefined,
    isOpenNow:
      typeof raw?.currentOpeningHours?.openNow === 'boolean'
        ? raw.currentOpeningHours.openNow
        : undefined,
    is24Hours: parsedHours.is24Hours === true ? true : undefined,
    hasEmergency: type === 'government_hospital' || /emergency|trauma|casualty/i.test(name),
    rating: typeof raw?.rating === 'number' ? raw.rating : undefined,
    reviewCount: typeof raw?.userRatingCount === 'number' ? raw.userRatingCount : undefined,
    isVerified: false,
    verificationStatus: 'pending_verification',
    published: true,
    source: {
      sourceType: 'google_places',
      sourceName: 'Google Places API (New)',
      sourceUrl: raw?.googleMapsUri || undefined,
      retrievedAt: nowIso,
      verificationStatus: 'pending_verification'
    },
    sourcePriority: 4,
    createdAt: nowIso,
    updatedAt: nowIso
  };
}

class HealthcareDiscoveryService {
  private establishments: HealthcareEstablishment[] = [];
  private doctorLeads: DoctorProfile[] = [];
  private syncState: HealthcareDiscoverySyncState = {
    lastRefreshedAt: null,
    totalEstablishments: 0,
    totalDoctorLeads: 0,
    sourcesUsed: [],
    failedRequests: 0,
    lastError: null,
    isRefreshing: false,
    note: 'Discovers publicly listed healthcare providers within Jalpaiguri. Auto-discovered doctor records remain pending verification until reviewed by an administrator.'
  };
  private refreshPromise: Promise<{
    establishments: HealthcareEstablishment[];
    doctorLeads: DoctorProfile[];
    syncState: HealthcareDiscoverySyncState;
  }> | null = null;
  private schedulerTimer: NodeJS.Timeout | null = null;
  private firestoreAvailable = Boolean(db);

  public getSyncState(): HealthcareDiscoverySyncState {
    return { ...this.syncState };
  }

  public isCacheStale(): boolean {
    if (!this.syncState.lastRefreshedAt || this.establishments.length === 0) return true;
    return Date.now() - new Date(this.syncState.lastRefreshedAt).getTime() > CACHE_TTL_MS;
  }

  public async loadFromFirestore(): Promise<void> {
    if (!db || !this.firestoreAvailable) return;
    try {
      const snap = await db.collection('healthcare_discovery_cache').doc(CACHE_DOC_ID).get();
      if (snap.exists) {
        const data = snap.data();
        if (Array.isArray(data?.establishments)) {
          this.establishments = data.establishments;
        }
        if (Array.isArray(data?.doctorLeads)) {
          this.doctorLeads = data.doctorLeads;
        }
        this.syncState = {
          ...this.syncState,
          lastRefreshedAt: data?.lastRefreshedAt || null,
          totalEstablishments: this.establishments.length,
          totalDoctorLeads: this.doctorLeads.length,
          sourcesUsed: Array.isArray(data?.sourcesUsed) ? data.sourcesUsed : [],
          failedRequests: Number(data?.failedRequests || 0),
          isRefreshing: false
        };
      }
    } catch (err) {
      if (isFirestorePermissionError(err)) {
        this.firestoreAvailable = false;
        console.info('[HealthcareDiscovery] Firestore Admin cache unavailable; using in-memory cache.');
      } else {
        console.warn('[HealthcareDiscovery] Failed to load Firestore cache:', (err as any)?.message || err);
      }
    }
  }

  public async getCachedDirectory() {
    if (this.establishments.length === 0 && this.doctorLeads.length === 0) {
      await this.loadFromFirestore();
    }
    return {
      establishments: this.establishments,
      doctorLeads: this.doctorLeads,
      syncState: this.getSyncState()
    };
  }

  public async getEstablishmentById(id: string): Promise<HealthcareEstablishment | null> {
    if (this.establishments.length === 0) {
      await this.loadFromFirestore();
    }
    const clean = id.replace(/^gp_/, '');
    return this.establishments.find((e) => e.id === id || e.placeId === clean || e.placeId === id) || null;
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
    if (!resp.ok) throw new Error(`searchNearby HTTP ${resp.status}`);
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
            radius: 8500
          }
        }
      })
    });
    if (!resp.ok) throw new Error(`searchText HTTP ${resp.status}`);
    const data = await resp.json().catch(() => ({}));
    return Array.isArray(data?.places) ? data.places : [];
  }

  /**
   * Uses Gemini Interactions API with Google Search grounding to discover publicly listed
   * real doctors practicing in Jalpaiguri. Never fabricates missing details.
   * All results are placed in pending_verification status for admin review.
   */
  public async discoverDoctorsWithGeminiSearch(options?: {
    specialty?: string;
    locality?: string;
    query?: string;
  }): Promise<{
    candidates: DoctorProfile[];
    sources: Array<{ url: string; title?: string }>;
    error?: string;
  }> {
    if (!apiKeyService.hasGeminiKey()) {
      return {
        candidates: [],
        sources: [],
        error: 'GEMINI_API_KEY is not configured on the server.'
      };
    }

    const ai = await apiKeyService.getGeminiClientAsync();
    if (!ai) {
      return { candidates: [], sources: [], error: 'Unable to initialize Gemini client.' };
    }

    const specText = options?.specialty && options.specialty !== 'All' ? options.specialty : 'various specialties';
    const locText = options?.locality ? `${options.locality}, Jalpaiguri` : 'Jalpaiguri, West Bengal';
    const userPrompt = options?.query
      ? `Search the web for REAL, publicly listed doctors matching "${options.query}" in Jalpaiguri, West Bengal.`
      : `Search the web (official hospital directories, Jalpaiguri Medical College, nursing homes, Practo/Lybrate/Justdial/public clinic listings, Bengali and English sources) for REAL, publicly listed ${specText} doctors practicing in ${locText}.`;

    const instruction = `${userPrompt}
STRICT RULES:
- Return ONLY real doctors explicitly confirmed in live web search results.
- NEVER invent, guess, or fabricate doctor names, qualifications, registration numbers, consultation fees, phone numbers, timings, or addresses.
- Leave any unconfirmed field as empty string "" or null.
- Return a strict JSON array ONLY (no markdown fences) with objects of shape:
[
  {
    "name": "Dr. Full Name",
    "qualifications": "MBBS, MD ...",
    "specialty": "Cardiologist",
    "registrationNumber": "",
    "experienceText": "",
    "primaryChamberName": "Hospital / Pharmacy / Clinic Name",
    "address": "Full address if found",
    "locality": "Kadamtala / Dinbazar / Hospital Para / etc.",
    "phone": "",
    "feeText": "",
    "sourceName": "Website name where listed",
    "sourceUrl": "https://..."
  }
]`;

    try {
      const interaction = await ai.interactions.create({
        model: apiKeyService.getGeminiModel(),
        input: instruction,
        tools: [{ type: 'google_search' }],
        store: false
      });

      const groundedSources: Array<{ url: string; title?: string }> = [];
      for (const step of interaction.steps ?? []) {
        if (step.type === 'model_output') {
          for (const block of step.content ?? []) {
            if (block.type === 'text') {
              for (const ann of block.annotations ?? []) {
                if (ann.type === 'url_citation' && ann.url) {
                  groundedSources.push({ url: ann.url, title: ann.title });
                }
              }
            }
          }
        }
      }

      const rawText = String(interaction.output_text || '').trim();
      const jsonMatch = rawText.match(/\[[\s\S]*\]/);
      if (!jsonMatch) {
        return { candidates: [], sources: groundedSources };
      }

      const parsed = JSON.parse(jsonMatch[0]);
      if (!Array.isArray(parsed)) {
        return { candidates: [], sources: groundedSources };
      }

      const nowIso = new Date().toISOString();
      const dedup = new Map<string, DoctorProfile>();
      for (const row of parsed) {
        const name = String(row?.name || '').trim();
        if (!name || name.length < 4 || !/dr\.?|doctor/i.test(name)) continue;
        const normKey = name.toLowerCase().replace(/^dr\.?\s*/, '').replace(/[^a-z0-9]/g, '');
        if (!normKey || dedup.has(normKey)) continue;

        const specialty = classifyDoctorSpecialty(String(row?.specialty || row?.qualifications || ''));
        const sourceUrl = String(row?.sourceUrl || groundedSources[0]?.url || '').trim() || undefined;
        const sourceName = String(row?.sourceName || groundedSources[0]?.title || 'Gemini Google Search Grounding').trim();

        dedup.set(normKey, {
          id: `lead_${normKey.slice(0, 32)}`,
          name,
          qualifications: String(row?.qualifications || '').trim(),
          specialty,
          specialties: [specialty],
          registrationNumber: String(row?.registrationNumber || '').trim() || undefined,
          experienceText: String(row?.experienceText || '').trim() || undefined,
          primaryChamberName: String(row?.primaryChamberName || '').trim() || undefined,
          address: String(row?.address || '').trim() || undefined,
          locality: extractLocality(String(row?.address || ''), String(row?.locality || 'Jalpaiguri')),
          phone: String(row?.phone || '').trim() || undefined,
          feeText: String(row?.feeText || '').trim() || undefined,
          isVerified: false,
          verificationStatus: 'pending_verification',
          published: false,
          source: {
            sourceType: 'gemini_search',
            sourceName,
            sourceUrl,
            retrievedAt: nowIso,
            verificationStatus: 'pending_verification',
            confidence: sourceUrl ? 'medium' : 'low'
          },
          sourcePriority: 4,
          createdAt: nowIso,
          updatedAt: nowIso
        });
      }

      return { candidates: Array.from(dedup.values()), sources: groundedSources };
    } catch (err: any) {
      console.warn('[HealthcareDiscovery] Gemini doctor search failed:', err?.message || err);
      return {
        candidates: [],
        sources: [],
        error: err?.message || 'Gemini Google Search grounding discovery failed.'
      };
    }
  }

  public async refreshDiscovery(options?: {
    force?: boolean;
    includeGeminiDoctors?: boolean;
  }) {
    if (this.refreshPromise) return this.refreshPromise;
    if (!options?.force && !this.isCacheStale()) {
      return {
        establishments: this.establishments,
        doctorLeads: this.doctorLeads,
        syncState: this.getSyncState()
      };
    }

    const apiKey = apiKeyService.getGoogleMapsApiKey();
    if (!apiKey) {
      this.syncState = {
        ...this.syncState,
        lastError: 'GOOGLE_MAPS_API_KEY is not configured on the server.',
        isRefreshing: false
      };
      return {
        establishments: this.establishments,
        doctorLeads: this.doctorLeads,
        syncState: this.getSyncState()
      };
    }

    this.syncState = { ...this.syncState, isRefreshing: true, lastError: null };

    this.refreshPromise = (async () => {
      const nowIso = new Date().toISOString();
      const dedupByPlaceId = new Map<string, HealthcareEstablishment>();
      const sourcesUsed = new Set<string>(['Google Places API (New)']);
      let failedRequests = 0;

      // 1. Multi-locality Google Places Nearby search
      const tasks: Array<Promise<void>> = [];
      for (const center of JALPAIGURI_HEALTH_LOCALITIES) {
        for (const batch of NEARBY_TYPE_BATCHES) {
          tasks.push(
            this.queryGoogleNearby(apiKey, center.lat, center.lng, center.radiusMeters, batch.types)
              .then((places) => {
                for (const p of places) {
                  const norm = normalizePlace(p, center.name, batch.fallbackType, nowIso);
                  if (norm && !dedupByPlaceId.has(norm.placeId!)) {
                    dedupByPlaceId.set(norm.placeId!, norm);
                  }
                }
              })
              .catch(() => {
                failedRequests += 1;
              })
          );
        }
      }

      for (let i = 0; i < tasks.length; i += 6) {
        await Promise.allSettled(tasks.slice(i, i + 6));
      }

      // 2. Targeted English & Bengali text queries
      for (let i = 0; i < TARGET_TEXT_QUERIES.length; i += 4) {
        const chunk = TARGET_TEXT_QUERIES.slice(i, i + 4);
        await Promise.allSettled(
          chunk.map((item) =>
            this.queryGoogleText(apiKey, item.query)
              .then((places) => {
                for (const p of places) {
                  const norm = normalizePlace(p, 'Jalpaiguri', item.fallbackType, nowIso);
                  if (norm && !dedupByPlaceId.has(norm.placeId!)) {
                    dedupByPlaceId.set(norm.placeId!, norm);
                  }
                }
              })
              .catch(() => {
                failedRequests += 1;
              })
          )
        );
      }

      const discoveredEst = Array.from(dedupByPlaceId.values());

      if (discoveredEst.length === 0 && this.establishments.length > 0) {
        this.syncState = {
          ...this.syncState,
          failedRequests,
          lastError: 'Temporary discovery failure; retaining previous verified cache.',
          isRefreshing: false
        };
        return {
          establishments: this.establishments,
          doctorLeads: this.doctorLeads,
          syncState: this.getSyncState()
        };
      }

      // 3. Optional Gemini Search grounding pass for doctor leads (admin triggered or initial populate)
      let nextDoctorLeads = this.doctorLeads;
      if (options?.includeGeminiDoctors && apiKeyService.hasGeminiKey()) {
        const res = await this.discoverDoctorsWithGeminiSearch({ specialty: 'All' });
        if (res.candidates.length > 0) {
          sourcesUsed.add('Gemini Google Search Grounding');
          const mergedLeads = new Map<string, DoctorProfile>();
          for (const oldLead of nextDoctorLeads) mergedLeads.set(oldLead.id, oldLead);
          for (const newLead of res.candidates) {
            if (!mergedLeads.has(newLead.id)) mergedLeads.set(newLead.id, newLead);
          }
          nextDoctorLeads = Array.from(mergedLeads.values());
        }
      }

      discoveredEst.sort((a, b) => a.name.localeCompare(b.name));
      this.establishments = discoveredEst;
      this.doctorLeads = nextDoctorLeads;

      this.syncState = {
        lastRefreshedAt: nowIso,
        totalEstablishments: discoveredEst.length,
        totalDoctorLeads: nextDoctorLeads.length,
        sourcesUsed: Array.from(sourcesUsed),
        failedRequests,
        lastError: failedRequests > 0 ? `${failedRequests} partial discovery requests failed.` : null,
        isRefreshing: false,
        note: 'Covers online-discoverable healthcare providers in Jalpaiguri. Admin-verified Firestore records always take priority.'
      };

      if (db && this.firestoreAvailable && (discoveredEst.length > 0 || nextDoctorLeads.length > 0)) {
        try {
          await db.collection('healthcare_discovery_cache').doc(CACHE_DOC_ID).set(
            {
              establishments: discoveredEst,
              doctorLeads: nextDoctorLeads,
              lastRefreshedAt: nowIso,
              totalEstablishments: discoveredEst.length,
              totalDoctorLeads: nextDoctorLeads.length,
              sourcesUsed: this.syncState.sourcesUsed,
              failedRequests,
              updatedAt: FieldValue.serverTimestamp()
            },
            { merge: true }
          );
          await db.collection('healthcare_sync_state').doc('latest').set(
            {
              ...this.syncState,
              updatedAt: FieldValue.serverTimestamp()
            },
            { merge: true }
          );
        } catch (err) {
          if (isFirestorePermissionError(err)) {
            this.firestoreAvailable = false;
            console.info('[HealthcareDiscovery] Firestore Admin cache unavailable; using in-memory cache.');
          } else {
            console.warn('[HealthcareDiscovery] Firestore cache persist failed:', (err as any)?.message || err);
          }
        }
      }

      return {
        establishments: this.establishments,
        doctorLeads: this.doctorLeads,
        syncState: this.getSyncState()
      };
    })().finally(() => {
      this.refreshPromise = null;
    });

    return this.refreshPromise;
  }

  public startScheduler(): void {
    if (this.schedulerTimer || process.env.NODE_ENV === 'test') return;
    setTimeout(() => {
      void this.loadFromFirestore()
        .then(() => {
          if (this.isCacheStale()) {
            // Conservative automatic refresh: Places only (Gemini doctor discovery triggered by admin to preserve quota)
            void this.refreshDiscovery({ includeGeminiDoctors: false }).catch((err) => {
              console.warn('[HealthcareDiscovery] Scheduled refresh failed:', err?.message || err);
            });
          }
        })
        .catch((err) => {
          console.warn('[HealthcareDiscovery] Initial cache load failed:', err?.message || err);
        });
    }, 12000);

    this.schedulerTimer = setInterval(() => {
      if (this.isCacheStale()) {
        void this.refreshDiscovery({ includeGeminiDoctors: false }).catch((err) => {
          console.warn('[HealthcareDiscovery] Periodic refresh failed:', err?.message || err);
        });
      }
    }, CACHE_TTL_MS);
  }
}

export const healthcareDiscoveryService = new HealthcareDiscoveryService();
