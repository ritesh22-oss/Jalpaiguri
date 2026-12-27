import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import http from 'node:http';
import {
  CircuitBreaker,
  computeOtpHash,
  createOpenWaProvider,
  createWhatsAppOtpRouter,
  generateSixDigitOtp,
  normalizeIndianMobile,
  verifyOtpHashConstantTime,
  type OtpDeliveryProvider,
} from '../server/whatsappOtp.ts';
import { LimitError } from '../server/authUtils.ts';

const TEST_SECRET = '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';

function createMockDb() {
  const store = new Map<string, Map<string, any>>();
  const getCol = (name: string) => {
    if (!store.has(name)) store.set(name, new Map());
    return store.get(name)!;
  };
  const makeDocRef = (col: string, id: string) => ({
    __col: col,
    __id: id,
    get: async () => {
      const data = getCol(col).get(id);
      return { exists: data !== undefined, data: () => (data ? { ...data } : undefined) };
    },
    set: async (data: any, opts?: { merge?: boolean }) => {
      const c = getCol(col);
      c.set(id, opts?.merge && c.has(id) ? { ...c.get(id), ...data } : { ...data });
    },
    update: async (data: any) => {
      const c = getCol(col);
      const prev = c.get(id) || {};
      c.set(id, { ...prev, ...data });
    },
  });
  let txLock = Promise.resolve();
  const db = {
    collection: (name: string) => ({
      doc: (id: string) => makeDocRef(name, id),
    }),
    runTransaction: async <T,>(fn: (tx: any) => Promise<T>): Promise<T> => {
      let release!: () => void;
      const prev = txLock;
      txLock = new Promise<void>(r => {
        release = r;
      });
      await prev;
      try {
        const tx = {
          get: async (ref: any) => ref.get(),
          set: (ref: any, data: any, opts?: { merge?: boolean }) => {
            const c = getCol(ref.__col);
            c.set(ref.__id, opts?.merge && c.has(ref.__id) ? { ...c.get(ref.__id), ...data } : { ...data });
          },
          update: (ref: any, data: any) => {
            const c = getCol(ref.__col);
            c.set(ref.__id, { ...(c.get(ref.__id) || {}), ...data });
          },
        };
        return await fn(tx);
      } finally {
        release();
      }
    },
  };
  return { db, store };
}

function createMockAuth() {
  const usersByPhone = new Map<string, { uid: string; phoneNumber: string }>();
  const createdCustomTokens: Array<{ uid: string; claims?: Record<string, any> }> = [];
  const auth = {
    getUserByPhoneNumber: async (phone: string) => {
      const u = usersByPhone.get(phone);
      if (!u) throw Object.assign(new Error('not found'), { code: 'auth/user-not-found' });
      return u;
    },
    createUser: async ({ phoneNumber }: { phoneNumber: string }) => {
      const uid = `uid_${usersByPhone.size + 1}`;
      const u = { uid, phoneNumber };
      usersByPhone.set(phoneNumber, u);
      return u;
    },
    createCustomToken: async (uid: string, claims?: Record<string, any>) => {
      createdCustomTokens.push({ uid, claims });
      return `custom-token-${uid}`;
    },
    verifyIdToken: async (token: string) => {
      if (token === 'linked-caller') return { uid: 'existing-uid' };
      throw Object.assign(new Error('invalid'), { code: 'auth/invalid-id-token' });
    },
    updateUser: async (uid: string, data: { phoneNumber: string }) => {
      usersByPhone.set(data.phoneNumber, { uid, phoneNumber: data.phoneNumber });
    },
  };
  return { auth, usersByPhone, createdCustomTokens };
}

async function withServer(router: express.Router, fn: (baseUrl: string) => Promise<void>) {
  const app = express();
  app.use(express.json());
  app.use('/api/auth/whatsapp', router);
  const server = await new Promise<http.Server>(resolve => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });
  const addr = server.address() as { port: number };
  try {
    await fn(`http://127.0.0.1:${addr.port}/api/auth/whatsapp`);
  } finally {
    await new Promise<void>(resolve => server.close(() => resolve()));
  }
}

