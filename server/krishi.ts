import { Router } from 'express';
import { FieldValue } from 'firebase-admin/firestore';
import { GoogleGenAI } from '@google/genai';
import { adminServices } from './firebaseAdmin';
import { requireFirebaseUser } from './phoneAuth';
import { apiKeyService } from './apiKeyService';
import {
  VERIFIED_KRISHI_ADVISORIES,
  VERIFIED_KRISHI_CENTERS
} from '../src/data/cityUpgradeData';
import {
  KrishiAdvisory,
  KrishiMarketPriceRecord,
  KrishiServiceCenter,
  KrishiWeatherForecast
} from '../src/types/cityUpgrade';

const router = Router();
router.use((_req, res, next) => {
  res.setHeader('Cache-Control', 'no-store');
  next();
});

const JALPAIGURI_LAT = 26.5228;
const JALPAIGURI_LNG = 88.7245;

let weatherCache: { data: KrishiWeatherForecast; expiresAt: number } | null = null;
let pricesCache: { data: any; expiresAt: number } | null = null;
const askRateLimits = new Map<string, { count: number; resetAt: number }>();

function isServerAdmin(user: any): boolean {
  return Boolean(
    user &&
      (user.admin === true ||
        (user.email_verified === true &&
          String(user.email || '').toLowerCase() === 'riteshganguly0911@gmail.com'))
  );
}

function wmoCodeToLabels(code: number): { en: string; bn: string } {
  if (code === 0) return { en: 'Clear sky', bn: 'পরিষ্কার আকাশ' };
  if (code <= 3) return { en: 'Partly cloudy / misty', bn: 'আংশিক মেঘলা / কুয়াশা' };
  if (code === 45 || code === 48) return { en: 'Dense morning fog', bn: 'ঘন সকালের কুয়াশা' };
  if (code >= 51 && code <= 67) return { en: 'Light to moderate rain', bn: 'হালকা থেকে মাঝারি বৃষ্টি' };
  if (code >= 80 && code <= 82) return { en: 'Rain showers', bn: 'দমকা বৃষ্টি' };
  if (code >= 95) return { en: 'Thunderstorm risk', bn: 'বজ্রবিদ্যুৎসহ ঝড়ের সম্ভাবনা' };
  return { en: 'Variable sky', bn: 'পরিবর্তনশীল আবহাওয়া' };
}

