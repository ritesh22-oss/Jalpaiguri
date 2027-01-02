import express, { type Request, type Response } from 'express';
import { randomBytes, createHash } from 'node:crypto';
import { FieldPath, FieldValue, type Firestore, type Transaction } from 'firebase-admin/firestore';
import { getStorage } from 'firebase-admin/storage';
import { Jimp } from 'jimp';
import firebaseConfig from '../firebase-applet-config.json';
import { adminServices } from './firebaseAdmin';
import type { CommerceStore } from '../src/types/commerce';
import { enforceRateLimit, LimitError } from './authUtils';
import { requireFirebaseUser } from './phoneAuth';
import { canUseTestMode as isPlatformAdmin } from './publicSandbox';
import {
  BUSINESS_CATEGORIES, BUSINESS_ID, MEDIA_ID, TERMS_VERSION, UNCONFIGURED_PRICING,
  businessObject, businessText, InvalidBusiness, normalizeBusiness,
  type BusinessApplication, type BusinessType, type Pricing, type PublicBusiness,
} from '../src/types/marketplace';
import { businessSearchIndex, eligibleBusiness, PERPETUAL, projectBusiness, searchWords } from './marketplacePolicy';
import { projectDemoStore } from './marketplaceDemo';
import { resolveMarketplaceConfig } from './marketplaceConfig';

const router = express.Router();
const applications = 'merchantApplications';
const listings = 'publicBusinessListings';
const settings = 'marketplaceSettings';
const audit = 'merchantAuditLogs';
const leads = 'marketplaceLeads';
const signals = 'marketplaceSignals';

class MarketplaceError extends Error {
  constructor(readonly status: number, message: string) { super(message); }
}
const unavailable = () => new MarketplaceError(404, 'Listing or application unavailable / তথ্যটি এখন পাওয়া যাচ্ছে না');
const forbidden = () => new MarketplaceError(403, 'Permission required / অনুমতি প্রয়োজন');
const conflict = () => new MarketplaceError(409, 'This action is unavailable in the current status / বর্তমান অবস্থায় এই কাজটি করা যাবে না');
const bucket = () => getStorage(adminServices().app).bucket(process.env.FIREBASE_STORAGE_BUCKET || firebaseConfig.storageBucket);
const mediaFile = (id: string, media: string) => bucket().file(`marketplace/${id}/${media}`);

function route(handler: (req: Request, res: Response) => Promise<unknown>) {
  return async (req: Request, res: Response) => {
    try {
      await handler(req, res);
    } catch (error) {
      if (error instanceof MarketplaceError) return res.status(error.status).json({ error: error.message });
      if (error instanceof InvalidBusiness) return res.status(400).json({ error: `Check this field / এই তথ্যটি যাচাই করুন — ${error.message}` });
      if (error instanceof LimitError) return res.status(429).json({ error: 'Try again later / একটু পরে আবার চেষ্টা করুন' });
      const code = (error as { code?: unknown }).code;
      console.error('[Marketplace] request failed', req.method, code);
      if (!res.headersSent) res.status(503).json({ error: 'Marketplace temporarily unavailable / মার্কেটপ্লেস সাময়িকভাবে অনুপলব্ধ' });
      else res.end();
    }
  };
}

router.use((_req, res, next) => {
  res.set({ 'Cache-Control': 'no-store, max-age=0', 'X-Content-Type-Options': 'nosniff' });
  next();
});

router.get('/config', route(async (_req, res) => {
  const db = adminServices().db;
  const snapshot = await db.collection('commerceDemos').doc('catalog')
    .collection('settings').doc('marketplace').get();
  const razorpayTestConfigured = Boolean(
    process.env.RAZORPAY_KEY_ID?.startsWith('rzp_test_') && process.env.RAZORPAY_KEY_SECRET,
  );
  return res.json(resolveMarketplaceConfig(
    snapshot.exists ? snapshot.data() : undefined,
    razorpayTestConfigured,
  ));
}));

function actor(res: Response, administrator = false) {
  const user = res.locals.firebaseUser;
  if (!user || user.firebase?.sign_in_provider === 'anonymous' || (administrator && !isPlatformAdmin(user))) throw forbidden();
  return user.uid as string;
}

function merchantActor(res: Response) {
  const uid = actor(res);
  const user = res.locals.firebaseUser;
  if (!isPlatformAdmin(user) && user.merchant !== true) throw forbidden();
  return uid;
}

function validId(value: unknown) {
  if (typeof value !== 'string' || !BUSINESS_ID.test(value)) throw unavailable();
  return value;
}

