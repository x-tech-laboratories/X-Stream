// The library's calls on a database in memory: subscriptions, watches, the user's own playlists with their history,
// saved YouTube playlists and the FreeTube import, and a database an older version laid out as documents.

import { DatabaseSync } from 'node:sqlite'
import { beforeEach, describe, expect, it } from 'vitest'

import { app, type StreamMethods } from '../src/app'
import type { PlaylistVideo } from '../src/shared/library/types'

let database: DatabaseSync
const LIBRARY_OWNER = 'library'
let calls: StreamMethods

function open(given = new DatabaseSync(':memory:')): void {
  database = given
  app.open_store(database)
  calls = app.bind_methods(() => database, () => undefined)
}

const video = (id: string): PlaylistVideo => ({ videoId: id, title: `Video ${id}`, channelId: 'UC1', channelName: 'Cool Channel', thumbnail: `https://i.ytimg.com/vi/${id}/hqdefault.jpg`, duration: 60 })

beforeEach(() => open())

describe('subscriptions', () => {
  it('subscribes by name, keeps the first date and the avatar when none is given, and unsubscribes', () => {
    const first = calls.subscribe_channel('UC2', 'Zebra', 'data:image/png;base64,AA')
    calls.subscribe_channel('UC1', 'apple', null)
    const again = calls.subscribe_channel('UC2', 'Zebra TV')

    expect(calls.list_subscriptions().map((each) => each.channel_name)).toEqual(['apple', 'Zebra TV'])
    expect(again).toMatchObject({ avatar: 'data:image/png;base64,AA', subscribed_at: first.subscribed_at })

    calls.unsubscribe_channel('UC2')
    expect(calls.get_subscription('UC2')).toBeNull()
  })

  it('refuses a channel with no id', () => {
    expect(() => calls.subscribe_channel('', 'TED-Ed')).toThrow()
    expect(calls.list_subscriptions()).toEqual([])
  })

  it('drops a subscription an older version stored with no id, keeping the real one', () => {
    calls.subscribe_channel('UCsooa4yRKGN_zEE8iknghZA', 'TED-Ed')
    database.prepare("INSERT INTO library_subscriptions (channel_id, channel_name, subscribed_at) VALUES ('', 'TED-Ed', '2026-12-16T00:52:48.283Z')").run()
    database.prepare("UPDATE schema_versions SET version = 2 WHERE owner = ?").run(LIBRARY_OWNER)
    open(database)
    expect(calls.list_subscriptions().map((each) => each.channel_id)).toEqual(['UCsooa4yRKGN_zEE8iknghZA'])
  })
})

describe('watches', () => {
  it('lists videos stored without a channel and fills each in once', () => {
    calls.record_watch({ video_id: 'v1', title: 'One', channel_id: '', channel_name: '', thumbnail: '', duration: 60 })
    calls.record_watch({ video_id: 'v2', title: 'Two', channel_id: 'UC1', channel_name: 'Cool', thumbnail: '', duration: 60 })
    expect(calls.list_watches_without_channel()).toEqual(['v1'])

    calls.set_watch_channel('v1', 'UCsooa4yRKGN_zEE8iknghZA', 'TED-Ed')
    calls.set_watch_channel('v2', 'UC9', 'Other')
    expect(calls.list_watches_without_channel()).toEqual([])
    expect(calls.list_watch_counts()).toEqual({ UCsooa4yRKGN_zEE8iknghZA: 1, UC1: 1 })
    expect(() => calls.set_watch_channel('v1', '', 'Nobody')).toThrow()
  })

  it('counts each watch of a video once, newest first a page at a time, and forgets them', () => {
    const watch = { video_id: 'v1', title: 'One', channel_id: 'UC1', channel_name: 'Cool', thumbnail: 'data:image/jpeg;base64,AA', duration: 61.4 }
    calls.record_watch(watch)
    calls.record_watch({ ...watch, video_id: 'v2', channel_id: 'UC2' })
    const again = calls.record_watch(watch)

    expect(again).toMatchObject({ watch_count: 2, duration: 61, thumbnail: 'https://i.ytimg.com/vi/v1/hqdefault.jpg' })
    expect(calls.list_watches(1, 0)).toMatchObject({ total: 2, entries: [{ video_id: 'v1' }] })
    expect(calls.list_watched_video_ids().sort()).toEqual(['v1', 'v2'])
    expect(calls.list_watched_channel_ids().sort()).toEqual(['UC1', 'UC2'])
    expect(calls.list_watch_counts()).toEqual({ UC1: 1, UC2: 1 })

    calls.set_watch_thumbnail('v2', 'https://example.com/t.jpg')
    calls.remove_watch('v1')
    expect(calls.list_watches()).toMatchObject({ total: 1, entries: [{ video_id: 'v2', thumbnail: 'https://example.com/t.jpg' }] })

    calls.clear_watches()
    expect(calls.list_watches().total).toBe(0)
  })
})

