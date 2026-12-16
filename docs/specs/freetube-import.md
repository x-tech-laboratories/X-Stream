# FreeTube import

The import in Settings already brings in FreeTube's subscriptions and watch history. It now also brings in everything
else FreeTube keeps about the user, so nothing is left behind in FreeTube.

| FreeTube file | Brought in as |
|---|---|
| `profiles.db`, `allChannels` | subscriptions (already done) |
| `profiles.db`, every other profile | channel groups ([channel-groups.md](channel-groups.md)) |
| `history.db` | watches (already done), now with `watchProgress` as the resume position ([resume-position.md](resume-position.md)) |
| `playlists.db` | the user's own playlists |
| `search-history.db` | search history ([search-history.md](search-history.md)) |

## Reading

- The daemon's `read_freetube_folder` also gives `playlists`, `searches` and `groups`, and each history entry's
  `progress`.
- A playlist is `{ id, title, description, videos, created_at }`. Its videos are in FreeTube's order, each as a
  `PlaylistVideo` taken from `videoId`, `title`, `author`, `authorId` and `lengthSeconds`, with YouTube's thumbnail
  address.

## Importing

- `import_freetube(data, choice)`: `choice` gains `playlists`, `searches` and `groups`.
  - With no choice given, everything comes in.
  - A choice that leaves a kind out doesn't bring it in, so older callers still bring in only what they name.
  - The counts give back how many of each kind came in.
- Each FreeTube playlist becomes an own playlist with the id `freetube-<FreeTube's _id>`, so importing again updates
  the same playlist instead of making a copy.
  - Importing again takes FreeTube's title and description, and appends the videos the X-Stream copy doesn't have
    yet. Videos removed in X-Stream since the last import come back.
  - The playlists' item history records the import like any other change.
- Settings shows a checkbox and a count for each kind found.
- Importing again counts nothing twice: a watch or search already kept keeps its count, taking the later time and,
  for a watch, the further progress.

## Left out

- FreeTube's settings, which are FreeTube's own.
- Its subscription cache, which X-Stream fetches again for itself.
- `lastViewedPlaylist*`, which X-Stream has no use for.