function kind(raw: unknown): BusinessType {
  if (raw !== 'shop' && raw !== 'food') throw new InvalidBusiness('Business type / ব্যবসার ধরন');
  return raw;
}

function pricingFor(data: FirebaseFirestore.DocumentData | undefined, type: BusinessType): Pricing {
  return data?.[type] || UNCONFIGURED_PRICING;
}

function settingsData(value: unknown): Pricing {
  const d = businessObject(value);
  const amountPaise = d.amountPaise;
  const validityDays = d.validityDays ?? null;
  const mode = d.mode;
  const instructions = businessText(d.instructions, 'Payment instructions / পেমেন্ট নির্দেশনা', 600);
  if ((typeof amountPaise !== 'number' || !Number.isInteger(amountPaise) || amountPaise < 0 || amountPaise > 10_000_000) ||
    (validityDays !== null && (typeof validityDays !== 'number' || !Number.isInteger(validityDays) || validityDays < 1 || validityDays > 3650)) ||
    (mode !== 'configured_free' && mode !== 'manual' && mode !== 'unconfigured') ||
    (mode === 'manual' ? !instructions || amountPaise < 1 || process.env.MARKETPLACE_MANUAL_PAYMENTS !== 'enabled' : amountPaise !== 0)) {
    throw new InvalidBusiness('Pricing or payment configuration / মূল্য বা পেমেন্ট সেটিংস');
  }
  return { amountPaise, mode, validityDays: typeof validityDays === 'number' ? validityDays : null, instructions: mode === 'manual' ? instructions : '' };
}

function livePricing(pricing: Pricing): Pricing {
  return pricing.mode === 'manual' && process.env.MARKETPLACE_MANUAL_PAYMENTS !== 'enabled' ? UNCONFIGURED_PRICING : pricing;
}

async function publishedDemoBusinesses(db: Firestore, type: BusinessType) {
  // Fixtures may be exercised locally or in tests, but never enter the public production directory.
  if (process.env.NODE_ENV !== 'development' && process.env.NODE_ENV !== 'test') return [];
  const root = db.collection('commerceDemos').doc('catalog');
  const settings = await root.collection('settings').doc('marketplace').get();
  if (settings.get('demoListingsEnabled') !== true) return [];
  const stores = await root.collection('stores')
    .where('module', '==', type)
    .where('isDemo', '==', true)
    .where('publicListing', '==', true)
    .where('publicationStatus', '==', 'published')
    .where('isApproved', '==', true)
    .limit(100)
    .get();
  return stores.docs.flatMap(doc => {
    const listing = projectDemoStore({ ...doc.data(), id: doc.id } as CommerceStore);
    return listing ? [listing] : [];
  });
}

