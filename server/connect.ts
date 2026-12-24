import { createNotificationOnce } from './notificationRecord';
import { Router, Request, Response } from 'express';
import crypto from 'crypto';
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

export const connectRouter = Router();

// Secret salt for calculating opaque author IDs (never exposes Firebase UIDs)
const COMMUNITY_SECRET = process.env.COMMUNITY_SECRET || 'myjpg_connect_community_jalpaiguri_2026';

export function getAuthorOpaqueId(uid: string): string {
  return 'usr_' + crypto.createHmac('sha256', COMMUNITY_SECRET).update(uid).digest('hex').slice(0, 16);
}

import {
  validateUsernameFormat,
  moderateTextContent,
  RESERVED_USERNAMES
} from '../src/utils/communityValidation';

// ==========================================
// USERNAME REGISTRY & IDENTITY ENDPOINTS
// ==========================================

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

// Check username availability
connectRouter.get('/check-username', async (req: Request, res: Response) => {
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
    const db = adminServices().db;
    const docSnap = await db.collection('usernameRegistry').doc(normalized).get();

    if (docSnap.exists) {
      // Suggest alternatives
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

// Claim / Set Username
connectRouter.post('/claim-username', requireFirebaseUser, async (req: Request, res: Response) => {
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
    const db = adminServices().db;

    // Run transaction to ensure atomic reservation
    const result = await db.runTransaction(async (tx) => {
      // 1. Check existing user private community profile
      const userPrivateRef = db.collection('userPrivateCommunity').doc(uid);
      const userPrivateSnap = await tx.get(userPrivateRef);

      const existingData = userPrivateSnap.data();
      if (existingData?.username && existingData?.lastChangedAt) {
        const lastChanged = new Date(existingData.lastChangedAt).getTime();
        const thirtyDaysMs = 30 * 24 * 60 * 60 * 1000;
        if (Date.now() - lastChanged < thirtyDaysMs && existingData.normalizedUsername !== normalized) {
          throw new Error('You can only change your username once every 30 days.');
        }
      }

      // 2. Check registry document
      const registryRef = db.collection('usernameRegistry').doc(normalized);
      const registrySnap = await tx.get(registryRef);

      if (registrySnap.exists) {
        const regData = registrySnap.data();
        if (regData?.claimedByUid !== uid) {
          throw new Error('USERNAME_TAKEN: Username already taken. Try another one.');
        }
      }

      // 3. If user had an older different username, release the previous registry slot
      if (existingData?.normalizedUsername && existingData.normalizedUsername !== normalized) {
        const oldRegistryRef = db.collection('usernameRegistry').doc(existingData.normalizedUsername);
        tx.delete(oldRegistryRef);
      }

      const nowIso = new Date().toISOString();

      // 4. Reserve registry slot
      tx.set(registryRef, {
        username: rawUsername,
        normalizedUsername: normalized,
        claimedByUid: uid,
        authorOpaqueId,
        claimedAt: existingData?.claimedAt || nowIso,
        updatedAt: nowIso
      });

      // 5. Update private user record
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

// Get current user's community identity
connectRouter.get('/my-identity', requireFirebaseUser, async (req: Request, res: Response) => {
  try {
    const uid = res.locals.firebaseUser.uid;
    const db = adminServices().db;
    const snap = await db.collection('userPrivateCommunity').doc(uid).get();

    if (!snap.exists) {
      return res.json({ hasIdentity: false });
    }

    const data = snap.data();
    return res.json({
      hasIdentity: true,
      username: data?.username,
      normalizedUsername: data?.normalizedUsername,
      authorOpaqueId: data?.authorOpaqueId,
      claimedAt: data?.claimedAt,
      lastChangedAt: data?.lastChangedAt,
      isSuspended: Boolean(data?.isSuspended)
    });
  } catch (err: any) {
    if (isFirestorePermissionError(err)) {
      return res.json({ hasIdentity: false });
    }
    return res.status(500).json({ error: 'Failed to retrieve community identity.' });
  }
});

// ==========================================
// POSTS ENDPOINTS
// ==========================================

// Get feed posts
connectRouter.get('/posts', async (req: Request, res: Response) => {
  try {
    const db = adminServices().db;
    const category = req.query.category as CommunityCategory | undefined;
    const sort = (req.query.sort as FeedSortOption) || 'trending';
    const limitNum = Math.min(Math.max(Number(req.query.limit) || 20, 1), 50);

    let query: FirebaseFirestore.Query = db.collection('communityPosts');

    // Only published posts
    query = query.where('status', '==', 'published');

    if (category && category !== 'General Discussion') {
      query = query.where('category', '==', category);
    }

    // Sort order
    if (sort === 'latest') {
      query = query.orderBy('createdAt', 'desc');
    } else if (sort === 'top_today' || sort === 'top_week') {
      query = query.orderBy('score', 'desc');
    } else {
      // Default trending
      query = query.orderBy('createdAt', 'desc');
    }

    query = query.limit(limitNum);

    const snapshot = await query.get();
    let posts: CommunityPost[] = [];

    snapshot.forEach((doc) => {
      const data = doc.data();
      posts.push({
        id: doc.id,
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
        updatedAt: data.updatedAt
      });
    });

    // Trending ranking algorithm
    if (sort === 'trending') {
      const nowMs = Date.now();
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

    return res.json({ posts });
  } catch (err: any) {
    if (isFirestorePermissionError(err)) {
      return res.json({ posts: [] });
    }
    console.warn('[Connect get posts] error:', err?.message || err);
    return res.status(500).json({ error: 'Failed to retrieve posts.' });
  }
});

// Create new post
connectRouter.post('/posts', requireFirebaseUser, async (req: Request, res: Response) => {
  try {
    const uid = res.locals.firebaseUser.uid;
    const db = adminServices().db;

    // 1. Verify user identity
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

    // 2. Moderation checks
    const titleMod = moderateTextContent(title);
    if (!titleMod.clean) return res.status(400).json({ error: titleMod.reason });

    const contentMod = moderateTextContent(content || '');
    if (!contentMod.clean) return res.status(400).json({ error: contentMod.reason });

    const nowIso = new Date().toISOString();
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
      upvotes: 1, // Author automatic upvote
      downvotes: 0,
      score: 1,
      commentsCount: 0,
      reactionsCount: {},
      status: 'published',
      createdAt: nowIso,
      updatedAt: nowIso
    };

    await newPostRef.set(postDoc);

    // Record author's upvote in communityVotes
    const voteRef = db.collection('communityVotes').doc(`${newPostRef.id}_${userData.authorOpaqueId}`);
    await voteRef.set({
      targetType: 'post',
      targetId: newPostRef.id,
      authorOpaqueId: userData.authorOpaqueId,
      vote: 1,
      createdAt: nowIso
    });

    return res.status(201).json({ success: true, post: postDoc });
  } catch (err: any) {
    console.warn('[Connect create post] error:', err?.message || err);
    return res.status(500).json({ error: 'Failed to publish post.' });
  }
});

// Edit own post (server-enforced ownership + re-moderation)
connectRouter.patch('/posts/:id', requireFirebaseUser, async (req: Request, res: Response) => {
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

    const db = adminServices().db;
    const userSnap = await db.collection('userPrivateCommunity').doc(uid).get();
    const authorOpaqueId = userSnap.data()?.authorOpaqueId || getAuthorOpaqueId(uid);

    const postRef = db.collection('communityPosts').doc(postId);
    const postSnap = await postRef.get();
    if (!postSnap.exists || postSnap.get('status') === 'deleted') {
      return res.status(404).json({ error: 'Discussion not found or has been deleted.' });
    }

    const isOwner = postSnap.get('authorOpaqueId') === authorOpaqueId;
    if (!isOwner) {
      return res.status(403).json({ error: 'You can only edit your own posts.' });
    }

    const updatedAt = new Date().toISOString();
    await postRef.update({
      title: cleanTitle,
      content: cleanContent,
      isEdited: true,
      updatedAt
    });

    return res.json({
      success: true,
      post: {
        id: postId,
        ...postSnap.data(),
        title: cleanTitle,
        content: cleanContent,
        isEdited: true,
        updatedAt
      }
    });
  } catch (err: any) {
    console.warn('[Connect edit post] error:', err?.message || err);
    return res.status(500).json({ error: 'Failed to update post.' });
  }
});

// Delete own post (or admin) — soft delete prevents further comments/reactions and preserves integrity
connectRouter.delete('/posts/:id', requireFirebaseUser, async (req: Request, res: Response) => {
  try {
    const fbUser = res.locals.firebaseUser;
    const uid = fbUser.uid;
    const postId = req.params.id;
    const db = adminServices().db;

    const userSnap = await db.collection('userPrivateCommunity').doc(uid).get();
    const authorOpaqueId = userSnap.data()?.authorOpaqueId || getAuthorOpaqueId(uid);
    const isAdmin =
      fbUser.admin === true ||
      (fbUser.email_verified && fbUser.email === 'riteshganguly0911@gmail.com');

    const postRef = db.collection('communityPosts').doc(postId);
    const postSnap = await postRef.get();
    if (!postSnap.exists || postSnap.get('status') === 'deleted') {
      return res.status(404).json({ error: 'Discussion not found or already deleted.' });
    }

    if (postSnap.get('authorOpaqueId') !== authorOpaqueId && !isAdmin) {
      return res.status(403).json({ error: 'You can only delete your own posts.' });
    }

    const deletedAt = new Date().toISOString();
    await postRef.update({
      status: 'deleted',
      deletedAt,
      updatedAt: deletedAt
    });

    return res.json({ success: true, deletedId: postId });
  } catch (err: any) {
    console.warn('[Connect delete post] error:', err?.message || err);
    return res.status(500).json({ error: 'Failed to delete post.' });
  }
});

// Vote on a post
connectRouter.post('/posts/:id/vote', requireFirebaseUser, async (req: Request, res: Response) => {
  try {
    const uid = res.locals.firebaseUser.uid;
    const postId = req.params.id;
    const voteValue = Number(req.body?.vote); // 1, -1, or 0 (cancel)

    if (![1, -1, 0].includes(voteValue)) {
      return res.status(400).json({ error: 'Invalid vote value. Must be 1, -1, or 0.' });
    }

    const db = adminServices().db;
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
        throw new Error('Post not found.');
      }

      const voteSnap = await tx.get(voteRef);
      const previousVote = voteSnap.exists ? Number(voteSnap.data()?.vote || 0) : 0;

      if (previousVote === voteValue) {
        // No change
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

      // Undo previous vote
      if (previousVote === 1) upvotes = Math.max(upvotes - 1, 0);
      if (previousVote === -1) downvotes = Math.max(downvotes - 1, 0);

      // Apply new vote
      if (voteValue === 1) upvotes += 1;
      if (voteValue === -1) downvotes += 1;

      const score = upvotes - downvotes;

      tx.update(postRef, {
        upvotes,
        downvotes,
        score,
        updatedAt: new Date().toISOString()
      });

      if (voteValue === 0) {
        tx.delete(voteRef);
      } else {
        tx.set(voteRef, {
          targetType: 'post',
          targetId: postId,
          authorOpaqueId,
          vote: voteValue,
          updatedAt: new Date().toISOString()
        });
      }

      return { upvotes, downvotes, score, userVote: voteValue };
    });

    return res.json({ success: true, ...result });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || 'Failed to record vote.' });
  }
});

// React to post with emoji
connectRouter.post('/posts/:id/react', requireFirebaseUser, async (req: Request, res: Response) => {
  try {
    const uid = res.locals.firebaseUser.uid;
    const postId = req.params.id;
    const reactionType = req.body?.type as CommunityReactionType;

    const allowed: CommunityReactionType[] = ['like', 'love', 'laugh', 'helpful', 'surprise'];
    if (!allowed.includes(reactionType)) {
      return res.status(400).json({ error: 'Invalid reaction type.' });
    }

    const db = adminServices().db;
    const userSnap = await db.collection('userPrivateCommunity').doc(uid).get();
    if (!userSnap.exists) {
      return res.status(403).json({ error: 'Identity required to react.' });
    }

    const authorOpaqueId = userSnap.data()!.authorOpaqueId;
    const postRef = db.collection('communityPosts').doc(postId);
    const reactRef = db.collection('communityReactions').doc(`${postId}_${authorOpaqueId}`);

    const result = await db.runTransaction(async (tx) => {
      const postSnap = await tx.get(postRef);
      if (!postSnap.exists) throw new Error('Post not found');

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
        updatedAt: new Date().toISOString()
      });

      return { reactionsCount, userReaction: reactionType };
    });

    return res.json({ success: true, ...result });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || 'Failed to record reaction.' });
  }
});

