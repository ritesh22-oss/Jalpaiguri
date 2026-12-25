import { Router } from 'express';
import { apiKeyService } from './apiKeyService';
import { requireFirebaseUser } from './phoneAuth';
import { diningDiscoveryService } from './services/diningDiscoveryService';

const router = Router();

function isServerAdmin(user: any): boolean {
  return Boolean(
    user &&
      (user.admin === true ||
        (user.email_verified === true &&
          String(user.email || '').toLowerCase() === 'riteshganguly0911@gmail.com'))
  );
}

let lastPublicRefreshAttempt = 0;
const REFRESH_COOLDOWN_MS = 10 * 60 * 1000; // 10 minutes

router.get('/discover', async (req, res) => {
  try {
    const force = req.query.force === '1';
    let result = await diningDiscoveryService.getCachedBusinesses();
    if (
      process.env.NODE_ENV !== 'test' &&
      (result.businesses.length === 0 || diningDiscoveryService.isCacheStale())
    ) {
      if (force || result.businesses.length === 0) {
        await diningDiscoveryService.refreshDiscovery({ force });
        result = await diningDiscoveryService.getCachedBusinesses();
      } else {
        // Stale-while-revalidate in background
        void diningDiscoveryService.refreshDiscovery();
      }
    }
    return res.json(result);
  } catch (err: any) {
    console.error('[DiningAPI:/discover] error:', err?.message || err);
    return res.status(500).json({ error: err?.message || 'Failed to load dining directory' });
  }
});

router.get('/sync-info', async (_req, res) => {
  const result = await diningDiscoveryService.getCachedBusinesses();
  return res.json(result.syncState);
});

router.get('/place/:id', async (req, res) => {
  try {
    const id = String(req.params.id || '').trim();
    if (!id) return res.status(400).json({ error: 'Place ID is required' });
    const business = await diningDiscoveryService.getBusinessById(id);
    if (!business) return res.status(404).json({ error: 'Food business not found in discovery cache' });
    return res.json({ business });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || 'Failed to fetch place details' });
  }
});

router.post('/refresh', async (req, res) => {
  const now = Date.now();
  const force = Boolean(req.body?.force);
  if (now - lastPublicRefreshAttempt < REFRESH_COOLDOWN_MS && !force) {
    const cached = await diningDiscoveryService.getCachedBusinesses();
    return res.json({ ...cached, throttled: true });
  }
  lastPublicRefreshAttempt = now;
  try {
    await diningDiscoveryService.refreshDiscovery({ force: true });
    const result = await diningDiscoveryService.getCachedBusinesses();
    return res.json(result);
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || 'Refresh failed' });
  }
});

router.post('/admin/refresh', requireFirebaseUser, async (_req, res) => {
  const caller = res.locals.firebaseUser;
  if (!isServerAdmin(caller)) {
    return res.status(403).json({ error: 'Administrator privileges required.' });
  }
  try {
    const result = await diningDiscoveryService.refreshDiscovery({ force: true });
    return res.json(result);
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || 'Admin refresh failed' });
  }
});

// Gemini Vision / Text Menu Extraction for authenticated owners (flags items as needsOwnerConfirmation)
router.post('/extract-menu', requireFirebaseUser, async (req, res) => {
  const { rawText, imageBase64, mimeType } = req.body || {};
  if (!rawText && !imageBase64) {
    return res.status(400).json({ error: 'Provide rawText or imageBase64 of an authorized menu.' });
  }
  if (!apiKeyService.hasGeminiKey()) {
    return res.status(503).json({ error: 'Gemini API key is not configured on the server.' });
  }

  try {
    const client = await apiKeyService.getGeminiClient();
    if (!client) {
      return res.status(503).json({ error: 'Unable to initialize Gemini client.' });
    }

    const instruction = `Extract ONLY clearly visible real menu items from this authorized restaurant menu.
Return a strict JSON array where each element has:
{
  "name": string,
  "category": string (e.g. "Starters", "Main Course", "Biryani", "Chinese", "Momos", "Snacks", "Beverages", "Desserts", "Sweets"),
  "price": number (0 if price is unclear or missing),
  "isVeg": boolean,
  "isEgg": boolean,
  "description": string (optional, empty if absent),
  "confidence": "high" | "low"
}
NEVER invent items, descriptions, or prices that are not present in the source.`;

    const contents: any[] = [];
    if (imageBase64 && typeof imageBase64 === 'string') {
      const cleanBase64 = imageBase64.includes(',') ? imageBase64.split(',')[1] : imageBase64;
      contents.push({
        inlineData: {
          mimeType: typeof mimeType === 'string' && mimeType.startsWith('image/') ? mimeType : 'image/jpeg',
          data: cleanBase64
        }
      });
    }
    if (rawText && typeof rawText === 'string') {
      contents.push(`Menu text:\n${rawText.slice(0, 12000)}`);
    }
    contents.push(instruction);

    const resp = await client.models.generateContent({
      model: apiKeyService.getGeminiModel(),
      contents,
      config: { responseMimeType: 'application/json' }
    });

    const parsed = JSON.parse(resp?.text || '[]');
    const items = Array.isArray(parsed)
      ? parsed
          .filter((item) => item && typeof item.name === 'string' && item.name.trim().length > 0)
          .map((item) => ({
            name: String(item.name).trim(),
            category: String(item.category || 'General').trim(),
            price: Number.isFinite(Number(item.price)) ? Math.max(0, Number(item.price)) : 0,
            isVeg: Boolean(item.isVeg),
            isEgg: Boolean(item.isEgg),
            description: item.description ? String(item.description).trim() : '',
            needsOwnerConfirmation: item.confidence !== 'high' || !item.price
          }))
      : [];

    return res.json({ items, requiresConfirmation: true });
  } catch (err: any) {
    console.error('[DiningAPI:/extract-menu] error:', err?.message || err);
    return res.status(500).json({ error: err?.message || 'Menu extraction failed' });
  }
});

export const diningRouter = router;
