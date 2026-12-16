// The page's data: the library and settings through the host's calls, which keep them on every device, and this
// device's copies of YouTube's channel videos in its own cache.

import { calls } from '@x-tech-laboratories/x-app/app/web/page'

import type { StreamMethods } from '../../app'
import type { ChannelGroup, Subscription as StoredSubscription, WatchedVideo } from '../../shared/library/types'
import { stream_defaults } from '../../shared/settings'
import { cache } from './cache'
import type { UserSettings, Subscription, WatchHistoryEntry, CachedVideo, ChannelVideoCache } from '../types'

// Every call the host answers, typed.
export function api(): { [Name in keyof StreamMethods]: (...args: Parameters<StreamMethods[Name]>) => Promise<Awaited<ReturnType<StreamMethods[Name]>>> } {
  return calls() as never
}

// ─── Settings ─────────────────────────────────────────────────────────────────

// Each of the page's settings by the key it is kept under.
const setting_keys = {
  theme: 'theme',
  startupPage: 'stream.startup_page',
  watchedVideoStyle: 'stream.watched_style',
  feedSortMode: 'stream.feed_sort',
  feedHideWatched: 'stream.feed_hide_watched',
  channelsHideWatched: 'stream.channels_hide_watched',
  channelPageHideWatched: 'stream.channel_page_hide_watched',
  activePlugin: 'stream.active_plugin',
  playlistHistoryDays: 'history_days',
  resumePlayback: 'stream.resume_playback',
  rememberSearches: 'stream.remember_searches',
  activeGroup: 'stream.active_group',
} as const satisfies Record<keyof UserSettings, string>

const DEFAULT_SETTINGS: UserSettings = {
  theme: 'system',
  startupPage: stream_defaults['stream.startup_page'],
  watchedVideoStyle: stream_defaults['stream.watched_style'],
  feedSortMode: stream_defaults['stream.feed_sort'],
  feedHideWatched: stream_defaults['stream.feed_hide_watched'],
  channelsHideWatched: stream_defaults['stream.channels_hide_watched'],
  channelPageHideWatched: stream_defaults['stream.channel_page_hide_watched'],
  activePlugin: stream_defaults['stream.active_plugin'],
  playlistHistoryDays: 90,
  resumePlayback: stream_defaults['stream.resume_playback'],
  rememberSearches: stream_defaults['stream.remember_searches'],
  activeGroup: stream_defaults['stream.active_group'],
}

export async function getSettings(): Promise<UserSettings> {
  const stored = (await api().get_settings()) as Record<string, unknown>
  const settings = { ...DEFAULT_SETTINGS } as Record<keyof UserSettings, unknown>
  for (const [field, key] of Object.entries(setting_keys) as [keyof UserSettings, string][]) {
    if (stored[key] !== undefined && stored[key] !== null) settings[field] = stored[key]
  }
  return settings as UserSettings
}

export async function saveSettings(patch: Partial<UserSettings>): Promise<void> {
  for (const [field, value] of Object.entries(patch) as [keyof UserSettings, unknown][]) {
    if (value !== undefined) await api().set_setting(setting_keys[field], value)
  }
}

// ─── Subscriptions ────────────────────────────────────────────────────────────

const subscription_of = (stored: StoredSubscription): Subscription => ({
  _id: `sub-${stored.channel_id}`,
  type: 'subscription',
  channelId: stored.channel_id,
  channelName: stored.channel_name,
  ...(stored.avatar ? { avatar: stored.avatar } : {}),
  subscribedAt: stored.subscribed_at,
})

export async function getSubscriptions(): Promise<Subscription[]> {
  return (await api().list_subscriptions()).map(subscription_of)
}

export async function isSubscribed(channelId: string): Promise<boolean> {
  return (await api().get_subscription(channelId)) !== null
}

// An avatar left out keeps the one kept.
export async function subscribe(channelId: string, channelName: string, avatar?: string): Promise<void> {
  await api().subscribe_channel(channelId, channelName, avatar || null)
}

export async function unsubscribe(channelId: string): Promise<void> {
  await api().unsubscribe_channel(channelId)
}

// ─── Watch History ────────────────────────────────────────────────────────────

const entry_of = (watch: WatchedVideo): WatchHistoryEntry => ({
  _id: `history-${watch.video_id}`,
  type: 'history',
  videoId: watch.video_id,
  title: watch.title,
  channelId: watch.channel_id,
  channelName: watch.channel_name,
  thumbnail: watch.thumbnail,
  duration: watch.duration,
  watchedAt: watch.watched_at,
  watchCount: watch.watch_count,
  progress: watch.progress,
})

// Gives back where the video was left last time, kept through this watch.
export async function recordWatch(
  videoId: string,
  title: string,
  channelId: string,
  channelName: string,
  thumbnail: string,
  duration: number,
): Promise<number> {
  return (await api().record_watch({ video_id: videoId, title, channel_id: channelId, channel_name: channelName, thumbnail, duration })).progress
}

// Every watched video, newest first.
export async function getHistory(): Promise<WatchHistoryEntry[]> {
  const { total } = await api().list_watches(1, 0)
  if (total === 0) return []
  return (await api().list_watches(total, 0)).entries.map(entry_of)
}

