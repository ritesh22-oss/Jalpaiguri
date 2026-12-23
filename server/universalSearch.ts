import { Router } from 'express';
import { FieldValue } from 'firebase-admin/firestore';
import crypto from 'crypto';
import { apiKeyService } from './apiKeyService';
import { adminServices } from './firebaseAdmin';
import { requireFirebaseUser } from './phoneAuth';
import { ALLOWED_SEARCH_VIEWS, AdminSearchConfig } from '../src/types/universalSearch';

const router = Router();
const CONFIG_COL = 'search_config';
const CONFIG_DOC = 'active';
const MISS_COL = 'search_misses';

const DEFAULT_CONFIG: AdminSearchConfig = {
  synonymRules: [],
  popularShortcutIds: [],
  disabledEntryIds: [],
  overrides: [],
  lastIndexRebuildAt: undefined
};

function isServerAdmin(user: any): boolean {
  return Boolean(
    user &&
      (user.admin === true ||
        (user.email_verified === true &&
          String(user.email || '').toLowerCase() === 'riteshganguly0911@gmail.com'))
  );
}

// Simple in-memory per-IP sliding window rate limiter
const rateBuckets = new Map<string, { count: number; resetAt: number }>();
function checkRateLimit(key: string, maxPerMin: number): boolean {
  const now = Date.now();
  const existing = rateBuckets.get(key);
  if (!existing || existing.resetAt < now) {
    rateBuckets.set(key, { count: 1, resetAt: now + 60_000 });
    if (rateBuckets.size > 2000) {
      for (const [k, v] of rateBuckets.entries()) {
        if (v.resetAt < now) rateBuckets.delete(k);
      }
    }
    return true;
  }
  if (existing.count >= maxPerMin) return false;
  existing.count += 1;
  return true;
}

function getDb() {
  try {
    return adminServices().db;
  } catch {
    return null;
  }
}

function extractTextFromInteraction(interaction: any): string {
  const outputs = Array.isArray(interaction?.outputs) ? interaction.outputs : [];
  for (let i = outputs.length - 1; i >= 0; i--) {
    const out = outputs[i];
    if (typeof out?.text === 'string' && out.text.trim()) return out.text.trim();
  }
  return '';
}

function sanitizeParams(raw: any): Record<string, string> {
  const clean: Record<string, string> = {};
  if (!raw || typeof raw !== 'object') return clean;
  for (const key of ['tab', 'section', 'category', 'query', 'bloodGroup', 'area', 'schemeId']) {
    if (typeof raw[key] === 'string' && raw[key].trim().length <= 100) {
      clean[key] = raw[key].trim();
    }
  }
  return clean;
}

// Public: fetch active admin-managed search config (synonyms, aliases, shortcuts, overrides)
router.get('/config', async (_req, res) => {
  res.setHeader('Cache-Control', 'public, max-age=60');
  const db = getDb();
  if (!db) return res.json({ config: DEFAULT_CONFIG, source: 'default' });
  try {
    const snap = await db.collection(CONFIG_COL).doc(CONFIG_DOC).get();
    if (!snap.exists) return res.json({ config: DEFAULT_CONFIG, source: 'default' });
    return res.json({ config: { ...DEFAULT_CONFIG, ...(snap.data() as any) }, source: 'firestore' });
  } catch (err: any) {
    console.warn('[SearchAPI:/config] Read warning:', err?.message || err);
    return res.json({ config: DEFAULT_CONFIG, source: 'default' });
  }
});

