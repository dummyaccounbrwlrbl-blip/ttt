export interface YouTubeChannelProfile {
  id: string;
  title: string;
  customUrl?: string;
  thumbnailUrl: string;
  subscriberCount?: string;
  videoCount?: string;
}

export interface YouTubeVideo {
  id: string;
  title: string;
  description: string;
  channelId: string;
  channelTitle: string;
  publishedAt: string;
  thumbnailUrl: string;
  viewCount?: string;
  likeCount?: string;
  commentCount?: string;
  duration?: string;
}

export interface YouTubeSubscription {
  id: string;
  channelId: string;
  title: string;
  description: string;
  thumbnailUrl: string;
}

export interface YouTubeComment {
  id: string;
  authorDisplayName: string;
  authorProfileImageUrl: string;
  authorChannelId?: string;
  textDisplay: string;
  textOriginal: string;
  likeCount: number;
  publishedAt: string;
  updatedAt: string;
  parentId?: string;
}

export interface YouTubeCommentThread {
  id: string;
  videoId: string;
  topLevelComment: YouTubeComment;
  totalReplyCount: number;
  replies: YouTubeComment[];
  canReply: boolean;
}

export type VideoRating = 'like' | 'dislike' | 'none';

export type AppView = 'home' | 'shorts' | 'subscriptions' | 'liked' | 'comments' | 'apk';

export type ConfirmationAction =
  | {
      type: 'post_comment';
      videoId: string;
      videoTitle: string;
      text: string;
    }
  | {
      type: 'reply_comment';
      videoId: string;
      videoTitle: string;
      parentId: string;
      parentAuthor: string;
      text: string;
    }
  | {
      type: 'edit_comment';
      commentId: string;
      videoTitle: string;
      originalText: string;
      text: string;
    }
  | {
      type: 'delete_comment';
      commentId: string;
      videoTitle: string;
      text: string;
    };
