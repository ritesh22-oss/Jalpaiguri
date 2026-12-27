import { Router } from 'express';
import { selectGeocodedAddress } from '../src/utils/placeAddress';
import { apiKeyService } from './apiKeyService';

class MapsError extends Error {
  constructor(public status: number, public code: string, message: string) { super(message); }
}
function upstreamError(status: number, body: any): never {
  const code = String(body.error?.status || body.status || 'UPSTREAM_ERROR');
  const reasons = JSON.stringify(body.error?.details || []);
  const detailMessage = String(body.error?.message || body.error_message || '');
  if (status === 429 || /OVER_QUERY_LIMIT|RESOURCE_EXHAUSTED|OVER_DAILY_LIMIT/.test(code)) throw new MapsError(429, code, 'Google Maps quota is exhausted. Try again later or ask the administrator to check quotas and billing.');
  if (status === 404 || code === 'ZERO_RESULTS' || code === 'NOT_FOUND') throw new MapsError(404, 'NOT_FOUND', 'Google has no named address or place details for this selection.');
  if (/BILLING/.test(reasons) || /enable billing|billing/i.test(detailMessage)) throw new MapsError(503, 'BILLING_DISABLED', 'Google Maps billing is disabled for the configured project. Contact the administrator.');
  if (/SERVICE_DISABLED|API_DISABLED/.test(reasons)) throw new MapsError(503, code, 'The required Google Maps API is disabled in the configured project. Contact the administrator.');
  if (status === 401 || status === 403 || code === 'REQUEST_DENIED') throw new MapsError(503, code, 'Google rejected the server Maps key. Check API enablement, billing and server key restrictions; a browser-referrer key cannot authorize server requests.');
  if (status === 400 || code === 'INVALID_REQUEST') throw new MapsError(400, code, 'Google could not process this location or place ID. Select the place again.');
  throw new MapsError(502, code, 'Google Maps is temporarily unavailable. Please retry.');
}
async function googleJson(url: string, headers: Record<string, string> = {}, fetcher = fetch) {
  const response = await fetcher(url, { headers, signal: AbortSignal.timeout(8000) });
  const body = await response.json().catch(() => { throw new MapsError(502, 'INVALID_RESPONSE', 'Google Maps returned an unreadable response. Please retry.'); });
  if (!response.ok || (body.status && body.status !== 'OK')) upstreamError(response.status, body);
  return body;
}
const REVERSE_GEOCODE_429_COOLDOWN_MS = 60 * 1000;
export function createMapsLocationRouter(fetcher: typeof fetch = fetch) {
  const router = Router();
  const reverseInFlight = new Map<string, Promise<any>>();
  const rateLimitCooldownMs = fetcher === fetch ? REVERSE_GEOCODE_429_COOLDOWN_MS : 0;
  let rateLimitedUntil = 0;
  router.use((_req, res, next) => { res.setHeader('Cache-Control', 'no-store'); next(); });
  const details = async (placeId: string, language: string, sessionToken?: string, locationOnly = false) => {
    const key = apiKeyService.getGoogleMapsApiKey();
    if (!key) throw new MapsError(503, 'NOT_CONFIGURED', 'Place lookup is unavailable: GOOGLE_MAPS_API_KEY is not configured on the server.');
    if (!placeId || placeId.length > 512 || !/^[a-zA-Z0-9_-]+$/.test(placeId)) throw new MapsError(400, 'INVALID_PLACE_ID', 'A valid Google place ID is required.');
    const params = new URLSearchParams({ languageCode: language });
    if (sessionToken) params.set('sessionToken', sessionToken);
    const data = await googleJson(`https://places.googleapis.com/v1/places/${encodeURIComponent(placeId)}?${params}`, {
      'X-Goog-Api-Key': key,
      'X-Goog-FieldMask': locationOnly ? 'id,formattedAddress,addressComponents,location,types'
        : 'id,displayName,formattedAddress,shortFormattedAddress,addressComponents,location,primaryType,primaryTypeDisplayName,types,rating,userRatingCount,currentOpeningHours,googleMapsUri,nationalPhoneNumber,internationalPhoneNumber,websiteUri,photos',
      'X-Goog-Maps-Solution-ID': 'gmp_mcp_codeassist_v1_aistudio'
    }, fetcher);
    if (!Number.isFinite(data.location?.latitude) || !Number.isFinite(data.location?.longitude)) throw new MapsError(404, 'NOT_FOUND', 'Google returned no coordinates for this place. Select another result.');
    if (data.photos) data.photoProxyPaths = data.photos.slice(0, 4).map((photo: any) => `/api/places/photo?name=${encodeURIComponent(photo.name)}&width=720&height=480`);
    return data;
  };
  const endpoint = (handler: Function) => async (req: any, res: any) => {
    try { return res.json(await handler(req)); }
    catch (error) {
      const failure = error instanceof MapsError ? error : new MapsError(502, 'UNAVAILABLE', 'Could not reach Google Maps in time. Check your connection and retry.');
      if (failure.status === 429) res.setHeader('Retry-After', '60');
      return res.status(failure.status).json({ success: false, error: failure.message, code: failure.code });
    }
  };
  router.get('/places/details/:placeId', endpoint((req: any) => details(req.params.placeId, req.query.language === 'bn' ? 'bn' : 'en', typeof req.query.sessionToken === 'string' ? req.query.sessionToken : undefined, req.query.fields === 'location')));
  router.get('/location/reverse-geocode', endpoint(async (req: any) => {
    const lat = Number(req.query.lat), lng = Number(req.query.lng);
    if (typeof req.query.lat !== 'string' || !req.query.lat.trim() || typeof req.query.lng !== 'string' || !req.query.lng.trim() || !Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) throw new MapsError(400, 'INVALID_COORDINATES', 'Valid latitude and longitude are required.');
    const key = apiKeyService.getGoogleMapsApiKey();
    if (!key) throw new MapsError(503, 'NOT_CONFIGURED', 'Address lookup is unavailable: GOOGLE_MAPS_API_KEY is not configured on the server.');
    const language = req.query.language === 'bn' ? 'bn' : 'en';
    const placeIdParam = typeof req.query.placeId === 'string' && req.query.placeId ? req.query.placeId : undefined;
    const cacheKey = `${lat},${lng}|${language}|${placeIdParam || ''}`;
    if (rateLimitCooldownMs > 0 && Date.now() < rateLimitedUntil) {
      throw new MapsError(429, 'RESOURCE_EXHAUSTED', 'Google Maps quota is temporarily busy. Please retry shortly.');
    }
    const existingFlight = reverseInFlight.get(cacheKey);
    if (existingFlight) {
      const resolved = await existingFlight;
      return placeIdParam ? resolved : { ...resolved, lat, lng };
    }
    const lookupPromise = (async () => {
      const selected = placeIdParam ? await details(placeIdParam, language) : null;
      const allResults: any[] = selected
        ? [selected]
        : ((await googleJson(
            `https://geocode.googleapis.com/v4/geocode/location/${lat},${lng}?languageCode=${language}`,
            {
              'X-Goog-Api-Key': key,
              'X-Goog-FieldMask': 'results.placeId,results.formattedAddress,results.addressComponents,results.types,results.granularity,results.location',
              'X-Goog-Maps-Solution-ID': 'gmp_mcp_codeassist_v1_aistudio'
            }, fetcher
          )).results || []);
      const parsed = selectGeocodedAddress(allResults, selected ? undefined : { lat, lng });
      if (!parsed) throw new MapsError(404, 'NOT_FOUND', 'Google has no named address for these coordinates.');
      const { result, name: address, locality, neighbourhood, sublocality, city, district, state,
        country, pincode, road, houseNumber, premise, subpremise, sublocalityLevels, areaChoices, addressEvidence } = parsed;
      const title = selected?.displayName?.text || neighbourhood || road || locality || address;
      const payload = { success: true, lat: selected?.location.latitude ?? lat, lng: selected?.location.longitude ?? lng,
        kind: selected ? 'poi' : neighbourhood ? 'locality' : road ? 'road' : 'locality', title,
        category: selected?.primaryTypeDisplayName?.text || (neighbourhood ? 'Neighbourhood / Area' : road ? 'Road / Street' : 'Locality / Area'),
        name: address, locality, neighbourhood, city, district,
        state, country, pincode, road, houseNumber, premise, subpremise, sublocality, sublocalityLevels, areaChoices, addressEvidence,
        placeId: result.id || result.placeId || result.place_id,
        primaryPlace: selected ? { placeId: selected.id, name: title, category: selected.primaryTypeDisplayName?.text || 'Place', address,
          rating: selected.rating, userRatingCount: selected.userRatingCount, googleMapsUri: selected.googleMapsUri, openNow: selected.currentOpeningHours?.openNow } : null,
        nearbyPlaces: [], landmarks: [], source: selected ? 'google-places' : 'google-geocoding' };
      return payload;
    })().catch((error) => {
      if (rateLimitCooldownMs > 0 && error instanceof MapsError && error.status === 429) {
        rateLimitedUntil = Date.now() + rateLimitCooldownMs;
      }
      throw error;
    }).finally(() => {
      reverseInFlight.delete(cacheKey);
    });
    reverseInFlight.set(cacheKey, lookupPromise);
    return lookupPromise;
  }));
  return router;
}
