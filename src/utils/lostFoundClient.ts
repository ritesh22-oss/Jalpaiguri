import { getDownloadURL, ref, uploadBytesResumable } from 'firebase/storage';
import { storage } from '../lib/firebase';
import { LostFoundCategoryName, LostFoundItem } from '../types';
import { compressServiceImage, validateServiceImageFile } from './localServicesClient';

export interface LostFoundCategoryMeta {
  id: LostFoundCategoryName;
  label: string;
  labelBn: string;
  sensitiveByDefault?: boolean;
  iconClass: string;
  iconBgClass: string;
}

export const LOST_FOUND_CATEGORIES: LostFoundCategoryMeta[] = [
  {
    id: 'Wallet',
    label: 'Wallets',
    labelBn: 'মানিব্যাগ',
    sensitiveByDefault: true,
    iconClass: 'text-sky-600 dark:text-sky-400',
    iconBgClass: 'bg-sky-100/80 dark:bg-sky-500/20'
  },
  {
    id: 'Mobile Phone',
    label: 'Mobile Phones',
    labelBn: 'মোবাইল ফোন',
    sensitiveByDefault: true,
    iconClass: 'text-blue-600 dark:text-blue-400',
    iconBgClass: 'bg-blue-100/80 dark:bg-blue-500/20'
  },
  {
    id: 'Keys',
    label: 'Keys',
    labelBn: 'চাবি',
    iconClass: 'text-cyan-600 dark:text-cyan-400',
    iconBgClass: 'bg-cyan-100/80 dark:bg-cyan-500/20'
  },
  {
    id: 'Documents',
    label: 'Documents',
    labelBn: 'নথিপত্র',
    sensitiveByDefault: true,
    iconClass: 'text-indigo-600 dark:text-indigo-400',
    iconBgClass: 'bg-indigo-100/80 dark:bg-indigo-500/20'
  },
  {
    id: 'Bag',
    label: 'Bags',
    labelBn: 'ব্যাগ',
    iconClass: 'text-slate-600 dark:text-slate-300',
    iconBgClass: 'bg-slate-200/80 dark:bg-slate-600/30'
  },
  {
    id: 'Pet',
    label: 'Pets',
    labelBn: 'পোষা প্রাণী',
    iconClass: 'text-amber-600 dark:text-amber-400',
    iconBgClass: 'bg-amber-100/80 dark:bg-amber-500/20'
  },
  {
    id: 'Jewellery',
    label: 'Jewellery',
    labelBn: 'গহনা',
    sensitiveByDefault: true,
    iconClass: 'text-violet-600 dark:text-violet-400',
    iconBgClass: 'bg-violet-100/80 dark:bg-violet-500/20'
  },
  {
    id: 'Electronics',
    label: 'Electronics',
    labelBn: 'ইলেকট্রনিক্স',
    iconClass: 'text-teal-600 dark:text-teal-400',
    iconBgClass: 'bg-teal-100/80 dark:bg-teal-500/20'
  },
  {
    id: 'Vehicle',
    label: 'Vehicles',
    labelBn: 'যানবাহন',
    iconClass: 'text-blue-700 dark:text-sky-300',
    iconBgClass: 'bg-blue-100/70 dark:bg-sky-500/15'
  },
  {
    id: 'Other',
    label: 'Other Items',
    labelBn: 'অন্যান্য',
    iconClass: 'text-slate-600 dark:text-slate-300',
    iconBgClass: 'bg-slate-100 dark:bg-slate-700/40'
  }
];

export const JALPAIGURI_LF_LOCALITIES = [
  'Kadamtala',
  'Dinbazar',
  'Hospital Para',
  'Hakimpara',
  'Shantipara',
  'Station Road',
  'New Town Para',
  'DBC Road',
  'Nutan Para',
  'Babupara',
  'Bowbazar',
  'Ashram Para',
  'Subhash Pally',
  'Silpasamiti Para',
  'Paharpur',
  'Goshala More',
  'Samaj Para',
  'Maskalaibari',
  'Raikatpara',
  'Jalpaiguri Road Station'
];

