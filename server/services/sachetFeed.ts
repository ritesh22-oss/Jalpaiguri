import { XMLParser } from 'fast-xml-parser';
import { createHash } from 'node:crypto';
import { capRing, overlapsDistrict } from './districtGeometry';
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

const localName = /jalpaiguri|জলপাইগুড়ি|জলপাইগুড়ি|जलपाईगुड़ी/iu;
const parser = new XMLParser({ removeNSPrefix: true, parseTagValue: false, processEntities: false });
const list = (value: any): any[] => value == null ? [] : Array.isArray(value) ? value : [value];
const str = (value: unknown) => typeof value === 'string' ? value.trim() : '';
function localArea(area: any) {
  const codes = list(area?.geocode).filter(g => str(g.valueName).toLowerCase() === 'lgd district code');
  if (codes.some(g => str(g.value) === '314')) return true;
  return list(area?.polygon).some(p => overlapsDistrict(capRing(str(p)))) || (!codes.length && localName.test(str(area?.areaDesc)));
}

export function parseSachetCapXml(xml: string) {
  if (/<!DOCTYPE/i.test(xml)) return null;
  const doc = parser.parse(xml)?.alert;
  if (!doc || !str(doc.identifier) || !str(doc.sender)) return null;
  const infos = list(doc.info);
  const info = infos.find(i => list(i.area).some(localArea) && /^en/i.test(str(i.language)))
    || infos.find(i => list(i.area).some(localArea)) || infos[0] || {};
  const areas = list(info.area), matches = areas.filter(localArea);
  const polygons = matches.flatMap(a => list(a.polygon).map(str).filter(p => capRing(p).length));
  return {
    identifier: str(doc.identifier), sender: str(doc.sender), senderName: str(info.senderName),
    msgType: str(doc.msgType), status: str(doc.status), scope: str(doc.scope), references: str(doc.references),
    sent: str(doc.sent), effective: str(info.effective), expires: str(info.expires),
    category: str(info.category), event: str(info.event), urgency: str(info.urgency), severity: str(info.severity),
    certainty: str(info.certainty), headline: str(info.headline), description: str(info.description),
    instruction: str(info.instruction), areaDesc: (matches.length ? matches : areas).map(a => str(a.areaDesc)).join('; '),
    local: matches.length > 0, polygons, polygon: polygons[0] || ''
  };
}

