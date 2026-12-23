import { Router } from 'express';
import { FieldValue } from 'firebase-admin/firestore';
import { adminServices } from './firebaseAdmin';
import { getCachedSachetFeedState, getSachetFeedState } from './services/sachetFeed';
import { getRegionalEarthquakes } from './services/usgsEarthquakeFeed';
import { requireFirebaseUser } from './phoneAuth';
import {
  VERIFIED_BLOOD_BANKS,
  VERIFIED_BLOOD_CAMPS,
  VERIFIED_BSK_CENTRES,
  VERIFIED_ELECTRICITY_OFFICES,
  VERIFIED_JALPAIGURI_POLICE_STATIONS,
  VERIFIED_LOCAL_HAATS,
  VERIFIED_PUBLIC_TRANSPORT_HUBS,
  VERIFIED_SOURCE_REGISTRY,
  VERIFIED_TOURISM_PLACES,
  VERIFIED_WATER_SUPPLIERS
} from '../src/data/cityUpgradeData';
import {
  BloodBankRecord,
  BloodCampRecord,
  DisasterAlertRecord,
  SourceRecordMetadata
} from '../src/types/cityUpgrade';

const router = Router();
router.use((_req, res, next) => {
  res.setHeader('Cache-Control', 'no-store');
  next();
});

function isServerAdmin(user: any): boolean {
  return Boolean(
    user &&
      (user.admin === true ||
        (user.email_verified === true &&
          String(user.email || '').toLowerCase() === 'riteshganguly0911@gmail.com'))
  );
}

async function sendFcmPushToUsers(params: {
  uids: string[];
  channelId: string;
  title: string;
  body: string;
  deepLink: string;
  category: string;
  entityId: string;
  type: string;
}) {
  if (!params.uids.length) return { sent: 0, failed: 0 };
  try {
    const { db, auth } = adminServices();
    const { getMessaging } = await import('firebase-admin/messaging');
    const messaging = getMessaging(auth.app);
    let sent = 0;
    let failed = 0;

    for (const uid of params.uids.slice(0, 250)) {
      const devicesSnap = await db.collection('users').doc(uid).collection('fcmDevices').limit(5).get();
      const tokens = devicesSnap.docs.map((d) => String(d.data()?.token || '').trim()).filter((t) => t.length >= 32);
      for (const token of tokens) {
        try {
          await messaging.send({
            token,
            notification: { title: params.title, body: params.body },
            data: {
              channelId: params.channelId,
              title: params.title,
              body: params.body,
              deepLink: params.deepLink,
              category: params.category,
              entityId: params.entityId,
              notificationId: `${params.entityId}_${Date.now()}`,
              type: params.type
            },
            android: {
              priority: params.channelId === 'myjpg_disaster_alerts' || params.channelId === 'myjpg_blood_requests' ? 'high' : 'normal',
              notification: { channelId: params.channelId, title: params.title, body: params.body }
            }
          });
          sent++;
        } catch {
          failed++;
        }
      }
    }
    return { sent, failed };
  } catch {
    return { sent: 0, failed: 0 };
  }
}

// ==========================================
// 1. CENTRALIZED VERIFIED SOURCES REGISTRY
// ==========================================
router.get('/sources', async (_req, res) => {
  const map = new Map<string, SourceRecordMetadata>();
  for (const s of VERIFIED_SOURCE_REGISTRY) map.set(s.id, s);
  try {
    const { db } = adminServices();
    const snap = await db.collection('verified_sources').limit(200).get();
    snap.docs.forEach((d) => {
      const row = d.data() as SourceRecordMetadata;
      if (row?.title) map.set(d.id, { ...row, id: d.id });
    });
  } catch {
    // Baseline registry fallback
  }
  return res.json({ items: Array.from(map.values()) });
});