export function normalizeLostFoundCategory(raw?: string): LostFoundCategoryName {
  const s = String(raw || '').trim().toLowerCase();
  if (s === 'phone' || s === 'mobile' || s === 'mobile phone' || s === 'mobile phones') return 'Mobile Phone';
  if (s === 'wallet' || s === 'wallets' || s === 'purse') return 'Wallet';
  if (s === 'key' || s === 'keys') return 'Keys';
  if (s === 'document' || s === 'documents' || s === 'id' || s === 'card') return 'Documents';
  if (s === 'bag' || s === 'bags' || s === 'backpack') return 'Bag';
  if (s === 'pet' || s === 'pets' || s === 'dog' || s === 'cat' || s === 'animal') return 'Pet';
  if (s === 'jewellery' || s === 'jewelry' || s === 'gold' || s === 'ring') return 'Jewellery';
  if (s === 'electronics' || s === 'laptop' || s === 'earbuds' || s === 'watch' || s === 'camera') return 'Electronics';
  if (s === 'vehicle' || s === 'vehicles' || s === 'bike' || s === 'cycle' || s === 'scooter' || s === 'car') return 'Vehicle';
  return 'Other';
}

export function getCategoryMeta(raw?: string): LostFoundCategoryMeta {
  const norm = normalizeLostFoundCategory(raw);
  return LOST_FOUND_CATEGORIES.find((c) => c.id === norm) || LOST_FOUND_CATEGORIES[LOST_FOUND_CATEGORIES.length - 1];
}

export function isItemRecovered(item: LostFoundItem): boolean {
  return item.status === 'Recovered' || item.status === 'Resolved';
}

export function isItemVisibleToPublic(item: LostFoundItem): boolean {
  if (item.status === 'Rejected' || item.moderationStatus === 'rejected') return false;
  return true;
}

/** Masks Aadhaar-like 12-digit sequences and PAN-like IDs so sensitive personal data is never exposed publicly. */
export function sanitizePublicSensitiveText(input?: string): string {
  if (!input) return '';
  let text = String(input);
  // Mask Aadhaar numbers (e.g. 1234 5678 9012 or 123456789012)
  text = text.replace(/\b(\d{4})[\s-]?(\d{4})[\s-]?(\d{4})\b/g, 'XXXX XXXX $3');
  // Mask PAN numbers (e.g. ABCDE1234F)
  text = text.replace(/\b[A-Z]{5}\d{4}[A-Z]\b/gi, (m) => `${m.slice(0, 2)}XXXXX${m.slice(-2)}`);
  return text;
}

export function getItemPhotos(item: LostFoundItem): string[] {
  const out: string[] = [];
  if (Array.isArray(item.photos)) {
    for (const url of item.photos) {
      if (typeof url === 'string' && url.trim() && !out.includes(url.trim())) {
        out.push(url.trim());
      }
    }
  }
  if (typeof item.imageUrl === 'string' && item.imageUrl.trim() && !out.includes(item.imageUrl.trim())) {
    out.unshift(item.imageUrl.trim());
  }
  return out;
}

export function formatRelativeReportTime(item: LostFoundItem, isBengali = false): string {
  const rawIso = item.createdAt || item.incidentDate;
  const ts = rawIso ? Date.parse(rawIso) : NaN;
  if (!Number.isFinite(ts)) {
    return item.date || (isBengali ? 'সম্প্রতি' : 'Recently');
  }
  const diffSec = Math.floor((Date.now() - ts) / 1000);
  if (diffSec < 60) return isBengali ? 'এইমাত্র' : 'Just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) {
    return isBengali ? `${diffMin} মিনিট আগে` : `${diffMin} ${diffMin === 1 ? 'minute' : 'minutes'} ago`;
  }
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) {
    return isBengali ? `${diffHr} ঘণ্টা আগে` : `${diffHr} ${diffHr === 1 ? 'hour' : 'hours'} ago`;
  }
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay < 30) {
    return isBengali ? `${diffDay} দিন আগে` : `${diffDay} ${diffDay === 1 ? 'day' : 'days'} ago`;
  }
  return new Date(ts).toLocaleDateString(isBengali ? 'bn-IN' : 'en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric'
  });
}

export function getPublicLocationText(item: LostFoundItem): string {
  if (item.hideExactLocation) {
    const area = (item.locality || item.approximateLocation || '').trim();
    if (area) return `${area}, Jalpaiguri (approx.)`;
    const first = String(item.location || '').split(',')[0]?.trim();
    return first ? `${first}, Jalpaiguri (approx.)` : 'Jalpaiguri (approximate area)';
  }
  return item.approximateLocation || item.location || item.locality || 'Jalpaiguri';
}

export function maskPhoneDisplay(phone?: string): string {
  if (!phone) return '';
  const digits = phone.replace(/\D/g, '');
  if (digits.length < 6) return phone;
  return `${phone.slice(0, Math.max(0, phone.length - 4)).replace(/\d(?=\d{0,3}$)/g, '•')}${digits.slice(-2)}`;
}

