import {
  AdminSearchConfig,
  GroupedSearchResults,
  ResolvedSearchIntent,
  SEARCH_GROUP_META,
  ScoredSearchResult,
  SearchGroupKey,
  SearchHistoryEntry,
  SearchMatchRange,
  UniversalSearchItem
} from '../types/universalSearch';
import { CORE_SEARCH_REGISTRY, LOCAL_PLACE_SEARCH_ITEMS } from '../data/universalSearchRegistry';
import { VERIFIED_ENHANCED_SCHEMES } from '../data/governmentSchemesData';
import { VERIFIED_DOCUMENT_GUIDES } from '../data/governmentDocumentsData';
import { VERIFIED_OFFICIAL_WEBSITES } from '../data/governmentWebsitesData';
import { JALPAIGURI_EXPLORE_PLACES } from '../data/jalpaiguriPlaces';

export const SEARCH_HISTORY_STORAGE_KEY = 'myjpg_universal_search_history_v1';
export const SEARCH_HISTORY_ENABLED_KEY = 'myjpg_universal_search_history_enabled_v1';
export const SEARCH_CACHE_KEY = 'myjpg_universal_search_cache_v1';
export const MAX_HISTORY_ITEMS = 12;

export function normalizeQuery(input: string): string {
  return String(input || '')
    .toLowerCase()
    .normalize('NFKC')
    .replace(/[\u200B-\u200D\uFEFF]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function tokenize(text: string): string[] {
  return normalizeQuery(text)
    .split(/[^a-z0-9\u0980-\u09FF+\-]+/)
    .filter(Boolean);
}

/**
 * Bounded Levenshtein edit distance for fast typo tolerance.
 */
export function editDistance(a: string, b: string, maxDist = 2): number {
  if (a === b) return 0;
  const la = a.length;
  const lb = b.length;
  if (Math.abs(la - lb) > maxDist) return maxDist + 1;
  if (la === 0) return lb;
  if (lb === 0) return la;

  let prev = new Array(lb + 1);
  let curr = new Array(lb + 1);
  for (let j = 0; j <= lb; j++) prev[j] = j;

  for (let i = 1; i <= la; i++) {
    curr[0] = i;
    let rowMin = curr[0];
    for (let j = 1; j <= lb; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      curr[j] = Math.min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + cost);
      if (curr[j] < rowMin) rowMin = curr[j];
    }
    if (rowMin > maxDist) return maxDist + 1;
    const tmp = prev;
    prev = curr;
    curr = tmp;
  }
  return prev[lb];
}

export function findHighlightRanges(text: string, query: string): SearchMatchRange[] {
  const cleanText = String(text || '');
  const q = normalizeQuery(query);
  if (!q || !cleanText) return [];

  const lowerText = cleanText.toLowerCase();
  const ranges: SearchMatchRange[] = [];
  const directIdx = lowerText.indexOf(q);
  if (directIdx !== -1) {
    ranges.push({ start: directIdx, end: directIdx + q.length });
    return ranges;
  }

  const tokens = tokenize(q).filter((t) => t.length >= 2);
  for (const token of tokens) {
    const idx = lowerText.indexOf(token);
    if (idx !== -1) {
      ranges.push({ start: idx, end: idx + token.length });
    }
  }
  ranges.sort((a, b) => a.start - b.start);
  return ranges;
}

function isPubliclyIndexable(record: any): boolean {
  if (!record || typeof record !== 'object') return false;
  if (record.isDeleted === true || record.deleted === true) return false;
  if (record.hidden === true || record.isHidden === true) return false;
  if (record.status && ['deleted', 'rejected', 'suspended', 'draft', 'archived', 'closed', 'disabled'].includes(String(record.status).toLowerCase())) {
    return false;
  }
  if (record.published === false || record.isVisible === false || record.isActive === false) {
    return false;
  }
  return true;
}

/**
 * Score a single item against a normalized query across title, Bengali title,
 * keywords, synonyms, abbreviations, and Romanized Bengali aliases.
 */
export function scoreSearchItem(item: UniversalSearchItem, rawQuery: string): ScoredSearchResult | null {
  const q = normalizeQuery(rawQuery);
  if (!q) return null;

  const titleLower = normalizeQuery(item.title);
  const titleBnLower = normalizeQuery(item.titleBn || '');
  const subtitleLower = normalizeQuery(item.subtitle);
  const areaLower = normalizeQuery(item.area || '');
  const priorityBonus = (item.priority ?? 50) * 0.15;

  const aliases = [
    ...(item.keywords || []),
    ...(item.synonyms || []),
    ...(item.bengaliAliases || []),
    ...(item.romanizedAliases || []),
    ...(item.abbreviations || [])
  ]
    .map(normalizeQuery)
    .filter(Boolean);

  // 1. Exact title or Bengali title match
  if (titleLower === q || (titleBnLower && titleBnLower === q)) {
    return {
      item,
      score: 120 + priorityBonus,
      matchType: 'exact',
      matchedText: item.title,
      highlightRanges: findHighlightRanges(item.title, q)
    };
  }

  // 2. Prefix match on title or Bengali title
  if (titleLower.startsWith(q) || (titleBnLower && titleBnLower.startsWith(q))) {
    return {
      item,
      score: 100 + priorityBonus + (q.length / Math.max(titleLower.length, 1)) * 10,
      matchType: 'prefix',
      matchedText: item.title,
      highlightRanges: findHighlightRanges(item.title, q)
    };
  }

  // 3. Word-start prefix on title words (e.g. "card" -> "Student Credit Card")
  const titleWords = tokenize(item.title);
  if (titleWords.some((w) => w.startsWith(q))) {
    return {
      item,
      score: 90 + priorityBonus,
      matchType: 'word_prefix',
      matchedText: item.title,
      highlightRanges: findHighlightRanges(item.title, q)
    };
  }

  // 4. Exact / prefix match in aliases, synonyms, abbreviations, Bengali aliases
  for (const alias of aliases) {
    if (alias === q) {
      return {
        item,
        score: 95 + priorityBonus,
        matchType: 'alias',
        matchedText: alias,
        highlightRanges: findHighlightRanges(item.title, q)
      };
    }
    if (alias.startsWith(q)) {
      const isRoot = alias.length <= 4;
      const base = isRoot ? 97 : 80;
      return {
        item,
        score: base + priorityBonus + (q.length / Math.max(alias.length, 1)) * 5,
        matchType: 'alias',
        matchedText: alias,
        highlightRanges: findHighlightRanges(item.title, q)
      };
    }
  }

  // 5. Substring match in title, subtitle, area, or aliases (min 2 chars to avoid noise)
  if (q.length >= 2) {
    if (titleLower.includes(q) || (titleBnLower && titleBnLower.includes(q))) {
      return {
        item,
        score: 74 + priorityBonus,
        matchType: 'substring',
        matchedText: item.title,
        highlightRanges: findHighlightRanges(item.title, q)
      };
    }
    if (aliases.some((a) => a.includes(q))) {
      return {
        item,
        score: 68 + priorityBonus,
        matchType: 'alias',
        matchedText: item.title,
        highlightRanges: findHighlightRanges(item.title, q)
      };
    }
    if (subtitleLower.includes(q) || areaLower.includes(q)) {
      return {
        item,
        score: 54 + priorityBonus,
        matchType: 'substring',
        matchedText: item.subtitle,
        highlightRanges: findHighlightRanges(item.title, q)
      };
    }
  }

  // 6. Multi-word token matching (all significant query tokens match somewhere)
  const qTokens = tokenize(q).filter((t) => t.length >= 2);
  if (qTokens.length >= 2) {
    const haystack = `${titleLower} ${titleBnLower} ${subtitleLower} ${areaLower} ${aliases.join(' ')}`;
    const matchedCount = qTokens.filter((t) => haystack.includes(t)).length;
    if (matchedCount === qTokens.length) {
      return {
        item,
        score: 72 + priorityBonus,
        matchType: 'word_prefix',
        matchedText: item.title,
        highlightRanges: findHighlightRanges(item.title, q)
      };
    }
    if (matchedCount > 0 && matchedCount >= qTokens.length - 1) {
      return {
        item,
        score: 48 + priorityBonus + (matchedCount / qTokens.length) * 10,
        matchType: 'fuzzy',
        matchedText: item.title,
        highlightRanges: findHighlightRanges(item.title, q)
      };
    }
  }

  // 7. Typo tolerance (fuzzy edit distance <= 1 for short words >=4, <=2 for >=6)
  if (q.length >= 4 && !q.includes(' ')) {
    const maxDist = q.length >= 6 ? 2 : 1;
    const candidateWords = [
      ...titleWords,
      ...aliases.flatMap((a) => tokenize(a))
    ].filter((w) => w.length >= 3);

    for (const word of candidateWords) {
      const dist = editDistance(q, word, maxDist);
      if (dist <= maxDist) {
        return {
          item,
          score: 52 + priorityBonus - dist * 10,
          matchType: 'fuzzy',
          matchedText: word,
          highlightRanges: findHighlightRanges(item.title, q)
        };
      }
      // Prefix fuzzy check (e.g. "cardio" typo "cardoi")
      if (word.length > q.length && q.length >= 4) {
        const prefixDist = editDistance(q, word.slice(0, q.length), 1);
        if (prefixDist <= 1) {
          return {
            item,
            score: 46 + priorityBonus,
            matchType: 'fuzzy',
            matchedText: word,
            highlightRanges: []
          };
        }
      }
    }
  }

  return null;
}

export interface DynamicIndexSources {
  workers?: any[];
  shops?: any[];
  restaurants?: any[];
  doctors?: any[];
  jobs?: any[];
  rentals?: any[];
  news?: any[];
  alerts?: any[];
  govSchemes?: any[];
  adminConfig?: AdminSearchConfig | null;
}

/**
 * Build merged, privacy-safe, deduplicated search index from:
 * 1. Core MYJPG registry (services, modules, categories)
 * 2. Jalpaiguri localities & verified landmarks
 * 3. Government schemes, scholarships, loans, documents & official portals
 * 4. Published live Firestore entities passed from AppContext / Admin config
 *
 * Never indexes private phone numbers, emails, personal medical info, or job applications.
 */
export function buildDynamicSearchIndex(sources: DynamicIndexSources = {}): UniversalSearchItem[] {
  const adminConfig = sources.adminConfig;
  const disabledSet = new Set(adminConfig?.disabledEntryIds || []);
  const popularOverrideSet = new Set(adminConfig?.popularShortcutIds || []);

  const byId = new Map<string, UniversalSearchItem>();
  const addItem = (item: UniversalSearchItem) => {
    if (!item.id || disabledSet.has(item.id) || item.published === false) return;
    const enriched: UniversalSearchItem =
      popularOverrideSet.size > 0
        ? { ...item, isPopularShortcut: popularOverrideSet.has(item.id) }
        : item;
    if (!byId.has(enriched.id)) {
      byId.set(enriched.id, enriched);
    }
  };

  // 1. Core registry
  for (const item of CORE_SEARCH_REGISTRY) addItem(item);

  // 2. Localities & verified Jalpaiguri landmarks
  for (const item of LOCAL_PLACE_SEARCH_ITEMS) addItem(item);
  for (const place of JALPAIGURI_EXPLORE_PLACES) {
    addItem({
      id: `exp-${place.id}`,
      title: place.name,
      subtitle: `${place.subcategory || place.category} • Jalpaiguri`,
      entityType: 'place',
      group: 'places',
      icon: 'map-pin',
      route: {
        view: 'maps-explorer',
        params: {
          viewMode: 'map',
          autoRoute: true,
          query: place.name,
          targetPlace: {
            id: place.id,
            placeId: place.placeId,
            name: place.name,
            category: place.category,
            subcategory: place.subcategory,
            formattedAddress: place.formattedAddress,
            lat: place.lat,
            lng: place.lng,
            rating: place.rating
          }
        }
      },
      keywords: [place.name, place.category, place.subcategory, place.formattedAddress, ...(place.features || [])]
        .filter(Boolean)
        .map((s) => String(s).toLowerCase()),
      lat: place.lat,
      lng: place.lng,
      address: place.formattedAddress,
      priority: 74,
      source: 'local_landmark',
      isMapDestination: true,
      autoRouteOnSelect: true
    });
  }

  // 3. Government schemes, documents & official websites
  const schemesToIndex = [...VERIFIED_ENHANCED_SCHEMES, ...(sources.govSchemes || [])];
  for (const s of schemesToIndex) {
    if (!isPubliclyIndexable(s)) continue;
    const isLoan = s.kind === 'loan' || (Array.isArray(s.categories) && s.categories.includes('loans')) || /loan|credit card/i.test(String(s.name || ''));
    const isScholarship = s.kind === 'scholarship' || (Array.isArray(s.categories) && s.categories.includes('scholarships')) || /scholarship|stipend|kanyashree|svmcm|aikyashree/i.test(String(s.name || ''));
    addItem({
      id: `gov-scheme-${s.id}`,
      title: String(s.name),
      titleBn: s.bengaliName || s.nameBn,
      subtitle: isLoan ? 'Government Loan' : isScholarship ? 'Scholarship' : 'Government Scheme',
      entityType: isLoan ? 'gov_loan' : isScholarship ? 'gov_scholarship' : 'gov_scheme',
      group: 'government',
      icon: isLoan || isScholarship ? 'graduation-cap' : 'landmark',
      route: {
        view: 'government',
        params: {
          section: isLoan ? 'loans' : isScholarship ? 'scholarships' : 'schemes',
          schemeId: s.id,
          query: s.name
        }
      },
      keywords: [s.name, s.bengaliName || '', s.department || '', s.overview || '', s.financialBenefitSummary || '', ...(Array.isArray(s.categories) ? s.categories : []), ...(Array.isArray(s.previousNames) ? s.previousNames : [])]
        .filter(Boolean)
        .map((x) => String(x).toLowerCase()),
      bengaliAliases: s.bengaliName ? [s.bengaliName] : [],
      priority: s.id === 'wb-student-credit-card' ? 96 : 82,
      source: 'gov_data',
      badge: /central/i.test(String(s.level || '')) ? 'Central' : /west bengal/i.test(String(s.level || '')) ? 'WB Govt' : 'District'
    });
  }

  for (const d of VERIFIED_DOCUMENT_GUIDES) {
    addItem({
      id: `gov-doc-${d.id}`,
      title: d.name,
      titleBn: d.bengaliName,
      subtitle: 'Document & Certificate Guide',
      entityType: 'gov_document',
      group: 'government',
      icon: 'file-text',
      route: {
        view: 'government',
        params: { section: 'documents', query: d.name }
      },
      keywords: [d.name, d.bengaliName || '', d.category || '', d.issuingAuthority || '', d.whatItIs || '']
        .filter(Boolean)
        .map((x) => String(x).toLowerCase()),
      bengaliAliases: d.bengaliName ? [d.bengaliName] : [],
      priority: 72,
      source: 'gov_data'
    });
  }

  for (const w of VERIFIED_OFFICIAL_WEBSITES) {
    addItem({
      id: `gov-web-${w.id}`,
      title: w.name,
      subtitle: 'Official Government Website',
      entityType: 'gov_website',
      group: 'government',
      icon: 'globe',
      route: {
        view: 'government',
        params: { section: 'websites', query: w.name }
      },
      keywords: [w.name, w.category || '', w.level || '', w.domain || '', w.description || '']
        .filter(Boolean)
        .map((x) => String(x).toLowerCase()),
      priority: 65,
      source: 'gov_data'
    });
  }

  // 4. Published MYJPG shops
  const shopsList = sources.shops || [];
  for (const shop of shopsList) {
    if (!isPubliclyIndexable(shop)) continue;
    const id = String(shop.id || '');
    if (!id || !shop.name) continue;
    addItem({
      id: `shop-${id}`,
      title: String(shop.name),
      subtitle: `${shop.category || 'Local Shop'}${shop.locality ? ` • ${shop.locality}` : ''}`,
      entityType: 'shop',
      group: 'businesses',
      icon: 'store',
      route: { view: 'shop-detail', params: { shopId: id } },
      keywords: [shop.name, shop.category, shop.locality, shop.description].filter(Boolean).map((v) => String(v).toLowerCase()),
      area: shop.locality || undefined,
      lat: typeof shop.lat === 'number' ? shop.lat : undefined,
      lng: typeof shop.lng === 'number' ? shop.lng : undefined,
      priority: 70,
      source: 'firestore'
    });
  }

  // 5. Published MYJPG restaurants and cafés
  for (const rest of sources.restaurants || []) {
    if (!isPubliclyIndexable(rest)) continue;
    const id = String(rest.id || '');
    if (!id || !rest.name) continue;
    const isCafe = /cafe|coffee|tea|bakery/i.test(`${rest.category || ''} ${rest.name}`);
    addItem({
      id: `rest-${id}`,
      title: String(rest.name),
      subtitle: `${rest.category || 'Dining'}${rest.locality ? ` • ${rest.locality}` : ''}`,
      entityType: isCafe ? 'cafe' : 'restaurant',
      group: 'businesses',
      icon: isCafe ? 'coffee' : 'utensils',
      route: { view: 'restaurant-detail', params: { restaurantId: id } },
      keywords: [rest.name, rest.category, rest.locality, rest.cuisine, rest.address]
        .filter(Boolean)
        .map((v) => String(v).toLowerCase()),
      area: rest.locality || undefined,
      lat: typeof rest.lat === 'number' ? rest.lat : undefined,
      lng: typeof rest.lng === 'number' ? rest.lng : undefined,
      priority: 76,
      source: 'firestore'
    });
  }

  // 6. Live Doctors (public chamber info only — no private phone/medical records)
  for (const docItem of sources.doctors || []) {
    if (!isPubliclyIndexable(docItem)) continue;
    const id = String(docItem.id || '');
    if (!id || !docItem.name) continue;
    addItem({
      id: `doc-${id}`,
      title: String(docItem.name),
      subtitle: `${docItem.specialization || docItem.specialty || 'Doctor'}${docItem.hospital || docItem.clinicName ? ` • ${docItem.hospital || docItem.clinicName}` : ''}`,
      entityType: 'doctor',
      group: 'healthcare',
      icon: 'stethoscope',
      route: { view: 'doctor-detail', params: { doctorId: id, doctor: docItem } },
      keywords: [docItem.name, docItem.specialization, docItem.specialty, docItem.hospital, docItem.clinicName, docItem.area]
        .filter(Boolean)
        .map((v) => String(v).toLowerCase()),
      area: docItem.area || undefined,
      priority: 74,
      source: 'firestore'
    });
  }

  // 7. Live Published Workers (public profession/area only — no personal phone numbers)
  for (const w of sources.workers || []) {
    if (!isPubliclyIndexable(w)) continue;
    const id = String(w.id || '');
    if (!id || !w.name) continue;
    addItem({
      id: `worker-${id}`,
      title: String(w.name),
      subtitle: `${w.profession || w.category || 'Local Worker'}${w.serviceArea ? ` • ${w.serviceArea}` : ''}`,
      entityType: 'worker',
      group: 'services',
      icon: 'wrench',
      route: { view: 'worker-detail', params: { workerId: id, worker: w } },
      keywords: [w.name, w.profession, w.category, w.serviceArea].filter(Boolean).map((v) => String(v).toLowerCase()),
      area: w.serviceArea || undefined,
      priority: 62,
      source: 'firestore'
    });
  }

  // 8. Live Published Jobs (never job applications or private applicant data)
  for (const job of sources.jobs || []) {
    if (!isPubliclyIndexable(job)) continue;
    const id = String(job.id || '');
    if (!id || !job.title) continue;
    addItem({
      id: `job-${id}`,
      title: String(job.title),
      subtitle: `${job.company || job.employerName || 'Jalpaiguri Employer'}${job.locality ? ` • ${job.locality}` : ''}`,
      entityType: 'job',
      group: 'jobs',
      icon: 'briefcase',
      route: { view: 'job-detail', params: { jobId: id, job } },
      keywords: [job.title, job.company, job.category, job.locality, job.employmentType]
        .filter(Boolean)
        .map((v) => String(v).toLowerCase()),
      area: job.locality || undefined,
      priority: 74,
      source: 'firestore'
    });
  }

  // 9. Live Rentals
  for (const rental of sources.rentals || []) {
    if (!isPubliclyIndexable(rental)) continue;
    const id = String(rental.id || '');
    if (!id || !rental.title) continue;
    addItem({
      id: `rental-${id}`,
      title: String(rental.title),
      subtitle: `${rental.category || 'Rental'}${rental.locality ? ` • ${rental.locality}` : ''}`,
      entityType: 'rental',
      group: 'services',
      icon: 'home',
      route: { view: 'rental-detail', params: { rentalId: id } },
      keywords: [rental.title, rental.category, rental.locality].filter(Boolean).map((v) => String(v).toLowerCase()),
      area: rental.locality || undefined,
      priority: 68,
      source: 'firestore'
    });
  }

  // 10. City Pulse News & Alerts
  for (const n of sources.news || []) {
    if (!isPubliclyIndexable(n)) continue;
    const id = String(n.id || '');
    if (!id || !n.title) continue;
    addItem({
      id: `news-${id}`,
      title: String(n.title),
      subtitle: `${n.category || 'City Pulse'} • News`,
      entityType: 'news',
      group: 'news',
      icon: 'newspaper',
      route: { view: 'city-pulse-detail', params: { articleId: id, newsId: id } },
      keywords: [n.title, n.category, n.locality, n.summary].filter(Boolean).map((v) => String(v).toLowerCase()),
      priority: 60,
      source: 'firestore'
    });
  }

  // 11. Apply Admin Destination Overrides
  for (const ov of adminConfig?.overrides || []) {
    if (!ov.enabled || !ov.query || !ov.view) continue;
    addItem({
      id: `admin-override-${ov.id}`,
      title: ov.title || ov.query,
      subtitle: ov.subtitle || 'Featured shortcut',
      entityType: 'service',
      group: 'services',
      icon: 'search',
      route: { view: ov.view, params: ov.params },
      keywords: [ov.query.toLowerCase(), (ov.title || '').toLowerCase()].filter(Boolean),
      priority: 100,
      source: 'admin',
      badge: 'Official'
    });
  }

  // 12. Inject Admin Synonym Rules across matching entries
  if (adminConfig?.synonymRules?.length) {
    const activeRules = adminConfig.synonymRules.filter((r) => r.enabled && r.term);
    for (const item of byId.values()) {
      for (const rule of activeRules) {
        const termLower = normalizeQuery(rule.term);
        const matchesItem =
          normalizeQuery(item.title).includes(termLower) ||
          item.keywords.some((k) => normalizeQuery(k).includes(termLower)) ||
          (rule.category && normalizeQuery(item.subtitle).includes(normalizeQuery(rule.category)));
        if (matchesItem) {
          item.synonyms = Array.from(new Set([...(item.synonyms || []), ...(rule.synonyms || [])]));
          item.bengaliAliases = Array.from(new Set([...(item.bengaliAliases || []), ...(rule.bengaliAliases || [])]));
          item.romanizedAliases = Array.from(new Set([...(item.romanizedAliases || []), ...(rule.romanizedAliases || [])]));
        }
      }
    }
  }

  return Array.from(byId.values());
}

/**
 * Search and rank index items, returning grouped results capped for crisp UX.
 */
export function searchUniversalIndex(
  items: UniversalSearchItem[],
  query: string,
  options?: { maxTotal?: number; maxPerGroup?: number }
): { flat: ScoredSearchResult[]; grouped: GroupedSearchResults[] } {
  const maxTotal = options?.maxTotal ?? 24;
  const maxPerGroup = options?.maxPerGroup ?? 6;
  const q = normalizeQuery(query);
  if (!q) return { flat: [], grouped: [] };

  // These words describe a shopping request, not an available product. The
  // shortcut opens the marketplace with the original query; it makes no stock claim.
  const shoppingIntent = /(?:^|\s)(?:rice|chal|chaal|basmati|gobindobhog|govindobhog|miniket|mustard oil|sorisher tel|sorsher tel|notebook|khata|atta|dal)(?:$|\s)/u.test(q) ||
    /চাল|গোবিন্দভোগ|সরিষার তেল|খাতা/u.test(q);

  const scored: ScoredSearchResult[] = [];
  for (const item of items) {
    if (shoppingIntent && !['product', 'shop', 'restaurant', 'cafe'].includes(item.entityType)) continue;
    const res = scoreSearchItem(item, q);
    if (res) scored.push(res);
  }
  if (shoppingIntent) {
    const item: UniversalSearchItem = {
      id: 'marketplace-query', title: `Search marketplace for “${query.trim()}”`,
      titleBn: `বাজারে খুঁজুন “${query.trim()}”`, subtitle: 'Search local shops',
      entityType: 'product', group: 'businesses', icon: 'shopping-bag',
      route: { view: 'shop-marketplace', params: { query: query.trim() } },
      keywords: [], source: 'registry',
    };
    scored.push({ item, score: 200, matchType: 'exact', highlightRanges: [] });
  }

  scored.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    return a.item.title.localeCompare(b.item.title);
  });

  const groupBuckets = new Map<SearchGroupKey, ScoredSearchResult[]>();
  const flat: ScoredSearchResult[] = [];

  for (const entry of scored) {
    if (flat.length >= maxTotal) break;
    const g = entry.item.group;
    const list = groupBuckets.get(g) || [];
    if (list.length >= maxPerGroup) continue;
    list.push(entry);
    groupBuckets.set(g, list);
    flat.push(entry);
  }

  const grouped: GroupedSearchResults[] = Array.from(groupBuckets.entries())
    .map(([group, groupItems]) => ({
      group,
      label: SEARCH_GROUP_META[group].label,
      labelBn: SEARCH_GROUP_META[group].labelBn,
      items: groupItems
    }))
    .sort((a, b) => SEARCH_GROUP_META[a.group].order - SEARCH_GROUP_META[b.group].order);

  return { flat, grouped };
}

