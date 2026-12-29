import { Router, type Request } from 'express';
import { createHash, createHmac, randomBytes, randomInt, timingSafeEqual } from 'node:crypto';
import { FieldPath, FieldValue, type DocumentReference, type Transaction } from 'firebase-admin/firestore';
import { adminServices } from './firebaseAdmin';
import { requireFirebaseUser } from './phoneAuth';
import { CommerceError, commerceAccessRouter, commerceRoute, demoData, isDemoMarketplaceEnabled, requireCommerceAdmin, requireDemo } from './commerceAccess';
import { DEMO_PRODUCTS, DEMO_STORES, DEMO_PARTNER_PROFILE } from './commerceDemoData';
import { calculateBill, EARNINGS_CLEARANCE_MS, stripUndefinedDeep } from '../src/utils/commercePricing';
import { DEFAULT_PRICING_CONFIG, type CartItem, type CommerceProduct, type CommerceStore,
  type DeliveryOpportunity, type OrderRecord, type OrderStatus, type PartnerProfile, type SelectedCustomization } from '../src/types/commerce';
import { resolveMarketplaceConfig } from './marketplaceConfig';
import { pageOrderedRecords } from '../src/services/catalogPagination';

type Order = OrderRecord & {
  pickupPin?: string; pickupPinAttempts: number; paymentCreationAt?: number;
};
type Job = DeliveryOpportunity & { applicants: string[] };
type Root = ReturnType<typeof demoData>;

export const commerceRouter = Router();
commerceRouter.use((_req, res, next) => { res.set('Cache-Control', 'no-store'); next(); });
commerceRouter.use(commerceAccessRouter);

export function commerceId(value: unknown): string {
  if (typeof value !== 'string' || !/^[\w-]{1,100}$/.test(value)) throw new CommerceError(400, 'Invalid record identifier.');
  return value;
}

function isPublicDemoStore(store: CommerceStore | undefined): store is CommerceStore {
  return store?.isDemo === true && store.isApproved === true && store.publicListing === true &&
    store.publicationStatus === 'published';
}

commerceRouter.get('/stores', commerceRoute(async (req, res) => {
  const root = demoData();
  if (!await isDemoMarketplaceEnabled(root)) return res.json({ stores: [] });
  const requestedModule = typeof req.query.module === 'string' ? req.query.module : undefined;
  if (requestedModule && requestedModule !== 'shop' && requestedModule !== 'food') {
    throw new CommerceError(400, 'Choose a supported marketplace category.');
  }
  const snapshot = await root.collection('stores')
    .where('isDemo', '==', true).where('publicListing', '==', true).get();
  const stores = snapshot.docs.map(doc => ({ ...doc.data(), id: doc.id } as CommerceStore))
    .filter(store => isPublicDemoStore(store) && (!requestedModule || store.module === requestedModule))
    .sort((a, b) => a.module.localeCompare(b.module) || a.name.localeCompare(b.name));
  return res.json({ stores });
}));

commerceRouter.get('/stores/:storeId', commerceRoute(async (req, res) => {
  const root = demoData();
  if (!await isDemoMarketplaceEnabled(root)) throw new CommerceError(404, 'Demo store not found.');
  const storeId = commerceId(req.params.storeId);
  const snapshot = await root.collection('stores').doc(storeId).get();
  const store = snapshot.exists ? { ...snapshot.data(), id: snapshot.id } as CommerceStore : undefined;
  if (!isPublicDemoStore(store)) throw new CommerceError(404, 'Demo store not found.');
  return res.json({ store });
}));

commerceRouter.get('/stores/:storeId/products', commerceRoute(async (req, res) => {
  const root = demoData();
  if (!await isDemoMarketplaceEnabled(root)) throw new CommerceError(404, 'Demo store not found.');
  const storeId = commerceId(req.params.storeId);
  const storeSnapshot = await root.collection('stores').doc(storeId).get();
  const store = storeSnapshot.exists ? { ...storeSnapshot.data(), id: storeSnapshot.id } as CommerceStore : undefined;
  if (!isPublicDemoStore(store)) throw new CommerceError(404, 'Demo store not found.');
  const requestedLimit = Number(req.query.limit ?? 100);
  if (!Number.isSafeInteger(requestedLimit) || requestedLimit < 1 || requestedLimit > 100) {
    throw new CommerceError(400, 'Product page limit must be from 1 to 100.');
  }
  const cursor = typeof req.query.cursor === 'string' ? commerceId(req.query.cursor) : undefined;
  let query = root.collection('products').where('storeId', '==', storeId)
    .where('isDemo', '==', true).where('publicListing', '==', true)
    .orderBy(FieldPath.documentId());
  if (cursor) query = query.startAfter(cursor);
  const snapshot = await query.limit(requestedLimit + 1).get();
  const page = pageOrderedRecords(snapshot.docs, requestedLimit);
  const pageDocs = page.items;
  const products = pageDocs.map(doc => ({ ...doc.data(), id: doc.id } as CommerceProduct))
    .sort((a, b) => a.shelfId.localeCompare(b.shelfId) || a.shelfSlot - b.shelfSlot);
  return res.json({ products, nextCursor: page.nextCursor });
}));