router.post('/admin/sources', requireFirebaseUser, async (req, res) => {
  if (!isServerAdmin(res.locals.firebaseUser)) {
    return res.status(403).json({ error: 'Administrator permission required.' });
  }
  const b = req.body || {};
  if (!b.title || !b.sourceUrl || !b.publisher) {
    return res.status(400).json({ error: 'title, sourceUrl, and publisher are required.' });
  }
  const id = typeof b.id === 'string' && /^[a-zA-Z0-9_-]{3,80}$/.test(b.id) ? b.id : `src-${Date.now()}`;
  try {
    const { db } = adminServices();
    const record: SourceRecordMetadata = {
      id,
      title: String(b.title).slice(0, 160),
      category: String(b.category || 'General').slice(0, 80),
      subcategory: b.subcategory ? String(b.subcategory).slice(0, 80) : undefined,
      locality: String(b.locality || 'Jalpaiguri').slice(0, 120),
      geoCoverage: b.geoCoverage || 'Jalpaiguri District',
      sourceUrl: String(b.sourceUrl).slice(0, 300),
      publisher: String(b.publisher).slice(0, 140),
      lastCheckedAt: String(b.lastCheckedAt || new Date().toISOString().slice(0, 10)),
      updatedAt: new Date().toISOString(),
      verificationStatus: b.verificationStatus || 'verified',
      expiryDate: b.expiryDate ? String(b.expiryDate) : undefined,
      createdBy: res.locals.firebaseUser.uid,
      notes: b.notes ? String(b.notes).slice(0, 400) : undefined
    };
    await db.collection('verified_sources').doc(id).set(record, { merge: true });
    return res.json({ success: true, item: record });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || 'Failed to save source record.' });
  }
});

// ==========================================
// 2. DISASTER & EMERGENCY ALERTS + FCM PUSH
// ==========================================
router.get('/alerts/disaster', async (_req, res) => {
  const map = new Map<string, DisasterAlertRecord>();
  // Static examples are not live alerts. Only DB-published alerts and current
  // official source records belong in this response.
  try {
    const { db } = adminServices();
    const snap = await db.collection('disaster_alerts').orderBy('issuedAt', 'desc').limit(50).get();
    snap.docs.forEach((d) => {
      const row = d.data() as DisasterAlertRecord;
      if (row?.title) map.set(d.id, { ...row, id: d.id });
    });
  } catch {
    // fallback
  }
  if (process.env.NODE_ENV !== 'test') void getSachetFeedState();
  const sachet = getCachedSachetFeedState();
  for (const alert of sachet.items) map.set(alert.id, alert);
  const nowMs = Date.now();
  const active = Array.from(map.values()).filter((a) => {
    const exp = Date.parse(a.expiresAt);
    return !Number.isFinite(exp) || exp > nowMs;
  });
  return res.json({
    items: active,
    total: active.length,
    sources: [{
      id: 'ndma-sachet', name: 'NDMA SACHET', url: 'https://sachet.ndma.gov.in/CapFeed',
      available: sachet.available, checkedAt: sachet.checkedAt, fetchedAt: sachet.fetchedAt,
      matchingAlertCount: sachet.items.length, capFetchFailures: sachet.capFetchFailures || 0, error: sachet.error || null
    }]
  });
});

router.get('/hazards/earthquakes', async (_req, res) => {
  const feed = await getRegionalEarthquakes();
  return res.json({ ...feed, radiusKm: 1000, center: { lat: 26.52, lng: 88.72 }, source: 'USGS', sourceUrl: 'https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/all_day.geojson' });
});