const BLOOD_GROUP_PATTERNS: Array<{ group: string; regex: RegExp }> = [
  { group: 'AB+', regex: /\b(ab\s*\+|ab\s*positive|ab\s*pos)\b/i },
  { group: 'AB-', regex: /\b(ab\s*-|ab\s*negative|ab\s*neg)\b/i },
  { group: 'A+', regex: /\b(a\s*\+|a\s*positive|a\s*pos)\b/i },
  { group: 'A-', regex: /\b(a\s*-|a\s*negative|a\s*neg)\b/i },
  { group: 'B+', regex: /\b(b\s*\+|b\s*positive|b\s*pos)\b/i },
  { group: 'B-', regex: /\b(b\s*-|b\s*negative|b\s*neg)\b/i },
  { group: 'O+', regex: /\b(o\s*\+|o\s*positive|o\s*pos)\b/i },
  { group: 'O-', regex: /\b(o\s*-|o\s*negative|o\s*neg)\b/i }
];

function compactKey(value: string): string {
  return normalizeQuery(value).replace(/\s+/g, '');
}

function extractAreaMention(query: string): string | undefined {
  const lower = normalizeQuery(query);
  const compact = compactKey(query);
  for (const loc of LOCAL_PLACE_SEARCH_ITEMS) {
    const nameLower = normalizeQuery(loc.title);
    const nameCompact = compactKey(loc.title);
    if ((nameLower.length >= 3 && lower.includes(nameLower)) || (nameCompact.length >= 5 && compact.includes(nameCompact))) {
      return loc.title;
    }
    if (loc.bengaliAliases?.some((bn) => lower.includes(normalizeQuery(bn)))) {
      return loc.title;
    }
  }
  const nearMatch = lower.match(/\b(?:near|at|in|around)\s+([a-z][a-z\s]{2,28})/i);
  if (nearMatch) return nearMatch[1].trim();
  return undefined;
}