export function notify(tx: Transaction, root: Root, uid: string) {
  tx.set(root.collection('signals').doc(uid), { revision: FieldValue.serverTimestamp() });
}

export function notifyMerchant(tx: Transaction, root: Root) {
  notify(tx, root, 'merchant');
}

function notifyJobs(tx: Transaction, root: Root) {
  tx.set(root.collection('signals').doc('jobs'), { revision: FieldValue.serverTimestamp() });
}

function viewOrder(order: Order, viewer: string, admin = false): OrderRecord {
  const { pickupPin, pickupPinHash, deliveryPinHash, pickupPinAttempts, deliveryPin, paymentCreationAt, ...safe } = order;
  return {
    ...safe,
    ...(viewer === order.userId && order.status === 'out_for_delivery' ? { deliveryPin } : {}),
    ...(admin && ['partner_assigned', 'partner_arrived_at_shop'].includes(order.status) ? { pickupPin } : {}),
  } as OrderRecord;
}

const pin = () => String(randomInt(100000, 1000000));
function pinHash(orderId: string, kind: string, code: string) {
  const secret = process.env.COMMERCE_PIN_SECRET;
  if (!secret || secret.length < 32) throw new CommerceError(503, 'Commerce PIN security is not configured.');
  return createHmac('sha256', secret).update(`${orderId}:${kind}:${code}`).digest('hex');
}
function verifySignature(expected: string, received: unknown) {
  return typeof received === 'string' && /^[a-f0-9]{64}$/.test(received) &&
    timingSafeEqual(Buffer.from(expected, 'hex'), Buffer.from(received, 'hex'));
}

function verifiedChoices(product: CommerceProduct, raw: unknown): SelectedCustomization[] {
  const choices = Array.isArray(raw) ? raw : [];
  const groups = product.customizations || [];
  if (choices.some(choice => !choice || !groups.some(group => group.id === choice.groupId)) ||
      new Set(choices.map(choice => choice.groupId)).size !== choices.length) {
    throw new CommerceError(400, `Invalid options for ${product.name}.`);
  }
  return groups.flatMap((group): SelectedCustomization[] => {
    const choice = choices.find(item => item.groupId === group.id);
    if (!choice && !group.required) return [];
    if (group.type === 'text') {
      const text = typeof choice?.textValue === 'string' ? choice.textValue.trim() : '';
      if (!text || text.length > (group.maxLength ?? 32)) throw new CommerceError(400, 'Enter a valid cake message.');
      return [{ groupId: group.id, label: group.label, textValue: text, priceDeltaPaise: 0 }];
    }
    const option = group.options?.find(item => item.id === choice?.optionId);
    if (!option) throw new CommerceError(400, `Choose ${group.label.toLowerCase()} for ${product.name}.`);
    return [{ groupId: group.id, optionId: option.id, label: option.label, priceDeltaPaise: option.priceDeltaPaise }];
  });
}