export interface HistoryPage {
  entries: WatchHistoryEntry[]
  total: number
}

// The most recently watched, newest first.
export async function getHistoryPage(limit: number, offset = 0): Promise<HistoryPage> {
  const page = await api().list_watches(limit, offset)
  return { entries: page.entries.map(entry_of), total: page.total }
}

// How many of each channel's videos the user watched, by channel id.
export async function getWatchCounts(): Promise<Map<string, number>> {
  return new Map(Object.entries(await api().list_watch_counts()))
}

export async function getWatchedChannelIds(): Promise<Set<string>> {
  return new Set(await api().list_watched_channel_ids())
}

export async function getWatchedVideoIds(): Promise<Set<string>> {
  return new Set(await api().list_watched_video_ids())
}

// Watched videos an older version stored without their channel's id.
export async function getWatchesWithoutChannel(): Promise<string[]> {
  return api().list_watches_without_channel()
}

export async function setWatchChannel(videoId: string, channelId: string, channelName: string): Promise<void> {
  await api().set_watch_channel(videoId, channelId, channelName)
}

export async function removeFromHistory(videoId: string): Promise<void> {
  await api().remove_watch(videoId)
}

export async function saveWatchProgress(videoId: string, seconds: number): Promise<void> {
  await api().set_watch_progress(videoId, seconds)
}

export async function updateHistoryThumbnail(videoId: string, thumbnail: string): Promise<void> {
  await api().set_watch_thumbnail(videoId, thumbnail)
}

export async function clearHistory(): Promise<void> {
  await api().clear_watches()
}

// ─── Channel groups ───────────────────────────────────────────────────────────

export async function getGroups(): Promise<ChannelGroup[]> {
  return api().list_groups()
}

// A name already in use, ignoring case, gives that group back.
export async function createGroup(name: string): Promise<ChannelGroup> {
  return api().create_group(name)
}

export async function renameGroup(id: string, name: string): Promise<void> {
  await api().rename_group(id, name)
}

export async function deleteGroup(id: string): Promise<void> {
  await api().delete_group(id)
}

export async function setChannelGroups(channelId: string, groupIds: string[]): Promise<void> {
  await api().set_channel_groups(channelId, groupIds)
}

// ─── Searches ─────────────────────────────────────────────────────────────────

// What was searched for, newest first; a prefix keeps the ones starting with it.
export async function getSearches(limit = 50, prefix = ''): Promise<string[]> {
  return (await api().list_searches(limit, prefix)).map(search => search.query)
}

export async function recordSearch(query: string): Promise<void> {
  await api().record_search(query)
}

export async function removeSearch(query: string): Promise<void> {
  await api().remove_search(query)
}

export async function clearSearches(): Promise<void> {
  await api().clear_searches()
}

// ─── Channel Video Cache ──────────────────────────────────────────────────────
// Stale-while-revalidate: pages read the cache on mount for instant display, then write fresh data back after the
// network fetch completes.

function cacheId(channelId: string): string { return `channelcache-${channelId}` }

export async function getCachedChannelVideos(channelId: string): Promise<CachedVideo[] | null> {
  try {
    return (await cache().get<ChannelVideoCache>(cacheId(channelId))).videos
  } catch {
    return null
  }
}

export async function setCachedChannelVideos(channelId: string, videos: CachedVideo[]): Promise<void> {
  await cache().put<ChannelVideoCache>({ _id: cacheId(channelId), type: 'channelcache', channelId, videos, fetchedAt: new Date().toISOString() })
}

export async function getAllCachedChannelVideos(): Promise<Map<string, CachedVideo[]>> {
  const result = await cache().allDocs<ChannelVideoCache>({ include_docs: true, startkey: 'channelcache-', endkey: 'channelcache-￿' })
  const map = new Map<string, CachedVideo[]>()
  for (const row of result.rows) {
    if (row.doc) map.set(row.doc.channelId, row.doc.videos)
  }
  return map
}

/** How long a channel's cached video list is considered fresh. */
export const CHANNEL_CACHE_TTL_MS = 30 * 60 * 1000

/**
 * Returns the channel ids whose cache is missing or older than the TTL.
 *
 * Refreshing a channel costs an API call plus its thumbnails, so refetching all
 * of them on every visit made the feed slow to open. Only stale channels are
 * refreshed; the rest render straight from the cache.
 */
export async function getStaleChannelIds(channelIds: string[], ttlMs: number = CHANNEL_CACHE_TTL_MS): Promise<Set<string>> {
  const result = await cache().allDocs<ChannelVideoCache>({ include_docs: true, startkey: 'channelcache-', endkey: 'channelcache-￿' })
  const freshCutoff = Date.now() - ttlMs
  const fresh = new Set<string>()
  for (const row of result.rows) {
    const doc = row.doc
    if (!doc?.fetchedAt) continue
    const fetchedAt = Date.parse(doc.fetchedAt)
    // An unparseable or future timestamp is treated as stale rather than trusted.
    if (Number.isFinite(fetchedAt) && fetchedAt >= freshCutoff && fetchedAt <= Date.now()) fresh.add(doc.channelId)
  }
  return new Set(channelIds.filter(id => !fresh.has(id)))
}
