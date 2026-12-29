import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { doc, onSnapshot } from 'firebase/firestore';
import { isUnsupportedApi, recordBackendFailure } from '../lib/backendDiagnostics';
import { authenticatedFetch, db } from '../lib/firebase';
import { useAuth } from './AuthContext';
import {
  DEFAULT_MARKETPLACE_CONFIG,
  type CommerceProduct,
  type CommerceStore,
  type MarketplaceConfig,
} from '../types/commerce';

type Role = 'admin' | 'customer' | 'partner';
type Session = { role: Role | null; active: boolean };
export const demoRoot = doc(db, 'commerceDemos', 'catalog');

export class CommerceApiError extends Error {
  constructor(message: string, readonly status: number) { super(message); }
}

export async function commerceFetch<T>(path: string, body?: object, method = body ? 'POST' : 'GET', signal?: AbortSignal): Promise<T> {
  const response = await authenticatedFetch(path, {
    method, signal, ...(body ? { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : {}),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const unsupported = isUnsupportedApi(response.status, data.code, data.error);
    recordBackendFailure(path, response.status, unsupported ? 'API_ROUTE_NOT_FOUND' : undefined);
    throw new CommerceApiError(unsupported ? 'This service needs the current MYJPG backend deployment.' :
      data.error || 'Commerce is temporarily unavailable.', response.status);
  }
  if (!response.headers.get('Content-Type')?.includes('application/json')) {
    recordBackendFailure(path, response.status, 'INVALID_API_RESPONSE');
    throw new CommerceApiError('The connected backend returned an invalid Commerce response.', response.status);
  }
  return data as T;
}

async function bundledDemoData() {
  const { DEMO_PRODUCTS, DEMO_STORES } = await import('../../server/commerceDemoData');
  return { stores: DEMO_STORES, products: DEMO_PRODUCTS };
}

interface CommerceContextValue {
  role: Role | null;
  active: boolean;
  ready: boolean;
  stores: CommerceStore[];
  catalogReady: boolean;
  catalogError: string;
  catalogNotice: string;
  config: MarketplaceConfig;
  usingBundledConfig: boolean;
  demoOrderingAvailable: boolean;
  retryCatalog: () => void;
  changeMode: (active: boolean) => Promise<void>;
}

const CommerceContext = createContext<CommerceContextValue>({
  role: null,
  active: false,
  ready: false,
  stores: [],
  catalogReady: false,
  catalogError: '',
  catalogNotice: '',
  config: DEFAULT_MARKETPLACE_CONFIG,
  usingBundledConfig: false,
  demoOrderingAvailable: false,
  retryCatalog: () => {},
  changeMode: async () => {},
});

export function CommerceProvider({ children }: { children: ReactNode }) {
  const { firebaseUser } = useAuth();
  const uid = firebaseUser?.uid;
  const [role, setRole] = useState<Role | null>(null);
  const [roleReady, setRoleReady] = useState(!uid);
  const [config, setConfig] = useState<MarketplaceConfig>(DEFAULT_MARKETPLACE_CONFIG);
  const [configReady, setConfigReady] = useState(false);
  const [usingBundledConfig, setUsingBundledConfig] = useState(false);
  const [catalogRetry, setCatalogRetry] = useState(0);
  const [catalog, setCatalog] = useState<{ stores: CommerceStore[]; ready: boolean; error: string; notice: string }>({
    stores: [], ready: false, error: '', notice: '',
  });

  useEffect(() => {
    const controller = new AbortController();
    setConfigReady(false);
    void commerceFetch<MarketplaceConfig>('/api/marketplace/config', undefined, 'GET', controller.signal)
      .then(remote => {
        if (controller.signal.aborted) return;
        setConfig(remote);
        setUsingBundledConfig(false);
        setConfigReady(true);
      })
      .catch(async () => {
        if (controller.signal.aborted) return;
        const bundled = await bundledDemoData();
        if (controller.signal.aborted) return;
        setConfig({
          ...DEFAULT_MARKETPLACE_CONFIG,
          source: 'bundled',
          demoBusinessesEnabled: true,
          demoOrderingAvailable: false,
        });
        setUsingBundledConfig(true);
        setCatalog({
          stores: bundled.stores,
          ready: true,
          error: '',
          notice: 'Built-in demo catalogue · checkout and delivery need a connection.',
        });
        setConfigReady(true);
      });
    return () => controller.abort();
  }, [catalogRetry]);

  useEffect(() => {
    if (!configReady) return;
    if (!config.demoBusinessesEnabled) {
      setCatalog({ stores: [], ready: true, error: '', notice: '' });
      return;
    }
    if (usingBundledConfig) return;

    const controller = new AbortController();
    setCatalog(current => ({ ...current, ready: false, error: '' }));
    void commerceFetch<{ stores: CommerceStore[] }>('/api/commerce/stores', undefined, 'GET', controller.signal)
      .then(result => {
        if (!controller.signal.aborted) setCatalog({ stores: result.stores, ready: true, error: '', notice: '' });
      })
      .catch(async error => {
        if (controller.signal.aborted) return;
        if (error instanceof CommerceApiError && error.status === 404) {
          setCatalog({ stores: [], ready: true, error: 'No published demo stores were found.', notice: '' });
          return;
        }
        const bundled = await bundledDemoData();
        if (controller.signal.aborted) return;
        setCatalog({
          stores: bundled.stores,
          ready: true,
          error: '',
          notice: 'Showing the bundled demo catalogue. Orders are still checked by the backend.',
        });
      });
    return () => controller.abort();
  }, [configReady, config.demoBusinessesEnabled, usingBundledConfig, catalogRetry]);

  useEffect(() => {
    if (!uid || firebaseUser?.isAnonymous) {
      setRole(null);
      setRoleReady(true);
      return;
    }
    const controller = new AbortController();
    setRoleReady(false);
    void commerceFetch<Session>('/api/commerce/session', undefined, 'GET', controller.signal).then(session => {
      if (!controller.signal.aborted) setRole(session.role);
    }).catch(() => { if (!controller.signal.aborted) setRole(null); }).finally(() => {
      if (!controller.signal.aborted) setRoleReady(true);
    });
    return () => controller.abort();
  }, [uid, firebaseUser?.isAnonymous]);

  return <CommerceContext.Provider value={{
    role,
    active: config.demoBusinessesEnabled,
    ready: configReady && roleReady,
    stores: config.demoBusinessesEnabled ? catalog.stores : [],
    catalogReady: !config.demoBusinessesEnabled || catalog.ready,
    catalogError: configReady ? catalog.error : '',
    catalogNotice: configReady ? catalog.notice : '',
    config,
    usingBundledConfig,
    demoOrderingAvailable: config.demoOrderingAvailable && !usingBundledConfig,
    retryCatalog: () => setCatalogRetry(attempt => attempt + 1),
    changeMode: async active => {
      const next = await commerceFetch<Session>('/api/commerce/session', { active });
      setConfig(previous => ({ ...previous, demoBusinessesEnabled: next.active, demoOrderingAvailable: next.active }));
      setCatalogRetry(attempt => attempt + 1);
    },
  }}>{children}</CommerceContext.Provider>;
}

export const useCommerce = () => useContext(CommerceContext);

const emptyInventory = { products: [] as CommerceProduct[], ready: false, error: '', nextCursor: null as string | null, loadingMore: false };

export function useDemoProducts(storeId?: string) {
  const commerce = useCommerce();
  const [result, setResult] = useState<{ storeId?: string; products: CommerceProduct[]; error: string; ready: boolean; nextCursor: string | null; loadingMore: boolean }>({
    products: [], error: '', ready: false, nextCursor: null, loadingMore: false,
  });
  useEffect(() => {
    if (!commerce.active || !storeId) {
      setResult({ products: [], ready: false, error: '', nextCursor: null, loadingMore: false });
      return;
    }
    const controller = new AbortController();
    if (commerce.usingBundledConfig) {
      void bundledDemoData().then(bundled => {
        if (!controller.signal.aborted) setResult({ storeId, products: bundled.products.filter(item => item.storeId === storeId), ready: true, error: '', nextCursor: null, loadingMore: false });
      });
      return () => controller.abort();
    }
    setResult({ storeId, products: [], ready: false, error: '', nextCursor: null, loadingMore: false });
    void commerceFetch<{ products: CommerceProduct[]; nextCursor?: string | null }>(`/api/commerce/stores/${encodeURIComponent(storeId)}/products?limit=100`, undefined, 'GET', controller.signal)
      .then(data => {
        if (!controller.signal.aborted) setResult({ storeId, products: data.products, ready: true, error: '', nextCursor: data.nextCursor || null, loadingMore: false });
      })
      .catch(async error => {
        if (controller.signal.aborted) return;
        if (error instanceof CommerceApiError && error.status === 404) {
          setResult({ storeId, products: [], ready: true, error: 'This demo store is no longer published.', nextCursor: null, loadingMore: false });
          return;
        }
        const bundled = await bundledDemoData();
        if (!controller.signal.aborted) setResult({
          storeId,
          products: bundled.products.filter(item => item.storeId === storeId),
          ready: true,
          error: '',
          nextCursor: null,
          loadingMore: false,
        });
      });
    return () => controller.abort();
  }, [commerce.active, commerce.usingBundledConfig, storeId]);
  const loadMore = useCallback(async () => {
    if (!storeId || !result.nextCursor || result.loadingMore || commerce.usingBundledConfig) return;
    setResult(current => ({ ...current, loadingMore: true, error: '' }));
    try {
      const data = await commerceFetch<{ products: CommerceProduct[]; nextCursor?: string | null }>(
        `/api/commerce/stores/${encodeURIComponent(storeId)}/products?limit=100&cursor=${encodeURIComponent(result.nextCursor)}`,
      );
      setResult(current => current.storeId !== storeId ? current : {
        ...current,
        products: [...current.products, ...data.products],
        nextCursor: data.nextCursor || null,
        loadingMore: false,
      });
    } catch (error) {
      setResult(current => current.storeId !== storeId ? current : {
        ...current, error: error instanceof Error ? error.message : 'Could not load more products.', loadingMore: false,
      });
    }
  }, [commerce.usingBundledConfig, result.loadingMore, result.nextCursor, storeId]);
  return commerce.active && result.storeId === storeId ? { ...result, loadMore } : { ...emptyInventory, loadMore };
}

export function watchCommerceSignal(id: string, refresh: () => void) {
  let previous: string | undefined;
  return onSnapshot(doc(demoRoot, 'signals', id), { includeMetadataChanges: true }, snap => {
    if (snap.metadata.fromCache) return;
    const stamp = snap.get('revision');
    const revision = stamp ? `${stamp.seconds}:${stamp.nanoseconds}` : '';
    if (previous !== undefined && revision !== previous) refresh();
    previous = revision;
  });
}
