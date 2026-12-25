export type CommunityCategory =
  | 'General Discussion'
  | 'Ask Jalpaiguri'
  | 'Local Updates'
  | 'Civic Issues'
  | 'Education & Careers'
  | 'Food & Lifestyle'
  | 'Events & Activities'
  | 'Suggestions for MYJPG';

export const COMMUNITY_CATEGORIES: CommunityCategory[] = [
  'General Discussion',
  'Ask Jalpaiguri',
  'Local Updates',
  'Civic Issues',
  'Education & Careers',
  'Food & Lifestyle',
  'Events & Activities',
  'Suggestions for MYJPG'
];

export type FeedSortOption = 'trending' | 'latest' | 'top_today' | 'top_week' | 'unanswered';

export interface PollOption {
  id: string;
  text: string;
  votes: number;
}

export interface CommunityPoll {
  question: string;
  options: PollOption[];
  totalVotes: number;
  userVotedOptionId?: string;
  expiresAt?: string;
}

export type CommunityReactionType = 'like' | 'love' | 'laugh' | 'helpful' | 'surprise';

export interface CommunityPost {
  id: string;
  authorUsername: string;
  authorOpaqueId: string;
  title: string;
  content: string;
  category: CommunityCategory;
  imageUrl?: string;
  thumbnailUrl?: string;
  gifUrl?: string;
  poll?: CommunityPoll;
  upvotes: number;
  downvotes: number;
  score: number;
  commentsCount: number;
  reactionsCount?: Partial<Record<CommunityReactionType, number>>;
  status: 'published' | 'pending_review' | 'rejected' | 'quarantined' | 'removed' | 'deleted';
  isEdited?: boolean;
  userVote?: 1 | -1 | 0;
  userReaction?: CommunityReactionType;
  isSaved?: boolean;
  createdAt: string;
  createdAtMs?: number;
  updatedAt: string;
  deletedAt?: string;
  deletedBy?: 'author' | 'admin';
  deleteDeadlineAt?: string;
}

export interface CommunityComment {
  id: string;
  postId: string;
  parentCommentId?: string | null;
  authorUsername: string;
  authorOpaqueId: string;
  content: string;
  gifUrl?: string;
  upvotes: number;
  downvotes: number;
  score: number;
  reactionsCount?: Partial<Record<CommunityReactionType, number>>;
  userVote?: 1 | -1 | 0;
  userReaction?: CommunityReactionType;
  replies?: CommunityComment[];
  repliesCount?: number;
  status: 'published' | 'rejected' | 'removed' | 'deleted';
  isEdited?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface CommunityReport {
  id: string;
  targetType: 'post' | 'comment';
  targetId: string;
  requestType?: 'report' | 'author_removal_request';
  postTitle?: string;
  targetContent?: string;
  targetAuthorUsername?: string;
  reporterOpaqueId: string;
  reason:
    | 'nudity'
    | 'harassment'
    | 'spam'
    | 'misinformation'
    | 'personal_info'
    | 'scam'
    | 'threat'
    | 'author_removal'
    | 'privacy_removal'
    | 'other';
  details?: string;
  status: 'open' | 'reviewed' | 'actioned' | 'dismissed';
  createdAt: string;
  reviewedAt?: string;
}

export interface CommunityIdentityProfile {
  username: string;
  normalizedUsername: string;
  authorOpaqueId: string;
  claimedAt: string;
  lastUsernameChange?: string;
  postCount?: number;
  commentCount?: number;
  isSuspended?: boolean;
}

export interface CommunityGifItem {
  id: string;
  url: string;
  previewUrl: string;
  title: string;
  width: number;
  height: number;
}
