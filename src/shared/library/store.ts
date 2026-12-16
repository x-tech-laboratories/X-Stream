// The user's own YouTube library, kept on every device and synced: the channels they subscribe to, the videos they
// watched, their own playlists, and the YouTube playlists they saved.

// ── Imports ──────────────────────────────────────────────────────────────────

import { define_feature } from "@x-tech-laboratories/x-app/app/define";
import { in_transaction, type SqlDatabase } from "@x-tech-laboratories/x-app/sql";

import { library_api } from "./api.ts";
import { add_to_group, create_group } from "./groups.ts";
import { import_search } from "./searches.ts";
import type { FreetubeData, FreetubePlaylist, ImportChoice, ImportCounts, OwnPlaylist, PlaylistVideo, SavedPlaylist, SavedPlaylistInput, Subscription, WatchedVideo, WatchInput, WatchPage } from "./types.ts";

// ── Schema ───────────────────────────────────────────────────────────────────

const migrations = [
  `CREATE TABLE library_subscriptions (
     channel_id TEXT PRIMARY KEY, channel_name TEXT NOT NULL, avatar TEXT, subscribed_at TEXT NOT NULL
   ) WITHOUT ROWID;
   CREATE TABLE library_watches (
     video_id TEXT PRIMARY KEY, title TEXT NOT NULL, channel_id TEXT NOT NULL, channel_name TEXT NOT NULL,
     thumbnail TEXT NOT NULL, duration INTEGER NOT NULL DEFAULT 0, watched_at TEXT NOT NULL, watch_count INTEGER NOT NULL DEFAULT 1
   ) WITHOUT ROWID;
   CREATE INDEX library_watches_by_time ON library_watches (watched_at);
   CREATE TABLE library_playlists (
     id TEXT PRIMARY KEY, title TEXT NOT NULL, description TEXT, videos TEXT NOT NULL DEFAULT '[]',
     created_at TEXT NOT NULL, updated_at TEXT NOT NULL
   );
   CREATE TABLE library_saved_playlists (
     playlist_id TEXT PRIMARY KEY, title TEXT NOT NULL, author TEXT NOT NULL, author_id TEXT, thumbnail TEXT NOT NULL,
     description TEXT, videos TEXT NOT NULL DEFAULT '[]', subscribed_at TEXT NOT NULL, fetched_at TEXT NOT NULL
   ) WITHOUT ROWID`,
  `ALTER TABLE library_watches ADD COLUMN progress REAL NOT NULL DEFAULT 0`,
  // Subscribing from a watch page once stored a channel with no id, beside the real one.
  `DELETE FROM library_subscriptions WHERE channel_id = ''`,
];

// ── Rows ─────────────────────────────────────────────────────────────────────

type Row = Record<string, unknown>;

const text_or_null = (value: unknown): string | null => (typeof value === "string" && value !== "" ? value : null);

function videos_of(value: unknown): PlaylistVideo[] {
  try {
    const parsed: unknown = JSON.parse(String(value ?? "[]"));
    return Array.isArray(parsed) ? (parsed as PlaylistVideo[]) : [];
  } catch {
    return [];
  }
}

const subscription_of = (row: Row): Subscription => ({
  channel_id: String(row.channel_id),
  channel_name: String(row.channel_name),
  avatar: text_or_null(row.avatar),
  subscribed_at: String(row.subscribed_at),
});

const watch_of = (row: Row): WatchedVideo => ({
  video_id: String(row.video_id),
  title: String(row.title),
  channel_id: String(row.channel_id),
  channel_name: String(row.channel_name),
  thumbnail: String(row.thumbnail),
  duration: Number(row.duration),
  watched_at: String(row.watched_at),
  watch_count: Number(row.watch_count),
  progress: Number(row.progress ?? 0),
});

const playlist_of = (row: Row): OwnPlaylist => ({
  id: String(row.id),
  title: String(row.title),
  description: text_or_null(row.description),
  videos: videos_of(row.videos),
  created_at: String(row.created_at),
  updated_at: String(row.updated_at),
});

const saved_of = (row: Row): SavedPlaylist => ({
  playlist_id: String(row.playlist_id),
  title: String(row.title),
  author: String(row.author),
  author_id: text_or_null(row.author_id),
  thumbnail: String(row.thumbnail),
  description: text_or_null(row.description),
  videos: videos_of(row.videos),
  subscribed_at: String(row.subscribed_at),
  fetched_at: String(row.fetched_at),
});

const now = (): string => new Date().toISOString();

// A thumbnail kept inline by an older version gives way to YouTube's own address for it.
export function thumbnail_url(thumbnail: string, video_id: string): string {
  return thumbnail && !thumbnail.startsWith("data:") ? thumbnail : `https://i.ytimg.com/vi/${video_id}/hqdefault.jpg`;
}

