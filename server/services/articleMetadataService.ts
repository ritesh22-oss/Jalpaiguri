import dns from 'dns/promises';
import net from 'net';

export interface ArticleMetadataResult {
  imageUrl?: string;
  imageSource?: 'og:image' | 'twitter:image' | 'json-ld' | 'rss-media';
  hasVerifiedImage: boolean;
  canonicalUrl?: string;
  publisher?: string;
  publishedAt?: string;
  publishedTimePrecision?: 'datetime' | 'date';
  excerptParagraphs?: string[];
  checkedAt: string;
}

interface CacheEntry {
  data: ArticleMetadataResult;
  expiresAt: number;
}

const METADATA_CACHE_TTL_MS = 6 * 60 * 60 * 1000; // 6 hours
const NEGATIVE_CACHE_TTL_MS = 30 * 60 * 1000; // 30 minutes
const MAX_HTML_BYTES = 1.5 * 1024 * 1024; // 1.5 MB
const REQUEST_TIMEOUT_MS = 6500;
const MAX_REDIRECTS = 4;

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
  /site[-_]?logo/i,
  /brand[-_]?logo/i,
  /logo[-_]?(small|icon|mini|white|dark|header)?\.(png|jpg|jpeg|webp)/i,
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
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
    if (a >= 224) return true;
    return false;
  }

  if (net.isIPv6(ip)) {
    const normalized = ip.toLowerCase();
    if (normalized === '::1' || normalized === '::') return true;
    if (normalized.startsWith('fc') || normalized.startsWith('fd')) return true;
    if (normalized.startsWith('fe80:')) return true;
    if (normalized.startsWith('ff')) return true;
    if (normalized.startsWith('::ffff:')) {
      return isPrivateIp(normalized.slice('::ffff:'.length));
    }
    return false;
  }

  return true;
}

export async function assertSafePublicUrl(rawUrl: string): Promise<URL> {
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

export async function safePublicFetch(
  rawUrl: string,
  options: RequestInit = {},
  redirects = 0
): Promise<Response> {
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
      return safePublicFetch(nextUrl, options, redirects + 1);
    }

    return response;
  } finally {
    clearTimeout(timer);
  }
}

export function decodeHtmlEntities(value: string): string {
  return value
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;|&#x27;/gi, "'")
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&#(\d+);/g, (_m, dec) => {
      const code = Number(dec);
      return Number.isFinite(code) && code > 0 && code < 0x10ffff ? String.fromCodePoint(code) : '';
    })
    .replace(/&#x([0-9a-f]+);/gi, (_m, hex) => {
      const code = Number.parseInt(hex, 16);
      return Number.isFinite(code) && code > 0 && code < 0x10ffff ? String.fromCodePoint(code) : '';
    })
    .trim();
}

export function stripHtmlTags(raw: string): string {
  return decodeHtmlEntities(
    raw
      .replace(/<script[\s\S]*?<\/script>/gi, ' ')
      .replace(/<style[\s\S]*?<\/style>/gi, ' ')
      .replace(/<noscript[\s\S]*?<\/noscript>/gi, ' ')
      .replace(/<[^>]+>/g, ' ')
  )
    .replace(/\s+/g, ' ')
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

function extractArticleParagraphs(html: string): string[] {
  // Focus on <article> or <main> first if present to avoid nav/footer noise
  const articleMatch = /<article[^>]*>([\s\S]*?)<\/article>/i.exec(html);
  const targetHtml = articleMatch ? articleMatch[1] : html;
  const paragraphs: string[] = [];
  const seen = new Set<string>();
  const pRegex = /<p(?:\s[^>]*)?>([\s\S]*?)<\/p>/gi;
  let match: RegExpExecArray | null;

  while ((match = pRegex.exec(targetHtml)) !== null) {
    const clean = stripHtmlTags(match[1]);
    if (clean.length < 45 || clean.length > 900) continue;
    if (/^(subscribe|sign in|log in|advertisement|read more|follow us|copyright|all rights reserved|cookie)/i.test(clean)) {
      continue;
    }
    const key = clean.slice(0, 60).toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    paragraphs.push(clean);
    if (paragraphs.length >= 6) break;
  }

  return paragraphs;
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

  // Upgrade http -> https cleanly when safe; verifyImageReachable confirms reachability
  if (resolved.protocol === 'http:') {
    resolved.protocol = 'https:';
  }

  const full = resolved.toString();
  for (const pattern of BLOCKED_IMAGE_PATTERNS) {
    if (pattern.test(full)) return undefined;
  }

  return full;
}

export async function verifyImageReachable(imageUrl: string): Promise<string | undefined> {
  if (!imageUrl || !isValidPublicArticleUrl(imageUrl)) return undefined;
  const normalized = imageUrl.startsWith('http://')
    ? `https://${imageUrl.slice('http://'.length)}`
    : imageUrl;
  for (const pattern of BLOCKED_IMAGE_PATTERNS) {
    if (pattern.test(normalized)) return undefined;
  }

  try {
    const res = await safePublicFetch(normalized, {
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
          return undefined;
        }
        return res.url && res.url.startsWith('https://') ? res.url : normalized;
      }
    }

    if (res.status === 403 || res.status === 405 || res.status === 400) {
      const getRes = await safePublicFetch(normalized, {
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
          return getRes.url && getRes.url.startsWith('https://') ? getRes.url : normalized;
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
      if (
        total > 350_000 &&
        html.toLowerCase().includes('</article>') &&
        html.toLowerCase().includes('</head>')
      ) {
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
    const response = await safePublicFetch(articleUrl, {
      method: 'GET',
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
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
        const excerptParagraphs = extractArticleParagraphs(html);

        const rawPubDate =
          meta.get('article:published_time') ||
          meta.get('og:article:published_time') ||
          meta.get('publish-date') ||
          jsonLd.publishedAt;
        const publishedTimePrecision: 'datetime' | 'date' | undefined = rawPubDate
          ? /^\d{4}-\d{2}-\d{2}$/.test(rawPubDate.trim())
            ? 'date'
            : 'datetime'
          : undefined;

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
              canonicalUrl: canonicalUrl || response.url,
              publisher: meta.get('og:site_name') || jsonLd.publisher,
              publishedAt: rawPubDate,
              publishedTimePrecision,
              excerptParagraphs,
              checkedAt,
            };
            break;
          }
        }

        if (!result.hasVerifiedImage) {
          result = {
            hasVerifiedImage: false,
            canonicalUrl: canonicalUrl || response.url,
            publisher: meta.get('og:site_name') || jsonLd.publisher,
            publishedAt: rawPubDate,
            publishedTimePrecision,
            excerptParagraphs,
            checkedAt,
          };
        }
      }
    }
  } catch {
    // Source unreachable or blocked — never substitute fake or stock photos.
  }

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
