import { useEffect, useMemo, useState } from 'react'
import { Chip, Chips } from '@x-tech-laboratories/x-app/web/react/badges'
import { Tabs } from '@x-tech-laboratories/x-app/web/react/layout'
import { MenuButton } from '@x-tech-laboratories/x-app/web/react/menu_button'
import { use_pref } from '@x-tech-laboratories/x-app/web/react/prefs'
import { ProgressBar } from '@x-tech-laboratories/x-app/web/react/progress'
import { DataTable, picture_column, type TableColumn, type TableView } from '@x-tech-laboratories/x-app/web/react/table'
import { Empty, Loaded, use_resource } from '@x-tech-laboratories/x-app/web/react/states'
import { link } from '@x-tech-laboratories/x-app/web/router'
import { pluginManager } from '../../plugins/manager'
import { clearSearches, getHistory, getSettings, getSearches, recordSearch, removeSearch } from '../../db/index'
import { history_watch, searches_watch } from '../../db/watches'
import { formatViews } from '../../utils/format'
import PageLayout from '../../components/PageLayout'
import { video_length, video_menu_items } from '../../components/VideoCard/VideoCard'
import { video_status, video_statuses } from '../../utils/video_status'
import { age_seconds, view_count } from '../../utils/age'
import type { ChannelSearchResult, SearchResult } from '../../plugins/types'

type SearchTab = 'videos' | 'channels'

// Where each watched video was left, and how watched videos show.
async function load_watched() {
  const [settings, history] = await Promise.all([getSettings(), getHistory()])
  return { style: settings.watchedVideoStyle ?? 'normal', progress: new Map(history.map(entry => [entry.videoId, entry.progress])) }
}

// ============================================================================
// Results
// ============================================================================

const is_view = (value: unknown): value is TableView => value === 'grid' || value === 'table' || value === 'cards'

// YouTube writes the views itself; a raw count is formatted only when it does not.
const views = (result: SearchResult) => result.viewCountText ?? (result.viewCount !== undefined ? formatViews(result.viewCount) : '')

function VideoResults({ query }: { query: string }) {
  const results = use_resource(async () => pluginManager.getActive().search(query), [query])
  const watched = use_resource(load_watched, [], { watch: history_watch })
  const [view, setView] = use_pref<TableView>('x-stream-search-view', 'cards', is_view)
  const style = watched.data?.style ?? 'normal'
  const progress = watched.data?.progress ?? new Map<string, number>()
  const status = (result: SearchResult) => video_status(progress.has(result.videoId), progress.get(result.videoId), result.duration)

  const columns = useMemo((): TableColumn<SearchResult>[] => [
    picture_column<SearchResult>({ label: 'Thumbnail', src: result => result.thumbnail, shape: 'thumbnail' }),
    { label: 'Title', cell: result => result.title, text: result => result.title, sort: result => result.title.toLowerCase() },
    { label: 'Channel', id: 'channel', cell: result => <a href={`#/channel/${encodeURIComponent(result.channelId)}`}>{result.channelName}</a>, text: result => result.channelName, sort: result => result.channelName.toLowerCase() },
    { label: 'Views', cell: views, text: views, sort: result => view_count(result), groupable: false },
    { label: 'Published', cell: result => result.publishedText ?? '', text: result => result.publishedText ?? '', sort: result => -age_seconds(result), groupable: false },
    { label: 'Status', cell: status, text: status, sort: result => video_statuses.indexOf(status(result)) },
    { label: 'Length', cell: result => video_length(result.duration) ?? '', text: () => '', sort: result => result.duration, tile: false },
  ], [progress])

  const grid = useMemo(() => ({
    cards: true,
    href: (result: SearchResult) => `#/watch/${result.videoId}`,
    corner: (result: SearchResult) => video_length(result.duration),
    dimmed: (result: SearchResult) => style === 'dim' && status(result) !== 'Unwatched',
    below: (result: SearchResult) => status(result) === 'In progress'
      ? <ProgressBar value={Math.min(progress.get(result.videoId) ?? 0, result.duration)} max={result.duration} label={`Watched ${video_length(Math.round(progress.get(result.videoId) ?? 0))} of ${video_length(result.duration)}`} />
      : null,
    actions: (result: SearchResult) => <MenuButton label={`Options for ${result.title}`} items={() => video_menu_items(result)} />,
    view,
    on_view_change: setView,
  }), [view, setView, progress, style])

  return (
    <Loaded resource={results} lines={4}>
      {found => {
        const shown = style === 'hide' ? found.filter(result => status(result) === 'Unwatched') : found
        return shown.length === 0
          ? <Empty title={`No videos for "${query}".`} />
          : (
            <DataTable
              caption="Video results"
              columns={columns}
              rows={shown}
              row_key={result => result.videoId}
              search="Filter these results"
              grid={grid}
              on_row_click={result => { location.hash = `#/watch/${result.videoId}` }}
            />
          )
      }}
    </Loaded>
  )
}