router.get('/hazards/status', async (_req, res) => {
  if (process.env.NODE_ENV !== 'test') void getSachetFeedState();
  const [sachet, usgs] = await Promise.all([Promise.resolve(getCachedSachetFeedState()), getRegionalEarthquakes()]);
  return res.json({ checkedAt: new Date().toISOString(), sources: [
    { id: 'ndma-sachet-cap', name: 'NDMA SACHET CAP', state: sachet.available ? (sachet.capFetchFailures ? 'partial' : 'available') : 'unavailable', checkedAt: sachet.checkedAt, fetchedAt: sachet.fetchedAt, matchingRecords: sachet.items.length, capFetchFailures: sachet.capFetchFailures || 0, error: sachet.error || null, url: 'https://sachet.ndma.gov.in/CapFeed' },
    { id: 'usgs-earthquakes', name: 'USGS Earthquake GeoJSON', state: usgs.available ? 'available' : 'unavailable', checkedAt: usgs.checkedAt, fetchedAt: usgs.fetchedAt, matchingRecords: usgs.items.length, error: usgs.error || null, url: 'https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/all_day.geojson' },
    { id: 'imd', name: 'IMD rainfall and district warnings', state: process.env.IMD_API_KEY ? 'configured_not_verified' : 'requires_access', checkedAt: null, fetchedAt: null, matchingRecords: null, error: 'No IMD credential is configured. Register with IMD API Management, confirm the current credential and any source-IP allowlisting, then verify live responses before enabling this source.', url: 'https://api.imd.gov.in/public/api_reference.html' },
    { id: 'google-flood-forecasting', name: 'Google Flood Forecasting', state: process.env.GOOGLE_FLOOD_FORECASTING_ENABLED === 'true' && Boolean(process.env.GOOGLE_FLOOD_FORECASTING_API_KEY) ? 'configured_not_verified' : 'disabled', checkedAt: null, fetchedAt: null, matchingRecords: null, error: 'Separate Google Flood Forecasting approval and API configuration are required; Gemini or Maps credentials do not enable this service.', url: 'https://developers.google.com/flood-forecasting' },
    { id: 'cwc', name: 'Central Water Commission', state: 'not_integrated', checkedAt: null, fetchedAt: null, matchingRecords: null, error: 'No authorized machine-readable CWC feed has been configured. Official warnings arriving through SACHET can still appear above.', url: 'https://ffs.india-water.gov.in/' },
    { id: 'satellite', name: 'Satellite flood observations', state: 'not_integrated', checkedAt: null, fetchedAt: null, matchingRecords: null, error: 'No licensed, validated, locally relevant satellite feed is configured.', url: 'https://bhuvan-app1.nrsc.gov.in/disaster/disaster.php' }
  ] });
});

router.post('/admin/alerts/disaster', requireFirebaseUser, async (req, res) => {
  if (!isServerAdmin(res.locals.firebaseUser)) {
    return res.status(403).json({ error: 'Administrator permission required.' });
  }
  const b = req.body || {};
  if (!b.title || !b.affectedLocality || !b.sourceName || !b.description) {
    return res.status(400).json({ error: 'title, affectedLocality, sourceName, and description are required.' });
  }
  const id = typeof b.id === 'string' && /^[a-zA-Z0-9_-]{3,80}$/.test(b.id) ? b.id : `dalert-${Date.now()}`;
  const nowIso = new Date().toISOString();
  const defaultExpiry = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
  try {
    const { db } = adminServices();
    const record: DisasterAlertRecord = {
      id,
      title: String(b.title).slice(0, 180),
      titleBn: b.titleBn ? String(b.titleBn).slice(0, 180) : undefined,
      alertType: b.alertType || 'District Emergency Notice',
      severity: b.severity || 'Warning',
      affectedLocality: String(b.affectedLocality).slice(0, 120),
      district: 'Jalpaiguri',
      description: String(b.description).slice(0, 800),
      descriptionBn: b.descriptionBn ? String(b.descriptionBn).slice(0, 800) : undefined,
      officialInstructions: b.officialInstructions ? String(b.officialInstructions).slice(0, 600) : undefined,
      sourceName: String(b.sourceName).slice(0, 140),
      sourceUrl: String(b.sourceUrl || 'https://sachet.ndma.gov.in/'),
      issuedAt: String(b.issuedAt || nowIso),
      expiresAt: String(b.expiresAt || defaultExpiry),
      isOfficial: true,
      verificationStatus: 'verified',
      lat: Number.isFinite(Number(b.lat)) ? Number(b.lat) : undefined,
      lng: Number.isFinite(Number(b.lng)) ? Number(b.lng) : undefined
    };
    await db.collection('disaster_alerts').doc(id).set(record, { merge: true });

    let pushOutcome = { sent: 0, failed: 0 };
    if (b.sendFcmPush === true) {
      const usersSnap = await db.collection('users').limit(250).get();
      const targetUids = usersSnap.docs
        .filter((u) => u.data()?.status !== 'suspended')
        .map((u) => u.id);
      const batch = db.batch();
      for (const uid of targetUids.slice(0, 250)) {
        const notifRef = db.collection('users').doc(uid).collection('notifications').doc(`dis_${id}`);
        batch.set(notifRef, {
          notificationId: notifRef.id,
          id: notifRef.id,
          userId: uid,
          type: 'DISASTER_ALERT',
          category: 'emergency',
          priority: record.severity === 'Critical' ? 'critical' : 'high',
          title: `${record.severity}: ${record.title}`,
          message: `${record.affectedLocality} — ${record.description.slice(0, 180)} (Source: ${record.sourceName})`,
          read: false,
          deepLink: '/alerts',
          createdAt: FieldValue.serverTimestamp(),
          timestamp: FieldValue.serverTimestamp()
        }, { merge: true });
      }
      await batch.commit();
      pushOutcome = await sendFcmPushToUsers({
        uids: targetUids,
        channelId: 'myjpg_disaster_alerts',
        title: `${record.severity}: ${record.title}`,
        body: `${record.affectedLocality} — ${record.description.slice(0, 130)}`,
        deepLink: '/alerts',
        category: 'emergency',
        entityId: id,
        type: 'DISASTER_ALERT'
      });
    }

    return res.json({ success: true, item: record, pushOutcome });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || 'Failed to publish disaster alert.' });
  }
});