const STOP_WORDS = new Set([
  'the', 'and', 'for', 'with', 'near', 'from', 'lost', 'found', 'item', 'please',
  'contact', 'jalpaiguri', 'have', 'this', 'that', 'around', 'some', 'very', 'my'
]);

function extractKeywords(text: string): Set<string> {
  const words = String(text || '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 3 && !STOP_WORDS.has(w));
  return new Set(words);
}

export interface LostFoundMatchResult {
  item: LostFoundItem;
  score: number;
  reasons: string[];
}

/** Lightweight database-side match scorer (no repeated Gemini API calls). */
export function findPotentialMatches(
  target: Pick<LostFoundItem, 'id' | 'type' | 'category' | 'title' | 'description' | 'location' | 'locality' | 'incidentDate' | 'createdAt'>,
  pool: LostFoundItem[]
): LostFoundMatchResult[] {
  const targetCat = normalizeLostFoundCategory(target.category);
  const targetTitleKw = extractKeywords(target.title);
  const targetDescKw = extractKeywords(target.description);
  const targetLoc = String(target.locality || target.location || '').toLowerCase();
  const targetDateMs = Date.parse(target.incidentDate || target.createdAt || '') || Date.now();

  const results: LostFoundMatchResult[] = [];

  for (const cand of pool) {
    if (cand.id === target.id) continue;
    if (cand.type === target.type) continue; // Match Lost <-> Found only
    if (isItemRecovered(cand) || !isItemVisibleToPublic(cand)) continue;

    let score = 0;
    const reasons: string[] = [];

    const candCat = normalizeLostFoundCategory(cand.category);
    if (candCat === targetCat) {
      score += 40;
      reasons.push('Same category');
    }

    const candTitleKw = extractKeywords(cand.title);
    let titleOverlap = 0;
    targetTitleKw.forEach((kw) => {
      if (candTitleKw.has(kw)) titleOverlap += 1;
    });
    if (titleOverlap > 0) {
      score += Math.min(30, titleOverlap * 15);
      reasons.push('Matching item name');
    }

    const candDescKw = extractKeywords(`${cand.title} ${cand.description}`);
    let descOverlap = 0;
    targetDescKw.forEach((kw) => {
      if (candDescKw.has(kw)) descOverlap += 1;
    });
    if (descOverlap > 0) {
      score += Math.min(20, descOverlap * 7);
      reasons.push('Similar description');
    }

    const candLoc = String(cand.locality || cand.location || '').toLowerCase();
    const sharedLocToken = JALPAIGURI_LF_LOCALITIES.find(
      (loc) => targetLoc.includes(loc.toLowerCase()) && candLoc.includes(loc.toLowerCase())
    );
    if (sharedLocToken) {
      score += 20;
      reasons.push(`Same area (${sharedLocToken})`);
    } else if (targetLoc && candLoc && (targetLoc.includes(candLoc) || candLoc.includes(targetLoc))) {
      score += 12;
      reasons.push('Nearby location');
    }

    const candDateMs = Date.parse(cand.incidentDate || cand.createdAt || '');
    if (Number.isFinite(candDateMs)) {
      const diffDays = Math.abs(targetDateMs - candDateMs) / 86400000;
      if (diffDays <= 3) {
        score += 12;
        reasons.push('Within 3 days');
      } else if (diffDays <= 14) {
        score += 6;
        reasons.push('Within 2 weeks');
      }
    }

    if (score >= 40) {
      results.push({ item: cand, score: Math.min(100, score), reasons });
    }
  }

  return results.sort((a, b) => b.score - a.score).slice(0, 5);
}

/** Securely uploads Lost & Found item photographs to Firebase Storage. */
export async function uploadLostFoundPhoto(
  reportId: string,
  file: File,
  onProgress?: (pct: number) => void
): Promise<string> {
  const err = validateServiceImageFile(file);
  if (err) throw new Error(err);
  const safeId = reportId.replace(/[^a-zA-Z0-9_-]/g, '_');
  const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
  const prepared = await compressServiceImage(file, 1280, 0.82);
  const storageRef = ref(storage, `lost_found/${safeId}/${Date.now()}_${safeName}`);

  return new Promise((resolve, reject) => {
    const task = uploadBytesResumable(storageRef, prepared, { contentType: prepared.type });
    task.on(
      'state_changed',
      (snap) => {
        if (onProgress && snap.totalBytes > 0) {
          onProgress(Math.round((snap.bytesTransferred / snap.totalBytes) * 100));
        }
      },
      (error) => reject(error),
      async () => {
        try {
          resolve(await getDownloadURL(task.snapshot.ref));
        } catch (e) {
          reject(e);
        }
      }
    );
  });
}
