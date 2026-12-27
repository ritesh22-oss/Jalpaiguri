import { readFileSync } from 'node:fs';
import { getAllOpenStreetMapPlaces } from '../src/services/localPlacesEngine';

const readFirestore = process.argv.includes('--firestore');
const exportJson = process.argv.find(arg => arg.startsWith('--export='))?.slice('--export='.length);
const collections = ['shops', 'restaurants', 'dining_discovery_cache', 'dining_overrides'];
type Classification = 'google_places' | 'external_directory' | 'demo_seed' | 'owner_claim_unverified' | 'admin_claim_unverified' | 'unknown';
function classify(data: Record<string, unknown>): Classification {
  const source = String(data.source || data.registrationSource || '').toLowerCase();
  if (source.includes('google') || String(data.placeId || '').startsWith('ChIJ')) return 'google_places';
  if (/(osm|openstreetmap|directory|gemini_search|external)/.test(source)) return 'external_directory';
  if (data.isDemo === true || data.isSeed === true || /(seed|demo|fixture)/.test(source)) return 'demo_seed';
  if (['authorized_admin', 'admin_created', 'admin'].includes(source)) return 'admin_claim_unverified';
  if (data.ownerId || data.ownerUid || ['owner_registration', 'myjpg', 'user_submitted'].includes(source)) return 'owner_claim_unverified';
  return 'unknown';
}
function countRows(rows: Record<string, unknown>[]) {
  const counts: Record<Classification, number> = { google_places: 0, external_directory: 0, demo_seed: 0, owner_claim_unverified: 0, admin_claim_unverified: 0, unknown: 0 };
  for (const row of rows) counts[classify(row)]++;
  return counts;
}

const archive = readFileSync(new URL('../public/data/jalpaiguri-local-places.json', import.meta.url), 'utf8');
const originalFetch = globalThis.fetch;
try {
  globalThis.fetch = async () => new Response(archive);
  const places = await getAllOpenStreetMapPlaces();
  const bundled = { shops: places.filter(place => place.category === 'shop').length, food: places.filter(place => place.category === 'dining').length };
  console.log(JSON.stringify({ mode: 'dry-run', bundledSource: 'OpenStreetMap', bundled, automaticPublications: 0 }, null, 2));
} finally {
  globalThis.fetch = originalFetch;
}
if (exportJson) {
  const data = JSON.parse(readFileSync(exportJson, 'utf8')) as Record<string, Record<string, unknown>[]>;
  for (const name of collections) {
    if (!Array.isArray(data[name])) continue;
    const rows = data[name].flatMap(row => Array.isArray(row.businesses) ? row.businesses : [row]);
    console.log(JSON.stringify({ collection: name, documents: data[name].length, classifiedRecords: rows.length, counts: countRows(rows) }));
  }
}
if (readFirestore) {
  if (!process.env.FIREBASE_PROJECT_ID || !process.env.FIREBASE_DATABASE_ID) throw new Error('Explicit project and database required for a read-only audit');
  const { adminServices } = await import('../server/firebaseAdmin');
  const db = adminServices().db;
  for (const name of collections) {
    const ref = db.collection(name);
    let cursor: FirebaseFirestore.QueryDocumentSnapshot | undefined;
    let documents = 0;
    let classifiedRecords = 0;
    const totals = countRows([]);
    while (true) {
      const ordered = ref.orderBy('__name__').limit(250);
      const page = await (cursor ? ordered.startAfter(cursor) : ordered).get();
      documents += page.size;
      const records = page.docs.flatMap(doc => {
        const data = doc.data();
        return Array.isArray(data.businesses) ? data.businesses : [data];
      });
      classifiedRecords += records.length;
      const counts = countRows(records);
      for (const key of Object.keys(counts) as Classification[]) totals[key] += counts[key];
      if (page.size < 250) break;
      cursor = page.docs.at(-1);
    }
    console.log(JSON.stringify({ collection: name, documents, classifiedRecords, counts: totals }));
  }
}
