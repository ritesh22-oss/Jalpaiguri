import assert from 'node:assert/strict';
import test from 'node:test';
import http from 'node:http';
import express from 'express';
import {
  createConnectRouter,
  getAuthorOpaqueId,
  SELF_DELETE_WINDOW_MS
} from '../server/connect';

interface StoredDoc {
  data: Record<string, any>;
  subcollections: Map<string, Map<string, StoredDoc>>;
}

function createInMemoryFirestore() {
  const collections = new Map<string, Map<string, StoredDoc>>();
  let autoId = 1;

  function ensureCollection(path: string) {
    let col = collections.get(path);
    if (!col) {
      col = new Map();
      collections.set(path, col);
    }
    return col;
  }

  function makeSnap(id: string, docRef: any, entry?: StoredDoc) {
    return {
      id,
      ref: docRef,
      exists: Boolean(entry),
      data: () => (entry ? structuredClone(entry.data) : undefined),
      get: (field: string) => (entry ? entry.data[field] : undefined)
    };
  }

  function makeDocRef(store: Map<string, StoredDoc>, id: string): any {
    const docRef: any = {
      id,
      async get() {
        return makeSnap(id, docRef, store.get(id));
      },
      async set(data: Record<string, any>, opts?: { merge?: boolean }) {
        const existing = store.get(id);
        if (opts?.merge && existing) {
          existing.data = { ...existing.data, ...structuredClone(data) };
        } else {
          store.set(id, {
            data: structuredClone(data),
            subcollections: existing?.subcollections || new Map()
          });
        }
      },
      async update(patch: Record<string, any>) {
        const existing = store.get(id);
        if (!existing) throw new Error(`Doc ${id} not found`);
        existing.data = { ...existing.data, ...structuredClone(patch) };
      },
      async delete() {
        store.delete(id);
      },
      collection(subName: string) {
        let existing = store.get(id);
        if (!existing) {
          existing = { data: {}, subcollections: new Map() };
          store.set(id, existing);
        }
        let subStore = existing.subcollections.get(subName);
        if (!subStore) {
          subStore = new Map();
          existing.subcollections.set(subName, subStore);
        }
        return makeCollectionRef(subStore);
      }
    };
    return docRef;
  }

  function makeQuery(store: Map<string, StoredDoc>, filters: Array<[string, string, any]> = [], limitN?: number, orderByField?: string, orderDir: 'asc' | 'desc' = 'asc') {
    const query: any = {
      where(field: string, op: string, value: any) {
        return makeQuery(store, [...filters, [field, op, value]], limitN, orderByField, orderDir);
      },
      orderBy(field: string, dir: 'asc' | 'desc' = 'asc') {
        return makeQuery(store, filters, limitN, field, dir);
      },
      limit(n: number) {
        return makeQuery(store, filters, n, orderByField, orderDir);
      },
      async get() {
        let entries = [...store.entries()].filter(([, entry]) =>
          filters.every(([field, op, value]) => {
            if (op === '==') return entry.data[field] === value;
            return false;
          })
        );
        if (orderByField) {
          entries.sort(([, a], [, b]) => {
            const av = a.data[orderByField] ?? '';
            const bv = b.data[orderByField] ?? '';
            if (av === bv) return 0;
            return orderDir === 'desc' ? (av > bv ? -1 : 1) : (av < bv ? -1 : 1);
          });
        }
        if (typeof limitN === 'number') entries = entries.slice(0, limitN);
        const docs = entries.map(([id, entry]) => makeSnap(id, makeDocRef(store, id), entry));
        return {
          empty: docs.length === 0,
          size: docs.length,
          docs,
          forEach(cb: (d: any) => void) {
            docs.forEach(cb);
          }
        };
      }
    };
    return query;
  }

  function makeCollectionRef(store: Map<string, StoredDoc>) {
    return {
      doc(id?: string) {
        return makeDocRef(store, id || `doc_${autoId++}`);
      },
      where(field: string, op: string, value: any) {
        return makeQuery(store, [[field, op, value]]);
      },
      orderBy(field: string, dir: 'asc' | 'desc' = 'asc') {
        return makeQuery(store, [], undefined, field, dir);
      },
      limit(n: number) {
        return makeQuery(store, [], n);
      },
      async get() {
        return makeQuery(store).get();
      }
    };
  }

  return {
    collections,
    collection(name: string) {
      return makeCollectionRef(ensureCollection(name));
    },
    async runTransaction<T>(fn: (tx: any) => Promise<T>): Promise<T> {
      const tx = {
        get: async (refOrQuery: any) => refOrQuery.get(),
        set: (ref: any, data: Record<string, any>, opts?: { merge?: boolean }) => {
          void ref.set(data, opts);
        },
        create: (ref: any, data: Record<string, any>) => {
          void ref.set(data);
        },
        update: (ref: any, patch: Record<string, any>) => {
          void ref.update(patch);
        },
        delete: (ref: any) => {
          void ref.delete();
        }
      };
      return fn(tx);
    }
  };
}