// ==========================================
// THREADED COMMENTS ENDPOINTS
// ==========================================

// Get comments for a post (with nested replies)
connectRouter.get('/posts/:id/comments', async (req: Request, res: Response) => {
  try {
    const postId = req.params.id;
    const db = adminServices().db;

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

    // Assemble threaded tree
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

    return res.json({ comments: rootComments });
  } catch (err: any) {
    if (isFirestorePermissionError(err)) {
      return res.json({ comments: [] });
    }
    return res.status(500).json({ error: 'Failed to fetch comments.' });
  }
});

// Add comment or reply
connectRouter.route('/posts/:id/subscription')
  .all(requireFirebaseUser)
  .get(async (req,res) => {
    const sub = adminServices().db.collection('communityPosts').doc(req.params.id).collection('subscribers').doc(res.locals.firebaseUser.uid);
    res.json({enabled:(await sub.get()).exists});
  })
  .post(async (req,res) => {
    const post = adminServices().db.collection('communityPosts').doc(req.params.id);
    if ((await post.get()).get('status') !== 'published' || typeof req.body?.enabled !== 'boolean') return res.sendStatus(400);
    const sub = post.collection('subscribers').doc(res.locals.firebaseUser.uid);
    if (req.body.enabled) await sub.set({createdAt:new Date()});
    else await sub.delete();
    res.json({enabled:req.body.enabled});
  });