function capLinks(xml: string) {
  if (/<!DOCTYPE[^>]*\[/i.test(xml)) throw new Error('Unexpected feed document');
  let entries: {link: string; title: string}[];
  if (/<rss\b/i.test(xml)) {
    entries = list(parser.parse(xml)?.rss?.channel?.item).map(i => ({link: str(i.link), title: str(i.title) + ' ' + str(i.description)}));
  } else if (/<html\b/i.test(xml) && /CAP Integrated Alert System Warning Updates/i.test(xml)) {
    entries = Array.from(xml.matchAll(/<dd>\s*<a href="([^"]+)"[^>]*>([^<]*)<\/a>/gi), m => ({link:m[1], title:m[2]}));
    if (!entries.length) throw new Error('Unrecognized SACHET index');
  } else throw new Error('Unrecognized SACHET index');
  return [...new Set(entries.filter(e => /^https:\/\/sachet\.ndma\.gov\.in\/cap_public_website\/FetchXMLFile\?identifier=[\w.-]+$/i.test(e.link))
    .map(e => e.link))];
}

async function loadCap(link: string) {
  const previous = capCache.get(link);
  // Within a poll cycle, share immutable documents. Revalidate on subsequent cycles.
  const response = await fetch(link, { redirect:'error', headers:{Accept:'application/xml', ...(previous?.etag ? {'If-None-Match':previous.etag} : {})}, signal:AbortSignal.timeout(8000) });
  if (response.status === 304 && previous) return parseSachetCapXml(previous.xml);
  if (!response.ok) throw new Error('CAP retrieval failed');
  const xml = await response.text();
  if (xml.length > 1_000_000) throw new Error('Oversized CAP');
  if (capCache.size >= 300) capCache.delete(capCache.keys().next().value);
  capCache.set(link, {xml, etag:response.headers.get('etag')});
  return parseSachetCapXml(xml);
}

export async function parseSachetFeedXml(
  xml: string,
  options?: { nowMs?: number }
): Promise<DisasterAlertRecord[]> {
  const links = capLinks(xml);
  const retracted = new Set<string>(), records = new Map<string,DisasterAlertRecord>();
  let failures = 0, cursor = 0;
  const now = typeof options?.nowMs === 'number' && Number.isFinite(options.nowMs) ? options.nowMs : Date.now();
  const deadline = Date.now() + 20_000;
  async function worker() {
    while (cursor < links.length && Date.now() < deadline) {
      const link = links[cursor++];
      try {
        const cap = await loadCap(link);
        if (!cap) { failures++; continue; }
        if (cap.status !== 'Actual' || (cap.scope && cap.scope !== 'Public')) continue;
        const key = cap.sender + ',' + cap.identifier + ',' + cap.sent;
        if (['Cancel','Update'].includes(cap.msgType)) {
          for (const ref of cap.references.split(/\s+/)) if (ref.startsWith(cap.sender+',')) retracted.add(ref);
        }
        const issued = Date.parse(cap.sent), expires = Date.parse(cap.expires);
        if (!['Alert','Update'].includes(cap.msgType) || !cap.local || !Number.isFinite(issued) || !Number.isFinite(expires) || !(issued <= now && expires > now) || (cap.effective && (!Number.isFinite(Date.parse(cap.effective)) || !(Date.parse(cap.effective) <= now)))) continue;
        const alertType = /flood|বন্যা/i.test(cap.event) ? 'Flood Warning' : /thunder|lightning|বজ্র/i.test(cap.event) ? 'Lightning Warning'
          : /heavy rain|ভারী বৃষ্টি/i.test(cap.event) ? 'Heavy Rainfall' : 'District Emergency Notice';
        records.set(key,{
          id:'sachet-'+createHash('sha256').update(key).digest('hex').slice(0,32), title:(cap.headline || cap.event).slice(0,200),
          alertType, severity:cap.severity === 'Extreme' ? 'Critical' : cap.severity === 'Severe' ? 'Warning' : cap.severity === 'Moderate' ? 'Watch' : 'Advisory',
          affectedLocality:cap.areaDesc, district:'Jalpaiguri', description:cap.description || cap.headline,
          officialInstructions:cap.instruction, sourceName:cap.senderName || cap.sender, sourceUrl:link, issuedAt:new Date(issued).toISOString(), expiresAt:new Date(expires).toISOString(),
          isOfficial:true, verificationStatus:'verified', capDetails:{identifier:cap.identifier, category:cap.category, officialSeverity:cap.severity, msgType:cap.msgType, status:cap.status, effective:cap.effective, references:cap.references, urgency:cap.urgency, certainty:cap.certainty, polygon:cap.polygon, polygons:cap.polygons}
        });
      } catch { failures++; }
    }
  }
  await Promise.all(Array.from({length:4},worker));
  lastCapFetchFailures = failures + links.length - cursor;
  return [...records].filter(([key]) => !retracted.has(key)).map(([,value]) => value);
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
          ...(feedEtag && !cached.capFetchFailures ? { 'If-None-Match': feedEtag } : {})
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
      if (xml.length > MAX_FEED_BYTES) throw new Error('SACHET feed response was invalid or too large');
      const next: SachetFeedState = { checkedAt, fetchedAt: checkedAt, available: true, items: await parseSachetFeedXml(xml), capFetchFailures: lastCapFetchFailures };
      feedEtag = lastCapFetchFailures ? null : response.headers.get('etag');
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
