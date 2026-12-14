// X-Stream's database in memory with the page's calls on it, as a host would answer them, and the YouTube cache in
// memory, for tests of the page's data calls.

import { DatabaseSync } from 'node:sqlite'
import { set_page_api } from '@x-tech-laboratories/x-app/app/web/page'
import type { PageApi } from '@x-tech-laboratories/x-app/app/protocol'

import { app } from '../src/app.ts'
import { memory_cache, set_cache, type CacheStore } from '../src/web/db/cache.ts'

const tables = ['library_subscriptions', 'library_watches', 'library_playlists', 'library_saved_playlists', 'library_searches', 'library_groups', 'library_group_channels', 'playlist_history_versions', 'playlist_history_versions_pending', 'settings']

export function memory_store(): { database: DatabaseSync, cache: CacheStore, clear: () => Promise<void> } {
  const database = new DatabaseSync(':memory:')
  app.open_store(database)
  const bound = app.bind_methods(() => database, () => undefined) as Record<string, (...args: unknown[]) => unknown>
  const calls = Object.fromEntries(Object.entries(bound).map(([name, call]) => [name, async (...args: unknown[]) => call(...args)]))
  set_page_api({ host: 'desktop', calls: calls as PageApi['calls'], device: null, backups: null, on_change: () => () => undefined })
  const cache = memory_cache()
  set_cache(cache)
  return {
    database,
    cache,
    clear: async () => {
      for (const table of tables) database.exec(`DELETE FROM ${table}`)
      await cache.clear()
    },
  }
}
