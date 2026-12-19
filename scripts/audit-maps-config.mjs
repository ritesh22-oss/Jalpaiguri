import 'dotenv/config';
const clean = value => (value || '').trim().replace(/^["']|["']$/g, '');
const serverKey = clean(process.env.GOOGLE_MAPS_API_KEY);
const browserKey = clean(process.env.VITE_GOOGLE_MAPS_API_KEY);
const status = {
  serverKeyConfigured: Boolean(serverKey), browserKeyConfigured: Boolean(browserKey),
  separateKeys: Boolean(serverKey && browserKey && serverKey !== browserKey),
  firebaseAdminConfigured: Boolean(process.env.FIREBASE_ADMIN_PRIVATE_KEY && process.env.FIREBASE_ADMIN_CLIENT_EMAIL),
  note: 'Local configuration only. No billable requests sent; cloud API enablement, restrictions, billing and quotas must be checked in Google Cloud.'
};
console.log(JSON.stringify(status, null, 2));
if (!status.separateKeys) process.exitCode = 1;
