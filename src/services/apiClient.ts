import { nativePlaces } from './nativePlaces';
import { apiBaseUrl } from '../lib/apiUrl';
import { isReadOnlyApiRequest } from '../utils/apiOperations';
import { assertProductionOperation, isDeveloperTestMode } from '../lib/developerTestMode';
import { auth, fetchWithFirebaseToken } from '../lib/firebase';

/**
 * Centralized Client Utility for Making Authorized API Requests
 * 
 * Capabilities:
 * - Automatically attaches Firebase Auth tokens (`Authorization: Bearer <token>`)
 * - Configures request timeouts and abort controllers
 * - Provides typed methods for Gemini AI and Google Maps / Places services
 * - Graceful error handling and network resilience
 */

export interface ApiRequestOptions extends RequestInit {
  timeoutMs?: number;
  skipAuth?: boolean;
}

export class ApiClientError extends Error {
  public status: number;
  public endpoint: string;
  public data?: any;

  constructor(message: string, status: number, endpoint: string, data?: any) {
    super(message);
    this.name = 'ApiClientError';
    this.status = status;
    this.endpoint = endpoint;
    this.data = data;
  }
}

function userFacingApiError(status: number, endpoint: string, message: string): string {
  const isMaps = /places|reverse-geocode|routes|streetview|maps-key/i.test(endpoint);
  if (!isMaps) return message;
  if (/quota|rate limit|resource exhausted|429/i.test(message) || status === 429) return 'Map search is busy right now. Please retry shortly.';
  if (/not found|zero results|address unavailable|no named address/i.test(message) || status === 404) return 'No verified place name was found here. Try selecting a nearby road or landmark.';
  if (/offline|network|fetch|timeout|temporarily unavailable|server|invalid json/i.test(message) || status >= 500 || status === 0) return 'Map lookup is temporarily unavailable. Please retry.';
  if (status === 401 || status === 403) return 'Map lookup is not available right now. Please retry later.';
  return 'We could not identify that place. Please select it again.';
}

export interface ApiKeysStatusResponse {
  gemini: {
    configured: boolean;
    model: string;
    initialized: boolean;
  };
  googleMaps: {
    configured: boolean;
    service: string;
    hasPublicLoaderKey: boolean;
  };
  timestamp: string;
}

export interface PlacePhotoParams {
  placeId?: string;
  name?: string;
  width?: number;
  height?: number;
}

export interface PlacePhotoResponse {
  photoUrl: string | null;
  attribution?: string;
  hasPhoto: boolean;
  cached?: boolean;
  message?: string;
}

export interface PlaceImageGenerateParams {
  placeId?: string;
  name: string;
  category?: string;
  subcategory?: string;
  address?: string;
}

export interface PlaceImageGenerateResponse {
  imageUrl: string | null;
  attribution?: string;
  imageSource?: string;
  cached?: boolean;
  error?: string;
}

export interface NearbyPoiSummary {
  placeId: string;
  name: string;
  category: string;
  primaryType?: string;
  address?: string;
  formattedAddress?: string;
  lat: number;
  lng: number;
  distanceMeters: number;
  rating?: number;
  userRatingCount?: number;
  googleMapsUri?: string;
}

export interface ReverseGeocodeResponse {
  areaChoices?: string[];
  addressEvidence?: boolean;
  sublocalityLevels?: string[];
  neighbourhood?: string;
  houseNumber?: string;
  premise?: string;
  subpremise?: string;
  sublocality?: string;
  success: boolean;
  lat: number;
  lng: number;
  kind?: 'poi' | 'road' | 'locality' | 'coordinate';
  title?: string;
  category?: string;
  name: string;
  locality: string;
  city: string;
  district: string;
  state: string;
  country: string;
  pincode: string;
  road?: string;
  placeId?: string;
  primaryPlace?: {
    placeId?: string;
    name: string;
    category?: string;
    address?: string;
    rating?: number;
    userRatingCount?: number;
    googleMapsUri?: string;
    openNow?: boolean;
  } | null;
  nearbyPlaces?: NearbyPoiSummary[];
  landmarks?: Array<{
    name: string;
    description?: string;
    distanceMeters?: number;
    placeId?: string;
  }>;
  rawAddress?: any;
  source: string;
}

export interface GooglePlaceNewResult {
  id: string;
  displayName?: { text: string; languageCode?: string };
  formattedAddress?: string;
  shortFormattedAddress?: string;
  location?: { latitude: number; longitude: number };
  primaryType?: string;
  primaryTypeDisplayName?: { text: string };
  types?: string[];
  rating?: number;
  userRatingCount?: number;
  googleMapsUri?: string;
  currentOpeningHours?: { openNow?: boolean };
}