test('crypto OTP generation, HMAC binding, constant-time verify, and Indian phone validation', () => {
  const otp = generateSixDigitOtp();
  assert.match(otp, /^\d{6}$/);
  assert.equal(normalizeIndianMobile('9876543210'), '+919876543210');
  assert.equal(normalizeIndianMobile('+91 98765 43210'), '+919876543210');
  assert.throws(() => normalizeIndianMobile('5123456789'));
  assert.throws(() => normalizeIndianMobile('+14155552671'));

  const h1 = computeOtpHash('ch-1', '+919876543210', '123456', TEST_SECRET);
  const h2 = computeOtpHash('ch-2', '+919876543210', '123456', TEST_SECRET);
  assert.notEqual(h1, h2);
  assert.equal(verifyOtpHashConstantTime(h1, h1), true);
  assert.equal(verifyOtpHashConstantTime(h1, h2), false);
});

test('OpenWA provider calls documented X-API-Key header and send-text endpoint', async () => {
  const prev = {
    OPENWA_BASE_URL: process.env.OPENWA_BASE_URL,
    OPENWA_API_KEY: process.env.OPENWA_API_KEY,
    OPENWA_SESSION_ID: process.env.OPENWA_SESSION_ID,
  };
  process.env.OPENWA_BASE_URL = 'https://wa.internal.example/';
  process.env.OPENWA_API_KEY = 'secret-test-key';
  process.env.OPENWA_SESSION_ID = 'myjpg-main';

  let seenUrl = '';
  let seenHeader = '';
  let seenBody: any = null;

  const provider = createOpenWaProvider(async (url, init) => {
    seenUrl = String(url);
    seenHeader = String((init?.headers as Record<string, string>)['X-API-Key'] || '');
    seenBody = JSON.parse(String(init?.body || '{}'));
    return new Response(JSON.stringify({ id: 'msg-123' }), { status: 200 });
  });

  try {
    const res = await provider.sendOtp('+919876543210', '654321', 'idem-1');
    assert.equal(res.accepted, true);
    assert.equal(res.messageId, 'msg-123');
    assert.equal(seenUrl, 'https://wa.internal.example/api/sessions/myjpg-main/messages/send-text');
    assert.equal(seenHeader, 'secret-test-key');
    assert.equal(seenBody.chatId, '919876543210@c.us');
    assert.match(seenBody.text, /654321/);
  } finally {
    Object.assign(process.env, prev);
  }
});

test('request-otp rejects when disabled, missing consent, or invalid phone', async () => {
  const { db } = createMockDb();
  const { auth } = createMockAuth();
  const sent: string[] = [];
  const provider: OtpDeliveryProvider = {
    name: 'openwa',
    sendOtp: async (_d, code) => {
      sent.push(code);
      return { accepted: true, provider: 'openwa' };
    },
  };

  await withServer(
    createWhatsAppOtpRouter({
      services: () => ({ db, auth } as any),
      provider,
      rateLimiter: async () => {},
      isEnabled: () => false,
      getSecret: () => TEST_SECRET,
    }),
    async base => {
      const r = await fetch(`${base}/request-otp`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone: '+919876543210', consent: true }),
      });
      assert.equal(r.status, 503);
      assert.equal(sent.length, 0);
    }
  );

  await withServer(
    createWhatsAppOtpRouter({
      services: () => ({ db, auth } as any),
      provider,
      rateLimiter: async () => {},
      isEnabled: () => true,
      getSecret: () => TEST_SECRET,
    }),
    async base => {
      const noConsent = await fetch(`${base}/request-otp`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone: '+919876543210', consent: false }),
      });
      assert.equal(noConsent.status, 400);

      const badPhone = await fetch(`${base}/request-otp`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone: '12345', consent: true }),
      });
      assert.equal(badPhone.status, 400);
    }
  );
});

