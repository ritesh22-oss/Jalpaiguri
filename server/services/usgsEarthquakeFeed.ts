const USGS_URL = 'https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/all_day.geojson';
const CENTER = { lat: 26.52, lng: 88.72 };
export const earthquakeRadiusKm = Math.min(2000, Math.max(1, Number(process.env.EARTHQUAKE_RADIUS_KM) || 1000));
const CACHE_MS = 5 * 60 * 1000;

export type RegionalEarthquake = {
  id: string; magnitude: number | null; magnitudeType?: string; place: string; lat: number; lng: number;
  depthKm: number | null; occurredAt: string; updatedAt: string | null; distanceKm: number;
  intensityReported: number | null; intensityModelled: number | null; status?: string; url: string; source: 'USGS';
};
type FeedState = { available: boolean; checkedAt: string; fetchedAt: string | null; items: RegionalEarthquake[]; error?: string };
let lastCheck = 0;
let state: FeedState | null = null;
let pending: Promise<FeedState> | null = null;

function distanceKm(lat: number, lng: number): number {
  const rad = (n: number) => n * Math.PI / 180;
  const dLat = rad(lat - CENTER.lat), dLng = rad(lng - CENTER.lng);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(rad(CENTER.lat)) * Math.cos(rad(lat)) * Math.sin(dLng / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export function parseEarthquakes(body: any, now = Date.now()): RegionalEarthquake[] {
      if (body?.type !== 'FeatureCollection' || !Array.isArray(body?.features)) throw new Error('USGS GeoJSON response was invalid');
      return body.features.flatMap((feature: any) => {
        const c = feature?.geometry?.coordinates, p = feature?.properties;
        if (!feature.id || feature.geometry?.type !== 'Point' || p?.type !== 'earthquake' || !(p.time >= now - 86400000 && p.time <= now) || !Array.isArray(c) || c.length < 3 || !p || !Number.isFinite(c[0]) || !Number.isFinite(c[1]) || !Number.isFinite(p.time)) return [];
        const distance = distanceKm(c[1], c[0]);
        if (Math.abs(c[0]) > 180 || Math.abs(c[1]) > 90 || distance > earthquakeRadiusKm) return [];
        return [{ id: String(feature.id || p.code || `${p.time}-${c[0]}-${c[1]}`), magnitude: Number.isFinite(p.mag) ? p.mag : null,
          magnitudeType: typeof p.magType === 'string' ? p.magType : undefined, place: String(p.place || 'Epicentre location not specified'),
          lat: c[1], lng: c[0], depthKm: Number.isFinite(c[2]) ? c[2] : null, occurredAt: new Date(p.time).toISOString(),
          updatedAt: Number.isFinite(p.updated) ? new Date(p.updated).toISOString() : null, distanceKm: Math.round(distance),
          intensityReported: Number.isFinite(p.cdi) ? p.cdi : null, intensityModelled: Number.isFinite(p.mmi) ? p.mmi : null,
          status: typeof p.status === 'string' ? p.status : undefined, url: /^https:\/\/earthquake\.usgs\.gov\//.test(p.url) ? p.url : USGS_URL, source: 'USGS' as const }];
      }).sort((a, b) => Date.parse(b.occurredAt) - Date.parse(a.occurredAt));
}

export async function getRegionalEarthquakes(force = false): Promise<FeedState> {
  if (!force && state && Date.now() - lastCheck < CACHE_MS) return state;
  if (pending) return pending;
  pending = (async () => {
    const checkedAt = new Date().toISOString();
    try {
      const response = await fetch(USGS_URL, { headers: { Accept: 'application/geo+json, application/json' }, signal: AbortSignal.timeout(10_000) });
      if (!response.ok) throw new Error(`USGS returned HTTP ${response.status}`);
      const body: any = await response.json();
      const items = parseEarthquakes(body);
      state = { available: true, checkedAt, fetchedAt: checkedAt, items };
    } catch (error) {
      state = { available: false, checkedAt, fetchedAt: state?.fetchedAt || null, items: state?.items || [], error: error instanceof Error ? error.message : 'USGS feed unavailable' };
    }
    lastCheck = Date.now();
    return state;
  })().finally(() => { pending = null; });
  return pending;
}