export interface AutocompletePredictionItem {
  placePrediction?: {
    placeId: string;
    text?: { text: string };
    structuredFormat?: {
      mainText?: { text: string };
      secondaryText?: { text: string };
    };
    types?: string[];
    distanceMeters?: number;
  };
}

export interface RoutesComputeRequest {
  origin: { lat: number; lng: number };
  destination: { lat: number; lng: number };
  travelMode?: 'DRIVE' | 'WALK' | 'TWO_WHEELER' | 'BICYCLE';
  computeAlternativeRoutes?: boolean;
  languageCode?: 'en' | 'bn';
}

export interface RouteStepSummary {
  distanceMeters?: number;
  staticDuration?: string;
  navigationInstruction?: {
    maneuver?: string;
    instructions?: string;
  };
  startLocation?: { latLng?: { latitude: number; longitude: number } };
  endLocation?: { latLng?: { latitude: number; longitude: number } };
}

export interface RoutesComputeResponse {
  routes?: Array<{
    description?: string;
    routeLabels?: string[];
    distanceMeters?: number;
    duration?: string;
    polyline?: { encodedPolyline?: string };
    viewport?: {
      low?: { latitude: number; longitude: number };
      high?: { latitude: number; longitude: number };
    };
    legs?: Array<{
      distanceMeters?: number;
      duration?: string;
      steps?: RouteStepSummary[];
    }>;
  }>;
}

export interface StreetViewMetadataResponse {
  available: boolean;
  status: string;
  panoId?: string | null;
  lat?: number;
  lng?: number;
  date?: string | null;
  copyright?: string;
  distanceFromQueryMeters?: number;
  nearestPano?: {
    panoId?: string | null;
    lat: number;
    lng: number;
    date?: string | null;
    copyright?: string;
    distanceFromQueryMeters?: number;
  } | null;
  error?: string;
}

export interface JourneyPreviewStop {
  stopIndex: number;
  role: 'START' | 'WAYPOINT' | 'DESTINATION';
  label: string;
  lat: number;
  lng: number;
  panoLat: number | null;
  panoLng: number | null;
  panoId: string | null;
  streetViewAvailable: boolean;
  headingDegrees: number;
  captureDate: string | null;
  copyright: string | null;
  distanceFromStartMeters: number;
}

export interface JourneyPreviewResponse {
  stops: JourneyPreviewStop[];
  coveredCount: number;
  totalStops: number;
  metadataDenied?: boolean;
}

class ApiClient {
  private defaultTimeoutMs = 20000;

  /**
   * Resolve API base URL from Vite or Expo environment variables,
   * with automatic fallback to production backend for Android WebView / PWA.
   */
  private getBaseUrl(): string {
    return apiBaseUrl();
  }