async function priceCart(root: Root, tx: Transaction, body: Record<string, any>) {
  const storeId = commerceId(body.storeId);
  if (!Array.isArray(body.items) || body.items.length < 1 || body.items.length > 40) throw new CommerceError(400, 'Add products to your cart.');
  const ids = [...new Set(body.items.map(item => commerceId(item?.productId)))];
  const docs = await tx.getAll(root.collection('stores').doc(storeId),
    ...ids.map(id => root.collection('products').doc(id)), root.collection('settings').doc('marketplace'));
  const storeDoc = docs[0];
  const settingsDoc = docs.at(-1);
  const productDocs = docs.slice(1, -1);
  const store = storeDoc.data() as CommerceStore | undefined;
  if (!store?.isDemo || !store.isApproved || !store.isOpen || !store.deliveryEnabled) {
    throw new CommerceError(409, 'This test store is closed for orders.');
  }
  const marketplaceConfig = resolveMarketplaceConfig(settingsDoc?.data(), paymentConfigured());
  if (!marketplaceConfig.demoOrderingAvailable) throw new CommerceError(503, 'Demo ordering is unavailable right now.');
  const products = new Map(productDocs.map(doc => [doc.id, doc.data() as CommerceProduct | undefined]));
  const counts = new Map<string, number>();
  const items: CartItem[] = body.items.map(raw => {
    const product = products.get(raw.productId);
    if (!product?.isDemo || product.storeId !== storeId || !product.available || product.isRegulated || product.requiresPrescription) {
      throw new CommerceError(409, 'An item is unavailable.');
    }
    const quantity = raw.quantity;
    if (!Number.isSafeInteger(quantity) || quantity < 1) throw new CommerceError(400, 'Invalid quantity.');
    const total = (counts.get(product.id) ?? 0) + quantity;
    if (total > Math.min(product.stock, product.maxQtyPerOrder)) throw new CommerceError(409, `Check the available quantity for ${product.name}.`);
    counts.set(product.id, total);
    const choices = verifiedChoices(product, raw.customizations);
    return { productId: product.id, storeId, name: product.name, nameBengali: product.nameBengali,
      brand: product.brand, photoUrl: product.photoUrl,
      weightOrUnit: product.weightOrUnit, unitPricePaise: product.pricePaise + choices.reduce((sum, c) => sum + c.priceDeltaPaise, 0),
      gstRateBps: product.gstRateBps, taxInclusive: product.taxInclusive, quantity, stock: product.stock,
      maxQtyPerOrder: product.maxQtyPerOrder, primaryColor: product.primaryColor, accentColor: product.accentColor,
      packagingType: product.packagingType, customizations: choices, customizationKey: JSON.stringify(choices) };
  });
  const coupon = typeof body.coupon === 'string' ? body.coupon.trim().toUpperCase() : '';
  if (coupon && coupon !== 'MYJPG20') throw new CommerceError(400, 'That test coupon is invalid.');
  const bill = calculateBill(items, { ...DEFAULT_PRICING_CONFIG, ...marketplaceConfig.pricing,
    freeDeliveryThresholdPaise: store.freeDeliveryThresholdPaise ?? marketplaceConfig.pricing.freeDeliveryThresholdPaise,
    discountPaise: coupon ? 2000 : 0 });
  return { store, items, bill, counts, products };
}

commerceRouter.post('/pricing/quote', requireFirebaseUser, commerceRoute(async (req, res) => {
  const { root } = await requireDemo(res);
  const { bill, store } = await root.firestore.runTransaction(tx => priceCart(root, tx, req.body || {}), { readOnly: true });
  return res.json({ bill, eta: store.estimatedDeliveryMinutes, onlinePayment: paymentConfigured() });
}));

commerceRouter.post('/orders', requireFirebaseUser, commerceRoute(async (req, res) => {
  const { root, uid, role } = await requireDemo(res);
  if (role === 'partner') throw new CommerceError(403, 'Use an authorized customer account to place orders.');
  const body = req.body || {};
  const method = body.paymentMethod;
  if (method !== 'cod' && method !== 'pay_now') throw new CommerceError(400, 'Choose a payment method.');
  if (method === 'pay_now' && !paymentConfigured()) throw new CommerceError(503, 'Razorpay Test Mode is unavailable. Select Cash on Delivery.');
  const fullAddress = typeof body.deliveryAddress?.fullAddress === 'string' ? body.deliveryAddress.fullAddress.trim() : '';
  if (fullAddress.length < 8 || fullAddress.length > 300) throw new CommerceError(400, 'Enter a delivery address between 8 and 300 characters.');
  const key = commerceId(body.idempotencyKey);
  const orderId = 'ord_' + createHash('sha256').update(JSON.stringify([uid, key])).digest('hex').slice(0, 32);
  const ref = root.collection('orders').doc(orderId);
  const order = await root.firestore.runTransaction(async tx => {
    const existing = (await tx.get(ref)).data() as Order | undefined;
    if (existing) {
      if (existing.paymentMethod !== method) throw new CommerceError(409, 'Resume the original payment method for this order.');
      return existing;
    }
    const { store, items, bill, counts, products } = await priceCart(root, tx, body);
    if (body.expectedTotalPaise !== undefined && body.expectedTotalPaise !== bill.totalPayablePaise) {
      throw new CommerceError(409, 'The order total changed. Review your cart and try again.');
    }
    const now = new Date().toISOString();
    const pickupPin = pin();
    let deliveryPin = pin();
    while (deliveryPin === pickupPin) deliveryPin = pin();
    const order: Order = {
      id: orderId, orderNumber: `JPG-${randomBytes(5).toString('hex').toUpperCase()}`, userId: uid,
      storeId: store.id, storeName: store.name, storeLocality: store.locality, storeCoordinates: store.coordinates,
      deliveryAddress: { label: 'Delivery', fullAddress, locality: String(body.deliveryAddress.locality || '').slice(0, 80),
        ...(typeof body.deliveryAddress.lat === 'number' && Math.abs(body.deliveryAddress.lat) <= 90 &&
            typeof body.deliveryAddress.lng === 'number' && Math.abs(body.deliveryAddress.lng) <= 180
          ? { lat: body.deliveryAddress.lat, lng: body.deliveryAddress.lng } : {}) },
      items, bill, paymentMethod: method, paymentStatus: method === 'cod' ? 'cod_pending' : 'pending',
      status: 'order_placed', statusHistory: [{ status: 'order_placed', at: now }], isDemo: true,
      pickupPin, pickupPinHash: pinHash(orderId, 'pickup', pickupPin), pickupPinAttempts: 0,
      deliveryPin, deliveryPinHash: pinHash(orderId, 'delivery', deliveryPin), deliveryPinAttempts: 0,
      createdAt: now, updatedAt: now,
    };
    for (const [id, quantity] of counts) {
      tx.update(root.collection('products').doc(id), { stock: products.get(id)!.stock - quantity, updatedAt: now });
    }
    tx.create(ref, stripUndefinedDeep(order));
    notify(tx, root, uid);
    notifyMerchant(tx, root);
    return order;
  });
  return res.json({ order: viewOrder(order, uid) });
}));

