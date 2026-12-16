# Changelog

## Unreleased

### 2026-12-16

- fix: importing from FreeTube again no longer adds to the watch and search counts

### 2026-12-15

- feat!: sync over libp2p on port 27791, TCP and UDP, in place of 7791; update every device together (NixOS: `syncPort`, opened by `openFirewall`)
- feat!: one owner per install, signed in with a password alone; no other users
- feat: link a device by comparing codes on both, from the new Sync section (X-App 0.188)
- feat: Daemon settings, folded at the end of Settings, hold which X-Stream a window shows and what may reach it

### 2026-12-14

- feat: resume a video where it was left, on any device, with how far in shown on History
- feat: keep past searches and list them on the search page
- feat: offer past searches under the top bar's search box
- feat: channel groups that narrow the feed, the channels page and the sidebar
- feat: bring in FreeTube's playlists, searches, profiles and watch progress

### 2026-11-30

- feat!: run X-Stream on X-App's base app, with a server, sync and an Android app
- fix: play videos again on shaka-player 4, which 5 broke
