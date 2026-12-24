import React, { useState, useEffect } from 'react';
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
import { Loader2, MessageSquare, AlertCircle, Sparkles, CheckCircle2 } from 'lucide-react';

export const ConnectView: React.FC = () => {
  const { user, firebaseUser } = useAuth();
  const { navigate, params, currentView } = useNav();

  const [currentUsername, setCurrentUsername] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState('trending');
  const [posts, setPosts] = useState<CommunityPost[]>([]);
  const [loading, setLoading] = useState(true);

  // Modals
  const [isIdentityModalOpen, setIsIdentityModalOpen] = useState(false);
  const [isComposerOpen, setIsComposerOpen] = useState(false);
  const [editingPost, setEditingPost] = useState<CommunityPost | null>(null);
  const [activeCommentsPost, setActiveCommentsPost] = useState<CommunityPost | null>(null);

  useEffect(() => {
    if (currentView !== 'connect-post-detail' || !params?.id) return;
    let active = true;
    import('firebase/firestore').then(async ({doc, getDoc}) => {
      const {db} = await import('../../lib/firebase');
      const post = await getDoc(doc(db, 'communityPosts', params.id));
      if (active && post.get('status') === 'published') setActiveCommentsPost({...post.data(), id:post.id} as CommunityPost);
    }).catch(() => {});
    return () => {active = false;};
  }, [currentView, params?.id]);

  // Reporting modal state
  const [reportingTarget, setReportingTarget] = useState<{
    id: string;
    type: 'post' | 'comment';
    content?: string;
  } | null>(null);
  const [reportReason, setReportReason] = useState('harassment');
  const [reportDetails, setReportDetails] = useState('');
  const [reportSubmitted, setReportSubmitted] = useState(false);

  // Load citizen identity
  useEffect(() => {
    if (firebaseUser || user) {
      communityService.getMyIdentity().then((identity) => {
        if (identity?.username) {
          setCurrentUsername(identity.username);
        } else {
          // Open identity modal on first visit if logged in
          setIsIdentityModalOpen(true);
        }
      });
    }
  }, [firebaseUser, user]);

  // Determine category & sort from activeTab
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

  // Fetch / Subscribe to posts with cleanup
  useEffect(() => {
    setLoading(true);
    const { category, sort } = getCategoryAndSort(activeTab);

    // Initial fetch
    communityService
      .getPosts({ category, sort, limit: 30 })
      .then((data) => {
        setPosts(data);
        setLoading(false);
      })
      .catch(() => setLoading(false));

    // Bounded real-time listener for live updates
    const unsubscribe = communityService.subscribeToFeed(category, (livePosts) => {
      setPosts(livePosts);
      setLoading(false);
    });

    return () => {
      unsubscribe();
    };
  }, [activeTab]);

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

  return (
    <div className="w-full min-h-full bg-[#FAF8F5] dark:bg-[#020617] text-[#0F172A] dark:text-[#F8FAFC] pb-28 transition-colors">
      <div className="w-full max-w-2xl mx-auto px-3 sm:px-4 pt-3 sm:pt-4">
        {/* Connect Header matching screenshot */}
        <ConnectHeader
          activeTab={activeTab}
          onTabChange={setActiveTab}
          onStartConversation={handleStartConversation}
          currentUsername={currentUsername}
          onOpenIdentityModal={() => setIsIdentityModalOpen(true)}
        />

        {/* Post List */}
        {loading && posts.length === 0 ? (
          <div className="py-20 flex flex-col items-center justify-center text-slate-400 gap-2">
            <Loader2 className="w-7 h-7 animate-spin text-[#007AFF]" />
            <span className="text-xs font-medium">Loading Jalpaiguri discussions...</span>
          </div>
        ) : posts.length === 0 ? (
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
            {posts.map((post) => (
              <PostCard
                key={post.id}
                post={post}
                currentUsername={currentUsername}
                onOpenComments={(p) => setActiveCommentsPost(p)}
                onReport={(p) =>
                  setReportingTarget({ id: p.id, type: 'post', content: p.title })
                }
                onEdit={(p) => {
                  setEditingPost(p);
                  setIsComposerOpen(true);
                }}
                onDelete={(deletedId) =>
                  setPosts((prev) => prev.filter((p) => p.id !== deletedId))
                }
                onHide={(hiddenId) =>
                  setPosts((prev) => prev.filter((p) => p.id !== hiddenId))
                }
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
          isOpen={Boolean(activeCommentsPost)}
          onClose={() => setActiveCommentsPost(null)}
          currentUsername={currentUsername}
          onRequireIdentity={() => setIsIdentityModalOpen(true)}
          onReport={(t) => setReportingTarget(t)}
        />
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
