import { Router, type Request, type Response } from 'express';
import { createHash } from 'node:crypto';
import { FieldValue } from 'firebase-admin/firestore';
import { requireFirebaseUser } from './phoneAuth';
import { identityProvider } from './partnerIdentity';
import { savePrivateImage } from './privateImages';
import { enforceRateLimit } from './authUtils';
import { adminServices } from './firebaseAdmin';
import { CommerceError, commerceRoute, demoData, requireDemo } from './commerceAccess';
import { commerceId, notify, notifyMerchant, verifyCommerceWebhook } from './commerce';
import { isEarningEligibleForClearance, isEligiblePartnerAge, stripUndefinedDeep } from '../src/utils/commercePricing';
import type { DeliveryOpportunity, DeliveryVehicleType, EarnDashboardSummary, EarningsLedgerEntry,
  OrderRecord, PartnerKind, PartnerProfile, VerificationMethod } from '../src/types/commerce';

const router = Router();
router.use((_req, res, next) => { res.set('Cache-Control', 'no-store'); next(); });

type DemoWithdrawal = EarningsLedgerEntry & {
  isDemo: true; providerId?: string; providerStatus?: string; fundAccount: string;
};
type Root = ReturnType<typeof demoData>;
const minimumWithdrawal = 5000;
const payoutConfigured = () => Boolean(process.env.RAZORPAYX_KEY_ID?.startsWith('rzp_test_') &&
  process.env.RAZORPAYX_KEY_SECRET && process.env.RAZORPAYX_ACCOUNT_NUMBER && process.env.MYJPG_COMMERCE_TEST_FUND_ACCOUNT);

function computeBalances(entries: EarningsLedgerEntry[]) {
  let pendingPaise = 0;
  let availablePaise = 0;
  let processingPaise = 0;
  let withdrawnPaise = 0;
  let todayEarningsPaise = 0;
  let weeklyEarningsPaise = 0;
  let codObligationPaise = 0;

  const now = Date.now();
  const startOfDay = new Date();
  startOfDay.setHours(0, 0, 0, 0);
  const weekAgo = now - 7 * 24 * 60 * 60 * 1000;

  for (const e of entries) {
    // Auto-clear entries whose 15-minute eligibility timestamp has elapsed
    if (e.status === 'pending_clearance' && isEarningEligibleForClearance(e.clearanceAt, now)) {
      e.status = 'available';
    }
    const createdMs = Date.parse(e.createdAt);
    if (e.type === 'delivery_earning' || e.type === 'service_earning') {
      if (e.status === 'pending_clearance') pendingPaise += e.amountPaise;
      if (e.status === 'available') availablePaise += e.amountPaise;
      if (Number.isFinite(createdMs) && createdMs >= startOfDay.getTime()) todayEarningsPaise += e.amountPaise;
      if (Number.isFinite(createdMs) && createdMs >= weekAgo) weeklyEarningsPaise += e.amountPaise;
    } else if (e.type === 'withdrawal_debit') {
      if (e.status === 'processing') {
        processingPaise += e.amountPaise;
        availablePaise -= e.amountPaise;
      } else if (e.status === 'withdrawn') {
        withdrawnPaise += e.amountPaise;
        availablePaise -= e.amountPaise;
      }
    } else if (e.type === 'cod_obligation' && e.status !== 'reversed') {
      codObligationPaise += e.amountPaise;
    }
  }

  return {
    pendingPaise: Math.max(0, pendingPaise),
    availablePaise: Math.max(0, availablePaise),
    processingPaise: Math.max(0, processingPaise),
    withdrawnPaise: Math.max(0, withdrawnPaise),
    todayEarningsPaise: Math.max(0, todayEarningsPaise),
    weeklyEarningsPaise: Math.max(0, weeklyEarningsPaise),
    codObligationPaise: Math.max(0, codObligationPaise),
  };
}