describe('own playlists', () => {
  it('adds each video once, moves and removes them, and renames the playlist', () => {
    const { id } = calls.create_playlist('Mix', 'Songs')
    calls.add_to_playlist(id, video('a'))
    calls.add_to_playlist(id, video('b'))
    calls.add_to_playlist(id, video('a'))
    calls.move_in_playlist(id, 'b', -5)

    expect(calls.get_playlist(id)!.videos.map((each) => each.videoId)).toEqual(['b', 'a'])

    calls.move_in_playlist(id, 'missing', 0)
    calls.remove_from_playlist(id, 'b')
    const renamed = calls.rename_playlist(id, 'Best')
    expect(renamed).toMatchObject({ title: 'Best', description: 'Songs', videos: [{ videoId: 'a' }] })
    expect(() => calls.add_to_playlist('nope', video('a'))).toThrow('There is no playlist nope.')
  })

  it('keeps every version, and brings a deleted playlist back', () => {
    const { id } = calls.create_playlist('Mix')
    calls.add_to_playlist(id, video('a'))
    calls.delete_playlist(id)

    const versions = calls.list_item_history('playlist', id)
    expect(versions.map((each) => each.change)).toEqual(['deleted', 'edited', 'created'])
    expect(versions[1]).toMatchObject({ item_name: 'Mix', summary: '1 video' })

    calls.restore_item_version('playlist', versions[0]!.id)
    expect(calls.list_playlists()).toMatchObject([{ id, title: 'Mix', videos: [{ videoId: 'a' }] }])
  })
})

describe('saved playlists', () => {
  it('saves a copy, keeps its first date when saved again, refreshes its videos and forgets it', () => {
    const first = calls.save_playlist({ playlist_id: 'PL1', title: 'Talks', author: 'Someone', thumbnail: 't', videos: [video('a')] })
    const again = calls.save_playlist({ playlist_id: 'PL1', title: 'Talks 2', author: 'Someone', author_id: 'UC9', thumbnail: 't', description: 'All', videos: [] })

    expect(again).toMatchObject({ title: 'Talks 2', author_id: 'UC9', description: 'All', subscribed_at: first.subscribed_at, videos: [] })
    expect(calls.refresh_saved_playlist('PL1', [video('b')])!.videos).toEqual([video('b')])
    expect(calls.list_saved_playlists()).toHaveLength(1)

    calls.remove_saved_playlist('PL1')
    expect(calls.get_saved_playlist('PL1')).toBeNull()
  })
})

describe('watch progress', () => {
  const watch = { video_id: 'v1', title: 'One', channel_id: 'UC1', channel_name: 'Cool', thumbnail: '', duration: 600 }

  it('keeps a position for a watched video only, in tenths of a second, never below 0', () => {
    expect(calls.record_watch(watch).progress).toBe(0)
    calls.set_watch_progress('v1', 123.456)
    calls.set_watch_progress('v2', 50)

    expect(calls.list_watches().entries).toMatchObject([{ video_id: 'v1', progress: 123.5 }])
    calls.set_watch_progress('v1', -4)
    expect(calls.list_watches().entries[0]!.progress).toBe(0)
  })

  it('keeps the position through another watch', () => {
    calls.record_watch(watch)
    calls.set_watch_progress('v1', 90)
    expect(calls.record_watch(watch)).toMatchObject({ watch_count: 2, progress: 90 })
  })
})

