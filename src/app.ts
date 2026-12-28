// X-Stream as X-App's base app runs it: its name, ports and files, the YouTube sites the page reaches, and the
// features, each bringing its tables, calls and settings to the one database every device keeps.

// ── Imports ──────────────────────────────────────────────────────────────────

import { define_app, type AppMethodsOf } from "@x-tech-laboratories/x-app/app/define";

import manifest from "../package.json" with { type: "json" };
import { legacy_feature, move_old_items, needs_old_layout_moved, set_old_layout_aside } from "./shared/legacy.ts";
import { default_history_days, history_feature } from "./shared/library/history.ts";
import { groups_feature } from "./shared/library/groups.ts";
import { searches_feature } from "./shared/library/searches.ts";
import { library_feature } from "./shared/library/store.ts";
import { settings_descriptions, stream_settings } from "./shared/settings.ts";
import { freetube_api } from "./shared/this_computer.ts";
import { youtube_sites } from "./shared/youtube.ts";

// ── App ──────────────────────────────────────────────────────────────────────

export const app = define_app({
  id: "x-stream",
  name: "X-Stream",
  env_prefix: "X_STREAM",
  version: manifest.version,
  summary: "Serves X-Stream as a web app and syncs its devices.",
  // What an AI client reads first about X-Stream, wherever the MCP endpoint runs.
  instructions: [
    "X-Stream is one person's YouTube library: the channels they subscribe to and the groups they sort them into, the videos they watched and how far into each, their own playlists, the YouTube playlists they saved and what they searched for.",
    "Channel, video and YouTube playlist ids are YouTube's own; the user's own playlists have ids of their own. Times are ISO times.",
    "list_subscriptions, list_groups, list_watches, list_playlists and list_searches are the places to start.",
  ].join(" "),
  data_name: "subscriptions, playlists and watch history",
  // The file and backup names an older version used, so its data and backups carry on.
  database_file: "x-stream.db",
  backup_prefix: "x-stream",
  ports: { server: 7790, peer: 27791 },
  server_example: "https://stream.example.org",
  token_prefix: "xs",
  history_days: default_history_days,
  synced_theme: true,
  // Video sources are plugins, shown and added in Settings' Plugins section.
  plugin_kinds: [{ id: "video_source", label: "Video sources", description: "Where videos, channels, playlists and comments come from." }],
  settings: stream_settings,
  settings_descriptions,
  setting_key_example: "stream.startup_page",
  // YouTube answers only requests from its own origin, which a browser's page cannot send.
  outside: youtube_sites,
  // FreeTube's data on this computer, read by its own daemon for its own window only.
  host_tables: { freetube: { hosts: ["desktop"], network: "none", api: freetube_api } },
  upgrade_layout: { needed: needs_old_layout_moved, run: set_old_layout_aside },
  features: [library_feature, searches_feature, groups_feature, history_feature, { ...legacy_feature, on_open: move_old_items }],
});

// ── Calls ────────────────────────────────────────────────────────────────────

// Every call the page can make, as it makes them, without the database.
export type StreamMethods = AppMethodsOf<typeof app>;
