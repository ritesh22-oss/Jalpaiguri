import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { collection, doc, onSnapshot, query, where } from 'firebase/firestore';
import { isUnsupportedApi, recordBackendFailure } from '../lib/backendDiagnostics';
import { authenticatedFetch, db } from '../lib/firebase';
import { useAuth } from './AuthContext';
import type { CommerceProduct, CommerceStore } from '../types/commerce';

type Role = 'admin' | 'customer' | 'partner';
type Session = { role: Role | null; active: boolean };
export const demoRoot = doc(db, 'commerceDemos', 'catalog');

export async function commerceFetch<T>(path: string, body?: object, method = body ? 'POST' : 'GET', signal?: AbortSignal): Promise<T> {
  const response = await authenticatedFetch(path, {
    method, signal, ...(body ? { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : {}),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const unsupported = isUnsupportedApi(response.status, data.code, data.error);
    recordBackendFailure(path, response.status, unsupported ? 'API_ROUTE_NOT_FOUND' : undefined);
    throw new Error(unsupported ? 'This service needs the current MYJPG backend deployment.' :
      data.error || 'Commerce is temporarily unavailable.');
  }
  if (!response.headers.get('Content-Type')?.includes('application/json')) {
    recordBackendFailure(path, response.status, 'INVALID_API_RESPONSE');
    throw new Error('The connected backend returned an invalid Commerce response.');
  }
  return data as T;
}

const CommerceContext = createContext({
  role: null as Role | null, active: false, ready: false, stores: [] as CommerceStore[],
  catalogReady: false, catalogError: '', retryCatalog: () => {}, changeMode: async (_active: boolean) => {},
});

export function CommerceProvider({ children }: { children: ReactNode }) {
  const { firebaseUser } = useAuth();
  const uid = firebaseUser?.uid;
  const [role, setRole] = useState<Role | null>(null);
  const [roleReady, setRoleReady] = useState(!uid);
  const [enabled, setEnabled] = useState(false);
  const [configReady, setConfigReady] = useState(false);
  const [catalogRetry, setCatalogRetry] = useState(0);
  const [catalog, setCatalog] = useState<{ stores: CommerceStore[]; ready: boolean; error: string }>({
    stores: [], ready: false, error: '',
  });

  useEffect(() => onSnapshot(doc(demoRoot, 'settings', 'marketplace'), { includeMetadataChanges: true }, snapshot => {
    if (snapshot.metadata.fromCache) return;
    setEnabled(snapshot.get('demoListingsEnabled') === true);
    setConfigReady(true);
  }, () => {
    setEnabled(false);
    setCatalog({ stores: [], ready: false, error: 'Marketplace configuration is temporarily unavailable.' });
    setConfigReady(true);
  }), []);

  useEffect(() => {
    if (!enabled) {
      setCatalog({ stores: [], ready: true, error: '' });
      return;
    }
    return onSnapshot(query(collection(demoRoot, 'stores'), where('isDemo', '==', true), where('publicListing', '==', true)),
      { includeMetadataChanges: true }, snapshot => {
        if (snapshot.metadata.fromCache) return;
        setCatalog({ stores: snapshot.docs.map(row => row.data() as CommerceStore).filter(store => store.isApproved), ready: true, error: '' });
      }, () => setCatalog({ stores: [], ready: false, error: 'Demo listings are temporarily unavailable. Retry when connected.' }));
  }, [enabled, catalogRetry]);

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
    role, active: enabled, ready: configReady && roleReady, stores: enabled ? catalog.stores : [],
    catalogReady: !enabled || catalog.ready,
    catalogError: configReady ? catalog.error : '',
    retryCatalog: () => setCatalogRetry(attempt => attempt + 1),
    changeMode: async active => {
      const next = await commerceFetch<Session>('/api/commerce/session', { active });
      setEnabled(next.active);
    },
  }}>{children}</CommerceContext.Provider>;
}

export const useCommerce = () => useContext(CommerceContext);

const emptyInventory = { products: [] as CommerceProduct[], ready: false, error: '' };

export function useDemoProducts(storeId?: string) {
  const commerce = useCommerce();
  const [result, setResult] = useState<{ storeId?: string; products: CommerceProduct[]; error: string; ready: boolean }>({
    products: [], error: '', ready: false,
  });
  useEffect(() => {
    if (!commerce.active || !storeId) {
      setResult({ products: [], ready: false, error: '' });
      return;
    }
    return onSnapshot(query(collection(demoRoot, 'products'),
      where('storeId', '==', storeId), where('isDemo', '==', true), where('publicListing', '==', true)),
    { includeMetadataChanges: true }, snap => {
      if (!snap.metadata.fromCache) setResult({ storeId, products: snap.docs.map(row => row.data() as CommerceProduct), ready: true, error: '' });
    }, () => setResult({ storeId, products: [], ready: false, error: 'Inventory is temporarily unavailable.' }));
  }, [commerce.active, storeId]);
  return commerce.active && result.storeId === storeId ? result : emptyInventory;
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
