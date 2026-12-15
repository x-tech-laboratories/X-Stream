import { useEffect, useMemo, useState } from 'react'
import { MenuButton } from '@x-tech-laboratories/x-app/web/react/menu_button'
import { use_pref } from '@x-tech-laboratories/x-app/web/react/prefs'
import { Empty, Loaded, use_resource } from '@x-tech-laboratories/x-app/web/react/states'
import { DataTable, picture_column, type TableColumn, type TableView } from '@x-tech-laboratories/x-app/web/react/table'
import { Age } from '@x-tech-laboratories/x-app/web/react/time'
import { getSubscriptions, getWatchCounts, unsubscribe } from '../../db/index'
import { history_watch } from '../../db/watches'
import { getChannelInfoCached } from '../../services/metadata'
import PageLayout from '../../components/PageLayout'
import GroupChoice, { use_active_group } from '../../components/GroupChoice'
import type { Subscription } from '../../types'

async function load_channels() {
  const [subscriptions, watch_counts] = await Promise.all([getSubscriptions(), getWatchCounts()])
  return { subscriptions, watch_counts }
}

const BATCH_SIZE = 3

// YouTube's "1,234 videos" or "1.2K videos" as a number, or undefined when it gives none.
export function video_total(text: string | undefined): number | undefined {
  const found = text?.match(/([\d.,]+)\s*([KM])?/i)
  if (!found) return undefined
  const scale = { K: 1e3, M: 1e6 }[found[2]?.toUpperCase() as 'K' | 'M'] ?? 1
  return Math.round(Number(found[1].replace(/,/g, '')) * scale)
}

export type WatchStatus = 'Unwatched' | 'Watched some' | 'All watched'

// A channel is all watched once the user watched as many of its videos as YouTube says it has.
export function watch_status(watched: number, total: number | undefined): WatchStatus {
  if (watched === 0) return 'Unwatched'
  return total !== undefined && watched >= total ? 'All watched' : 'Watched some'
}

// Each channel's video count from its cached details, read only for channels with a watched video, a few at a time.
function use_video_totals(channel_ids: string[]): Map<string, number> {
  const [totals, setTotals] = useState<Map<string, number>>(new Map())
  const key = channel_ids.join('\n')
  useEffect(() => {
    let cancelled = false
    ;(async () => {
      for (let i = 0; i < channel_ids.length && !cancelled; i += BATCH_SIZE) {
        await Promise.allSettled(channel_ids.slice(i, i + BATCH_SIZE).map(async id => {
          const total = video_total((await getChannelInfoCached(id)).videoCountText)
          if (total !== undefined && !cancelled) setTotals(before => new Map(before).set(id, total))
        }))
      }
    })()
    return () => { cancelled = true }
  }, [key])
  return totals
}

const channel_link = (sub: Subscription) => `#/channel/${encodeURIComponent(sub.channelId)}`

const is_view = (value: unknown): value is TableView => value === 'grid' || value === 'table'

// The subscribed channels, narrowed to the chosen group, with how much of each the user has watched.
export default function Channels() {
  const channels = use_resource(load_channels, [], { watch: history_watch })
  const [unsubscribed, setUnsubscribed] = useState<Set<string>>(new Set())
  const [view, setView] = use_pref<TableView>('x-stream-channels-view', 'grid', is_view)
  const group = use_active_group()

  const subs = (channels.data?.subscriptions ?? []).filter(sub => !unsubscribed.has(sub.channelId))
  const counts = channels.data?.watch_counts ?? new Map<string, number>()
  const totals = use_video_totals(subs.map(sub => sub.channelId).filter(id => (counts.get(id) ?? 0) > 0))
  const watched = (sub: Subscription) => counts.get(sub.channelId) ?? 0
  const status = (sub: Subscription) => watch_status(watched(sub), totals.get(sub.channelId))
  const status_title = (sub: Subscription) => {
    const total = totals.get(sub.channelId)
    return total === undefined ? `${watched(sub)} watched` : `${watched(sub)} of ${total} watched`
  }

  async function drop(sub: Subscription) {
    await unsubscribe(sub.channelId)
    setUnsubscribed(before => new Set(before).add(sub.channelId))
  }

  const group_names = (sub: Subscription) =>
    group.groups.filter(each => each.channel_ids.includes(sub.channelId)).map(each => each.name).join(', ')

  const columns: TableColumn<Subscription>[] = [
    picture_column<Subscription>({ label: 'Avatar', src: sub => sub.avatar, shape: 'avatar', name: sub => sub.channelName }),
    { label: 'Name', cell: sub => sub.channelName, text: sub => sub.channelName, sort: sub => sub.channelName.toLowerCase() },
    { label: 'Groups', cell: group_names, text: group_names },
    { label: 'Watched', cell: sub => <span title={status_title(sub)}>{status(sub)}</span>, text: status, sort: sub => ['Unwatched', 'Watched some', 'All watched'].indexOf(status(sub)) },
    { label: 'Subscribed', cell: sub => <Age epoch={Date.parse(sub.subscribedAt) / 1000} />, text: () => '', sort: sub => sub.subscribedAt, tile: false },
  ]

  const actions = (sub: Subscription) => (
    <MenuButton label={`Actions for ${sub.channelName}`} items={[{ label: 'Unsubscribe', run: () => void drop(sub), danger: true }]} />
  )

  const grid = useMemo(() => ({
    href: channel_link,
    actions,
    view,
    on_view_change: setView,
  }), [view, setView, actions])

  const visible = subs.filter(sub => group.shows(sub.channelId))

  return (
    <PageLayout title="Channels">
      <Loaded resource={channels} lines={4}>
        {() => subs.length === 0
          ? <Empty title="You haven't subscribed to any channels yet." hint="Subscribe from a video's watch page or channel page." />
          : (
            <>
              <DataTable
                caption="Channels"
                columns={columns}
                rows={visible}
                row_key={sub => sub.channelId}
                search
                tools={<><GroupChoice group={group} /><a className="button" href="#/groups">Channel groups</a></>}
                grid={grid}
                row_actions={actions}
                on_row_click={sub => { location.hash = channel_link(sub) }}
              />
              {visible.length === 0 && (
                <Empty title="No channels in this group." hint="Add a channel to a group from the channel's page." />
              )}
            </>
          )}
      </Loaded>
    </PageLayout>
  )
}