/**
 * Deterministic natural-language search intent resolver.
 * Never calls Gemini, never invents routes/businesses/coordinates,
 * and never falls back to Workers for unmatched queries.
 */
export function resolveSearchIntent(rawQuery: string): ResolvedSearchIntent {
  const q = normalizeQuery(rawQuery);
  const extractedArea = extractAreaMention(q);

  // 1. Explicit navigation intent ("take me to Shantipara", "route to Kadamtala", "directions to ...")
  const navMatch = q.match(/^(?:take me to|go to|navigate to|route to|directions? to|how to reach|way to)\s+(.+)$/i);
  if (navMatch) {
    const destName = navMatch[1].trim();
    const destCompact = compactKey(destName);
    const knownLoc = LOCAL_PLACE_SEARCH_ITEMS.find((l) => {
      const lc = compactKey(l.title);
      return lc === destCompact || lc.includes(destCompact) || destCompact.includes(lc);
    });
    return {
      rawQuery,
      normalizedQuery: q,
      kind: 'route_to_place',
      confidence: knownLoc ? 0.96 : 0.8,
      extractedArea: knownLoc?.title || destName,
      target: knownLoc
        ? knownLoc.route
        : { view: 'maps-explorer', params: { viewMode: 'map', autoRoute: true, query: destName } },
      reason: 'Navigation request detected'
    };
  }

  // 2. Blood group / donor / blood bank intent
  const bloodMatch = BLOOD_GROUP_PATTERNS.find((p) => p.regex.test(q));
  if (bloodMatch || /\bblood\s*(donor|help|need|urgent|emergency|group)?\b|রক্ত/i.test(q)) {
    const isBank = /blood\s*bank|ব্লাড\s*ব্যাংক/i.test(q);
    return {
      rawQuery,
      normalizedQuery: q,
      kind: isBank ? 'blood_bank' : 'blood_donor',
      confidence: 0.95,
      extractedBloodGroup: bloodMatch?.group,
      extractedArea,
      target: {
        view: 'blood',
        params: {
          tab: isBank ? 'banks' : 'donors',
          ...(bloodMatch ? { bloodGroup: bloodMatch.group } : {})
        }
      },
      reason: bloodMatch ? `Detected blood group ${bloodMatch.group}` : 'Blood services query'
    };
  }

  // 3. Rentals ("I want to rent a scooty", "car rental", "flat for rent", "event hall")
  if (/\b(rent|rental|hire|lease|to-?let|pg|bhara|event hall|marriage hall|bibah bhawan|banquet)\b|ভাড়া|বিবাহ ভবন|অনুষ্ঠান বাড়ি/i.test(q)) {
    let category = '';
    if (/event hall|marriage hall|bibah bhawan|banquet|community hall|বিবাহ ভবন|অনুষ্ঠান বাড়ি/i.test(q)) category = 'Event Hall Rental';
    else if (/scooty|scooter|bike|motorcycle|two\s*wheeler/i.test(q)) category = 'Bike & Scooty';
    else if (/car|suv|sedan|tempo/i.test(q)) category = 'Car Rental';
    else if (/house|flat|room|pg|mess|hostel|bhk/i.test(q)) category = 'House & Flat';
    return {
      rawQuery,
      normalizedQuery: q,
      kind: 'rental',
      confidence: 0.92,
      extractedEntity: category || 'Rental',
      extractedArea,
      target: {
        view: 'rentals',
        params: {
          ...(category ? { category } : {}),
          query: rawQuery,
          ...(extractedArea ? { area: extractedArea } : {})
        }
      },
      reason: 'Rental intent detected'
    };
  }

  // 4. Vehicle / Mechanic ("I need a mechanic near Kadamtala", "car repair", "puncture")
  if (/\b(mechanic|puncture|garage|car repair|bike repair|towing|petrol pump|ev charg|auto repair|car wash)\b|মেকানিক|পাংচার|গ্যারেজ/i.test(q)) {
    const category = /bike|scooty|puncture|tyre/i.test(q)
      ? 'Bike Repair'
      : /car|suv|ac|engine/i.test(q)
      ? 'Car Mechanic'
      : '';
    return {
      rawQuery,
      normalizedQuery: q,
      kind: 'vehicle_service',
      confidence: 0.93,
      extractedEntity: category || 'Mechanic',
      extractedArea,
      target: {
        view: 'vehicle-services',
        params: {
          ...(category ? { category } : {}),
          query: category || 'mechanic',
          ...(extractedArea ? { area: extractedArea } : {})
        }
      },
      reason: 'Vehicle service intent detected'
    };
  }

  // 5. Animal Care & Pets
  if (/\b(pet|pets|dog|puppy|cat|kitten|vet|veterinary|aquarium|grooming)\b|পোষ্য|কুকুর|বিড়াল|পশু/i.test(q)) {
    const tab = /vet|doctor|clinic|vaccin/i.test(q)
      ? 'Vet Doctors'
      : /food|feed/i.test(q)
      ? 'Pet Food'
      : /groom|bath|boarding/i.test(q)
      ? 'Grooming'
      : 'Pet Shops';
    return {
      rawQuery,
      normalizedQuery: q,
      kind: 'animal_care',
      confidence: 0.93,
      extractedEntity: tab,
      extractedArea,
      target: {
        view: 'animal-care',
        params: { tab, query: rawQuery }
      },
      reason: 'Animal care intent detected'
    };
  }

  // 5b. Krishi Connect (Farming, Tea Gardens, Soil Testing, KVK, Mandi Prices)
  if (/\b(krishi|tea\s*farm(?:ing|er)?|tea\s*garden|cha\s*bagan|soil\s*test(?:ing)?|soil\s*health|kvk|paddy|potato|mandi|crop\s*advisory|agriculture|farming|krishak\s*bandhu)\b|কৃষি|চা\s*চাষ|চা\s*বাগান|মাটি\s*পরীক্ষা|কৃষক\s*বন্ধু|ধান|আলু/i.test(q)) {
    const tab = /soil|kvk|seed|fertilizer|procurement|মাটি|কেভিকে|বীজ/i.test(q)
      ? 'services'
      : /mandi|price|বাজার\s*দর/i.test(q)
      ? 'prices'
      : 'advisory';
    return {
      rawQuery,
      normalizedQuery: q,
      kind: 'krishi',
      confidence: 0.94,
      extractedArea,
      target: {
        view: 'krishi-connect',
        params: { tab }
      },
      reason: 'Krishi Connect agricultural intent detected'
    };
  }

  // 5c. Water Jar Suppliers & Local Haats
  if (/\b(water\s*jar|drinking\s*water|mineral\s*water|joler\s*jar|ro\s*water)\b|জলের\s*জার|পানীয়\s*জল/i.test(q)) {
    return {
      rawQuery,
      normalizedQuery: q,
      kind: 'water_haat',
      confidence: 0.93,
      extractedArea,
      target: { view: 'shop-marketplace', params: { tab: 'water-suppliers' } },
      reason: 'Water jar supplier query'
    };
  }
  if (/\b(haat|sabji\s*haat|belakoba\s*haat|dinbazar|weekly\s*market)\b|হাট|দিনবাজার|বেলাকোবা/i.test(q)) {
    return {
      rawQuery,
      normalizedQuery: q,
      kind: 'water_haat',
      confidence: 0.92,
      extractedArea,
      target: { view: 'shop-marketplace', params: { tab: 'haats' } },
      reason: 'Local haat & market query'
    };
  }

  // 5d. Home Tutors & Tuition (direct to WorkersView Home Tutors & Coaching)
  if (/\b(home\s*tutor|private\s*tutor|maths?\s*tuition|physics\s*tutor|bengali\s*tutor|english\s*tutor|science\s*tuition|tuition|mastermoshai)\b|হোম\s*টিউটর|টিউশন|গৃহশিক্ষক/i.test(q)) {
    return {
      rawQuery,
      normalizedQuery: q,
      kind: 'worker',
      confidence: 0.93,
      extractedArea,
      target: {
        view: 'workers',
        params: { category: 'Home Tutors & Coaching', query: rawQuery }
      },
      reason: 'Home tutor query'
    };
  }

  // 6. Government Schemes / WBSEDCL / BSK / Ration / Scholarships / Loans / Documents
  if (/\b(electricity\s*bill|wbsedcl|power\s*cut|electric\s*office|vidyut|bijli|current\s*bill)\b|বিদ্যুৎ|কারেন্ট\s*বিল/i.test(q)) {
    return {
      rawQuery,
      normalizedQuery: q,
      kind: 'government',
      confidence: 0.95,
      target: { view: 'government', params: { section: 'electricity', query: rawQuery } },
      reason: 'WBSEDCL electricity office & bill intent detected'
    };
  }
  if (/\b(bsk|bangla\s*sahayata\s*kendra)\b|বাংলা\s*সহায়তা\s*কেন্দ্র|বিএসকে/i.test(q)) {
    return {
      rawQuery,
      normalizedQuery: q,
      kind: 'government',
      confidence: 0.95,
      target: { view: 'government', params: { section: 'bsk', query: rawQuery } },
      reason: 'Bangla Sahayata Kendra (BSK) finder intent detected'
    };
  }
  if (/\b(ration\s*dealer|aamar\s*ration|khadyasathi|fps\s*dealer)\b|রেশন|আমার\s*রেশন|খাদ্যসাথী/i.test(q)) {
    return {
      rawQuery,
      normalizedQuery: q,
      kind: 'government',
      confidence: 0.95,
      target: { view: 'government', params: { section: 'food-ration', query: rawQuery } },
      reason: 'Food & Ration guide intent detected'
    };
  }
  if (/\b(student credit card|wbscc|education loan|study loan|scholarship|svmcm|kanyashree|aikyashree|lakshmir bhandar|swasthya sathi|ayushman|pm-?jay|banglar bari|yuva sathi|bharsha|ration card|aadhaar|pan card|voter id|caste certificate|domicile|govt|government|scheme|yojana)\b|সরকারি|স্কলারশিপ|বৃত্তি|ঋণ/i.test(q)) {
    const isScc = /student credit card|wbscc/i.test(q);
    const section = /education loan|study loan|loan|credit card/i.test(q)
      ? 'loans'
      : /scholarship|svmcm|kanyashree|aikyashree|stipend/i.test(q)
      ? 'scholarships'
      : /ration|aadhaar|pan card|voter|certificate|domicile|passport/i.test(q)
      ? 'documents'
      : 'schemes';
    return {
      rawQuery,
      normalizedQuery: q,
      kind: 'government',
      confidence: 0.94,
      target: {
        view: 'government',
        params: {
          section,
          ...(isScc ? { schemeId: 'wb-student-credit-card' } : {}),
          query: rawQuery
        }
      },
      reason: 'Government scheme/service intent detected'
    };
  }

  // 7. Pharmacies
  if (/\b(pharmacy|medicine|medical store|chemist|drugstore|osudh|oshudh)\b|ওষুধ|ফার্মেসি/i.test(q)) {
    return {
      rawQuery,
      normalizedQuery: q,
      kind: 'pharmacy',
      confidence: 0.92,
      extractedArea,
      target: { view: 'pharmacy', params: { query: rawQuery } }
    };
  }

  // 7b. Police / Cybercrime 1930 / Emergency SOS / Ambulance
  if (/\b(police|thana|kotwali|cybercrime|1930|sanchar\s*saathi|sos|112|108\s*ambulance|women\s*helpline)\b|পুলিশ|থানা|সাইবার\s*ক্রাইম/i.test(q)) {
    return {
      rawQuery,
      normalizedQuery: q,
      kind: 'emergency',
      confidence: 0.94,
      target: { view: 'emergency', params: { query: rawQuery } },
      reason: 'Emergency & Police safety intent detected'
    };
  }

  // 8. Doctors & Hospitals
  if (/\b(doctor|cardiologist|dentist|pediatrician|gynecologist|dermatologist|orthopedic|neurologist|ent|hospital|nursing home|ambulance|clinic)\b|ডাক্তার|হাসপাতাল/i.test(q)) {
    const isHospital = /hospital|nursing home|ambulance/i.test(q);
    return {
      rawQuery,
      normalizedQuery: q,
      kind: 'medical',
      confidence: 0.92,
      extractedArea,
      target: {
        view: 'medical',
        params: { tab: isHospital ? 'hospitals' : 'doctors', query: rawQuery }
      }
    };
  }

  // 9. Cafés & Dining
  if (/\b(cafe|cafes|coffee|restaurant|bakery|cake|sweets|mishti|biryani|momo|momos|dhaba|pizza|burger|fast food|street food|dinner|lunch|khawar|khabar)\b|ক্যাফে|রেস্তোরাঁ|মিষ্টি|কেক|খাবার/i.test(q)) {
    let category = 'All Dining';
    if (/cafe|coffee|ক্যাফে/i.test(q)) category = 'Cafés & Coffee Shops';
    else if (/cake|bakery|কেক/i.test(q)) category = 'Bakeries';
    else if (/sweet|mishti|মিষ্টি/i.test(q)) category = 'Sweets & Mishti Shops';
    else if (/biryani|roll/i.test(q)) category = 'Biryani & Rolls';
    else if (/momo|chinese/i.test(q)) category = 'Chinese & Momos';
    else if (/dhaba/i.test(q)) category = 'Dhaba';
    else if (/restaurant|রেস্তোরাঁ/i.test(q)) category = 'Restaurants';
    return {
      rawQuery,
      normalizedQuery: q,
      kind: 'dining',
      confidence: 0.9,
      extractedArea,
      target: { view: 'dining-marketplace', params: { category, query: rawQuery } }
    };
  }

  // 10. Jobs
  if (/\b(job|jobs|vacancy|hiring|career|fresher|internship|chakri|utkarsh\s*bangla)\b|চাকরি|নিয়োগ/i.test(q)) {
    return {
      rawQuery,
      normalizedQuery: q,
      kind: 'job',
      confidence: 0.91,
      target: { view: 'jobs', params: { query: rawQuery } }
    };
  }

  // 11. Workers (ONLY explicit home/trade workers)
  if (/\b(electrician|plumber|carpenter|painter|mason|rajmistri|ac repair|fridge repair|welder|maid|cleaner)\b|ইলেকট্রিশিয়ান|প্লাম্বার|রাজমিস্ত্রি/i.test(q)) {
    return {
      rawQuery,
      normalizedQuery: q,
      kind: 'worker',
      confidence: 0.9,
      extractedArea,
      target: { view: 'workers', params: { query: rawQuery, ...(extractedArea ? { area: extractedArea } : {}) } }
    };
  }

  // 11b. Tourism & Heritage
  if (/\b(gorumara|lataguri|rajbari|gajoldoba|teesta\s*udyan|jubilee\s*park|tourism|tourist|heritage|weekend\s*spot)\b|পর্যটন|গোরুমারা|লাটাগুড়ি|রাজবাড়ি|গজলডোবা/i.test(q)) {
    return {
      rawQuery,
      normalizedQuery: q,
      kind: 'tourism',
      confidence: 0.91,
      target: { view: 'discover', params: { section: 'tourism', query: rawQuery } },
      reason: 'Jalpaiguri tourism & heritage intent detected'
    };
  }

  // 11c. Disaster & Weather Alerts
  if (/\b(weather|flood|teesta\s*alert|imd|sachet|waterlogging|disaster|bonna)\b|আবহাওয়া|বন্যা|সতর্কতা/i.test(q)) {
    return {
      rawQuery,
      normalizedQuery: q,
      kind: 'disaster_alert',
      confidence: 0.91,
      target: { view: 'alerts', params: { query: rawQuery } },
      reason: 'Weather & disaster alert intent detected'
    };
  }

  // 12. Exact known Jalpaiguri locality name without service keyword → route on map!
  const qCompact = compactKey(q);
  const exactLoc = LOCAL_PLACE_SEARCH_ITEMS.find(
    (l) =>
      compactKey(l.title) === qCompact ||
      l.bengaliAliases?.some((bn) => normalizeQuery(bn) === q)
  );
  if (exactLoc) {
    return {
      rawQuery,
      normalizedQuery: q,
      kind: 'route_to_place',
      confidence: 0.95,
      extractedArea: exactLoc.title,
      target: exactLoc.route
    };
  }

  // 13. Banks, Transport, Courier, Education, Civic, News
  if (/\b(bank|atm|ifsc)\b|ব্যাংক|এটিএম/i.test(q)) {
    return { rawQuery, normalizedQuery: q, kind: 'bank', confidence: 0.9, target: { view: 'banks-atms' } };
  }
  if (/\b(cab|taxi|bus|train|train\s*timing|toto|nbstc|njp|transport)\b|টোটো|বাস|ট্রেন/i.test(q)) {
    return { rawQuery, normalizedQuery: q, kind: 'transport', confidence: 0.88, target: { view: 'transport', params: { query: rawQuery } } };
  }
  if (/\b(courier|parcel|post office|dtdc|delhivery)\b|কুরিয়ার/i.test(q)) {
    return { rawQuery, normalizedQuery: q, kind: 'courier', confidence: 0.88, target: { view: 'courier' } };
  }
  if (/\b(school|college|coaching|library|education)\b|স্কুল|কলেজ/i.test(q)) {
    return { rawQuery, normalizedQuery: q, kind: 'education', confidence: 0.86, target: { view: 'education' } };
  }
  if (/\b(news|city pulse)\b|খবর|সংবাদ/i.test(q)) {
    return { rawQuery, normalizedQuery: q, kind: 'news', confidence: 0.88, target: { view: 'city-pulse' } };
  }

  // Ambiguous — do NOT redirect to Workers!
  return {
    rawQuery,
    normalizedQuery: q,
    kind: 'ambiguous',
    confidence: 0.25,
    reason: 'No single high-confidence match; show grouped suggestions'
  };
}