router.get('/weather', async (req, res) => {
  const force = req.query.force === '1';
  if (!force && weatherCache && Date.now() < weatherCache.expiresAt) {
    return res.json(weatherCache.data);
  }

  try {
    const url =
      `https://api.open-meteo.com/v1/forecast?latitude=${JALPAIGURI_LAT}&longitude=${JALPAIGURI_LNG}` +
      `&current=temperature_2m,relative_humidity_2m,wind_speed_10m,weather_code` +
      `&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_sum,precipitation_probability_max` +
      `&timezone=Asia%2FKolkata&forecast_days=5`;

    const resp = await fetch(url, { signal: AbortSignal.timeout(8000) });
    if (!resp.ok) throw new Error(`Weather API HTTP ${resp.status}`);
    const json = await resp.json();

    const nowIso = new Date().toISOString();
    const curCode = Number(json?.current?.weather_code ?? 0);
    const curLabels = wmoCodeToLabels(curCode);

    const times: string[] = Array.isArray(json?.daily?.time) ? json.daily.time : [];
    const maxTemps: number[] = Array.isArray(json?.daily?.temperature_2m_max) ? json.daily.temperature_2m_max : [];
    const minTemps: number[] = Array.isArray(json?.daily?.temperature_2m_min) ? json.daily.temperature_2m_min : [];
    const precipSums: number[] = Array.isArray(json?.daily?.precipitation_sum) ? json.daily.precipitation_sum : [];
    const precipProbs: number[] = Array.isArray(json?.daily?.precipitation_probability_max) ? json.daily.precipitation_probability_max : [];
    const codes: number[] = Array.isArray(json?.daily?.weather_code) ? json.daily.weather_code : [];

    const daily = times.map((date, idx) => {
      const lbl = wmoCodeToLabels(Number(codes[idx] ?? 0));
      return {
        date,
        tempMaxC: Math.round((Number(maxTemps[idx] ?? 0)) * 10) / 10,
        tempMinC: Math.round((Number(minTemps[idx] ?? 0)) * 10) / 10,
        precipitationMm: Math.round((Number(precipSums[idx] ?? 0)) * 10) / 10,
        precipitationProbPercent: Math.round(Number(precipProbs[idx] ?? 0)),
        weatherLabel: lbl.en,
        weatherLabelBn: lbl.bn
      };
    });

    const cropAlerts: string[] = [];
    const hasHeavyRain = daily.some((d) => d.precipitationMm >= 25 || d.precipitationProbPercent >= 75);
    const hasFogOrCold = daily.some((d) => d.tempMinC <= 11);
    if (hasHeavyRain) {
      cropAlerts.push('Rain forecast detected in next 5 days: keep tea/paddy drainage channels clear and avoid fertilizer application immediately before showers.');
    }
    if (hasFogOrCold) {
      cropAlerts.push('Cool morning minimum temperatures expected: monitor Rabi potato leaves for late blight and protect Boro paddy seedbeds overnight.');
    }

    const forecast: KrishiWeatherForecast = {
      available: true,
      district: 'Jalpaiguri',
      stationName: 'Jalpaiguri District Grid (26.52°N, 88.72°E)',
      lat: JALPAIGURI_LAT,
      lng: JALPAIGURI_LNG,
      issuedAt: String(json?.current?.time || nowIso),
      updatedAt: nowIso,
      source: 'Open-Meteo Meteorological Forecast',
      sourceUrl: 'https://open-meteo.com/',
      current: json?.current
        ? {
            temperatureC: Number(json.current.temperature_2m),
            humidityPercent: Number(json.current.relative_humidity_2m),
            windKmh: Number(json.current.wind_speed_10m),
            weatherLabel: curLabels.en,
            weatherLabelBn: curLabels.bn
          }
        : undefined,
      daily,
      cropAlerts
    };

    weatherCache = { data: forecast, expiresAt: Date.now() + 20 * 60 * 1000 };
    return res.json(forecast);
  } catch (err: any) {
    if (weatherCache) {
      return res.json({ ...weatherCache.data, stale: true });
    }
    return res.json({
      available: false,
      district: 'Jalpaiguri',
      stationName: 'Jalpaiguri',
      lat: JALPAIGURI_LAT,
      lng: JALPAIGURI_LNG,
      issuedAt: '',
      updatedAt: new Date().toISOString(),
      source: 'Open-Meteo Meteorological Forecast',
      sourceUrl: 'https://open-meteo.com/',
      daily: [],
      cropAlerts: [],
      error: 'Live weather forecast could not be reached right now. Please retry.'
    } satisfies KrishiWeatherForecast);
  }
});

router.get('/advisories', async (req, res) => {
  const crop = typeof req.query.crop === 'string' ? req.query.crop.trim() : '';
  const area = typeof req.query.area === 'string' ? req.query.area.trim().toLowerCase() : '';
  const map = new Map<string, KrishiAdvisory>();
  for (const item of VERIFIED_KRISHI_ADVISORIES) map.set(item.id, item);

  try {
    const { db } = adminServices();
    const snap = await db.collection('krishi_advisories').limit(100).get();
    snap.docs.forEach((doc) => {
      const d = doc.data() as KrishiAdvisory;
      if (d && d.title) map.set(doc.id, { ...d, id: doc.id });
    });
  } catch {
    // Graceful verified baseline fallback
  }

  const nowIso = new Date().toISOString().slice(0, 10);
  const items = Array.from(map.values()).filter((item) => {
    if (item.expiryDate && item.expiryDate < nowIso) return false;
    if (crop && crop !== 'All' && item.crop.toLowerCase() !== crop.toLowerCase()) return false;
    if (area && !item.area.toLowerCase().includes(area) && !item.area.toLowerCase().includes('jalpaiguri')) {
      return false;
    }
    return true;
  });

  return res.json({ advisories: items, items, total: items.length });
});

router.get('/centers', async (req, res) => {
  const serviceType = typeof req.query.serviceType === 'string' ? req.query.serviceType.trim() : '';
  const map = new Map<string, KrishiServiceCenter>();
  for (const item of VERIFIED_KRISHI_CENTERS) map.set(item.id, item);

  try {
    const { db } = adminServices();
    const snap = await db.collection('krishi_centers').limit(100).get();
    snap.docs.forEach((doc) => {
      const d = doc.data() as KrishiServiceCenter;
      if (d && d.name) map.set(doc.id, { ...d, id: doc.id });
    });
  } catch {
    // Verified baseline fallback
  }

  const items = Array.from(map.values()).filter((item) =>
    serviceType && serviceType !== 'All' ? item.serviceType === serviceType : true
  );
  return res.json({ centers: items, items, total: items.length });
});

