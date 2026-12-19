/** Bundled Android pages need an HTTPS backend; hosted pages keep same-origin API calls. */
export function apiBaseUrl(): string {
  const configured = import.meta.env?.VITE_API_BASE_URL || import.meta.env?.VITE_API_URL;
  if (configured) return String(configured).trim().replace(/\/+$/, '');
  if (typeof process !== 'undefined' && process.env?.EXPO_PUBLIC_API_URL) {
    return process.env.EXPO_PUBLIC_API_URL.replace(/\/+$/, '');
  }
  if (typeof window !== 'undefined' &&
      (window.location?.hostname === 'appassets.androidplatform.net' || window.location?.protocol === 'file:')) {
    return 'https://jalpaiguri-zxml.vercel.app';
  }
  return '';
}

export function apiUrl(endpoint: string): string {
  return endpoint.startsWith('/api/') ? `${apiBaseUrl()}${endpoint}` : endpoint;
}