export async function queryPublicBusinesses(db: Firestore, type: BusinessType, options: { query?: string; category?: string; cursor?: string; limit?: number; facets?: boolean } = {}) {
  const now = Date.now();
  const active = db.collection(listings).where('type', '==', type).where('validUntil', '>', now);
  const terms = searchWords(options.query || '').map(term => term.slice(0, 24));
  const term = [...terms].sort((a, b) => b.length - a.length)[0];
  let filtered: FirebaseFirestore.Query = active;
  if (term) filtered = filtered.where('search', 'array-contains', term);
  if (options.category) filtered = filtered.where('category', '==', options.category);
  let page = filtered.orderBy('validUntil').orderBy(FieldPath.documentId());
  if (options.cursor) {
    const [expiry, id] = options.cursor.split(':');
    if (!Number.isSafeInteger(Number(expiry)) || !BUSINESS_ID.test(id || '')) throw new InvalidBusiness('Page / পৃষ্ঠা');
    page = page.startAfter(Number(expiry), id);
  }
  const pageSize = options.limit || 24;
  const demoListingsPromise = publishedDemoBusinesses(db, type);
  const listingDataPromise = options.facets
    ? db.runTransaction(async tx => {
      const listingPage = await tx.get(page.limit(pageSize + 1));
      const total = await tx.get(active.count());
      const history = await tx.get(db.collection(signals).doc(type));
      const categoryCounts = await Promise.all(BUSINESS_CATEGORIES[type].map(async category => ({
        category, count: (await tx.get(active.where('category', '==', category).count())).data().count,
      })));
      return [listingPage, total, categoryCounts, history] as const;
    }, { readOnly: true })
    : page.limit(pageSize + 1).get().then(records => [records, null, [], null] as const);
  const [demoListings, [records, count, facets, signal]] = await Promise.all([demoListingsPromise, listingDataPromise]);
  const candidates: Array<{ id: string; validUntil: number; listing: PublicBusiness }> = records.docs.flatMap(doc => {
    const data = doc.data();
    if (typeof data.validUntil !== 'number' || data.validUntil <= Date.now()) return [];
    const search = Array.isArray(data.search) ? data.search : [];
    const { validUntil, search: _search, ...listing } = data;
    return terms.every(word => search.includes(word)) ? [{ id: doc.id, validUntil, listing: listing as PublicBusiness }] : [];
  });
  const cursor = options.cursor ? (() => {
    const [expiry, id] = options.cursor!.split(':');
    return { expiry: Number(expiry), id };
  })() : null;
  for (const demo of demoListings) {
    const { search, validUntil, ...listing } = demo;
    if ((options.category && listing.category !== options.category) || !terms.every(word => search.includes(word))) continue;
    if (cursor && (validUntil < cursor.expiry || (validUntil === cursor.expiry && demo.id <= cursor.id))) continue;
    candidates.push({ id: demo.id, validUntil, listing });
  }
  candidates.sort((a, b) => a.validUntil - b.validUntil || a.id.localeCompare(b.id));
  const results = candidates.slice(0, pageSize).map(item => item.listing);
  const totalCount = count ? count.data().count + demoListings.length : results.length;
  const demoFacetCounts = new Map<string, number>();
  for (const listing of demoListings) demoFacetCounts.set(listing.category, (demoFacetCounts.get(listing.category) ?? 0) + 1);
  return { listings: results, count: totalCount,
    launched: signal?.get('launched') === true || totalCount > 0,
    next: candidates.length > pageSize && results.length
      ? `${candidates[pageSize - 1].validUntil}:${candidates[pageSize - 1].id}` : null,
    categories: options.facets ? BUSINESS_CATEGORIES[type].filter(category =>
      facets.find(entry => entry.category === category)?.count || demoFacetCounts.get(category)) : [] };
}

router.get('/listings', route(async (req, res) => {
  const category = businessText(req.query.category, 'Category / বিভাগ', 60);
  const options = {
    category, query: businessText(req.query.q, 'Search / অনুসন্ধান', 120),
    cursor: businessText(req.query.cursor, 'Page / পৃষ্ঠা', 110), facets: req.query.facets === '1',
  };
  res.json(await queryPublicBusinesses(adminServices().db, kind(req.query.type), options));
}));

async function publicListing(id: string): Promise<PublicBusiness> {
  const snap = await adminServices().db.collection(listings).doc(id).get();
  const data = snap.data();
  if (!data || !Number.isSafeInteger(data.validUntil) || data.validUntil <= Date.now()) throw unavailable();
  const { validUntil, search, ...listing } = data;
  return listing as PublicBusiness;
}

router.get('/listings/:id', route(async (req, res) => res.json(await publicListing(validId(req.params.id)))));
router.get('/pricing', route(async (req, res) => {
  const stored = (await adminServices().db.collection(settings).doc('pricing').get()).data();
  const offer = livePricing(pricingFor(stored, kind(req.query.type)));
  res.json({ ...offer, instructions: '' });
}));

function writeEvent(db: Firestore, tx: Transaction, app: BusinessApplication, uid: string, action: string, reason: string, notify: boolean) {
  const event = db.collection(audit).doc();
  tx.create(event, { applicationId: app.id, actorUid: uid, action, reason, createdAt: FieldValue.serverTimestamp() });
  if (!notify) return;
  const messages: Record<string, [string, string]> = {
    submit: ['Application submitted', 'আবেদন জমা হয়েছে'],
    changes: ['Changes requested', 'সংশোধন চাওয়া হয়েছে'],
    approve: ['Application approved', 'আবেদন অনুমোদিত'],
    request_payment: ['Registration payment required', 'নিবন্ধনের পেমেন্ট প্রয়োজন'],
    verify_payment: ['Registration payment confirmed', 'নিবন্ধনের পেমেন্ট নিশ্চিত হয়েছে'],
    publish: ['Business listing published', 'ব্যবসার তালিকা প্রকাশিত হয়েছে'],
    suspend: ['Business listing suspended', 'ব্যবসার তালিকা স্থগিত হয়েছে'],
    reject: ['Application rejected', 'আবেদন প্রত্যাখ্যাত'],
    expire: ['Business listing expired', 'ব্যবসার তালিকার মেয়াদ শেষ হয়েছে'],
    complimentary: ['Complimentary registration approved', 'ফি ছাড়সহ নিবন্ধন অনুমোদিত'],
    revoke: ['Business listing revoked', 'ব্যবসার তালিকা প্রত্যাহার হয়েছে'],
  };
  const [title, titleBn] = messages[action];
  tx.create(db.collection('users').doc(app.ownerId).collection('notifications').doc(event.id), {
    notificationId: event.id, userId: app.ownerId, title, titleBn, message: app.details.name,
    body: app.details.name, read: false, category: 'support', type: 'merchant_status',
    link: '/merchant-dashboard', createdAt: FieldValue.serverTimestamp(),
  });
}

