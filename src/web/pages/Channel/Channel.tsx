import { useEffect, useMemo, useState } from 'react'
import { compact_count } from '@x-tech-laboratories/x-app/web/format'
import { Chip, Chips, SplitBadge } from '@x-tech-laboratories/x-app/web/react/badges'
import { Section, Tabs, type TabItem } from '@x-tech-laboratories/x-app/web/react/layout'
import { Avatar } from '@x-tech-laboratories/x-app/web/react/media'
import { MenuButton } from '@x-tech-laboratories/x-app/web/react/menu_button'
import { use_pref } from '@x-tech-laboratories/x-app/web/react/prefs'
import { ProgressBar } from '@x-tech-laboratories/x-app/web/react/progress'
import { DataTable, picture_column, type TableColumn, type TableView } from '@x-tech-laboratories/x-app/web/react/table'
import { Empty, Loaded, Skeleton, use_resource } from '@x-tech-laboratories/x-app/web/react/states'
import { pluginManager } from '../../plugins/manager'
import type { ChannelInfo, ChannelPlaylist, FeaturedChannel, SearchResult } from '../../plugins/types'
import { isSubscribed, subscribe, unsubscribe, getSettings, getHistory, getSubscriptions } from '../../db/index'
import { history_watch, playlists_watch, subscriptions_watch } from '../../db/watches'
import { downloadAvatar } from '../../utils/avatar'
import { getOrFetchChannelVideos } from '../../services/videoCache'
import { getChannelInfoCached } from '../../services/metadata'
import { getSubscribedPlaylists, subscribeToPlaylist, unsubscribeFromPlaylist } from '../../db/playlists'
import PageLayout from '../../components/PageLayout'
import { ChannelGroups } from '../../components/GroupChoice'
import { video_length, video_menu_items } from '../../utils/video'
import { video_status, video_statuses } from '../../utils/video_status'
import { age_seconds, view_count } from '../../utils/age'
import './Channel.css'

type Tab = 'videos' | 'playlists' | 'channels'

const is_view = (value: unknown): value is TableView => value === 'grid' || value === 'table'


// ============================================================================
// Playlists
// ============================================================================

// Subscribing to a playlist stores a copy of its videos, so it fetches them first.
async function subscribe_playlist(playlist: ChannelPlaylist, channelName: string, channelId: string) {
  const detail = await pluginManager.getActive().getPlaylist?.(playlist.playlistId)
  await subscribeToPlaylist({
    playlistId: playlist.playlistId,
    title: detail?.title || playlist.title,
    author: detail?.author || channelName,
    authorId: detail?.authorId || channelId,
    thumbnail: playlist.thumbnail,
    description: detail?.description,
    videos: (detail?.videos ?? []).map(v => ({
      videoId: v.videoId,
      title: v.title,
      channelId: v.channelId,
      channelName: v.channelName,
      thumbnail: v.thumbnail,
      duration: v.duration,
      viewCountText: v.viewCountText,
      publishedText: v.publishedText,
    })),
  })
}

const playlist_count = (playlist: ChannelPlaylist) => (playlist.videoCount !== undefined ? `${playlist.videoCount} videos` : '')
const playlist_link = (playlist: ChannelPlaylist) => `#/playlist/yt/${playlist.playlistId}`

