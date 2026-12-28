import { API_ROUTE_MISSING } from './commerceApiVersion';

type Failure = { route: string; status: number | null; code?: string; at: string };
const failures: Failure[] = [];

export function recordBackendFailure(route: string, status: number | null, code?: string) {
  const path = route.split('?')[0].replace(/\/listings\/[^/]+/g, '/listings/:id').replace(/\/orders\/[^/]+/g, '/orders/:id');
  failures.unshift({ route: path, status, code, at: new Date().toISOString() });
  failures.splice(12);
}

export const recentBackendFailures = () => [...failures];

export function isUnsupportedApi(status: number, code?: string, error?: string) {
  return status === 404 && (code === API_ROUTE_MISSING || error?.startsWith('Unknown MYJPG API route') === true);
}