router.get('/prices', async (req, res) => {
  const force = req.query.force === '1';
  if (!force && pricesCache && Date.now() < pricesCache.expiresAt) {
    return res.json(pricesCache.data);
  }

  const records: KrishiMarketPriceRecord[] = [];
  let sourceMode: 'agmarknet_live' | 'admin_verified' | 'unconfigured' = 'unconfigured';

  try {
    const { db } = adminServices();
    const snap = await db.collection('krishi_market_prices').orderBy('marketDate', 'desc').limit(100).get();
    snap.docs.forEach((doc) => {
      const d = doc.data() as KrishiMarketPriceRecord;
      if (d?.commodity) {
        records.push({ ...d, id: doc.id });
      }
    });
    if (records.length > 0) sourceMode = 'admin_verified';
  } catch {
    // ignore
  }

  const ogdApiKey = (process.env.DATA_GOV_API_KEY || '').trim();
  let ogdConfigured = Boolean(ogdApiKey);
  let ogdError: string | undefined;

  if (ogdApiKey) {
    try {
      const url =
        `https://api.data.gov.in/resource/9ef84268-d588-465a-a308-a864a43d0070` +
        `?api-key=${encodeURIComponent(ogdApiKey)}&format=json&limit=60&filters[state]=West%20Bengal`;
      const resp = await fetch(url, { signal: AbortSignal.timeout(9000) });
      if (!resp.ok) throw new Error(`OGD HTTP ${resp.status}`);
      const json = await resp.json();
      const rows = Array.isArray(json?.records) ? json.records : [];
      const localPriority = rows.filter((r: any) =>
        /jalpaiguri|dhupguri|maynaguri|mal|siliguri|cooch/i.test(String(r.district || r.market || ''))
      );
      const selected = localPriority.length > 0 ? localPriority : rows.slice(0, 25);
      for (const r of selected) {
        const minP = Number(r.min_price);
        const maxP = Number(r.max_price);
        const modP = Number(r.modal_price);
        records.push({
          id: `ogd-${String(r.market || '')}-${String(r.commodity || '')}-${String(r.arrival_date || '')}`
            .toLowerCase()
            .replace(/[^a-z0-9-]+/g, '-'),
          commodity: String(r.commodity || 'Commodity'),
          variety: r.variety ? String(r.variety) : undefined,
          marketName: String(r.market || 'West Bengal Mandi'),
          district: String(r.district || 'West Bengal'),
          minPrice: Number.isFinite(minP) ? minP : null,
          maxPrice: Number.isFinite(maxP) ? maxP : null,
          modalPrice: Number.isFinite(modP) ? modP : null,
          unit: 'Rs / Quintal',
          marketDate: String(r.arrival_date || ''),
          source: 'AGMARKNET / data.gov.in',
          sourceUrl: 'https://www.enam.gov.in/',
          verificationStatus: 'verified'
        });
      }
      if (selected.length > 0) sourceMode = 'agmarknet_live';
    } catch (err: any) {
      ogdError = err?.message || 'AGMARKNET feed temporarily unavailable';
    }
  }

  const officialLinks = [
    { label: 'eNAM Live Market Portal', name: 'eNAM Live Market Portal', url: 'https://www.enam.gov.in/' },
    { label: 'AGMARKNET Arrival & Price Bulletin', name: 'AGMARKNET Arrival & Price Bulletin', url: 'https://agmarknet.gov.in/' },
    { label: 'Matir Katha WB Krishi Portal', name: 'Matir Katha WB Krishi Portal', url: 'https://matirkatha.wb.gov.in/' }
  ];

  const source =
    records.length > 0
      ? sourceMode === 'agmarknet_live'
        ? 'agmarknet_live'
        : 'admin_verified'
      : 'verified_sources_unavailable';

  const payload = {
    available: records.length > 0,
    source,
    sourceMode,
    ogdConfigured,
    ogdError: ogdError || null,
    message:
      records.length === 0
        ? 'Live mandi price feeds are currently unavailable or unconfigured. Please check official eNAM / AGMARKNET / Matir Katha portals directly.'
        : undefined,
    officialLinks,
    officialPortals: officialLinks.map(({ name, url }) => ({ name, url })),
    prices: records,
    records,
    fetchedAt: new Date().toISOString()
  };

  pricesCache = { data: payload, expiresAt: Date.now() + 60 * 60 * 1000 };
  return res.json(payload);
});

