const productionOrigin = 'https://jalpaiguri-9xup.vercel.app';

/** Bundled Android pages use an HTTPS backend. Hosted pages default to same origin. */
export function apiBaseUrl(): string {
  const configured = import.meta.env?.VITE_API_BASE_URL || import.meta.env?.VITE_API_URL ||
    (typeof process !== 'undefined' ? process.env?.EXPO_PUBLIC_API_URL : '');
  const isBundledAndroid = typeof window !== 'undefined' &&
    (window.location?.hostname === 'appassets.androidplatform.net' || window.location?.protocol === 'file:');
  try {
    const base = new URL(String(configured || '').trim());
    const host = base.hostname.toLowerCase();
    if (!base.username && !base.password && !base.search && !base.hash &&
        (!isBundledAndroid || (base.protocol === 'https:' && host.includes('.') &&
          !/^[\d.]+$/.test(host) && !/\.(localhost|local|run\.app|usercontent\.goog)$/.test(host))) &&
        ['https:', 'http:'].includes(base.protocol) && /^\/(api\/?)*$/.test(base.pathname)) {
      return base.origin;
    }
  } catch { /* Use the environment default. */ }
  return isBundledAndroid ? productionOrigin : '';
}

export function apiUrl(endpoint: string): string {
  return endpoint.startsWith('/api/') ? `${apiBaseUrl()}${endpoint}` : endpoint;
}
