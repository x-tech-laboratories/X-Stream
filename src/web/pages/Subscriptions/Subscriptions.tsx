import { useEffect, useMemo, useState } from 'react'
import { MenuButton } from '@x-tech-laboratories/x-app/web/react/menu_button'
import { use_pref } from '@x-tech-laboratories/x-app/web/react/prefs'
import { ProgressBar } from '@x-tech-laboratories/x-app/web/react/progress'
import { Empty, Skeleton, use_resource } from '@x-tech-laboratories/x-app/web/react/states'
import { DataTable, type TableColumn, type TableView } from '@x-tech-laboratories/x-app/web/react/table'
import { getSubscriptions, getSettings, getHistory, getAllCachedChannelVideos, getStaleChannelIds } from '../../db/index'
import { history_watch } from '../../db/watches'
import { refreshChannelVideos } from '../../services/videoCache'
import PageLayout from '../../components/PageLayout'
import { video_length, video_menu_items } from '../../components/VideoCard/VideoCard'
import { video_status, video_statuses } from '../../utils/video_status'
import GroupChoice, { use_active_group } from '../../components/GroupChoice'
import type { Subscription } from '../../types'
import type { SearchResult } from '../../plugins/types'

type Section =
  | { channel: Subscription; status: 'loading' }
  | { channel: Subscription; status: 'done'; videos: SearchResult[] }
  | { channel: Subscription; status: 'error' }

// A feed video with its channel, as a row.
type FeedVideo = SearchResult & { channel: Subscription }

const is_view = (value: unknown): value is TableView => value === 'grid' || value === 'table'
const is_group = (value: unknown): value is string | null => value === null || typeof value === 'string'

const unit_seconds: Record<string, number> = { second: 1, minute: 60, hour: 3600, day: 86400, week: 604800, month: 2629800, year: 31557600 }

// How long ago a video came out, in seconds: from its date, or roughly from YouTube's "3 weeks ago"; unknown is Infinity.
export function age_seconds(video: { publishedAt?: string; publishedText?: string }, now = Date.now()): number {
  if (video.publishedAt) return (now - Date.parse(video.publishedAt)) / 1000
  const found = video.publishedText?.match(/(\d+)\s+(second|minute|hour|day|week|month|year)s?\s+ago/i)
  return found ? Number(found[1]) * unit_seconds[found[2].toLowerCase()] : Infinity
}

// Newest first; a video with no date goes last.
const by_date = (a: FeedVideo, b: FeedVideo) => age_seconds(a) - age_seconds(b) || 0

const VIDEOS_PER_CHANNEL = 8
const BATCH_SIZE = 3

// Where each watched video was left, and how watched videos show.
async function load_watched() {
  const [settings, history] = await Promise.all([getSettings(), getHistory()])
  return { style: settings.watchedVideoStyle ?? 'normal', progress: new Map(history.map(entry => [entry.videoId, entry.progress])) }
}