router.post('/identity/start', requireFirebaseUser, commerceRoute(async (req, res) => {
  if (!['aadhaar_authorized', 'digilocker', 'pan_authorized'].includes(req.body?.method) || req.body?.consent !== true) {
    throw new CommerceError(400, 'Select a verification provider and review its consent terms.');
  }
  const result = await identityProvider(req.body.method).start({ uid: res.locals.firebaseUser.uid, consentAt: new Date().toISOString() });
  return res.json(result);
}));

/** POST /api/earn/apply — Multi-step partner registration (no fake Aadhaar OTP, no raw Aadhaar stored) */
router.post('/apply', requireFirebaseUser, commerceRoute(async (req, res) => {
  const user = res.locals.firebaseUser;
  const uid = user.uid as string;
  const body = req.body || {};
  if (user.firebase?.sign_in_provider === 'anonymous' || !/^\+91[6-9]\d{9}$/.test(user.phone_number || '') || user.email_verified !== true) {
    throw new CommerceError(403, 'Verify your mobile number and email before submitting.');
  }
  if (body.identityMethod !== 'in_person_admin') {
    throw new CommerceError(503, 'Verification Service Pending Configuration. Choose in-person verification to continue.');
  }
  if (!body.profilePhoto) throw new CommerceError(400, 'A recent profile photo is required.');

  const fullName = String(body.fullName || '').trim();
  const dob = String(body.dob || '').trim();
  const locality = String(body.locality || '').trim();
  const address = String(body.address || '').trim();

  if (fullName.length < 2 || fullName.length > 100) {
    return res.status(400).json({ error: 'Please enter a valid full name.' });
  }
  if (!isEligiblePartnerAge(dob, 18)) {
    return res.status(400).json({ error: 'Partners must be at least 18 years old.' });
  }
  if (!locality || !address || locality.length > 100 || address.length > 300) {
    return res.status(400).json({ error: 'Locality and address are required.' });
  }

  const identityMethod: VerificationMethod = ['digilocker', 'aadhaar_authorized', 'pan_authorized', 'in_person_admin'].includes(body.identityMethod)
    ? body.identityMethod
    : 'in_person_admin';

  const kinds: PartnerKind[] = Array.isArray(body.kinds)
    ? [...new Set<PartnerKind>(body.kinds.filter((k: string) => k === 'delivery' || k === 'service'))]
    : [];
  if (!kinds.length) throw new CommerceError(400, 'Choose at least one partner category.');
  if (kinds.includes('service') && !body.serviceSkills?.some?.((skill: unknown) => typeof skill === 'string' && skill.trim())) {
    throw new CommerceError(400, 'Enter at least one service skill.');
  }

  const vehicleType: DeliveryVehicleType = ['walking', 'bicycle', 'scooter', 'motorcycle', 'other'].includes(body.vehicleType)
    ? body.vehicleType
    : 'bicycle';

  // Mask payout account — never accept/store raw Aadhaar numbers or raw bank passwords.
  const acctLast4 = String(body.bankAccountLast4 || '').replace(/\D/g, '').slice(-4);
  const ifsc = String(body.ifsc || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 11);
  const payoutAccountMasked = acctLast4 ? `XXXX ${acctLast4}${ifsc ? ` · IFSC ${ifsc}` : ''}` : undefined;

  const isExternalProvider = identityMethod !== 'in_person_admin';
  const profile: PartnerProfile = {
    userId: uid,
    fullName,
    dob,
    locality,
    address,
    ...(body.emergencyContactName ? { emergencyContactName: String(body.emergencyContactName).slice(0, 80) } : {}),
    ...(body.emergencyContactPhone ? { emergencyContactPhone: String(body.emergencyContactPhone).slice(0, 20) } : {}),
    mobileVerified: Boolean(user.phone_number),
    emailVerified: Boolean(user.email_verified),
    identityMethod,
    identityStatus: isExternalProvider ? 'pending_provider' : 'pending_review',
    verificationNote: isExternalProvider
      ? 'External identity verification integration pending provider credentials. You may also request in-person admin verification.'
      : 'Application queued for in-person MYJPG verification.',
    kinds,
    vehicleType,
    drivingLicenceProvided: Boolean(body.drivingLicenceProvided),
    ...(Array.isArray(body.serviceSkills) ? { serviceSkills: body.serviceSkills.map((s: unknown) => String(s).slice(0, 60)).slice(0, 12) } : {}),
    ...(typeof body.experienceYears === 'number' ? { experienceYears: Math.max(0, Math.min(60, Math.floor(body.experienceYears))) } : {}),
    ...(body.workingHours ? { workingHours: String(body.workingHours).slice(0, 80) } : {}),
    ...(payoutAccountMasked ? { payoutAccountMasked } : {}),
    payoutAccountVerified: false,
    availableForWork: false,
    approvalStatus: 'pending_review',
    completedJobs: 0,
    todayJobs: 0,
    updatedAt: new Date().toISOString(),
  };

  if (body.isDemo === true) return res.status(403).json({ error: 'Demo riders are enrolled by the test administrator.' });

  const { db } = adminServices();
  const ref = db.collection('partner_profiles').doc(uid);
  if ((await ref.get()).exists) throw new CommerceError(409, 'A partner application already exists. Open your worker profile to view its status.');
  await enforceRateLimit(`partner-applications:${uid}`, 4, 60 * 60_000);
  const profilePhotoRef = await savePrivateImage('partnerPhotos', uid, body.profilePhoto);
  await db.runTransaction(async tx => {
    if ((await tx.get(ref)).exists) throw new CommerceError(409, 'A partner application already exists.');
    tx.create(ref, stripUndefinedDeep(profile));
    tx.create(db.collection('_privatePartnerPhotos').doc(uid), { owner: uid, object: profilePhotoRef, at: FieldValue.serverTimestamp() });
  });
  return res.status(201).json({ partner: profile, isDemo: false });
}));

