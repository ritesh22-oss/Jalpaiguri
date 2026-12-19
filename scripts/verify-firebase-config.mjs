import 'dotenv/config';
import fs from 'node:fs';
const config = JSON.parse(fs.readFileSync(new URL('../firebase-applet-config.json', import.meta.url)));
const clean = value => (value || '').trim().replace(/^["']|["']$/g, '');
const key = clean(process.env.VITE_FIREBASE_API_KEY) || config.apiKey;
const projectId = clean(process.env.VITE_FIREBASE_PROJECT_ID) || config.projectId;
console.log(`Checking Firebase web key from ${clean(process.env.VITE_FIREBASE_API_KEY) ? 'VITE_FIREBASE_API_KEY' : 'firebase-applet-config.json'} for ${projectId}.`);
console.log(`Environment key matches checked-in configuration: ${key === config.apiKey}`);
const response = await fetch(`https://identitytoolkit.googleapis.com/v1/projects?key=${encodeURIComponent(key)}`, {
  headers: process.env.FIREBASE_TEST_ORIGIN ? { Referer: `${process.env.FIREBASE_TEST_ORIGIN}/` } : {}, signal: AbortSignal.timeout(15000)
});
const data = await response.json();
if (!response.ok) {
  console.error(`Firebase configuration check failed (${response.status}): ${data.error?.message || 'Unknown error'}`);
  process.exitCode = 1;
} else {
  console.log(`Firebase accepts this API key. Project: ${data.projectId}.`);
  if (![projectId, config.messagingSenderId, config.appId?.split(':')[1]].includes(String(data.projectId))) { console.error('API key belongs to a different Firebase project.'); process.exitCode = 1; }
  if (process.env.FIREBASE_TEST_ORIGIN) console.log(`Origin authorized: ${(data.authorizedDomains || []).includes(new URL(process.env.FIREBASE_TEST_ORIGIN).hostname)}`);
}
