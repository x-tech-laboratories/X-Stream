// Named groups of subscribed channels, such as Music or Science, kept on every device and synced; one row per channel
// in a group, so two devices adding to the same group both keep theirs.

// ── Imports ──────────────────────────────────────────────────────────────────

import { define_feature } from "@x-tech-laboratories/x-app/app/define";
import type { JsonSchema } from "@x-tech-laboratories/x-app/api_spec";
import { in_transaction, type SqlDatabase } from "@x-tech-laboratories/x-app/sql";

import type { ChannelGroup } from "./types.ts";

// ── Schema ───────────────────────────────────────────────────────────────────

const migrations = [
  `CREATE TABLE library_groups (id TEXT PRIMARY KEY, name TEXT NOT NULL, created_at TEXT NOT NULL) WITHOUT ROWID;
   CREATE TABLE library_group_channels (
     group_id TEXT NOT NULL, channel_id TEXT NOT NULL, PRIMARY KEY (group_id, channel_id)
   ) WITHOUT ROWID`,
];

// ── Groups ───────────────────────────────────────────────────────────────────

type Row = Record<string, unknown>;

// Short enough to read in an address, and unique on one device.
const new_group_id = (): string => `g${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;

// Only subscribed channels count, so a channel unsubscribed and subscribed again comes back to its groups.
function list_groups(database: SqlDatabase): ChannelGroup[] {
  const members = database
    .prepare(
      `SELECT member.group_id, member.channel_id FROM library_group_channels AS member
       JOIN library_subscriptions AS subscription ON subscription.channel_id = member.channel_id
       ORDER BY subscription.channel_name COLLATE NOCASE`,
    )
    .all() as { group_id: string; channel_id: string }[];
  return (database.prepare("SELECT * FROM library_groups ORDER BY name COLLATE NOCASE").all() as Row[]).map((row) => ({
    id: String(row.id),
    name: String(row.name),
    created_at: String(row.created_at),
    channel_ids: members.filter((member) => member.group_id === row.id).map((member) => member.channel_id),
  }));
}

function get_group(database: SqlDatabase, id: string): ChannelGroup | null {
  return list_groups(database).find((group) => group.id === id) ?? null;
}

// A name already in use, ignoring case, gives that group back.
export function create_group(database: SqlDatabase, name: string): ChannelGroup {
  const trimmed = name.trim();
  if (trimmed === "") throw new Error("A group needs a name.");
  const existing = database.prepare("SELECT id FROM library_groups WHERE name = ? COLLATE NOCASE").get(trimmed) as { id: string } | undefined;
  const id = existing?.id ?? new_group_id();
  if (!existing) database.prepare("INSERT INTO library_groups (id, name, created_at) VALUES (?, ?, ?)").run(id, trimmed, new Date().toISOString());
  return get_group(database, id)!;
}

export function add_to_group(database: SqlDatabase, group_id: string, channel_id: string): void {
  database.prepare("INSERT OR IGNORE INTO library_group_channels (group_id, channel_id) VALUES (?, ?)").run(group_id, channel_id);
}

// ── Calls ────────────────────────────────────────────────────────────────────

const group_id: JsonSchema = { type: "string", description: "A channel group's id, as list_groups gives it." };
const channel_id: JsonSchema = { type: "string", description: "A YouTube channel's id, such as UC_x5XG1OV2P6uZZ5FSM9Ttw." };
const name: JsonSchema = { type: "string", description: "The group's name, such as Music." };

const groups_api = {
  list_groups: { description: "Lists the user's channel groups by name, each with the ids of the subscribed channels in it.", params: [] },
  create_group: { description: "Makes a channel group, or gives back the one already named so, ignoring case.", params: [{ name: "name", schema: name }] },
  rename_group: { description: "Renames a channel group.", params: [{ name: "id", schema: group_id }, { name: "name", schema: name }] },
  delete_group: { description: "Deletes a channel group; its channels stay subscribed.", params: [{ name: "id", schema: group_id }] },
  set_channel_groups: {
    description: "Puts a channel in exactly the groups given, taking it out of the rest.",
    params: [{ name: "channel_id", schema: channel_id }, { name: "group_ids", schema: { type: "array", items: group_id } }],
  },
};

// ── Feature ──────────────────────────────────────────────────────────────────

export const groups_feature = define_feature({
  id: "groups",
  migrations,
  tables: [
    { name: "library_groups", key_columns: ["id"] },
    { name: "library_group_channels", key_columns: ["group_id", "channel_id"], rows_never_change: true },
  ],
  methods: {
    list_groups,
    create_group,
    rename_group: (database: SqlDatabase, id: string, name: string): ChannelGroup => {
      const trimmed = name.trim();
      if (trimmed === "") throw new Error("A group needs a name.");
      database.prepare("UPDATE library_groups SET name = ? WHERE id = ?").run(trimmed, id);
      const group = get_group(database, id);
      if (!group) throw new Error(`There is no group ${id}.`);
      return group;
    },
    delete_group: (database: SqlDatabase, id: string): void =>
      in_transaction(database, () => {
        database.prepare("DELETE FROM library_group_channels WHERE group_id = ?").run(id);
        database.prepare("DELETE FROM library_groups WHERE id = ?").run(id);
      }),
    set_channel_groups: (database: SqlDatabase, channel_id: string, group_ids: string[]): void =>
      in_transaction(database, () => {
        const wanted = new Set(group_ids);
        const current = (database.prepare("SELECT group_id FROM library_group_channels WHERE channel_id = ?").all(channel_id) as { group_id: string }[]).map((row) => row.group_id);
        for (const id of current) if (!wanted.has(id)) database.prepare("DELETE FROM library_group_channels WHERE group_id = ? AND channel_id = ?").run(id, channel_id);
        for (const id of wanted) if (database.prepare("SELECT 1 FROM library_groups WHERE id = ?").get(id)) add_to_group(database, id, channel_id);
      }),
  },
  api: groups_api,
});
