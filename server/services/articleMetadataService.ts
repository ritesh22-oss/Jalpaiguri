import dns from 'dns/promises';
import net from 'net';

export interface ArticleMetadataResult {
  imageUrl?: string;
  imageSource?: 'og:image' | 'twitter:image' | 'json-ld';
  hasVerifiedImage: boolean;
  canonicalUrl?: string;
  publisher?: string;
  publishedAt?: string;
  checkedAt: string;
}

interface CacheEntry {
  data: ArticleMetadataResult;
  expiresAt: number;
}

const METADATA_CACHE_TTL_MS = 6 * 60 * 60 * 1000; // 6 hours
const NEGATIVE_CACHE_TTL_MS = 30 * 60 * 1000; // 30 minutes
const MAX_HTML_BYTES = 1.5 * 1024 * 1024; // 1.5 MB
const REQUEST_TIMEOUT_MS = 5000;
const MAX_REDIRECTS = 3;

const metadataCache = new Map<string, CacheEntry>();

const BLOCKED_IMAGE_PATTERNS = [
  /\.svg(\?|$)/i,
  /\/favicon/i,
  /apple-touch-icon/i,
  /sprite/i,
  /pixel/i,
  /1x1/i,
  /spacer/i,
  /blank\./i,
  /placeholder/i,
  /default[-_]?image/i,
  /no[-_]?image/i,
  /logo[-_]?(small|icon|mini|white|dark)?\.(png|jpg|jpeg|webp)/i,
  /gravatar\.com/i,
  /doubleclick\.net/i,
  /googlesyndication\.com/i,
  /facebook\.com\/tr/i,
  /^data:/i,
];

function isPrivateIp(ip: string): boolean {
  if (net.isIPv4(ip)) {
    const parts = ip.split('.').map(Number);
    if (parts.length !== 4 || parts.some((n) => Number.isNaN(n))) return true;
    const [a, b] = parts;
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 169 && b === 254) return true; // link-local / cloud metadata
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT
    if (a >= 224) return true; // multicast / reserved
    return false;
  }

  if (net.isIPv6(ip)) {
    const normalized = ip.toLowerCase();
    if (normalized === '::1' || normalized === '::') return true;
    if (normalized.startsWith('fc') || normalized.startsWith('fd')) return true; // ULA
    if (normalized.startsWith('fe80:')) return true; // link-local
    if (normalized.startsWith('ff')) return true; // multicast
    if (normalized.startsWith('::ffff:')) {
      return isPrivateIp(normalized.slice('::ffff:'.length));
    }
    return false;
  }

  return true;
}

async function assertSafePublicUrl(rawUrl: string): Promise<URL> {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new Error('Invalid URL');
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    throw new Error('Unsupported URL scheme');
  }

  if (parsed.username || parsed.password) {
    throw new Error('Credentials in URL are not allowed');
  }

  const hostname = parsed.hostname.toLowerCase();
  if (
    hostname === 'localhost' ||
    hostname.endsWith('.local') ||
    hostname.endsWith('.internal') ||
    hostname === 'metadata.google.internal'
  ) {
    throw new Error('Blocked hostname');
  }

  if (net.isIP(hostname)) {
    if (isPrivateIp(hostname)) {
      throw new Error('Blocked private IP');
    }
    return parsed;
  }

  const records = await dns.lookup(hostname, { all: true, verbatim: true });
  if (!records || records.length === 0) {
    throw new Error('Hostname could not be resolved');
  }
  for (const record of records) {
    if (isPrivateIp(record.address)) {
      throw new Error('Hostname resolved to private IP');
    }
  }

  return parsed;
}

async function safeFetch(rawUrl: string, options: RequestInit, redirects = 0): Promise<Response> {
  const safeUrl = await assertSafePublicUrl(rawUrl);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const response = await fetch(safeUrl.toString(), {
      ...options,
      redirect: 'manual',
      signal: controller.signal,
    });

    if (response.status >= 300 && response.status < 400 && response.headers.get('location')) {
      if (redirects >= MAX_REDIRECTS) {
        throw new Error('Too many redirects');
      }
      const nextUrl = new URL(response.headers.get('location')!, safeUrl).toString();
      return safeFetch(nextUrl, options, redirects + 1);
    }

    return response;
  } finally {
    clearTimeout(timer);
  }
}

function decodeHtmlEntities(value: string): string {
  return value
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .trim();
}