async function startTestServer(initialNowMs: number) {
  let currentNowMs = initialNowMs;
  const db = createInMemoryFirestore();
  const deletedMediaUrls: string[] = [];

  // Seed two citizen accounts
  const users = new Map<string, any>([
    ['owner-token', { uid: 'uid-owner', email: 'owner@example.com', email_verified: true }],
    ['other-token', { uid: 'uid-other', email: 'other@example.com', email_verified: true }],
    ['admin-token', { uid: 'uid-admin', email: 'riteshganguly0911@gmail.com', email_verified: true, admin: true }]
  ]);

  await db.collection('userPrivateCommunity').doc('uid-owner').set({
    uid: 'uid-owner',
    username: 'owner_jpg',
    normalizedUsername: 'owner_jpg',
    authorOpaqueId: getAuthorOpaqueId('uid-owner')
  });
  await db.collection('userPrivateCommunity').doc('uid-other').set({
    uid: 'uid-other',
    username: 'other_jpg',
    normalizedUsername: 'other_jpg',
    authorOpaqueId: getAuthorOpaqueId('uid-other')
  });
  await db.collection('userPrivateCommunity').doc('uid-admin').set({
    uid: 'uid-admin',
    username: 'admin_jpg',
    normalizedUsername: 'admin_jpg',
    authorOpaqueId: getAuthorOpaqueId('uid-admin')
  });

  const authMiddleware: express.RequestHandler = (req, res, next) => {
    const match = /^Bearer (.+)$/.exec(req.headers.authorization || '');
    const user = match ? users.get(match[1]) : undefined;
    if (!user) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    res.locals.firebaseUser = user;
    next();
  };

  const app = express();
  app.use(express.json());
  app.use(
    '/api/connect',
    createConnectRouter({
      services: () => ({ db: db as any }),
      authMiddleware,
      now: () => currentNowMs,
      deleteStorageObjectByUrl: async (url) => {
        if (url) deletedMediaUrls.push(url);
      }
    })
  );

  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, resolve));
  const address = server.address() as { port: number };
  const baseUrl = `http://127.0.0.1:${address.port}/api/connect`;

  return {
    baseUrl,
    db,
    deletedMediaUrls,
    setNowMs(nextMs: number) {
      currentNowMs = nextMs;
    },
    async close() {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  };
}

