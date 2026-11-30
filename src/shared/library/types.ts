// The library's items as the calls give and take them.

// A channel the user subscribes to; its avatar is kept inline, since every page's sidebar shows it.
export interface Subscription {
  channel_id: string;
  channel_name: string;
  avatar: string | null;
  subscribed_at: string;
}

// A video as the user watched it, once per video, counting how often.
export interface WatchedVideo {
  video_id: string;
  title: string;
  channel_id: string;
  channel_name: string;
  thumbnail: string;
  duration: number;
  watched_at: string;
  watch_count: number;
}

export type WatchInput = Pick<WatchedVideo, "video_id" | "title" | "channel_id" | "channel_name" | "thumbnail" | "duration">;

export interface WatchPage {
  entries: WatchedVideo[];
  total: number;
}

// A video kept whole in a playlist, so it still shows once YouTube pulls it and without asking YouTube again.
export interface PlaylistVideo {
  videoId: string;
  title: string;
  channelId: string;
  channelName: string;
  thumbnail: string;
  duration: number;
  viewCountText?: string;
  publishedText?: string;
}

// A playlist the user made, its videos in their order.
export interface OwnPlaylist {
  id: string;
  title: string;
  description: string | null;
  videos: PlaylistVideo[];
  created_at: string;
  updated_at: string;
}

// A YouTube playlist the user saved: a copy of its author's list as last fetched.
export interface SavedPlaylist {
  playlist_id: string;
  title: string;
  author: string;
  author_id: string | null;
  thumbnail: string;
  description: string | null;
  videos: PlaylistVideo[];
  subscribed_at: string;
  fetched_at: string;
}

export type SavedPlaylistInput = Pick<SavedPlaylist, "playlist_id" | "title" | "author" | "thumbnail" | "videos"> & {
  author_id?: string | null;
  description?: string | null;
};

// ── FreeTube ─────────────────────────────────────────────────────────────────

export interface FreetubeSubscription {
  id: string;
  name: string;
  thumbnail: string;
}

export interface FreetubeHistoryEntry {
  videoId: string;
  title: string;
  channelId: string;
  channelName: string;
  thumbnail: string;
  duration: number;
  watchedAt: string;
}

// What FreeTube kept on this computer: its subscriptions and watch history.
export interface FreetubeData {
  subscriptions: FreetubeSubscription[];
  history: FreetubeHistoryEntry[];
}

export interface ImportChoice {
  subscriptions: boolean;
  history: boolean;
}

export interface ImportCounts {
  subscriptions: number;
  history: number;
}