// === Local Search History & Offline Cache Helpers ===

export function isSearchHistoryEnabled(): boolean {
  try {
    const val = localStorage.getItem(SEARCH_HISTORY_ENABLED_KEY);
    return val !== 'false';
  } catch {
    return true;
  }
}

export function setSearchHistoryEnabled(enabled: boolean): void {
  try {
    localStorage.setItem(SEARCH_HISTORY_ENABLED_KEY, enabled ? 'true' : 'false');
    if (!enabled) localStorage.removeItem(SEARCH_HISTORY_STORAGE_KEY);
  } catch {
    // ignore storage quota errors
  }
}

export function loadLocalSearchHistory(): SearchHistoryEntry[] {
  if (!isSearchHistoryEnabled()) return [];
  try {
    const raw = localStorage.getItem(SEARCH_HISTORY_STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.slice(0, MAX_HISTORY_ITEMS) : [];
  } catch {
    return [];
  }
}

export function saveLocalSearchHistoryEntry(entry: Omit<SearchHistoryEntry, 'id' | 'timestamp'>): SearchHistoryEntry[] {
  if (!isSearchHistoryEnabled()) return [];
  const q = String(entry.query || '').trim();
  if (!q) return loadLocalSearchHistory();

  const current = loadLocalSearchHistory().filter(
    (h) => normalizeQuery(h.query) !== normalizeQuery(q) || h.selectedTitle !== entry.selectedTitle
  );
  const next: SearchHistoryEntry[] = [
    {
      ...entry,
      query: q,
      id: `sh-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      timestamp: new Date().toISOString()
    },
    ...current
  ].slice(0, MAX_HISTORY_ITEMS);

  try {
    localStorage.setItem(SEARCH_HISTORY_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // ignore
  }
  return next;
}

export function deleteLocalSearchHistoryEntry(id: string): SearchHistoryEntry[] {
  const next = loadLocalSearchHistory().filter((h) => h.id !== id);
  try {
    localStorage.setItem(SEARCH_HISTORY_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // ignore
  }
  return next;
}

export function clearLocalSearchHistory(): void {
  try {
    localStorage.removeItem(SEARCH_HISTORY_STORAGE_KEY);
  } catch {
    // ignore
  }
}

export function getPopularShortcuts(items: UniversalSearchItem[], limit = 6): UniversalSearchItem[] {
  const tagged = items.filter((i) => i.isPopularShortcut);
  const sorted = (tagged.length >= 4 ? tagged : items).slice().sort((a, b) => (b.priority ?? 50) - (a.priority ?? 50));
  return sorted.slice(0, limit);
}

export function saveOfflineSearchCache(items: UniversalSearchItem[]): void {
  try {
    const publicSubset = items.filter((i) => i.source === 'registry' || i.source === 'local_landmark' || i.source === 'admin').slice(0, 180);
    localStorage.setItem(SEARCH_CACHE_KEY, JSON.stringify({ savedAt: Date.now(), items: publicSubset }));
  } catch {
    // ignore
  }
}

export function loadOfflineSearchCache(): UniversalSearchItem[] {
  try {
    const raw = localStorage.getItem(SEARCH_CACHE_KEY);
    if (!raw) return CORE_SEARCH_REGISTRY;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed?.items) && parsed.items.length > 0 ? parsed.items : CORE_SEARCH_REGISTRY;
  } catch {
    return CORE_SEARCH_REGISTRY;
  }
}
