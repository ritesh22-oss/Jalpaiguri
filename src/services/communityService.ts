import {
  collection,
  doc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  where
} from '../lib/firestore';
import { auth, db } from '../lib/firebase';
import { apiUrl } from '../lib/apiUrl';
import type {
  CommunityCategory,
  CommunityComment,
  CommunityGifItem,
  CommunityIdentityProfile,
  CommunityPost,
  CommunityReactionType,
  CommunityReport,
  FeedSortOption
} from '../types/community';

async function getAuthHeaders(): Promise<HeadersInit> {
  const currentUser = auth.currentUser;
  const token = currentUser ? await currentUser.getIdToken() : null;
  const headers: Record<string, string> = {
    'Content-Type': 'application/json'
  };
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }
  return headers;
}

const SELF_DELETE_WINDOW_MS = 24 * 60 * 60 * 1000;
let serverClockOffsetMs = 0;

function syncServerClock(serverNow?: string): void {
  if (!serverNow || typeof serverNow !== 'string') return;
  const parsed = Date.parse(serverNow);
  if (Number.isFinite(parsed) && parsed > 0) {
    serverClockOffsetMs = parsed - Date.now();
  }
}

export function getServerNowMs(): number {
  return Date.now() + serverClockOffsetMs;
}

export interface DeleteWindowInfo {
  canSelfDelete: boolean;
  remainingMs: number;
  label: string | null;
  deleteDeadlineAt: string | null;
}

export function getDeleteWindowInfo(post: Pick<CommunityPost, 'createdAt' | 'createdAtMs' | 'deleteDeadlineAt'>, nowMs = getServerNowMs()): DeleteWindowInfo {
  let deadlineMs: number | null = null;
  if (post.deleteDeadlineAt) {
    const parsed = Date.parse(post.deleteDeadlineAt);
    if (Number.isFinite(parsed) && parsed > 0) deadlineMs = parsed;
  }
  if (deadlineMs === null && typeof post.createdAtMs === 'number' && Number.isFinite(post.createdAtMs) && post.createdAtMs > 0) {
    deadlineMs = post.createdAtMs + SELF_DELETE_WINDOW_MS;
  }
  if (deadlineMs === null && post.createdAt) {
    const parsed = Date.parse(post.createdAt);
    if (Number.isFinite(parsed) && parsed > 0) deadlineMs = parsed + SELF_DELETE_WINDOW_MS;
  }

  if (deadlineMs === null) {
    return { canSelfDelete: false, remainingMs: 0, label: null, deleteDeadlineAt: null };
  }

  const remainingMs = Math.max(0, deadlineMs - nowMs);
  const canSelfDelete = remainingMs > 0;
  let label: string | null = null;

  if (canSelfDelete) {
    const totalMinutes = Math.ceil(remainingMs / 60000);
    if (totalMinutes < 60) {
      label = `${totalMinutes}m left`;
    } else {
      const hours = Math.floor(totalMinutes / 60);
      const mins = totalMinutes % 60;
      label = mins > 0 ? `${hours}h ${mins}m left` : `${hours}h left`;
    }
  }

  return {
    canSelfDelete,
    remainingMs,
    label,
    deleteDeadlineAt: new Date(deadlineMs).toISOString()
  };
}