const channel_columns: TableColumn<ChannelSearchResult>[] = [
  picture_column<ChannelSearchResult>({ label: 'Avatar', src: channel => channel.avatar, shape: 'avatar', name: channel => channel.name }),
  { label: 'Name', cell: channel => channel.name, text: channel => channel.name, sort: channel => channel.name.toLowerCase() },
  { label: 'Handle', cell: channel => channel.handle ?? '', text: channel => channel.handle ?? '' },
  { label: 'Subscribers', cell: channel => channel.subscriberCountText ?? '', text: channel => channel.subscriberCountText ?? '', sort: channel => view_count({ viewCountText: channel.subscriberCountText }), groupable: false },
]

// Channel results are a request of their own, so they load only when their tab is opened.
function ChannelResults({ query }: { query: string }) {
  const results = use_resource(async () => {
    const plugin = pluginManager.getActive()
    return plugin.searchChannels ? plugin.searchChannels(query) : []
  }, [query])
  const [view, setView] = use_pref<TableView>('x-stream-search-channels-view', 'grid', is_view)
  const grid = useMemo(() => ({
    href: (channel: ChannelSearchResult) => `#/channel/${encodeURIComponent(channel.channelId)}`,
    view,
    on_view_change: setView,
  }), [view, setView])

  return (
    <Loaded resource={results} lines={4}>
      {found => found.length === 0
        ? <Empty title={`No channels for "${query}".`} />
        : (
          <DataTable
            caption="Channel results"
            columns={channel_columns}
            rows={found}
            row_key={channel => channel.channelId}
            search="Filter these results"
            grid={grid}
            on_row_click={channel => { location.hash = `#/channel/${encodeURIComponent(channel.channelId)}` }}
          />
        )}
    </Loaded>
  )
}

// ============================================================================
// Recent searches
// ============================================================================

function RecentSearches() {
  const searches = use_resource(() => getSearches(), [], { watch: searches_watch })
  const empty = <Empty title="Nothing searched yet." hint="Enter a search term or paste a YouTube URL in the bar above." />

  return (
    <Loaded resource={searches} lines={2}>
      {found => found.length === 0 ? empty : (
        <PageLayout title="Recent searches" actions={<button type="button" onClick={() => void clearSearches()}>Clear</button>}>
          <Chips>
            {found.map(query => (
              <Chip key={query} on_remove={() => void removeSearch(query)} remove_label={`Forget ${query}`}>
                <a href={link(['search', query])}>{query}</a>
              </Chip>
            ))}
          </Chips>
        </PageLayout>
      )}
    </Loaded>
  )
}

// ============================================================================
// Search
// ============================================================================

export default function Search({ query }: { query: string }) {
  const [tab, setTab] = useState<SearchTab>('videos')

  useEffect(() => setTab('videos'), [query])
  useEffect(() => { if (query) recordSearch(query).catch(() => {}) }, [query])

  if (!query) return <RecentSearches />

  return (
    <PageLayout
      title={`Results for "${query}"`}
      tabs={<Tabs<SearchTab> label="Results" items={[{ id: 'videos', label: 'Videos' }, { id: 'channels', label: 'Channels' }]} active={tab} on_select={setTab} />}
    >
      {tab === 'videos' ? <VideoResults query={query} /> : <ChannelResults query={query} />}
    </PageLayout>
  )
}
