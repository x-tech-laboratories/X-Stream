// X-Stream's own settings beside the base's, kept as JSON values by key and synced unless only this device's.

// ── Imports ──────────────────────────────────────────────────────────────────

import { settings_of, shown, type SettingSpec } from "@x-tech-laboratories/x-app/settings";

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
  // Whether a video starts where the user left it.
  "stream.resume_playback": true,
  // Whether searches are kept for the search page and the search box.
  "stream.remember_searches": true,
  // The channel group the feed, the channels page and the sidebar show on this device; empty for every channel.
  "stream.active_group": "",
};

// The YouTube session cookie an older version kept in its settings, waiting for this device's page to take it; never
// synced, exported or shown to other programs, since it signs in to YouTube.
export const old_cookie_key = "youtube.cookie";

// How Settings shows the plain rows, drawn by X-App's SettingRows.
const rows = {
  "stream.watched_style": shown(
    "Previously watched",
    { kind: "segmented", choices: [{ value: "normal", label: "Normal" }, { value: "dim", label: "Dim" }, { value: "hide", label: "Hide" }] },
    "How videos you have already watched show in lists.",
  ),
  "stream.resume_playback": shown("Resume videos", { kind: "switch" }, "Start a video where you left it, on any device."),
  "stream.remember_searches": shown("Remember searches", { kind: "switch" }, "Keep what you search for, to search it again from the search page."),
  "stream.startup_page": shown("Startup Page", {
    kind: "segmented",
    choices: [{ value: "subscriptions", label: "Subscriptions" }, { value: "channels", label: "Channels" }, { value: "history", label: "History" }],
  }),
};

export const stream_settings: Record<string, SettingSpec> = {
  ...settings_of(stream_defaults),
  "stream.watched_style": { default: stream_defaults["stream.watched_style"], ...rows["stream.watched_style"] },
  "stream.startup_page": { default: stream_defaults["stream.startup_page"], ...rows["stream.startup_page"] },
  "stream.resume_playback": { default: stream_defaults["stream.resume_playback"], ...rows["stream.resume_playback"] },
  "stream.remember_searches": { default: stream_defaults["stream.remember_searches"], ...rows["stream.remember_searches"] },
  "stream.active_group": { default: stream_defaults["stream.active_group"], local: true },
  [old_cookie_key]: { local: true, user_only: true, hide: () => null },
};

export const settings_descriptions = {
  get_settings: "Every setting by key, such as stream.startup_page or history_days, the ones never set at their defaults.",
};
