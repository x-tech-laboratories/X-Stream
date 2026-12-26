# Instructions for AI agents

X-Stream is a private YouTube client: search, channels, playback, and the user's own subscriptions, watch history and
playlists. It is a React page that runs in a browser against its own server, in Electron with its own database, and on
Android in Capacitor with its own database, all syncing through the server. Read `README.md` first, then
`docs/architecture.md`. It follows the [X-Tech Application Standard](https://x-tech-laboratories.github.io/standards/application/).

## Setup and checks

- `nix-shell nix/shell.nix` (or `nix develop ./nix`) gives Node 24 and an Electron that runs on NixOS; then `npm install`.
- `npm run typecheck`, `npm test` and `npm run lint` must pass before you propose a change.
- While working, run only the tests for what you changed (`npx vitest run --config config/vitest.config.ts tests/<file>`); CI runs the full suite.
- To look at the app, build it and run it under its own Xvfb display with `--mute-audio`, never on the user's screen; a
  video plays muted.

## Rules

- The library lives in `src/shared/library/` (tables, calls and their specs, the playlists' history); `src/app.ts` only
  lists features. Code in `src/shared/` runs on the server, in the daemon and in the phone's page: no DOM, no `node:` imports.
- A store call that only reads is named `list_`, `get_`, `search_`, `lookup_` or `export_`; any other name announces a change.
- A released migration step is never edited; add a new step after it.
- YouTube is reached only through `src/web/utils/youtube_fetch.ts`, which X-App's `page().outside_fetch` sends from
  whichever host the page runs on. A new YouTube host goes into `youtube_sites` in `src/shared/youtube.ts`; every host
  refuses all others, since the page also runs YouTube's BotGuard script. `Origin` and `Referer` stay pinned to
  `https://www.youtube.com` there: InnerTube answers 403 to any other value, an empty one included.
- Copies of YouTube's data (channel videos, channel and video details) go in the page's own cache (`src/web/db/cache.ts`),
  never in a synced table; the user's own things go in the tables.
- Never refetch a fresh cache: channel caches carry `fetchedAt`, so use `getStaleChannelIds()` before refreshing.
- Thumbnails are URLs drawn with `<img loading="lazy">`, never stored as base64; channel avatars are the one exception,
  few and shown on every page. The page sends no `Referer` (`src/web/index.html`), since Google's image hosts answer 429
  to a foreign one.
- Playback runs over SABR with shaka-player and googlevideo's adapter (`src/web/components/SabrPlayer/`,
  `src/web/services/shakaAdapter.ts`) on the `IOS` Innertube client, the only one whose stream URLs need no deciphering.
  shaka-player stays on 4 (see issue #107).
- `repairYouTubePayload` patches YouTube's JSON on the way back for shapes youtubei.js cannot parse yet; delete a repair
  once youtubei.js catches up.
- The YouTube session cookie stays on the device (`src/web/utils/youtube_sign_in.ts`), never in a synced setting.
- Use X-App widgets and Halon classes; `app.css` holds layout only and never a colour. A widget two apps could use goes into X-App.
- Tests use a throwaway database (`:memory:` or a temp file), never `dev-data/` or a real profile.
- Comments are one plain line saying what the code does now; names are snake_case, components PascalCase.
- Commit messages follow Conventional Commits and end with an `Assisted-by:` trailer naming the tool.
- When a task is ambiguous, stop and ask rather than guess.

## X-Tech standards

- Follow the [Application Standard](https://x-tech-laboratories.github.io/standards/application/) and the
  [Design Guidelines](https://x-tech-laboratories.github.io/standards/design/), whose source is `src/content/docs/standards/`
  in [x-tech-laboratories.github.io](https://github.com/x-tech-laboratories/x-tech-laboratories.github.io). Ask before
  changing either, since a change applies to every X-app.
- **Look in X-App before building anything.** Before adding a feature, widget, helper or style, search X-App for it: the
  module table in its [README](https://github.com/x-tech-laboratories/X-App#readme), its
  [guides](https://github.com/x-tech-laboratories/X-App/tree/main/docs/guides), its source, by what the thing does and
  not only by name, and its open issues. Do the same in [Halon](https://github.com/x-tech-laboratories/Halon) for styling.
  Use what is there; where it falls short, extend it there rather than writing a second one.
- **An app's code is only its own subject.** An app keeps its records, rules and outside services, declared through X-App.
  Anything another app could use, such as saving, syncing, history, forms, lists or a page's layout, goes into X-App, or
  Halon for styling, with tests, a README row and its guide, and the app then uses it. If that is out of reach, open an
  issue for it in X-App and say so.
