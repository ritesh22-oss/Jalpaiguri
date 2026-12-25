import { createNotificationOnce } from './notificationRecord';
import { Router, Request, Response, RequestHandler } from 'express';
import crypto from 'crypto';
import { getStorage } from 'firebase-admin/storage';
import { adminServices, isFirestorePermissionError } from './firebaseAdmin';
import { requireFirebaseUser } from './phoneAuth';
import type {
  CommunityCategory,
  CommunityPost,
  CommunityComment,
  CommunityReport,
  CommunityReactionType,
  FeedSortOption
} from '../src/types/community';
import {
  validateUsernameFormat,
  moderateTextContent
} from '../src/utils/communityValidation';

// Authoritative server-enforced self-deletion window: 24 hours from original creation timestamp
export const SELF_DELETE_WINDOW_MS = 24 * 60 * 60 * 1000;

// Secret salt for calculating opaque author IDs (never exposes Firebase UIDs)
const COMMUNITY_SECRET = process.env.COMMUNITY_SECRET || 'myjpg_connect_community_jalpaiguri_2026';

export function getAuthorOpaqueId(uid: string): string {
  return 'usr_' + crypto.createHmac('sha256', COMMUNITY_SECRET).update(uid).digest('hex').slice(0, 16);
}

function isConnectAdmin(fbUser: any): boolean {
  return (
    fbUser?.admin === true ||
    (fbUser?.email_verified === true && fbUser?.email === 'riteshganguly0911@gmail.com')
  );
}

export function resolveCreatedAtMs(
  data: Record<string, any> | undefined,
  createTime?: { toMillis?: () => number } | null
): number | null {
  if (data) {
    if (
      typeof data.createdAtMs === 'number' &&
      Number.isFinite(data.createdAtMs) &&
      data.createdAtMs > 0
    ) {
      return data.createdAtMs;
    }
    const raw = data.createdAt;
    if (typeof raw === 'string' && raw.trim()) {
      const parsed = Date.parse(raw);
      if (Number.isFinite(parsed) && parsed > 0) return parsed;
    }
    if (raw && typeof raw.toMillis === 'function') {
      const ms = raw.toMillis();
      if (Number.isFinite(ms) && ms > 0) return ms;
    }
    if (typeof raw === 'number' && Number.isFinite(raw) && raw > 0) {
      return raw;
    }
  }
  if (createTime && typeof createTime.toMillis === 'function') {
    const ms = createTime.toMillis();
    if (Number.isFinite(ms) && ms > 0) return ms;
  }
  return null;
}

function formatPostResponse(docId: string, data: Record<string, any>, createTime?: any): CommunityPost {
  const createdAtMs = resolveCreatedAtMs(data, createTime);
  const deleteDeadlineAt =
    createdAtMs !== null ? new Date(createdAtMs + SELF_DELETE_WINDOW_MS).toISOString() : undefined;

  return {
    id: docId,
    authorUsername: data.authorUsername,
    authorOpaqueId: data.authorOpaqueId,
    title: data.title,
    content: data.content,
    category: data.category,
    imageUrl: data.imageUrl,
    thumbnailUrl: data.thumbnailUrl,
    gifUrl: data.gifUrl,
    poll: data.poll,
    upvotes: data.upvotes || 0,
    downvotes: data.downvotes || 0,
    score: (data.upvotes || 0) - (data.downvotes || 0),
    commentsCount: data.commentsCount || 0,
    reactionsCount: data.reactionsCount || {},
    status: data.status,
    isEdited: data.isEdited,
    createdAt: data.createdAt,
    ...(createdAtMs !== null ? { createdAtMs } : {}),
    updatedAt: data.updatedAt,
    ...(deleteDeadlineAt ? { deleteDeadlineAt } : {}),
    ...(data.deletedAt ? { deletedAt: data.deletedAt } : {}),
    ...(data.deletedBy ? { deletedBy: data.deletedBy } : {})
  };
}

function parseOwnedStorageObject(
  rawUrl: string | undefined,
  allowedBucket: string | undefined
): { bucket: string; objectPath: string } | null {
  if (!rawUrl || typeof rawUrl !== 'string' || !allowedBucket) return null;
  try {
    const parsed = new URL(rawUrl);
    if (parsed.hostname === 'firebasestorage.googleapis.com') {
      const match = /^\/v0\/b\/([^/]+)\/o\/([^/?]+)$/.exec(parsed.pathname);
      if (match && match[1] === allowedBucket) {
        return { bucket: match[1], objectPath: decodeURIComponent(match[2]) };
      }
    }
    if (parsed.hostname === 'storage.googleapis.com') {
      const parts = parsed.pathname.replace(/^\/+/, '').split('/');
      if (parts.length >= 2 && parts[0] === allowedBucket) {
        return { bucket: parts[0], objectPath: decodeURIComponent(parts.slice(1).join('/')) };
      }
    }
  } catch {
    return null;
  }
  return null;
}

async function defaultDeleteStorageObjectByUrl(imageUrl: string | undefined, app: any): Promise<void> {
  if (!imageUrl || !app) return;
  const configuredBucket =
    process.env.FIREBASE_STORAGE_BUCKET?.trim() ||
    (typeof app.options?.storageBucket === 'string' ? app.options.storageBucket.trim() : '');
  const target = parseOwnedStorageObject(imageUrl, configuredBucket || undefined);
  if (!target) return;
  try {
    await getStorage(app).bucket(target.bucket).file(target.objectPath).delete({ ignoreNotFound: true });
  } catch (err: any) {
    console.warn('[Connect media cleanup] skipped:', err?.code || err?.message || 'unknown');
  }
}

