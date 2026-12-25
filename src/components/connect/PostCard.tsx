import React, { useState, useEffect, useRef } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowBigUp,
  ArrowBigDown,
  MessageCircle,
  Smile,
  Bookmark,
  Share2,
  MoreHorizontal,
  Flag,
  Copy,
  Check,
  Pencil,
  Trash2,
  EyeOff,
  Clock,
  ShieldAlert
} from 'lucide-react';
import type { CommunityPost, CommunityReactionType } from '../../types/community';
import {
  communityService,
  getDeleteWindowInfo
} from '../../services/communityService';

interface PostCardProps {
  post: CommunityPost;
  onOpenComments: (post: CommunityPost) => void;
  onReport: (post: CommunityPost) => void;
  onRequireIdentity: () => void;
  onEdit?: (post: CommunityPost) => void;
  onDelete?: (postId: string) => void;
  onHide?: (postId: string) => void;
  onRequestRemoval?: (post: CommunityPost) => void;
  onToggleSave?: (postId: string, nextSaved: boolean) => void;
  currentUsername?: string | null;
}

export const PostCard: React.FC<PostCardProps> = ({
  post,
  onOpenComments,
  onReport,
  onRequireIdentity,
  onEdit,
  onDelete,
  onHide,
  onRequestRemoval,
  onToggleSave,
  currentUsername
}) => {
  const isAuthor = Boolean(
    currentUsername &&
      post.authorUsername &&
      currentUsername.toLowerCase() === post.authorUsername.toLowerCase()
  );

  const [currentVote, setCurrentVote] = useState<1 | -1 | 0>(post.userVote || 0);
  const [score, setScore] = useState<number>(post.score || 0);
  const [reactions, setReactions] = useState(post.reactionsCount || {});
  const [showReactionMenu, setShowReactionMenu] = useState(false);
  const [showOptionsMenu, setShowOptionsMenu] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [deleteExpiredOnServer, setDeleteExpiredOnServer] = useState(false);
  const [isSaved, setIsSaved] = useState(Boolean(post.isSaved));
  const [copiedLink, setCopiedLink] = useState(false);
  const [clockTick, setClockTick] = useState(0);

  const optionsMenuRef = useRef<HTMLDivElement | null>(null);
  const reactionMenuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setIsSaved(Boolean(post.isSaved));
  }, [post.isSaved]);

  useEffect(() => {
    setScore(post.score || 0);
  }, [post.score]);

  useEffect(() => {
    setReactions(post.reactionsCount || {});
  }, [post.reactionsCount]);

  // Periodically refresh remaining 24-hour deletion countdown for post authors
  useEffect(() => {
    if (!isAuthor) return;
    const timer = window.setInterval(() => setClockTick((t) => t + 1), 60000);
    return () => window.clearInterval(timer);
  }, [isAuthor]);

  // Close menus on outside click or Escape key
  useEffect(() => {
    if (!showOptionsMenu && !showReactionMenu) return;

    const handleClickOutside = (event: MouseEvent) => {
      const target = event.target as Node;
      if (showOptionsMenu && optionsMenuRef.current && !optionsMenuRef.current.contains(target)) {
        setShowOptionsMenu(false);
      }
      if (showReactionMenu && reactionMenuRef.current && !reactionMenuRef.current.contains(target)) {
        setShowReactionMenu(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setShowOptionsMenu(false);
        setShowReactionMenu(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [showOptionsMenu, showReactionMenu]);

  // Keep reference to clockTick so countdown re-evaluates cleanly each minute
  const deleteWindow = React.useMemo(
    () => getDeleteWindowInfo(post),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [post.createdAt, post.createdAtMs, post.deleteDeadlineAt, clockTick]
  );
  const canSelfDelete = isAuthor && deleteWindow.canSelfDelete && !deleteExpiredOnServer;

  const handleConfirmDelete = async () => {
    if (isDeleting) return;
    setIsDeleting(true);
    setDeleteError(null);
    const res = await communityService.deletePost(post.id);
    setIsDeleting(false);
    if (res.success) {
      setShowDeleteConfirm(false);
      onDelete?.(post.id);
    } else {
      if (res.code === 'DELETE_WINDOW_EXPIRED' || res.code === 'DELETE_WINDOW_UNVERIFIED') {
        setDeleteExpiredOnServer(true);
      }
      setDeleteError(res.error || 'Could not delete post. Please try again.');
    }
  };

  const handleToggleSave = () => {
    const nextSaved = !isSaved;
    setIsSaved(nextSaved);
    if (onToggleSave) {
      onToggleSave(post.id, nextSaved);
    } else if (currentUsername) {
      communityService.toggleBookmark(post.id, nextSaved).then((res) => {
        if (!res.success) setIsSaved(!nextSaved);
      });
    }
  };

  // Format relative time: e.g. "10 min ago", "2 hr ago", "1 day ago"
  const getRelativeTime = (isoString: string) => {
    try {
      const ms = Date.now() - new Date(isoString).getTime();
      const mins = Math.max(Math.floor(ms / (1000 * 60)), 1);
      if (mins < 60) return `${mins} min ago`;
      const hrs = Math.floor(mins / 60);
      if (hrs < 24) return `${hrs} hr ago`;
      const days = Math.floor(hrs / 24);
      return `${days} day${days === 1 ? '' : 's'} ago`;
    } catch {
      return 'just now';
    }
  };

  const handleVote = async (targetVote: 1 | -1) => {
    if (!currentUsername) {
      onRequireIdentity();
      return;
    }

    const previousVote = currentVote;
    const previousScore = score;
    const newVote = currentVote === targetVote ? 0 : targetVote;
    const scoreDiff = newVote - currentVote;

    setCurrentVote(newVote);
    setScore((prev) => prev + scoreDiff);

    const res = await communityService.votePost(post.id, newVote);
    if (res) {
      setScore(res.score);
      setCurrentVote(res.userVote);
    } else {
      setCurrentVote(previousVote);
      setScore(previousScore);
    }
  };

  const handleReaction = async (type: CommunityReactionType) => {
    setShowReactionMenu(false);
    if (!currentUsername) {
      onRequireIdentity();
      return;
    }

    const previousReactions = reactions;
    setReactions((prev) => ({
      ...prev,
      [type]: (prev[type] || 0) + 1
    }));

    const res = await communityService.reactPost(post.id, type);
    if (res) {
      setReactions(res);
    } else {
      setReactions(previousReactions);
    }
  };

  const handleCopyLink = async () => {
    const url = `${window.location.origin}/connect-post-detail?id=${encodeURIComponent(post.id)}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2000);
    } catch {
      // Clipboard unavailable in restricted browser contexts
    }
  };

  const handleShare = async () => {
    const url = `${window.location.origin}/connect-post-detail?id=${encodeURIComponent(post.id)}`;
    if (navigator.share) {
      try {
        await navigator.share({
          title: post.title,
          text: `Check out this discussion on MYJPG Connect: ${post.title}`,
          url
        });
        return;
      } catch {
        // Fallback to clipboard
      }
    }
    await handleCopyLink();
  };

  const totalReactions = Object.values(reactions).reduce((a, b) => a + (b || 0), 0);

  return (
    <article
      id={`post-${post.id}`}
      className="bg-white dark:bg-[#1E293B] border border-slate-200/80 dark:border-slate-800 rounded-2xl p-4 sm:p-5 shadow-2xs hover:border-slate-300 dark:hover:border-slate-700 transition-all select-none relative"
    >
      {/* 1. Header: @username · relative time & 3-dots Menu */}
      <div className="flex items-center justify-between gap-2 mb-2">
        <div className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400 font-medium truncate">
          <span className="font-bold text-[#0284C7] dark:text-sky-400 truncate">
            @{post.authorUsername}
          </span>
          <span className="text-slate-300 dark:text-slate-600">·</span>
          <span className="shrink-0">{getRelativeTime(post.createdAt)}</span>
          {post.isEdited && (
            <span className="text-[10px] text-slate-400 italic shrink-0">(edited)</span>
          )}
        </div>

        {/* 3-dots more menu */}
        <div className="relative" ref={optionsMenuRef}>
          <button
            type="button"
            aria-label="Post options"
            aria-expanded={showOptionsMenu}
            aria-haspopup="menu"
            onClick={() => setShowOptionsMenu((prev) => !prev)}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <MoreHorizontal className="w-4 h-4" />
          </button>

          <AnimatePresence>
            {showOptionsMenu && (
              <motion.div
                role="menu"
                initial={{ opacity: 0, scale: 0.96, y: -4 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.96, y: -4 }}
                transition={{ duration: 0.14 }}
                className="absolute right-0 top-8 z-30 w-56 bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-700 rounded-xl shadow-xl py-1.5 text-xs text-slate-700 dark:text-slate-200 overflow-hidden"
              >
                {isAuthor ? (
                  <>
                    {onEdit && (
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setShowOptionsMenu(false);
                          onEdit(post);
                        }}
                        className="w-full px-3 py-2 text-left hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center gap-2.5 cursor-pointer"
                      >
                        <Pencil className="w-3.5 h-3.5 text-sky-500 shrink-0" />
                        <span>Edit Post</span>
                      </button>
                    )}

                    {canSelfDelete ? (
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setShowOptionsMenu(false);
                          setDeleteError(null);
                          setShowDeleteConfirm(true);
                        }}
                        className="w-full px-3 py-2 text-left hover:bg-rose-50 dark:hover:bg-rose-950/40 text-rose-600 dark:text-rose-400 flex items-center justify-between gap-2 cursor-pointer"
                      >
                        <span className="flex items-center gap-2.5 font-medium">
                          <Trash2 className="w-3.5 h-3.5 shrink-0" />
                          <span>Delete Post</span>
                        </span>
                        {deleteWindow.label && (
                          <span className="text-[10px] font-semibold text-rose-500/90 dark:text-rose-300/90 bg-rose-50 dark:bg-rose-950/60 px-1.5 py-0.5 rounded flex items-center gap-1 shrink-0">
                            <Clock className="w-2.5 h-2.5" />
                            {deleteWindow.label}
                          </span>
                        )}
                      </button>
                    ) : (
                      <>
                        <div className="px-3 py-1.5 text-[10px] text-slate-400 dark:text-slate-500 flex items-center gap-1.5 border-y border-slate-100 dark:border-slate-800/80 my-0.5">
                          <Clock className="w-3 h-3 shrink-0" />
                          <span>24-hour delete window ended</span>
                        </div>
                        {onRequestRemoval && (
                          <button
                            type="button"
                            role="menuitem"
                            onClick={() => {
                              setShowOptionsMenu(false);
                              onRequestRemoval(post);
                            }}
                            className="w-full px-3 py-2 text-left hover:bg-amber-50 dark:hover:bg-amber-950/30 text-amber-700 dark:text-amber-400 flex items-center gap-2.5 cursor-pointer"
                          >
                            <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
                            <span>Request Removal</span>
                          </button>
                        )}
                      </>
                    )}

                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setShowOptionsMenu(false);
                        handleCopyLink();
                      }}
                      className="w-full px-3 py-2 text-left hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center gap-2.5 cursor-pointer"
                    >
                      <Copy className="w-3.5 h-3.5 shrink-0" />
                      <span>Copy Link</span>
                    </button>

                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setShowOptionsMenu(false);
                        handleToggleSave();
                      }}
                      className="w-full px-3 py-2 text-left hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center gap-2.5 cursor-pointer"
                    >
                      <Bookmark
                        className={`w-3.5 h-3.5 shrink-0 ${isSaved ? 'fill-current text-[#007AFF]' : ''}`}
                      />
                      <span>{isSaved ? 'Unsave Post' : 'Save Post'}</span>
                    </button>
                  </>
                ) : (
                  <>
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setShowOptionsMenu(false);
                        onReport(post);
                      }}
                      className="w-full px-3 py-2 text-left hover:bg-rose-50 dark:hover:bg-rose-950/40 text-rose-600 dark:text-rose-400 flex items-center gap-2.5 cursor-pointer"
                    >
                      <Flag className="w-3.5 h-3.5 shrink-0" />
                      <span>Report Post</span>
                    </button>

                    {onHide && (
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setShowOptionsMenu(false);
                          onHide(post.id);
                        }}
                        className="w-full px-3 py-2 text-left hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center gap-2.5 cursor-pointer"
                      >
                        <EyeOff className="w-3.5 h-3.5 shrink-0" />
                        <span>Hide Post</span>
                      </button>
                    )}

                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setShowOptionsMenu(false);
                        handleCopyLink();
                      }}
                      className="w-full px-3 py-2 text-left hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center gap-2.5 cursor-pointer"
                    >
                      <Copy className="w-3.5 h-3.5 shrink-0" />
                      <span>Copy Link</span>
                    </button>

                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setShowOptionsMenu(false);
                        handleToggleSave();
                      }}
                      className="w-full px-3 py-2 text-left hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center gap-2.5 cursor-pointer"
                    >
                      <Bookmark
                        className={`w-3.5 h-3.5 shrink-0 ${isSaved ? 'fill-current text-[#007AFF]' : ''}`}
                      />
                      <span>{isSaved ? 'Unsave Post' : 'Save Post'}</span>
                    </button>
                  </>
                )}
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>

      {/* 2. Topic Category Tag */}
      <div className="mb-2 flex items-center justify-between gap-2">
        <span className="inline-block bg-sky-50 dark:bg-sky-950/50 text-[#0284C7] dark:text-sky-400 text-[11px] font-semibold px-2.5 py-0.5 rounded-md border border-sky-100 dark:border-sky-900/50">
          {post.category}
        </span>
        {isAuthor && canSelfDelete && deleteWindow.label && (
          <span
            className="text-[10px] font-medium text-slate-400 dark:text-slate-500 flex items-center gap-1"
            title="Posts can be deleted by their author within 24 hours of publishing"
          >
            <Clock className="w-3 h-3" />
            <span>Delete: {deleteWindow.label}</span>
          </span>
        )}
      </div>

      {/* 3. Post Title */}
      <h2
        onClick={() => onOpenComments(post)}
        className="font-bold text-slate-900 dark:text-white text-base sm:text-lg leading-snug mb-1.5 cursor-pointer hover:text-[#007AFF] dark:hover:text-sky-400 transition-colors"
      >
        {post.title}
      </h2>

      {/* 4. Post Text Content */}
      {post.content && (
        <p
          onClick={() => onOpenComments(post)}
          className="text-slate-600 dark:text-slate-300 text-sm leading-relaxed mb-3 whitespace-pre-line cursor-pointer"
        >
          {post.content}
        </p>
      )}

      {/* 5. Optional Image / GIF attachment */}
      {(post.imageUrl || post.gifUrl) && (
        <div className="mb-3 rounded-xl overflow-hidden border border-slate-200/80 dark:border-slate-800 bg-slate-100 dark:bg-slate-900 max-h-96">
          <img
            src={post.imageUrl || post.gifUrl}
            alt={post.title}
            loading="lazy"
            className="w-full h-auto max-h-96 object-cover object-center"
          />
        </div>
      )}

      {/* 6. Optional Poll View */}
      {post.poll && post.poll.options && (
        <div className="mb-3 p-3 bg-slate-50 dark:bg-slate-900/70 border border-slate-200/60 dark:border-slate-800 rounded-xl space-y-2">
          <div className="text-xs font-bold text-slate-800 dark:text-slate-200">
            {post.poll.question || 'Community Poll'}
          </div>
          <div className="space-y-1.5">
            {post.poll.options.map((opt) => (
              <div
                key={opt.id}
                className="p-2 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-300 flex justify-between items-center"
              >
                <span>{opt.text}</span>
                <span className="text-[11px] text-slate-400 font-semibold">{opt.votes} votes</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 7. Bottom Actions Row */}
      <div className="flex items-center justify-between pt-1">
        <div className="flex items-center gap-2">
          <div className="bg-slate-100 dark:bg-slate-800/90 rounded-full px-2.5 py-1 flex items-center gap-1.5 text-xs font-bold text-slate-700 dark:text-slate-300 border border-slate-200/50 dark:border-slate-700/50">
            <button
              type="button"
              onClick={() => handleVote(1)}
              title="Upvote"
              className={`p-0.5 rounded-full hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors cursor-pointer ${
                currentVote === 1 ? 'text-[#007AFF] dark:text-sky-400' : 'text-slate-500'
              }`}
            >
              <ArrowBigUp className={`w-4 h-4 ${currentVote === 1 ? 'fill-current' : ''}`} />
            </button>
            <span className="min-w-[18px] text-center">{score}</span>
            <button
              type="button"
              onClick={() => handleVote(-1)}
              title="Downvote"
              className={`p-0.5 rounded-full hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors cursor-pointer ${
                currentVote === -1 ? 'text-rose-600 dark:text-rose-400' : 'text-slate-500'
              }`}
            >
              <ArrowBigDown className={`w-4 h-4 ${currentVote === -1 ? 'fill-current' : ''}`} />
            </button>
          </div>

          <button
            type="button"
            onClick={() => onOpenComments(post)}
            className="flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <MessageCircle className="w-4 h-4" />
            <span>{post.commentsCount || 0}</span>
          </button>

          <div className="relative" ref={reactionMenuRef}>
            <button
              type="button"
              onClick={() => setShowReactionMenu((prev) => !prev)}
              className="flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            >
              <Smile className="w-4 h-4 text-amber-500" />
              {totalReactions > 0 && <span>{totalReactions}</span>}
            </button>

            {showReactionMenu && (
              <div className="absolute left-0 bottom-8 z-30 flex items-center gap-1.5 p-1.5 bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-700 rounded-full shadow-xl">
                {(['like', 'love', 'laugh', 'helpful', 'surprise'] as CommunityReactionType[]).map(
                  (type) => (
                    <button
                      key={type}
                      type="button"
                      onClick={() => handleReaction(type)}
                      className="p-1 hover:scale-125 transition-transform text-base cursor-pointer"
                    >
                      {type === 'like' && '👍'}
                      {type === 'love' && '❤️'}
                      {type === 'laugh' && '😂'}
                      {type === 'helpful' && '💡'}
                      {type === 'surprise' && '😮'}
                    </button>
                  )
                )}
              </div>
            )}
          </div>
        </div>

        <div className="flex items-center gap-1 text-slate-400 dark:text-slate-500">
          <button
            type="button"
            onClick={handleToggleSave}
            title={isSaved ? 'Saved' : 'Save discussion'}
            className={`p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer ${
              isSaved ? 'text-[#007AFF] dark:text-sky-400' : ''
            }`}
          >
            <Bookmark className={`w-4 h-4 ${isSaved ? 'fill-current' : ''}`} />
          </button>

          <button
            type="button"
            onClick={handleShare}
            title="Share discussion"
            className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          >
            {copiedLink ? (
              <Check className="w-4 h-4 text-emerald-500" />
            ) : (
              <Share2 className="w-4 h-4" />
            )}
          </button>
        </div>
      </div>

      {/* Delete confirmation dialog */}
      <AnimatePresence>
        {showDeleteConfirm && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            onClick={() => {
              if (!isDeleting) setShowDeleteConfirm(false);
            }}
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs"
          >
            <motion.div
              role="alertdialog"
              aria-modal="true"
              aria-labelledby={`delete-title-${post.id}`}
              aria-describedby={`delete-desc-${post.id}`}
              initial={{ opacity: 0, scale: 0.94, y: 8 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 6 }}
              transition={{ type: 'spring', stiffness: 420, damping: 32 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-xs bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-700 rounded-2xl p-5 shadow-2xl space-y-3 text-center"
            >
              <div className="w-11 h-11 mx-auto rounded-full bg-rose-50 dark:bg-rose-950/60 border border-rose-100 dark:border-rose-900/50 flex items-center justify-center text-rose-600 dark:text-rose-400">
                <Trash2 className="w-5 h-5" />
              </div>
              <h3
                id={`delete-title-${post.id}`}
                className="text-base font-extrabold text-slate-900 dark:text-white"
              >
                Delete this post?
              </h3>
              <p
                id={`delete-desc-${post.id}`}
                className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed"
              >
                This post will be removed from JPG Connect.
              </p>
              {deleteError && (
                <div
                  role="alert"
                  className="p-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/60 text-xs text-rose-700 dark:text-rose-300 font-medium space-y-2"
                >
                  <p>{deleteError}</p>
                  {deleteExpiredOnServer && onRequestRemoval && (
                    <button
                      type="button"
                      onClick={() => {
                        setShowDeleteConfirm(false);
                        onRequestRemoval(post);
                      }}
                      className="w-full py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold cursor-pointer"
                    >
                      Request Removal Instead
                    </button>
                  )}
                </div>
              )}
              <div className="grid grid-cols-2 gap-2 pt-1">
                <button
                  type="button"
                  disabled={isDeleting}
                  onClick={() => setShowDeleteConfirm(false)}
                  className="py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 disabled:opacity-50 text-slate-700 dark:text-slate-200 text-xs font-bold transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={isDeleting || deleteExpiredOnServer}
                  onClick={handleConfirmDelete}
                  className="py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white text-xs font-bold transition-colors cursor-pointer"
                >
                  {isDeleting ? 'Deleting...' : 'Delete Post'}
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </article>
  );
};
