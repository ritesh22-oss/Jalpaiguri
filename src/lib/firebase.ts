import { apiUrl } from './apiUrl';
import { isReadOnlyApiRequest } from '../utils/apiOperations';
import { assertProductionOperation, isDeveloperTestMode } from './developerTestMode';
import { initializeApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider, setPersistence, browserLocalPersistence, type User } from 'firebase/auth';
import { getFirestore, initializeFirestore, doc, getDoc, type Firestore } from 'firebase/firestore';
import { getStorage } from 'firebase/storage';
import firebaseConfig from '../../firebase-applet-config.json';

// Firebase client configuration identifies the project and is public. Admin keys never use VITE_.
const cleanEnv = (value: string | undefined): string =>
  (value || '').trim().replace(/^["']|["']$/g, '');

const config = {
  ...firebaseConfig,
  apiKey: cleanEnv(import.meta.env.VITE_FIREBASE_API_KEY) || firebaseConfig.apiKey,
  authDomain: cleanEnv(import.meta.env.VITE_FIREBASE_AUTH_DOMAIN) || firebaseConfig.authDomain,
  projectId: cleanEnv(import.meta.env.VITE_FIREBASE_PROJECT_ID) || firebaseConfig.projectId,
  appId: cleanEnv(import.meta.env.VITE_FIREBASE_APP_ID) || firebaseConfig.appId,
  storageBucket: cleanEnv(import.meta.env.VITE_FIREBASE_STORAGE_BUCKET) || firebaseConfig.storageBucket,
};
const app = initializeApp(config);
const databaseId = cleanEnv(import.meta.env.VITE_FIREBASE_DATABASE_ID) ||
  cleanEnv(import.meta.env.VITE_FIREBASE_FIRESTORE_DATABASE_ID) ||
  firebaseConfig.firestoreDatabaseId;
function createFirestoreInstance(): Firestore {
  try {
    return initializeFirestore(app, { experimentalAutoDetectLongPolling: true }, databaseId);
  } catch {
    return getFirestore(app, databaseId);
  }
}
export const db = createFirestoreInstance();
/** Shared Firebase Storage instance for administrator-managed place media. */
export const storage = getStorage(app);
export const auth = getAuth(app);

export const firebaseAuthReady = setPersistence(auth, browserLocalPersistence)
  .catch(() => { console.warn('[Firebase Auth] Local persistence is unavailable.'); })
  .then(() => auth.authStateReady());

const tokenRefreshes = new WeakMap<User, Promise<string>>();

export async function fetchWithFirebaseToken(url: string, options: RequestInit, user: User, token?: string) {
  const headers = new Headers(options.headers);
  headers.set('Authorization', `Bearer ${token || await user.getIdToken()}`);
  const send = () => fetch(url, { ...options, headers });
  const response = await send();
  if (response.status !== 401 || auth.currentUser !== user || options.signal?.aborted) return response;
  if (response.headers.get('x-myjpg-auth-error') !== 'token-expired') return response;
  let refresh = tokenRefreshes.get(user);
  if (!refresh) {
    refresh = user.getIdToken(true).finally(() => tokenRefreshes.delete(user));
    tokenRefreshes.set(user, refresh);
  }
  try {
    const fresh = await refresh;
    if (auth.currentUser !== user || options.signal?.aborted) return response;
    headers.set('Authorization', `Bearer ${fresh}`);
    return await send();
  } catch {
    return response;
  }
}

export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({
  prompt: 'select_account'
});

export const isFirebaseConfigured = true;

/**
 * Validates the Firestore connection by attempting to read a known path
 */
export async function validateFirestoreConnection(): Promise<boolean> {
  try {
    const testDoc = doc(db, '_connection_test_', 'test');
    await getDoc(testDoc);
    return true;
  } catch (err: any) {
    // If it's a permission-denied error, we successfully connected to Firestore
    // but the rules (correctly) blocked us. This means the connection is working.
    if (err?.code === 'permission-denied' || (err?.message && err.message.includes('Missing or insufficient permissions'))) {
      return true;
    }
    // If offline or unavailable, treat as gracefully operating in offline mode
    if (err?.code === 'unavailable' || (err?.message && err.message.includes('offline'))) {
      console.warn('Firestore operating in offline mode:', err.message);
      return true;
    }
    console.error('Firestore connection validation failed:', err);
    return false;
  }
}

export async function apiFetch<T>(endpoint: string, options: RequestInit = {}): Promise<T> {
  if (!isReadOnlyApiRequest(options.method || 'GET', endpoint)) assertProductionOperation();
  await firebaseAuthReady;
  const user = auth.currentUser;
  const headers = new Headers(options.headers);
  if (!headers.has('Content-Type') && !(options.body instanceof FormData)) headers.set('Content-Type', 'application/json');
  const init = { ...options, headers };
  const url = apiUrl(endpoint);
  const res = user ? await fetchWithFirebaseToken(url, init, user) : await fetch(url, init);
  if (!res.ok) {
    const error = await res.json().catch(() => ({ error: 'Unknown error' }));
    throw new Error(error.error || `HTTP error! status: ${res.status}`);
  }
  return res.json();
}

/** Short-lived ID tokens are fetched from the SDK, never from application storage. */
export async function authenticatedFetch(endpoint: string, options: RequestInit = {}) {
  await firebaseAuthReady;
  const user = auth.currentUser;
  if (!user) throw new Error('Please sign in to continue.');
  const headers = new Headers(options.headers);
  if (isDeveloperTestMode()) headers.set('X-MYJPG-Test-Mode', 'true');
  return fetchWithFirebaseToken(apiUrl(endpoint), { ...options, headers, cache: 'no-store', credentials: 'same-origin' }, user);
}
