# Channel groups

The user sorts their subscriptions into named groups, such as Music or Science, and narrows the feed and the channels
page to one group; the sidebar lists the channels under their groups. These are FreeTube's profiles: each profile is a name and a list of channels, with
the built-in `allChannels` profile holding every subscription.

## Data

- Two new synced tables:
  - `library_groups (id TEXT PRIMARY KEY, name TEXT NOT NULL, created_at TEXT NOT NULL)`
  - `library_group_channels (group_id TEXT NOT NULL, channel_id TEXT NOT NULL, PRIMARY KEY (group_id, channel_id))`,
    with rows that never change.
- One row per membership means two devices adding channels to the same group both keep theirs. That's the union
  NeoTube had to merge by hand.
- Calls:
  - `list_groups()`: each group by name, with its `channel_ids`.
  - `create_group(name)`: a name already in use, ignoring case, gives back that group.
  - `rename_group(id, name)` and `delete_group(id)`. Deleting a group deletes its memberships too.
  - `set_channel_groups(channel_id, group_ids)`: puts a channel in exactly these groups.
- `list_groups` counts only subscribed channels. An unsubscribed channel drops out of its groups, and comes back to
  them if it's subscribed again. Its membership rows are kept, so another device's unsubscribe never races them.

## Page

- The setting `stream.active_group` is kept on this device only, as FreeTube's active profile is. It's empty for all
  channels.
- The Subscriptions and Channels pages get a group choice (X-App's `Select`: All channels, then each group by name). It
  narrows the feed and the grid.
- The sidebar lists the channels on X-App's `TagSidebar`: a folding heading per group with its channels, a channel in
  two groups under both, and Other channels for those in none. Dragging a channel to a heading moves it to that group
  (to Other channels takes it out of its group); a heading's + adds a subscribed channel by name.
- A subscribed channel's page shows its groups in X-App's `TagPicker`, before Subscribed: the groups as chips in one
  box, and a list of every group with a checkbox that stays open while several are ticked. Typing a new name makes the
  group.
- The Channel groups page, opened from its button on the Channels page, lists each group with its channel count as
  X-App's `SpecRecords`: Add channel group and the pencil open a one-field dialog, and × deletes after asking.

## FreeTube

- The import brings in each profile except `allChannels` as a group. It matches an existing group by name, ignoring
  case, and adds the profile's channels to it.

## Left out

FreeTube's profile colours (`bgColor`, `textColor`) aren't carried over, since groups show as plain chips and choices.