class PostHttpError extends Error {
  status: number;
  code: string;
  constructor(status: number, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

function isFirebaseCredentialError(err: any): boolean {
  const code = err?.code;
  const msg = String(err?.message || '');
  return (
    code === 16 ||
    code === 'UNAUTHENTICATED' ||
    code === 'app/invalid-credential' ||
    /UNAUTHENTICATED|invalid_grant|invalid authentication credentials|Could not load the default credentials/i.test(msg)
  );
}

export interface ConnectRouterDeps {
  services?: () => { db: FirebaseFirestore.Firestore; app?: any };
  authMiddleware?: RequestHandler;
  now?: () => number;
  deleteStorageObjectByUrl?: (imageUrl: string | undefined, app?: any) => Promise<void>;
}

export function createConnectRouter(deps: ConnectRouterDeps = {}) {
  const router = Router();
  const getServices = deps.services || adminServices;
  const authMiddleware = deps.authMiddleware || requireFirebaseUser;
  const now = deps.now || (() => Date.now());
  const deleteStorageObject = deps.deleteStorageObjectByUrl || defaultDeleteStorageObjectByUrl;

  async function cleanupPostArtifacts(
    db: FirebaseFirestore.Firestore,
    app: any,
    postId: string,
    imageUrl?: string,
    thumbnailUrl?: string
  ): Promise<void> {
    // 1. Remove post subscriber documents (prevents future notifications for deleted posts)
    try {
      const subsSnap = await db
        .collection('communityPosts')
        .doc(postId)
        .collection('subscribers')
        .limit(200)
        .get();
      if (subsSnap && !subsSnap.empty) {
        await Promise.all(
          subsSnap.docs.map((doc) => doc.ref.delete().catch(() => {}))
        );
      }
    } catch (err: any) {
      console.warn('[Connect cleanup subscribers] warning:', err?.message || err);
    }

    // 2. Remove saved/bookmarked references to this deleted post
    try {
      const bookmarksSnap = await db
        .collection('communityBookmarks')
        .where('postId', '==', postId)
        .limit(200)
        .get();
      if (bookmarksSnap && !bookmarksSnap.empty) {
        await Promise.all(
          bookmarksSnap.docs.map((doc) => doc.ref.delete().catch(() => {}))
        );
      }
    } catch (err: any) {
      console.warn('[Connect cleanup bookmarks] warning:', err?.message || err);
    }

    // 3. Best-effort cleanup of uploaded Storage media owned by this app's bucket
    const mediaUrls = [imageUrl, thumbnailUrl].filter(
      (u): u is string => typeof u === 'string' && u.length > 0
    );
    await Promise.all(mediaUrls.map((u) => deleteStorageObject(u, app).catch(() => {})));
  }

  // ==========================================
  // USERNAME REGISTRY & IDENTITY ENDPOINTS
  // ==========================================

  router.get('/check-username', async (req: Request, res: Response) => {
    try {
      const raw = String(req.query.username || '').trim();
      if (!raw) {
        return res.status(400).json({
          available: false,
          code: 'INVALID_USERNAME',
          error: 'Username parameter is required.'
        });
      }

      const formatCheck = validateUsernameFormat(raw);
      if (!formatCheck.valid) {
        return res.status(400).json({
          available: false,
          code: 'INVALID_USERNAME',
          reason: formatCheck.reason
        });
      }

      const normalized = raw.toLowerCase();
      const db = getServices().db;
      const docSnap = await db.collection('usernameRegistry').doc(normalized).get();

      if (docSnap.exists) {
        const alternatives = [
          `${normalized}_jpg`,
          `${normalized}_${Math.floor(Math.random() * 89 + 10)}`,
          `the_${normalized}`
        ];
        return res.json({
          available: false,
          code: 'USERNAME_TAKEN',
          reason: 'Username already taken. Try another one.',
          suggestions: alternatives
        });
      }

      return res.json({
        available: true,
        code: 'USERNAME_AVAILABLE',
        formatted: `@${raw}`
      });
    } catch (err: any) {
      if (isFirebaseCredentialError(err) || isFirestorePermissionError(err)) {
        console.warn('[Connect check-username] Firebase config/auth error:', err?.code || 'unknown');
        return res.status(503).json({
          available: false,
          code: 'FIREBASE_CONFIGURATION_ERROR',
          error: 'Username service could not authenticate with the database.'
        });
      }
      console.warn('[Connect check-username] error:', err?.message || err);
      return res.status(503).json({
        available: false,
        code: 'SERVICE_UNAVAILABLE',
        error: 'Failed to verify username availability.'
      });
    }
  });

  router.post('/claim-username', authMiddleware, async (req: Request, res: Response) => {
    try {
      const uid = res.locals.firebaseUser.uid;
      const rawUsername = String(req.body?.username || '').trim();

      const formatCheck = validateUsernameFormat(rawUsername);
      if (!formatCheck.valid) {
        return res.status(400).json({
          success: false,
          code: 'INVALID_USERNAME',
          error: formatCheck.reason
        });
      }

      const normalized = rawUsername.toLowerCase();
      const authorOpaqueId = getAuthorOpaqueId(uid);
      const db = getServices().db;

      const result = await db.runTransaction(async (tx) => {
        const userPrivateRef = db.collection('userPrivateCommunity').doc(uid);
        const userPrivateSnap = await tx.get(userPrivateRef);

        const existingData = userPrivateSnap.data();
        if (existingData?.username && existingData?.lastChangedAt) {
          const lastChanged = new Date(existingData.lastChangedAt).getTime();
          const thirtyDaysMs = 30 * 24 * 60 * 60 * 1000;
          if (now() - lastChanged < thirtyDaysMs && existingData.normalizedUsername !== normalized) {
            throw new Error('You can only change your username once every 30 days.');
          }
        }

        const registryRef = db.collection('usernameRegistry').doc(normalized);
        const registrySnap = await tx.get(registryRef);

        if (registrySnap.exists) {
          const regData = registrySnap.data();
          if (regData?.claimedByUid !== uid) {
            throw new Error('USERNAME_TAKEN: Username already taken. Try another one.');
          }
        }

        if (existingData?.normalizedUsername && existingData.normalizedUsername !== normalized) {
          const oldRegistryRef = db.collection('usernameRegistry').doc(existingData.normalizedUsername);
          tx.delete(oldRegistryRef);
        }

        const nowIso = new Date(now()).toISOString();

        tx.set(registryRef, {
          username: rawUsername,
          normalizedUsername: normalized,
          claimedByUid: uid,
          authorOpaqueId,
          claimedAt: existingData?.claimedAt || nowIso,
          updatedAt: nowIso
        });

        tx.set(
          userPrivateRef,
          {
            uid,
            username: rawUsername,
            normalizedUsername: normalized,
            authorOpaqueId,
            claimedAt: existingData?.claimedAt || nowIso,
            lastChangedAt: nowIso,
            updatedAt: nowIso
          },
          { merge: true }
        );

        return { username: rawUsername, authorOpaqueId };
      });

      return res.json({ success: true, code: 'USERNAME_REGISTERED', ...result });
    } catch (err: any) {
      const msg = String(err?.message || 'Failed to claim username.');
      if (msg.startsWith('USERNAME_TAKEN:') || msg.includes('already taken')) {
        return res.status(409).json({
          success: false,
          code: 'USERNAME_TAKEN',
          error: 'Username already taken. Try another one.'
        });
      }
      if (msg.includes('30 days')) {
        return res.status(400).json({
          success: false,
          code: 'USERNAME_CHANGE_COOLDOWN',
          error: msg
        });
      }
      if (isFirebaseCredentialError(err) || isFirestorePermissionError(err)) {
        console.warn('[Connect claim-username] Firebase config/auth error:', err?.code || 'unknown');
        return res.status(503).json({
          success: false,
          code: 'FIREBASE_CONFIGURATION_ERROR',
          error: 'Username service could not authenticate with the database.'
        });
      }
      console.warn('[Connect claim-username] error:', msg);
      return res.status(503).json({
        success: false,
        code: 'SERVICE_UNAVAILABLE',
        error: 'Could not reserve username right now. Please try again.'
      });
    }
  });

  router.get('/my-identity', authMiddleware, async (req: Request, res: Response) => {
    try {
      const uid = res.locals.firebaseUser.uid;
      const db = getServices().db;
      const snap = await db.collection('userPrivateCommunity').doc(uid).get();
      const serverNow = new Date(now()).toISOString();

      if (!snap.exists) {
        return res.json({ hasIdentity: false, serverNow });
      }

      const data = snap.data();
      return res.json({
        hasIdentity: true,
        username: data?.username,
        normalizedUsername: data?.normalizedUsername,
        authorOpaqueId: data?.authorOpaqueId,
        claimedAt: data?.claimedAt,
        lastChangedAt: data?.lastChangedAt,
        isSuspended: Boolean(data?.isSuspended),
        serverNow
      });
    } catch (err: any) {
      if (isFirestorePermissionError(err)) {
        return res.json({ hasIdentity: false, serverNow: new Date(now()).toISOString() });
      }
      return res.status(500).json({ error: 'Failed to retrieve community identity.' });
    }
  });

  // ==========================================
  // POSTS ENDPOINTS
  // ==========================================

  router.get('/posts', async (req: Request, res: Response) => {
    try {
      const db = getServices().db;
      const category = req.query.category as CommunityCategory | undefined;
      const sort = (req.query.sort as FeedSortOption) || 'trending';
      const limitNum = Math.min(Math.max(Number(req.query.limit) || 20, 1), 50);

      let query: FirebaseFirestore.Query = db.collection('communityPosts');
      query = query.where('status', '==', 'published');

      if (category && category !== 'General Discussion') {
        query = query.where('category', '==', category);
      }

      if (sort === 'latest') {
        query = query.orderBy('createdAt', 'desc');
      } else if (sort === 'top_today' || sort === 'top_week') {
        query = query.orderBy('score', 'desc');
      } else {
        query = query.orderBy('createdAt', 'desc');
      }

      query = query.limit(limitNum);

      const snapshot = await query.get();
      let posts: CommunityPost[] = [];

      snapshot.forEach((doc) => {
        posts.push(formatPostResponse(doc.id, doc.data(), doc.createTime));
      });

      const nowMs = now();
      if (sort === 'trending') {
        posts.sort((a, b) => {
          const ageHoursA = Math.max((nowMs - new Date(a.createdAt).getTime()) / (1000 * 60 * 60), 0.1);
          const ageHoursB = Math.max((nowMs - new Date(b.createdAt).getTime()) / (1000 * 60 * 60), 0.1);
          const rankA = (a.score + a.commentsCount * 0.5) / Math.pow(ageHoursA + 2, 1.25);
          const rankB = (b.score + b.commentsCount * 0.5) / Math.pow(ageHoursB + 2, 1.25);
          return rankB - rankA;
        });
      } else if (sort === 'unanswered') {
        posts = posts.filter((p) => p.commentsCount === 0);
      }

      return res.json({ posts, serverNow: new Date(nowMs).toISOString() });
    } catch (err: any) {
      if (isFirestorePermissionError(err)) {
        return res.json({ posts: [], serverNow: new Date(now()).toISOString() });
      }
      console.warn('[Connect get posts] error:', err?.message || err);
      return res.status(500).json({ error: 'Failed to retrieve posts.' });
    }
  });

  // Get single post (for deep links / notification detail views)
  router.get('/posts/:id', async (req: Request, res: Response) => {
    try {
      const db = getServices().db;
      const postId = req.params.id;
      const postSnap = await db.collection('communityPosts').doc(postId).get();
      const serverNow = new Date(now()).toISOString();

      if (!postSnap.exists) {
        return res.status(404).json({
          error: 'This post is no longer available.',
          code: 'POST_NOT_FOUND',
          serverNow
        });
      }

      const data = postSnap.data() || {};
      if (data.status !== 'published') {
        return res.status(410).json({
          error: 'This post has been deleted or removed from JPG Connect.',
          code: 'POST_UNAVAILABLE',
          status: data.status,
          serverNow
        });
      }

      return res.json({
        post: formatPostResponse(postSnap.id, data, postSnap.createTime),
        serverNow
      });
    } catch (err: any) {
      if (isFirestorePermissionError(err)) {
        return res.status(404).json({ error: 'Post unavailable.', code: 'POST_NOT_FOUND' });
      }
      return res.status(500).json({ error: 'Failed to load post.' });
    }
  });

  // Create new post
  router.post('/posts', authMiddleware, async (req: Request, res: Response) => {
    try {
      const uid = res.locals.firebaseUser.uid;
      const db = getServices().db;

      const userSnap = await db.collection('userPrivateCommunity').doc(uid).get();
      if (!userSnap.exists || !userSnap.data()?.username) {
        return res.status(403).json({
          error: 'You need to set a public username before posting.',
          code: 'IDENTITY_REQUIRED'
        });
      }

      const userData = userSnap.data()!;
      if (userData.isSuspended) {
        return res.status(403).json({
          error: 'Your account is currently restricted from creating new discussions.'
        });
      }

      const { title, content, category, imageUrl, gifUrl, poll } = req.body;

      if (!title || typeof title !== 'string' || title.trim().length < 3) {
        return res.status(400).json({ error: 'Post title must be at least 3 characters long.' });
      }

      const titleMod = moderateTextContent(title);
      if (!titleMod.clean) return res.status(400).json({ error: titleMod.reason });

      const contentMod = moderateTextContent(content || '');
      if (!contentMod.clean) return res.status(400).json({ error: contentMod.reason });

      const nowMs = now();
      const nowIso = new Date(nowMs).toISOString();
      const deleteDeadlineAt = new Date(nowMs + SELF_DELETE_WINDOW_MS).toISOString();
      const newPostRef = db.collection('communityPosts').doc();

      const postDoc: Omit<CommunityPost, 'userVote' | 'userReaction' | 'isSaved'> = {
        id: newPostRef.id,
        authorUsername: userData.username,
        authorOpaqueId: userData.authorOpaqueId,
        title: title.trim(),
        content: (content || '').trim(),
        category: category || 'General Discussion',
        ...(typeof imageUrl === 'string' && imageUrl.startsWith('http') ? { imageUrl } : {}),
        ...(typeof gifUrl === 'string' && gifUrl.startsWith('https://') ? { gifUrl } : {}),
        ...(poll && Array.isArray(poll.options) ? { poll } : {}),
        upvotes: 1,
        downvotes: 0,
        score: 1,
        commentsCount: 0,
        reactionsCount: {},
        status: 'published',
        createdAt: nowIso,
        createdAtMs: nowMs,
        updatedAt: nowIso
      };

      await newPostRef.set(postDoc);

      const voteRef = db.collection('communityVotes').doc(`${newPostRef.id}_${userData.authorOpaqueId}`);
      await voteRef.set({
        targetType: 'post',
        targetId: newPostRef.id,
        authorOpaqueId: userData.authorOpaqueId,
        vote: 1,
        createdAt: nowIso
      });

      return res.status(201).json({
        success: true,
        post: { ...postDoc, deleteDeadlineAt },
        serverNow: nowIso
      });
    } catch (err: any) {
      console.warn('[Connect create post] error:', err?.message || err);
      return res.status(500).json({ error: 'Failed to publish post.' });
    }
  });

  // Edit own post (server-enforced ownership; never resets createdAt / 24h deletion deadline)
  router.patch('/posts/:id', authMiddleware, async (req: Request, res: Response) => {
    try {
      const uid = res.locals.firebaseUser.uid;
      const postId = req.params.id;
      const { title, content } = req.body || {};

      if (typeof title !== 'string' || title.trim().length < 3) {
        return res.status(400).json({ error: 'Post title must be at least 3 characters long.' });
      }
      const cleanTitle = title.trim().slice(0, 150);
      const cleanContent = typeof content === 'string' ? content.trim().slice(0, 2000) : '';

      const titleMod = moderateTextContent(cleanTitle);
      if (!titleMod.clean) return res.status(400).json({ error: titleMod.reason });
      const contentMod = moderateTextContent(cleanContent);
      if (!contentMod.clean) return res.status(400).json({ error: contentMod.reason });

      const db = getServices().db;
      const userSnap = await db.collection('userPrivateCommunity').doc(uid).get();
      const authorOpaqueId = userSnap.data()?.authorOpaqueId || getAuthorOpaqueId(uid);

      const postRef = db.collection('communityPosts').doc(postId);
      const postSnap = await postRef.get();
      if (!postSnap.exists || postSnap.get('status') !== 'published') {
        return res.status(404).json({ error: 'Discussion not found or has been deleted.', code: 'POST_NOT_FOUND' });
      }

      const isOwner = postSnap.get('authorOpaqueId') === authorOpaqueId;
      if (!isOwner) {
        return res.status(403).json({ error: 'You can only edit your own posts.', code: 'FORBIDDEN' });
      }

      const updatedAt = new Date(now()).toISOString();
      // Explicitly omit createdAt / createdAtMs so editing never extends the 24-hour delete window
      await postRef.update({
        title: cleanTitle,
        content: cleanContent,
        isEdited: true,
        updatedAt
      });

      const mergedData = {
        ...(postSnap.data() || {}),
        title: cleanTitle,
        content: cleanContent,
        isEdited: true,
        updatedAt
      };

      return res.json({
        success: true,
        post: formatPostResponse(postId, mergedData, postSnap.createTime),
        serverNow: updatedAt
      });
    } catch (err: any) {
      console.warn('[Connect edit post] error:', err?.message || err);
      return res.status(500).json({ error: 'Failed to update post.' });
    }
  });

  // Delete own post (within 24h of server creation time) OR admin moderation removal at any time
  router.delete('/posts/:id', authMiddleware, async (req: Request, res: Response) => {
    try {
      const fbUser = res.locals.firebaseUser;
      const uid = fbUser.uid;
      const postId = req.params.id;
      const { db, app } = getServices();

      const userSnap = await db.collection('userPrivateCommunity').doc(uid).get();
      const authorOpaqueId = userSnap.data()?.authorOpaqueId || getAuthorOpaqueId(uid);
      const isAdmin = isConnectAdmin(fbUser);

      const postRef = db.collection('communityPosts').doc(postId);
      const postSnap = await postRef.get();
      const currentStatus = postSnap.exists ? postSnap.get('status') : null;
      if (!postSnap.exists || currentStatus === 'deleted' || currentStatus === 'removed') {
        return res.status(404).json({
          error: 'Discussion not found or already deleted.',
          code: 'POST_NOT_FOUND'
        });
      }

      const isOwner = postSnap.get('authorOpaqueId') === authorOpaqueId;
      if (!isOwner && !isAdmin) {
        return res.status(403).json({
          error: 'You can only delete your own posts.',
          code: 'FORBIDDEN'
        });
      }

      const nowMs = now();
      const nowIso = new Date(nowMs).toISOString();

      if (!isAdmin) {
        const createdAtMs = resolveCreatedAtMs(postSnap.data(), postSnap.createTime);
        if (createdAtMs === null) {
          return res.status(403).json({
            error: 'Unable to verify when this post was published. Please request removal instead.',
            code: 'DELETE_WINDOW_UNVERIFIED',
            serverNow: nowIso
          });
        }
        const deleteDeadlineAt = new Date(createdAtMs + SELF_DELETE_WINDOW_MS).toISOString();
        if (nowMs - createdAtMs > SELF_DELETE_WINDOW_MS) {
          return res.status(403).json({
            error: 'Posts can only be deleted within 24 hours of publishing. You can request removal instead.',
            code: 'DELETE_WINDOW_EXPIRED',
            serverNow: nowIso,
            deleteDeadlineAt
          });
        }
      }

      const deletedBy: 'admin' | 'author' = isAdmin ? 'admin' : 'author';
      const postData = postSnap.data() || {};

      await postRef.update({
        status: 'deleted',
        deletedAt: nowIso,
        deletedBy,
        updatedAt: nowIso
      });

      await cleanupPostArtifacts(db, app, postId, postData.imageUrl, postData.thumbnailUrl);

      return res.json({
        success: true,
        deletedId: postId,
        deletedBy,
        serverNow: nowIso
      });
    } catch (err: any) {
      console.warn('[Connect delete post] error:', err?.message || err);
      return res.status(500).json({ error: 'Failed to delete post.' });
    }
  });

  // Request removal for posts older than 24 hours (including privacy-related removal requests)
  router.post('/posts/:id/removal-request', authMiddleware, async (req: Request, res: Response) => {
    try {
      const uid = res.locals.firebaseUser.uid;
      const postId = req.params.id;
      const rawReason = String(req.body?.reason || 'author_removal').trim();
      const rawDetails = typeof req.body?.details === 'string' ? req.body.details.trim().slice(0, 500) : '';

      const allowedReasons = ['author_removal', 'privacy_removal', 'personal_info', 'other'];
      const reason = (allowedReasons.includes(rawReason) ? rawReason : 'author_removal') as CommunityReport['reason'];

      const db = getServices().db;
      const userSnap = await db.collection('userPrivateCommunity').doc(uid).get();
      const authorOpaqueId = userSnap.data()?.authorOpaqueId || getAuthorOpaqueId(uid);

      const postSnap = await db.collection('communityPosts').doc(postId).get();
      if (!postSnap.exists) {
        return res.status(404).json({ error: 'Post not found.', code: 'POST_NOT_FOUND' });
      }
      if (postSnap.get('status') !== 'published') {
        return res.status(410).json({
          error: 'This post has already been deleted or removed.',
          code: 'POST_UNAVAILABLE'
        });
      }

      const isOwner = postSnap.get('authorOpaqueId') === authorOpaqueId;
      if (!isOwner && reason !== 'privacy_removal' && reason !== 'personal_info') {
        return res.status(403).json({
          error: 'Only the post author can submit a general removal request. Use Report Post for other issues.',
          code: 'FORBIDDEN'
        });
      }

      // Deduplicate open removal requests by the same user for the same post
      const existingSnap = await db
        .collection('communityReports')
        .where('targetId', '==', postId)
        .where('reporterOpaqueId', '==', authorOpaqueId)
        .where('status', '==', 'open')
        .limit(5)
        .get();

      const hasOpenRemovalRequest = existingSnap.docs.some(
        (doc) => doc.data()?.requestType === 'author_removal_request'
      );
      if (hasOpenRemovalRequest) {
        return res.json({
          success: true,
          alreadyRequested: true,
          message: 'A removal request for this post is already pending moderator review.'
        });
      }

      const reportRef = db.collection('communityReports').doc();
      const nowIso = new Date(now()).toISOString();
      const reportDoc: CommunityReport = {
        id: reportRef.id,
        targetType: 'post',
        targetId: postId,
        requestType: 'author_removal_request',
        postTitle: typeof postSnap.get('title') === 'string' ? postSnap.get('title') : undefined,
        targetAuthorUsername:
          typeof postSnap.get('authorUsername') === 'string'
            ? postSnap.get('authorUsername')
            : undefined,
        reporterOpaqueId: authorOpaqueId,
        reason,
        details: rawDetails || undefined,
        status: 'open',
        createdAt: nowIso
      };

      await reportRef.set(reportDoc);
      return res.status(201).json({
        success: true,
        requestId: reportRef.id,
        message: 'Removal request submitted. Our moderators will review it promptly.'
      });
    } catch (err: any) {
      console.warn('[Connect removal request] error:', err?.message || err);
      return res.status(500).json({ error: 'Failed to submit removal request.' });
    }
  });

  // ==========================================
  // BOOKMARKS (SAVED POSTS)
  // ==========================================

  router.get('/bookmarks', authMiddleware, async (req: Request, res: Response) => {
    try {
      const uid = res.locals.firebaseUser.uid;
      const db = getServices().db;
      const snap = await db
        .collection('communityBookmarks')
        .where('uid', '==', uid)
        .limit(100)
        .get();

      const postIds: string[] = [];
      snap.forEach((doc) => {
        const pid = doc.data()?.postId;
        if (typeof pid === 'string' && pid) postIds.push(pid);
      });

      return res.json({ postIds });
    } catch (err: any) {
      if (isFirestorePermissionError(err)) return res.json({ postIds: [] });
      return res.status(500).json({ error: 'Failed to load saved posts.' });
    }
  });

  router.post('/posts/:id/bookmark', authMiddleware, async (req: Request, res: Response) => {
    try {
      const uid = res.locals.firebaseUser.uid;
      const postId = req.params.id;
      const shouldSave = req.body?.saved !== false;
      const db = getServices().db;
      const bookmarkRef = db.collection('communityBookmarks').doc(`${uid}_${postId}`);

      if (!shouldSave) {
        await bookmarkRef.delete();
        return res.json({ success: true, saved: false, postId });
      }

      const postSnap = await db.collection('communityPosts').doc(postId).get();
      if (!postSnap.exists) {
        return res.status(404).json({ error: 'Post not found.', code: 'POST_NOT_FOUND' });
      }
      if (postSnap.get('status') !== 'published') {
        return res.status(410).json({
          error: 'This post has been deleted and cannot be saved.',
          code: 'POST_UNAVAILABLE'
        });
      }

      await bookmarkRef.set({
        uid,
        postId,
        createdAt: new Date(now()).toISOString()
      });

      return res.json({ success: true, saved: true, postId });
    } catch (err: any) {
      console.warn('[Connect bookmark] error:', err?.message || err);
      return res.status(500).json({ error: 'Failed to update saved post.' });
    }
  });

  // Vote on a post
  router.post('/posts/:id/vote', authMiddleware, async (req: Request, res: Response) => {
    try {
      const uid = res.locals.firebaseUser.uid;
      const postId = req.params.id;
      const voteValue = Number(req.body?.vote);

      if (![1, -1, 0].includes(voteValue)) {
        return res.status(400).json({ error: 'Invalid vote value. Must be 1, -1, or 0.' });
      }

      const db = getServices().db;
      const userSnap = await db.collection('userPrivateCommunity').doc(uid).get();
      if (!userSnap.exists || !userSnap.data()?.authorOpaqueId) {
        return res.status(403).json({ error: 'Identity required to vote.', code: 'IDENTITY_REQUIRED' });
      }

      const authorOpaqueId = userSnap.data()!.authorOpaqueId;
      const postRef = db.collection('communityPosts').doc(postId);
      const voteRef = db.collection('communityVotes').doc(`${postId}_${authorOpaqueId}`);

      const result = await db.runTransaction(async (tx) => {
        const postSnap = await tx.get(postRef);
        if (!postSnap.exists) {
          throw new PostHttpError(404, 'POST_NOT_FOUND', 'Post not found.');
        }
        if (postSnap.get('status') !== 'published') {
          throw new PostHttpError(410, 'POST_UNAVAILABLE', 'This post has been deleted and can no longer receive votes.');
        }

        const voteSnap = await tx.get(voteRef);
        const previousVote = voteSnap.exists ? Number(voteSnap.data()?.vote || 0) : 0;

        if (previousVote === voteValue) {
          const pData = postSnap.data()!;
          return {
            upvotes: pData.upvotes || 0,
            downvotes: pData.downvotes || 0,
            score: (pData.upvotes || 0) - (pData.downvotes || 0),
            userVote: voteValue
          };
        }

        const postData = postSnap.data()!;
        let upvotes = postData.upvotes || 0;
        let downvotes = postData.downvotes || 0;

        if (previousVote === 1) upvotes = Math.max(upvotes - 1, 0);
        if (previousVote === -1) downvotes = Math.max(downvotes - 1, 0);

        if (voteValue === 1) upvotes += 1;
        if (voteValue === -1) downvotes += 1;

        const score = upvotes - downvotes;
        const updatedAt = new Date(now()).toISOString();

        tx.update(postRef, { upvotes, downvotes, score, updatedAt });

        if (voteValue === 0) {
          tx.delete(voteRef);
        } else {
          tx.set(voteRef, {
            targetType: 'post',
            targetId: postId,
            authorOpaqueId,
            vote: voteValue,
            updatedAt
          });
        }

        return { upvotes, downvotes, score, userVote: voteValue };
      });

      return res.json({ success: true, ...result });
    } catch (err: any) {
      if (err instanceof PostHttpError) {
        return res.status(err.status).json({ error: err.message, code: err.code });
      }
      return res.status(500).json({ error: err?.message || 'Failed to record vote.' });
    }
  });

  // React to post with emoji
  router.post('/posts/:id/react', authMiddleware, async (req: Request, res: Response) => {
    try {
      const uid = res.locals.firebaseUser.uid;
      const postId = req.params.id;
      const reactionType = req.body?.type as CommunityReactionType;

      const allowed: CommunityReactionType[] = ['like', 'love', 'laugh', 'helpful', 'surprise'];
      if (!allowed.includes(reactionType)) {
        return res.status(400).json({ error: 'Invalid reaction type.' });
      }

      const db = getServices().db;
      const userSnap = await db.collection('userPrivateCommunity').doc(uid).get();
      if (!userSnap.exists) {
        return res.status(403).json({ error: 'Identity required to react.' });
      }

      const authorOpaqueId = userSnap.data()!.authorOpaqueId;
      const postRef = db.collection('communityPosts').doc(postId);
      const reactRef = db.collection('communityReactions').doc(`${postId}_${authorOpaqueId}`);

      const result = await db.runTransaction(async (tx) => {
        const postSnap = await tx.get(postRef);
        if (!postSnap.exists) {
          throw new PostHttpError(404, 'POST_NOT_FOUND', 'Post not found.');
        }
        if (postSnap.get('status') !== 'published') {
          throw new PostHttpError(410, 'POST_UNAVAILABLE', 'This post has been deleted and can no longer receive reactions.');
        }

        const existingReactSnap = await tx.get(reactRef);
        const postData = postSnap.data()!;
        const reactionsCount = { ...(postData.reactionsCount || {}) };

        if (existingReactSnap.exists) {
          const prevType = existingReactSnap.data()?.type;
          if (prevType && reactionsCount[prevType]) {
            reactionsCount[prevType] = Math.max(reactionsCount[prevType] - 1, 0);
          }
        }

        reactionsCount[reactionType] = (reactionsCount[reactionType] || 0) + 1;

        tx.update(postRef, { reactionsCount });
        tx.set(reactRef, {
          targetType: 'post',
          targetId: postId,
          authorOpaqueId,
          type: reactionType,
          updatedAt: new Date(now()).toISOString()
        });

        return { reactionsCount, userReaction: reactionType };
      });

      return res.json({ success: true, ...result });
    } catch (err: any) {
      if (err instanceof PostHttpError) {
        return res.status(err.status).json({ error: err.message, code: err.code });
      }
      return res.status(500).json({ error: err?.message || 'Failed to record reaction.' });
    }
  });

  // ==========================================
  // THREADED COMMENTS ENDPOINTS
  // ==========================================

  router.get('/posts/:id/comments', async (req: Request, res: Response) => {
    try {
      const postId = req.params.id;
      const db = getServices().db;

      const postSnap = await db.collection('communityPosts').doc(postId).get();
      if (!postSnap.exists) {
        return res.status(404).json({
          comments: [],
          postUnavailable: true,
          code: 'POST_NOT_FOUND',
          error: 'This post is no longer available.'
        });
      }
      if (postSnap.get('status') !== 'published') {
        return res.status(410).json({
          comments: [],
          postUnavailable: true,
          code: 'POST_UNAVAILABLE',
          status: postSnap.get('status'),
          error: 'This post has been deleted and can no longer receive comments.'
        });
      }

      const snap = await db
        .collection('communityComments')
        .where('postId', '==', postId)
        .where('status', '==', 'published')
        .orderBy('createdAt', 'asc')
        .limit(100)
        .get();

      const commentsMap = new Map<string, CommunityComment>();
      const rootComments: CommunityComment[] = [];

      snap.forEach((doc) => {
        const data = doc.data();
        const comment: CommunityComment = {
          id: doc.id,
          postId: data.postId,
          parentCommentId: data.parentCommentId || null,
          authorUsername: data.authorUsername,
          authorOpaqueId: data.authorOpaqueId,
          content: data.content,
          gifUrl: data.gifUrl,
          upvotes: data.upvotes || 0,
          downvotes: data.downvotes || 0,
          score: (data.upvotes || 0) - (data.downvotes || 0),
          reactionsCount: data.reactionsCount || {},
          replies: [],
          repliesCount: 0,
          status: data.status,
          isEdited: data.isEdited,
          createdAt: data.createdAt,
          updatedAt: data.updatedAt
        };
        commentsMap.set(doc.id, comment);
      });

      commentsMap.forEach((comment) => {
        if (comment.parentCommentId && commentsMap.has(comment.parentCommentId)) {
          const parent = commentsMap.get(comment.parentCommentId)!;
          parent.replies = parent.replies || [];
          parent.replies.push(comment);
          parent.repliesCount = (parent.repliesCount || 0) + 1;
        } else {
          rootComments.push(comment);
        }
      });

      return res.json({ comments: rootComments, postUnavailable: false });
    } catch (err: any) {
      if (isFirestorePermissionError(err)) {
        return res.json({ comments: [], postUnavailable: false });
      }
      return res.status(500).json({ error: 'Failed to fetch comments.' });
    }
  });

  router
    .route('/posts/:id/subscription')
    .all(authMiddleware)
    .get(async (req, res) => {
      try {
        const db = getServices().db;
        const postSnap = await db.collection('communityPosts').doc(req.params.id).get();
        if (!postSnap.exists || postSnap.get('status') !== 'published') {
          return res.status(410).json({ enabled: false, postUnavailable: true, code: 'POST_UNAVAILABLE' });
        }
        const sub = db
          .collection('communityPosts')
          .doc(req.params.id)
          .collection('subscribers')
          .doc(res.locals.firebaseUser.uid);
        return res.json({ enabled: (await sub.get()).exists });
      } catch {
        return res.status(500).json({ error: 'Failed to check subscription.' });
      }
    })
    .post(async (req, res) => {
      try {
        const db = getServices().db;
        const post = db.collection('communityPosts').doc(req.params.id);
        const postSnap = await post.get();
        if (!postSnap.exists) {
          return res.status(404).json({ error: 'Post not found.', code: 'POST_NOT_FOUND' });
        }
        if (postSnap.get('status') !== 'published') {
          return res.status(410).json({
            error: 'This post has been deleted and can no longer be followed.',
            code: 'POST_UNAVAILABLE'
          });
        }
        if (typeof req.body?.enabled !== 'boolean') {
          return res.status(400).json({ error: 'Invalid subscription setting.' });
        }
        const sub = post.collection('subscribers').doc(res.locals.firebaseUser.uid);
        if (req.body.enabled) await sub.set({ createdAt: new Date(now()) });
        else await sub.delete();
        return res.json({ enabled: req.body.enabled });
      } catch {
        return res.status(500).json({ error: 'Failed to update subscription.' });
      }
    });

  router.post('/posts/:id/comments', authMiddleware, async (req: Request, res: Response) => {
    try {
      const uid = res.locals.firebaseUser.uid;
      const postId = req.params.id;
      const { content, parentCommentId, gifUrl } = req.body;

      if (!content && !gifUrl) {
        return res.status(400).json({ error: 'Comment must contain text or a GIF.' });
      }

      if (content) {
        const modCheck = moderateTextContent(content);
        if (!modCheck.clean) return res.status(400).json({ error: modCheck.reason });
      }

      const db = getServices().db;
      const userSnap = await db.collection('userPrivateCommunity').doc(uid).get();
      if (!userSnap.exists || !userSnap.data()?.username) {
        return res.status(403).json({ error: 'Identity required to comment.', code: 'IDENTITY_REQUIRED' });
      }

      const userData = userSnap.data()!;
      if (userData.isSuspended) {
        return res.status(403).json({ error: 'Your account is restricted from commenting.' });
      }

      const nowIso = new Date(now()).toISOString();
      const commentRef = db.collection('communityComments').doc();

      const commentDoc: CommunityComment = {
        id: commentRef.id,
        postId,
        parentCommentId: parentCommentId || null,
        authorUsername: userData.username,
        authorOpaqueId: userData.authorOpaqueId,
        content: (content || '').trim(),
        ...(typeof gifUrl === 'string' && gifUrl.startsWith('https://') ? { gifUrl } : {}),
        upvotes: 1,
        downvotes: 0,
        score: 1,
        reactionsCount: {},
        status: 'published',
        createdAt: nowIso,
        updatedAt: nowIso
      };

      const postRef = db.collection('communityPosts').doc(postId);
      await db.runTransaction(async (tx) => {
        const pSnap = await tx.get(postRef);
        if (!pSnap.exists) {
          throw new PostHttpError(404, 'POST_NOT_FOUND', 'Post does not exist.');
        }
        if (pSnap.get('status') !== 'published') {
          throw new PostHttpError(410, 'POST_UNAVAILABLE', 'This post has been deleted and can no longer receive comments.');
        }

        let recipientAuthor = pSnap.get('authorOpaqueId');
        if (parentCommentId) {
          const parent = await tx.get(db.collection('communityComments').doc(parentCommentId));
          if (parent.get('postId') !== postId || parent.get('status') !== 'published') {
            throw new PostHttpError(410, 'COMMENT_UNAVAILABLE', 'Comment unavailable.');
          }
          recipientAuthor = parent.get('authorOpaqueId');
        }
        if (recipientAuthor && recipientAuthor !== userData.authorOpaqueId) {
          const authors = await tx.get(
            db.collection('userPrivateCommunity').where('authorOpaqueId', '==', recipientAuthor).limit(1)
          );
          const recipient = authors.docs[0]?.id;
          if (recipient) {
            const notice = db.collection('users').doc(recipient).collection('notifications').doc(commentRef.id);
            tx.create(notice, {
              userId: recipient,
              type: 'COMMUNITY_REPLY',
              category: 'community',
              title: 'New reply in JPG Connect',
              message: 'Open the discussion to read the reply.',
              deepLink: '/connect-post-detail?id=' + encodeURIComponent(postId),
              read: false,
              actionType: '/connect-post-detail?id=' + encodeURIComponent(postId),
              createdAt: new Date(now())
            });
          }
        }
        const currentCount = pSnap.data()?.commentsCount || 0;
        if ((currentCount + 1) % 10 === 0) {
          tx.set(postRef.collection('milestones').doc(String(currentCount + 1)), {
            count: currentCount + 1,
            actor: uid,
            directAuthor: recipientAuthor || '',
            author: pSnap.get('authorOpaqueId')
          });
        }
        tx.update(postRef, {
          commentsCount: currentCount + 1,
          updatedAt: nowIso
        });

        tx.set(commentRef, commentDoc);
      });

      return res.status(201).json({ success: true, comment: commentDoc });
    } catch (err: any) {
      if (err instanceof PostHttpError) {
        return res.status(err.status).json({ error: err.message, code: err.code });
      }
      return res.status(500).json({ error: err?.message || 'Failed to submit comment.' });
    }
  });

  // ==========================================
  // REPORT CONTENT & SAFETY
  // ==========================================

  router.post('/report', authMiddleware, async (req: Request, res: Response) => {
    try {
      const uid = res.locals.firebaseUser.uid;
      const { targetType, targetId, reason, details } = req.body;

      if (!targetType || !targetId || !reason) {
        return res.status(400).json({ error: 'Target type, target ID, and reason are required.' });
      }

      const db = getServices().db;
      const authorOpaqueId = getAuthorOpaqueId(uid);

      let postTitle: string | undefined;
      let targetAuthorUsername: string | undefined;
      if (targetType === 'post') {
        const postSnap = await db.collection('communityPosts').doc(targetId).get().catch(() => null);
        if (postSnap?.exists) {
          postTitle = typeof postSnap.get('title') === 'string' ? postSnap.get('title') : undefined;
          targetAuthorUsername =
            typeof postSnap.get('authorUsername') === 'string'
              ? postSnap.get('authorUsername')
              : undefined;
        }
      }

      const reportRef = db.collection('communityReports').doc();
      const reportDoc: CommunityReport = {
        id: reportRef.id,
        targetType,
        targetId,
        requestType: 'report',
        ...(postTitle ? { postTitle } : {}),
        ...(targetAuthorUsername ? { targetAuthorUsername } : {}),
        reporterOpaqueId: authorOpaqueId,
        reason,
        details: typeof details === 'string' ? details.slice(0, 500) : undefined,
        status: 'open',
        createdAt: new Date(now()).toISOString()
      };

      await reportRef.set(reportDoc);
      return res.json({ success: true, message: 'Thank you. Your report has been submitted for review.' });
    } catch {
      return res.status(500).json({ error: 'Failed to record report.' });
    }
  });

  // ==========================================
  // CURATED FAMILY-SAFE GIFS
  // ==========================================

  const CURATED_REACTION_GIFS = [
    {
      id: 'gif-clap',
      title: 'Applause / Great Idea',
      url: 'https://media.giphy.com/media/26u4cqiYI30juCOGY/giphy.gif',
      previewUrl: 'https://media.giphy.com/media/26u4cqiYI30juCOGY/200w.gif',
      width: 480,
      height: 270
    },
    {
      id: 'gif-thumbs-up',
      title: 'Thumbs Up / Agreed',
      url: 'https://media.giphy.com/media/111ebonMs90YLu/giphy.gif',
      previewUrl: 'https://media.giphy.com/media/111ebonMs90YLu/200w.gif',
      width: 480,
      height: 270
    },
    {
      id: 'gif-thinking',
      title: 'Interesting Point',
      url: 'https://media.giphy.com/media/d3mlE7uhX8KFgEmY/giphy.gif',
      previewUrl: 'https://media.giphy.com/media/d3mlE7uhX8KFgEmY/200w.gif',
      width: 480,
      height: 270
    },
    {
      id: 'gif-celebrate',
      title: 'Joy / Celebration',
      url: 'https://media.giphy.com/media/artj92V8o75VPL7AeQ/giphy.gif',
      previewUrl: 'https://media.giphy.com/media/artj92V8o75VPL7AeQ/200w.gif',
      width: 480,
      height: 270
    },
    {
      id: 'gif-heart',
      title: 'Love Jalpaiguri',
      url: 'https://media.giphy.com/media/l4pTdcifPZLpDjL1e/giphy.gif',
      previewUrl: 'https://media.giphy.com/media/l4pTdcifPZLpDjL1e/200w.gif',
      width: 480,
      height: 270
    },
    {
      id: 'gif-curious',
      title: 'Curious / What Next',
      url: 'https://media.giphy.com/media/3o7bu3XilJ5BOiSGic/giphy.gif',
      previewUrl: 'https://media.giphy.com/media/3o7bu3XilJ5BOiSGic/200w.gif',
      width: 480,
      height: 270
    }
  ];

  router.get('/gifs', (_req: Request, res: Response) => {
    return res.json({ gifs: CURATED_REACTION_GIFS });
  });

  // ==========================================
  // ADMIN MODERATION ENDPOINTS
  // ==========================================

  router.use('/admin', authMiddleware, (_req, res, next) => {
    if (isConnectAdmin(res.locals.firebaseUser)) return next();
    res.sendStatus(403);
  });

  router.get('/admin/reports', authMiddleware, async (_req: Request, res: Response) => {
    try {
      const db = getServices().db;
      const snap = await db.collection('communityReports').where('status', '==', 'open').limit(50).get();

      const reports: CommunityReport[] = [];
      snap.forEach((doc) => {
        reports.push({ id: doc.id, ...(doc.data() as any) });
      });

      return res.json({ reports });
    } catch (err: any) {
      if (isFirestorePermissionError(err)) return res.json({ reports: [] });
      return res.status(500).json({ error: 'Failed to retrieve reports.' });
    }
  });

  router.post('/admin/moderate', authMiddleware, async (req: Request, res: Response) => {
    try {
      const { reportId, targetType, targetId, action } = req.body;
      const { db, app } = getServices();

      if (!['dismiss', 'remove_content', 'quarantine'].includes(action)) return res.sendStatus(400);
      if (action !== 'dismiss') {
        if (!['post', 'comment'].includes(targetType)) return res.sendStatus(400);
        const ref = db
          .collection(targetType === 'post' ? 'communityPosts' : 'communityComments')
          .doc(targetId);
        const target = await ref.get();
        if (!target.exists) return res.sendStatus(404);
        const nextStatus = action === 'remove_content' ? 'removed' : 'quarantined';
        const nowIso = new Date(now()).toISOString();
        await ref.update({
          status: nextStatus,
          ...(action === 'remove_content' ? { deletedAt: nowIso, deletedBy: 'admin' } : {}),
          updatedAt: nowIso
        });

        if (targetType === 'post' && action === 'remove_content') {
          await cleanupPostArtifacts(
            db,
            app,
            targetId,
            target.get('imageUrl'),
            target.get('thumbnailUrl')
          );
        }

        const owner = await db
          .collection('userPrivateCommunity')
          .where('authorOpaqueId', '==', target.get('authorOpaqueId'))
          .limit(1)
          .get();
        if (!owner.empty) {
          await createNotificationOnce(
            db
              .collection('users')
              .doc(owner.docs[0].id)
              .collection('notifications')
              .doc('moderation_' + targetType + '_' + targetId + '_' + nextStatus),
            {
              type: 'COMMUNITY_MODERATION',
              category: 'community',
              title: 'JPG Connect moderation update',
              message: 'Your ' + targetType + ' was ' + nextStatus + '.',
              deepLink: '/notifications'
            }
          );
        }
      }

      if (reportId) {
        await db.collection('communityReports').doc(reportId).update({
          status: action === 'dismiss' ? 'dismissed' : 'actioned',
          reviewedAt: new Date(now()).toISOString()
        });
      }

      return res.json({ success: true, message: `Action ${action} executed.` });
    } catch {
      return res.status(500).json({ error: 'Moderation action failed.' });
    }
  });

  return router;
}

export const connectRouter = createConnectRouter();