/** POST /api/earn/availability */
router.post('/availability', requireFirebaseUser, async (req: Request, res: Response) => {
  const uid = res.locals.firebaseUser.uid as string;
  const available = Boolean(req.body?.availableForWork);
  try {
    const { db } = adminServices();
    const ref = db.collection('partner_profiles').doc(uid);
    const snap = await ref.get();
    if (!snap.exists || snap.data()?.approvalStatus !== 'verified') {
      return res.status(403).json({ error: 'Partner account must be verified before going online.' });
    }
    await ref.update({ availableForWork: available, updatedAt: new Date().toISOString() });
    return res.json({ availableForWork: available });
  } catch {
    return res.status(503).json({ error: 'Unable to update availability.' });
  }
});

router.post('/worker/:action', requireFirebaseUser, commerceRoute(async (req, res) => {
  const action = req.params.action;
  if (action !== 'sign-out' && action !== 'deactivate') throw new CommerceError(404, 'Worker action was not found.');
  const uid = res.locals.firebaseUser.uid as string;
  const isDemo = req.body?.demo === true;
  const root = isDemo ? (await requireDemo(res, 'partner')).root : null;
  const scope = root ?? adminServices().db;
  const db = root?.firestore ?? adminServices().db;
  const profile = scope.collection('partner_profiles').doc(uid);
  await db.runTransaction(async tx => {
    const [snapshot, orders] = await Promise.all([
      tx.get(profile), tx.get(scope.collection('orders').where('assignedPartner.partnerId', '==', uid)),
    ]);
    if (!snapshot.exists) throw new CommerceError(404, 'Worker profile was not found.');
    if (orders.docs.some(doc => !['cancelled', 'delivered'].includes(doc.get('status')))) {
      throw new CommerceError(409, 'Finish or hand over your active delivery before leaving worker mode.');
    }
    if (action === 'deactivate') {
      if (req.body?.confirm !== true) throw new CommerceError(400, 'Confirm profile deactivation.');
      const balances = computeBalances((await tx.get(scope.collection('earnings_ledger').where('partnerId', '==', uid))).docs
        .map(doc => doc.data() as EarningsLedgerEntry));
      if (balances.pendingPaise || balances.availablePaise || balances.processingPaise || balances.codObligationPaise) {
        throw new CommerceError(409, 'Resolve pending earnings, withdrawals and cash obligations before deactivation.');
      }
    }
    tx.update(profile, { availableForWork: false, updatedAt: new Date().toISOString(),
      ...(action === 'deactivate' ? { approvalStatus: 'deactivated' } : {}) });
    if (root) notify(tx, root, uid);
  });
  return res.json({ signedOut: true, deactivated: action === 'deactivate' });
}));