router.post('/ask', async (req, res) => {
  const ip = String(req.headers['x-forwarded-for'] || req.socket?.remoteAddress || 'unknown').split(',')[0].trim();
  const bucket = askRateLimits.get(ip) || { count: 0, resetAt: Date.now() + 15 * 60 * 1000 };
  if (Date.now() > bucket.resetAt) {
    bucket.count = 0;
    bucket.resetAt = Date.now() + 15 * 60 * 1000;
  }
  if (bucket.count >= 12) {
    return res.status(429).json({ error: 'Please wait a few minutes before sending another Krishi help question.' });
  }
  bucket.count += 1;
  askRateLimits.set(ip, bucket);

  const question = typeof req.body?.question === 'string' ? req.body.question.trim().slice(0, 1200) : '';
  const crop = typeof req.body?.crop === 'string' ? req.body.crop.trim().slice(0, 60) : '';
  const area = typeof req.body?.area === 'string' ? req.body.area.trim().slice(0, 80) : 'Jalpaiguri';
  const language = req.body?.language === 'bn' ? 'bn' : 'en';
  const imageDataUrl = typeof req.body?.imageBase64 === 'string' ? req.body.imageBase64.trim() : '';

  if (!question && !imageDataUrl) {
    return res.status(400).json({ error: 'Please describe your farming question or attach a crop photograph.' });
  }

  let parsedImage: { data: string; mimeType: string } | null = null;
  if (imageDataUrl) {
    const match = imageDataUrl.match(/^data:(image\/(?:jpeg|jpg|png|webp));base64,([A-Za-z0-9+/=]+)$/i);
    if (!match || match[2].length > 5_500_000) {
      return res.status(400).json({ error: 'Please upload a valid JPEG, PNG, or WebP crop photo under 4 MB.' });
    }
    parsedImage = {
      mimeType: match[1].toLowerCase() === 'image/jpg' ? 'image/jpeg' : match[1].toLowerCase(),
      data: match[2]
    };
  }

  const ai = await apiKeyService.getGeminiClientAsync();
  if (!ai) {
    return res.json({
      available: false,
      summary:
        language === 'bn'
          ? 'এই মুহূর্তে স্বয়ংক্রিয় AI সহায়তা উপলব্ধ নয়। অনুগ্রহ করে জলপাইগুড়ি কৃষি বিজ্ঞান কেন্দ্র (কেভিকে) বা ব্লক কৃষি দপ্তরে যোগাযোগ করুন।'
          : 'Automated AI crop explanation is currently unavailable. Please consult Krishi Vigyan Kendra (KVK) Jalpaiguri or your local Block Agriculture Office.',
      possibleCauses: [],
      safeNextSteps: [
        language === 'bn'
          ? 'রোগ বা পোকার লক্ষণ পরিষ্কার আলোতে ছবি তুলে রাখুন এবং কেকেভি বিশেষজ্ঞকে দেখান।'
          : 'Keep clear daylight photos of affected leaves/stems to show an agronomist at KVK Jalpaiguri.'
      ],
      uncertaintyNote:
        language === 'bn'
          ? 'অনলাইন ছবি বা বর্ণনা থেকে চূড়ান্ত রোগ নির্ণয় বা রাসায়নিক কীটনাশকের মাত্রা নির্ধারণ সম্ভব নয়।'
          : 'Automated analysis cannot confirm field pathology or authorize chemical pesticide dosages.',
      kvkContact: {
        name: 'Krishi Vigyan Kendra (KVK) Jalpaiguri, Ramshai',
        portalUrl: 'https://www.jalpaigurikvk.co.in/',
        kisanCallCenter: '1800-180-1551'
      }
    });
  }

  try {
    const schema = {
      type: 'object',
      properties: {
        summary: { type: 'string' },
        possibleCauses: { type: 'array', items: { type: 'string' } },
        safeNextSteps: { type: 'array', items: { type: 'string' } },
        uncertaintyNote: { type: 'string' }
      },
      required: ['summary', 'possibleCauses', 'safeNextSteps', 'uncertaintyNote']
    };

    const promptText =
      `You are an agricultural helper for farmers in Jalpaiguri district, West Bengal.\n` +
      `Reply strictly in ${language === 'bn' ? 'simple, clear Bengali script (বাংলা)' : 'simple, clear English'}.\n` +
      `Crop / Interest: ${crop || 'General crop/livestock'}\nLocality: ${area}, Jalpaiguri\n` +
      `Farmer Question: ${question || 'Farmer uploaded a crop photo for inspection.'}\n` +
      `CRITICAL SAFETY RULES:\n` +
      `1. Clearly state uncertainty — never claim an unverified photo or text diagnosis is definitive.\n` +
      `2. NEVER prescribe specific restricted chemical pesticide names or exact chemical spray dosages without advising verification from Jalpaiguri KVK / Block Agriculture Officer / Matir Katha.\n` +
      `3. Recommend safe agronomic hygiene, observation steps, and consulting KVK Jalpaiguri or Kisan Call Centre (1800-180-1551).`;

    const input: any = parsedImage
      ? [
          { type: 'text', text: promptText },
          { type: 'image', data: parsedImage.data, mime_type: parsedImage.mimeType }
        ]
      : promptText;

    const interaction = await ai.interactions.create({
      model: apiKeyService.getGeminiModel(),
      input,
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema
      }
    } as any);

    const parsed = JSON.parse(String(interaction.output_text || '{}'));
    return res.json({
      available: true,
      summary: String(parsed.summary || '').slice(0, 800),
      possibleCauses: Array.isArray(parsed.possibleCauses) ? parsed.possibleCauses.slice(0, 5) : [],
      safeNextSteps: Array.isArray(parsed.safeNextSteps) ? parsed.safeNextSteps.slice(0, 5) : [],
      uncertaintyNote:
        String(parsed.uncertaintyNote || '').slice(0, 360) ||
        (language === 'bn'
          ? 'এটি কেবল প্রাথমিক তথ্য—চূড়ান্ত সিদ্ধান্তের আগে জলপাইগুড়ি কেভিকে বা ব্লক কৃষি দপ্তরের পরামর্শ নিন।'
          : 'This is preliminary guidance only—please verify with Jalpaiguri KVK or a qualified agriculture officer before applying treatments.'),
      kvkContact: {
        name: 'Krishi Vigyan Kendra (KVK) Jalpaiguri, Ramshai',
        portalUrl: 'https://www.jalpaigurikvk.co.in/',
        kisanCallCenter: '1800-180-1551'
      }
    });
  } catch (err: any) {
    console.warn('[KrishiAPI:/ask] Gemini error:', err?.message || err);
    return res.status(503).json({
      error:
        language === 'bn'
          ? 'কৃষি সহায়তা এখন উত্তর দিতে পারেনি। অনুগ্রহ করে আবার চেষ্টা করুন বা কেভিকে/কিষাণ কল সেন্টার ১৮০০-১৮০-১৫৫১-এ যোগাযোগ করুন।'
          : 'Unable to analyze your question right now. Please retry or call Kisan Call Centre 1800-180-1551.'
    });
  }
});

