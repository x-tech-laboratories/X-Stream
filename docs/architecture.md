# Architecture

X-Stream runs on X-App's base app. `src/app.ts` is its `define_app`: its name, port and files, the YouTube sites the
page reaches, the host table reading FreeTube on this computer, and the features, each bringing its tables, calls and
settings to the one database every device keeps and syncs.

![X-Stream's hosts: a browser on the server, the desktop app with its main process and daemon, and the Android app, each reaching YouTube its own way and syncing through the server](diagrams/system.png)

The drawing's source is `docs/diagrams/system.drawio`; export it to `system.png` again after changing it.

## Source layout

```
src/
  app.ts               the define_app every part runs from
  shared/              runs on the server, in the daemon and in the phone's page
    library/           subscriptions, channel groups, watches, searches, own and saved playlists: tables, calls, their
                       specs, the playlists' history
    legacy.ts          moves a database an older version laid out as documents into the tables, once
    settings.ts        X-Stream's settings beside the base's
    youtube.ts         the YouTube hosts the page reaches and the headers YouTube insists on
    this_computer.ts   the FreeTube table only this computer's own window reaches
  server/main.ts       the web server on X-App's run_server
  daemon/              the desktop app's daemon on X-App's run_daemon, and its reading of FreeTube's data
  main/, preload/      the desktop app, one call each to X-App's run_desktop and run_preload
  web/                 the React page on X-App's render_app
    pages.tsx          the pages in the sidebar and the ones a link opens
    components/        the app's own widgets: the chrome around the pages, video and channel cards, the player, comments
    pages/             one folder per page, and the app's own Settings sections
    db/                the page's data calls, and its own cache of YouTube's data
    plugins/           video sources on X-App's plugin host; youtube.js is bundled
    services/          the cache read-through and refresher, SABR playback, BotGuard
    utils/             YouTube's links and fetch, the cookie, formatting
config/                the TypeScript, Vite, Electron, Vitest and electron-builder configs, from X-App's presets
nix/                   the flake on X-App's Nix lib
tests/                 one *.test.ts per behaviour
```

## Data

The user's own things are synced tables: `library_subscriptions` (by channel, its avatar kept inline since every page's
sidebar shows it), `library_groups` with `library_group_channels` (one row per channel in a group, so two devices' additions both stay;
only subscribed channels count), `library_watches` (one row per video, counting watches, with the position it was left
at), `library_searches` (one row per query, newest first, kept while `stream.remember_searches` is on), `library_playlists` (the user's own, their
videos in order as JSON) and `library_saved_playlists` (copies of YouTube playlists the user follows). Every change to
one of the user's own playlists is kept by X-App's item history, so any version can be restored and a deleted playlist
brought back; Playlist history on the Playlists page lists them. Settings are X-App's, with X-Stream's under `stream.`; `stream.active_group`, the group this device shows, is this
device's own. The specs behind groups, searches, resuming and the FreeTube import are in `docs/specs/`.

Copies of YouTube's data, such as a channel's videos and its details, are kept in the page's own IndexedDB
(`src/web/db/cache.ts`): they never sync or go into a backup, since YouTube hands them out again, and every host keeps
them alike. They are refetched only when stale, and the refresher renews the stale ones in the background.

The YouTube session cookie, which unlocks 720p and up, is kept in the page's own storage on each device.

A database from before X-Stream ran on X-App held every item as a JSON document under a prefixed id, such as
`sub-<channel>`. Opening one backs it up, sets the old tables aside, and moves every item, setting and playlist version
into the tables (`src/shared/legacy.ts`); the old cookie moves into the device's own storage the first time the page asks.

## Sync

Each desktop daemon, Android install and server keeps the whole database and syncs with the devices it is linked with,
through X-App's base app: the features' tables are synced, and X-Stream adds no sync of its own. Devices link with
**Link a device**, both showing the same code, and every call between them is sealed with both devices' keys. The calls
travel over [js-libp2p](https://libp2p.io): each daemon, the server's included, is a libp2p node on port **27791**
(`ports.peer` in `src/app.ts`), TCP for daemons and WebRTC-Direct (UDP) for phones, whose page runs its own node and
listens on nothing. X-App keeps every app's sync port from 10000 to 32767; `X_STREAM_PEER_PORT`, `sync_port` in the
server's config, the NixOS module's `syncPort` (from `sync_port` in `nix/app.nix`, opened by `openFirewall`) or
Settings move it. Devices on X-App before 0.188 synced over https on 7791 and cannot sync with these, so every device
is updated together.

A device keeps its keys and linked devices in `sync-peers.json` and its libp2p key in `sync-peer-key`, beside the
database. `POST /api/device/get_sync_status` on the daemon's socket shows the node's addresses, each ending in
`/p2p/` and its peer ID. An install has one owner, signed in with a password alone; there are no other users.

## YouTube

youtubei.js runs in the page, and YouTube's API and video hosts send no cross-origin headers, so the page reaches them
through X-App's `page().outside_fetch`, which each host sends: the desktop app's main process, streaming the body back
as it arrives; the server for a signed-in browser, at `POST /api/outside`; and Android's own HTTP on a phone. Every host
reaches only the hosts in `src/shared/youtube.ts` and pins `Origin` and `Referer` to `https://www.youtube.com`.

Playback runs over SABR, YouTube's streaming protocol, with shaka-player and googlevideo's adapter: the `IOS` Innertube
client gives stream URLs that need no deciphering, BotGuard (`src/web/services/botguard.ts`) mints the proof-of-origin
token by running YouTube's script in the page, and the adapter sends each segment request through the outside fetch.

## The page

`src/web/main.tsx` starts the video source plugins, then X-App's `render_app`, which draws the sign-in or Connections,
the shell and Settings, and routes by the URL's hash: Subscriptions, Channels, Playlists and History in the sidebar, and
`#/watch/<id>`, `#/channel/<id>`, `#/search/<query>`, `#/playlist/<id>` (`#/playlist/yt/<id>` for a saved YouTube
playlist), `#/changes` and `#/groups` from links. The page an empty route opens is the setting `stream.startup_page`, and `#/search` with no query lists past searches. The top bar's
search opens a pasted video or channel link and searches for anything else; the subscribed channels sit under the
sidebar's rows on X-App's `TagSidebar`, under a folding heading per channel group and Other channels for the rest;
dragging a channel to another heading moves it to that group. Every list of videos, channels or playlists (the feed,
Channels, Playlists, a playlist, History, a channel's videos and search results) is one X-App `DataTable` with its search,
sort, group and columns in the control row and a Table, Grid or Cards view; a thumbnail or avatar is a `picture_column`,
and a playlist of the user's own reorders by drag or Alt+arrow in every view. The watch page
starts a video where it was left and saves the playhead as it plays (`src/web/services/resume.ts`). Settings holds
X-Stream's own sections under General: how watched videos show, the startup page, resuming and remembering searches,
the YouTube cookie, the FreeTube import where this computer's daemon reads FreeTube's data, and the video sources.

## Packaging

The flake lives in `nix/`, reached as `github:x-tech-laboratories/X-Stream?dir=nix`: `packages.default` is the server
and the built page, `packages.desktop` the desktop app, and `nixosModules.default` the server's NixOS module, all from
X-App's Nix lib. CI runs X-App's actions: build, tests and lint once for each change, in the merge queue, and on every push
to main that ships something the desktop AppImage and Flatpak and the Android APK, released as the latest GitHub release.