// A channel's playlists as a table, each with Subscribe.
export function ChannelPlaylists({ playlists, channelName, channelId }: { playlists: ChannelPlaylist[]; channelName: string; channelId: string }) {
  const saved = use_resource(async () => new Set((await getSubscribedPlaylists()).map(each => each.playlistId)), [], { watch: playlists_watch })
  const [view, setView] = use_pref<TableView>('x-stream-channel-playlists-view', 'grid', is_view)
  const is_saved = (playlist: ChannelPlaylist) => saved.data?.has(playlist.playlistId) ?? false
  const columns: TableColumn<ChannelPlaylist>[] = [
    picture_column<ChannelPlaylist>({ label: 'Thumbnail', src: playlist => playlist.thumbnail, shape: 'thumbnail' }),
    { label: 'Title', cell: playlist => playlist.title, text: playlist => playlist.title, sort: playlist => playlist.title.toLowerCase() },
    { label: 'Videos', cell: playlist_count, text: playlist_count, sort: playlist => playlist.videoCount ?? 0, groupable: false, tile: false },
    { label: 'Subscribed', cell: playlist => (is_saved(playlist) ? 'Subscribed' : ''), text: playlist => (is_saved(playlist) ? 'Subscribed' : 'Not subscribed'), card_label: false },
  ]
  const actions = (playlist: ChannelPlaylist) => (
    <MenuButton label={`Options for ${playlist.title}`} items={() => [
      is_saved(playlist)
        ? { label: 'Unsubscribe', run: () => void unsubscribeFromPlaylist(playlist.playlistId) }
        : { label: 'Subscribe', run: () => void subscribe_playlist(playlist, channelName, channelId) },
    ]} />
  )
  return (
    <DataTable
      caption="Playlists"
      columns={columns}
      rows={playlists}
      row_key={playlist => playlist.playlistId}
      search
      grid={{ href: playlist_link, corner: playlist_count, actions, view, on_view_change: setView }}
      row_actions={actions}
      on_row_click={playlist => { location.hash = playlist_link(playlist) }}
    />
  )
}

const channel_link = (channel: FeaturedChannel) => `#/channel/${encodeURIComponent(channel.channelId)}`

// The channels a channel features, as a table, each with Subscribe.
export function FeaturedChannels({ channels }: { channels: FeaturedChannel[] }) {
  const followed = use_resource(async () => new Set((await getSubscriptions()).map(each => each.channelId)), [], { watch: subscriptions_watch })
  const [view, setView] = use_pref<TableView>('x-stream-featured-channels-view', 'grid', is_view)
  const is_followed = (channel: FeaturedChannel) => followed.data?.has(channel.channelId) ?? false
  const columns: TableColumn<FeaturedChannel>[] = [
    picture_column<FeaturedChannel>({ label: 'Avatar', src: channel => channel.avatar, shape: 'avatar', name: channel => channel.name }),
    { label: 'Name', cell: channel => channel.name, text: channel => channel.name, sort: channel => channel.name.toLowerCase() },
    { label: 'Subscribed', cell: channel => (is_followed(channel) ? 'Subscribed' : ''), text: channel => (is_followed(channel) ? 'Subscribed' : 'Not subscribed'), card_label: false },
  ]
  const actions = (channel: FeaturedChannel) => (
    <MenuButton label={`Options for ${channel.name}`} items={() => [
      is_followed(channel)
        ? { label: 'Unsubscribe', run: () => void unsubscribe(channel.channelId) }
        : { label: 'Subscribe', run: () => void subscribe(channel.channelId, channel.name, channel.avatar) },
    ]} />
  )
  return (
    <DataTable
      caption="Featured channels"
      columns={columns}
      rows={channels}
      row_key={channel => channel.channelId}
      search
      grid={{ href: channel_link, actions, view, on_view_change: setView }}
      row_actions={actions}
      on_row_click={channel => { location.hash = channel_link(channel) }}
    />
  )
}

// ============================================================================
// Details
// ============================================================================

// When the channel joined, its totals, where it is, and its tags.
// Subscribers, when it joined, its views, videos and country, as labelled badges under the channel's name.
function ChannelBadges({ info }: { info: ChannelInfo }) {
  const facts: [string, string | undefined][] = [
    ['Subscribers', info.subscriberCount !== undefined ? compact_count(info.subscriberCount) : undefined],
    ['Joined', info.joinedText?.replace(/^Joined\s+/i, '')],
    ['Views', info.totalViewsText?.replace(/\s*views$/i, '')],
    ['Videos', info.videoCountText?.replace(/\s*videos?$/i, '')],
    ['Country', info.country],
  ]
  return <Chips inline>{facts.filter(([, value]) => value).map(([label, value]) => <SplitBadge key={label} label={label}>{value}</SplitBadge>)}</Chips>
}