test('full OTP lifecycle: no plaintext storage, no leak, single-use, concurrent verify, expiry, lockout, no admin claim', async () => {
  const { db, store } = createMockDb();
  const { auth, createdCustomTokens } = createMockAuth();
  let lastCode = '';
  let now = 1_700_000_000_000;

  const provider: OtpDeliveryProvider = {
    name: 'openwa',
    sendOtp: async (_d, code) => {
      lastCode = code;
      return { accepted: true, provider: 'openwa' };
    },
  };

  await withServer(
    createWhatsAppOtpRouter({
      services: () => ({ db, auth } as any),
      provider,
      rateLimiter: async () => {},
      isEnabled: () => true,
      getSecret: () => TEST_SECRET,
      now: () => now,
    }),
    async base => {
      const reqRes = await fetch(`${base}/request-otp`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone: '9876543210', consent: true }),
      });
      assert.equal(reqRes.status, 200);
      const reqBody: any = await reqRes.json();
      assert.equal(reqBody.success, true);
      assert.equal(reqBody.deliveryStatus, 'queued');
      assert.equal(JSON.stringify(reqBody).includes(lastCode), false, 'OTP must never appear in API response');

      // Ensure stored challenge never contains plaintext OTP
      const storedDoc = store.get('_whatsappOtpChallenges')!.get(reqBody.challengeId);
      assert.equal(JSON.stringify(storedDoc).includes(lastCode), false, 'OTP must never be stored in plaintext');

      // Concurrent verification: only ONE may succeed
      const [v1, v2] = await Promise.all([
        fetch(`${base}/verify-otp`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ phone: '9876543210', challengeId: reqBody.challengeId, otp: lastCode }),
        }),
        fetch(`${base}/verify-otp`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ phone: '9876543210', challengeId: reqBody.challengeId, otp: lastCode }),
        }),
      ]);
      const statuses = [v1.status, v2.status].sort();
      assert.deepEqual(statuses, [200, 400]);
      assert.equal(createdCustomTokens.length, 1);
      assert.equal(createdCustomTokens[0].claims?.admin, undefined, 'WhatsApp OTP must never grant admin claim');

      // Resend invalidates previous challenge & enforces expiry after 5 minutes
      const ch2Res = await fetch(`${base}/resend-otp`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone: '9876543210', consent: true }),
      });
      const ch2: any = await ch2Res.json();
      const ch2Code = lastCode;

      now += 5 * 60 * 1000 + 1; // past TTL
      const expRes = await fetch(`${base}/verify-otp`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone: '9876543210', challengeId: ch2.challengeId, otp: ch2Code }),
      });
      assert.equal(expRes.status, 400);

      // Lockout after 5 wrong attempts
      const ch3Res = await fetch(`${base}/request-otp`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone: '9876543210', consent: true }),
      });
      const ch3: any = await ch3Res.json();
      const wrongCode = lastCode === '000000' ? '111111' : '000000';
      let lastStatus = 0;
      for (let i = 0; i < 5; i++) {
        const wrong = await fetch(`${base}/verify-otp`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ phone: '9876543210', challengeId: ch3.challengeId, otp: wrongCode }),
        });
        lastStatus = wrong.status;
      }
      assert.equal(lastStatus, 429);
    }
  );
});

test('rate limiter 429 and circuit breaker protect gateway', async () => {
  const { db } = createMockDb();
  const { auth } = createMockAuth();
  const cb = new CircuitBreaker(2, 60_000);
  const failingProvider: OtpDeliveryProvider = {
    name: 'openwa',
    sendOtp: async () => ({ accepted: false, provider: 'openwa', errorCode: 'gateway_unreachable' }),
  };

  await withServer(
    createWhatsAppOtpRouter({
      services: () => ({ db, auth } as any),
      provider: failingProvider,
      rateLimiter: async () => {
        throw new LimitError();
      },
      isEnabled: () => true,
      getSecret: () => TEST_SECRET,
      circuitBreaker: cb,
    }),
    async base => {
      const limited = await fetch(`${base}/request-otp`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone: '9876543210', consent: true }),
      });
      assert.equal(limited.status, 429);
    }
  );

  await withServer(
    createWhatsAppOtpRouter({
      services: () => ({ db, auth } as any),
      provider: failingProvider,
      rateLimiter: async () => {},
      isEnabled: () => true,
      getSecret: () => TEST_SECRET,
      circuitBreaker: cb,
    }),
    async base => {
      await fetch(`${base}/request-otp`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone: '9876543210', consent: true }),
      });
      await fetch(`${base}/request-otp`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone: '9876543210', consent: true }),
      });
      const open = await fetch(`${base}/request-otp`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone: '9876543210', consent: true }),
      });
      assert.equal(open.status, 503);
      const body: any = await open.json();
      assert.equal(body.code, 'GATEWAY_CIRCUIT_OPEN');
    }
  );
});
