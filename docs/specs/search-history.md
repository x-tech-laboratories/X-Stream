# Search history

X-Stream remembers what the user searched for, on every device, so a past search is one click away. FreeTube keeps
this in `search-history.db` as `{ _id: query, lastUpdatedAt }`.

## Data

- The new synced table `library_searches (query TEXT PRIMARY KEY, searched_at TEXT NOT NULL, search_count INTEGER
  NOT NULL DEFAULT 1)`, keyed by the query with its surrounding spaces trimmed.
- Calls:
  - `list_searches(limit?, prefix?)`: newest first, 50 unless a limit is given. A prefix keeps only the queries that
    start with it, ignoring case.
  - `record_search(query)`: stamps the time and counts the search. A blank query is ignored.
  - `remove_search(query)` and `clear_searches()`.
- The setting `stream.remember_searches` (on by default, synced). While it's off, nothing is recorded; what was kept
  stays until it's cleared.

## Page

- The search page records its query when it opens a search.
- With nothing searched, the search page lists the recent searches. Each one links to its results and has a remove
  button, and a Clear button empties the list.
- The top bar's search box offers the past searches that start with what's typed. This needs X-App's `SearchBox` to
  take suggestions, which it doesn't yet. That change goes into X-App, built on its `Suggestions` list.
- Settings → Lists has a "Remember searches" row.

## FreeTube

- The import brings in each search with its `lastUpdatedAt` as `searched_at`. A query already kept keeps whichever
  time is newer.

## Left out

Search history is a log: it has no item history and no export of its own. The README says so, as the X-Tech
Application Standard asks.
