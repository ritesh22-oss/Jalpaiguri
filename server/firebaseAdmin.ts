import fs from 'fs';
import path from 'path';
import { applicationDefault, cert, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';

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

  const app = getApps().find(app => app.name === 'myjpg-server') || initializeApp({
    projectId,
    credential: process.env.FIREBASE_ADMIN_PRIVATE_KEY
      ? cert({
          projectId,
          clientEmail: process.env.FIREBASE_ADMIN_CLIENT_EMAIL,
          privateKey: process.env.FIREBASE_ADMIN_PRIVATE_KEY.replace(/\\n/g, '\n'),
        })
      : applicationDefault(),
  }, 'myjpg-server');
  return {
    auth: getAuth(app),
    db: databaseId && databaseId !== '(default)' ? getFirestore(app, databaseId) : getFirestore(app),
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