describe('searches', () => {
  it('keeps each search once, newest first, trimmed, counting each, and forgets them', () => {
    calls.record_search('  cats ')
    calls.record_search('dogs')
    calls.record_search('cats')
    expect(calls.record_search('   ')).toBeNull()

    expect(calls.list_searches().map((each) => [each.query, each.search_count])).toEqual([['cats', 2], ['dogs', 1]])
    expect(calls.list_searches(1).map((each) => each.query)).toEqual(['cats'])

    calls.remove_search(' cats')
    expect(calls.list_searches().map((each) => each.query)).toEqual(['dogs'])
    calls.clear_searches()
    expect(calls.list_searches()).toEqual([])
  })

  it('narrows to a prefix, ignoring case, with LIKE wildcards taken as written', () => {
    for (const query of ['Cats', 'cat videos', 'dogs', '100% cotton', '100 things']) calls.record_search(query)

    expect(calls.list_searches(50, 'CAT').map((each) => each.query).sort()).toEqual(['Cats', 'cat videos'])
    expect(calls.list_searches(50, '100%').map((each) => each.query)).toEqual(['100% cotton'])
  })

  it('records nothing while remembering searches is off', () => {
    calls.set_setting('stream.remember_searches', false)
    expect(calls.record_search('cats')).toBeNull()
    expect(calls.list_searches()).toEqual([])
  })
})

describe('channel groups', () => {
  beforeEach(() => {
    calls.subscribe_channel('UC1', 'Alpha')
    calls.subscribe_channel('UC2', 'beta')
  })

  it('makes a group once per name, ignoring case, and renames and deletes it', () => {
    const music = calls.create_group(' Music ')
    expect(calls.create_group('music').id).toBe(music.id)
    expect(() => calls.create_group('  ')).toThrow('A group needs a name.')

    expect(calls.rename_group(music.id, 'Songs')).toMatchObject({ name: 'Songs', channel_ids: [] })
    calls.set_channel_groups('UC1', [music.id])
    calls.delete_group(music.id)

    expect(calls.list_groups()).toEqual([])
    expect(database.prepare('SELECT count(*) AS n FROM library_group_channels').get()).toEqual({ n: 0 })
  })

  it('puts a channel in exactly the groups given, ignoring groups that do not exist', () => {
    const music = calls.create_group('Music')
    const science = calls.create_group('Science')
    calls.set_channel_groups('UC2', [music.id, science.id, 'missing'])
    calls.set_channel_groups('UC1', [music.id])
    calls.set_channel_groups('UC2', [science.id])

    expect(calls.list_groups().map((group) => [group.name, group.channel_ids])).toEqual([['Music', ['UC1']], ['Science', ['UC2']]])
  })

  it('leaves an unsubscribed channel out until it is subscribed again', () => {
    const music = calls.create_group('Music')
    calls.set_channel_groups('UC1', [music.id])
    calls.unsubscribe_channel('UC1')
    expect(calls.list_groups()[0]!.channel_ids).toEqual([])

    calls.subscribe_channel('UC1', 'Alpha')
    expect(calls.list_groups()[0]!.channel_ids).toEqual(['UC1'])
  })
})

