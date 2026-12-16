// What the user searched for, kept on every device and synced, newest first, so a past search is one click away.

// ── Imports ──────────────────────────────────────────────────────────────────

import { define_feature } from "@x-tech-laboratories/x-app/app/define";
import type { JsonSchema } from "@x-tech-laboratories/x-app/api_spec";
import { read_setting } from "@x-tech-laboratories/x-app/settings";
import type { SqlDatabase } from "@x-tech-laboratories/x-app/sql";

import type { PastSearch } from "./types.ts";

// ── Schema ───────────────────────────────────────────────────────────────────

const migrations = [
  `CREATE TABLE library_searches (
     query TEXT PRIMARY KEY, searched_at TEXT NOT NULL, search_count INTEGER NOT NULL DEFAULT 1
   ) WITHOUT ROWID;
   CREATE INDEX library_searches_by_time ON library_searches (searched_at)`,
];

// ── Rows ─────────────────────────────────────────────────────────────────────

type Row = Record<string, unknown>;

const search_of = (row: Row): PastSearch => ({
  query: String(row.query),
  searched_at: String(row.searched_at),
  search_count: Number(row.search_count),
});

// LIKE's own wildcards in a prefix match only themselves.
const like_prefix = (prefix: string): string => `${prefix.replace(/[\\%_]/g, (character) => `\\${character}`)}%`;

// The setting that turns recording on and off, on unless set to false.
export const remember_searches_key = "stream.remember_searches";

const remembers = (database: SqlDatabase): boolean => read_setting(database, remember_searches_key) !== false;

// A later search keeps the later time; each one counts.
export function keep_search(database: SqlDatabase, query: string, searched_at: string, count = 1): PastSearch | null {
  const trimmed = query.trim();
  if (trimmed === "") return null;
  database
    .prepare(
      `INSERT INTO library_searches (query, searched_at, search_count) VALUES (?, ?, ?)
       ON CONFLICT (query) DO UPDATE SET searched_at = MAX(searched_at, excluded.searched_at), search_count = search_count + excluded.search_count`,
    )
    .run(trimmed, searched_at, count);
  return search_of(database.prepare("SELECT * FROM library_searches WHERE query = ?").get(trimmed) as Row);
}

// An imported search counts once: importing it again keeps the count and takes the later time.
export function import_search(database: SqlDatabase, query: string, searched_at: string): void {
  const trimmed = query.trim();
  if (trimmed === "") return;
  database
    .prepare(
      `INSERT INTO library_searches (query, searched_at, search_count) VALUES (?, ?, 1)
       ON CONFLICT (query) DO UPDATE SET searched_at = MAX(searched_at, excluded.searched_at)`,
    )
    .run(trimmed, searched_at);
}

// ── Calls ────────────────────────────────────────────────────────────────────

const query_schema: JsonSchema = { type: "string", description: "What was searched for, as typed." };

const searches_api = {
  list_searches: {
    description: "Lists what the user searched for, newest first, with when and how often.",
    params: [
      { name: "limit", schema: { type: "integer", minimum: 1, description: "How many at most; 50 unless given." }, optional: true },
      { name: "prefix", schema: { type: "string", description: "Only the searches starting with this, ignoring case." }, optional: true },
    ],
  },
  record_search: { description: "Notes a search made now, unless remembering searches is turned off. A blank one is ignored.", params: [{ name: "query", schema: query_schema }] },
  remove_search: { description: "Forgets one past search.", params: [{ name: "query", schema: query_schema }] },
  clear_searches: { description: "Forgets every past search.", params: [] },
};

// ── Feature ──────────────────────────────────────────────────────────────────

export const searches_feature = define_feature({
  id: "searches",
  migrations,
  tables: [{ name: "library_searches", key_columns: ["query"] }],
  methods: {
    list_searches: (database: SqlDatabase, limit = 50, prefix = ""): PastSearch[] =>
      (prefix.trim() === ""
        ? (database.prepare("SELECT * FROM library_searches ORDER BY searched_at DESC, query LIMIT ?").all(limit) as Row[])
        : (database.prepare("SELECT * FROM library_searches WHERE query LIKE ? ESCAPE '\\' ORDER BY searched_at DESC, query LIMIT ?").all(like_prefix(prefix.trim()), limit) as Row[])
      ).map(search_of),
    record_search: (database: SqlDatabase, query: string): PastSearch | null => (remembers(database) ? keep_search(database, query, new Date().toISOString()) : null),
    remove_search: (database: SqlDatabase, query: string): void => void database.prepare("DELETE FROM library_searches WHERE query = ?").run(query.trim()),
    clear_searches: (database: SqlDatabase): void => void database.prepare("DELETE FROM library_searches").run(),
  },
  api: searches_api,
});
