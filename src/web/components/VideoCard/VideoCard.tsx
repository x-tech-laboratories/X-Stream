import { format_clock } from '@x-tech-laboratories/x-app/durations'
import { MediaTile } from '@x-tech-laboratories/x-app/web/react/media'
import { MenuButton } from '@x-tech-laboratories/x-app/web/react/menu_button'
import { ProgressBar } from '@x-tech-laboratories/x-app/web/react/progress'
import type { MenuItem } from '@x-tech-laboratories/x-app/web/react/menus'
import { Age } from '@x-tech-laboratories/x-app/web/react/time'
import { toast } from '@x-tech-laboratories/x-app/web/react/toasts'
import { recordWatch } from '../../db/index'
import { formatViews } from '../../utils/format'
import { openInBrowser } from '../../utils/youtube_fetch'
import { pick_playlists_for } from '../../utils/playlist_picker'

interface VideoCardProps {
  videoId: string
  title: string
  thumbnail?: string
  duration?: number
  channelId?: string
  channelName?: string
  dimmed?: boolean
  // Replaces the views and upload date line.
  meta?: React.ReactNode
  viewCount?: number
  publishedAt?: string
  // Already written by YouTube, such as "1.4M views" and "2 weeks ago".
  viewCountText?: string
  publishedText?: string
  // Seconds into the video where it was left, shown as a bar under the lines.
  progress?: number
  onRemove?: () => void
  removeLabel?: string
  // Called once the video is marked watched, so lists can refresh.
  onMarkWatched?: () => void
}

export function watch_url(video_id: string): string {
  return `https://www.youtube.com/watch?v=${video_id}`
}

// Copies the text and says so, or says the copy failed.
export function copy_text(text: string, done_message: string): void {
  navigator.clipboard.writeText(text).then(() => toast(done_message), () => toast('Could not copy the link.'))
}

// A video's length over its thumbnail, or nothing for a live or unknown one.
export function video_length(seconds?: number): string | undefined {
  return seconds ? format_clock(seconds * 1000) : undefined
}

// A video's menu: mark it watched, open it in YouTube, copy its link and add it to a playlist.
export function video_menu_items(video: MenuVideo, onMarkWatched?: () => void): MenuItem[] {
  const { videoId, title, channelId, channelName, thumbnail, duration, viewCountText, publishedText } = video
  return [
    {
      label: 'Mark as watched',
      run: () => {
        recordWatch(videoId, title, channelId ?? '', channelName ?? '', thumbnail ?? '', duration ?? 0)
          .then(() => { toast('Marked as watched.'); onMarkWatched?.() })
          .catch(() => toast('Could not mark it as watched.'))
      },
    },
    { label: 'Open in YouTube', run: () => void openInBrowser(watch_url(videoId)) },
    { label: 'Copy link', run: () => copy_text(watch_url(videoId), 'Link copied.') },
    {
      label: 'Add to playlist',
      run: () => pick_playlists_for({
        videoId, title,
        channelId: channelId ?? '',
        channelName: channelName ?? '',
        thumbnail: thumbnail ?? '',
        duration: duration ?? 0,
        viewCountText, publishedText,
      }),
    },
  ]
}

export interface MenuVideo {
  videoId: string
  title: string
  channelId?: string
  channelName?: string
  thumbnail?: string
  duration?: number
  viewCountText?: string
  publishedText?: string
}

export default function VideoCard({
  videoId, title, thumbnail, duration,
  channelId, channelName,
  dimmed, meta, viewCount, publishedAt, viewCountText, publishedText, progress,
  onRemove, removeLabel, onMarkWatched,
}: VideoCardProps) {
  const views = viewCountText ?? (viewCount !== undefined ? formatViews(viewCount) : undefined)
  const uploaded = publishedText ?? (publishedAt ? <Age epoch={Date.parse(publishedAt) / 1000} /> : undefined)

  const menu_items = () => video_menu_items({ videoId, title, channelId, channelName, thumbnail, duration, viewCountText, publishedText }, onMarkWatched)

  return (
    <MediaTile
      title={title}
      href={`#/watch/${videoId}`}
      image={thumbnail}
      corner={video_length(duration)}
      dimmed={dimmed}
      lines={[
        channelId && channelName && <a href={`#/channel/${encodeURIComponent(channelId)}`}>{channelName}</a>,
        meta ?? ((views || uploaded) && <>{views}{views && uploaded && ' · '}{uploaded}</>),
        progress !== undefined && progress > 0 && duration
          ? <ProgressBar value={Math.min(progress, duration)} max={duration} label={`Watched ${video_length(Math.round(progress))} of ${video_length(duration)}`} />
          : null,
      ]}
      actions={<>
        <MenuButton label={`Options for ${title}`} items={menu_items} />
        {onRemove && <button type="button" className="icon" onClick={onRemove} aria-label={removeLabel} title="Remove">✕</button>}
      </>}
    />
  )
}
