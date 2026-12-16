import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { compact_count } from '@x-tech-laboratories/x-app/web/format'
import { Chips, SplitBadge } from '@x-tech-laboratories/x-app/web/react/badges'
import { PageHeading, Section } from '@x-tech-laboratories/x-app/web/react/layout'
import { Avatar } from '@x-tech-laboratories/x-app/web/react/media'
import { MenuButton } from '@x-tech-laboratories/x-app/web/react/menu_button'
import { Loaded, use_resource } from '@x-tech-laboratories/x-app/web/react/states'
import { pluginManager } from '../../plugins/manager'
import type { VideoInfo } from '../../plugins/types'
import { getSettings, isSubscribed, subscribe, unsubscribe, recordWatch, saveWatchProgress } from '../../db/index'
import { downloadAvatar, thumbnailUrl } from '../../utils/avatar'
import SabrPlayer from '../../components/SabrPlayer'
import Comments from '../../components/Comments'
import { copy_text, watch_url } from '../../utils/video'
import { openInBrowser } from '../../utils/youtube_fetch'
import { pick_playlists_for } from '../../utils/playlist_picker'
import { progress_saver, resume_point } from '../../services/resume'
import './Watch.css'

interface LoadedVideo {
  info: VideoInfo
  // Seconds to start at, and whether to keep the playhead; both off while resuming is turned off.
  start_at: number
  resume: boolean
}

// Loads the video and records it in the history, which gives back where it was left.
async function load_video(videoId: string): Promise<LoadedVideo> {
  const [info, settings] = await Promise.all([pluginManager.getActive().getVideoInfo(videoId), getSettings().catch(() => null)])
  const resume = settings?.resumePlayback ?? true
  // The thumbnail is kept as a link, fetched only when its History entry scrolls into view.
  const progress = await recordWatch(
    info.videoId, info.title, info.channelId, info.channelName,
    thumbnailUrl(info.thumbnail, info.videoId), info.duration,
  ).catch(() => 0)
  return { info, resume, start_at: resume ? resume_point(progress, info.duration) : 0 }
}

export default function Watch({ videoId }: { videoId: string }) {
  const video = use_resource(() => load_video(videoId), [videoId])

  return (
    <div className="watch-page">
      <Loaded resource={video} lines={6}>
        {loaded => <WatchView {...loaded} />}
      </Loaded>
    </div>
  )
}

function WatchView({ info, start_at, resume }: LoadedVideo) {
  const [subscribed, setSubscribed] = useState(false)
  const [descriptionOpen, setDescriptionOpen] = useState(false)
  const save_progress = useMemo(
    () => (resume ? progress_saver(seconds => void saveWatchProgress(info.videoId, seconds).catch(() => {})) : undefined),
    [info.videoId, resume],
  )
  // Set by the player, so "Copy link at current time" can read the playhead.
  const getCurrentTime = useRef<() => number>(() => 0)
  const handlePlayerReady = useCallback((read_time: () => number) => {
    getCurrentTime.current = read_time
  }, [])

  useEffect(() => {
    isSubscribed(info.channelId).then(setSubscribed).catch(() => {})
  }, [info.channelId])

  async function toggleSubscribe() {
    const { channelId, channelName } = info
    if (subscribed) {
      await unsubscribe(channelId)
      setSubscribed(false)
      return
    }
    await subscribe(channelId, channelName)
    setSubscribed(true)
    // Fetches the avatar in the background and stores it with the subscription.
    pluginManager.getActive()
      .getChannelInfo(channelId)
      .then(async channel => {
        if (!channel.avatar) return
        const blob = await downloadAvatar(channel.avatar)
        if (blob) await subscribe(channelId, channelName, blob)
      })
      .catch(() => {})
  }

  const facts: [string, string | undefined][] = [
    ['Views', info.viewCount !== undefined ? info.viewCount.toLocaleString() : undefined],
    ['Likes', info.likeCount !== undefined ? compact_count(info.likeCount) : undefined],
    ['Published', info.publishedRelative && info.publishedText !== info.publishedRelative ? `${info.publishedText} (${info.publishedRelative})` : info.publishedText],
  ]

  return (
    <>
      <SabrPlayer videoId={info.videoId} title={info.title} onReady={handlePlayerReady} startAt={start_at} onProgress={save_progress} />
      <PageHeading
        title={info.title}
        subtitle={<Chips inline>{facts.filter(([, value]) => value).map(([label, value]) => <SplitBadge key={label} label={label}>{value}</SplitBadge>)}</Chips>}
        actions={<>
          <button
            type="button"
            onClick={() => pick_playlists_for({
              videoId: info.videoId,
              title: info.title,
              channelId: info.channelId,
              channelName: info.channelName,
              thumbnail: info.thumbnail,
              duration: info.duration,
            })}
          >
            Add to playlist
          </button>
          <MenuButton
            label="Video options"
            items={() => [
              { label: 'Open in YouTube', run: () => void openInBrowser(watch_url(info.videoId)) },
              { label: 'Copy link', run: () => copy_text(watch_url(info.videoId), 'Link copied.') },
              {
                label: 'Copy link at current time',
                run: () => copy_text(`${watch_url(info.videoId)}&t=${Math.floor(getCurrentTime.current())}`, 'Link copied.'),
              },
              { label: 'Open channel in YouTube', run: () => void openInBrowser(`https://www.youtube.com/channel/${info.channelId}`) },
            ]}
          />
        </>}
      />
      <PageHeading
        level={3}
        icon={<Avatar src={info.channelAvatar} name={info.channelName} />}
        title={<a href={`#/channel/${encodeURIComponent(info.channelId)}`}>{info.channelName}</a>}
        actions={
          <button type="button" className={subscribed ? undefined : 'accent solid'} onClick={toggleSubscribe}>
            {subscribed ? 'Subscribed' : 'Subscribe'}
          </button>
        }
      />
      {info.description && (
        <Section title="Description" level={4} fold={{ open: descriptionOpen, on_toggle: () => setDescriptionOpen(open => !open) }}>
          <p className="description">{info.description}</p>
        </Section>
      )}

      <Comments videoId={info.videoId} />
    </>
  )
}