  /**
   * Centralized HTTP request execution
   */
  public async request<T>(endpoint: string, options: ApiRequestOptions = {}): Promise<T> {
    const { timeoutMs = this.defaultTimeoutMs, skipAuth = false, headers = {}, signal: externalSignal, ...fetchOptions } = options;

    const controller = new AbortController();
    let didTimeout = false;
    const timeoutId = setTimeout(() => {
      didTimeout = true;
      controller.abort();
    }, timeoutMs);

    const onExternalAbort = () => controller.abort();
    if (externalSignal) {
      if (externalSignal.aborted) {
        clearTimeout(timeoutId);
        throw new ApiClientError('Request cancelled', 499, endpoint);
      }
      externalSignal.addEventListener('abort', onExternalAbort, { once: true });
    }

    const baseUrl = this.getBaseUrl();
    const targetUrl = endpoint.startsWith('http://') || endpoint.startsWith('https://')
      ? endpoint
      : `${baseUrl}${endpoint.startsWith('/') ? '' : '/'}${endpoint}`;

    const mergedHeaders: Record<string, string> = {
      'Content-Type': 'application/json',
      'Accept': 'application/json',
      ...(headers as Record<string, string>)
    };

    const isOwnApi = !/^https?:/i.test(endpoint) || targetUrl.startsWith(`${baseUrl}/api/`) && Boolean(baseUrl);
    const user = skipAuth || !isOwnApi ? null : auth.currentUser;
    if (isDeveloperTestMode()) mergedHeaders['X-MYJPG-Test-Mode'] = 'true';
    try {
      if (!isReadOnlyApiRequest(String(fetchOptions.method || 'GET'), targetUrl)) assertProductionOperation();
      const init = { ...fetchOptions, headers: mergedHeaders, signal: controller.signal };
      const response = user ? await fetchWithFirebaseToken(targetUrl, init, user) : await fetch(targetUrl, init);

      clearTimeout(timeoutId);
      if (externalSignal) externalSignal.removeEventListener('abort', onExternalAbort);

      if (!response.ok) {
        const body = await response.text();
        let errData: any = null;
        try { errData = JSON.parse(body); } catch { /* Vercel also returns plain text. */ }
        if (/^A server error has occurred\s+FUNCTION_INVOCATION_FAILED/.test(body)) {
          console.warn('MYJPG function invocation failed', {
            method: fetchOptions.method || 'GET', path: endpoint.split('?')[0],
            origin: globalThis.location?.origin, requestId: response.headers.get('x-vercel-id')
          });
        }

        const isMapsEndpoint = /places|reverse-geocode|routes|streetview|maps-key/i.test(endpoint);
        const hasUpstreamQuotaSignal = Boolean(
          errData?.googleStatus === 'RESOURCE_EXHAUSTED' ||
          errData?.error?.status === 'RESOURCE_EXHAUSTED' ||
          errData?.code === 'RESOURCE_EXHAUSTED' ||
          errData?.code === 'OVER_QUERY_LIMIT' ||
          errData?.code === 'OVER_DAILY_LIMIT' ||
          errData?.status === 'RESOURCE_EXHAUSTED'
        );
        if (typeof window !== 'undefined' && isMapsEndpoint && hasUpstreamQuotaSignal) {
          window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
        }

        const logError = response.status === 429 ? console.warn : console.error;
        logError('MYJPG API ERROR', {
          endpoint,
          status: response.status,
          statusText: response.statusText,
          googleStatus: errData?.googleStatus || errData?.error?.status,
          message: errData?.error?.message || errData?.error || errData?.message
        });

        const rawErr = errData?.error || errData?.message;
        const parsedMsg = typeof rawErr === 'string' ? rawErr : rawErr?.message;
        let errorMsg = parsedMsg;
        if (!errorMsg) {
          if (response.status === 400) errorMsg = `Invalid request parameters (${endpoint})`;
          else if (response.status === 401 || response.status === 403) errorMsg = `Authorization or API restriction issue (${response.status})`;
          else if (response.status === 404) errorMsg = `Maps service endpoint unavailable (404) on backend — redeploy latest server for ${endpoint}`;
          else if (response.status === 429) errorMsg = `API rate or quota limit reached (429)`;
          else if (response.status >= 500) errorMsg = `Server or Google service error (${response.status})`;
          else errorMsg = `API request to ${endpoint} failed with status ${response.status}`;
        }

        throw new ApiClientError(userFacingApiError(response.status, endpoint, errorMsg), response.status, endpoint, errData);
      }

      try {
        return (await response.json()) as T;
      } catch {
        throw new ApiClientError(userFacingApiError(502, endpoint, 'Invalid JSON response'), 502, endpoint);
      }
    } catch (err: any) {
      clearTimeout(timeoutId);
      if (externalSignal) externalSignal.removeEventListener('abort', onExternalAbort);
      if (err?.name === 'AbortError') {
        if (didTimeout) {
          throw new ApiClientError(userFacingApiError(408, endpoint, 'Request timed out'), 408, endpoint);
        }
        throw new ApiClientError('Request cancelled', 499, endpoint);
      }
      if (err instanceof ApiClientError) {
        throw err;
      }
      console.warn('MYJPG transport failed', {
        method: fetchOptions.method || 'GET', path: endpoint.split('?')[0],
        origin: globalThis.location?.origin, exception: err?.name, message: err?.message
      });
      const isOffline = typeof navigator !== 'undefined' && navigator.onLine === false;
      throw new ApiClientError(
        userFacingApiError(0, endpoint, isOffline ? 'No internet connection detected.' : err?.message || 'Network failure'),
        0,
        endpoint
      );
    }
  }

  // Convenience HTTP Methods
  public get<T>(endpoint: string, options?: ApiRequestOptions): Promise<T> {
    return this.request<T>(endpoint, { ...options, method: 'GET' });
  }

  public post<T>(endpoint: string, body?: any, options?: ApiRequestOptions): Promise<T> {
    return this.request<T>(endpoint, {
      ...options,
      method: 'POST',
      body: body !== undefined ? JSON.stringify(body) : undefined
    });
  }

