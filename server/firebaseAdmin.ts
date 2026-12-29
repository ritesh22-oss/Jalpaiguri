import appletConfig from '../firebase-applet-config.json';
import { applicationDefault, cert, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';
import { getMessaging } from 'firebase-admin/messaging';

export function normalizePrivateKey(raw?: string): string | undefined {
  if (!raw) return undefined;
  let key = raw.trim();
  if ((key.startsWith('"') && key.endsWith('"')) || (key.startsWith("'") && key.endsWith("'"))) {
    key = key.slice(1, -1).trim();
  }
  key = key.replace(/\r\n/g, '\n').replace(/\\r\\n/g, '\n').replace(/\\n/g, '\n');
  return key || undefined;
}

export function adminServices() {
  const projectId = process.env.FIREBASE_PROJECT_ID?.trim() || appletConfig.projectId;
  const databaseId =
    process.env.FIREBASE_DATABASE_ID?.trim() || appletConfig.firestoreDatabaseId || '(default)';
  const serviceAccountJson = process.env.FIREBASE_ADMIN_SERVICE_ACCOUNT_JSON?.trim();
  let serviceAccountCredential: ReturnType<typeof cert> | undefined;
  if (serviceAccountJson) {
    let serviceAccount: { project_id?: string; client_email?: string; private_key?: string };
    try {
      serviceAccount = JSON.parse(serviceAccountJson);
    } catch {
      throw new Error('FIREBASE_ADMIN_SERVICE_ACCOUNT_JSON must contain valid service-account JSON.');
    }
    if (serviceAccount.project_id && serviceAccount.project_id !== projectId) {
      throw new Error('Firebase Admin service-account project does not match FIREBASE_PROJECT_ID.');
    }
    const privateKey = normalizePrivateKey(serviceAccount.private_key);
    if (!privateKey || !serviceAccount.client_email) {
      throw new Error('Firebase Admin service-account JSON is missing client_email or private_key.');
    }
    serviceAccountCredential = cert({
      projectId,
      clientEmail: serviceAccount.client_email,
      privateKey,
    });
  }
  const privateKey = normalizePrivateKey(process.env.FIREBASE_ADMIN_PRIVATE_KEY);
  const clientEmail = process.env.FIREBASE_ADMIN_CLIENT_EMAIL?.trim();

  const app = getApps().find(app => app.name === 'myjpg-server') || initializeApp({
    projectId,
    credential: serviceAccountCredential || (privateKey && clientEmail
      ? cert({
          projectId,
          clientEmail,
          privateKey,
        })
      : applicationDefault()),
  }, 'myjpg-server');
  const db = databaseId && databaseId !== '(default)' ? getFirestore(app, databaseId) : getFirestore(app);
  if (!(db as any).__myjpgIgnoreUndefinedConfigured) {
    try {
      db.settings({ ignoreUndefinedProperties: true });
    } catch {
      // settings() can only be called once before the first Firestore operation
    }
    (db as any).__myjpgIgnoreUndefinedConfigured = true;
  }
  return {
    app,
    auth: getAuth(app),
    db,
    messaging: getMessaging(app),
  };
}

export function isFirestorePermissionError(err: any): boolean {
  const code = err?.code;
  const msg = String(err?.message || '');
  return (
    code === 7 ||
    code === 'PERMISSION_DENIED' ||
    msg.includes('PERMISSION_DENIED') ||
    msg.includes('has not been used in project') ||
    msg.includes('is disabled') ||
    msg.includes('Could not load the default credentials')
  );
}
