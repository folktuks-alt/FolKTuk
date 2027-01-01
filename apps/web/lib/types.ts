export type Profile = {
  username: string;
  displayName: string;
  representationType?: 'INDIVIDUAL' | 'ORGANIZATION';
  organizationName?: string | null;
  legalName?: string | null;
  bio?: string | null;
  avatarUrl?: string | null;
  bannerUrl?: string | null;
  avatarMediaId?: string | null;
  bannerMediaId?: string | null;
  interests?: string[];
  visibility?: 'PUBLIC' | 'CONNECTIONS' | 'PRIVATE';
};

export type Post = {
  id: string;
  title: string;
  content: string;
  authorId: string;
  communityId?: string | null;
  published: boolean;
  createdAt: string;
  likes?: { id: string; userId?: string }[];
  reactions?: { id: string; userId: string; type: 'LIKE' | 'DISLIKE' }[];
  author?: { id: string; profile?: Profile | null };
  community?: { name: string; slug: string } | null;
};

export type Comment = {
  id: string;
  content: string;
  postId: string;
  authorId: string;
  createdAt: string;
};

export type PostLikedEvent = { postId: string; count: number };

export type Notification = {
  id: string;
  type: 'LIKE' | 'COMMENT' | 'FOLLOW';
  targetId: string;
  read: boolean;
  createdAt: string;
  actor: { id: string; profile?: Profile | null };
};

export type Community = {
  id: string;
  name: string;
  slug: string;
  visibility?: 'PUBLIC' | 'PRIVATE';
  createdAt: string;
  description?: string | null;
  topics?: string[];
  rules?: string[];
  bannerUrl?: string | null;
  avatarUrl?: string | null;
  memberCount?: number;
  posts?: Page<Post>;
};

export type Page<T> = { data: T[]; total: number; page: number; limit: number };
export type CursorPage<T> = { items: T[]; nextCursor: string | null };
export type TrendingTopic = { topic: string; count: number };
export type TrendingTag = { tag: string; count: number };
export type MediaCategory =
  | 'PROFILE_PICTURE'
  | 'PROFILE_BANNER'
  | 'POST_IMAGE'
  | 'COMMUNITY_IMAGE';

export type MediaUploadSession = {
  assetId: string;
  state: 'UPLOAD_PENDING';
  uploadUrl?: string;
  uploadFields?: Record<string, string>;
  uploadHeaders?: Record<string, string>;
  expiresAt: string;
};
export type SearchResult = {
  query: string;
  type: 'all' | 'posts' | 'communities' | 'tags';
  posts: Post[];
  communities: Community[];
  users: User[];
  tags: TrendingTag[];
};
export type User = {
  id: string;
  email?: string;
  createdAt: string;
  profile?: Profile | null;
  followerCount?: number;
  followingCount?: number;
};

export type ReviewerRole =
  | 'INVESTIGATOR'
  | 'DECISION_MAKER'
  | 'EVIDENCE_REVIEWER'
  | 'APPEAL_REVIEWER'
  | 'LEGAL_PRIVACY_OFFICER'
  | 'REVIEWER_ADMINISTRATOR'
  | 'PLATFORM_OWNER';
