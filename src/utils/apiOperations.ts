/** Read-only POSTs used by Google and search APIs do not create resident records. */
export function isReadOnlyApiRequest(method: string, url: string): boolean {
  if (['GET', 'HEAD', 'OPTIONS'].includes(method.toUpperCase())) return true;
  const path = new URL(url, 'https://myjpg.invalid').pathname;
  return method.toUpperCase() === 'POST' && new Set([
    '/api/places/autocomplete', '/api/places/search-text', '/api/places/search-nearby', '/api/places/along-route',
    '/api/routes/compute', '/api/streetview/journey-preview', '/api/location/verify-service-area',
    '/api/shops/match-list', '/api/restaurants/match-list', '/api/search/intent-fallback',
    '/api/news/refresh'
  ]).has(path);
}
