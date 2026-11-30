// The database as X-Stream kept it before it ran on X-App: every item a JSON document under a prefixed id, such as
// sub-<channel>, in one documents table, with the personal playlists' versions beside it. Opening such a database backs
// it up, sets the old tables aside, and once the features' tables exist moves every item, setting and version into them.

// ── Imports ──────────────────────────────────────────────────────────────────

import { define_feature } from "@x-tech-laboratories/x-app/app/define";
import { read_setting, write_setting } from "@x-tech-laboratories/x-app/settings";
import { in_transaction, type SqlDatabase } from "@x-tech-laboratories/x-app/sql";

import { thumbnail_url } from "./library/store.ts";
import type { PlaylistVideo } from "./library/types.ts";
import { old_cookie_key } from "./settings.ts";

// ── Layout ───────────────────────────────────────────────────────────────────

const has_table = (database: SqlDatabase, name: string): boolean =>
  database.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = ?").get(name) !== undefined;

// The old layout: a documents table and none of the base's bookkeeping.
export function needs_old_layout_moved(database: SqlDatabase): boolean {
  return has_table(database, "documents") && !has_table(database, "schema_versions");
}

// Sets the old tables aside under legacy_ names, its triggers and view gone, so the features' migrations start clean.
export function set_old_layout_aside(database: SqlDatabase): void {
  const triggers = database.prepare("SELECT name FROM sqlite_master WHERE type = 'trigger'").all() as { name: string }[];
  for (const { name } of triggers) database.exec(`DROP TRIGGER IF EXISTS "${name}"`);
  database.exec("DROP VIEW IF EXISTS personal_playlists");
  database.exec("ALTER TABLE documents RENAME TO legacy_documents");
  if (has_table(database, "playlist_versions")) database.exec("ALTER TABLE playlist_versions RENAME TO legacy_playlist_versions");
  database.exec("DROP TABLE IF EXISTS playlist_versions_pending; DROP TABLE IF EXISTS store_state");
  database.exec("PRAGMA user_version = 0");
}

// ── Items ────────────────────────────────────────────────────────────────────

type Document = Record<string, unknown> & { id: string };

const text = (value: unknown, fallback = ""): string => (typeof value === "string" ? value : fallback);
const text_or_null = (value: unknown): string | null => (typeof value === "string" && value !== "" ? value : null);
const number = (value: unknown, fallback = 0): number => (typeof value === "number" && Number.isFinite(value) ? value : fallback);
const videos = (value: unknown): PlaylistVideo[] => (Array.isArray(value) ? (value as PlaylistVideo[]) : []);

function read_documents(database: SqlDatabase): Document[] {
  return (database.prepare("SELECT id, body FROM legacy_documents ORDER BY id").all() as { id: string; body: string }[]).flatMap((row) => {
    try {
      return [{ ...(JSON.parse(row.body) as Record<string, unknown>), id: row.id }];
    } catch {
      return [];
    }
  });
}

// One personal playlist's row as the playlists table and its history keep it, in the table's column order.
function playlist_row(document: Record<string, unknown>, id: string): Record<string, unknown> {
  return {
    id,
    title: text(document.title, "Playlist"),
    description: text_or_null(document.description),
    videos: JSON.stringify(videos(document.videos)),
    created_at: text(document.createdAt, new Date(0).toISOString()),
    updated_at: text(document.updatedAt, text(document.createdAt, new Date(0).toISOString())),
  };
}