commerceRouter.get('/orders', requireFirebaseUser, commerceRoute(async (_req, res) => {
  const { root, uid } = await requireDemo(res);
  const snapshot = await root.collection('orders').where('userId', '==', uid).limit(50).get();
  const orders = snapshot.docs
    .map(doc => doc.data() as Order)
    .filter(order => order.isDemo === true && order.userId === uid)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .map(order => viewOrder(order, uid));
  res.setHeader('Cache-Control', 'no-store');
  return res.json({ orders });
}));

commerceRouter.get('/history/preferences', requireFirebaseUser, commerceRoute(async (_req, res) => {
  const { root, uid } = await requireDemo(res);
  const snapshot = await root.collection('orders').where('userId', '==', uid).get();
  const stores: Record<string, number> = {};
  for (const order of snapshot.docs) {
    if (order.get('status') !== 'delivered' && order.get('paymentStatus') !== 'paid') continue;
    const storeId = order.get('storeId');
    if (typeof storeId === 'string') stores[storeId] = (stores[storeId] ?? 0) + 1;
  }
  return res.json({ stores });
}));

commerceRouter.get('/orders/:orderId/tracking', requireFirebaseUser, commerceRoute(async (req, res) => {
  const { root, uid, role } = await requireDemo(res);
  const order = (await root.collection('orders').doc(commerceId(req.params.orderId)).get()).data() as Order | undefined;
  if (!order?.isDemo || (role !== 'admin' && order.userId !== uid && order.assignedPartner?.partnerId !== uid)) {
    throw new CommerceError(404, 'Order not found.');
  }
  return res.json({ order: viewOrder(order, uid, role === 'admin' && order.userId !== uid) });
}));

function advance(order: Order, status: OrderStatus, now: string) {
  order.status = status;
  order.updatedAt = now;
  order.statusHistory.push({ status, at: now });
}