describe('FreeTube import', () => {
  const data = {
    subscriptions: [{ id: 'UC1', name: 'Cool', thumbnail: '' }],
    history: [{ videoId: 'v1', title: 'One', channelId: 'UC1', channelName: 'Cool', thumbnail: '', duration: 10, watchedAt: '2026-01-02T03:04:05.000Z', progress: 4.25 }],
    playlists: [{ id: 'abc', title: 'Mix', description: 'Songs', videos: [video('a'), video('b')] }],
    searches: [{ query: 'cats', searchedAt: '2026-01-01T00:00:00.000Z' }],
    groups: [{ name: 'Music', channel_ids: ['UC1'] }],
  }

  it('brings in only the kinds chosen, each watch at the time FreeTube saw it', () => {
    expect(calls.import_freetube(data, { history: true })).toEqual({ subscriptions: 0, history: 1, playlists: 0, searches: 0, groups: 0 })
    expect(calls.list_subscriptions()).toEqual([])
    expect(calls.list_watches().entries[0]).toMatchObject({ watched_at: '2026-01-02T03:04:05.000Z', thumbnail: 'https://i.ytimg.com/vi/v1/hqdefault.jpg', progress: 4.3 })
  })

  it('brings in every kind when no choice is given', () => {
    expect(calls.import_freetube(data)).toEqual({ subscriptions: 1, history: 1, playlists: 1, searches: 1, groups: 1 })
    expect(calls.list_subscriptions()).toHaveLength(1)
    expect(calls.list_playlists()).toMatchObject([{ id: 'freetube-abc', title: 'Mix', description: 'Songs', videos: [{ videoId: 'a' }, { videoId: 'b' }] }])
    expect(calls.list_searches()).toMatchObject([{ query: 'cats', searched_at: '2026-01-01T00:00:00.000Z' }])
    expect(calls.list_groups()).toMatchObject([{ name: 'Music', channel_ids: ['UC1'] }])
  })

  it('updates the same playlist and group when imported again, adding only what they lack', () => {
    calls.import_freetube(data)
    calls.remove_from_playlist('freetube-abc', 'a')
    calls.add_to_playlist('freetube-abc', video('c'))
    calls.set_watch_progress('v1', 8)

    calls.import_freetube({ ...data, playlists: [{ ...data.playlists[0]!, title: 'Mix 2' }], groups: [{ name: 'music', channel_ids: ['UC1'] }] })

    expect(calls.list_playlists()).toMatchObject([{ id: 'freetube-abc', title: 'Mix 2', videos: [{ videoId: 'b' }, { videoId: 'c' }, { videoId: 'a' }] }])
    expect(calls.list_groups()).toHaveLength(1)
    expect(calls.list_watches().entries[0]!.progress).toBe(8)
  })

  it('counts each watch and search once however often it is imported', () => {
    calls.import_freetube(data)
    calls.import_freetube(data)
    calls.import_freetube({ ...data, history: [{ ...data.history[0]!, watchedAt: '2026-02-01T00:00:00.000Z' }], searches: [{ query: 'cats', searchedAt: '2026-02-01T00:00:00.000Z' }] })

    expect(calls.list_watches().entries).toMatchObject([{ video_id: 'v1', watch_count: 1, watched_at: '2026-02-01T00:00:00.000Z' }])
    expect(calls.list_searches()).toMatchObject([{ query: 'cats', search_count: 1, searched_at: '2026-02-01T00:00:00.000Z' }])
  })

  it('leaves the count of a video watched in X-Stream as it was', () => {
    calls.record_watch({ video_id: 'v1', title: 'One', channel_id: 'UC1', channel_name: 'Cool', thumbnail: '', duration: 10 })
    calls.record_watch({ video_id: 'v1', title: 'One', channel_id: 'UC1', channel_name: 'Cool', thumbnail: '', duration: 10 })
    calls.import_freetube(data)

    expect(calls.list_watches().entries).toMatchObject([{ video_id: 'v1', watch_count: 2 }])
  })
})

// ── Older layout ─────────────────────────────────────────────────────────────