function synchronizeListing(db: Firestore, tx: Transaction, app: BusinessApplication) {
  const ref = db.collection(listings).doc(app.id);
  const projected = projectBusiness(app);
  const signal = db.collection(signals).doc(app.details.type);
  if (projected) {
    tx.set(ref, { ...projected, search: businessSearchIndex(projected), validUntil: projected.expiresAt ?? PERPETUAL });
    tx.set(signal, { launched: true, revision: FieldValue.serverTimestamp() }, { merge: true });
  } else {
    tx.delete(ref);
    tx.set(signal, { revision: FieldValue.serverTimestamp() }, { merge: true });
  }
}

async function fullApplication(id: string, uid: string, admin: boolean) {
  const snapshot = await adminServices().db.collection(applications).doc(id).get();
  const data = snapshot.data() as BusinessApplication | undefined;
  if (!data || (!admin && data.ownerId !== uid)) throw unavailable();
  return data;
}

router.get('/applications/:id', requireFirebaseUser, route(async (req, res) => {
  res.json(await fullApplication(validId(req.params.id), merchantActor(res), isPlatformAdmin(res.locals.firebaseUser)));
}));

async function listApplications(req: Request, res: Response, admin: boolean) {
  const uid = admin ? actor(res, true) : merchantActor(res);
  const cursor = req.query.cursor ? validId(req.query.cursor) : null;
  const { db } = adminServices();
  let query: FirebaseFirestore.Query = db.collection(applications);
  if (!admin) query = query.where('ownerId', '==', uid);
  if (admin && ['submitted', 'under_review', 'awaiting_payment', 'rejected'].includes(String(req.query.status))) {
    query = query.where('status', '==', req.query.status);
  }
  if (admin && ['published', 'suspended'].includes(String(req.query.publication))) {
    query = query.where('publication', '==', req.query.publication);
    if (req.query.publication === 'published') query = query.where('entitlementValidUntil', '>', Date.now()).orderBy('entitlementValidUntil');
  }
  query = query.orderBy(FieldPath.documentId());
  if (cursor) {
    const anchor = await db.collection(applications).doc(cursor).get();
    if (!anchor.exists || (!admin && anchor.get('ownerId') !== uid)) throw unavailable();
    query = query.startAfter(anchor);
  }
  const page = await query.limit(26).get();
  res.json({ applications: page.docs.slice(0, 25).map(doc => doc.data()), next: page.size > 25 ? page.docs[24].id : null });
}
router.get('/applications', requireFirebaseUser, route((req, res) => listApplications(req, res, false)));
router.get('/admin/applications', requireFirebaseUser, route((req, res) => listApplications(req, res, true)));

function mediaType(data: Buffer): 'image/jpeg' | 'image/png' | 'application/pdf' | null {
  if (data.length >= 4 && data.subarray(0, 3).equals(Buffer.from([255, 216, 255]))) return 'image/jpeg';
  if (data.length >= 8 && data.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) return 'image/png';
  if (data.subarray(0, 5).toString() === '%PDF-') return 'application/pdf';
  return null;
}

