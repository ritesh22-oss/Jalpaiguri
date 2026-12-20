import { apiUrl } from './apiUrl';
import { isReadOnlyApiRequest } from '../utils/apiOperations';
import { assertProductionOperation, isDeveloperTestMode } from './developerTestMode';
import { initializeApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider, setPersistence, browserLocalPersistence } from 'firebase/auth';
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
const databaseId = cleanEnv(import.meta.env.VITE_FIREBASE_DATABASE_ID) || firebaseConfig.firestoreDatabaseId;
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

// Securely persist Firebase auth session across app restarts and Play Store updates
if (auth) {
  setPersistence(auth, browserLocalPersistence).catch((err) => {
    console.warn('[FIREBASE AUTH] Persistence setting notice:', err);
  });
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
  const token = await auth.currentUser?.getIdToken();
  const res = await fetch(apiUrl(endpoint), {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...options.headers,
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
  });
  if (!res.ok) {
    const error = await res.json().catch(() => ({ error: 'Unknown error' }));
    throw new Error(error.error || `HTTP error! status: ${res.status}`);
  }
  return res.json();
}

/** Short-lived ID tokens are fetched from the SDK, never from application storage. */
export async function authenticatedFetch(endpoint: string, options: RequestInit = {}) {
  await auth.authStateReady();
  if (!auth.currentUser) throw new Error('Please sign in to continue.');
  const token = await auth.currentUser.getIdToken();
  const headers = new Headers(options.headers);
  headers.set('Authorization', `Bearer ${token}`);
  if (isDeveloperTestMode()) headers.set('X-MYJPG-Test-Mode', 'true');
  const response = await fetch(apiUrl(endpoint), { ...options, headers, cache: 'no-store', credentials: 'same-origin' });
  // An API endpoint's 401 can mean an endpoint-specific authorization failure or
  // a rejected request. It is not proof that the Firebase identity is invalid.
  // Only the explicit logout action may end the Firebase session.
  return response;
}
