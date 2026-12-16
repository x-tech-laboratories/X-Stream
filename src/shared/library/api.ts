// The library's calls described for other programs: what each does and the arguments it takes.

// ── Imports ──────────────────────────────────────────────────────────────────

import type { JsonSchema } from "@x-tech-laboratories/x-app/api_spec";

// ── Shapes ───────────────────────────────────────────────────────────────────

const text = (description: string): JsonSchema => ({ type: "string", description });

const channel_id = text("A YouTube channel's id, such as UC_x5XG1OV2P6uZZ5FSM9Ttw.");
const video_id = text("A YouTube video's id, such as dQw4w9WgXcQ.");
const playlist_id = text("One of the user's own playlists' id, as list_playlists gives it.");
const youtube_playlist_id = text("A YouTube playlist's id, such as PLx0sYbCqOb8TBPRdmBHs5Iftvv9TPboYG.");

const playlist_video: JsonSchema = {
  type: "object",
  description: "A video as a playlist keeps it.",
  required: ["videoId", "title", "channelId", "channelName", "thumbnail", "duration"],
  properties: {
    videoId: video_id,
    title: text("The video's title."),
    channelId: channel_id,
    channelName: text("The channel's name."),
    thumbnail: text("The thumbnail's address."),
    duration: { type: "number", description: "Its length in seconds." },
    viewCountText: text("YouTube's views text, such as 1.4M views."),
    publishedText: text("YouTube's age text, such as 2 weeks ago."),
  },
};

const watch_input: JsonSchema = {
  type: "object",
  description: "The video watched.",
  required: ["video_id", "title", "channel_id", "channel_name", "thumbnail", "duration"],
  properties: {
    video_id,
    title: text("The video's title."),
    channel_id,
    channel_name: text("The channel's name."),
    thumbnail: text("The thumbnail's address."),
    duration: { type: "number", description: "Its length in seconds." },
  },
};

const freetube_data: JsonSchema = {
  type: "object",
  description: "FreeTube's subscriptions, watch history, playlists, searches and profiles, as the desktop app reads them from FreeTube's folder.",
  required: ["subscriptions", "history"],
  properties: {
    subscriptions: { type: "array", items: { type: "object", properties: { id: channel_id, name: text("The channel's name."), thumbnail: text("Its avatar's address.") } } },
    history: {
      type: "array",
      items: {
        type: "object",
        properties: {
          videoId: video_id,
          title: text("The video's title."),
          channelId: channel_id,
          channelName: text("The channel's name."),
          thumbnail: text("The thumbnail's address."),
          duration: { type: "number" },
          watchedAt: text("When FreeTube saw it watched, an ISO time."),
          progress: { type: "number", description: "Seconds into the video where FreeTube left it." },
        },
      },
    },
    playlists: {
      type: "array",
      items: {
        type: "object",
        properties: {
          id: text("FreeTube's id for the playlist."),
          title: text("Its title."),
          description: { type: ["string", "null"], description: "Its description." },
          videos: { type: "array", items: playlist_video },
        },
      },
    },
    searches: { type: "array", items: { type: "object", properties: { query: text("What was searched for."), searchedAt: text("When, an ISO time.") } } },
    groups: { type: "array", items: { type: "object", properties: { name: text("The profile's name."), channel_ids: { type: "array", items: channel_id } } } },
  },
};

const import_kinds = ["subscriptions", "history", "playlists", "searches", "groups"] as const;

// ── Calls ────────────────────────────────────────────────────────────────────