router.get('/dashboard', requireFirebaseUser, commerceRoute(async (req, res) => {
  const uid = res.locals.firebaseUser.uid as string;
  const isDemoMode = req.query.demo === '1';
  const root = isDemoMode ? (await requireDemo(res, 'partner')).root : null;
  const db = root ?? adminServices().db;
  const ledger = db.collection('earnings_ledger').where('partnerId', '==', uid);
  const partnerRef = db.collection('partner_profiles').doc(uid);
  const [profile, snapshot] = await Promise.all([partnerRef.get(), ledger.get()]);
  const partner = profile.data() as PartnerProfile | undefined;
  const entries = snapshot.docs.map(doc => doc.data() as EarningsLedgerEntry);
  const opportunities: DeliveryOpportunity[] = [];
  let activeOrders: Pick<OrderRecord, 'id' | 'status' | 'storeName' | 'deliveryAddress' | 'orderNumber'>[] = [];
  if (root && partner) {
    const updates = entries.filter(entry => entry.status === 'pending_clearance' && isEarningEligibleForClearance(entry.clearanceAt));
    if (updates.length) {
      await root.firestore.runTransaction(async tx => {
        const docs = await tx.getAll(...updates.map(entry => root.collection('earnings_ledger').doc(entry.id)));
        let changed = false;
        for (const doc of docs) {
          if (doc.get('status') !== 'pending_clearance' || !isEarningEligibleForClearance(doc.get('clearanceAt'))) continue;
          tx.update(doc.ref, { status: 'available' });
          changed = true;
        }
        if (changed) { notify(tx, root, uid); notifyMerchant(tx, root); }
      });
    }
    const [jobs, assigned] = await Promise.all([
      root.collection('jobs').where('status', '==', 'open').get(),
      root.collection('orders').where('assignedPartner.partnerId', '==', uid).get(),
    ]);
    for (const doc of jobs.docs) {
      const { applicants, ...job } = doc.data() as DeliveryOpportunity & { applicants: string[] };
      if (job.isDemo && partner.availableForWork && Date.parse(job.expiresAt) > Date.now()) {
        opportunities.push({ ...job, requestedByCurrentPartner: applicants.includes(uid) });
      }
    }
    activeOrders = assigned.docs.flatMap(doc => {
      const { id, status, storeName, deliveryAddress, orderNumber } = doc.data() as OrderRecord;
      return ['delivered', 'cancelled'].includes(status) ? [] : [{ id, status, storeName, deliveryAddress, orderNumber }];
    });
  }
  const today = new Date().toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata' });
  const summary: EarnDashboardSummary = { partner: partner ? { ...partner, ...(isDemoMode ? {
    todayJobs: entries.filter(entry => entry.type === 'delivery_earning' &&
      new Date(entry.createdAt).toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata' }) === today).length,
  } : {}) } : null, ...computeBalances(entries),
    recentEntries: entries.sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt)).slice(0, 20),
    opportunities, activeOrders, payoutProviderConfigured: isDemoMode && payoutConfigured(), isDemoMode };
  return res.json(summary);
}));