  public put<T>(endpoint: string, body?: any, options?: ApiRequestOptions): Promise<T> {
    return this.request<T>(endpoint, {
      ...options,
      method: 'PUT',
      body: body !== undefined ? JSON.stringify(body) : undefined
    });
  }

  public delete<T>(endpoint: string, options?: ApiRequestOptions): Promise<T> {
    return this.request<T>(endpoint, { ...options, method: 'DELETE' });
  }

  // ==========================================
  // GOOGLE MAPS & PLACES AUTHORIZED METHODS
  // ==========================================

  /**
   * Retrieve Google Maps configuration / API key for JavaScript SDK Loader
   */
  public async getGoogleMapsKey(): Promise<{ apiKey: string }> {
    try {
      return await this.get<{ apiKey: string }>('/api/config/maps-key');
    } catch {
      return { apiKey: '' };
    }
  }

  /**
   * Fetch place photo via server-side Google Places API (New) proxy
   */
  public getPlacePhoto(params: PlacePhotoParams): Promise<PlacePhotoResponse> {
    const searchParams = new URLSearchParams();
    if (params.placeId) searchParams.set('placeId', params.placeId);
    if (params.name) searchParams.set('name', params.name);
    if (params.width) searchParams.set('width', params.width.toString());
    if (params.height) searchParams.set('height', params.height.toString());

    return this.get<PlacePhotoResponse>(`/api/places/photo?${searchParams.toString()}`);
  }

  /**
   * Request Gemini place image generation fallback
   */
  public generatePlaceImage(params: PlaceImageGenerateParams): Promise<PlaceImageGenerateResponse> {
    return this.post<PlaceImageGenerateResponse>('/api/places/generate-image', params);
  }

  /**
   * Fetch place details via server-side Google Places API (New) proxy
   */
  public getPlaceDetails(
    placeId: string,
    options?: { sessionToken?: string; language?: 'en' | 'bn'; signal?: AbortSignal; locationOnly?: boolean }
  ): Promise<any> {
    const native = nativePlaces<any>('details', {placeId, sessionToken: options?.sessionToken, languageCode: options?.language}, options?.signal);
    if (native) return native;
    const sp = new URLSearchParams();
    if (options?.sessionToken) sp.set('sessionToken', options.sessionToken);
    if (options?.locationOnly) sp.set('fields', 'location');
    if (options?.language) sp.set('language', options.language);
    const qs = sp.toString();
    return this.get<any>(`/api/places/details/${encodeURIComponent(placeId)}${qs ? `?${qs}` : ''}`, {
      skipAuth: true,
      signal: options?.signal
    });
  }

  /**
   * Programmatic Places API (New) Autocomplete (Jalpaiguri-scoped)
   */
  public autocompletePlaces(
    params: {
      input: string;
      sessionToken?: string;
      languageCode?: 'en' | 'bn';
      restrictToJalpaiguri?: boolean;
      origin?: { lat: number; lng: number };
    },
    options?: { signal?: AbortSignal }
  ): Promise<{ suggestions?: AutocompletePredictionItem[] }> {
    const native = nativePlaces<{suggestions?: AutocompletePredictionItem[]}>('autocomplete', params, options?.signal);
    if (native) return native;
    return this.post<{ suggestions?: AutocompletePredictionItem[] }>('/api/places/autocomplete', params, {
      skipAuth: true,
      signal: options?.signal
    });
  }

  /**
   * High-accuracy server-side reverse geocoding + nearby POI identification
   */
  public reverseGeocode(
    lat: number,
    lng: number,
    options?: { placeId?: string; language?: 'en' | 'bn'; signal?: AbortSignal; preferServer?: boolean }
  ): Promise<ReverseGeocodeResponse> {
    const native = !options?.preferServer && !options?.placeId && nativePlaces<ReverseGeocodeResponse>('reverse', {lat, lng, languageCode: options?.language}, options?.signal);
    if (native) return native;
    const sp = new URLSearchParams({ lat: String(lat), lng: String(lng) });
    if (options?.placeId) sp.set('placeId', options.placeId);
    if (options?.language) sp.set('language', options.language);
    return this.get<ReverseGeocodeResponse>(`/api/location/reverse-geocode?${sp.toString()}`, {
      skipAuth: true,
      signal: options?.signal
    });
  }