commerceRouter.post('/orders/:orderId/transition', requireFirebaseUser, commerceRoute(async (req, res) => {
  const { root, uid, role } = await requireDemo(res);
  const orderRef = root.collection('orders').doc(commerceId(req.params.orderId));
  const jobRef = root.collection('jobs').doc(orderRef.id);
  const body = req.body || {};
  const now = new Date().toISOString();
  const result = await root.firestore.runTransaction(async tx => {
    const order = (await tx.get(orderRef)).data() as Order | undefined;
    if (!order?.isDemo) throw new CommerceError(404, 'Order not found.');
    const assigned = role === 'partner' && order.assignedPartner?.partnerId === uid;
    const admin = role === 'admin';
    if (!admin && !assigned) throw new CommerceError(403, 'This action requires the test merchant or assigned rider.');
    const status = body.status as OrderStatus;
    if (status === 'merchant_accepted' && admin && order.status === 'order_placed' &&
        ['paid', 'cod_pending'].includes(order.paymentStatus)) {
      const { storeCoordinates, deliveryAddress } = order;
      const distance = deliveryAddress.lat === undefined || deliveryAddress.lng === undefined ? 2 :
        Math.hypot((storeCoordinates.lat - deliveryAddress.lat) * 111, (storeCoordinates.lng - deliveryAddress.lng) * 99);
      const job: Job = { id: order.id, orderId: order.id, storeId: order.storeId, storeName: order.storeName,
        pickupLocality: order.storeLocality, pickupDistanceKm: 0, deliveryDistanceKm: Math.round(distance * 10) / 10,
        estimatedPayoutPaise: order.bill.partnerPayoutPaise, expiresAt: new Date(Date.now() + 30 * 60_000).toISOString(),
        applicants: [], status: 'open', isDemo: true };
      const riders = await tx.get(root.collection('partner_profiles').where('availableForWork', '==', true).limit(50));
      for (const rider of riders.docs) {
        if (rider.get('isDemo') !== true || rider.get('approvalStatus') !== 'verified' ||
            rider.id === order.userId || rider.get('locality') !== order.storeLocality) continue;
        tx.create(root.firestore.collection('users').doc(rider.id).collection('notifications').doc(`demo_delivery_${order.id}`), {
          notificationId: `demo_delivery_${order.id}`, userId: rider.id, isDemo: true, read: false,
          title: 'New test delivery', titleBn: 'নতুন পরীক্ষামূলক ডেলিভারি',
          message: order.storeName, body: order.storeName, category: 'support', type: 'commerce_demo_delivery',
          link: '/earn-dashboard', createdAt: FieldValue.serverTimestamp(),
        });
      }
      advance(order, 'merchant_accepted', now);
      advance(order, 'searching_for_partner', now);
      tx.create(jobRef, job);
    } else if (status === 'partner_assigned' && admin && order.status === 'searching_for_partner') {
      const partnerId = commerceId(body.partnerId);
      const [jobDoc, partnerDoc] = await tx.getAll(jobRef, root.collection('partner_profiles').doc(partnerId));
      const job = jobDoc.data() as Job | undefined;
      const partner = partnerDoc.data() as PartnerProfile | undefined;
      if (!job?.applicants.includes(partnerId) || Date.parse(job.expiresAt) <= Date.now() ||
          partner?.approvalStatus !== 'verified' || !partner.availableForWork || order.userId === partnerId) {
        throw new CommerceError(409, 'Choose an available test rider who requested this job.');
      }
      order.assignedPartner = { partnerId, name: partner.fullName, vehicleType: partner.vehicleType || 'bicycle' };
      tx.update(jobRef, { status: 'assigned' });
      advance(order, status, now);
    } else if (status === 'partner_arrived_at_shop' && assigned && order.status === 'partner_assigned') {
      advance(order, status, now);
    } else if (status === 'out_for_delivery' && assigned && order.status === 'pickup_verified') {
      advance(order, status, now);
    } else if (assigned && ((status === 'pickup_verified' && order.status === 'partner_arrived_at_shop') ||
        (status === 'delivered' && order.status === 'out_for_delivery'))) {
      const pickup = status === 'pickup_verified';
      const attempts = pickup ? 'pickupPinAttempts' : 'deliveryPinAttempts';
      if (order[attempts] >= 5) throw new CommerceError(429, 'PIN attempts exhausted. Contact the test administrator.');
      const expected = pickup ? order.pickupPinHash : order.deliveryPinHash;
      if (!/^\d{6}$/.test(String(body.pin)) || !verifySignature(expected!, pinHash(order.id, pickup ? 'pickup' : 'delivery', String(body.pin)))) {
        tx.update(orderRef, { [attempts]: FieldValue.increment(1) });
        return { invalidPin: true };
      }
      if (!pickup) {
        advance(order, 'delivery_verification', now);
        tx.create(root.collection('earnings_ledger').doc(order.id), {
          id: order.id, orderId: order.id, partnerId: uid, label: `Delivery ${order.orderNumber}`, type: 'delivery_earning',
          amountPaise: order.bill.partnerPayoutPaise, status: 'pending_clearance', clearanceAt: new Date(Date.parse(now) + EARNINGS_CLEARANCE_MS).toISOString(),
          createdAt: now, isDemo: true,
        });
        tx.update(root.collection('partner_profiles').doc(uid), { completedJobs: FieldValue.increment(1) });
        if (order.paymentMethod === 'cod') order.paymentStatus = 'cod_collected';
      }
      advance(order, status, now);
    } else {
      throw new CommerceError(409, 'This order cannot move to that step.');
    }
    tx.set(orderRef, stripUndefinedDeep(order));
    notify(tx, root, order.userId);
    if (order.assignedPartner) notify(tx, root, order.assignedPartner.partnerId);
    if (status === 'merchant_accepted' || status === 'partner_assigned') notifyJobs(tx, root);
    notifyMerchant(tx, root);
    return { order: viewOrder(order, uid, admin && order.userId !== uid) };
  });
  if (result.invalidPin) throw new CommerceError(400, 'The PIN is incorrect.');
  return res.json(result);
}));