export const communityService = {
  /**
   * Verify username format & availability in real-time
   */
  async checkUsername(username: string): Promise<{
    available: boolean;
    status: 'available' | 'taken' | 'invalid' | 'unavailable' | 'auth_required' | 'outdated_backend';
    httpStatus?: number;
    reason?: string;
    formatted?: string;
    suggestions?: string[];
  }> {
    try {
      const res = await fetch(
        apiUrl(`/api/connect/check-username?username=${encodeURIComponent(username)}`)
      );
      if (!res.ok) {
        const errorData = await res.json().catch(() => ({}));
        if (res.status === 404) {
          return {
            available: false,
            status: 'outdated_backend',
            httpStatus: 404,
            reason: 'Username check is temporarily unavailable while the backend updates.'
          };
        }
        if (res.status === 401 || res.status === 403) {
          return {
            available: false,
            status: 'auth_required',
            httpStatus: res.status,
            reason: errorData.error || 'Please sign in again to check username availability.'
          };
        }
        if (res.status === 400) {
          return {
            available: false,
            status: 'invalid',
            httpStatus: 400,
            reason: errorData.error || 'Username contains invalid characters.'
          };
        }
        return {
          available: false,
          status: 'unavailable',
          httpStatus: res.status,
          reason: errorData.error || 'Unable to check availability. Try again shortly.'
        };
      }
      const data = await res.json();
      if (data.available) {
        return {
          available: true,
          status: 'available',
          httpStatus: res.status,
          formatted: data.formatted
        };
      }
      return {
        available: false,
        status: data.reason && /format|character|length|reserved/i.test(data.reason) ? 'invalid' : 'taken',
        httpStatus: res.status,
        reason: data.reason || 'Username already taken. Try another one.',
        suggestions: data.suggestions
      };
    } catch {
      return {
        available: false,
        status: 'unavailable',
        reason: 'Network error checking username. Please retry.'
      };
    }
  },

  /**
   * Atomically claim a public username for the current citizen
   */
  async claimUsername(username: string): Promise<{
    success: boolean;
    username?: string;
    authorOpaqueId?: string;
    error?: string;
  }> {
    try {
      const headers = await getAuthHeaders();
      const res = await fetch(apiUrl('/api/connect/claim-username'), {
        method: 'POST',
        headers,
        body: JSON.stringify({ username })
      });
      const data = await res.json();
      if (!res.ok) {
        return { success: false, error: data.error || 'Failed to claim username.' };
      }
      return { success: true, username: data.username, authorOpaqueId: data.authorOpaqueId };
    } catch (err: any) {
      return { success: false, error: err?.message || 'Network error claiming username.' };
    }
  },

  /**
   * Fetch current authenticated citizen's public username profile
   */
  async getMyIdentity(): Promise<CommunityIdentityProfile | null> {
    try {
      const headers = await getAuthHeaders();
      const res = await fetch(apiUrl('/api/connect/my-identity'), {
        method: 'GET',
        headers
      });
      if (!res.ok) return null;
      const data = await res.json();
      syncServerClock(data.serverNow);
      if (!data.hasIdentity) return null;
      return {
        username: data.username,
        normalizedUsername: data.normalizedUsername,
        authorOpaqueId: data.authorOpaqueId,
        claimedAt: data.claimedAt,
        lastUsernameChange: data.lastChangedAt,
        isSuspended: Boolean(data.isSuspended)
      };
    } catch {
      return null;
    }
  },

  /**
   * Fetch community posts with category and sorting
   */
  async getPosts(params: {
    category?: CommunityCategory;
    sort?: FeedSortOption;
    limit?: number;
  } = {}): Promise<CommunityPost[]> {
    try {
      const queryParams = new URLSearchParams();
      if (params.category && params.category !== 'General Discussion') {
        queryParams.set('category', params.category);
      }
      if (params.sort) queryParams.set('sort', params.sort);
      if (params.limit) queryParams.set('limit', String(params.limit));

      const res = await fetch(apiUrl(`/api/connect/posts?${queryParams.toString()}`));
      if (!res.ok) return [];
      const data = await res.json();
      syncServerClock(data.serverNow);
      return data.posts || [];
    } catch {
      return [];
    }
  },

  /**
   * Fetch a single post for deep links / notification targets
   */
  async getPostById(postId: string): Promise<{
    post: CommunityPost | null;
    unavailable: boolean;
    error?: string;
    status?: string;
  }> {
    try {
      const res = await fetch(apiUrl(`/api/connect/posts/${encodeURIComponent(postId)}`));
      const data = await res.json().catch(() => ({}));
      syncServerClock(data.serverNow);
      if (res.status === 404 || res.status === 410) {
        return {
          post: null,
          unavailable: true,
          status: data.status,
          error: data.error || 'This post is no longer available.'
        };
      }
      if (!res.ok) {
        return {
          post: null,
          unavailable: false,
          error: data.error || 'Unable to load this post right now.'
        };
      }
      return { post: data.post || null, unavailable: !data.post };
    } catch {
      return { post: null, unavailable: false, error: 'Network error loading post.' };
    }
  },

  /**
   * Create a new post
   */
  async createPost(post: {
    title: string;
    content: string;
    category: CommunityCategory;
    imageUrl?: string;
    gifUrl?: string;
    poll?: any;
  }): Promise<{ success: boolean; post?: CommunityPost; error?: string }> {
    try {
      const headers = await getAuthHeaders();
      const res = await fetch(apiUrl('/api/connect/posts'), {
        method: 'POST',
        headers,
        body: JSON.stringify(post)
      });
      const data = await res.json();
      syncServerClock(data.serverNow);
      if (!res.ok) {
        return { success: false, error: data.error || 'Failed to publish post.' };
      }
      return { success: true, post: data.post };
    } catch (err: any) {
      return { success: false, error: err?.message || 'Network error publishing post.' };
    }
  },

  /**
   * Edit an existing post owned by the signed-in user
   */
  async updatePost(
    postId: string,
    payload: { title: string; content: string }
  ): Promise<{ success: boolean; post?: CommunityPost; error?: string }> {
    try {
      const headers = await getAuthHeaders();
      const res = await fetch(apiUrl(`/api/connect/posts/${encodeURIComponent(postId)}`), {
        method: 'PATCH',
        headers,
        body: JSON.stringify(payload)
      });
      const data = await res.json().catch(() => ({}));
      syncServerClock(data.serverNow);
      if (!res.ok) {
        return { success: false, error: data.error || 'Failed to update post.' };
      }
      return { success: true, post: data.post };
    } catch (err: any) {
      return { success: false, error: err?.message || 'Network error updating post.' };
    }
  },

  /**
   * Delete a post (server enforces 24-hour window for authors, any time for admins)
   */
  async deletePost(postId: string): Promise<{
    success: boolean;
    error?: string;
    code?: string;
    status?: number;
  }> {
    try {
      const headers = await getAuthHeaders();
      const res = await fetch(apiUrl(`/api/connect/posts/${encodeURIComponent(postId)}`), {
        method: 'DELETE',
        headers
      });
      const data = await res.json().catch(() => ({}));
      syncServerClock(data.serverNow);
      if (!res.ok) {
        return {
          success: false,
          status: res.status,
          code: data.code,
          error: data.error || 'Failed to delete post.'
        };
      }
      return { success: true, status: res.status };
    } catch (err: any) {
      return { success: false, error: err?.message || 'Network error deleting post.' };
    }
  },

  /**
   * Request removal of an older post (or privacy-related removal request)
   */
  async requestPostRemoval(
    postId: string,
    reason: 'author_removal' | 'privacy_removal' | 'personal_info' | 'other',
    details?: string
  ): Promise<{ success: boolean; alreadyRequested?: boolean; message?: string; error?: string }> {
    try {
      const headers = await getAuthHeaders();
      const res = await fetch(apiUrl(`/api/connect/posts/${encodeURIComponent(postId)}/removal-request`), {
        method: 'POST',
        headers,
        body: JSON.stringify({ reason, details })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        return { success: false, error: data.error || 'Failed to submit removal request.' };
      }
      return {
        success: true,
        alreadyRequested: Boolean(data.alreadyRequested),
        message: data.message || 'Removal request submitted.'
      };
    } catch {
      return { success: false, error: 'Network error submitting removal request.' };
    }
  },

  /**
   * Fetch saved post IDs for current user
   */
  async getBookmarkedPostIds(): Promise<string[]> {
    try {
      const headers = await getAuthHeaders();
      const res = await fetch(apiUrl('/api/connect/bookmarks'), { headers });
      if (!res.ok) return [];
      const data = await res.json().catch(() => ({}));
      return Array.isArray(data.postIds) ? data.postIds : [];
    } catch {
      return [];
    }
  },

  /**
   * Toggle bookmark state for a post
   */
  async toggleBookmark(
    postId: string,
    saved: boolean
  ): Promise<{ success: boolean; saved?: boolean; error?: string; code?: string }> {
    try {
      const headers = await getAuthHeaders();
      const res = await fetch(apiUrl(`/api/connect/posts/${encodeURIComponent(postId)}/bookmark`), {
        method: 'POST',
        headers,
        body: JSON.stringify({ saved })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        return { success: false, code: data.code, error: data.error || 'Failed to update saved post.' };
      }
      return { success: true, saved: Boolean(data.saved) };
    } catch {
      return { success: false, error: 'Network error updating saved post.' };
    }
  },

  /**
   * Vote on a post (1, -1, 0)
   */
  async votePost(
    postId: string,
    vote: 1 | -1 | 0
  ): Promise<{ upvotes: number; downvotes: number; score: number; userVote: 1 | -1 | 0 } | null> {
    try {
      const headers = await getAuthHeaders();
      const res = await fetch(apiUrl(`/api/connect/posts/${postId}/vote`), {
        method: 'POST',
        headers,
        body: JSON.stringify({ vote })
      });
      if (!res.ok) return null;
      return await res.json();
    } catch {
      return null;
    }
  },

  /**
   * React with an emoji on a post
   */
  async reactPost(
    postId: string,
    type: CommunityReactionType
  ): Promise<Partial<Record<CommunityReactionType, number>> | null> {
    try {
      const headers = await getAuthHeaders();
      const res = await fetch(apiUrl(`/api/connect/posts/${postId}/react`), {
        method: 'POST',
        headers,
        body: JSON.stringify({ type })
      });
      if (!res.ok) return null;
      const data = await res.json();
      return data.reactionsCount;
    } catch {
      return null;
    }
  },

  /**
   * Fetch threaded comments for a post along with availability state
   */
  async getCommentsWithStatus(postId: string): Promise<{
    comments: CommunityComment[];
    postUnavailable: boolean;
    error?: string;
  }> {
    try {
      const res = await fetch(apiUrl(`/api/connect/posts/${encodeURIComponent(postId)}/comments`));
      const data = await res.json().catch(() => ({}));
      if (res.status === 404 || res.status === 410 || data.postUnavailable) {
        return {
          comments: [],
          postUnavailable: true,
          error: data.error || 'This post has been deleted and can no longer receive comments.'
        };
      }
      if (!res.ok) return { comments: [], postUnavailable: false };
      return { comments: data.comments || [], postUnavailable: false };
    } catch {
      return { comments: [], postUnavailable: false };
    }
  },

  /**
   * Fetch threaded comments for a post
   */
  async getComments(postId: string): Promise<CommunityComment[]> {
    const result = await this.getCommentsWithStatus(postId);
    return result.comments;
  },

  /**
   * Add a comment or reply
   */
  async addComment(
    postId: string,
    params: { content?: string; parentCommentId?: string | null; gifUrl?: string }
  ): Promise<{ success: boolean; comment?: CommunityComment; error?: string; code?: string; status?: number }> {
    try {
      const headers = await getAuthHeaders();
      const res = await fetch(apiUrl(`/api/connect/posts/${encodeURIComponent(postId)}/comments`), {
        method: 'POST',
        headers,
        body: JSON.stringify(params)
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        return {
          success: false,
          status: res.status,
          code: data.code,
          error: data.error || 'Failed to submit comment.'
        };
      }
      return { success: true, comment: data.comment };
    } catch (err: any) {
      return { success: false, error: err?.message || 'Network error adding comment.' };
    }
  },

  /**
   * Fetch curated family-safe GIFs
   */
  async getCuratedGifs(): Promise<CommunityGifItem[]> {
    try {
      const res = await fetch(apiUrl('/api/connect/gifs'));
      if (!res.ok) return [];
      const data = await res.json();
      return data.gifs || [];
    } catch {
      return [];
    }
  },

  /**
   * Submit content safety report
   */
  async submitReport(report: {
    targetType: 'post' | 'comment';
    targetId: string;
    reason: string;
    details?: string;
  }): Promise<{ success: boolean; message?: string; error?: string }> {
    try {
      const headers = await getAuthHeaders();
      const res = await fetch(apiUrl('/api/connect/report'), {
        method: 'POST',
        headers,
        body: JSON.stringify(report)
      });
      const data = await res.json();
      if (!res.ok) return { success: false, error: data.error };
      return { success: true, message: data.message };
    } catch {
      return { success: false, error: 'Network error submitting report.' };
    }
  },

  /**
   * Real-time Firestore subscription for fresh posts (bounded window of 25)
   */
  subscribeToFeed(
    category?: CommunityCategory,
    onPosts: (posts: CommunityPost[]) => void = () => {}
  ): () => void {
    try {
      let q = query(
        collection(db, 'communityPosts'),
        where('status', '==', 'published'),
        orderBy('createdAt', 'desc'),
        limit(25)
      );

      if (category && category !== 'General Discussion') {
        q = query(
          collection(db, 'communityPosts'),
          where('status', '==', 'published'),
          where('category', '==', category),
          orderBy('createdAt', 'desc'),
          limit(25)
        );
      }

      return onSnapshot(
        q,
        (snap) => {
          const posts: CommunityPost[] = [];
          snap.forEach((docSnap) => {
            const data = docSnap.data();
            posts.push({
              id: docSnap.id,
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
              createdAtMs: typeof data.createdAtMs === 'number' ? data.createdAtMs : undefined,
              updatedAt: data.updatedAt,
              deleteDeadlineAt:
                typeof data.createdAtMs === 'number' && Number.isFinite(data.createdAtMs)
                  ? new Date(data.createdAtMs + SELF_DELETE_WINDOW_MS).toISOString()
                  : undefined
            });
          });
          onPosts(posts);
        },
        (err) => {
          console.warn('[communityService subscribeToFeed] error:', err);
        }
      );
    } catch {
      return () => {};
    }
  },

  /**
   * Admin: Get reported content
   */
  async getAdminReports(): Promise<CommunityReport[]> {
    try {
      const headers = await getAuthHeaders();
      const res = await fetch(apiUrl('/api/connect/admin/reports'), { headers });
      if (!res.ok) return [];
      const data = await res.json();
      return data.reports || [];
    } catch {
      return [];
    }
  },

  /**
   * Admin: Moderate content
   */
  async moderateReport(params: {
    reportId?: string;
    targetType: 'post' | 'comment';
    targetId: string;
    action: 'dismiss' | 'remove_content';
  }): Promise<boolean> {
    try {
      const headers = await getAuthHeaders();
      const res = await fetch(apiUrl('/api/connect/admin/moderate'), {
        method: 'POST',
        headers,
        body: JSON.stringify(params)
      });
      return res.ok;
    } catch {
      return false;
    }
  }
};