// The channel's tags, under its description.
function ChannelTags({ info }: { info: ChannelInfo }) {
  const tags = info.tags ?? []
  if (tags.length === 0) return null
  return <Chips>{tags.map(tag => <Chip key={tag}>{tag}</Chip>)}</Chips>
}

// ============================================================================
// Videos
// ============================================================================

interface VideoOptions {
  watched_style: 'normal' | 'dim' | 'hide'
  // Where each watched video was left.
  progress: Map<string, number>
}


// Every video of the channel, newest first, as tiles or a table that searches, sorts and filters them all.
function ChannelVideos({ channelId, options }: { channelId: string; options: VideoOptions }) {
  const { watched_style, progress } = options
  const [videos, setVideos] = useState<SearchResult[] | null>(null)
  const [view, setView] = use_pref<TableView>('x-stream-channel-view', 'grid', is_view)

  // Fetched following continuations until the channel has no more, shown as they come.
  useEffect(() => {
    let cancelled = false
    getOrFetchChannelVideos(channelId, fresh => {
      if (!cancelled) setVideos(fresh as SearchResult[])
    }, Infinity, 'Latest').then(cached => {
      if (cached && !cancelled) setVideos(cached as SearchResult[])
    }).catch(() => {})
    return () => { cancelled = true }
  }, [channelId])

  const status = (video: SearchResult) => video_status(progress.has(video.videoId), progress.get(video.videoId), video.duration)

  const columns = useMemo((): TableColumn<SearchResult>[] => [
    picture_column<SearchResult>({ label: 'Thumbnail', src: video => video.thumbnail, shape: 'thumbnail' }),
    { label: 'Title', cell: video => video.title, text: video => video.title, sort: video => video.title.toLowerCase() },
    { label: 'Published', cell: video => video.publishedText ?? '', text: video => video.publishedText ?? '', sort: video => -age_seconds(video), groupable: false },
    { label: 'Views', cell: video => video.viewCountText ?? '', text: video => video.viewCountText ?? '', sort: video => view_count(video), groupable: false },
    { label: 'Status', cell: status, text: status, sort: video => video_statuses.indexOf(status(video)) },
    { label: 'Length', cell: video => video_length(video.duration) ?? '', text: () => '', sort: video => video.duration, tile: false },
  ], [progress])

  const grid = useMemo(() => ({
    href: (video: SearchResult) => `#/watch/${video.videoId}`,
    corner: (video: SearchResult) => video_length(video.duration),
    dimmed: (video: SearchResult) => watched_style === 'dim' && status(video) !== 'Unwatched',
    below: (video: SearchResult) => status(video) === 'In progress'
      ? <ProgressBar value={Math.min(progress.get(video.videoId) ?? 0, video.duration)} max={video.duration} label={`Watched ${video_length(Math.round(progress.get(video.videoId) ?? 0))} of ${video_length(video.duration)}`} />
      : null,
    actions: (video: SearchResult) => <MenuButton label={`Options for ${video.title}`} items={() => video_menu_items(video)} />,
    view,
    on_view_change: setView,
  }), [view, setView, progress, watched_style])

  if (videos === null) return <Skeleton lines={4} />
  if (videos.length === 0) return <Empty title="No videos found." />
  const shown = watched_style === 'hide' ? videos.filter(video => status(video) === 'Unwatched') : videos
  return (
    <DataTable
      caption="Channel videos"
      columns={columns}
      rows={shown}
      row_key={video => video.videoId}
      search
      lazy
      grid={grid}
      on_row_click={video => { location.hash = `#/watch/${video.videoId}` }}
    />
  )
}

// ============================================================================
// Channel
// ============================================================================

export default function Channel({ channelId }: { channelId: string }) {
  return <ChannelView key={channelId} channelId={channelId} />
}