commerceRouter.post('/orders/:orderId/location', requireFirebaseUser, commerceRoute(async (req, res) => {
  const { root, uid } = await requireDemo(res, 'partner');
  const ref = root.collection('orders').doc(commerceId(req.params.orderId));
  const { lat, lng } = req.body || {};
  if (!Number.isFinite(lat) || Math.abs(lat) > 90 || !Number.isFinite(lng) || Math.abs(lng) > 180) throw new CommerceError(400, 'Invalid coordinates.');
  await root.firestore.runTransaction(async tx => {
    const order = (await tx.get(ref)).data() as Order | undefined;
    if (!order?.isDemo || order.assignedPartner?.partnerId !== uid || order.status !== 'out_for_delivery') throw new CommerceError(403, 'Delivery location is unavailable for this order.');
    const last = Date.parse(order.assignedPartner.lastLocationAt || '');
    if (Date.now() - last < 10_000) return;
    tx.update(ref, { 'assignedPartner.lastLat': lat, 'assignedPartner.lastLng': lng, 'assignedPartner.lastLocationAt': new Date().toISOString() });
    notify(tx, root, order.userId);
  });
  return res.json({ saved: true });
}));

commerceRouter.post('/orders/:orderId/dispute', requireFirebaseUser, commerceRoute(async (req, res) => {
  const { root, uid } = await requireDemo(res);
  const order = (await root.collection('orders').doc(commerceId(req.params.orderId)).get()).data() as Order | undefined;
  if (!order?.isDemo || order.userId !== uid) throw new CommerceError(404, 'Order not found.');
  const description = typeof req.body?.description === 'string' ? req.body.description.trim().slice(0, 1000) : '';
  if (description.length < 5) throw new CommerceError(400, 'Describe the order issue.');
  const ref = root.collection('disputes').doc(order.id);
  await ref.set({ orderId: order.id, userId: uid, description, status: 'open', isDemo: true }, { merge: true });
  return res.json({ dispute: { id: ref.id } });
}));

commerceRouter.post('/admin/seed', requireFirebaseUser, commerceRoute(async (req, res) => {
  const { root, uid } = requireCommerceAdmin(res);
  const configuredUid = process.env.MYJPG_DEMO_PARTNER_UID;
  const partner = configuredUid ? await adminServices().auth.getUser(configuredUid) : null;
  if (partner && (partner.disabled || partner.customClaims?.commerceRole !== 'partner' || partner.customClaims?.demo !== true)) {
    throw new CommerceError(409, 'The configured demo rider account must be enabled and carry demo and partner claims.');
  }
  const now = new Date().toISOString();
  const entries = [
    ...DEMO_STORES.map(store => ({ ref: root.collection('stores').doc(store.id), data: store })),
    ...DEMO_PRODUCTS.map(product => ({ ref: root.collection('products').doc(product.id), data: { ...product, updatedAt: now } })),
    ...(partner ? [{ ref: root.collection('partner_profiles').doc(partner.uid), data: { ...DEMO_PARTNER_PROFILE, userId: partner.uid, updatedAt: now } }] : []),
  ];
  await root.firestore.runTransaction(async tx => {
    const existing = await tx.getAll(...entries.map(entry => entry.ref));
    for (const [index, entry] of entries.entries()) {
      const doc = existing[index];
      if (!doc.exists) tx.create(entry.ref, entry.data);
      else if (req.body?.resetInventory === true && entry.ref.parent.id === 'products' && doc.get('isDemo') === true) {
        const product = entry.data as CommerceProduct;
        tx.update(entry.ref, { stock: product.stock, pricePaise: product.pricePaise, available: product.available, updatedAt: now });
      }
    }
    tx.set(root.collection('settings').doc('marketplace'), {
      configVersion: 1,
      shopsAvailable: true,
      foodCafesAvailable: true,
      demoListingsEnabled: true,
      demoOrderingAvailable: true,
      cashOnDeliveryAvailable: true,
      razorpayTestPaymentsAvailable: true,
      platformFeePaise: 1_000,
      standardDeliveryPaise: 3_000,
      freeDeliveryThresholdPaise: 29_900,
      realOrderingAvailable: false,
      updatedBy: uid, updatedAt: now, catalogVersion: 1,
    }, { merge: true });
  });
  return res.json({ seeded: true, partnerSeeded: Boolean(partner) });
}));