router.post('/media/:id', requireFirebaseUser, express.raw({ type: 'application/octet-stream', limit: '3mb' }), route(async (req, res) => {
  const uid = merchantActor(res);
  const id = validId(req.params.id);
  await enforceRateLimit(`marketplace-media:${uid}`, 30, 3_600_000);
  const existing = await adminServices().db.collection(applications).doc(id).get();
  if (existing.exists && existing.get('ownerId') !== uid && !isPlatformAdmin(res.locals.firebaseUser)) throw forbidden();
  const owner = existing.get('ownerId') || uid;
  const isMenu = req.query.kind === 'menu';
  const bytes = req.body;
  const mime = Buffer.isBuffer(bytes) && bytes.length <= 3 * 1024 * 1024 ? mediaType(bytes) : null;
  if (!mime || (!isMenu && mime === 'application/pdf')) throw new InvalidBusiness('JPG, PNG or menu PDF under 3 MB / ৩ এমবির কম ছবি বা মেনু PDF');
  let body = bytes as Buffer;
  if (mime === 'image/jpeg' || mime === 'image/png') {
    // Bound decoded dimensions before passing compressed bytes to the image decoder.
    if (mime === 'image/png') {
      if (body.length < 24 || body.readUInt32BE(16) > 2200 || body.readUInt32BE(20) > 2200) throw new InvalidBusiness('Image dimensions / ছবির মাপ');
    }
    try {
      const image = await Jimp.fromBuffer(body, { 'image/jpeg': { maxResolutionInMP: 5, maxMemoryUsageInMB: 64 } });
      image.scaleToFit({ w: 1600, h: 1600 });
      body = mime === 'image/jpeg' ? await image.getBuffer('image/jpeg', { quality: 83 }) : await image.getBuffer('image/png');
    } catch {
      throw new InvalidBusiness('Readable JPG or PNG photo / পড়া যায় এমন ছবি');
    }
  }
  if (body.length > 3 * 1024 * 1024) throw new InvalidBusiness('Media under 3 MB / ৩ এমবির কম ফাইল');
  const mediaId = randomBytes(16).toString('hex');
  await mediaFile(id, mediaId).save(body, {
    resumable: false, preconditionOpts: { ifGenerationMatch: 0 },
    metadata: { contentType: mime, cacheControl: 'private, no-store', metadata: { owner, kind: isMenu ? 'menu' : 'photo' } },
  });
  res.status(201).json({ id: mediaId });
}));

async function sendMedia(res: Response, id: string, media: string) {
  const file = mediaFile(id, media);
  const [meta] = await file.getMetadata();
  res.type(meta.contentType || 'application/octet-stream');
  if (meta.contentType === 'application/pdf') res.attachment('menu.pdf').type('application/pdf');
  res.setHeader('Content-Security-Policy', "default-src 'none'; sandbox");
  const [data] = await file.download();
  res.send(data);
}

router.get('/listings/:id/media/:media', route(async (req, res) => {
  const id = validId(req.params.id);
  const media = String(req.params.media);
  const listing = await publicListing(id);
  if (!MEDIA_ID.test(media) || (!listing.photos.includes(media) && listing.menu !== media)) throw unavailable();
  await sendMedia(res, id, media);
}));
router.get('/media/:id/:media', requireFirebaseUser, route(async (req, res) => {
  const uid = merchantActor(res);
  const id = validId(req.params.id);
  const media = String(req.params.media);
  if (!MEDIA_ID.test(media)) throw unavailable();
  const [meta] = await mediaFile(id, media).getMetadata();
  if (meta.metadata?.owner !== uid && !isPlatformAdmin(res.locals.firebaseUser)) throw unavailable();
  await sendMedia(res, id, media);
}));

