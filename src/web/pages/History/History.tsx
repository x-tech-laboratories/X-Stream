import { useMemo, useState } from 'react'
import { confirm_dialog } from '@x-tech-laboratories/x-app/web/react/dialog'
import { MenuButton } from '@x-tech-laboratories/x-app/web/react/menu_button'
import { use_pref } from '@x-tech-laboratories/x-app/web/react/prefs'
import { ProgressBar } from '@x-tech-laboratories/x-app/web/react/progress'
import { Empty, Loaded, use_resource } from '@x-tech-laboratories/x-app/web/react/states'
import { DataTable, picture_column, type TableColumn, type TableView } from '@x-tech-laboratories/x-app/web/react/table'
import { Age } from '@x-tech-laboratories/x-app/web/react/time'
import { getHistory, removeFromHistory, clearHistory } from '../../db/index'
import { history_watch } from '../../db/watches'
import PageLayout from '../../components/PageLayout'
import { video_length, video_menu_items } from '../../components/VideoCard/VideoCard'
import { thumbnailUrl } from '../../utils/avatar'
import { video_status, video_statuses } from '../../utils/video_status'
import type { WatchHistoryEntry } from '../../types'

const is_view = (value: unknown): value is TableView => value === 'grid' || value === 'table'

const status = (entry: WatchHistoryEntry) => video_status(true, entry.progress, entry.duration)

// How often a video was watched, shown only past once.
const times = (entry: WatchHistoryEntry) => (entry.watchCount > 1 ? `${entry.watchCount}×` : '')

const columns: TableColumn<WatchHistoryEntry>[] = [
  picture_column<WatchHistoryEntry>({ label: 'Thumbnail', src: entry => thumbnailUrl(entry.thumbnail, entry.videoId), shape: 'thumbnail' }),
  { label: 'Title', cell: entry => entry.title, text: entry => entry.title, sort: entry => entry.title.toLowerCase() },
  { label: 'Channel', id: 'channel', cell: entry => <a href={`#/channel/${encodeURIComponent(entry.channelId)}`}>{entry.channelName}</a>, text: entry => entry.channelName, sort: entry => entry.channelName.toLowerCase() },
  { label: 'Watched', id: 'watched', cell: entry => <Age epoch={Date.parse(entry.watchedAt) / 1000} />, text: entry => entry.watchedAt.slice(0, 10), sort: entry => entry.watchedAt },
  { label: 'Status', cell: status, text: status, sort: entry => video_statuses.indexOf(status(entry)) },
  { label: 'Times', cell: times, text: times, sort: entry => entry.watchCount },
  { label: 'Length', cell: entry => video_length(entry.duration) ?? '', text: () => '', sort: entry => entry.duration, tile: false },
]

// Every video watched, newest first, as tiles or a table, each removable and the whole list clearable after asking.
export default function History() {
  const history = use_resource(getHistory, [], { watch: history_watch })
  const [removed, setRemoved] = useState<Set<string>>(new Set())
  const [view, setView] = use_pref<TableView>('x-stream-history-view', 'grid', is_view)

  async function remove(entry: WatchHistoryEntry) {
    await removeFromHistory(entry.videoId)
    setRemoved(before => new Set(before).add(entry.videoId))
  }

  function clear_all() {
    confirm_dialog({
      title: 'Clear watch history',
      message: 'Remove every video from your watch history? This cannot be undone.',
      confirm_label: 'Clear history',
      danger: true,
      run: async () => {
        await clearHistory()
        await history.reload(true)
      },
    })
  }

  const grid = useMemo(() => ({
    href: (entry: WatchHistoryEntry) => `#/watch/${entry.videoId}`,
    corner: (entry: WatchHistoryEntry) => video_length(entry.duration),
    below: (entry: WatchHistoryEntry) => status(entry) === 'In progress'
      ? <ProgressBar value={Math.min(entry.progress, entry.duration)} max={entry.duration} label={`Watched ${video_length(Math.round(entry.progress))} of ${video_length(entry.duration)}`} />
      : null,
    actions: (entry: WatchHistoryEntry) => <MenuButton label={`Options for ${entry.title}`} items={() => [...video_menu_items(entry), { label: 'Remove from history', run: () => void remove(entry), danger: true, separator_before: true }]} />,
    view,
    on_view_change: setView,
  }), [view, setView])

  return (
    <PageLayout title="Watch History">
      <Loaded resource={history} lines={4}>
        {all => {
          const entries = all.filter(entry => !removed.has(entry.videoId))
          if (entries.length === 0) return <Empty title="No watch history yet." hint="Videos you watch will appear here." />
          return (
            <DataTable
              caption="Watch history"
              columns={columns}
              rows={entries}
              row_key={entry => entry.videoId}
              search
              lazy
              tools={<button type="button" className="danger" onClick={clear_all}>Clear all</button>}
              grid={grid}
              on_remove={entry => void remove(entry)}
              row_label={entry => entry.title}
              on_row_click={entry => { location.hash = `#/watch/${entry.videoId}` }}
            />
          )
        }}
      </Loaded>
    </PageLayout>
  )
}
