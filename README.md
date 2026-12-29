# X-Stream

[![AI readiness](https://img.shields.io/endpoint?url=https://x-tech-laboratories.github.io/badges/x-tech-laboratories/X-Stream.json)](https://x-tech-laboratories.github.io/guidelines/readiness/)

<a href="https://liberapay.com/BeatLink/donate"><img alt="Donate using Liberapay" src="https://liberapay.com/assets/widgets/donate.svg"></a> <a href="https://ko-fi.com/I4V52ANK6N"><img alt="Support me on Ko-fi" src="https://ko-fi.com/img/githubbutton_sm.svg"></a>

[![Latest release](https://img.shields.io/github/v/release/x-tech-laboratories/X-Stream?style=for-the-badge&logo=github&label=Release)](https://github.com/x-tech-laboratories/X-Stream/releases/latest)
[![Download AppImage](https://img.shields.io/badge/Linux-AppImage-blue?style=for-the-badge&logo=appimage&logoColor=white)](https://github.com/x-tech-laboratories/X-Stream/releases/latest/download/x-stream-x86_64.AppImage)
[![Download Flatpak](https://img.shields.io/badge/Linux-Flatpak-4A90D9?style=for-the-badge&logo=flatpak&logoColor=white)](https://github.com/x-tech-laboratories/X-Stream/releases/latest/download/x-stream-x86_64.flatpak)
[![Download Android APK](https://img.shields.io/badge/Android-APK-3DDC84?style=for-the-badge&logo=android&logoColor=white)](https://github.com/x-tech-laboratories/X-Stream/releases/latest/download/x-stream.apk)
[![Nix Flake](https://img.shields.io/badge/Nix-Flake-5277C3?style=for-the-badge&logo=nixos&logoColor=white)](nix/flake.nix)

<a href="https://apps.obtainium.imranr.dev/redirect?r=obtainium://add/https://github.com/x-tech-laboratories/X-Stream"><img alt="Get it on Obtainium" src="https://x-tech-laboratories.github.io/obtainium.png" height="48"></a>

A free, open source, privacy-respecting YouTube client.

X-Stream lets you browse and watch YouTube without being tracked by Google: search, channels, playback up to 4K, and
your own subscriptions sorted into groups, watch history that resumes where you left off, playlists and past searches,
with no Google account. It runs on X-App's base app: in a browser
against your own server, as a desktop app with its own copy, and as an Android app with its own copy, all kept alike
through your server.

## Platforms

| Platform | How |
|----------|-----|
| Web | The server (`npm start`, or the NixOS module), reached in any browser |
| Desktop | Electron (Linux AppImage and Flatpak), keeping its own copy in a daemon |
| Android | Capacitor, keeping its own copy |

Each push to main is released on GitHub with the APK, the AppImage and the Flatpak.

## Your data

Subscriptions and their groups, playlists, watch history with how far into each video you got, past searches and
settings are kept in `x-stream.db`: on the server where its config says, and
in the desktop app's profile folder (`~/.config/x-stream` on Linux). Every device keeps a full copy and syncs it with
the devices it is linked with (see [Sync](#sync)). The database is backed up once a day, keeping the last 14; Settings → Backups backs up by hand and
restores a backup, backing up the current data first. A database from an earlier X-Stream is backed up and moved over
the first time this version opens it.

Copies of YouTube's channel and video details are kept by each device's page and never synced or backed up, since they
are fetched again. The YouTube session cookie, which unlocks 720p and up, stays on the device it was pasted on.

The Channels page shows how much of each channel you have watched: Unwatched while none of its videos are in your
watch history, Watched some, and All watched once as many are as YouTube counts on the channel, read from the channel's
details only for channels you have watched something of. The Watched column's filter narrows the list to one of them.

Past searches are a log: they have no history of their own and no export beside the backups. Settings → Lists stops
keeping them, and the search page clears them.

Settings → Import from FreeTube brings in FreeTube's subscriptions, watch history with where each video was left,
playlists, searches and profiles (as channel groups) from FreeTube's folder on the same computer.

Every change to a playlist of your own is kept: History on the playlist goes back to an earlier version, and Playlist history on
the Playlists page brings back a deleted playlist. Older versions go after 90 days, which Settings → History changes.

The page reaches YouTube through whichever host it runs on, since a browser's rules block it: the desktop app's main
process, your server for a browser, or Android itself on a phone. Nothing else is reached.

## Sync

Every copy, on the desktop, a phone or a server, works offline and syncs with the devices it is linked with, over
[js-libp2p](https://libp2p.io) through X-App. Press **Link a device** under Settings → Sync, pick the other device from
those found on the network (or type its address), and check that both show the same code before pressing **They
match** on both. The two copies merge, and the devices each knew are introduced to each other. **Remove** in a
device's menu stops it syncing with every device.

A computer or server syncs on port **27791**, TCP for computers and UDP for phones, which a firewall must let in; it
was 7791 before X-App 0.188. **Update every device together**: an older X-Stream cannot sync with this one. Devices
linked before stay linked and find each other again. **Let other devices connect** and its **Port** sit under
Advanced in the Sync section.

Which X-Stream a desktop window shows, this computer's own or another at its https address, and whether web pages on
other devices may reach this computer's, are under **Daemon settings**, folded at the end of Settings. None of it
changes sync between devices.

## Running the server

On NixOS, the flake's module runs it:

```nix
inputs.x-stream.url = "github:x-tech-laboratories/X-Stream?dir=nix";
# in a configuration:
imports = [ inputs.x-stream.nixosModules.default ];
services.x-stream = {
  enable = true;                   # the web page on port 7790
  adminsFile = "/run/secrets/x-stream-owner";
  openFirewall = true;             # port 7790, and syncPort (27791) on TCP and UDP
};
```

`syncPort` moves the sync port.

Elsewhere, `npm start` serves the page and the API on port 7790, reading `X_STREAM_CONFIG` (see
`config.example.json`) and the owner's password hash from the file `X_STREAM_PASSWORD_HASH_FILE` names, which
`npm run hash-password -- owner.hash` writes. Sync listens on 27791, TCP and UDP, or `X_STREAM_PEER_PORT`.

An install has one owner and no other users: browsers sign in with the owner's password alone. An older accounts file
with several lines signs in with the first. The server is one more device that syncs: link it from its own page's
Sync section, or from another device's **Link a device**.

## Development

```bash
nix-shell nix/shell.nix   # Node 24 and Electron
npm install
npm run dev               # the desktop app on dev-data/desktop, reloading as the code changes
npm run dev:server        # the server, and npm run dev:web for the page against it
npm test                  # one pass of the tests
npm run typecheck
npm run lint
```

See [docs/architecture.md](docs/architecture.md) for how it fits together, [docs/roadmap.md](docs/roadmap.md) for
what is next, the [issues](https://github.com/x-tech-laboratories/X-Stream/issues) for the work itself, and the
[releases page](https://github.com/x-tech-laboratories/X-Stream/releases) for what each release changed.

## License

GPL-3.0-or-later — see [LICENSE](LICENSE).
