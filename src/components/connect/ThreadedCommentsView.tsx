import { authenticatedFetch } from '../../lib/firebase';
import React, { useState, useEffect } from 'react';
import {
  X,
  ArrowBigUp,
  ArrowBigDown,
  CornerDownRight,
  Send,
  Film,
  Loader2,
  Lock,
  ChevronDown,
  ChevronRight,
  Flag,
  AlertCircle
} from 'lucide-react';
import type {
  CommunityComment,
  CommunityGifItem,
  CommunityPost
} from '../../types/community';
import { communityService } from '../../services/communityService';
import { GifPickerModal } from './GifPickerModal';

interface ThreadedCommentsViewProps {
  post: CommunityPost;
  postUnavailable?: boolean;
  onPostUnavailable?: () => void;
  isOpen: boolean;
  onClose: () => void;
  currentUsername: string | null;
  onRequireIdentity: () => void;
  onReport: (target: { id: string; type: 'post' | 'comment'; content?: string }) => void;
}

export const ThreadedCommentsView: React.FC<ThreadedCommentsViewProps> = ({
  post,
  postUnavailable: postUnavailableProp = false,
  onPostUnavailable,
  isOpen,
  onClose,
  currentUsername,
  onRequireIdentity,
  onReport
}) => {
  const [subscribed, setSubscribed] = useState(false);
  const [subscriptionError, setSubscriptionError] = useState('');
  const [isUnavailable, setIsUnavailable] = useState(postUnavailableProp);
  const [commentError, setCommentError] = useState<string | null>(null);

  useEffect(() => {
    setIsUnavailable(postUnavailableProp || post.status !== 'published');
  }, [postUnavailableProp, post.status]);

  useEffect(() => {
    let active = true;
    setSubscribed(false);
    setSubscriptionError('');
    if (isOpen && currentUsername && !isUnavailable) {
      authenticatedFetch('/api/connect/posts/' + encodeURIComponent(post.id) + '/subscription')
        .then(async (r) => {
          if (r.status === 410 || r.status === 404) {
            if (active) {
              setIsUnavailable(true);
              onPostUnavailable?.();
            }
            return null;
          }
          return r.ok ? r.json() : null;
        })
        .then((data) => {
          if (active && data) setSubscribed(data.enabled === true);
        })
        .catch(() => {});
    }
    return () => {
      active = false;
    };
  }, [post.id, isOpen, currentUsername, isUnavailable, onPostUnavailable]);

  const toggleSubscription = async () => {
    if (isUnavailable) return;
    try {
      const r = await authenticatedFetch('/api/connect/posts/' + encodeURIComponent(post.id) + '/subscription', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ enabled: !subscribed })
      });
      if (r.status === 410 || r.status === 404) {
        setIsUnavailable(true);
        onPostUnavailable?.();
        return;
      }
      if (!r.ok) throw new Error();
      setSubscribed((await r.json()).enabled);
      setSubscriptionError('');
    } catch {
      setSubscriptionError('Could not update subscription.');
    }
  };

  const [comments, setComments] = useState<CommunityComment[]>([]);
  const [loading, setLoading] = useState(true);
  const [newCommentText, setNewCommentText] = useState('');
  const [replyingTo, setReplyingTo] = useState<{ id: string; author: string } | null>(null);
  const [selectedGif, setSelectedGif] = useState<CommunityGifItem | null>(null);
  const [showGifPicker, setShowGifPicker] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [collapsedThreads, setCollapsedThreads] = useState<Set<string>>(new Set());

  useEffect(() => {
    if (!isOpen) return;
    setLoading(true);
    setCommentError(null);
    communityService.getCommentsWithStatus(post.id).then((res) => {
      setComments(res.comments);
      if (res.postUnavailable) {
        setIsUnavailable(true);
        onPostUnavailable?.();
      }
      setLoading(false);
    });
  }, [isOpen, post.id, onPostUnavailable]);

  if (!isOpen) return null;

  const handleToggleCollapse = (id: string) => {
    const next = new Set(collapsedThreads);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    setCollapsedThreads(next);
  };

  const handleAddComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isUnavailable) return;
    if (!currentUsername) {
      onRequireIdentity();
      return;
    }

    if (!newCommentText.trim() && !selectedGif) return;

    setIsSubmitting(true);
    setCommentError(null);
    const res = await communityService.addComment(post.id, {
      content: newCommentText.trim() || undefined,
      parentCommentId: replyingTo?.id || null,
      gifUrl: selectedGif?.url || undefined
    });
    setIsSubmitting(false);

    if (res.success && res.comment) {
      const updated = await communityService.getCommentsWithStatus(post.id);
      setComments(updated.comments);
      setNewCommentText('');
      setSelectedGif(null);
      setReplyingTo(null);
    } else if (res.status === 410 || res.status === 404 || res.code === 'POST_UNAVAILABLE') {
      setIsUnavailable(true);
      setCommentError(res.error || 'This post has been deleted.');
      onPostUnavailable?.();
    } else {
      setCommentError(res.error || 'Could not post comment. Please try again.');
    }
  };

  const renderComment = (comment: CommunityComment, depth = 0) => {
    const isCollapsed = collapsedThreads.has(comment.id);
    const hasReplies = comment.replies && comment.replies.length > 0;

    return (
      <div
        key={comment.id}
        className={`relative ${depth > 0 ? 'ml-4 sm:ml-6 mt-3 border-l-2 border-slate-100 dark:border-slate-800 pl-3' : 'mt-4'}`}
      >
        <div className="bg-slate-50 dark:bg-slate-900/60 border border-slate-200/60 dark:border-slate-800 rounded-xl p-3">
          {/* Header */}
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 mb-1">
            <div className="flex items-center gap-1.5 font-medium">
              <span className="font-bold text-[#0284C7] dark:text-sky-400">
                @{comment.authorUsername}
              </span>
              <span className="text-slate-300 dark:text-slate-700">·</span>
              <span className="text-[11px]">Just now</span>
            </div>

            <button
              type="button"
              onClick={() =>
                onReport({
                  id: comment.id,
                  type: 'comment',
                  content: comment.content
                })
              }
              className="text-slate-400 hover:text-rose-500 transition-colors p-1"
              title="Report reply"
            >
              <Flag className="w-3 h-3" />
            </button>
          </div>

          {/* Comment text */}
          {comment.content && (
            <p className="text-xs sm:text-sm text-slate-800 dark:text-slate-200 leading-relaxed whitespace-pre-line mb-2">
              {comment.content}
            </p>
          )}

          {/* GIF attachment */}
          {comment.gifUrl && (
            <div className="mb-2 rounded-lg overflow-hidden max-h-36 max-w-xs border border-slate-200 dark:border-slate-800">
              <img
                src={comment.gifUrl}
                alt="Reaction GIF"
                className="w-full h-auto object-cover"
              />
            </div>
          )}

          {/* Comment Actions: Reply & Collapse */}
          <div className="flex items-center gap-3 text-xs text-slate-500 font-semibold pt-1">
            {!isUnavailable && (
              <button
                type="button"
                onClick={() => {
                  if (!currentUsername) {
                    onRequireIdentity();
                    return;
                  }
                  setReplyingTo({ id: comment.id, author: comment.authorUsername });
                }}
                className="flex items-center gap-1 text-slate-600 dark:text-slate-400 hover:text-[#007AFF] transition-colors cursor-pointer"
              >
                <CornerDownRight className="w-3.5 h-3.5" />
                <span>Reply</span>
              </button>
            )}

            {hasReplies && (
              <button
                type="button"
                onClick={() => handleToggleCollapse(comment.id)}
                className="flex items-center gap-1 text-slate-400 hover:text-slate-600 transition-colors cursor-pointer"
              >
                {isCollapsed ? (
                  <>
                    <ChevronRight className="w-3.5 h-3.5" />
                    <span>{comment.replies!.length} replies</span>
                  </>
                ) : (
                  <>
                    <ChevronDown className="w-3.5 h-3.5" />
                    <span>Hide replies</span>
                  </>
                )}
              </button>
            )}
          </div>
        </div>

        {/* Render nested replies if not collapsed */}
        {!isCollapsed &&
          comment.replies &&
          comment.replies.map((reply) => renderComment(reply, Math.min(depth + 1, 3)))}
      </div>
    );
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-black/60 backdrop-blur-xs animate-in fade-in">
      <div className="relative w-full max-w-2xl bg-white dark:bg-[#0F172A] rounded-3xl shadow-2xl border border-slate-200/80 dark:border-slate-800 overflow-hidden h-[92vh] flex flex-col">
        {/* Header */}
        <div className="px-5 py-3.5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between shrink-0">
          <div>
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              Discussion Thread
            </h3>
            <span className="text-xs text-slate-500 dark:text-slate-400">
              {post.commentsCount || comments.length} community replies
            </span>
          </div>
          {currentUsername && !isUnavailable && (
            <button className="ml-auto px-2 text-xs text-blue-600" onClick={toggleSubscription}>
              {subscribed ? 'Following discussion' : 'Follow discussion'}
            </button>
          )}
          {subscriptionError && <span role="alert">{subscriptionError}</span>}
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-full text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Body: Post Details + Comments */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4">
          {/* Main Original Post Card */}
          <div className="p-4 bg-slate-50 dark:bg-slate-900/60 rounded-2xl border border-slate-200/80 dark:border-slate-800 space-y-2">
            <div className="flex items-center gap-2 text-xs text-slate-500 font-medium">
              <span className="font-bold text-[#0284C7] dark:text-sky-400">
                @{post.authorUsername}
              </span>
              <span className="px-2 py-0.5 rounded-md bg-sky-100/70 dark:bg-sky-950/60 text-[#0284C7] dark:text-sky-300 text-[10px] font-bold">
                {post.category}
              </span>
            </div>
            <h4 className="text-base font-bold text-slate-900 dark:text-white leading-snug">
              {post.title}
            </h4>
            {post.content && (
              <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed whitespace-pre-line">
                {post.content}
              </p>
            )}
            {post.imageUrl && (
              <img
                src={post.imageUrl}
                alt={post.title}
                className="rounded-xl w-full max-h-60 object-cover mt-2"
              />
            )}
          </div>

          {/* Comments Section Title */}
          <div className="text-xs font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider px-1 pt-1">
            Community Comments
          </div>

          {loading ? (
            <div className="py-12 flex flex-col items-center justify-center text-slate-400 gap-2">
              <Loader2 className="w-6 h-6 animate-spin text-[#007AFF]" />
              <span className="text-xs">Loading replies...</span>
            </div>
          ) : comments.length === 0 ? (
            <div className="py-12 text-center text-xs text-slate-400 bg-slate-50 dark:bg-slate-900/40 rounded-2xl border border-dashed border-slate-200 dark:border-slate-800 p-6">
              Be the first to join the conversation! Share your thoughts or ideas.
            </div>
          ) : (
            <div className="space-y-3">
              {comments.map((rootComment) => renderComment(rootComment))}
            </div>
          )}
        </div>

        {/* Footer Composer Bar */}
        <div className="p-3 sm:p-4 border-t border-slate-100 dark:border-slate-800 bg-white dark:bg-[#0F172A] shrink-0">
          {isUnavailable ? (
            <div className="p-3 rounded-xl bg-slate-100 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-xs text-slate-600 dark:text-slate-300 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-slate-500 shrink-0" />
              <span>This post has been deleted and can no longer receive comments or replies.</span>
            </div>
          ) : (
            <>
              {commentError && (
                <div className="mb-2 text-xs text-rose-600 dark:text-rose-400 font-medium">
                  {commentError}
                </div>
              )}

              {/* Replying indicator */}
              {replyingTo && (
                <div className="flex items-center justify-between pb-2 text-xs text-slate-500">
                  <span className="font-semibold text-[#007AFF]">
                    Replying to @{replyingTo.author}
                  </span>
                  <button
                    type="button"
                    onClick={() => setReplyingTo(null)}
                    className="text-slate-400 hover:text-slate-600 text-[11px]"
                  >
                    Cancel
                  </button>
                </div>
              )}

              {/* Selected GIF indicator */}
              {selectedGif && (
                <div className="relative inline-block mb-2">
                  <img
                    src={selectedGif.previewUrl}
                    alt={selectedGif.title}
                    className="h-16 w-auto rounded-lg border border-slate-200 dark:border-slate-700"
                  />
                  <button
                    type="button"
                    onClick={() => setSelectedGif(null)}
                    className="absolute -top-1.5 -right-1.5 p-0.5 rounded-full bg-slate-900 text-white text-xs"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </div>
              )}

              <form onSubmit={handleAddComment} className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowGifPicker(true)}
                  title="Add reaction GIF"
                  className="p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-500 hover:text-purple-600 dark:hover:text-purple-400 hover:bg-slate-50 transition-colors cursor-pointer"
                >
                  <Film className="w-4 h-4" />
                </button>

                <input
                  type="text"
                  value={newCommentText}
                  onChange={(e) => setNewCommentText(e.target.value)}
                  placeholder={
                    currentUsername
                      ? `Comment as @${currentUsername}...`
                      : 'Claim a username to join the discussion...'
                  }
                  disabled={isSubmitting}
                  className="flex-1 px-4 py-2.5 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl text-xs sm:text-sm text-slate-900 dark:text-white placeholder-slate-400 focus:outline-hidden focus:ring-2 focus:ring-[#007AFF]"
                />

                <button
                  type="submit"
                  disabled={isSubmitting || (!newCommentText.trim() && !selectedGif)}
                  className="p-2.5 rounded-xl bg-[#007AFF] hover:bg-blue-600 disabled:opacity-40 disabled:cursor-not-allowed text-white transition-all shadow-xs flex items-center justify-center cursor-pointer"
                >
                  {isSubmitting ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Send className="w-4 h-4" />
                  )}
                </button>
              </form>
            </>
          )}
        </div>

        {/* GIF Picker modal */}
        <GifPickerModal
          isOpen={showGifPicker}
          onClose={() => setShowGifPicker(false)}
          onSelectGif={(gif) => setSelectedGif(gif)}
        />
      </div>
    </div>
  );
};