// Admin CRUD endpoints for Krishi Connect
router.post('/admin/advisories', requireFirebaseUser, async (req, res) => {
  if (!isServerAdmin(res.locals.firebaseUser)) {
    return res.status(403).json({ error: 'Administrator permission required.' });
  }
  const b = req.body || {};
  const id = typeof b.id === 'string' && /^[a-zA-Z0-9_-]{3,80}$/.test(b.id) ? b.id : `krishi-adv-${Date.now()}`;
  if (!b.crop || !b.title || !b.summary) {
    return res.status(400).json({ error: 'crop, title, and summary are required.' });
  }
  try {
    const { db } = adminServices();
    const record: KrishiAdvisory = {
      id,
      crop: b.crop,
      area: String(b.area || 'Jalpaiguri District').slice(0, 120),
      season: String(b.season || 'Current Season').slice(0, 80),
      title: String(b.title).slice(0, 180),
      titleBn: b.titleBn ? String(b.titleBn).slice(0, 180) : undefined,
      summary: String(b.summary).slice(0, 800),
      summaryBn: b.summaryBn ? String(b.summaryBn).slice(0, 800) : undefined,
      guidanceSteps: Array.isArray(b.guidanceSteps) ? b.guidanceSteps.map((s: any) => String(s)).slice(0, 8) : [],
      publisher: String(b.publisher || 'MYJPG Admin / Jalpaiguri KVK Reference').slice(0, 120),
      sourceUrl: String(b.sourceUrl || 'https://www.jalpaigurikvk.co.in/'),
      issuedAt: String(b.issuedAt || new Date().toISOString().slice(0, 10)),
      lastUpdated: new Date().toISOString().slice(0, 10),
      verificationStatus: 'verified',
      expiryDate: b.expiryDate ? String(b.expiryDate) : undefined
    };
    await db.collection('krishi_advisories').doc(id).set(record, { merge: true });
    return res.json({ success: true, item: record });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || 'Failed to save advisory.' });
  }
});