connectRouter.post('/posts/:id/comments', requireFirebaseUser, async (req: Request, res: Response) => {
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

    const db = adminServices().db;
    const userSnap = await db.collection('userPrivateCommunity').doc(uid).get();
    if (!userSnap.exists || !userSnap.data()?.username) {
      return res.status(403).json({ error: 'Identity required to comment.', code: 'IDENTITY_REQUIRED' });
    }

    const userData = userSnap.data()!;
    if (userData.isSuspended) {
      return res.status(403).json({ error: 'Your account is restricted from commenting.' });
    }

    const nowIso = new Date().toISOString();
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

    // Increment post comment counter
    const postRef = db.collection('communityPosts').doc(postId);
    await db.runTransaction(async (tx) => {
      const pSnap = await tx.get(postRef);
      if (!pSnap.exists) throw new Error('Post does not exist.');

      if (pSnap.get('status') !== 'published') throw new Error('Discussion unavailable.');
      let recipientAuthor = pSnap.get('authorOpaqueId');
      if (parentCommentId) {
        const parent = await tx.get(db.collection('communityComments').doc(parentCommentId));
        if (parent.get('postId') !== postId || parent.get('status') !== 'published') throw new Error('Comment unavailable.');
        recipientAuthor = parent.get('authorOpaqueId');
      }
      if (recipientAuthor && recipientAuthor !== userData.authorOpaqueId) {
        const authors = await tx.get(db.collection('userPrivateCommunity').where('authorOpaqueId', '==', recipientAuthor).limit(1));
        const recipient = authors.docs[0]?.id;
        if (recipient) {
          const notice = db.collection('users').doc(recipient).collection('notifications').doc(commentRef.id);
          tx.create(notice, { userId: recipient, type: 'COMMUNITY_REPLY', category: 'community',
            title: 'New reply in JPG Connect', message: 'Open the discussion to read the reply.',
            deepLink: '/connect-post-detail?id=' + encodeURIComponent(postId), read: false,
            actionType: '/connect-post-detail?id=' + encodeURIComponent(postId), createdAt: new Date() });
        }
      }
      const currentCount = pSnap.data()?.commentsCount || 0;
      if ((currentCount + 1) % 10 === 0) tx.set(postRef.collection('milestones').doc(String(currentCount + 1)), {
        count:currentCount + 1, actor:uid, directAuthor:recipientAuthor || '', author:pSnap.get('authorOpaqueId')
      });
      tx.update(postRef, {
        commentsCount: currentCount + 1,
        updatedAt: nowIso
      });

      tx.set(commentRef, commentDoc);
    });

    return res.status(201).json({ success: true, comment: commentDoc });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || 'Failed to submit comment.' });
  }
});