router.patch('/demo/availability', requireFirebaseUser, commerceRoute(async (req, res) => {
  const { root, uid } = await requireDemo(res, 'partner');
  const availableForWork = req.body?.availableForWork;
  if (typeof availableForWork !== 'boolean') throw new CommerceError(400, 'Choose your availability.');
  await root.firestore.runTransaction(async tx => {
    const ref = root.collection('partner_profiles').doc(uid);
    if ((await tx.get(ref)).get('approvalStatus') !== 'verified') throw new CommerceError(403, 'Test rider approval is required.');
    tx.update(ref, { availableForWork });
    notify(tx, root, uid);
  });
  return res.json({ availableForWork });
}));

router.post('/opportunities/:jobId/request', requireFirebaseUser, commerceRoute(async (req, res) => {
  const { root, uid } = await requireDemo(res, 'partner');
  const jobRef = root.collection('jobs').doc(commerceId(req.params.jobId));
  await root.firestore.runTransaction(async tx => {
    const [job, rider, order] = await tx.getAll(jobRef, root.collection('partner_profiles').doc(uid), root.collection('orders').doc(jobRef.id));
    if (rider.get('approvalStatus') !== 'verified' || rider.get('availableForWork') !== true) throw new CommerceError(403, 'An available test rider account is required.');
    if (job.get('isDemo') !== true || job.get('status') !== 'open' || Date.parse(job.get('expiresAt')) <= Date.now() || order.get('userId') === uid) {
      throw new CommerceError(409, 'This test opportunity is no longer available.');
    }
    tx.update(jobRef, { applicants: FieldValue.arrayUnion(uid) });
    tx.set(root.collection('signals').doc('jobs'), { revision: FieldValue.serverTimestamp() });
    notifyMerchant(tx, root);
  });
  return res.json({ requested: true });
}));

async function payoutApi(path: string, init: RequestInit = {}) {
  const response = await fetch(`https://api.razorpay.com/v1/payouts${path}`, {
    ...init, signal: AbortSignal.timeout(12_000),
    headers: { Authorization: 'Basic ' + Buffer.from(`${process.env.RAZORPAYX_KEY_ID}:${process.env.RAZORPAYX_KEY_SECRET}`).toString('base64'),
      'Content-Type': 'application/json', ...init.headers },
  });
  if (!response.ok) throw new CommerceError(502, 'The test payout provider did not confirm the request. Retry this withdrawal from its history.');
  return response.json();
}

async function recordPayout(root: Root, id: string, provider: { id: string; status: string; amount: number; currency: string; reference_id: string }) {
  const ref = root.collection('withdrawals').doc(id);
  return root.firestore.runTransaction(async tx => {
    const record = (await tx.get(ref)).data() as DemoWithdrawal | undefined;
    if (!record?.isDemo || provider.reference_id !== id || record.amountPaise !== provider.amount || provider.currency !== 'INR' ||
        (record.providerId && record.providerId !== provider.id)) throw new CommerceError(409, 'Test payout reference did not match.');
    const status = provider.status === 'processed' ? 'withdrawn'
      : ['failed', 'rejected', 'cancelled', 'reversed'].includes(provider.status) ? 'failed' : 'processing';
    if (record.status === 'failed' || (record.status === 'withdrawn' && status !== 'failed') ||
        (record.providerId === provider.id && record.providerStatus === provider.status)) return record.status;
    const update = { providerId: commerceId(provider.id), providerStatus: provider.status, status };
    tx.update(ref, update);
    tx.update(root.collection('earnings_ledger').doc(id), { status });
    notify(tx, root, record.partnerId);
    notifyMerchant(tx, root);
    return status;
  });
}

async function syncWithdrawal(root: Root, record: DemoWithdrawal) {
  if (record.status === 'failed') return record.status;
  const provider = record.providerId
    ? await payoutApi(`/${commerceId(record.providerId)}`)
    : await payoutApi('', { method: 'POST', headers: { 'X-Payout-Idempotency': record.id },
        body: JSON.stringify({ account_number: process.env.RAZORPAYX_ACCOUNT_NUMBER, fund_account_id: record.fundAccount,
          amount: record.amountPaise, currency: 'INR', mode: 'IMPS', purpose: 'payout', reference_id: record.id, queue_if_low_balance: false }) });
  return recordPayout(root, record.id, provider);
}