test('owner can delete post within 24 hours and cleans up bookmarks, subscribers, and media', async () => {
  const startMs = Date.parse('2026-12-24T00:00:00.000Z');
  const ctx = await startTestServer(startMs);
  try {
    // Create post with image
    const createRes = await fetch(`${ctx.baseUrl}/posts`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer owner-token'
      },
      body: JSON.stringify({
        title: 'Waterlogging near Station Road',
        content: 'Sharing a local update for commuters.',
        category: 'Local Updates',
        imageUrl: 'https://firebasestorage.googleapis.com/v0/b/myjpg-test/o/posts%2Fpic1.jpg?alt=media'
      })
    });
    assert.equal(createRes.status, 201);
    const { post } = await createRes.json();
    assert.ok(post.deleteDeadlineAt);

    // Other user saves bookmark & subscribes
    const saveRes = await fetch(`${ctx.baseUrl}/posts/${post.id}/bookmark`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer other-token' },
      body: JSON.stringify({ saved: true })
    });
    assert.equal(saveRes.status, 200);

    const subRes = await fetch(`${ctx.baseUrl}/posts/${post.id}/subscription`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer other-token' },
      body: JSON.stringify({ enabled: true })
    });
    assert.equal(subRes.status, 200);

    // Advance 23h59m — still inside 24-hour window
    ctx.setNowMs(startMs + SELF_DELETE_WINDOW_MS - 60_000);
    const delRes = await fetch(`${ctx.baseUrl}/posts/${post.id}`, {
      method: 'DELETE',
      headers: { Authorization: 'Bearer owner-token' }
    });
    assert.equal(delRes.status, 200);
    const delBody = await delRes.json();
    assert.equal(delBody.success, true);
    assert.equal(delBody.deletedBy, 'author');

    // Feed no longer includes deleted post
    const feedRes = await fetch(`${ctx.baseUrl}/posts`);
    const feedBody = await feedRes.json();
    assert.equal(feedBody.posts.length, 0);

    // Bookmarks cleaned up
    const bookmarksRes = await fetch(`${ctx.baseUrl}/bookmarks`, {
      headers: { Authorization: 'Bearer other-token' }
    });
    const bookmarksBody = await bookmarksRes.json();
    assert.deepEqual(bookmarksBody.postIds, []);

    // Subscribers cleaned up
    const subsSnap = await ctx.db.collection('communityPosts').doc(post.id).collection('subscribers').get();
    assert.equal(subsSnap.empty, true);

    // Media cleanup hook invoked
    assert.equal(ctx.deletedMediaUrls.length, 1);

    // Deleted post rejects single GET, comments, votes, reactions, and subscriptions
    assert.equal((await fetch(`${ctx.baseUrl}/posts/${post.id}`)).status, 410);
    assert.equal((await fetch(`${ctx.baseUrl}/posts/${post.id}/comments`)).status, 410);
    assert.equal(
      (
        await fetch(`${ctx.baseUrl}/posts/${post.id}/comments`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: 'Bearer other-token' },
          body: JSON.stringify({ content: 'Too late comment' })
        })
      ).status,
      410
    );
    assert.equal(
      (
        await fetch(`${ctx.baseUrl}/posts/${post.id}/vote`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: 'Bearer other-token' },
          body: JSON.stringify({ vote: 1 })
        })
      ).status,
      410
    );
    assert.equal(
      (
        await fetch(`${ctx.baseUrl}/posts/${post.id}/react`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: 'Bearer other-token' },
          body: JSON.stringify({ type: 'like' })
        })
      ).status,
      410
    );
    assert.equal(
      (
        await fetch(`${ctx.baseUrl}/posts/${post.id}/subscription`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: 'Bearer other-token' },
          body: JSON.stringify({ enabled: true })
        })
      ).status,
      410
    );
  } finally {
    await ctx.close();
  }
});

test('non-owner cannot delete post, and unauthenticated delete is rejected', async () => {
  const startMs = Date.parse('2026-12-24T00:00:00.000Z');
  const ctx = await startTestServer(startMs);
  try {
    const createRes = await fetch(`${ctx.baseUrl}/posts`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer owner-token' },
      body: JSON.stringify({ title: 'Best tea stall near Kadamtala', content: 'Drop recommendations!' })
    });
    const { post } = await createRes.json();

    // Unauthenticated
    const unauthRes = await fetch(`${ctx.baseUrl}/posts/${post.id}`, { method: 'DELETE' });
    assert.equal(unauthRes.status, 401);

    // Other user
    const otherRes = await fetch(`${ctx.baseUrl}/posts/${post.id}`, {
      method: 'DELETE',
      headers: { Authorization: 'Bearer other-token' }
    });
    assert.equal(otherRes.status, 403);
    const otherBody = await otherRes.json();
    assert.equal(otherBody.code, 'FORBIDDEN');

    // Post remains published
    assert.equal((await fetch(`${ctx.baseUrl}/posts/${post.id}`)).status, 200);
  } finally {
    await ctx.close();
  }
});