router.put('/applications/:id', requireFirebaseUser, route(async (req, res) => {
  const uid = merchantActor(res);
  const id = validId(req.params.id);
  const { db, auth } = adminServices();
  const ref = db.collection(applications).doc(id);
  const raw = businessObject(req.body);
  const previousSnapshot = await ref.get();
  const previous = previousSnapshot.data() as BusinessApplication | undefined;
  const initialAdmin = !previous && typeof raw.ownerId === 'string';
  const admin = isPlatformAdmin(res.locals.firebaseUser);
  if ((initialAdmin && !admin) || (previous && previous.ownerId !== uid && !admin)) throw forbidden();
  const ownerId = previous?.ownerId || (initialAdmin ? businessText(raw.ownerId, 'Owner UID / মালিকের UID', 128, true) : uid);
  if (initialAdmin) {
    try { if ((await auth.getUser(ownerId)).disabled) throw forbidden(); } catch { throw new InvalidBusiness('Existing owner UID / বিদ্যমান মালিকের UID'); }
  }
  if (raw.authorized !== true || raw.termsVersion !== TERMS_VERSION) throw new InvalidBusiness('Authorization and terms / অনুমতি ও শর্তাবলি');
  const details = normalizeBusiness(raw.details);
  const reason = initialAdmin ? businessText(raw.authorization, 'Owner authorization evidence / মালিকের অনুমতির প্রমাণ', 500, true) : '';
  const fingerprint = createHash('sha256').update(JSON.stringify(details)).digest('hex');
  if (previous && previous.status !== 'changes_requested' && fingerprint === previousSnapshot.get('fingerprint')) return res.json(previous);
  await enforceRateLimit(`marketplace-submit:${uid}`, 15, 3_600_000);
  for (const [media, mediaKind] of [...details.photos.map(photo => [photo, 'photo']), ...(details.menu ? [[details.menu, 'menu']] : [])]) {
    const [meta] = await mediaFile(id, media).getMetadata().catch(() => { throw new InvalidBusiness('Upload the selected media again / নির্বাচিত ফাইল আবার আপলোড করুন'); });
    if (meta.metadata?.owner !== ownerId && !(initialAdmin && meta.metadata?.owner === uid) || meta.metadata?.kind !== mediaKind) throw forbidden();
  }

  const result = await db.runTransaction(async tx => {
    const existing = await tx.get(ref);
    const pricing = await tx.get(db.collection(settings).doc('pricing'));
    const old = existing.data() as BusinessApplication | undefined;
    if (old && old.ownerId !== ownerId) throw forbidden();
    if (old && old.status !== 'changes_requested' && existing.get('fingerprint') === fingerprint) return old;
    if (old && (['revoked', 'suspended'].includes(old.publication) || old.details.type !== details.type ||
      (!['changes_requested', 'approved', 'rejected'].includes(old.status)))) throw conflict();
    const application: BusinessApplication = {
      id, ownerId, details, source: old?.source || (initialAdmin ? 'authorized_admin' : 'owner_registration'),
      status: 'submitted', publication: 'unpublished', verified: false, termsVersion: TERMS_VERSION,
      pricing: old?.entitlement ? old.pricing : livePricing(pricingFor(pricing.data(), details.type)),
      payment: old?.entitlement ? old.payment : { status: 'none' }, entitlement: old?.entitlement || null,
    };
    tx.set(ref, { ...application, fingerprint, createdAt: existing.get('createdAt') || FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp() });
    synchronizeListing(db, tx, application);
    writeEvent(db, tx, application, uid, 'submit', reason, true);
    return application;
  });
  res.json(result);
}));

function expiry(pricing: Pricing) {
  return pricing.validityDays ? Date.now() + pricing.validityDays * 86_400_000 : null;
}

const adminActions = ['review', 'changes', 'reject', 'approve', 'complimentary', 'verify_payment', 'publish', 'unpublish', 'suspend', 'reinstate', 'revoke', 'cancel_payment'];
const ownerActions = ['payment_reference', 'pause', 'request_removal', 'request_correction'];