commerceRouter.patch('/admin/products/:productId', requireFirebaseUser, commerceRoute(async (req, res) => {
  const { root } = await requireDemo(res, 'admin');
  const ref = root.collection('products').doc(commerceId(req.params.productId));
  const fields = req.body || {};
  const update: Record<string, string | number | boolean> = { updatedAt: new Date().toISOString() };
  for (const [key, limit] of [['stock', 10000], ['pricePaise', 1_000_000]] as const) {
    if (fields[key] === undefined) continue;
    if (!Number.isSafeInteger(fields[key]) || fields[key] < (key === 'stock' ? 0 : 1) || fields[key] > limit) throw new CommerceError(400, `Invalid ${key}.`);
    update[key] = fields[key];
  }
  if (typeof fields.available === 'boolean') update.available = fields.available;
  await root.firestore.runTransaction(async tx => {
    if ((await tx.get(ref)).get('isDemo') !== true) throw new CommerceError(404, 'Demo product not found.');
    tx.update(ref, update);
  });
  return res.json({ updated: true });
}));

commerceRouter.patch('/admin/stores/:storeId', requireFirebaseUser, commerceRoute(async (req, res) => {
  const { root } = await requireDemo(res, 'admin');
  const ref = root.collection('stores').doc(commerceId(req.params.storeId));
  if (typeof req.body?.isOpen !== 'boolean') throw new CommerceError(400, 'Choose whether the store is open.');
  await root.firestore.runTransaction(async tx => {
    if ((await tx.get(ref)).get('isDemo') !== true) throw new CommerceError(404, 'Demo store not found.');
    tx.update(ref, { isOpen: req.body.isOpen });
  });
  return res.json({ updated: true });
}));

commerceRouter.get('/admin/overview', requireFirebaseUser, commerceRoute(async (_req, res) => {
  const { root, uid } = await requireDemo(res, 'admin');
  const [orders, jobs, earnings, withdrawals] = await Promise.all([
    root.collection('orders').orderBy('createdAt', 'desc').limit(30).get(), root.collection('jobs').get(),
    root.collection('earnings_ledger').orderBy('createdAt', 'desc').limit(30).get(),
    root.collection('withdrawals').orderBy('createdAt', 'desc').limit(30).get(),
  ]);
  return res.json({ orders: orders.docs.map(doc => viewOrder(doc.data() as Order, uid, doc.get('userId') !== uid)),
    jobs: jobs.docs.map(doc => doc.data()), earnings: earnings.docs.map(doc => doc.data()), withdrawals: withdrawals.docs.map(doc => doc.data()) });
}));

function paymentConfigured() {
  return Boolean(process.env.RAZORPAY_KEY_ID?.startsWith('rzp_test_') && process.env.RAZORPAY_KEY_SECRET);
}

async function paymentApi(path: string, init: RequestInit = {}) {
  const response = await fetch(`https://api.razorpay.com/v1/${path}`, {
    ...init, signal: AbortSignal.timeout(12_000),
    headers: { Authorization: 'Basic ' + Buffer.from(`${process.env.RAZORPAY_KEY_ID}:${process.env.RAZORPAY_KEY_SECRET}`).toString('base64'),
      'Content-Type': 'application/json' },
  });
  if (!response.ok) throw new CommerceError(502, 'The Razorpay test gateway is temporarily unavailable.');
  return response.json();
}