export default function Subscriptions() {
  const [sections, setSections] = useState<Section[]>([])
  const [initialising, setInitialising] = useState(true)
  const watched = use_resource(load_watched, [], { watch: history_watch })
  const [view, setView] = use_pref<TableView>('x-stream-feed-view', 'grid', is_view)
  const [groupBy, setGroupBy] = use_pref<string | null>('x-stream-feed-group', 'channel', is_group)
  const progress = watched.data?.progress ?? new Map<string, number>()
  const style = watched.data?.style ?? 'normal'
  const group = use_active_group()

  useEffect(() => {
    let cancelled = false
    ;(async () => {
      const [subs, allCaches] = await Promise.all([getSubscriptions(), getAllCachedChannelVideos()])
      if (cancelled) return
      if (!subs.length) { setInitialising(false); return }

      setSections(subs.map(channel => {
        const cached = allCaches.get(channel.channelId)
        return cached
          ? { channel, status: 'done' as const, videos: cached as SearchResult[] }
          : { channel, status: 'loading' as const }
      }))
      setInitialising(false)

      // Refresh only channels whose cache has expired. Without this every visit
      // refetched all subscriptions, which dominated the page's load time.
      const staleIds = await getStaleChannelIds(subs.map(s => s.channelId))
      if (cancelled) return
      const toRefresh = subs.filter(s => staleIds.has(s.channelId))

      for (let i = 0; i < toRefresh.length; i += BATCH_SIZE) {
        if (cancelled) break
        const batch = toRefresh.slice(i, i + BATCH_SIZE)
        await Promise.allSettled(batch.map(async sub => {
          try {
            await refreshChannelVideos(
              sub.channelId,
              fresh => {
                if (!cancelled) setSections(prev => prev.map(s =>
                  s.channel.channelId === sub.channelId
                    ? { channel: sub, status: 'done', videos: fresh as SearchResult[] }
                    : s
                ))
              },
              VIDEOS_PER_CHANNEL,
            )
          } catch {
            if (!cancelled) setSections(prev => prev.map(s =>
              s.channel.channelId === sub.channelId ? { channel: sub, status: 'error' } : s
            ))
          }
        }))
      }
    })()
    return () => { cancelled = true }
  }, [])

  const status = (video: FeedVideo) => video_status(progress.has(video.videoId), progress.get(video.videoId), video.duration)

  const columns = useMemo((): TableColumn<FeedVideo>[] => [
    { label: 'Title', cell: video => video.title, text: video => video.title, sort: video => video.title.toLowerCase() },
    { label: 'Channel', id: 'channel', cell: video => <a href={`#/channel/${encodeURIComponent(video.channel.channelId)}`}>{video.channel.channelName}</a>, text: video => video.channel.channelName, sort: video => video.channel.channelName.toLowerCase() },
    { label: 'Published', id: 'published', cell: video => video.publishedText ?? '', text: video => video.publishedText ?? '', sort: video => -age_seconds(video), groupable: false },
    { label: 'Views', cell: video => video.viewCountText ?? '', text: video => video.viewCountText ?? '', groupable: false },
    { label: 'Status', cell: status, text: status, sort: video => video_statuses.indexOf(status(video)) },
    { label: 'Length', cell: video => video_length(video.duration) ?? '', text: () => '', sort: video => video.duration, tile: false },
  ], [progress])

  const grid = useMemo(() => ({
    image: (video: FeedVideo) => video.thumbnail,
    href: (video: FeedVideo) => `#/watch/${video.videoId}`,
    corner: (video: FeedVideo) => video_length(video.duration),
    dimmed: (video: FeedVideo) => style === 'dim' && status(video) !== 'Unwatched',
    below: (video: FeedVideo) => status(video) === 'In progress'
      ? <ProgressBar value={Math.min(progress.get(video.videoId) ?? 0, video.duration)} max={video.duration} label={`Watched ${video_length(Math.round(progress.get(video.videoId) ?? 0))} of ${video_length(video.duration)}`} />
      : null,
    actions: (video: FeedVideo) => <MenuButton label={`Options for ${video.title}`} items={() => video_menu_items(video)} />,
    view,
    on_view_change: setView,
  }), [view, setView, progress, style])

  if (initialising) return <Skeleton lines={4} />

  if (!sections.length) return (
    <Empty title="You haven't subscribed to any channels yet." hint="Subscribe from a video's watch page or channel page." />
  )

  const shownSections = sections.filter(s => group.shows(s.channel.channelId))
  const loadingCount = shownSections.filter(s => s.status === 'loading').length
  const failedCount = shownSections.filter(s => s.status === 'error').length
  const videos = shownSections
    .flatMap(s => (s.status === 'done' ? s.videos.map(v => ({ ...v, channel: s.channel })) : []))
    .filter(video => style !== 'hide' || status(video) === 'Unwatched')
    .sort(by_date)

  return (
    <PageLayout title="Subscriptions">
      {(loadingCount > 0 || failedCount > 0) && (
        <p className="muted" aria-live="polite">
          {loadingCount > 0 && `Loading ${loadingCount} of ${shownSections.length} channels… `}
          {failedCount > 0 && `${failedCount} channel${failedCount === 1 ? '' : 's'} could not be loaded.`}
        </p>
      )}
      <DataTable
        caption="Subscriptions"
        columns={columns}
        rows={videos}
        row_key={video => video.videoId}
        search
        lazy
        tools={<GroupChoice group={group} />}
        grid={grid}
        group_by={groupBy}
        on_group_by_change={setGroupBy}
        on_row_click={video => { location.hash = `#/watch/${video.videoId}` }}
      />
      {videos.length === 0 && loadingCount === 0 && <Empty title="No videos found." />}
    </PageLayout>
  )
}
