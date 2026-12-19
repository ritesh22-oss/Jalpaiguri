/** Bundled Android pages need an HTTPS backend; hosted pages keep same-origin API calls. */
export function apiBaseUrl(): string {
  const configured = import.meta.env?.VITE_API_BASE_URL || import.meta.env?.VITE_API_URL;
  const configuredUrl = configured ? String(configured).trim().replace(/\/+$/, '') : '';
  const isBundledAndroid = typeof window !== 'undefined' &&
    (window.location?.hostname === 'appassets.androidplatform.net' || window.location?.protocol === 'file:');
  if (configuredUrl && !(isBundledAndroid && /^(https?:\/\/)?(localhost|127\.0\.0\.1)(?::\d+)?\b/i.test(configuredUrl))) return configuredUrl;
  if (typeof process !== 'undefined' && process.env?.EXPO_PUBLIC_API_URL) {
    return process.env.EXPO_PUBLIC_API_URL.replace(/\/+$/, '');
  }
  if (isBundledAndroid) {
    return 'https://jalpaiguri-9xup.vercel.app';
  }
  return '';
}

export function apiUrl(endpoint: string): string {
  return endpoint.startsWith('/api/') ? `${apiBaseUrl()}${endpoint}` : endpoint;
}