// Public read-only: optional Gemini fallback ONLY for complex natural-language queries
// Never called per keystroke. Strictly allowlists route views; never invents businesses/coords.
router.post('/intent-fallback', async (req, res) => {
  const ip = String(req.headers['x-forwarded-for'] || req.socket.remoteAddress || 'anon').split(',')[0].trim();
  if (!checkRateLimit(`intent:${ip}`, 12)) {
    return res.status(429).json({ error: 'Too many smart search requests. Please wait a moment.' });
  }

  const rawQuery = typeof req.body?.query === 'string' ? req.body.query.trim().slice(0, 180) : '';
  if (!rawQuery || rawQuery.length < 4) {
    return res.json({ resolved: false, suggestions: [] });
  }

  const ai = apiKeyService.getGeminiClient();
  if (!ai) {
    return res.json({ resolved: false, reason: 'ai_unavailable', suggestions: [] });
  }

  try {
    const prompt = `You are a strict intent router for the MYJPG Jalpaiguri city app.
Given this user query: "${rawQuery.replace(/["\\\n\r]/g, ' ')}"

Map it to AT MOST 2 relevant MYJPG sections from ONLY this allowlist:
- "blood" (Blood donors/banks; optional params: tab "donors"|"banks", bloodGroup like "B+")
- "medical" (Doctors/hospitals; optional params: tab "doctors"|"hospitals", query)
- "pharmacy" (Pharmacies/medicines)
- "vehicle-services" (Car/bike mechanics, puncture, fuel, towing; optional params: category, query)
- "animal-care" (Pet shops, vets, pet food, grooming; optional params: tab)
- "rentals" (Car/scooty/house/PG rentals; optional params: category, query)
- "dining-marketplace" (Restaurants, cafes, bakeries, sweets, food; optional params: category, query)
- "shop-marketplace" (Local shops, water jar suppliers, local haats; optional params: tab "water-suppliers"|"haats")
- "krishi-connect" (Tea farming, soil testing, KVK, crop advisories, mandi prices; optional params: tab "advisory"|"prices"|"services")
- "government" (Schemes, scholarships, loans, certificates, BSK centres, WBSEDCL electricity, food/ration; optional params: section "schemes"|"scholarships"|"loans"|"documents"|"websites"|"electricity"|"bsk"|"food-ration", query)
- "jobs" (Local jobs, internships & skill training; optional params: query)
- "workers" (Home tutors and local trade workers like electrician/plumber/carpenter; optional params: category, query)
- "banks-atms" (Banks & ATMs)
- "transport" (Bus, train, cab, toto)
- "courier" (Courier & post office)
- "education" (Schools, colleges, coaching)
- "lost-found" (Lost & found)
- "report-problem" (Civic complaints)
- "city-pulse" (Local news)
- "alerts" (Weather, flood, traffic & waterlogging alerts)
- "discover" (Tourism spots, heritage places, parks & city directory)
- "emergency" (Police stations, cybercrime 1930, 112/108 helplines)
- "maps-explorer" (Geographical location in Jalpaiguri; params: query)

Rules:
- NEVER invent business names, addresses, phone numbers, or coordinates.
- If the query is nonsensical or unrelated to city services, return [].
- Return ONLY a valid JSON array of objects with keys: view (string), title (short 2-5 words), subtitle (short category label), params (object of short strings).`;

    const interaction = await ai.interactions.create({
      model: apiKeyService.getGeminiModel(),
      input: prompt,
      store: false
    });
    const text = extractTextFromInteraction(interaction);
    const jsonMatch = text.match(/\[[\s\S]*\]/);
    if (!jsonMatch) return res.json({ resolved: false, suggestions: [] });

    const parsed = JSON.parse(jsonMatch[0]);
    if (!Array.isArray(parsed)) return res.json({ resolved: false, suggestions: [] });

    const safeSuggestions = parsed
      .filter((s: any) => s && typeof s.view === 'string' && ALLOWED_SEARCH_VIEWS.has(s.view) && typeof s.title === 'string')
      .slice(0, 2)
      .map((s: any) => ({
        view: s.view,
        title: String(s.title).trim().slice(0, 60),
        subtitle: typeof s.subtitle === 'string' ? s.subtitle.trim().slice(0, 48) : 'Suggested section',
        params: sanitizeParams(s.params)
      }));

    return res.json({ resolved: safeSuggestions.length > 0, suggestions: safeSuggestions });
  } catch (err: any) {
    console.warn('[SearchAPI:/intent-fallback] Warning:', err?.message || err);
    return res.json({ resolved: false, suggestions: [] });
  }
});

// Anonymized unsuccessful search logger (NO UID, NO PII, NO raw personal sentences > 80 chars)
router.post('/log-miss', async (req, res) => {
  const ip = String(req.headers['x-forwarded-for'] || req.socket.remoteAddress || 'anon').split(',')[0].trim();
  if (!checkRateLimit(`miss:${ip}`, 15)) {
    return res.status(429).json({ ok: false });
  }

  const raw = typeof req.body?.query === 'string' ? req.body.query.toLowerCase().trim() : '';
  const cleaned = raw.replace(/[^\p{L}\p{N}\s+\-]/gu, '').replace(/\s+/g, ' ').trim().slice(0, 64);
  // Skip phone numbers, emails, or tiny fragments
  if (cleaned.length < 2 || /\d{7,}/.test(cleaned.replace(/\s/g, '')) || cleaned.includes('@')) {
    return res.json({ ok: false, skipped: true });
  }

  const db = getDb();
  if (!db) return res.json({ ok: false });

  try {
    const docId = crypto.createHash('sha256').update(cleaned).digest('hex').slice(0, 24);
    await db
      .collection(MISS_COL)
      .doc(docId)
      .set(
        {
          query: cleaned,
          count: FieldValue.increment(1),
          lastSearchedAt: new Date().toISOString()
        },
        { merge: true }
      );
    return res.json({ ok: true });
  } catch (err: any) {
    console.warn('[SearchAPI:/log-miss] Warning:', err?.message || err);
    return res.json({ ok: false });
  }
});

// Admin: Read anonymized unsuccessful searches
router.get('/admin/misses', requireFirebaseUser, async (_req, res) => {
  if (!isServerAdmin(res.locals.firebaseUser)) {
    return res.status(403).json({ error: 'Administrator privileges required.' });
  }
  const db = getDb();
  if (!db) return res.json({ items: [] });
  try {
    const snap = await db.collection(MISS_COL).orderBy('count', 'desc').limit(100).get();
    return res.json({
      items: snap.docs.map((d) => ({ id: d.id, ...(d.data() as any) }))
    });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || 'Unable to load search logs.' });
  }
});

