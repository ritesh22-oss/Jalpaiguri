import 'dotenv/config';
import { cert, applicationDefault, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
const [uid, action = 'grant'] = process.argv.slice(2);
if (!uid || !['grant', 'revoke'].includes(action)) {
  console.error('Usage: node scripts/set-developer-claim.mjs FIREBASE_UID [grant|revoke]');
  process.exit(1);
}
const app = initializeApp({
  projectId: process.env.FIREBASE_PROJECT_ID,
  credential: process.env.FIREBASE_ADMIN_PRIVATE_KEY ? cert({
    projectId: process.env.FIREBASE_PROJECT_ID,
    clientEmail: process.env.FIREBASE_ADMIN_CLIENT_EMAIL,
    privateKey: process.env.FIREBASE_ADMIN_PRIVATE_KEY.replace(/\\n/g, '\n')
  }) : applicationDefault()
});
try {
  const auth = getAuth(app);
  const user = await auth.getUser(uid);
  const claims = { ...user.customClaims };
  if (action === 'grant') claims.developer = true;
  else delete claims.developer;
  await auth.setCustomUserClaims(uid, claims);
  console.log(`Developer claim ${action === 'grant' ? 'granted' : 'removed'} for ${uid}. Sign out and back in to refresh the ID token.`);
} finally {
  const { deleteApp } = await import('firebase-admin/app');
  await deleteApp(app);
}