// Short enough to read in an address, and unique on one device.
function new_playlist_id(): string {
  return `p${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
}

// ── Subscriptions ────────────────────────────────────────────────────────────

function get_subscription(database: SqlDatabase, channel_id: string): Subscription | null {
  const row = database.prepare("SELECT * FROM library_subscriptions WHERE channel_id = ?").get(channel_id) as Row | undefined;
  return row ? subscription_of(row) : null;
}

// Subscribing again renames the channel and keeps its first date; an avatar given replaces the kept one, none keeps it.
function subscribe_channel(database: SqlDatabase, channel_id: string, channel_name: string, avatar?: string | null): Subscription {
  if (!channel_id) throw new Error("A subscription needs the channel's id.");
  database
    .prepare(
      `INSERT INTO library_subscriptions (channel_id, channel_name, avatar, subscribed_at) VALUES (?, ?, ?, ?)
       ON CONFLICT (channel_id) DO UPDATE SET channel_name = excluded.channel_name, avatar = COALESCE(excluded.avatar, avatar)`,
    )
    .run(channel_id, channel_name, avatar || null, now());
  return get_subscription(database, channel_id)!;
}

// ── Watches ──────────────────────────────────────────────────────────────────

// An imported watch counts once: importing it again keeps the count and takes the later time and the further progress.
function import_watch(database: SqlDatabase, video: WatchInput, watched_at: string, progress: number): void {
  database
    .prepare(
      `INSERT INTO library_watches (video_id, title, channel_id, channel_name, thumbnail, duration, watched_at, watch_count, progress)
       VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?)
       ON CONFLICT (video_id) DO UPDATE SET watched_at = MAX(watched_at, excluded.watched_at), progress = MAX(progress, excluded.progress)`,
    )
    .run(video.video_id, video.title, video.channel_id, video.channel_name, thumbnail_url(video.thumbnail, video.video_id), Math.round(video.duration || 0), watched_at, seconds_of(progress));
}

// A progress given is kept when it is further along than the one kept.
function record_watch(database: SqlDatabase, video: WatchInput, watched_at: string = now(), progress = 0): WatchedVideo {
  database
    .prepare(
      `INSERT INTO library_watches (video_id, title, channel_id, channel_name, thumbnail, duration, watched_at, watch_count, progress)
       VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?)
       ON CONFLICT (video_id) DO UPDATE SET title = excluded.title, channel_id = excluded.channel_id, channel_name = excluded.channel_name,
         thumbnail = excluded.thumbnail, duration = excluded.duration, watched_at = MAX(watched_at, excluded.watched_at), watch_count = watch_count + 1,
         progress = MAX(progress, excluded.progress)`,
    )
    .run(video.video_id, video.title, video.channel_id, video.channel_name, thumbnail_url(video.thumbnail, video.video_id), Math.round(video.duration || 0), watched_at, seconds_of(progress));
  return watch_of(database.prepare("SELECT * FROM library_watches WHERE video_id = ?").get(video.video_id) as Row);
}

// A position as whole tenths of a second, never below 0.
const seconds_of = (value: number): number => (Number.isFinite(value) && value > 0 ? Math.round(value * 10) / 10 : 0);

// ── Playlists ────────────────────────────────────────────────────────────────

function get_playlist(database: SqlDatabase, id: string): OwnPlaylist | null {
  const row = database.prepare("SELECT * FROM library_playlists WHERE id = ?").get(id) as Row | undefined;
  return row ? playlist_of(row) : null;
}

function own_playlist(database: SqlDatabase, id: string): OwnPlaylist {
  const playlist = get_playlist(database, id);
  if (!playlist) throw new Error(`There is no playlist ${id}.`);
  return playlist;
}

function set_videos(database: SqlDatabase, id: string, videos: PlaylistVideo[]): OwnPlaylist {
  database.prepare("UPDATE library_playlists SET videos = ?, updated_at = ? WHERE id = ?").run(JSON.stringify(videos), now(), id);
  return own_playlist(database, id);
}

// A FreeTube playlist under an id of its own, so importing again updates it; videos the copy lacks are added at the end.
function import_playlist(database: SqlDatabase, playlist: FreetubePlaylist): void {
  const id = `freetube-${playlist.id}`;
  const kept = get_playlist(database, id);
  const at = now();
  if (!kept) {
    database
      .prepare("INSERT INTO library_playlists (id, title, description, videos, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)")
      .run(id, playlist.title, playlist.description || null, JSON.stringify(playlist.videos), at, at);
    return;
  }
  const have = new Set(kept.videos.map((video) => video.videoId));
  const videos = [...kept.videos, ...playlist.videos.filter((video) => !have.has(video.videoId))];
  database
    .prepare("UPDATE library_playlists SET title = ?, description = ?, videos = ?, updated_at = ? WHERE id = ?")
    .run(playlist.title, playlist.description || null, JSON.stringify(videos), at, id);
}

function get_saved_playlist(database: SqlDatabase, playlist_id: string): SavedPlaylist | null {
  const row = database.prepare("SELECT * FROM library_saved_playlists WHERE playlist_id = ?").get(playlist_id) as Row | undefined;
  return row ? saved_of(row) : null;
}

// ── Feature ──────────────────────────────────────────────────────────────────

export const library_feature = define_feature({
  id: "library",
  migrations,
  tables: [
    { name: "library_subscriptions", key_columns: ["channel_id"] },
    { name: "library_watches", key_columns: ["video_id"] },
    { name: "library_playlists", key_columns: ["id"] },
    { name: "library_saved_playlists", key_columns: ["playlist_id"] },
  ],
  methods: {
    // ── Subscriptions
    list_subscriptions: (database: SqlDatabase): Subscription[] =>
      (database.prepare("SELECT * FROM library_subscriptions ORDER BY channel_name COLLATE NOCASE").all() as Row[]).map(subscription_of),
    get_subscription,
    subscribe_channel,
    unsubscribe_channel: (database: SqlDatabase, channel_id: string): void => void database.prepare("DELETE FROM library_subscriptions WHERE channel_id = ?").run(channel_id),

    // ── Watches
    list_watches: (database: SqlDatabase, limit = 50, offset = 0): WatchPage => ({
      entries: (database.prepare("SELECT * FROM library_watches ORDER BY watched_at DESC, video_id LIMIT ? OFFSET ?").all(limit, offset) as Row[]).map(watch_of),
      total: Number((database.prepare("SELECT count(*) AS total FROM library_watches").get() as { total: number }).total),
    }),
    list_watched_video_ids: (database: SqlDatabase): string[] => (database.prepare("SELECT video_id FROM library_watches").all() as { video_id: string }[]).map((row) => row.video_id),
    list_watched_channel_ids: (database: SqlDatabase): string[] => (database.prepare("SELECT DISTINCT channel_id FROM library_watches").all() as { channel_id: string }[]).map((row) => row.channel_id),
    list_watch_counts: (database: SqlDatabase): Record<string, number> =>
      Object.fromEntries((database.prepare("SELECT channel_id, count(*) AS watched FROM library_watches GROUP BY channel_id").all() as { channel_id: string; watched: number }[]).map((row) => [row.channel_id, Number(row.watched)])),
    list_watches_without_channel: (database: SqlDatabase): string[] =>
      (database.prepare("SELECT video_id FROM library_watches WHERE channel_id = ''").all() as { video_id: string }[]).map((row) => row.video_id),
    set_watch_channel: (database: SqlDatabase, video_id: string, channel_id: string, channel_name: string): void => {
      if (!channel_id) throw new Error("A watched video's channel needs its id.");
      database.prepare("UPDATE library_watches SET channel_id = ?, channel_name = ? WHERE video_id = ? AND channel_id = ''").run(channel_id, channel_name, video_id);
    },
    record_watch: (database: SqlDatabase, video: WatchInput): WatchedVideo => record_watch(database, video),
    // Only a video already in the history keeps a position.
    set_watch_progress: (database: SqlDatabase, video_id: string, seconds: number): void =>
      void database.prepare("UPDATE library_watches SET progress = ? WHERE video_id = ?").run(seconds_of(seconds), video_id),
    set_watch_thumbnail: (database: SqlDatabase, video_id: string, thumbnail: string): void =>
      void database.prepare("UPDATE library_watches SET thumbnail = ? WHERE video_id = ?").run(thumbnail_url(thumbnail, video_id), video_id),
    remove_watch: (database: SqlDatabase, video_id: string): void => void database.prepare("DELETE FROM library_watches WHERE video_id = ?").run(video_id),
    clear_watches: (database: SqlDatabase): void => void database.prepare("DELETE FROM library_watches").run(),

    // ── Own playlists
    list_playlists: (database: SqlDatabase): OwnPlaylist[] => (database.prepare("SELECT * FROM library_playlists ORDER BY title COLLATE NOCASE").all() as Row[]).map(playlist_of),
    get_playlist,
    create_playlist: (database: SqlDatabase, title: string, description?: string | null): OwnPlaylist => {
      const id = new_playlist_id();
      const at = now();
      database.prepare("INSERT INTO library_playlists (id, title, description, videos, created_at, updated_at) VALUES (?, ?, ?, '[]', ?, ?)").run(id, title, description || null, at, at);
      return own_playlist(database, id);
    },
    // A description left out keeps the one there.
    rename_playlist: (database: SqlDatabase, id: string, title: string, description?: string | null): OwnPlaylist => {
      const playlist = own_playlist(database, id);
      database.prepare("UPDATE library_playlists SET title = ?, description = ?, updated_at = ? WHERE id = ?").run(title, description === undefined ? playlist.description : description || null, now(), id);
      return own_playlist(database, id);
    },
    delete_playlist: (database: SqlDatabase, id: string): void => void database.prepare("DELETE FROM library_playlists WHERE id = ?").run(id),
    // A video already in the playlist stays where it is.
    add_to_playlist: (database: SqlDatabase, id: string, video: PlaylistVideo): OwnPlaylist => {
      const playlist = own_playlist(database, id);
      if (playlist.videos.some((each) => each.videoId === video.videoId)) return playlist;
      return set_videos(database, id, [...playlist.videos, video]);
    },
    remove_from_playlist: (database: SqlDatabase, id: string, video_id: string): OwnPlaylist => {
      const playlist = own_playlist(database, id);
      return set_videos(database, id, playlist.videos.filter((each) => each.videoId !== video_id));
    },
    // A place past either end moves the video to that end.
    move_in_playlist: (database: SqlDatabase, id: string, video_id: string, to_index: number): OwnPlaylist => {
      const playlist = own_playlist(database, id);
      const from = playlist.videos.findIndex((each) => each.videoId === video_id);
      const target = Math.max(0, Math.min(Math.round(to_index), playlist.videos.length - 1));
      if (from === -1 || from === target) return playlist;
      const videos = [...playlist.videos];
      const [moved] = videos.splice(from, 1);
      videos.splice(target, 0, moved!);
      return set_videos(database, id, videos);
    },

    // ── Saved YouTube playlists
    list_saved_playlists: (database: SqlDatabase): SavedPlaylist[] => (database.prepare("SELECT * FROM library_saved_playlists ORDER BY title COLLATE NOCASE").all() as Row[]).map(saved_of),
    get_saved_playlist,
    // Saving again takes the new copy and keeps the first date it was saved.
    save_playlist: (database: SqlDatabase, playlist: SavedPlaylistInput): SavedPlaylist => {
      const at = now();
      database
        .prepare(
          `INSERT INTO library_saved_playlists (playlist_id, title, author, author_id, thumbnail, description, videos, subscribed_at, fetched_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
           ON CONFLICT (playlist_id) DO UPDATE SET title = excluded.title, author = excluded.author, author_id = excluded.author_id,
             thumbnail = excluded.thumbnail, description = excluded.description, videos = excluded.videos, fetched_at = excluded.fetched_at`,
        )
        .run(playlist.playlist_id, playlist.title, playlist.author, playlist.author_id || null, playlist.thumbnail, playlist.description || null, JSON.stringify(playlist.videos), at, at);
      return get_saved_playlist(database, playlist.playlist_id)!;
    },
    refresh_saved_playlist: (database: SqlDatabase, playlist_id: string, videos: PlaylistVideo[]): SavedPlaylist | null => {
      database.prepare("UPDATE library_saved_playlists SET videos = ?, fetched_at = ? WHERE playlist_id = ?").run(JSON.stringify(videos), now(), playlist_id);
      return get_saved_playlist(database, playlist_id);
    },
    remove_saved_playlist: (database: SqlDatabase, playlist_id: string): void => void database.prepare("DELETE FROM library_saved_playlists WHERE playlist_id = ?").run(playlist_id),

    // ── FreeTube
    // Every kind comes in when no choice is given; subscriptions keep any avatar here, each watch keeps FreeTube's time.
    import_freetube: (database: SqlDatabase, data: FreetubeData, choice?: ImportChoice): ImportCounts =>
      in_transaction(database, () => {
        const wants = (kind: keyof ImportChoice): boolean => (choice ? choice[kind] === true : true);
        const subscriptions = wants("subscriptions") ? data.subscriptions : [];
        const history = wants("history") ? data.history : [];
        const playlists = wants("playlists") ? (data.playlists ?? []) : [];
        const searches = wants("searches") ? (data.searches ?? []) : [];
        const groups = wants("groups") ? (data.groups ?? []) : [];
        for (const subscription of subscriptions) subscribe_channel(database, subscription.id, subscription.name);
        for (const entry of history) {
          import_watch(
            database,
            { video_id: entry.videoId, title: entry.title, channel_id: entry.channelId, channel_name: entry.channelName, thumbnail: entry.thumbnail, duration: entry.duration },
            entry.watchedAt || now(),
            entry.progress ?? 0,
          );
        }
        for (const playlist of playlists) import_playlist(database, playlist);
        for (const search of searches) import_search(database, search.query, search.searchedAt || now());
        for (const group of groups) {
          const { id } = create_group(database, group.name);
          for (const channel_id of group.channel_ids) add_to_group(database, id, channel_id);
        }
        return { subscriptions: subscriptions.length, history: history.length, playlists: playlists.length, searches: searches.length, groups: groups.length };
      }),
  },
  api: library_api,
});
