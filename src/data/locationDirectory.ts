import seed from './jalpaiguriLocationDirectory.v1.json';
import { calculateHaversineDistance } from '../utils/serviceArea';

export const locationDirectory = seed;
export type DirectoryEntry = typeof seed.locations[number];
export type DirectoryCategory = 'All' | 'Paras' | 'Roads' | 'Junctions' | 'Markets' | 'Landmarks';
const kinds: Record<Exclude<DirectoryCategory, 'All'>, string> = {
  Paras: 'neighbourhood', Roads: 'road', Junctions: 'junction', Markets: 'market_area', Landmarks: 'landmark',
};
const collator = new Intl.Collator(['en-IN', 'bn'], { numeric: true, sensitivity: 'base' });

export function normalizeLocationQuery(value: string): string {
  return value.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, ' ').trim();
}

const index = seed.locations.filter(entry => entry.showInManualDirectory && entry.verificationStatus !== 'review_required')
  .map(entry => ({
    entry,
    name: normalizeLocationQuery(entry.displayName),
    variants: [...new Set([entry.displayName, ...entry.searchVariants].map(normalizeLocationQuery))],
  }));

// A single skipped, substituted or swapped character. Digits and directional
// terms remain significant, including when a road name differs by one digit.
function oneEdit(left: string, right: string): boolean {
  const a = Array.from(left), b = Array.from(right);
  if (Math.abs(a.length - b.length) > 1) return false;
  const mismatch = a.findIndex((character, i) => character !== b[i]);
  if (mismatch < 0) return b.length - a.length === 1;
  const insertion = a.length < b.length ? 1 : 0;
  const deletion = a.length > b.length ? 1 : 0;
  const tailA = a.slice(mismatch + (insertion ? 0 : 1)).join('');
  const tailB = b.slice(mismatch + (deletion ? 0 : 1)).join('');
  return tailA === tailB || (a.length === b.length && a[mismatch] === b[mismatch + 1] &&
    b[mismatch] === a[mismatch + 1] && a.slice(mismatch + 2).join('') === b.slice(mismatch + 2).join(''));
}

const distinguishing = (text: string) => text.split(' ').filter(token =>
  /\p{N}/u.test(token) || /^(east|west|north|south|purba|paschim|uttar|dakshin|পূর্ব|পশ্চিম|উত্তর|দক্ষিণ)$/u.test(token)).join(' ');

export function searchLocationDirectory(query: string, category: DirectoryCategory = 'All', currentArea = '') {
  const normalized = normalizeLocationQuery(query).slice(0, 120);
  const area = normalizeLocationQuery(currentArea);
  const tokens = normalized.split(' ');
  const distinguishingTokens = distinguishing(normalized);
  return index.flatMap(({ entry, name, variants }) => {
    if (category !== 'All' && entry.kind !== kinds[category]) return [];
    const score = !normalized ? 0 : Math.min(...variants.map(variant => {
      if (variant === normalized) return variant === name ? 0 : 1;
      if (variant.startsWith(normalized)) return 2;
      if (tokens.every(token => variant.split(' ').some(word => word.startsWith(token)))) return 3;
      if (normalized.length >= 5 && distinguishingTokens === distinguishing(variant) && oneEdit(normalized, variant)) return 4;
      return Infinity;
    }));
    return Number.isFinite(score) ? [{ entry, score, current: Boolean(area && name === area) }] : [];
  }).sort((a, b) => a.score - b.score || Number(b.current) - Number(a.current) ||
    collator.compare(a.entry.displayName, b.entry.displayName)).map(row => row.entry);
}

export function nearbyDirectorySuggestions(fix: { lat: number; lng: number; accuracyM: number } | null) {
  if (!fix || fix.accuracyM > 150) return [];
  return index.flatMap(({ entry }) => {
    if (entry.geometryType !== 'representative_osm_node' || entry.latitude === null || entry.longitude === null) return [];
    const distance = calculateHaversineDistance(fix.lat, fix.lng, entry.latitude, entry.longitude);
    return distance <= 1.5 ? [{ entry, distance }] : [];
  }).sort((a, b) => a.distance - b.distance).slice(0, 5).map(row => row.entry);
}

const entriesById = new Map(seed.locations.map(entry => [entry.id, entry]));
export function directoryContext(entry: DirectoryEntry): string {
  const parent = entry.parentId && entriesById.get(entry.parentId);
  if (entry.scope === 'sadar_fringe_or_block') return 'Jalpaiguri Sadar · outside town directory';
  return parent && parent.showInManualDirectory && parent.verificationStatus !== 'review_required'
    ? `${parent.displayName} · Jalpaiguri` : 'Jalpaiguri town and vicinity';
}
