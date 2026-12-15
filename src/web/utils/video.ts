// A video's link, length and menu, shared by every list of videos.

import { format_clock } from '@x-tech-laboratories/x-app/durations'
import type { MenuItem } from '@x-tech-laboratories/x-app/web/react/menus'
import { toast } from '@x-tech-laboratories/x-app/web/react/toasts'
import { recordWatch } from '../db/index'
import { openInBrowser } from './youtube_fetch'
import { pick_playlists_for } from './playlist_picker'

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
