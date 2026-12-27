export function startupLocationGate(serviceAreaStatus: string, locationStatus: string): 'verifying' | 'outside' | 'permission' | null {
  if (serviceAreaStatus === 'inside') return null;
  if (locationStatus === 'detecting' || serviceAreaStatus === 'pending') return 'verifying';
  if (['permission_request', 'denied', 'permission_denied', 'unavailable', 'timeout', 'error'].includes(locationStatus)) return 'permission';
  return 'outside';
}