function ChannelView({ channelId }: { channelId: string }) {
  const [tab, setTab] = useState<Tab>('videos')
  const [subscribed, setSubscribed] = useState(false)
  const [playlistsOpened, setPlaylistsOpened] = useState(false)
  // The description stays folded under its heading until opened, so the videos sit near the top.
  const [aboutOpen, setAboutOpen] = useState(false)
  const watched = use_resource(async () => {
    const [settings, history] = await Promise.all([getSettings(), getHistory()])
    return { style: settings.watchedVideoStyle ?? 'normal', progress: new Map(history.map(entry => [entry.videoId, entry.progress])) }
  }, [], { watch: history_watch })
  const info = use_resource(async () => {
    const channel = await getChannelInfoCached(channelId)
    isSubscribed(channelId).then(async subbed => {
      setSubscribed(subbed)
      if (subbed && channel.avatar) {
        const blob = await downloadAvatar(channel.avatar)
        if (blob) subscribe(channel.channelId, channel.name, blob).catch(() => {})
      }
    }).catch(() => {})
    return channel
  }, [channelId])
  // Loaded the first time their tab opens, then kept.
  const playlists = use_resource(async () => {
    const plugin = pluginManager.getActive()
    return plugin.getChannelPlaylists ? plugin.getChannelPlaylists(channelId).catch(() => []) : []
  }, [channelId], { enabled: playlistsOpened })
  // Loaded straight away, since the only way to know whether to show its tab is to look.
  const featured = use_resource(async () => {
    const plugin = pluginManager.getActive()
    return plugin.getFeaturedChannels ? plugin.getFeaturedChannels(channelId).catch(() => []) : []
  }, [channelId])


  function chooseTab(next: Tab) {
    setTab(next)
    if (next === 'playlists') setPlaylistsOpened(true)
  }

  async function toggleSubscribe() {
    if (!info.data) return
    if (subscribed) {
      await unsubscribe(channelId)
      setSubscribed(false)
    } else {
      await subscribe(channelId, info.data.name, info.data.avatar)
      setSubscribed(true)
    }
  }

  return (
    <Loaded resource={info} lines={6}>
      {channel => {
        const tabs: TabItem<Tab>[] = [
          { id: 'videos', label: 'Videos' },
          ...(channel.hasPlaylists !== false ? [{ id: 'playlists' as const, label: 'Playlists' }] : []),
          ...((featured.data?.length ?? 0) > 0 ? [{ id: 'channels' as const, label: 'Channels' }] : []),
        ]
        return (
          <PageLayout
            className="channel-page"
            title={channel.name}
            subtitle={<ChannelBadges info={channel} />}
            icon={channel.avatar ? <Avatar src={channel.avatar} name={channel.name} size="large" /> : undefined}
            actions={<>
              {subscribed && <ChannelGroups channelId={channel.channelId} channelName={channel.name} />}
              <button type="button" className={subscribed ? undefined : 'accent solid'} onClick={toggleSubscribe}>
                {subscribed ? 'Subscribed' : 'Subscribe'}
              </button>
            </>}
            banner={channel.banner}
            extra={<>
              {channel.description && (
                <Section title="About" level={4} fold={{ open: aboutOpen, on_toggle: () => setAboutOpen(open => !open) }}>
                  <p className="channel-description">{channel.description}</p>
                </Section>
              )}
              <ChannelTags info={channel} />
            </>}
            tabs={
              <div className="tab-row">
                <Tabs<Tab> label="Channel" items={tabs} active={tab} on_select={chooseTab} />
              </div>
            }
          >
            {tab === 'videos' && (
              <ChannelVideos
                channelId={channelId}
                options={{ watched_style: watched.data?.style ?? 'normal', progress: watched.data?.progress ?? new Map() }}
              />
            )}

            {tab === 'playlists' && (
              <Loaded resource={playlists} lines={4}>
                {found => found.length === 0
                  ? <Empty title="No playlists found." />
                  : (
                    <ChannelPlaylists playlists={found} channelName={channel.name} channelId={channel.channelId} />
                  )}
              </Loaded>
            )}

            {tab === 'channels' && (
              <Loaded resource={featured} lines={4}>
                {found => found.length === 0
                  ? <Empty title="This channel doesn't feature any others." />
                  : (
                    <FeaturedChannels channels={found} />
                  )}
              </Loaded>
            )}
          </PageLayout>
        )
      }}
    </Loaded>
  )
}