test('editing post does not reset 24-hour deletion window, expired self-delete is blocked, removal request works, and admin can still remove', async () => {
  const startMs = Date.parse('2026-12-24T00:00:00.000Z');
  const ctx = await startTestServer(startMs);
  try {
    const createRes = await fetch(`${ctx.baseUrl}/posts`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer owner-token' },
      body: JSON.stringify({ title: 'Original question title', content: 'Original content' })
    });
    const { post } = await createRes.json();
    const originalDeadline = post.deleteDeadlineAt;
    const originalCreatedAt = post.createdAt;

    // Advance 20 hours and edit post — must NOT reset createdAt or deadline
    ctx.setNowMs(startMs + 20 * 60 * 60 * 1000);
    const editRes = await fetch(`${ctx.baseUrl}/posts/${post.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer owner-token' },
      body: JSON.stringify({ title: 'Edited question title', content: 'Updated details' })
    });
    assert.equal(editRes.status, 200);
    const { post: editedPost } = await editRes.json();
    assert.equal(editedPost.createdAt, originalCreatedAt);
    assert.equal(editedPost.deleteDeadlineAt, originalDeadline);
    assert.equal(editedPost.isEdited, true);

    // Advance past 24 hours (24h + 1 minute) — owner tries to delete (even with forged client timestamp header/body)
    ctx.setNowMs(startMs + SELF_DELETE_WINDOW_MS + 60_000);
    const expiredDelRes = await fetch(`${ctx.baseUrl}/posts/${post.id}`, {
      method: 'DELETE',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer owner-token',
        'X-Client-Time': new Date(startMs).toISOString()
      },
      body: JSON.stringify({ clientNow: startMs, createdAt: new Date(ctx.setNowMs as any).toString() })
    });
    assert.equal(expiredDelRes.status, 403);
    const expiredBody = await expiredDelRes.json();
    assert.equal(expiredBody.code, 'DELETE_WINDOW_EXPIRED');

    // Submit removal request (privacy reason) and verify deduplication
    const req1 = await fetch(`${ctx.baseUrl}/posts/${post.id}/removal-request`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer owner-token' },
      body: JSON.stringify({ reason: 'privacy_removal', details: 'Contains personal phone detail.' })
    });
    assert.equal(req1.status, 201);
    const req1Body = await req1.json();
    assert.equal(req1Body.success, true);

    const req2 = await fetch(`${ctx.baseUrl}/posts/${post.id}/removal-request`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer owner-token' },
      body: JSON.stringify({ reason: 'privacy_removal', details: 'Duplicate submit' })
    });
    assert.equal(req2.status, 200);
    assert.equal((await req2.json()).alreadyRequested, true);

    // Admin sees removal request in moderation queue
    const reportsRes = await fetch(`${ctx.baseUrl}/admin/reports`, {
      headers: { Authorization: 'Bearer admin-token' }
    });
    assert.equal(reportsRes.status, 200);
    const { reports } = await reportsRes.json();
    assert.equal(reports.length, 1);
    assert.equal(reports[0].requestType, 'author_removal_request');
    assert.equal(reports[0].reason, 'privacy_removal');

    // Admin can still remove post after 24 hours
    const adminDelRes = await fetch(`${ctx.baseUrl}/posts/${post.id}`, {
      method: 'DELETE',
      headers: { Authorization: 'Bearer admin-token' }
    });
    assert.equal(adminDelRes.status, 200);
    const adminDelBody = await adminDelRes.json();
    assert.equal(adminDelBody.deletedBy, 'admin');
  } finally {
    await ctx.close();
  }
});