export const library_api = {
  list_subscriptions: { description: "Lists the channels the user subscribes to, by name.", params: [] },
  get_subscription: { description: "Gives one subscription, or null when the user does not subscribe to the channel.", params: [{ name: "channel_id", schema: channel_id }] },
  subscribe_channel: {
    description: "Subscribes to a channel, or renames one already subscribed. An avatar given replaces the kept one.",
    params: [
      { name: "channel_id", schema: channel_id },
      { name: "channel_name", schema: text("The channel's name.") },
      { name: "avatar", schema: { type: ["string", "null"], description: "The avatar as a data: address, or null to keep the one kept." }, optional: true },
    ],
  },
  unsubscribe_channel: { description: "Stops subscribing to a channel.", params: [{ name: "channel_id", schema: channel_id }] },

  list_watches: {
    description: "Lists the videos the user watched, newest first, a page at a time, with how many there are in all.",
    params: [
      { name: "limit", schema: { type: "integer", minimum: 1, description: "How many at most; 50 unless given." }, optional: true },
      { name: "offset", schema: { type: "integer", minimum: 0, description: "How many of the newest to skip." }, optional: true },
    ],
  },
  list_watched_video_ids: { description: "Lists the ids of every video the user watched.", params: [] },
  list_watched_channel_ids: { description: "Lists the ids of every channel the user watched a video of.", params: [] },
  list_watch_counts: { description: "Lists how many videos of each channel the user watched, by channel id.", params: [] },
  list_watches_without_channel: { description: "Lists the ids of watched videos stored without their channel's id.", params: [] },
  set_watch_channel: {
    description: "Fills in the channel of a watched video stored without one.",
    params: [{ name: "video_id", schema: video_id }, { name: "channel_id", schema: channel_id }, { name: "channel_name", schema: text("The channel's name.") }],
  },
  record_watch: { description: "Notes that the user watched a video now, counting another watch if they had before.", params: [{ name: "video", schema: watch_input }] },
  set_watch_thumbnail: { description: "Changes a watched video's thumbnail.", params: [{ name: "video_id", schema: video_id }, { name: "thumbnail", schema: text("The thumbnail's address.") }] },
  set_watch_progress: {
    description: "Keeps how far into a watched video the user got, so it resumes there; 0 starts it from the start.",
    params: [{ name: "video_id", schema: video_id }, { name: "seconds", schema: { type: "number", minimum: 0, description: "Seconds into the video." } }],
  },
  remove_watch: { description: "Takes one video out of the watch history.", params: [{ name: "video_id", schema: video_id }] },
  clear_watches: { description: "Empties the watch history.", params: [] },

  list_playlists: { description: "Lists the user's own playlists, by title, each with its videos in order.", params: [] },
  get_playlist: { description: "Gives one of the user's own playlists with its videos, or null.", params: [{ name: "id", schema: playlist_id }] },
  create_playlist: {
    description: "Makes an empty playlist of the user's own. Gives it back with its id.",
    params: [{ name: "title", schema: text("Its title.") }, { name: "description", schema: { type: ["string", "null"], description: "A few words about it." }, optional: true }],
  },
  rename_playlist: {
    description: "Changes a playlist's title, and its description when one is given.",
    params: [{ name: "id", schema: playlist_id }, { name: "title", schema: text("The new title.") }, { name: "description", schema: { type: ["string", "null"], description: "The new description; left out keeps it." }, optional: true }],
  },
  delete_playlist: { description: "Deletes one of the user's own playlists; its history can bring it back.", params: [{ name: "id", schema: playlist_id }] },
  add_to_playlist: { description: "Adds a video at the end of a playlist, unless it is there already.", params: [{ name: "id", schema: playlist_id }, { name: "video", schema: playlist_video }] },
  remove_from_playlist: { description: "Takes a video out of a playlist.", params: [{ name: "id", schema: playlist_id }, { name: "video_id", schema: video_id }] },
  move_in_playlist: {
    description: "Moves a video to another place in a playlist, counting from 0; a place past either end moves it to that end.",
    params: [{ name: "id", schema: playlist_id }, { name: "video_id", schema: video_id }, { name: "to_index", schema: { type: "integer", description: "The place it moves to." } }],
  },

  list_saved_playlists: { description: "Lists the YouTube playlists the user saved, by title, each with its videos as last fetched.", params: [] },
  get_saved_playlist: { description: "Gives one saved YouTube playlist, or null when the user has not saved it.", params: [{ name: "playlist_id", schema: youtube_playlist_id }] },
  save_playlist: {
    description: "Saves a copy of a YouTube playlist, or takes a new copy of one already saved.",
    params: [
      {
        name: "playlist",
        schema: {
          type: "object",
          required: ["playlist_id", "title", "author", "thumbnail", "videos"],
          properties: {
            playlist_id: youtube_playlist_id,
            title: text("Its title."),
            author: text("Its author's name."),
            author_id: { type: ["string", "null"], description: "Its author's channel id." },
            thumbnail: text("Its thumbnail's address."),
            description: { type: ["string", "null"], description: "Its description." },
            videos: { type: "array", items: playlist_video },
          },
        },
      },
    ],
  },
  refresh_saved_playlist: { description: "Replaces a saved playlist's videos with a newly fetched list.", params: [{ name: "playlist_id", schema: youtube_playlist_id }, { name: "videos", schema: { type: "array", items: playlist_video } }] },
  remove_saved_playlist: { description: "Forgets a saved YouTube playlist.", params: [{ name: "playlist_id", schema: youtube_playlist_id }] },

  import_freetube: {
    description: "Brings in FreeTube's subscriptions, watch history, playlists, searches and profiles as channel groups. Gives back how many of each came in.",
    params: [
      { name: "data", schema: freetube_data },
      {
        name: "choice",
        schema: { type: "object", properties: Object.fromEntries(import_kinds.map((kind) => [kind, { type: "boolean" }])), description: "Which kinds to bring in, each true to bring it; every kind unless given." },
        optional: true,
      },
    ],
  },
};
