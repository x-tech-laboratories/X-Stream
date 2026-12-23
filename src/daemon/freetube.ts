// Finds FreeTube's data on this machine and reads its subscriptions, watch history, playlists, searches and profiles.

import { existsSync, readFileSync, statSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'

import type { FreetubeData, FreetubeGroup, FreetubeHistoryEntry, FreetubePlaylist, FreetubeSearch, FreetubeSubscription, PlaylistVideo } from '../shared/library/types.ts'

type Row = Record<string, unknown>

// ============================================================================
// Database files
// ============================================================================

// NeDB files are append-only logs: a later line with the same _id replaces the earlier one, a "$$deleted" line removes it,
// and a "$$indexCreated" line defines an index, not a record. Rows without an _id are all kept.
function fold_log(rows: Row[]): Row[] {
  const current = new Map<string, Row>()
  const anonymous: Array<[number, Row]> = []
  const order = new Map<string, number>()
  rows.forEach((row, position) => {
    if (row === null || typeof row !== 'object' || '$$indexCreated' in row || '$$indexRemoved' in row) return
    const id = row._id
    if (typeof id !== 'string') {
      if (!('$$deleted' in row)) anonymous.push([position, row])
      return
    }
    if (row.$$deleted === true) {
      current.delete(id)
      order.delete(id)
      return
    }
    if (!order.has(id)) order.set(id, position)
    current.set(id, row)
  })
  const placed: Array<[number, Row]> = [...current].map(([id, row]) => [order.get(id) as number, row])
  return [...placed, ...anonymous].sort((a, b) => a[0] - b[0]).map(([, row]) => row)
}

// Older FreeTube releases write one JSON object per line, newer ones a single array.
export function parse_database(raw: string): Row[] {
  const trimmed = raw.trim()
  try {
    const value: unknown = JSON.parse(trimmed)
    return fold_log(Array.isArray(value) ? value as Row[] : [value as Row])
  } catch {
    return fold_log(trimmed.split('\n').filter((line) => line.trim() !== '').flatMap((line) => {
      try {
        return [JSON.parse(line) as Row]
      } catch {
        return []
      }
    }))
  }
}

function read_database(directory: string, file_name: string): Row[] {
  try {
    return parse_database(readFileSync(join(directory, file_name), 'utf8'))
  } catch {
    return []
  }
}

function text_field(row: Row, key: string): string {
  const value = row[key]
  return typeof value === 'string' ? value : ''
}

function whole_seconds(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0 ? Math.round(value) : 0
}

// FreeTube keeps times in milliseconds since 1970.
function time_of(value: unknown, now: Date): string {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0 ? new Date(value).toISOString() : now.toISOString()
}

const video_thumbnail = (video_id: string): string => `https://i.ytimg.com/vi/${video_id}/hqdefault.jpg`

// ============================================================================
// Data folders
// ============================================================================

export function candidate_directories(home_directory = homedir()): string[] {
  return [
    join(home_directory, '.config', 'FreeTube'),
    join(home_directory, '.var', 'app', 'io.freetubeapp.FreeTube', 'config', 'FreeTube'),
    join(home_directory, 'snap', 'freetube', 'current', '.config', 'FreeTube'),
    join(home_directory, 'AppData', 'Roaming', 'FreeTube'),
    join(home_directory, 'Library', 'Application Support', 'FreeTube'),
  ]
}

export function freetube_scan(home_directory = homedir()): string[] {
  return candidate_directories(home_directory).filter((directory) => {
    const profiles_file = join(directory, 'profiles.db')
    return existsSync(profiles_file) && statSync(profiles_file).isFile()
  })
}

// ============================================================================
// Subscriptions and history
// ============================================================================

function read_subscriptions(directory: string): FreetubeSubscription[] {
  const seen_ids = new Set<string>()
  const subscriptions: FreetubeSubscription[] = []

  for (const profile of read_database(directory, 'profiles.db')) {
    if (!Array.isArray(profile.subscriptions)) continue
    for (const subscription of profile.subscriptions as Row[]) {
      const id = text_field(subscription, 'id')
      const name = text_field(subscription, 'name')
      if (!id || !name || seen_ids.has(id)) continue
      seen_ids.add(id)
      subscriptions.push({ id, name, thumbnail: text_field(subscription, 'thumbnail') })
    }
  }
  return subscriptions
}

function first_thumbnail(row: Row): string {
  const thumbnails = row.videoThumbnails
  if (!Array.isArray(thumbnails) || thumbnails.length === 0) return ''
  return text_field(thumbnails[0] as Row, 'url')
}

function read_history(directory: string, now: Date): FreetubeHistoryEntry[] {
  const latest = new Map<string, Row>()
  for (const row of read_database(directory, 'history.db')) {
    const video_id = text_field(row, 'videoId') || text_field(row, 'id')
    if (!video_id) continue
    const kept = latest.get(video_id)
    const watched = typeof row.timeWatched === 'number' ? row.timeWatched : -1
    const kept_watched = kept && typeof kept.timeWatched === 'number' ? kept.timeWatched : -1
    if (!kept || watched >= kept_watched) latest.set(video_id, row)
  }
  return [...latest.values()].flatMap((row) => {
    const video_id = text_field(row, 'videoId') || text_field(row, 'id')
    const progress = row.watchProgress
    return [{
      videoId: video_id,
      title: text_field(row, 'title'),
      channelId: text_field(row, 'authorId'),
      channelName: text_field(row, 'author'),
      thumbnail: first_thumbnail(row) || video_thumbnail(video_id),
      duration: whole_seconds(row.lengthSeconds),
      watchedAt: time_of(row.timeWatched, now),
      ...(typeof progress === 'number' && Number.isFinite(progress) && progress > 0 ? { progress } : {}),
    }]
  })
}

// ============================================================================
// Playlists, searches and profiles
// ============================================================================

function playlist_video(row: Row): PlaylistVideo[] {
  const video_id = text_field(row, 'videoId')
  if (!video_id) return []
  return [{
    videoId: video_id,
    title: text_field(row, 'title'),
    channelId: text_field(row, 'authorId'),
    channelName: text_field(row, 'author'),
    thumbnail: video_thumbnail(video_id),
    duration: whole_seconds(row.lengthSeconds),
  }]
}

// Each video once, in FreeTube's order.
function read_playlists(directory: string): FreetubePlaylist[] {
  return read_database(directory, 'playlists.db').flatMap((row) => {
    const id = text_field(row, '_id')
    const title = text_field(row, 'playlistName')
    if (!id || !title) return []
    const seen = new Set<string>()
    const videos = (Array.isArray(row.videos) ? row.videos as Row[] : []).flatMap(playlist_video).filter((video) => !seen.has(video.videoId) && seen.add(video.videoId))
    return [{ id, title, description: text_field(row, 'description') || null, videos }]
  })
}

function read_searches(directory: string, now: Date): FreetubeSearch[] {
  return read_database(directory, 'search-history.db').flatMap((row) => {
    const query = text_field(row, '_id').trim()
    return query ? [{ query, searchedAt: time_of(row.lastUpdatedAt, now) }] : []
  })
}

// The profile holding every subscription is the subscriptions themselves, not a group.
const every_channel_profile = 'allChannels'

function read_groups(directory: string): FreetubeGroup[] {
  return read_database(directory, 'profiles.db').flatMap((profile) => {
    const name = text_field(profile, 'name').trim()
    if (!name || text_field(profile, '_id') === every_channel_profile) return []
    const channel_ids = (Array.isArray(profile.subscriptions) ? profile.subscriptions as Row[] : []).map((subscription) => text_field(subscription, 'id')).filter(Boolean)
    return [{ name, channel_ids }]
  })
}

export function freetube_read_data(directory: string, now = new Date()): FreetubeData {
  return {
    subscriptions: read_subscriptions(directory),
    history: read_history(directory, now),
    playlists: read_playlists(directory),
    searches: read_searches(directory, now),
    groups: read_groups(directory),
  }
}
