import React, { useState } from 'react';
import {
  ArrowBigUp,
  ArrowBigDown,
  MessageCircle,
  Smile,
  Bookmark,
  Share2,
  MoreHorizontal,
  Flag,
  VolumeX,
  Copy,
  Check
} from 'lucide-react';
import type { CommunityPost, CommunityReactionType } from '../../types/community';
import { communityService } from '../../services/communityService';
import { useAuth } from '../../context/AuthContext';

interface PostCardProps {
  post: CommunityPost;
  onOpenComments: (post: CommunityPost) => void;
  onReport: (post: CommunityPost) => void;
  onRequireIdentity: () => void;
  currentUsername?: string | null;
}

export const PostCard: React.FC<PostCardProps> = ({
  post,
  onOpenComments,
  onReport,
  onRequireIdentity,
  currentUsername
}) => {
  const { user } = useAuth();
  const [currentVote, setCurrentVote] = useState<1 | -1 | 0>(post.userVote || 0);
  const [score, setScore] = useState<number>(post.score || 0);
  const [reactions, setReactions] = useState(post.reactionsCount || {});
  const [showReactionMenu, setShowReactionMenu] = useState(false);
  const [showOptionsMenu, setShowOptionsMenu] = useState(false);
  const [isSaved, setIsSaved] = useState(Boolean(post.isSaved));
  const [copiedLink, setCopiedLink] = useState(false);

  // Format relative time: e.g. "10 min ago", "2 hr ago", "1 day ago"
  const getRelativeTime = (isoString: string) => {
    try {
      const ms = Date.now() - new Date(isoString).getTime();
      const mins = Math.max(Math.floor(ms / (1000 * 60)), 1);
      if (mins < 60) return `${mins} min ago`;
      const hrs = Math.floor(mins / 60);
      if (hrs < 24) return `${hrs} hr ago`;
      const days = Math.floor(hrs / 24);
      return `${days} day ago`;
    } catch {
      return 'just now';
    }
  };

  const handleVote = async (targetVote: 1 | -1) => {
    if (!currentUsername) {
      onRequireIdentity();
      return;
    }

    const newVote = currentVote === targetVote ? 0 : targetVote;
    const scoreDiff = newVote - currentVote;

    // Optimistic update
    setCurrentVote(newVote);
    setScore((prev) => prev + scoreDiff);

    const res = await communityService.votePost(post.id, newVote);
    if (res) {
      setScore(res.score);
      setCurrentVote(res.userVote);
    }
  };

  const handleReaction = async (type: CommunityReactionType) => {
    setShowReactionMenu(false);
    if (!currentUsername) {
      onRequireIdentity();
      return;
    }

    // Optimistic update
    setReactions((prev) => ({
      ...prev,
      [type]: (prev[type] || 0) + 1
    }));

    const res = await communityService.reactPost(post.id, type);
    if (res) {
      setReactions(res);
    }
  };

  const handleShare = async () => {
    const url = `${window.location.origin}/connect#post-${post.id}`;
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
    await navigator.clipboard.writeText(url);
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 2000);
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
        <div className="relative">
          <button
            type="button"
            onClick={() => setShowOptionsMenu(!showOptionsMenu)}
            className="p-1 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <MoreHorizontal className="w-4 h-4" />
          </button>

          {showOptionsMenu && (
            <div className="absolute right-0 top-7 z-20 w-44 bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-700 rounded-xl shadow-xl py-1 text-xs text-slate-700 dark:text-slate-200">
              <button
                type="button"
                onClick={() => {
                  setShowOptionsMenu(false);
                  handleShare();
                }}
                className="w-full px-3 py-2 text-left hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center gap-2 cursor-pointer"
              >
                <Copy className="w-3.5 h-3.5" />
                <span>Copy discussion link</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowOptionsMenu(false);
                  onReport(post);
                }}
                className="w-full px-3 py-2 text-left hover:bg-rose-50 dark:hover:bg-rose-950/40 text-rose-600 dark:text-rose-400 flex items-center gap-2 cursor-pointer"
              >
                <Flag className="w-3.5 h-3.5" />
                <span>Report discussion</span>
              </button>
            </div>
          )}
        </div>
      </div>

      {/* 2. Topic Category Pill */}
      <div className="mb-2">
        <span className="inline-block bg-sky-50 dark:bg-sky-950/50 text-[#0284C7] dark:text-sky-400 text-[11px] font-semibold px-2.5 py-0.5 rounded-md border border-sky-100 dark:border-sky-900/50">
          {post.category}
        </span>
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

      {/* 7. Bottom Actions Row (Screenshot match) */}
      <div className="flex items-center justify-between pt-1">
        {/* Left Side: Vote Pill, Comments, Reaction */}
        <div className="flex items-center gap-2">
          {/* Vote pill: ↑ score ↓ */}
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

          {/* Comments count pill */}
          <button
            type="button"
            onClick={() => onOpenComments(post)}
            className="flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <MessageCircle className="w-4 h-4" />
            <span>{post.commentsCount || 0}</span>
          </button>

          {/* Emoji reaction button */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setShowReactionMenu(!showReactionMenu)}
              className="flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            >
              <Smile className="w-4 h-4 text-amber-500" />
              {totalReactions > 0 && <span>{totalReactions}</span>}
            </button>

            {/* Reaction popup */}
            {showReactionMenu && (
              <div className="absolute left-0 bottom-8 z-30 flex items-center gap-1.5 p-1.5 bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-700 rounded-full shadow-xl animate-in zoom-in-95">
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

        {/* Right Side: Save & Share */}
        <div className="flex items-center gap-1 text-slate-400 dark:text-slate-500">
          <button
            type="button"
            onClick={() => setIsSaved(!isSaved)}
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
    </article>
  );
};