router.post('/applications/:id/action', requireFirebaseUser, route(async (req, res) => {
  const uid = merchantActor(res);
  const id = validId(req.params.id);
  const raw = businessObject(req.body);
  const action = businessText(raw.action, 'Action / কাজ', 40, true);
  if ('amountPaise' in raw || 'currency' in raw || 'entitlement' in raw) {
    throw new InvalidBusiness('Server-controlled payment terms / পেমেন্টের শর্ত সার্ভার নির্ধারণ করে');
  }
  const isAdminAction = adminActions.includes(action);
  if (isAdminAction && !isPlatformAdmin(res.locals.firebaseUser)) throw forbidden();
  if (!isAdminAction && !ownerActions.includes(action)) throw conflict();
  const reason = businessText(raw.reason, 'Reason or reference / কারণ বা রেফারেন্স', 600,
    !['review', 'publish', 'unpublish', 'pause'].includes(action));
  await enforceRateLimit(`marketplace-action:${uid}`, 100, 3_600_000);
  const { db } = adminServices();
  const ref = db.collection(applications).doc(id);
  const reference = `MYJPG-${randomBytes(10).toString('hex').toUpperCase()}`;
  const result = await db.runTransaction(async tx => {
    const snapshot = await tx.get(ref);
    const old = snapshot.data() as BusinessApplication | undefined;
    if (!old || (!isAdminAction && old.ownerId !== uid)) throw unavailable();
    const app = { ...old };
    let event = action;
    const reviewable = ['submitted', 'under_review', 'changes_requested'].includes(app.status);
    if (app.publication === 'revoked') throw conflict();
    if (action === 'review' && reviewable) {
      app.status = 'under_review';
    } else if ((action === 'changes' || action === 'reject') && reviewable) {
      app.status = action === 'changes' ? 'changes_requested' : 'rejected';
      app.review = reason;
    } else if ((action === 'approve' || action === 'complimentary') && (reviewable || app.status === 'awaiting_payment' && action === 'complimentary')) {
      app.verified = true;
      app.review = reason;
      if (action === 'complimentary') {
        if (app.payment.status === 'verified') throw conflict();
        app.payment = { ...app.payment, status: 'waived' };
        app.entitlement = { kind: 'complimentary', reason, expiresAt: expiry(app.pricing) };
        app.status = 'approved';
      } else if (app.entitlement && (app.entitlement.expiresAt === null || app.entitlement.expiresAt > Date.now())) {
        app.status = 'approved';
      } else if (app.pricing.mode === 'configured_free') {
        app.entitlement = { kind: 'free', expiresAt: expiry(app.pricing) };
        app.status = 'approved';
      } else if (app.pricing.mode === 'manual' && process.env.MARKETPLACE_MANUAL_PAYMENTS === 'enabled') {
        app.payment = { status: 'due', reference };
        app.entitlement = null;
        app.status = 'awaiting_payment';
        event = 'request_payment';
      } else {
        throw new MarketplaceError(409, 'Configure pricing and resubmit, or record a fee waiver / মূল্য নির্ধারণ করে আবার জমা দিন বা ফি ছাড় দিন');
      }
    } else if (action === 'payment_reference' && app.status === 'awaiting_payment' && app.verified && app.payment.reference &&
      ['due', 'reported'].includes(app.payment.status) && process.env.MARKETPLACE_MANUAL_PAYMENTS === 'enabled') {
      const transaction = reason.toUpperCase().replace(/[\s-]/g, '');
      if (!/^[A-Z0-9]{6,40}$/.test(transaction)) throw new InvalidBusiness('Transaction reference / লেনদেনের নম্বর');
      if (app.payment.status === 'reported' && app.payment.transaction === transaction) return old;
      app.payment = { ...app.payment, status: 'reported', transaction };
    } else if (action === 'verify_payment' && app.verified && app.payment.status === 'verified') {
      return old;
    } else if (action === 'verify_payment' && app.status === 'awaiting_payment' && app.verified && app.payment.status === 'reported' &&
      app.payment.reference && app.payment.transaction && app.pricing.mode === 'manual' && process.env.MARKETPLACE_MANUAL_PAYMENTS === 'enabled') {
      if (raw.receiptConfirmed !== true) throw new InvalidBusiness('Confirm actual receipt / টাকা পাওয়া নিশ্চিত করুন');
      const unique = db.collection('merchantPaymentReferences').doc(createHash('sha256').update(app.payment.transaction).digest('hex'));
      if ((await tx.get(unique)).exists) throw new MarketplaceError(409, 'Transaction reference already verified / নম্বরটি আগেই যাচাই করা হয়েছে');
      tx.create(unique, { applicationId: id, paymentReference: app.payment.reference, amountPaise: app.pricing.amountPaise,
        currency: 'INR', verifiedBy: uid, verifiedAt: FieldValue.serverTimestamp() });
      app.payment = { ...app.payment, status: 'verified', receipt: app.payment.reference };
      app.entitlement = { kind: 'paid', expiresAt: expiry(app.pricing) };
      app.status = 'approved';
    } else if (action === 'cancel_payment' && ['due', 'reported', 'verified'].includes(app.payment.status)) {
      app.payment = { ...app.payment, status: 'cancelled' };
      app.entitlement = null;
      app.status = 'changes_requested';
      app.publication = 'unpublished';
      app.review = reason;
    } else if (action === 'publish' && app.publication === 'published' && eligibleBusiness(app)) {
      return old;
    } else if (action === 'publish' && app.publication !== 'suspended' && !app.removalRequested) {
      app.publication = 'published';
      if (!eligibleBusiness(app)) throw conflict();
      app.expiryNotified = false;
    } else if (action === 'suspend' || action === 'revoke') {
      app.publication = action === 'suspend' ? 'suspended' : 'revoked';
      app.review = reason;
    } else if (action === 'reinstate' && app.publication === 'suspended') {
      app.publication = 'unpublished';
      app.review = reason;
    } else if (action === 'unpublish' && app.publication === 'published') {
      app.publication = 'unpublished';
    } else if (action === 'pause' && app.publication === 'published') {
      app.publication = 'paused';
    } else if (action === 'request_removal' && !app.removalRequested) {
      app.removalRequested = true;
      if (app.publication === 'published') app.publication = 'paused';
    } else if (action === 'request_correction') {
      if (app.publication === 'suspended' || app.status === 'awaiting_payment') throw conflict();
      app.status = 'changes_requested';
      app.publication = 'unpublished';
      app.review = reason;
    } else {
      throw conflict();
    }

    const entitlementValidUntil = app.entitlement ? app.entitlement.expiresAt ?? PERPETUAL : 0;
    tx.update(ref, { ...app, entitlementValidUntil, updatedAt: FieldValue.serverTimestamp() });
    synchronizeListing(db, tx, app);
    writeEvent(db, tx, app, uid, event, reason, ['changes', 'reject', 'approve', 'request_payment', 'verify_payment', 'publish', 'suspend', 'revoke', 'complimentary'].includes(event));
    return app;
  });
  res.json(result);
}));