// ==========================================
// 3. BLOOD BANKS, CAMPS & DONOR FCM NOTIFY
// ==========================================
router.get('/blood-hub', async (_req, res) => {
  const bankMap = new Map<string, BloodBankRecord>();
  for (const b of VERIFIED_BLOOD_BANKS) bankMap.set(b.id, b);
  const campMap = new Map<string, any>();
  for (const c of VERIFIED_BLOOD_CAMPS) campMap.set(c.id, c);

  try {
    const { db } = adminServices();
    const [bSnap, cSnap, extSnap] = await Promise.all([
      db.collection('blood_banks').limit(50).get(),
      db.collection('blood_camps').limit(50).get(),
      db.collection('bloodCamps').where('status', 'in', ['published', 'ongoing', 'completed']).limit(60).get()
    ]);
    bSnap.docs.forEach((d) => {
      const r = d.data() as BloodBankRecord;
      if (r?.name) bankMap.set(d.id, { ...r, id: d.id });
    });
    cSnap.docs.forEach((d) => {
      const r = d.data() as BloodCampRecord;
      if (r?.title) campMap.set(d.id, { ...r, id: d.id });
    });
    extSnap.docs.forEach((d) => {
      const r = d.data() as any;
      if (r?.title) {
        campMap.set(d.id, {
          ...r,
          id: d.id,
          organizer: r.organizerOrg || r.organizerName || 'Community Organizer',
          venue: r.venueName || r.address || '',
          date: r.eventDate || '',
          timings: [r.startTime, r.endTime].filter(Boolean).join(' – ')
        });
      }
    });
  } catch {
    // Verified baseline
  }

  const today = new Date().toISOString().slice(0, 10);
  const camps = Array.from(campMap.values()).filter((c) => !c.expiryDate || c.expiryDate >= today);
  return res.json({
    bloodBanks: Array.from(bankMap.values()),
    bloodCamps: camps,
    eraktkoshPortal: 'https://eraktkosh.mohfw.gov.in/'
  });
});

router.post('/blood/notify-donors', requireFirebaseUser, async (req, res) => {
  const uid = res.locals.firebaseUser.uid;
  const { bloodGroup, hospitalName, locality, requestId, urgency } = req.body || {};
  if (!bloodGroup || !hospitalName) {
    return res.status(400).json({ error: 'bloodGroup and hospitalName are required.' });
  }
  try {
    const { db } = adminServices();
    const donorsSnap = await db
      .collection('blood_donors')
      .where('bloodGroup', '==', String(bloodGroup))
      .where('isVisible', '==', true)
      .where('agreedToSearch', '==', true)
      .limit(100)
      .get();

    const recipientUids = Array.from(
      new Set(
        donorsSnap.docs
          .map((d) => String(d.data()?.userId || ''))
          .filter((id) => Boolean(id) && id !== 'guest' && id !== uid)
      )
    );

    const safeReqId = String(requestId || `breq_${Date.now()}`).replace(/[^a-zA-Z0-9_-]/g, '');
    const title = `${urgency || 'Urgent'} ${bloodGroup} Blood Need`;
    const body = `Hospital coordination near ${String(locality || hospitalName).slice(0, 60)}. Tap to view anonymized request details.`;

    if (recipientUids.length > 0) {
      const batch = db.batch();
      for (const targetUid of recipientUids) {
        const notifRef = db.collection('users').doc(targetUid).collection('notifications').doc(`blood_${safeReqId}`);
        batch.set(notifRef, {
          notificationId: notifRef.id,
          id: notifRef.id,
          userId: targetUid,
          type: 'BLOOD_REQUEST',
          category: 'medical',
          priority: 'high',
          title,
          message: body,
          read: false,
          deepLink: '/blood',
          createdAt: FieldValue.serverTimestamp(),
          timestamp: FieldValue.serverTimestamp()
        }, { merge: true });
      }
      await batch.commit();
    }

    const pushOutcome = await sendFcmPushToUsers({
      uids: recipientUids,
      channelId: 'myjpg_blood_requests',
      title,
      body,
      deepLink: '/blood',
      category: 'medical',
      entityId: safeReqId,
      type: 'BLOOD_REQUEST'
    });

    return res.json({ success: true, matchedDonors: recipientUids.length, pushOutcome });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || 'Unable to notify matching donors.' });
  }
});