router.post('/admin/prices', requireFirebaseUser, async (req, res) => {
  if (!isServerAdmin(res.locals.firebaseUser)) {
    return res.status(403).json({ error: 'Administrator permission required.' });
  }
  const b = req.body || {};
  if (!b.commodity || !b.marketName) {
    return res.status(400).json({ error: 'commodity and marketName are required.' });
  }
  const id = typeof b.id === 'string' && /^[a-zA-Z0-9_-]{3,80}$/.test(b.id) ? b.id : `krishi-price-${Date.now()}`;
  try {
    const { db } = adminServices();
    const record: KrishiMarketPriceRecord = {
      id,
      commodity: String(b.commodity).slice(0, 100),
      commodityBn: b.commodityBn ? String(b.commodityBn).slice(0, 100) : undefined,
      marketName: String(b.marketName).slice(0, 120),
      district: String(b.district || 'Jalpaiguri').slice(0, 80),
      minPrice: Number.isFinite(Number(b.minPrice)) ? Number(b.minPrice) : null,
      maxPrice: Number.isFinite(Number(b.maxPrice)) ? Number(b.maxPrice) : null,
      modalPrice: Number.isFinite(Number(b.modalPrice)) ? Number(b.modalPrice) : null,
      unit: String(b.unit || 'Rs / Quintal').slice(0, 40),
      marketDate: String(b.marketDate || new Date().toISOString().slice(0, 10)),
      source: String(b.source || 'Verified Local Mandi Bulletin').slice(0, 120),
      sourceUrl: b.sourceUrl ? String(b.sourceUrl) : 'https://www.enam.gov.in/',
      verificationStatus: 'verified'
    };
    await db.collection('krishi_market_prices').doc(id).set(record, { merge: true });
    pricesCache = null;
    return res.json({ success: true, item: record });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || 'Failed to save mandi price.' });
  }
});

router.post('/admin/centers', requireFirebaseUser, async (req, res) => {
  if (!isServerAdmin(res.locals.firebaseUser)) {
    return res.status(403).json({ error: 'Administrator permission required.' });
  }
  const b = req.body || {};
  if (!b.name || !b.serviceType || !b.address) {
    return res.status(400).json({ error: 'name, serviceType, and address are required.' });
  }
  const id = typeof b.id === 'string' && /^[a-zA-Z0-9_-]{3,80}$/.test(b.id) ? b.id : `krishi-ctr-${Date.now()}`;
  try {
    const { db } = adminServices();
    const record: KrishiServiceCenter = {
      id,
      name: String(b.name).slice(0, 140),
      nameBn: b.nameBn ? String(b.nameBn).slice(0, 140) : undefined,
      serviceType: b.serviceType,
      locality: String(b.locality || 'Jalpaiguri').slice(0, 100),
      address: String(b.address).slice(0, 240),
      lat: Number.isFinite(Number(b.lat)) ? Number(b.lat) : JALPAIGURI_LAT,
      lng: Number.isFinite(Number(b.lng)) ? Number(b.lng) : JALPAIGURI_LNG,
      phone: b.phone ? String(b.phone).slice(0, 30) : undefined,
      openingHours: b.openingHours ? String(b.openingHours).slice(0, 100) : undefined,
      servicesOffered: Array.isArray(b.servicesOffered) ? b.servicesOffered.map((s: any) => String(s)).slice(0, 10) : [],
      publisher: String(b.publisher || 'MYJPG Verified Directory'),
      sourceUrl: b.sourceUrl ? String(b.sourceUrl) : undefined,
      lastCheckedAt: new Date().toISOString().slice(0, 10),
      verificationStatus: 'verified'
    };
    await db.collection('krishi_centers').doc(id).set(record, { merge: true });
    return res.json({ success: true, item: record, updatedAt: FieldValue.serverTimestamp() });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || 'Failed to save center.' });
  }
});

export const krishiRouter = router;
