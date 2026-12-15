# Roadmap

Where X-Stream is heading. Each piece of work is a GitHub issue; this page names the themes.

## Pages drawn by X-App

Every list page is one X-App `DataTable`. What remains is the markup X-Stream still draws itself: a channel's Playlists
and Channels tabs, the watch page's head and description, the comments, the Settings sections, the playlist rename form,
and the unused `VideoCard` and CSS. Some of it waits on X-App: tick filters, exact values apart from their shown text,
square tile pictures, a sidebar list's own filter, a comment thread widget.

## Data as X-App entities

Channel groups and playlists become X-App entities, so their pages and forms come from the entity's spec.

## Playback

The SABR adapter moves to Shaka 5, and a video's channel is found even when youtube.js gives none.

## Features

Exporting subscriptions and watch history, a privacy mode with no history, and a default quality.

## Code

TypeScript's `noUncheckedIndexedAccess`, as X-App uses.