router.post('/admin/blood-banks', requireFirebaseUser, async (req, res) => {
  if (!isServerAdmin(res.locals.firebaseUser)) return res.status(403).json({ error: 'Administrator permission required.' });
  const b = req.body || {};
  if (!b.name || !b.phone) return res.status(400).json({ error: 'name and phone are required.' });
  const id = typeof b.id === 'string' && /^[a-zA-Z0-9_-]{3,80}$/.test(b.id) ? b.id : `bb-${Date.now()}`;
  const { db } = adminServices();
  const record = { ...b, id, lastVerifiedAt: new Date().toISOString().slice(0, 10), verificationStatus: 'verified' };
  await db.collection('blood_banks').doc(id).set(record, { merge: true });
  return res.json({ success: true, item: record });
});

router.post('/admin/blood-camps', requireFirebaseUser, async (req, res) => {
  if (!isServerAdmin(res.locals.firebaseUser)) return res.status(403).json({ error: 'Administrator permission required.' });
  const b = req.body || {};
  if (!b.title || !b.organizer || !b.venue || !b.date) return res.status(400).json({ error: 'title, organizer, venue, and date are required.' });
  const id = typeof b.id === 'string' && /^[a-zA-Z0-9_-]{3,80}$/.test(b.id) ? b.id : `bcamp-${Date.now()}`;
  const { db } = adminServices();
  const record = {
    ...b,
    id,
    expiryDate: String(b.expiryDate || b.date),
    sourceType: b.sourceType || 'Admin-listed',
    verificationStatus: 'verified'
  };
  await db.collection('blood_camps').doc(id).set(record, { merge: true });
  return res.json({ success: true, item: record });
});

// ==========================================
// 4. GOV EXTRAS, SHOPS EXTRAS, TRANSPORT & TOURISM
// ==========================================
router.get('/government-extras', async (_req, res) => {
  let bsk = [...VERIFIED_BSK_CENTRES];
  try {
    const { db } = adminServices();
    const snap = await db.collection('bsk_centres').limit(60).get();
    if (!snap.empty) {
      const m = new Map(bsk.map((c) => [c.id, c]));
      snap.docs.forEach((d) => m.set(d.id, { ...(d.data() as any), id: d.id }));
      bsk = Array.from(m.values());
    }
  } catch {
    // baseline
  }
  return res.json({
    bskCentres: bsk,
    electricityOffices: VERIFIED_ELECTRICITY_OFFICES
  });
});

router.get('/commerce-extras', async (_req, res) => {
  let waterSuppliers = [...VERIFIED_WATER_SUPPLIERS];
  let localHaats = [...VERIFIED_LOCAL_HAATS];
  try {
    const { db } = adminServices();
    const [wSnap, hSnap] = await Promise.all([
      db.collection('water_suppliers').limit(60).get(),
      db.collection('local_haats').limit(60).get()
    ]);
    wSnap.docs.forEach((d) => waterSuppliers.push({ ...(d.data() as any), id: d.id }));
    if (!hSnap.empty) {
      const m = new Map(localHaats.map((h) => [h.id, h]));
      hSnap.docs.forEach((d) => m.set(d.id, { ...(d.data() as any), id: d.id }));
      localHaats = Array.from(m.values());
    }
  } catch {
    // baseline
  }
  return res.json({ waterSuppliers, localHaats });
});