// A database as X-Stream 0.2 kept it: documents by prefixed id, and the personal playlists' versions beside them.
function old_database(): DatabaseSync {
  const old = new DatabaseSync(':memory:')
  old.exec(`CREATE TABLE documents (id TEXT PRIMARY KEY, rev INTEGER NOT NULL, body TEXT NOT NULL) WITHOUT ROWID;
    CREATE TABLE store_state (key TEXT PRIMARY KEY, value TEXT NOT NULL) WITHOUT ROWID;
    CREATE VIEW personal_playlists AS SELECT id FROM documents WHERE id LIKE 'playlist-%';
    CREATE TABLE playlist_versions (id INTEGER PRIMARY KEY, uid TEXT NOT NULL UNIQUE, item_id TEXT NOT NULL, changed_at TEXT NOT NULL, kind TEXT NOT NULL, site TEXT NOT NULL DEFAULT '', restored_from TEXT, snapshot TEXT NOT NULL);
    CREATE TABLE playlist_versions_pending (item_id TEXT PRIMARY KEY) WITHOUT ROWID;
    CREATE TRIGGER playlist_versions_documents_insert AFTER INSERT ON documents BEGIN SELECT 1; END;
    PRAGMA user_version = 1`)
  const put = old.prepare('INSERT INTO documents (id, rev, body) VALUES (?, 1, ?)')
  const playlist = { type: 'playlist', playlistId: 'p1', title: 'Mix', videos: [video('a')], createdAt: '2026-01-01T00:00:00.000Z', updatedAt: '2026-01-02T00:00:00.000Z' }
  put.run('sub-UC1', JSON.stringify({ type: 'subscription', channelId: 'UC1', channelName: 'Cool', avatar: 'data:image/png;base64,AA', subscribedAt: '2025-01-01T00:00:00.000Z' }))
  put.run('history-v1', JSON.stringify({ type: 'history', videoId: 'v1', title: 'One', channelId: 'UC1', channelName: 'Cool', thumbnail: 'data:image/jpeg;base64,AA', duration: 30, watchedAt: '2026-02-01T00:00:00.000Z', watchCount: 3 }))
  put.run('playlist-p1', JSON.stringify(playlist))
  put.run('playlistsub-PL1', JSON.stringify({ type: 'playlist-sub', playlistId: 'PL1', title: 'Talks', author: 'Someone', thumbnail: 't', videos: [], subscribedAt: '2025-06-01T00:00:00.000Z', fetchedAt: '2025-06-02T00:00:00.000Z' }))
  put.run('settings', JSON.stringify({ type: 'settings', theme: 'dark', startupPage: 'history', watchedVideoStyle: 'dim', ytCookie: 'SID=secret', playlistHistoryDays: 30, defaultQuality: 'best' }))
  put.run('not-json', '{')
  // Within the 30 days the old settings keep, so pruning leaves them.
  const days_ago = (days: number) => new Date(Date.now() - days * 86_400_000).toISOString()
  old.prepare("INSERT INTO playlist_versions (uid, item_id, changed_at, kind, site, snapshot) VALUES ('u1', 'playlist-p1', ?, 'created', 'old-site', ?)").run(days_ago(3), JSON.stringify({ ...playlist, _id: 'playlist-p1', videos: [] }))
  old.prepare("INSERT INTO playlist_versions (uid, item_id, changed_at, kind, site, snapshot) VALUES ('u2', 'playlist-p1', ?, 'edited', 'old-site', ?)").run(days_ago(2), JSON.stringify({ ...playlist, _id: 'playlist-p1' }))
  old.prepare("INSERT INTO playlist_versions (uid, item_id, changed_at, kind, snapshot) VALUES ('u3', 'playlist-p1', ?, 'edited', '{')").run(days_ago(1))
  return old
}

describe('a database an older version laid out', () => {
  it('is backed up first, then moves every item, setting and playlist version into the tables', () => {
    const old = old_database()
    expect(app.needs_upgrade(old)).toBe(true)

    open(old)

    expect(app.needs_upgrade(database)).toBe(false)
    expect(calls.list_subscriptions()).toEqual([{ channel_id: 'UC1', channel_name: 'Cool', avatar: 'data:image/png;base64,AA', subscribed_at: '2025-01-01T00:00:00.000Z' }])
    expect(calls.list_watches().entries).toMatchObject([{ video_id: 'v1', watch_count: 3, thumbnail: 'https://i.ytimg.com/vi/v1/hqdefault.jpg' }])
    expect(calls.list_playlists()).toMatchObject([{ id: 'p1', title: 'Mix', videos: [{ videoId: 'a' }], created_at: '2026-01-01T00:00:00.000Z' }])
    expect(calls.list_saved_playlists()).toMatchObject([{ playlist_id: 'PL1', title: 'Talks' }])
    expect(calls.get_settings()).toMatchObject({ theme: 'dark', 'stream.startup_page': 'history', 'stream.watched_style': 'dim', history_days: 30 })
    expect(calls.list_item_history('playlist', 'p1').map((each) => [each.change, each.summary])).toEqual([['edited', '1 video'], ['created', '0 videos']])
    expect(database.prepare("SELECT name FROM sqlite_master WHERE name LIKE 'legacy_%' OR name IN ('documents', 'store_state', 'playlist_versions')").all()).toEqual([])
  })

  it("hands the page the old YouTube cookie once, and never shows it otherwise", () => {
    open(old_database())

    expect(calls.get_settings()['youtube.cookie']).toBeNull()
    expect(calls.take_old_youtube_cookie()).toBe('SID=secret')
    expect(calls.take_old_youtube_cookie()).toBeNull()
  })

  it('leaves a database already on the tables be', () => {
    open(old_database())
    calls.subscribe_channel('UC2', 'Other')

    app.open_store(database)

    expect(calls.list_subscriptions()).toHaveLength(2)
  })
})
