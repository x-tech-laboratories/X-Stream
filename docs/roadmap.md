# Roadmap

## Code

### Index checks

Turn on TypeScript's `noUncheckedIndexedAccess`, which X-App's settings use and X-Stream was written without; the
tsconfigs in `config/` turn it off for now.

### Shaka 5

shaka-player 5 sends the SABR adapter's segment requests before its request filter has rewritten their `sabr://`
address, so playback fails with error 1000; X-Stream stays on 4.16, and dependabot leaves its major alone. Move the
adapter (`src/web/services/shakaAdapter.ts`) to Shaka 5's request flow, following googlevideo's own Shaka example.

### Channel on the watch page

For some videos (seen with WUvTyaaNkzM) the youtube.js plugin's `getVideoInfo` gives an empty `channelId`, since
`raw.channel_id` is missing and it falls back to `''` (`src/web/plugins/youtubejs/index.ts`). The watch page then
links the channel to `#/channel/` and shows Subscribe even for a subscribed channel. Find where innertube puts the
channel id for these videos and fall back to it.

## Features

- OPML or CSV export of the subscriptions, and an export of the watch history.
- Privacy mode, keeping no watch history.
- A default quality.