router.post('/admin/water-suppliers', requireFirebaseUser, async (req, res) => {
  if (!isServerAdmin(res.locals.firebaseUser)) return res.status(403).json({ error: 'Administrator permission required.' });
  const b = req.body || {};
  if (!b.name || !b.phone || !b.locality) return res.status(400).json({ error: 'name, phone, and locality are required.' });
  const id = typeof b.id === 'string' && /^[a-zA-Z0-9_-]{3,80}$/.test(b.id) ? b.id : `ws-${Date.now()}`;
  const { db } = adminServices();
  const record = { ...b, id, isVerified: true, lastVerifiedAt: new Date().toISOString().slice(0, 10) };
  await db.collection('water_suppliers').doc(id).set(record, { merge: true });
  return res.json({ success: true, item: record });
});

router.get('/public-transport', async (_req, res) => {
  return res.json({
    hubs: VERIFIED_PUBLIC_TRANSPORT_HUBS,
    officialLinks: {
      nbstc: 'https://www.nbstc.in/',
      ntes: 'https://enquiry.indianrail.gov.in/',
      railOne: 'https://www.indianrail.gov.in/'
    }
  });
});

router.get('/tourism', async (_req, res) => {
  let places = [...VERIFIED_TOURISM_PLACES];
  try {
    const { db } = adminServices();
    const snap = await db.collection('tourism_places').limit(60).get();
    if (!snap.empty) {
      const m = new Map(places.map((p) => [p.id, p]));
      snap.docs.forEach((d) => m.set(d.id, { ...(d.data() as any), id: d.id }));
      places = Array.from(m.values());
    }
  } catch {
    // baseline
  }
  return res.json({
    places,
    policeStations: VERIFIED_JALPAIGURI_POLICE_STATIONS,
    officialTourismUrl: 'https://www.wbtourism.gov.in/'
  });
});

router.post('/dining/update-request', requireFirebaseUser, async (req, res) => {
  const uid = res.locals.firebaseUser.uid;
  const { restaurantId, restaurantName, requestedFields, notes } = req.body || {};
  if (!restaurantId || !restaurantName || !requestedFields) {
    return res.status(400).json({ error: 'restaurantId, restaurantName, and requestedFields are required.' });
  }
  try {
    const { db } = adminServices();
    const id = `dupd_${Date.now()}_${uid.slice(0, 6)}`;
    const record = {
      id,
      restaurantId: String(restaurantId),
      restaurantName: String(restaurantName).slice(0, 140),
      requesterUid: uid,
      requesterName: String(res.locals.firebaseUser.name || res.locals.firebaseUser.email || 'Owner'),
      requestedFields,
      notes: typeof notes === 'string' ? notes.slice(0, 400) : '',
      status: 'pending',
      createdAt: new Date().toISOString()
    };
    await db.collection('dining_update_requests').doc(id).set(record);
    return res.status(201).json({ success: true, request: record });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || 'Unable to submit update request.' });
  }
});

router.patch('/workers/service-requests/:id/status', requireFirebaseUser, async (req, res) => {
  const id = String(req.params.id || '').trim();
  const nextStatus = String(req.body?.status || '').trim();
  const allowed = ['Pending', 'Accepted', 'In progress', 'Completed', 'Cancelled'];
  if (!allowed.includes(nextStatus)) {
    return res.status(400).json({ error: `Status must be one of: ${allowed.join(', ')}` });
  }
  try {
    const { db } = adminServices();
    const ref = db.collection('service_requests').doc(id);
    const snap = await ref.get();
    if (!snap.exists) return res.status(404).json({ error: 'Service request not found.' });
    const data = snap.data() || {};
    const uid = res.locals.firebaseUser.uid;
    const isAdmin = isServerAdmin(res.locals.firebaseUser);
    if (!isAdmin && data.requesterUid !== uid && data.workerOwnerUid !== uid) {
      return res.status(403).json({ error: 'Not authorized to update this service request.' });
    }
    await ref.set({ status: nextStatus, updatedAt: new Date().toISOString() }, { merge: true });

    if (data.requesterUid && nextStatus === 'Accepted') {
      await sendFcmPushToUsers({
        uids: [String(data.requesterUid)],
        channelId: 'myjpg_service_requests',
        title: `Service Request ${nextStatus}`,
        body: `${data.workerName || 'Service provider'} accepted your request.`,
        deepLink: '/workers',
        category: 'services',
        entityId: id,
        type: 'SERVICE_REQUEST_ACCEPTED'
      });
    }
    return res.json({ success: true, id, status: nextStatus });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || 'Failed to update service request status.' });
  }
});