router.get('/admin/settings', requireFirebaseUser, route(async (_req, res) => {
  actor(res, true);
  const snap = await adminServices().db.collection(settings).doc('pricing').get();
  res.json({ shop: pricingFor(snap.data(), 'shop'), food: pricingFor(snap.data(), 'food'),
    manualEnabled: process.env.MARKETPLACE_MANUAL_PAYMENTS === 'enabled' });
}));

router.put('/admin/settings/:type', requireFirebaseUser, route(async (req, res) => {
  const uid = actor(res, true);
  const type = kind(req.params.type);
  const pricing = settingsData(req.body);
  await enforceRateLimit(`marketplace-pricing:${uid}`, 15, 3_600_000);
  const { db } = adminServices();
  const batch = db.batch();
  batch.set(db.collection(settings).doc('pricing'), { [type]: pricing, updatedAt: FieldValue.serverTimestamp() }, { merge: true });
  batch.create(db.collection(audit).doc(), { action: 'pricing', businessType: type, actorUid: uid,
    pricing: { ...pricing, instructions: '' }, createdAt: FieldValue.serverTimestamp() });
  await batch.commit();
  res.json(pricing);
}));

router.get('/admin/audit', requireFirebaseUser, route(async (req, res) => {
  actor(res, true);
  const id = validId(req.query.id);
  const records = await adminServices().db.collection(audit).where('applicationId', '==', id).orderBy('createdAt', 'desc').limit(30).get();
  res.json(records.docs.map(doc => ({ id: doc.id, ...doc.data() })));
}));

router.post('/leads', requireFirebaseUser, route(async (req, res) => {
  const uid = actor(res);
  const { db } = adminServices();
  const data = businessObject(req.body);
  const listingId = typeof data.listingId === 'string' ? validId(data.listingId) : null;
  const type = listingId ? (await publicListing(listingId)).type : kind(data.type);
  const name = businessText(data.name, 'Business name / ব্যবসার নাম', 100, !listingId);
  const message = businessText(data.message, 'Details / বিবরণ', 600, true);
  await enforceRateLimit(`marketplace-leads:${uid}`, 8, 3_600_000);
  await db.collection(leads).add({ uid, type, listingId, name, message, createdAt: FieldValue.serverTimestamp() });
  res.status(201).json({ received: true });
}));

router.get('/admin/leads', requireFirebaseUser, route(async (req, res) => {
  actor(res, true);
  const ref = adminServices().db.collection(leads);
  let query = ref.orderBy('createdAt', 'desc');
  if (req.query.cursor) {
    const anchor = await ref.doc(validId(req.query.cursor)).get();
    if (!anchor.exists) throw unavailable();
    query = query.startAfter(anchor);
  }
  const page = await query.limit(26).get();
  res.json({ leads: page.docs.slice(0, 25).map(doc => ({ id: doc.id, ...doc.data() })), next: page.size > 25 ? page.docs[24].id : null });
}));

export async function expireBusinessListings(db = adminServices().db) {
  const expired = await db.collection(applications).where('publication', '==', 'published')
    .where('entitlementValidUntil', '<=', Date.now()).limit(200).get();
  await Promise.all(expired.docs.map(snapshot => db.runTransaction(async tx => {
    const fresh = await tx.get(snapshot.ref);
    const app = fresh.data() as BusinessApplication | undefined;
    if (!app || app.publication !== 'published' || app.entitlement?.expiresAt == null || app.entitlement.expiresAt > Date.now()) return;
    app.publication = 'expired';
    tx.update(snapshot.ref, { publication: app.publication, expiryNotified: true, updatedAt: FieldValue.serverTimestamp() });
    synchronizeListing(db, tx, app);
    writeEvent(db, tx, app, 'system', 'expire', '', true);
  })));
}

export { router as marketplaceRouter };