commerceRouter.post('/payments/razorpay/order', requireFirebaseUser, commerceRoute(async (req, res) => {
  const { root, uid } = await requireDemo(res);
  if (!paymentConfigured()) throw new CommerceError(503, 'Razorpay Test Mode is unavailable.');
  const ref = root.collection('orders').doc(commerceId(req.body?.orderId));
  const order = await root.firestore.runTransaction(async tx => {
    const order = (await tx.get(ref)).data() as Order | undefined;
    if (!order?.isDemo || order.userId !== uid || order.paymentMethod !== 'pay_now' || order.paymentStatus !== 'pending') throw new CommerceError(404, 'Pending payment not found.');
    if (!order.razorpayOrderId) {
      if (order.paymentCreationAt && Date.now() - order.paymentCreationAt < 20_000) throw new CommerceError(409, 'Payment setup is in progress. Try again shortly.');
      tx.update(ref, { paymentCreationAt: Date.now() });
    }
    return order;
  });
  if (!order.razorpayOrderId) {
    const gateway = await paymentApi('orders', { method: 'POST', body: JSON.stringify({
      amount: order.bill.totalPayablePaise, currency: 'INR', receipt: order.orderNumber, notes: { orderId: order.id },
    }) });
    order.razorpayOrderId = commerceId(gateway.id);
    await ref.update({ razorpayOrderId: order.razorpayOrderId });
  }
  return res.json({ keyId: process.env.RAZORPAY_KEY_ID, razorpayOrderId: order.razorpayOrderId,
    amountPaise: order.bill.totalPayablePaise, currency: 'INR', orderNumber: order.orderNumber, isTestMode: true });
}));

async function confirmPayment(root: Root, ref: DocumentReference, payment: { id: string; order_id: string; amount: number; status: string; currency: string }, uid?: string) {
  return root.firestore.runTransaction(async tx => {
    const order = (await tx.get(ref)).data() as Order | undefined;
    if (!order?.isDemo || (uid && order.userId !== uid) || order.paymentMethod !== 'pay_now' ||
        order.razorpayOrderId !== payment.order_id || order.bill.totalPayablePaise !== payment.amount ||
        payment.currency !== 'INR' || payment.status !== 'captured') throw new CommerceError(409, 'Razorpay payment has not been captured for this order.');
    if (order.paymentStatus === 'paid' && order.razorpayPaymentId === payment.id) return order;
    if (order.paymentStatus !== 'pending') throw new CommerceError(409, 'Payment is already resolved.');
    order.paymentStatus = 'paid';
    order.razorpayPaymentId = payment.id;
    order.updatedAt = new Date().toISOString();
    tx.set(ref, order);
    notify(tx, root, order.userId);
    notifyMerchant(tx, root);
    return order;
  });
}

commerceRouter.post('/payments/razorpay/verify', requireFirebaseUser, commerceRoute(async (req, res) => {
  const { root, uid } = await requireDemo(res);
  if (!paymentConfigured()) throw new CommerceError(503, 'Razorpay Test Mode is unavailable.');
  const body = req.body || {};
  const ref = root.collection('orders').doc(commerceId(body.orderId));
  const order = (await ref.get()).data() as Order | undefined;
  const paymentId = commerceId(body.razorpay_payment_id);
  if (!order?.razorpayOrderId || order.userId !== uid || order.razorpayOrderId !== body.razorpay_order_id ||
      !verifySignature(createHmac('sha256', process.env.RAZORPAY_KEY_SECRET!).update(`${order.razorpayOrderId}|${paymentId}`).digest('hex'), body.razorpay_signature)) {
    throw new CommerceError(400, 'Payment signature or order could not be verified.');
  }
  const payment = await paymentApi(`payments/${paymentId}`);
  if (payment.id !== paymentId || payment.order_id !== order.razorpayOrderId ||
      payment.amount !== order.bill.totalPayablePaise || payment.currency !== 'INR') {
    throw new CommerceError(409, 'Razorpay payment details did not match this order.');
  }
  if (payment.status === 'authorized') return res.json({ verified: true, pendingCapture: true, order: viewOrder(order, uid) });
  return res.json({ verified: true, order: viewOrder(await confirmPayment(root, ref, payment, uid), uid) });
}));

export function verifyCommerceWebhook(req: Request, secret: string | undefined) {
  const raw = (req as Request & { rawBody?: Buffer }).rawBody;
  if (!secret || !raw || !verifySignature(createHmac('sha256', secret).update(raw).digest('hex'), req.header('x-razorpay-signature'))) {
    throw new CommerceError(400, 'Webhook signature could not be verified.');
  }
}

commerceRouter.post('/payments/razorpay/webhook', commerceRoute(async (req, res) => {
  const root = demoData();
  verifyCommerceWebhook(req, process.env.RAZORPAY_WEBHOOK_SECRET);
  if (req.body?.event === 'payment.captured') {
    const payment = req.body.payload?.payment?.entity;
    if (payment?.order_id) {
      const orders = await root.collection('orders').where('razorpayOrderId', '==', payment.order_id).limit(1).get();
      if (!orders.empty) await confirmPayment(root, orders.docs[0].ref, payment);
    }
  }
  return res.json({ received: true });
}));