router.post('/withdraw', requireFirebaseUser, commerceRoute(async (req, res) => {
  const { root, uid } = await requireDemo(res, 'partner');
  if (!payoutConfigured()) throw new CommerceError(503, 'RazorpayX Test Mode is not configured.');
  const { amountPaise, idempotencyKey } = req.body || {};
  if (!Number.isSafeInteger(amountPaise) || amountPaise < minimumWithdrawal) throw new CommerceError(400, 'Minimum test withdrawal is ₹50.');
  const id = 'wd_' + createHash('sha256').update(JSON.stringify([uid, commerceId(idempotencyKey)])).digest('hex').slice(0, 30);
  const ref = root.collection('withdrawals').doc(id);
  const record = await root.firestore.runTransaction(async tx => {
    const existing = (await tx.get(ref)).data() as DemoWithdrawal | undefined;
    if (existing) {
      if (existing.amountPaise !== amountPaise) throw new CommerceError(409, 'This withdrawal amount has already been submitted.');
      return existing;
    }
    const profile = await tx.get(root.collection('partner_profiles').doc(uid));
    if (profile.get('approvalStatus') !== 'verified') throw new CommerceError(403, 'A verified test rider is required.');
    const ledger = await tx.get(root.collection('earnings_ledger').where('partnerId', '==', uid));
    const entries = ledger.docs.map(doc => doc.data() as EarningsLedgerEntry);
    if (amountPaise > computeBalances(entries).availablePaise) throw new CommerceError(409, 'Insufficient cleared test balance.');
    const entry: EarningsLedgerEntry = { id, partnerId: uid, amountPaise, label: 'Bank withdrawal · RazorpayX test',
      type: 'withdrawal_debit', status: 'processing', createdAt: new Date().toISOString() };
    const withdrawal: DemoWithdrawal = { ...entry, isDemo: true, fundAccount: process.env.MYJPG_COMMERCE_TEST_FUND_ACCOUNT! };
    tx.create(ref, withdrawal);
    tx.create(root.collection('earnings_ledger').doc(id), { ...entry, isDemo: true });
    notify(tx, root, uid);
    notifyMerchant(tx, root);
    return withdrawal;
  });
  const status = await syncWithdrawal(root, record);
  return res.json({ status, message: `RazorpayX test withdrawal is ${status}.` });
}));

router.post('/withdraw/:id/sync', requireFirebaseUser, commerceRoute(async (req, res) => {
  const { root, uid } = await requireDemo(res, 'partner');
  if (!payoutConfigured()) throw new CommerceError(503, 'RazorpayX Test Mode is not configured.');
  const record = (await root.collection('withdrawals').doc(commerceId(req.params.id)).get()).data() as DemoWithdrawal | undefined;
  if (!record?.isDemo || record.partnerId !== uid) throw new CommerceError(404, 'Test withdrawal not found.');
  return res.json({ status: await syncWithdrawal(root, record) });
}));

router.post('/webhooks/razorpayx', commerceRoute(async (req, res) => {
  const root = demoData();
  verifyCommerceWebhook(req, process.env.RAZORPAYX_WEBHOOK_SECRET);
  const payout = req.body?.payload?.payout?.entity;
  if (typeof payout?.reference_id === 'string' && /^wd_[a-f0-9]{30}$/.test(payout.reference_id)) {
    if (!payoutConfigured()) throw new CommerceError(503, 'RazorpayX Test Mode is not configured.');
    const latest = await payoutApi(`/${commerceId(payout.id)}`);
    await recordPayout(root, payout.reference_id, latest);
  }
  return res.json({ received: true });
}));

export const earnRouter = router;
