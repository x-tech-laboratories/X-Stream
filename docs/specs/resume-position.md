# Resume position

A video picks up where the user left it, on any device. FreeTube keeps this as `watchProgress` on each history entry.
X-Stream had no place to keep it.

## Data

- `library_watches` gains `progress REAL NOT NULL DEFAULT 0`: seconds into the video, added in a new migration step.
  It syncs like the table's other columns, so a video stopped on the desktop resumes on the phone.
- `set_watch_progress(video_id, seconds)` saves it for a video already in the history and changes nothing else. A
  video not in the history is left alone, since watching it records it first.
- `WatchedVideo` and the page's `WatchHistoryEntry` carry `progress`.

## Playing

- The setting `stream.resume_playback` (on by default, synced) turns resuming on and off. While it's off, positions
  are neither used nor saved.
- The watch page starts the player at the saved position when the position is past the first 5 seconds and more than
  10 seconds before the end. Otherwise it starts at 0.
- While a video plays, the position is saved every 10 seconds, and again on pause, on seeking and when the page closes.
  Nothing is saved before playback starts, so leaving a page while it loads keeps the old position.
- A video that ends saves 0, so the next watch starts from the start.

## Showing

- Each History tile with a saved position shows X-App's `ProgressBar` under its lines: the position out of the
  video's length.

## FreeTube

- The import carries each history entry's `watchProgress` over as `progress`. A position already saved in X-Stream
  is kept when it's further along.