function move_item(database: SqlDatabase, document: Document): void {
  const { id } = document;
  if (id.startsWith("sub-")) {
    database
      .prepare("INSERT OR REPLACE INTO library_subscriptions (channel_id, channel_name, avatar, subscribed_at) VALUES (?, ?, ?, ?)")
      .run(text(document.channelId, id.slice(4)), text(document.channelName), text_or_null(document.avatar), text(document.subscribedAt, new Date().toISOString()));
  } else if (id.startsWith("history-")) {
    const video_id = text(document.videoId, id.slice(8));
    database
      .prepare("INSERT OR REPLACE INTO library_watches (video_id, title, channel_id, channel_name, thumbnail, duration, watched_at, watch_count) VALUES (?, ?, ?, ?, ?, ?, ?, ?)")
      .run(video_id, text(document.title), text(document.channelId), text(document.channelName), thumbnail_url(text(document.thumbnail), video_id), Math.round(number(document.duration)), text(document.watchedAt, new Date(0).toISOString()), Math.max(1, number(document.watchCount, 1)));
  } else if (id.startsWith("playlistsub-")) {
    database
      .prepare("INSERT OR REPLACE INTO library_saved_playlists (playlist_id, title, author, author_id, thumbnail, description, videos, subscribed_at, fetched_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)")
      .run(
        text(document.playlistId, id.slice(12)),
        text(document.title, "Playlist"),
        text(document.author),
        text_or_null(document.authorId),
        text(document.thumbnail),
        text_or_null(document.description),
        JSON.stringify(videos(document.videos)),
        text(document.subscribedAt, new Date(0).toISOString()),
        text(document.fetchedAt, new Date(0).toISOString()),
      );
  } else if (id.startsWith("playlist-")) {
    const row = playlist_row(document, text(document.playlistId, id.slice(9)));
    database.prepare("INSERT OR REPLACE INTO library_playlists (id, title, description, videos, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)").run(...(Object.values(row) as string[]));
  } else if (id === "settings") {
    move_settings(database, document);
  }
}

// ── Settings ─────────────────────────────────────────────────────────────────

const setting_keys: [old: string, key: string][] = [
  ["theme", "theme"],
  ["startupPage", "stream.startup_page"],
  ["watchedVideoStyle", "stream.watched_style"],
  ["feedSortMode", "stream.feed_sort"],
  ["feedHideWatched", "stream.feed_hide_watched"],
  ["channelsHideWatched", "stream.channels_hide_watched"],
  ["channelPageHideWatched", "stream.channel_page_hide_watched"],
  ["activePlugin", "stream.active_plugin"],
  ["playlistHistoryDays", "history_days"],
  ["ytCookie", old_cookie_key],
];

function move_settings(database: SqlDatabase, document: Record<string, unknown>): void {
  for (const [old, key] of setting_keys) {
    const value = document[old];
    if (value !== undefined && value !== null && value !== "" && read_setting(database, key) === undefined) write_setting(database, key, value);
  }
}

// ── Versions ─────────────────────────────────────────────────────────────────

// Each old version of a personal playlist becomes a version of its row, under the id it has now, so its history goes on.
function move_versions(database: SqlDatabase): void {
  if (!has_table(database, "legacy_playlist_versions")) return;
  const rows = database.prepare("SELECT uid, item_id, changed_at, kind, site, restored_from, snapshot FROM legacy_playlist_versions ORDER BY id").all() as Record<string, string | null>[];
  const insert = database.prepare("INSERT OR IGNORE INTO playlist_history_versions (uid, item_id, changed_at, kind, site, restored_from, snapshot) VALUES (?, ?, ?, ?, ?, ?, ?)");
  for (const row of rows) {
    const item_id = String(row.item_id).replace(/^playlist-/, "");
    let snapshot: Record<string, unknown>;
    try {
      snapshot = JSON.parse(String(row.snapshot)) as Record<string, unknown>;
    } catch {
      continue;
    }
    insert.run(String(row.uid), item_id, String(row.changed_at), String(row.kind), row.site ?? "", row.restored_from, JSON.stringify({ library_playlists: [playlist_row(snapshot, item_id)] }));
  }
}

// Moves everything over once and drops the old tables; what moved is not noted as a change, since nothing changed.
export function move_old_items(database: SqlDatabase): void {
  if (!has_table(database, "legacy_documents")) return;
  in_transaction(database, () => {
    for (const document of read_documents(database)) move_item(database, document);
    move_versions(database);
    database.exec("DROP TABLE legacy_documents; DROP TABLE IF EXISTS legacy_playlist_versions");
  });
}

// ── Cookie ───────────────────────────────────────────────────────────────────

// The page takes the cookie an older version kept into this device's own storage, once.
export const legacy_feature = define_feature({
  id: "legacy",
  migrations: [],
  tables: [],
  methods: {
    take_old_youtube_cookie: (database: SqlDatabase): string | null => {
      const cookie = read_setting(database, old_cookie_key);
      if (cookie === undefined) return null;
      database.prepare("DELETE FROM settings WHERE key = ?").run(old_cookie_key);
      return typeof cookie === "string" && cookie !== "" ? cookie : null;
    },
  },
  api: {
    take_old_youtube_cookie: {
      description: "Hands the page the YouTube cookie an older version kept, once, so it moves into the device's own storage.",
      params: [],
      page_only: true,
    },
  },
});