function extractMetaTags(html: string): Map<string, string> {
  const tags = new Map<string, string>();
  const metaRegex = /<meta\s+[^>]*>/gi;
  let match: RegExpExecArray | null;

  while ((match = metaRegex.exec(html)) !== null) {
    const tag = match[0];
    const attrMap: Record<string, string> = {};
    const attrRegex = /([a-zA-Z0-9:_-]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/g;
    let attrMatch: RegExpExecArray | null;
    while ((attrMatch = attrRegex.exec(tag)) !== null) {
      const key = attrMatch[1].toLowerCase();
      const val = attrMatch[2] ?? attrMatch[3] ?? attrMatch[4] ?? '';
      attrMap[key] = decodeHtmlEntities(val);
    }

    const name = (attrMap.property || attrMap.name || attrMap.itemprop || '').toLowerCase();
    const content = attrMap.content;
    if (name && content && !tags.has(name)) {
      tags.set(name, content);
    }
  }

  return tags;
}

function extractCanonicalUrl(html: string, baseUrl: string): string | undefined {
  const linkRegex = /<link\s+[^>]*rel=["']canonical["'][^>]*>/gi;
  const match = linkRegex.exec(html);
  if (!match) return undefined;
  const hrefMatch = /href\s*=\s*(?:"([^"]*)"|'([^']*)')/i.exec(match[0]);
  const rawHref = hrefMatch?.[1] || hrefMatch?.[2];
  if (!rawHref) return undefined;
  try {
    return new URL(decodeHtmlEntities(rawHref), baseUrl).toString();
  } catch {
    return undefined;
  }
}

function extractJsonLdImageAndMeta(html: string): {
  imageUrl?: string;
  publisher?: string;
  publishedAt?: string;
} {
  const scriptRegex = /<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi;
  let match: RegExpExecArray | null;

  while ((match = scriptRegex.exec(html)) !== null) {
    try {
      const rawJson = match[1].trim();
      if (!rawJson) continue;
      const parsed = JSON.parse(rawJson);
      const nodes = Array.isArray(parsed)
        ? parsed
        : Array.isArray(parsed?.['@graph'])
          ? parsed['@graph']
          : [parsed];

      for (const node of nodes) {
        if (!node || typeof node !== 'object') continue;
        const typeStr = Array.isArray(node['@type'])
          ? node['@type'].join(' ')
          : String(node['@type'] || '');
        if (!/(Article|NewsArticle|Report|BlogPosting|Event|WebPage)/i.test(typeStr)) continue;

        let imageUrl: string | undefined;
        const img = node.image || node.thumbnailUrl;
        if (typeof img === 'string') {
          imageUrl = img;
        } else if (Array.isArray(img) && img.length > 0) {
          const first = img[0];
          imageUrl = typeof first === 'string' ? first : first?.url;
        } else if (img && typeof img === 'object' && typeof img.url === 'string') {
          imageUrl = img.url;
        }

        const publisher =
          typeof node.publisher === 'string'
            ? node.publisher
            : typeof node.publisher?.name === 'string'
              ? node.publisher.name
              : undefined;

        const publishedAt =
          typeof node.datePublished === 'string'
            ? node.datePublished
            : typeof node.dateModified === 'string'
              ? node.dateModified
              : undefined;

        if (imageUrl || publisher || publishedAt) {
          return { imageUrl, publisher, publishedAt };
        }
      }
    } catch {
      // Ignore malformed JSON-LD blocks
    }
  }

  return {};
}

function normalizeAndFilterImageUrl(candidate: string | undefined, baseUrl: string): string | undefined {
  if (!candidate) return undefined;
  const cleaned = decodeHtmlEntities(candidate);
  if (!cleaned || cleaned.length > 1200) return undefined;

  let resolved: URL;
  try {
    resolved = new URL(cleaned, baseUrl);
  } catch {
    return undefined;
  }

  if (resolved.protocol !== 'https:' && resolved.protocol !== 'http:') {
    return undefined;
  }

  const full = resolved.toString();
  for (const pattern of BLOCKED_IMAGE_PATTERNS) {
    if (pattern.test(full)) return undefined;
  }

  // Upgrade http -> https only when validating image reachability later; keep exact URL if https.
  return full;
}

async function verifyImageReachable(imageUrl: string): Promise<string | undefined> {
  try {
    const res = await safeFetch(imageUrl, {
      method: 'HEAD',
      headers: {
        'User-Agent': 'Mozilla/5.0 (compatible; MYJPG-CityPulse/1.0)',
        Accept: 'image/avif,image/webp,image/apng,image/*,*/*;q=0.8',
      },
    });

    if (res.ok) {
      const contentType = (res.headers.get('content-type') || '').toLowerCase();
      const contentLength = Number(res.headers.get('content-length') || 0);
      if (contentType.startsWith('image/') && !contentType.includes('svg')) {
        if (contentLength > 0 && contentLength < 4096) {
          // Reject tiny icons/tracking images (<4 KB)
          return undefined;
        }
        return imageUrl;
      }
    }

    // Some news CDNs reject HEAD requests with 403/405; try a minimal Range GET
    if (res.status === 403 || res.status === 405) {
      const getRes = await safeFetch(imageUrl, {
        method: 'GET',
        headers: {
          'User-Agent': 'Mozilla/5.0 (compatible; MYJPG-CityPulse/1.0)',
          Accept: 'image/avif,image/webp,image/apng,image/*,*/*;q=0.8',
          Range: 'bytes=0-1023',
        },
      });
      if (getRes.ok || getRes.status === 206) {
        const contentType = (getRes.headers.get('content-type') || '').toLowerCase();
        if (contentType.startsWith('image/') && !contentType.includes('svg')) {
          return imageUrl;
        }
      }
    }
  } catch {
    return undefined;
  }

  return undefined;
}

async function readHtmlWithCap(response: Response, maxBytes: number): Promise<string> {
  if (!response.body) return '';
  const reader = response.body.getReader();
  const decoder = new TextDecoder('utf-8', { fatal: false });
  let total = 0;
  let html = '';

  try {
    while (total < maxBytes) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      html += decoder.decode(value, { stream: true });
      // Stop early once we have passed </head> and have potential JSON-LD
      if (total > 250_000 && html.toLowerCase().includes('</head>') && !html.includes('application/ld+json')) {
        break;
      }
    }
  } finally {
    try {
      await reader.cancel();
    } catch {
      // Ignore cancel errors
    }
  }

  return html;
}

