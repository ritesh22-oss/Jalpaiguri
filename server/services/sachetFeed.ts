import { DisasterAlertRecord } from '../../src/types/cityUpgrade';

const SACHET_FEED_URL = 'https://sachet.ndma.gov.in/cap_public_website/rss/rss_india.xml';
const CACHE_MS = 5 * 60 * 1000;
const MAX_FEED_BYTES = 2_000_000;

type SachetFeedState = {
  checkedAt: string | null;
  fetchedAt: string | null;
  available: boolean;
  error?: string;
  capFetchFailures?: number;
  items: DisasterAlertRecord[];
};

let cached: SachetFeedState = { checkedAt: null, fetchedAt: null, available: false, items: [] };
let lastCheckMs = 0;
let pending: Promise<SachetFeedState> | null = null;
let feedEtag: string | null = null;
const capCache = new Map<string, { xml: string; etag: string | null }>();

function decodeXml(value: string): string {
  return value
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'").replace(/&amp;/g, '&').replace(/&#(\d+);/g, (_m, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([\da-f]+);/gi, (_m, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/\s+/g, ' ').trim();
}

function tag(block: string, name: string): string {
  const escaped = name.replace(':', '\\:');
  return decodeXml(block.match(new RegExp(`<${escaped}\\b[^>]*>([\\s\\S]*?)<\\/${escaped}>`, 'i'))?.[1] || '');
}

export function parseSachetCapXml(xml: string): { identifier: string; sender: string; msgType: string; status: string; event: string; urgency: string; severity: string; certainty: string; sent: string; effective: string; expires: string; headline: string; description: string; instruction: string; areaDesc: string; polygon: string; references: string } | null {
  const alert = xml.match(/<(?:\w+:)?alert\b[^>]*>([\s\S]*?)<\/(?:\w+:)?alert>/i)?.[1];
  const info = alert?.match(/<(?:\w+:)?info\b[^>]*>([\s\S]*?)<\/(?:\w+:)?info>/i)?.[1];
  if (!alert || !info) return null;
  const area = info.match(/<(?:\w+:)?area\b[^>]*>([\s\S]*?)<\/(?:\w+:)?area>/i)?.[1] || '';
  return {
    identifier: tag(alert, 'identifier'), sender: tag(alert, 'sender'), msgType: tag(alert, 'msgType'), status: tag(alert, 'status'),
    event: tag(info, 'event'), urgency: tag(info, 'urgency'), severity: tag(info, 'severity'), certainty: tag(info, 'certainty'),
    sent: tag(alert, 'sent'), effective: tag(info, 'effective'), expires: tag(info, 'expires'), headline: tag(info, 'headline'),
    description: tag(info, 'description'), instruction: tag(info, 'instruction'), areaDesc: tag(area, 'areaDesc'),
    polygon: tag(area, 'polygon'), references: tag(alert, 'references')
  };
}