// ==========================================
// REPORT CONTENT & SAFETY
// ==========================================

connectRouter.post('/report', requireFirebaseUser, async (req: Request, res: Response) => {
  try {
    const uid = res.locals.firebaseUser.uid;
    const { targetType, targetId, reason, details } = req.body;

    if (!targetType || !targetId || !reason) {
      return res.status(400).json({ error: 'Target type, target ID, and reason are required.' });
    }

    const db = adminServices().db;
    const authorOpaqueId = getAuthorOpaqueId(uid);
    const reportRef = db.collection('communityReports').doc();

    const reportDoc: CommunityReport = {
      id: reportRef.id,
      targetType,
      targetId,
      reporterOpaqueId: authorOpaqueId,
      reason,
      details: typeof details === 'string' ? details.slice(0, 500) : undefined,
      status: 'open',
      createdAt: new Date().toISOString()
    };

    await reportRef.set(reportDoc);
    return res.json({ success: true, message: 'Thank you. Your report has been submitted for review.' });
  } catch (err: any) {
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

connectRouter.get('/gifs', (_req: Request, res: Response) => {
  return res.json({ gifs: CURATED_REACTION_GIFS });
});

// ==========================================
// ADMIN MODERATION ENDPOINTS
// ==========================================

connectRouter.use('/admin', requireFirebaseUser, (_req, res, next) => {
  const user = res.locals.firebaseUser;
  if (user.admin === true || user.email_verified && user.email === 'riteshganguly0911@gmail.com') return next();
  res.sendStatus(403);
});

connectRouter.get('/admin/reports', requireFirebaseUser, async (_req: Request, res: Response) => {
  try {
    const db = adminServices().db;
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

connectRouter.post('/admin/moderate', requireFirebaseUser, async (req: Request, res: Response) => {
  try {
    const { reportId, targetType, targetId, action } = req.body;
    // action: 'dismiss' | 'remove_content' | 'quarantine'

    const db = adminServices().db;

    if (!['dismiss','remove_content','quarantine'].includes(action)) return res.sendStatus(400);
    if (action !== 'dismiss') {
      if (!['post','comment'].includes(targetType)) return res.sendStatus(400);
      const ref = db.collection(targetType === 'post' ? 'communityPosts' : 'communityComments').doc(targetId);
      const target = await ref.get();
      if (!target.exists) return res.sendStatus(404);
      const nextStatus = action === 'remove_content' ? 'removed' : 'quarantined';
      await ref.update({status:nextStatus,updatedAt:new Date().toISOString()});
      const owner = await db.collection('userPrivateCommunity').where('authorOpaqueId','==',target.get('authorOpaqueId')).limit(1).get();
      if (!owner.empty) await createNotificationOnce(db.collection('users').doc(owner.docs[0].id).collection('notifications')
        .doc('moderation_' + targetType + '_' + targetId + '_' + nextStatus), {type:'COMMUNITY_MODERATION',category:'community',
        title:'JPG Connect moderation update',message:'Your ' + targetType + ' was ' + nextStatus + '.',deepLink:'/notifications'});
    }

    if (reportId) {
      await db.collection('communityReports').doc(reportId).update({
        status: action === 'dismiss' ? 'dismissed' : 'actioned',
        reviewedAt: new Date().toISOString()
      });
    }

    return res.json({ success: true, message: `Action ${action} executed.` });
  } catch (err: any) {
    return res.status(500).json({ error: 'Moderation action failed.' });
  }
});