export function isValidPublicArticleUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return false;
    const host = parsed.hostname.toLowerCase();
    if (!host.includes('.') || host === 'localhost') return false;
    if (net.isIP(host) && isPrivateIp(host)) return false;
    return true;
  } catch {
    return false;
  }
}

export async function extractArticleMetadata(articleUrl: string): Promise<ArticleMetadataResult> {
  const checkedAt = new Date().toISOString();
  if (!isValidPublicArticleUrl(articleUrl)) {
    return { hasVerifiedImage: false, checkedAt };
  }

  const cached = metadataCache.get(articleUrl);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.data;
  }

  let result: ArticleMetadataResult = { hasVerifiedImage: false, checkedAt };

  try {
    const response = await safeFetch(articleUrl, {
      method: 'GET',
      headers: {
        'User-Agent': 'Mozilla/5.0 (compatible; MYJPG-CityPulse/1.0)',
        Accept: 'text/html,application/xhtml+xml;q=0.9,*/*;q=0.5',
      },
    });

    if (response.ok) {
      const contentType = (response.headers.get('content-type') || '').toLowerCase();
      if (contentType.includes('text/html') || contentType.includes('application/xhtml')) {
        const html = await readHtmlWithCap(response, MAX_HTML_BYTES);
        const meta = extractMetaTags(html);
        const jsonLd = extractJsonLdImageAndMeta(html);
        const canonicalUrl = extractCanonicalUrl(html, response.url || articleUrl);

        const candidates: Array<{ url?: string; source: 'og:image' | 'twitter:image' | 'json-ld' }> = [
          { url: meta.get('og:image:secure_url') || meta.get('og:image'), source: 'og:image' },
          { url: meta.get('twitter:image:src') || meta.get('twitter:image'), source: 'twitter:image' },
          { url: jsonLd.imageUrl, source: 'json-ld' },
        ];

        for (const candidate of candidates) {
          const normalized = normalizeAndFilterImageUrl(candidate.url, response.url || articleUrl);
          if (!normalized) continue;
          const verifiedUrl = await verifyImageReachable(normalized);
          if (verifiedUrl) {
            result = {
              imageUrl: verifiedUrl,
              imageSource: candidate.source,
              hasVerifiedImage: true,
              canonicalUrl,
              publisher: meta.get('og:site_name') || jsonLd.publisher,
              publishedAt:
                meta.get('article:published_time') ||
                meta.get('og:article:published_time') ||
                jsonLd.publishedAt,
              checkedAt,
            };
            break;
          }
        }

        if (!result.hasVerifiedImage) {
          result = {
            hasVerifiedImage: false,
            canonicalUrl,
            publisher: meta.get('og:site_name') || jsonLd.publisher,
            publishedAt:
              meta.get('article:published_time') ||
              meta.get('og:article:published_time') ||
              jsonLd.publishedAt,
            checkedAt,
          };
        }
      }
    }
  } catch {
    // Source unreachable or blocked — never substitute fake or stock photos.
  }

  // Keep cache bounded
  if (metadataCache.size > 400) {
    const oldestKey = metadataCache.keys().next().value;
    if (oldestKey) metadataCache.delete(oldestKey);
  }

  metadataCache.set(articleUrl, {
    data: result,
    expiresAt: Date.now() + (result.hasVerifiedImage ? METADATA_CACHE_TTL_MS : NEGATIVE_CACHE_TTL_MS),
  });

  return result;
}