  /**
   * Search places using Places API (New) Text Search proxy
   */
  public searchPlacesText(
    params: {
      textQuery: string;
      lat?: number;
      lng?: number;
      radiusMeters?: number;
      includedType?: string;
      maxResultCount?: number;
      languageCode?: 'en' | 'bn';
      restrictToJalpaiguri?: boolean;
    },
    options?: { signal?: AbortSignal }
  ): Promise<{ places?: GooglePlaceNewResult[] }> {
    const native = nativePlaces<{places?: GooglePlaceNewResult[]}>('search', params, options?.signal);
    if (native) return native;
    return this.post<{ places?: GooglePlaceNewResult[] }>('/api/places/search-text', params, {
      skipAuth: true,
      signal: options?.signal
    });
  }

  /**
   * Search places located along an encoded route polyline
   */
  public searchPlacesAlongRoute(
    params: {
      encodedPolyline: string;
      textQuery?: string;
      origin?: { lat: number; lng: number };
      maxResultCount?: number;
      languageCode?: 'en' | 'bn';
    },
    options?: { signal?: AbortSignal }
  ): Promise<{ places?: GooglePlaceNewResult[] }> {
    return this.post<{ places?: GooglePlaceNewResult[] }>('/api/places/along-route', params, {
      skipAuth: true,
      signal: options?.signal
    });
  }

  /**
   * Search nearby places using Places API (New) Nearby Search proxy
   */
  public searchPlacesNearby(
    params: {
      lat: number;
      lng: number;
      radiusMeters?: number;
      includedTypes?: string[];
      maxResultCount?: number;
      rankPreference?: 'DISTANCE' | 'POPULARITY';
      languageCode?: 'en' | 'bn';
    },
    options?: { signal?: AbortSignal }
  ): Promise<{ places?: GooglePlaceNewResult[] }> {
    return this.post<{ places?: GooglePlaceNewResult[] }>('/api/places/search-nearby', params, {
      skipAuth: true,
      signal: options?.signal
    });
  }

  /**
   * Compute turn-by-turn route using official Google Routes API v2 proxy
   */
  public autocomplete = this.autocompletePlaces;
  public searchPlaces = this.searchPlacesText;
  public searchNearby = this.searchPlacesNearby;
  public calculateRoute = this.computeRoute;

  public async geocodeAddress(address: string, options?: { signal?: AbortSignal }) {
    const textQuery = address.trim();
    if (!textQuery) throw new Error('Enter an address.');
    const result = await this.searchPlacesText({ textQuery, maxResultCount: 1, restrictToJalpaiguri: false }, options);
    const place = result.places?.[0];
    if (!place?.location) throw new Error('No matching address found.');
    return { lat: place.location.latitude, lng: place.location.longitude, address: place.formattedAddress, placeId: place.id };
  }

  public computeRoute(params: RoutesComputeRequest, options?: { signal?: AbortSignal }): Promise<RoutesComputeResponse> {
    return this.post<RoutesComputeResponse>('/api/routes/compute', params, {
      skipAuth: true,
      signal: options?.signal
    });
  }

  /**
   * Check authentic Google Street View panorama availability at coordinates
   */
  public getStreetViewMetadata(
    lat: number,
    lng: number,
    options?: { radius?: number; source?: 'outdoor' | 'default'; signal?: AbortSignal }
  ): Promise<StreetViewMetadataResponse> {
    const sp = new URLSearchParams({
      lat: String(lat),
      lng: String(lng),
      radius: String(options?.radius ?? 80)
    });
    if (options?.source) sp.set('source', options.source);
    return this.get<StreetViewMetadataResponse>(`/api/streetview/metadata?${sp.toString()}`, {
      skipAuth: true,
      signal: options?.signal
    });
  }

  /**
   * Build ordered Street View panorama stops along a route polyline
   */
  public getJourneyStreetPreview(
    params: {
      encodedPolyline: string;
      originName?: string;
      destinationName?: string;
      maxStops?: number;
    },
    options?: { signal?: AbortSignal }
  ): Promise<JourneyPreviewResponse> {
    return this.post<JourneyPreviewResponse>('/api/streetview/journey-preview', params, {
      skipAuth: true,
      signal: options?.signal
    });
  }

  // ==========================================
  // API KEY SERVICE STATUS & HEALTH
  // ==========================================

  /**
   * Check status of initialized API keys (Gemini & Google Maps)
   */
  public getApiKeysStatus(): Promise<ApiKeysStatusResponse> {
    return this.get<ApiKeysStatusResponse>('/api/keys/status');
  }

  /**
   * Check overall backend service health
   */
  public getHealth(): Promise<{ status: string; geminiEnabled: boolean; timestamp: string }> {
    return this.get<{ status: string; geminiEnabled: boolean; timestamp: string }>('/api/health');
  }
}

export const apiClient = new ApiClient();
export default apiClient;
