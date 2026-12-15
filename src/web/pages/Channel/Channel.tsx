import { useEffect, useMemo, useState } from 'react'
import { compact_count } from '@x-tech-laboratories/x-app/web/format'
import { Chip, Chips, SplitBadge } from '@x-tech-laboratories/x-app/web/react/badges'
import { Section, Tabs, type TabItem } from '@x-tech-laboratories/x-app/web/react/layout'
import { Avatar, MediaGrid, MediaTile } from '@x-tech-laboratories/x-app/web/react/media'
import { MenuButton } from '@x-tech-laboratories/x-app/web/react/menu_button'
import { use_pref } from '@x-tech-laboratories/x-app/web/react/prefs'
import { ProgressBar } from '@x-tech-laboratories/x-app/web/react/progress'
import { DataTable, picture_column, type TableColumn, type TableView } from '@x-tech-laboratories/x-app/web/react/table'
import { Empty, Loaded, Skeleton, use_resource } from '@x-tech-laboratories/x-app/web/react/states'
import { pluginManager } from '../../plugins/manager'
import type { ChannelInfo, SearchResult, ChannelPlaylist } from '../../plugins/types'
import { isSubscribed, subscribe, unsubscribe, getSettings, getHistory } from '../../db/index'
import { history_watch } from '../../db/watches'
import { downloadAvatar } from '../../utils/avatar'
import { getOrFetchChannelVideos } from '../../services/videoCache'
import { getChannelInfoCached } from '../../services/metadata'
import { isPlaylistSubscribed, subscribeToPlaylist, unsubscribeFromPlaylist } from '../../db/playlists'
import PageLayout from '../../components/PageLayout'
import { ChannelGroups } from '../../components/GroupChoice'
import { video_length, video_menu_items } from '../../components/VideoCard/VideoCard'
import { video_status, video_statuses } from '../../utils/video_status'
import { age_seconds, view_count } from '../../utils/age'
import ChannelCard from '../../components/ChannelCard'
import './Channel.css'

type Tab = 'videos' | 'playlists' | 'channels'


// ============================================================================
// Playlists
// ============================================================================

// A playlist on a channel page; subscribing stores a copy of its videos, so it fetches them first.
function ChannelPlaylistTile({ playlist, channelName, channelId }: { playlist: ChannelPlaylist; channelName: string; channelId: string }) {
  const [subscribed, setSubscribed] = useState<boolean | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    let cancelled = false
    isPlaylistSubscribed(playlist.playlistId)
      .then(value => { if (!cancelled) setSubscribed(value) })
      .catch(() => { if (!cancelled) setSubscribed(false) })
    return () => { cancelled = true }
  }, [playlist.playlistId])

  async function toggle() {
    if (subscribed === null || busy) return
    setBusy(true)
    try {
      if (subscribed) {
        await unsubscribeFromPlaylist(playlist.playlistId)
        setSubscribed(false)
        return
      }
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
      setSubscribed(true)
    } catch {
      // The button stays as it was rather than claiming success.
    } finally {
      setBusy(false)
    }
  }

  return (
    <MediaTile
      title={playlist.title}
      href={`#/playlist/yt/${playlist.playlistId}`}
      image={playlist.thumbnail}
      corner={playlist.videoCount !== undefined ? `${playlist.videoCount} videos` : undefined}
      actions={
        <button type="button" className={subscribed ? undefined : 'accent solid'} onClick={toggle} disabled={subscribed === null || busy} aria-label={`${subscribed ? 'Unsubscribe from' : 'Subscribe to'} ${playlist.title}`}>
          {busy ? '…' : subscribed ? 'Subscribed' : 'Subscribe'}
        </button>
      }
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

const is_view = (value: unknown): value is TableView => value === 'grid' || value === 'table'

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
                    <MediaGrid label="Playlists">
                      {found.map(playlist => <ChannelPlaylistTile key={playlist.playlistId} playlist={playlist} channelName={channel.name} channelId={channel.channelId} />)}
                    </MediaGrid>
                  )}
              </Loaded>
            )}

            {tab === 'channels' && (
              <Loaded resource={featured} lines={4}>
                {found => found.length === 0
                  ? <Empty title="This channel doesn't feature any others." />
                  : (
                    <div className="grid channel-grid" role="list" aria-label="Featured channels">
                      {found.map(other => <ChannelCard key={other.channelId} channelId={other.channelId} name={other.name} avatar={other.avatar} />)}
                    </div>
                  )}
              </Loaded>
            )}
          </PageLayout>
        )
      }}
    </Loaded>
  )
}
