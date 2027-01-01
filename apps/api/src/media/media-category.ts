export const MEDIA_CATEGORIES = [
  'PROFILE_PICTURE',
  'PROFILE_BANNER',
  'POST_IMAGE',
  'COMMUNITY_IMAGE',
] as const;

export type MediaCategory = (typeof MEDIA_CATEGORIES)[number];