router.post('/admin/local-haats', requireFirebaseUser, async (req, res) => {
  if (!isServerAdmin(res.locals.firebaseUser)) return res.status(403).json({ error: 'Administrator permission required.' });
  const b = req.body || {};
  if (!b.name || !b.locality || !b.daysOpen) return res.status(400).json({ error: 'name, locality, and daysOpen are required.' });
  const id = typeof b.id === 'string' && /^[a-zA-Z0-9_-]{3,80}$/.test(b.id) ? b.id : `haat-${Date.now()}`;
  const { db } = adminServices();
  const record = {
    ...b,
    id,
    commodities: Array.isArray(b.commodities) ? b.commodities : String(b.commodities || '').split(',').map((s) => s.trim()).filter(Boolean),
    lastVerifiedAt: new Date().toISOString().slice(0, 10)
  };
  await db.collection('local_haats').doc(id).set(record, { merge: true });
  return res.json({ success: true, item: record });
});

router.post('/admin/tourism', requireFirebaseUser, async (req, res) => {
  if (!isServerAdmin(res.locals.firebaseUser)) return res.status(403).json({ error: 'Administrator permission required.' });
  const b = req.body || {};
  if (!b.name || !b.category || !b.locality || !b.description) {
    return res.status(400).json({ error: 'name, category, locality, and description are required.' });
  }
  const id = typeof b.id === 'string' && /^[a-zA-Z0-9_-]{3,80}$/.test(b.id) ? b.id : `tour-${Date.now()}`;
  const { db } = adminServices();
  const record = { ...b, id, lastVerifiedAt: new Date().toISOString().slice(0, 10) };
  await db.collection('tourism_places').doc(id).set(record, { merge: true });
  return res.json({ success: true, item: record });
});

router.get('/admin/dining-update-requests', requireFirebaseUser, async (_req, res) => {
  if (!isServerAdmin(res.locals.firebaseUser)) return res.status(403).json({ error: 'Administrator permission required.' });
  try {
    const { db } = adminServices();
    const snap = await db.collection('dining_update_requests').orderBy('createdAt', 'desc').limit(80).get();
    return res.json({ items: snap.docs.map((d) => ({ ...(d.data() as any), id: d.id })) });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || 'Unable to load dining update requests.' });
  }
});

router.patch('/admin/dining-update-requests/:id', requireFirebaseUser, async (req, res) => {
  if (!isServerAdmin(res.locals.firebaseUser)) return res.status(403).json({ error: 'Administrator permission required.' });
  const id = String(req.params.id || '').trim();
  const status = String(req.body?.status || '').trim();
  if (!['approved', 'rejected', 'pending'].includes(status)) {
    return res.status(400).json({ error: 'status must be approved, rejected, or pending.' });
  }
  try {
    const { db } = adminServices();
    await db.collection('dining_update_requests').doc(id).set(
      {
        status,
        reviewedAt: new Date().toISOString(),
        reviewedBy: res.locals.firebaseUser.uid
      },
      { merge: true }
    );
    return res.json({ success: true, id, status });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || 'Unable to update request.' });
  }
});

router.get('/admin/service-requests', requireFirebaseUser, async (_req, res) => {
  if (!isServerAdmin(res.locals.firebaseUser)) return res.status(403).json({ error: 'Administrator permission required.' });
  try {
    const { db } = adminServices();
    const snap = await db.collection('service_requests').limit(80).get();
    return res.json({ items: snap.docs.map((d) => ({ ...(d.data() as any), id: d.id })) });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || 'Unable to load service requests.' });
  }
});

export const cityUpgradeRouter = router;
