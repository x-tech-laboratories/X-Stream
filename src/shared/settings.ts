// X-Stream's own settings beside the base's, kept as JSON values by key and synced unless only this device's.

// ── Imports ──────────────────────────────────────────────────────────────────

import { settings_of, type SettingSpec } from "@x-tech-laboratories/x-app/settings";

// ── Settings ─────────────────────────────────────────────────────────────────

export type StartupPage = "subscriptions" | "channels" | "history";
export type WatchedStyle = "normal" | "dim" | "hide";
export type FeedSort = "channel" | "date";

export const stream_defaults = {
  // The page X-Stream opens on.
  "stream.startup_page": "subscriptions" as StartupPage,
  // How videos already watched show in lists.
  "stream.watched_style": "normal" as WatchedStyle,
  // The subscriptions feed grouped by channel or as one list by date, and whether it hides what was watched.
  "stream.feed_sort": "channel" as FeedSort,
  "stream.feed_hide_watched": false,
  // Whether the channels grid and a channel's page hide what was watched.
  "stream.channels_hide_watched": false,
  "stream.channel_page_hide_watched": false,
  // The video source plugin in use.
  "stream.active_plugin": "youtubejs",
};

// The YouTube session cookie an older version kept in its settings, waiting for this device's page to take it; never
// synced, exported or shown to other programs, since it signs in to YouTube.
export const old_cookie_key = "youtube.cookie";

export const stream_settings: Record<string, SettingSpec> = {
  ...settings_of(stream_defaults),
  [old_cookie_key]: { local: true, user_only: true, hide: () => null },
};

export const settings_descriptions = {
  get_settings: "Every setting by key, such as stream.startup_page or history_days, the ones never set at their defaults.",
};
