// What X-Stream shows around its pages: the subscribed channels under the sidebar's rows, and the search in the top bar,
// which opens a pasted video or channel link, searches for anything else and offers past searches.

import { useEffect } from 'react'
import type { AppChrome } from '@x-tech-laboratories/x-app/app/web/app_page'
import { SearchBox } from '@x-tech-laboratories/x-app/web/react/controls'
import { Avatar } from '@x-tech-laboratories/x-app/web/react/media'
import { use_resource } from '@x-tech-laboratories/x-app/web/react/states'
import { link } from '@x-tech-laboratories/x-app/web/router'
import { parseVideoId, parseChannelUrl } from '../../utils/youtube'
import { getSearches, getSubscriptions, subscribe } from '../../db/index'
import { subscriptions_watch } from '../../db/watches'
import { downloadAvatar } from '../../utils/avatar'
import { getChannelInfoCached } from '../../services/metadata'
import { can_reach_youtube } from '../../utils/youtube_fetch'
import { use_active_group } from '../GroupChoice'
import type { Subscription } from '../../types'

// ============================================================================
// Sidebar
// ============================================================================

function Channels({ subscriptions }: { subscriptions: Subscription[] }) {
  if (subscriptions.length === 0) return null
  return (
    <div className="sidebar-subs" role="group" aria-labelledby="sidebar-subs-label">
      <p className="sidebar-subs-label" id="sidebar-subs-label">Channels</p>
      {subscriptions.map(subscription => (
        <a key={subscription.channelId} href={link(['channel', subscription.channelId])} className="sidebar-sub">
          <Avatar src={subscription.avatar} name={subscription.channelName} size="small" />
          <span className="sidebar-sub-name">{subscription.channelName}</span>
        </a>
      ))}
    </div>
  )
}

// ============================================================================
// Search
// ============================================================================

function go(parts: string[]): void {
  location.hash = link(parts)
}

// A pasted or typed video or channel link opens it; anything else searches. Past searches starting with what's typed
// list under the field.
export function TopbarSearch() {
  function submit(input: string) {
    const trimmed = input.trim()
    if (!trimmed) return
    const videoId = parseVideoId(trimmed)
    const channelId = videoId ? null : parseChannelUrl(trimmed)
    if (videoId) go(['watch', videoId])
    else if (channelId) go(['channel', channelId])
    else go(['search', trimmed])
  }

  // A pasted link is opened whole instead of landing in the box.
  function paste(text: string): boolean {
    if (!parseVideoId(text) && !parseChannelUrl(text)) return false
    submit(text)
    return true
  }

  return <SearchBox label="Search or paste a YouTube URL…" value="" on_submit={submit} on_paste={paste} submit_label="Search" clear_on_submit suggestions={text => getSearches(8, text)} />
}

// ============================================================================
// Chrome
// ============================================================================

// Refreshes each subscription's avatar once a start, one at a time with a pause between.
function use_avatar_refresh(): void {
  useEffect(() => {
    if (!can_reach_youtube()) return
    let cancelled = false
    ;(async () => {
      const list = await getSubscriptions()
      for (let i = 0; i < list.length && !cancelled; i++) {
        if (i > 0) await new Promise<void>(r => setTimeout(r, 800))
        if (cancelled) break
        const sub = list[i]!
        try {
          const info = await getChannelInfoCached(sub.channelId)
          if (info.avatar && !cancelled) {
            const blob = await downloadAvatar(info.avatar)
            if (blob && !cancelled && blob !== sub.avatar) await subscribe(sub.channelId, sub.channelName, blob)
          }
        } catch { /* skip unreachable channels */ }
      }
    })()
    return () => { cancelled = true }
  }, [])
}

export function use_chrome(): AppChrome {
  const subscriptions = use_resource(getSubscriptions, [], { watch: subscriptions_watch })
  const group = use_active_group()
  use_avatar_refresh()
  return { sidebar: <Channels subscriptions={(subscriptions.data ?? []).filter(sub => group.shows(sub.channelId))} />, tools: <TopbarSearch /> }
}
