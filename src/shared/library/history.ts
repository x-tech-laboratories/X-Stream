// The versions of the user's own playlists, kept through X-App's item history: any version can be restored, and a
// deleted playlist brought back. Saved YouTube playlists are their authors', and the watch history is a log, so neither
// is kept.

// ── Imports ──────────────────────────────────────────────────────────────────

import { item_history_feature, type ItemKind } from "@x-tech-laboratories/x-app/app/item_history";

// ── Items ────────────────────────────────────────────────────────────────────

const playlist_kind: ItemKind = {
  kind: "playlist",
  label: "Playlist",
  item_table: "library_playlists",
  levels: [{ table: "library_playlists", column: "id" }],
  watches: [{ table: "library_playlists", item_columns: ["id"] }],
  name_of: (snapshot) => String(snapshot.library_playlists?.[0]?.title ?? "Playlist"),
  summary: (snapshot) => {
    let count = 0;
    try {
      count = (JSON.parse(String(snapshot.library_playlists?.[0]?.videos ?? "[]")) as unknown[]).length;
    } catch {
      // A damaged list counts as empty.
    }
    return `${count} ${count === 1 ? "video" : "videos"}`;
  },
};

// How many days of changes the history keeps until the user chooses, as before X-Stream ran on X-App.
export const default_history_days = 90;

export const history_feature = item_history_feature([playlist_kind], { item_id_description: "The playlist's id, as list_playlists gives it." });
