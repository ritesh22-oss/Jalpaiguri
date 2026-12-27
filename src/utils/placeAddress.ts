import { calculateHaversineDistance } from './serviceArea';

const PLUS_CODE = /(?:^|[\s,])[23456789CFGHJMPQRVWX]{2,8}\+[23456789CFGHJMPQRVWX]{2,7}(?=$|[\s,])/gi;

export function readableAddress(value?: string): string {
  return (value || '').replace(PLUS_CODE, ' ').split(',').map(part => part.trim())
    .filter(part => part && !/^[-+]?\d+\.\d+$/.test(part)).join(', ');
}

export function addressParts(...parts: Array<string | undefined>): string {
  const seen = new Set<string>();
  return parts.flatMap(part => {
    const label = readableAddress(part);
    const key = label.toLocaleLowerCase();
    if (!label || seen.has(key)) return [];
    seen.add(key);
    return [label];
  }).join(', ');
}

export const addressCell = (lat: number, lng: number) => `${lat.toFixed(5)},${lng.toFixed(5)}`;

export function selectGeocodedAddress(results: any[], origin?: { lat: number; lng: number }) {
  const candidates = results.flatMap(result => {
    if (!result || result.partialMatch || result.partial_match) return [];
    const types: string[] = result.types || [];
    if (types.includes('plus_code')) return [];
    const components = result.addressComponents || result.address_components || [];
    const get = (type: string): string => {
      const part = components.find((item: any) => item.types?.includes(type));
      return readableAddress(part?.longText || part?.long_name);
    };
    const city = get('locality') || get('postal_town');
    const district = get('administrative_area_level_2');
    const state = get('administrative_area_level_1');
    const sublocalityLevels = [1, 2, 3, 4, 5].map(level => get(`sublocality_level_${level}`));
    const sublocality = [...sublocalityLevels].reverse().find(Boolean) || get('sublocality');
    const neighbourhood = [get('neighborhood'), sublocality].find(value =>
      value && ![city, district].some(area => area.toLowerCase() === value.toLowerCase())) || '';
    const road = get('route');
    const houseNumber = get('street_number');
    const premise = get('premise');
    const subpremise = get('subpremise');
    const pincode = get('postal_code');
    const country = get('country');
    const locality = neighbourhood || city || district || state;
    const street = [houseNumber, road].filter(Boolean).join(' ');
    const formatted = readableAddress(result.formattedAddress || result.formatted_address);
    const name = formatted || addressParts(subpremise, premise, street, neighbourhood, city, district, state, pincode, country);
    if (!name) return [];
    const point = result.geometry?.location || result.location;
    const lat = typeof point?.lat === 'function' ? point.lat() : point?.latitude ?? point?.lat;
    const lng = typeof point?.lng === 'function' ? point.lng() : point?.longitude ?? point?.lng;
    const distance = origin && Number.isFinite(lat) && Number.isFinite(lng)
      ? calculateHaversineDistance(origin.lat, origin.lng, lat, lng) : undefined;
    const granularity = result.granularity || result.geometry?.location_type;
    // Distant rooftop results cannot establish a precise address for this fix.
    if (distance !== undefined && distance > 0.1 && (houseNumber || premise || granularity === 'ROOFTOP')) return [];
    const score = (road ? 24 : 0) + (neighbourhood ? 15 : 0) +
      (houseNumber || premise ? 12 : 0) + (city ? 4 : 0) +
      (granularity === 'ROOFTOP' ? 8 : granularity === 'RANGE_INTERPOLATED' ? 4 : 0) -
      (distance === undefined ? 0 : Math.min(24, distance * 100));
    return [{ result, name, locality, neighbourhood, sublocality, sublocalityLevels, city, district, state, country, pincode, road, houseNumber, premise, subpremise, score, distance, granularity, types }];
  }).sort((a, b) => b.score - a.score);
  const best = candidates[0];
  if (!best) return undefined;
  const areaChoices = new Map<string, string>();
  const localityType = /^(neighborhood|sublocality(?:_level_\d)?)$/;
  for (const candidate of candidates) {
    const isClose = candidate.distance !== undefined && candidate.distance <= 0.075;
    const isArea = candidate.types.some(type => localityType.test(type));
    if (!candidate.neighbourhood || (candidate !== best && !isClose && !isArea)) continue;
    areaChoices.set(candidate.neighbourhood.normalize('NFKC').toLowerCase(), candidate.neighbourhood);
  }
  return { ...best, areaChoices: [...areaChoices.values()].slice(0, 5),
    addressEvidence: Boolean(best.neighbourhood && (best.types.some(type => localityType.test(type)) ||
      (best.distance !== undefined && best.distance <= 0.075 && /ROOFTOP|RANGE_INTERPOLATED/.test(best.granularity || '')))) };

}
