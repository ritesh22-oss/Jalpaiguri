import React, { useState, useEffect, useMemo } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useNav } from '../../context/NavigationContext';
import { communityService } from '../../services/communityService';
import type {
  CommunityCategory,
  CommunityPost,
  FeedSortOption
} from '../../types/community';
import { ConnectHeader } from '../connect/ConnectHeader';
import { PostCard } from '../connect/PostCard';
import { CommunityIdentityModal } from '../connect/CommunityIdentityModal';
import { PostComposerModal } from '../connect/PostComposerModal';
import { ThreadedCommentsView } from '../connect/ThreadedCommentsView';
import {
  Loader2,
  MessageSquare,
  Sparkles,
  CheckCircle2,
  ShieldAlert,
  ArrowLeft,
  AlertCircle
} from 'lucide-react';

export const ConnectView: React.FC = () => {
  const { user, firebaseUser } = useAuth();
  const { navigate, params, currentView } = useNav();

  const [currentUsername, setCurrentUsername] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState('trending');
  const [posts, setPosts] = useState<CommunityPost[]>([]);
  const [loading, setLoading] = useState(true);
  const [savedPostIds, setSavedPostIds] = useState<Set<string>>(new Set());
  const [hiddenPostIds, setHiddenPostIds] = useState<Set<string>>(new Set());
  const [deletedPostIds, setDeletedPostIds] = useState<Set<string>>(new Set());

  // Modals
  const [isIdentityModalOpen, setIsIdentityModalOpen] = useState(false);
  const [isComposerOpen, setIsComposerOpen] = useState(false);
  const [editingPost, setEditingPost] = useState<CommunityPost | null>(null);
  const [activeCommentsPost, setActiveCommentsPost] = useState<CommunityPost | null>(null);
  const [activeCommentsUnavailable, setActiveCommentsUnavailable] = useState(false);

  // Deep link / notification post state
  const [deepLinkLoading, setDeepLinkLoading] = useState(false);
  const [deepLinkUnavailableMessage, setDeepLinkUnavailableMessage] = useState<string | null>(null);

  // Removal request modal state (for posts older than 24h)
  const [removalTarget, setRemovalTarget] = useState<CommunityPost | null>(null);
  const [removalReason, setRemovalReason] = useState<
    'author_removal' | 'privacy_removal' | 'personal_info' | 'other'
  >('author_removal');
  const [removalDetails, setRemovalDetails] = useState('');
  const [isSubmittingRemoval, setIsSubmittingRemoval] = useState(false);
  const [removalFeedback, setRemovalFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  // Reporting modal state
  const [reportingTarget, setReportingTarget] = useState<{
    id: string;
    type: 'post' | 'comment';
    content?: string;
  } | null>(null);
  const [reportReason, setReportReason] = useState('harassment');
  const [reportDetails, setReportDetails] = useState('');
  const [reportSubmitted, setReportSubmitted] = useState(false);

  // Deep link handler for /connect-post-detail?id=...
  useEffect(() => {
    if (currentView !== 'connect-post-detail' || !params?.id) {
      setDeepLinkUnavailableMessage(null);
      return;
    }
    let active = true;
    setDeepLinkLoading(true);
    setDeepLinkUnavailableMessage(null);

    communityService
      .getPostById(params.id)
      .then((res) => {
        if (!active) return;
        setDeepLinkLoading(false);
        if (res.post) {
          setActiveCommentsUnavailable(false);
          setActiveCommentsPost(res.post);
        } else if (res.unavailable) {
          setActiveCommentsPost(null);
          setDeepLinkUnavailableMessage(
            res.error || 'This post is no longer available or has been deleted.'
          );
        } else {
          setDeepLinkUnavailableMessage(res.error || 'Unable to open this post right now.');
        }
      })
      .catch(() => {
        if (!active) return;
        setDeepLinkLoading(false);
        setDeepLinkUnavailableMessage('Unable to load this post right now.');
      });

    return () => {
      active = false;
    };
  }, [currentView, params?.id]);

  // Load citizen identity & saved bookmarks
  useEffect(() => {
    if (firebaseUser || user) {
      communityService.getMyIdentity().then((identity) => {
        if (identity?.username) {
          setCurrentUsername(identity.username);
        } else {
          setIsIdentityModalOpen(true);
        }
      });
      communityService.getBookmarkedPostIds().then((ids) => {
        setSavedPostIds(new Set(ids));
      });
    } else {
      setCurrentUsername(null);
      setSavedPostIds(new Set());
    }
  }, [firebaseUser, user]);

  const getCategoryAndSort = (
    tab: string
  ): { category?: CommunityCategory; sort: FeedSortOption } => {
    switch (tab) {
      case 'latest':
        return { sort: 'latest' };
      case 'discussions':
        return { category: 'General Discussion', sort: 'trending' };
      case 'local_updates':
        return { category: 'Local Updates', sort: 'latest' };
      case 'help':
        return { category: 'Ask Jalpaiguri', sort: 'unanswered' };
      case 'civic':
        return { category: 'Civic Issues', sort: 'trending' };
      case 'food':
        return { category: 'Food & Lifestyle', sort: 'trending' };
      default:
        return { sort: 'trending' };
    }
  };

  // Fetch / Subscribe to posts with real-time cleanup
  useEffect(() => {
    setLoading(true);
    const { category, sort } = getCategoryAndSort(activeTab);

    communityService
      .getPosts({ category, sort, limit: 30 })
      .then((data) => {
        setPosts(data);
        setLoading(false);
      })
      .catch(() => setLoading(false));

    let previousIds = new Set<string>();
    const unsubscribe = communityService.subscribeToFeed(category, (livePosts) => {
      const liveIds = new Set(livePosts.map((p) => p.id));
      setPosts(livePosts);
      setLoading(false);

      setActiveCommentsPost((current) => {
        if (!current) return current;
        const stillLive = livePosts.find((p) => p.id === current.id);
        if (stillLive) return stillLive;
        if (previousIds.has(current.id) && !liveIds.has(current.id)) {
          communityService.getPostById(current.id).then((res) => {
            if (res.unavailable) {
              setActiveCommentsUnavailable(true);
            }
          });
        }
        return current;
      });
      previousIds = liveIds;
    });

    return () => {
      unsubscribe();
    };
  }, [activeTab]);

  // Keep activeCommentsPost unavailable state synced when a post is deleted from the active feed
  useEffect(() => {
    if (!activeCommentsPost) return;
    if (deletedPostIds.has(activeCommentsPost.id)) {
      setActiveCommentsUnavailable(true);
    }
  }, [activeCommentsPost, deletedPostIds]);

  const visiblePosts = useMemo(
    () =>
      posts
        .filter((p) => !hiddenPostIds.has(p.id) && !deletedPostIds.has(p.id) && p.status === 'published')
        .map((p) => ({
          ...p,
          isSaved: savedPostIds.has(p.id)
        })),
    [posts, hiddenPostIds, deletedPostIds, savedPostIds]
  );

  const handleStartConversation = () => {
    if (!currentUsername) {
      setIsIdentityModalOpen(true);
    } else {
      setIsComposerOpen(true);
    }
  };

  const handlePostPublished = (newPost: CommunityPost) => {
    setPosts((prev) => [newPost, ...prev]);
  };

  const handlePostDeleted = (deletedId: string) => {
    setDeletedPostIds((prev) => {
      const next = new Set(prev);
      next.add(deletedId);
      return next;
    });
    setPosts((prev) => prev.filter((p) => p.id !== deletedId));
    setSavedPostIds((prev) => {
      if (!prev.has(deletedId)) return prev;
      const next = new Set(prev);
      next.delete(deletedId);
      return next;
    });
    if (activeCommentsPost?.id === deletedId) {
      setActiveCommentsUnavailable(true);
    }
  };

  const handleToggleSave = async (postId: string, nextSaved: boolean) => {
    if (!currentUsername) {
      setIsIdentityModalOpen(true);
      return;
    }

    setSavedPostIds((prev) => {
      const next = new Set(prev);
      if (nextSaved) next.add(postId);
      else next.delete(postId);
      return next;
    });

    const res = await communityService.toggleBookmark(postId, nextSaved);
    if (!res.success) {
      setSavedPostIds((prev) => {
        const next = new Set(prev);
        if (nextSaved) next.delete(postId);
        else next.add(postId);
        return next;
      });
      if (res.code === 'POST_UNAVAILABLE') {
        handlePostDeleted(postId);
      }
    }
  };

  const handleReportSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reportingTarget) return;

    await communityService.submitReport({
      targetType: reportingTarget.type,
      targetId: reportingTarget.id,
      reason: reportReason,
      details: reportDetails
    });

    setReportSubmitted(true);
    setTimeout(() => {
      setReportingTarget(null);
      setReportSubmitted(false);
      setReportDetails('');
    }, 1800);
  };

  const handleRemovalSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!removalTarget || isSubmittingRemoval) return;
    setIsSubmittingRemoval(true);
    setRemovalFeedback(null);

    const res = await communityService.requestPostRemoval(
      removalTarget.id,
      removalReason,
      removalDetails.trim() || undefined
    );
    setIsSubmittingRemoval(false);

    if (res.success) {
      setRemovalFeedback({
        type: 'success',
        message: res.message || 'Your removal request has been sent to moderators.'
      });
      setTimeout(() => {
        setRemovalTarget(null);
        setRemovalFeedback(null);
        setRemovalDetails('');
        setRemovalReason('author_removal');
      }, 1800);
    } else {
      setRemovalFeedback({
        type: 'error',
        message: res.error || 'Could not submit removal request. Please try again.'
      });
    }
  };

  return (
    <div className="w-full min-h-full bg-[#FAF8F5] dark:bg-[#020617] text-[#0F172A] dark:text-[#F8FAFC] pb-28 transition-colors">
      <div className="w-full max-w-2xl mx-auto px-3 sm:px-4 pt-3 sm:pt-4">
        <ConnectHeader
          activeTab={activeTab}
          onTabChange={setActiveTab}
          onStartConversation={handleStartConversation}
          currentUsername={currentUsername}
          onOpenIdentityModal={() => setIsIdentityModalOpen(true)}
        />

        {/* Deep link unavailable notice (stale notification or shared link to deleted post) */}
        {currentView === 'connect-post-detail' && deepLinkLoading && (
          <div className="mb-4 p-4 bg-white dark:bg-[#1E293B] border border-slate-200 dark:border-slate-800 rounded-2xl flex items-center gap-3 text-xs text-slate-500">
            <Loader2 className="w-4 h-4 animate-spin text-[#007AFF]" />
            <span>Opening discussion...</span>
          </div>
        )}

        {currentView === 'connect-post-detail' && deepLinkUnavailableMessage && (
          <div className="mb-4 p-5 bg-white dark:bg-[#1E293B] border border-slate-200 dark:border-slate-800 rounded-2xl text-center space-y-2.5 shadow-2xs">
            <div className="w-11 h-11 mx-auto rounded-full bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-slate-500 dark:text-slate-400">
              <AlertCircle className="w-5 h-5" />
            </div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              This post is no longer available
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm mx-auto">
              {deepLinkUnavailableMessage}
            </p>
            <button
              type="button"
              onClick={() => {
                setDeepLinkUnavailableMessage(null);
                navigate('connect');
              }}
              className="mt-1 px-4 py-2 rounded-xl bg-[#007AFF] hover:bg-blue-600 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Back to JPG Connect</span>
            </button>
          </div>
        )}

        {/* Post List */}
        {loading && visiblePosts.length === 0 ? (
          <div className="py-20 flex flex-col items-center justify-center text-slate-400 gap-2">
            <Loader2 className="w-7 h-7 animate-spin text-[#007AFF]" />
            <span className="text-xs font-medium">Loading Jalpaiguri discussions...</span>
          </div>
        ) : visiblePosts.length === 0 ? (
          <div className="py-16 px-4 text-center bg-white dark:bg-[#1E293B] border border-slate-200/80 dark:border-slate-800 rounded-3xl shadow-2xs space-y-3">
            <div className="w-12 h-12 mx-auto rounded-full bg-sky-50 dark:bg-sky-950/50 flex items-center justify-center text-[#0284C7] dark:text-sky-400">
              <MessageSquare className="w-6 h-6" />
            </div>
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              No conversations here yet
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm mx-auto leading-relaxed">
              Start a topic or question to hear from your neighbours, local students, and Jalpaiguri residents.
            </p>
            <button
              type="button"
              onClick={handleStartConversation}
              className="mt-2 px-4 py-2 rounded-xl bg-[#007AFF] text-white font-bold text-xs shadow-xs hover:bg-blue-600 transition-colors inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Start first discussion</span>
            </button>
          </div>
        ) : (
          <div className="space-y-3">
            {visiblePosts.map((post) => (
              <PostCard
                key={post.id}
                post={post}
                currentUsername={currentUsername}
                onOpenComments={(p) => {
                  setActiveCommentsUnavailable(false);
                  setActiveCommentsPost(p);
                }}
                onReport={(p) =>
                  setReportingTarget({ id: p.id, type: 'post', content: p.title })
                }
                onEdit={(p) => {
                  setEditingPost(p);
                  setIsComposerOpen(true);
                }}
                onDelete={handlePostDeleted}
                onHide={(hiddenId) =>
                  setHiddenPostIds((prev) => {
                    const next = new Set(prev);
                    next.add(hiddenId);
                    return next;
                  })
                }
                onRequestRemoval={(p) => {
                  setRemovalTarget(p);
                  setRemovalReason('author_removal');
                  setRemovalDetails('');
                  setRemovalFeedback(null);
                }}
                onToggleSave={handleToggleSave}
                onRequireIdentity={() => setIsIdentityModalOpen(true)}
              />
            ))}
          </div>
        )}
      </div>

      {/* Identity Choice Modal */}
      <CommunityIdentityModal
        isOpen={isIdentityModalOpen}
        onClose={() => setIsIdentityModalOpen(false)}
        onSuccess={(username) => setCurrentUsername(username)}
      />

      {/* Post Composer Modal */}
      {currentUsername && (
        <PostComposerModal
          isOpen={isComposerOpen}
          editingPost={editingPost}
          onClose={() => {
            setIsComposerOpen(false);
            setEditingPost(null);
          }}
          onPostPublished={(savedPost) => {
            if (editingPost) {
              setPosts((prev) => prev.map((p) => (p.id === savedPost.id ? savedPost : p)));
              setEditingPost(null);
            } else {
              handlePostPublished(savedPost);
            }
          }}
          currentUsername={currentUsername}
        />
      )}

      {/* Threaded Comments View */}
      {activeCommentsPost && (
        <ThreadedCommentsView
          post={activeCommentsPost}
          postUnavailable={activeCommentsUnavailable}
          isOpen={Boolean(activeCommentsPost)}
          onClose={() => {
            setActiveCommentsPost(null);
            setActiveCommentsUnavailable(false);
            if (currentView === 'connect-post-detail') navigate('connect');
          }}
          onPostUnavailable={() => handlePostDeleted(activeCommentsPost.id)}
          currentUsername={currentUsername}
          onRequireIdentity={() => setIsIdentityModalOpen(true)}
          onReport={(t) => setReportingTarget(t)}
        />
      )}

      {/* Request Removal Modal (older posts > 24h) */}
      {removalTarget && (
        <div
          onClick={() => {
            if (!isSubmittingRemoval) setRemovalTarget(null);
          }}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md bg-white dark:bg-[#0F172A] rounded-3xl p-6 border border-slate-200 dark:border-slate-800 shadow-2xl"
          >
            {removalFeedback?.type === 'success' ? (
              <div className="py-6 text-center space-y-2">
                <CheckCircle2 className="w-10 h-10 text-emerald-500 mx-auto" />
                <h4 className="font-bold text-slate-900 dark:text-white">
                  Removal Request Submitted
                </h4>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {removalFeedback.message}
                </p>
              </div>
            ) : (
              <form onSubmit={handleRemovalSubmit} className="space-y-4">
                <div className="flex items-start gap-3">
                  <div className="w-10 h-10 rounded-xl bg-amber-50 dark:bg-amber-950/60 border border-amber-200/70 dark:border-amber-900/50 flex items-center justify-center text-amber-600 dark:text-amber-400 shrink-0">
                    <ShieldAlert className="w-5 h-5" />
                  </div>
                  <div>
                    <h4 className="font-bold text-slate-900 dark:text-white text-base">
                      Request Post Removal
                    </h4>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 leading-relaxed">
                      Self-deletion is only available for 24 hours after publishing. Submit a removal request for moderator review, including privacy concerns.
                    </p>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                    Reason
                  </label>
                  <select
                    value={removalReason}
                    onChange={(e) => setRemovalReason(e.target.value as any)}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-medium text-slate-800 dark:text-slate-200"
                  >
                    <option value="privacy_removal">Privacy or personal information concern</option>
                    <option value="author_removal">I would like to remove my older post</option>
                    <option value="personal_info">Contains sensitive contact details</option>
                    <option value="other">Other reason</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                    Additional context (optional)
                  </label>
                  <textarea
                    value={removalDetails}
                    onChange={(e) => setRemovalDetails(e.target.value)}
                    placeholder="Share why this post should be removed (e.g. private info)..."
                    rows={3}
                    maxLength={500}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-xs text-slate-800 dark:text-slate-200"
                  />
                </div>

                {removalFeedback?.type === 'error' && (
                  <p className="text-xs text-rose-600 dark:text-rose-400 font-medium">
                    {removalFeedback.message}
                  </p>
                )}

                <div className="flex gap-2 justify-end pt-1">
                  <button
                    type="button"
                    disabled={isSubmittingRemoval}
                    onClick={() => setRemovalTarget(null)}
                    className="px-4 py-2 text-xs font-semibold text-slate-500 hover:text-slate-700 cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={isSubmittingRemoval}
                    className="px-4 py-2 bg-amber-600 hover:bg-amber-700 disabled:opacity-50 text-white rounded-xl text-xs font-bold shadow-xs cursor-pointer"
                  >
                    {isSubmittingRemoval ? 'Submitting...' : 'Submit Request'}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {/* Report Modal */}
      {reportingTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
          <div className="w-full max-w-md bg-white dark:bg-[#0F172A] rounded-3xl p-6 border border-slate-200 dark:border-slate-800 shadow-2xl">
            {reportSubmitted ? (
              <div className="py-6 text-center space-y-2">
                <CheckCircle2 className="w-10 h-10 text-emerald-500 mx-auto" />
                <h4 className="font-bold text-slate-900 dark:text-white">Report Submitted</h4>
                <p className="text-xs text-slate-500">Thank you for keeping Jalpaiguri safe.</p>
              </div>
            ) : (
              <form onSubmit={handleReportSubmit} className="space-y-4">
                <div>
                  <h4 className="font-bold text-slate-900 dark:text-white text-base">
                    Report {reportingTarget.type}
                  </h4>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Help our community moderators maintain high standards and privacy.
                  </p>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                    Reason
                  </label>
                  <select
                    value={reportReason}
                    onChange={(e) => setReportReason(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-medium text-slate-800 dark:text-slate-200"
                  >
                    <option value="harassment">Harassment or bullying</option>
                    <option value="personal_info">Personal information / doxxing</option>
                    <option value="nudity">Nudity or sexual content</option>
                    <option value="spam">Spam or repetitive promotions</option>
                    <option value="misinformation">False or misleading claims</option>
                    <option value="scam">Scam or phishing link</option>
                    <option value="threat">Threatening content</option>
                    <option value="other">Other issue</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                    Additional details (optional)
                  </label>
                  <textarea
                    value={reportDetails}
                    onChange={(e) => setReportDetails(e.target.value)}
                    placeholder="Briefly describe what makes this content inappropriate..."
                    rows={3}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-xs"
                  />
                </div>

                <div className="flex gap-2 justify-end pt-2">
                  <button
                    type="button"
                    onClick={() => setReportingTarget(null)}
                    className="px-4 py-2 text-xs font-semibold text-slate-500 hover:text-slate-700"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-xs font-bold shadow-xs cursor-pointer"
                  >
                    Submit Report
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
