import fs from 'fs';
import path from 'path';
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

function loadAppletFirebaseConfig(): { projectId?: string; firestoreDatabaseId?: string } {
  try {
    const configPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
    if (fs.existsSync(configPath)) {
      const parsed = JSON.parse(fs.readFileSync(configPath, 'utf8'));
      return {
        projectId: typeof parsed.projectId === 'string' ? parsed.projectId : undefined,
        firestoreDatabaseId:
          typeof parsed.firestoreDatabaseId === 'string' ? parsed.firestoreDatabaseId : undefined,
      };
    }
  } catch {
    // Ignore unreadable fallback config; env vars remain authoritative.
  }
  return {};
}

export function adminServices() {
  const appletConfig = loadAppletFirebaseConfig();
  const projectId = process.env.FIREBASE_PROJECT_ID?.trim() || appletConfig.projectId;
  const databaseId =
    process.env.FIREBASE_DATABASE_ID?.trim() || appletConfig.firestoreDatabaseId || '(default)';
  const privateKey = normalizePrivateKey(process.env.FIREBASE_ADMIN_PRIVATE_KEY);
  const clientEmail = process.env.FIREBASE_ADMIN_CLIENT_EMAIL?.trim();

  const app = getApps().find(app => app.name === 'myjpg-server') || initializeApp({
    projectId,
    credential: privateKey && clientEmail
      ? cert({
          projectId,
          clientEmail,
          privateKey,
        })
      : applicationDefault(),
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
