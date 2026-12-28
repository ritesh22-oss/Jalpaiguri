import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { collection, doc, onSnapshot, query, where } from 'firebase/firestore';
import { isUnsupportedApi, recordBackendFailure } from '../lib/backendDiagnostics';
import { authenticatedFetch, db } from '../lib/firebase';
import { useAuth } from './AuthContext';
import type { CommerceProduct, CommerceStore } from '../types/commerce';

type Role = 'admin' | 'customer' | 'partner';
type Session = { role: Role | null; active: boolean };
export const demoRoot = doc(db, 'commerceDemos', 'staging');

export async function commerceFetch<T>(path: string, body?: object, method = body ? 'POST' : 'GET', signal?: AbortSignal): Promise<T> {
  const response = await authenticatedFetch(path, {
    method, signal, ...(body ? { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : {}),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const unsupported = isUnsupportedApi(response.status, data.code, data.error);
    recordBackendFailure(path, response.status, unsupported ? 'API_ROUTE_NOT_FOUND' : undefined);
    throw new Error(unsupported ? 'The connected backend does not support this MYJPG service yet.' :
      data.error || 'Commerce is temporarily unavailable.');
  }
  if (!response.headers.get('Content-Type')?.includes('application/json')) {
    recordBackendFailure(path, response.status, 'INVALID_API_RESPONSE');
    throw new Error('The connected backend returned an invalid Commerce response.');
  }
  return data as T;
}

const inactive: Session = { role: null, active: false };
const CommerceContext = createContext({
  ...inactive, ready: true, stores: [] as CommerceStore[], catalogReady: false, catalogError: '', retryCatalog: () => {},
  changeMode: async (_active: boolean) => {},
});

export function CommerceProvider({ children }: { children: ReactNode }) {
  const { firebaseUser } = useAuth();
  const uid = firebaseUser?.uid;
  const [session, setSession] = useState<Session & { uid?: string }>(inactive);
  const [ready, setReady] = useState(false);
  const [catalogRetry, setCatalogRetry] = useState(0);
  const [catalog, setCatalog] = useState<{ uid?: string; stores: CommerceStore[]; ready: boolean; error: string }>({
    stores: [], ready: false, error: '',
  });
  const current = uid && uid === session.uid ? session : inactive;

  useEffect(() => {
    if (!uid || firebaseUser?.isAnonymous) { setReady(true); return; }
    const controller = new AbortController();
    setReady(false);
    let stop: (() => void) | undefined;
    void commerceFetch<Session>('/api/commerce/session', undefined, 'GET', controller.signal).then(data => {
      if (controller.signal.aborted) return;
      setSession({ ...data, uid });
      if (data.role) {
        stop = onSnapshot(doc(demoRoot, 'sessions', uid), { includeMetadataChanges: true }, snapshot => {
          if (snapshot.metadata.fromCache) return;
          setSession({ uid, role: data.role, active: snapshot.get('active') === true });
        }, () => setSession({ uid, role: data.role, active: false }));
      }
    }).catch(() => { if (!controller.signal.aborted) setSession(inactive); }).finally(() => {
      if (!controller.signal.aborted) setReady(true);
    });
    return () => { controller.abort(); stop?.(); };
  }, [uid, firebaseUser?.isAnonymous]);

  useEffect(() => {
    if (!current.active) { setCatalog({ stores: [], ready: false, error: '' }); return; }
    return onSnapshot(collection(demoRoot, 'stores'), { includeMetadataChanges: true }, snapshot => {
      if (snapshot.metadata.fromCache) return;
      setCatalog({ uid, ready: true, error: '', stores: snapshot.docs.map(row => row.data() as CommerceStore)
        .filter(store => store.isDemo && store.isApproved) });
    }, () => setCatalog({ uid, ready: false, stores: [], error: 'The demo catalog could not be loaded.' }));
  }, [current.active, uid, catalogRetry]);

  const stores = current.active && catalog.uid === uid ? catalog.stores : [];
  return <CommerceContext.Provider value={{
    ...current, ready: !uid || ready, stores,
    catalogReady: current.active && catalog.uid === uid && catalog.ready,
    retryCatalog: () => setCatalogRetry(attempt => attempt + 1),
    catalogError: current.active && catalog.uid === uid ? catalog.error : '',
    changeMode: async active => {
      const next = await commerceFetch<Session>('/api/commerce/session', { active });
      setSession({ ...next, uid });
    },
  }}>{children}</CommerceContext.Provider>;
}

export const useCommerce = () => useContext(CommerceContext);

const emptyInventory = { products: [] as CommerceProduct[], ready: false, error: '' };

export function useDemoProducts(storeId?: string) {
  const { active } = useCommerce();
  const [result, setResult] = useState<{ storeId?: string; products: CommerceProduct[]; error: string; ready: boolean }>({
    products: [], error: '', ready: false,
  });
  useEffect(() => {
    if (!active || !storeId) {
      setResult({ products: [], ready: false, error: '' });
      return;
    }
    return onSnapshot(query(collection(demoRoot, 'products'), where('storeId', '==', storeId)), { includeMetadataChanges: true },
      snap => {
        if (!snap.metadata.fromCache) setResult({ storeId, products: snap.docs.map(row => row.data() as CommerceProduct), ready: true, error: '' });
      }, () => setResult({ storeId, products: [], ready: false, error: 'Inventory is temporarily unavailable.' }));
  }, [active, storeId]);
  return active && result.storeId === storeId ? result : emptyInventory;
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