// Admin: Delete a logged unsuccessful search
router.delete('/admin/misses/:id', requireFirebaseUser, async (req, res) => {
  if (!isServerAdmin(res.locals.firebaseUser)) {
    return res.status(403).json({ error: 'Administrator privileges required.' });
  }
  const db = getDb();
  if (!db) return res.status(503).json({ error: 'Database unavailable.' });
  try {
    const id = String(req.params.id || '').trim();
    if (!/^[a-zA-Z0-9_-]{4,64}$/.test(id)) {
      return res.status(400).json({ error: 'Invalid log ID.' });
    }
    await db.collection(MISS_COL).doc(id).delete();
    return res.json({ ok: true });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || 'Unable to delete log.' });
  }
});

// Admin: Save search configuration (synonyms, Bengali aliases, shortcuts, overrides, disabled IDs)
router.post('/admin/config', requireFirebaseUser, async (req, res) => {
  if (!isServerAdmin(res.locals.firebaseUser)) {
    return res.status(403).json({ error: 'Administrator privileges required.' });
  }
  const db = getDb();
  if (!db) return res.status(503).json({ error: 'Database unavailable.' });

  const body = req.body || {};
  const synonymRules = Array.isArray(body.synonymRules)
    ? body.synonymRules.slice(0, 200).map((r: any, idx: number) => ({
        id: String(r.id || `syn-${Date.now()}-${idx}`).slice(0, 64),
        term: String(r.term || '').trim().slice(0, 80),
        synonyms: Array.isArray(r.synonyms) ? r.synonyms.map((s: any) => String(s).trim().slice(0, 60)).filter(Boolean).slice(0, 25) : [],
        bengaliAliases: Array.isArray(r.bengaliAliases) ? r.bengaliAliases.map((s: any) => String(s).trim().slice(0, 60)).filter(Boolean).slice(0, 20) : [],
        romanizedAliases: Array.isArray(r.romanizedAliases) ? r.romanizedAliases.map((s: any) => String(s).trim().slice(0, 60)).filter(Boolean).slice(0, 20) : [],
        category: typeof r.category === 'string' ? r.category.trim().slice(0, 60) : '',
        enabled: r.enabled !== false
      })).filter((r: any) => r.term.length > 0)
    : [];

  const overrides = Array.isArray(body.overrides)
    ? body.overrides.slice(0, 100).map((o: any, idx: number) => ({
        id: String(o.id || `ov-${Date.now()}-${idx}`).slice(0, 64),
        query: String(o.query || '').trim().slice(0, 80),
        title: String(o.title || '').trim().slice(0, 80),
        subtitle: String(o.subtitle || 'Featured shortcut').trim().slice(0, 80),
        view: ALLOWED_SEARCH_VIEWS.has(String(o.view)) ? String(o.view) : 'maps-explorer',
        params: sanitizeParams(o.params),
        enabled: o.enabled !== false
      })).filter((o: any) => o.query.length > 0 && o.title.length > 0)
    : [];

  const popularShortcutIds = Array.isArray(body.popularShortcutIds)
    ? body.popularShortcutIds.map((id: any) => String(id).trim().slice(0, 80)).filter(Boolean).slice(0, 12)
    : [];

  const disabledEntryIds = Array.isArray(body.disabledEntryIds)
    ? body.disabledEntryIds.map((id: any) => String(id).trim().slice(0, 100)).filter(Boolean).slice(0, 300)
    : [];

  const payload: AdminSearchConfig = {
    synonymRules,
    popularShortcutIds,
    disabledEntryIds,
    overrides,
    lastIndexRebuildAt: typeof body.lastIndexRebuildAt === 'string' ? body.lastIndexRebuildAt : undefined,
    updatedAt: new Date().toISOString(),
    updatedBy: String(res.locals.firebaseUser?.email || res.locals.firebaseUser?.uid || 'admin')
  };

  try {
    await db.collection(CONFIG_COL).doc(CONFIG_DOC).set(payload, { merge: true });
    return res.json({ ok: true, config: payload });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || 'Unable to save search configuration.' });
  }
});

// Admin: Rebuild / audit live Firestore search index metadata
router.post('/admin/rebuild-index', requireFirebaseUser, async (_req, res) => {
  if (!isServerAdmin(res.locals.firebaseUser)) {
    return res.status(403).json({ error: 'Administrator privileges required.' });
  }
  const db = getDb();
  if (!db) return res.status(503).json({ error: 'Database unavailable.' });

  try {
    const collections = ['shops', 'restaurants', 'workers', 'jobs', 'govSchemes', 'doctors'];
    const counts: Record<string, number> = {};
    await Promise.all(
      collections.map(async (col) => {
        try {
          const snap = await db.collection(col).count().get();
          counts[col] = snap.data().count || 0;
        } catch {
          counts[col] = 0;
        }
      })
    );
    const nowIso = new Date().toISOString();
    await db
      .collection(CONFIG_COL)
      .doc(CONFIG_DOC)
      .set({ lastIndexRebuildAt: nowIso, updatedAt: nowIso }, { merge: true });
    return res.json({ ok: true, rebuiltAt: nowIso, counts });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || 'Index rebuild failed.' });
  }
});

export { router as universalSearchRouter };