export async function parseSachetFeedXml(xml: string): Promise<DisasterAlertRecord[]> {
  const nowMs = Date.now();
  const out: DisasterAlertRecord[] = [];
  let capFetchFailures = 0;
  for (const match of xml.matchAll(/<item\b[^>]*>([\s\S]*?)<\/item>/gi)) {
    const block = match[1];
    const title = tag(block, 'title');
    const link = tag(block, 'link');
    const published = tag(block, 'pubDate') || tag(block, 'dc:date');
    const id = tag(block, 'guid') || link || title;
    const dateMs = Date.parse(published);
    if (!title || !/^https:\/\/sachet\.ndma\.gov\.in\//i.test(link)) continue;
    // Fetch CAP details only for entries whose RSS headline has a local or West
    // Bengal hint. The CAP area is then checked before any item is shown as local.
    const hint = `${title} ${tag(block, 'description')}`;
    if (!/jalpaiguri|जलपाईगुड़ी|west bengal|পশ্চিমবঙ্গ|পশ্চিম বঙ্গ/i.test(hint)) continue;
    if (Number.isFinite(dateMs) && dateMs > nowMs + 6 * 60 * 60 * 1000) continue;
    let cap: ReturnType<typeof parseSachetCapXml> = null;
    try {
      const previousCap = capCache.get(link);
      const capResponse = await fetch(link, {
        headers: { Accept: 'application/xml, text/xml', ...(previousCap?.etag ? { 'If-None-Match': previousCap.etag } : {}) },
        signal: AbortSignal.timeout(6_000)
      });
      if (capResponse.status === 304 && previousCap) {
        cap = parseSachetCapXml(previousCap.xml);
      } else if (capResponse.ok) {
        const capXml = await capResponse.text();
        if (capXml.length <= 1_000_000) {
          capCache.set(link, { xml: capXml, etag: capResponse.headers.get('etag') });
          cap = parseSachetCapXml(capXml);
        }
      } else capFetchFailures++;
    } catch { capFetchFailures++; /* keep the RSS entry out until CAP geography can be verified */ }
    if (!cap) continue;
    const area = cap.areaDesc || '';
    if (!/jalpaiguri|जलपाईगुड़ी/i.test(area)) continue;
    if (cap.status && !/^actual$/i.test(cap.status)) continue;
    if (/cancel/i.test(cap.msgType)) continue;
    const description = cap.description || cap.headline || title;
    const level = `${cap.event} ${cap.headline} ${cap.description} ${cap.severity}`;
    const severity = /^extreme$/i.test(cap.severity) ? 'Critical'
      : /^severe$/i.test(cap.severity) ? 'Warning'
        : /^moderate$/i.test(cap.severity) ? 'Watch' : 'Advisory';
    const eventText = `${cap.event} ${level}`;
    const alertType = /flood|inundation|বন্যা|জলমগ্ন/i.test(eventText) ? 'Flood Warning'
      : /rain|বৃষ্টি|বৃষ্টিপাত/i.test(eventText) ? 'Heavy Rainfall'
        : /lightning|thunderstorm|বজ্র|বজ্রপাত/i.test(eventText) ? 'Lightning Warning' : 'District Emergency Notice';
    const issued = Date.parse(cap.sent || published);
    const expiry = Date.parse(cap.expires);
    if (Number.isFinite(expiry) && expiry <= nowMs) continue;
    out.push({
      id: `sachet-${(cap.identifier || id).replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64)}`,
      title: title.slice(0, 180), alertType, severity,
      affectedLocality: area.slice(0, 120), district: 'Jalpaiguri',
      description: description.slice(0, 800), officialInstructions: cap.instruction.slice(0, 600), sourceName: cap.sender || 'NDMA SACHET', sourceUrl: link,
      issuedAt: Number.isFinite(issued) ? new Date(issued).toISOString() : new Date().toISOString(),
      expiresAt: Number.isFinite(expiry) ? new Date(expiry).toISOString() : new Date(nowMs + 6 * 60 * 60 * 1000).toISOString(),
      isOfficial: true, verificationStatus: 'verified',
      capDetails: { msgType: cap.msgType, status: cap.status, urgency: cap.urgency, certainty: cap.certainty, effective: cap.effective, polygon: cap.polygon, references: cap.references }
    });
  }
  lastCapFetchFailures = capFetchFailures;
  return out;
}

let lastCapFetchFailures = 0;

export async function getSachetFeedState(force = false): Promise<SachetFeedState> {
  if (!force && Date.now() - lastCheckMs < CACHE_MS) return cached;
  if (pending) return pending;
  pending = (async () => {
    const checkedAt = new Date().toISOString();
    try {
      const response = await fetch(SACHET_FEED_URL, {
        headers: {
          Accept: 'application/rss+xml, application/xml, text/xml',
          'User-Agent': 'MYJPG disaster feed monitor',
          ...(feedEtag ? { 'If-None-Match': feedEtag } : {})
        },
        signal: AbortSignal.timeout(10_000)
      });
      if (response.status === 304 && cached.fetchedAt) {
        cached = { ...cached, checkedAt, available: true, error: undefined };
        lastCheckMs = Date.now();
        return cached;
      }
      if (!response.ok) throw new Error(`SACHET returned HTTP ${response.status}`);
      const xml = await response.text();
      if (xml.length > MAX_FEED_BYTES || !/<rss\b|<rdf:RDF\b/i.test(xml)) throw new Error('SACHET feed response was invalid or too large');
      const next: SachetFeedState = { checkedAt, fetchedAt: checkedAt, available: true, items: await parseSachetFeedXml(xml), capFetchFailures: lastCapFetchFailures };
      feedEtag = response.headers.get('etag') || feedEtag;
      cached = next;
      lastCheckMs = Date.now();
      return next;
    } catch (error) {
      lastCheckMs = Date.now();
      cached = { ...cached, checkedAt, available: false, error: error instanceof Error ? error.message : 'SACHET feed unavailable' };
      return cached;
    } finally {
      pending = null;
    }
  })();
  return pending;
}

export function getCachedSachetFeedState(): SachetFeedState {
  return cached;
}
