// What X-Stream shows around its pages: the subscribed channels under their groups in the sidebar, and the search in the top bar,
// which opens a pasted video or channel link, searches for anything else and offers past searches.

import { useEffect } from 'react'
import type { AppChrome } from '@x-tech-laboratories/x-app/app/web/app_page'
import { SearchBox } from '@x-tech-laboratories/x-app/web/react/controls'
import { TagSidebar } from '@x-tech-laboratories/x-app/web/react/tag_sidebar'
import { use_resource } from '@x-tech-laboratories/x-app/web/react/states'
import { link } from '@x-tech-laboratories/x-app/web/router'
import { parseVideoId, parseChannelUrl } from '../../utils/youtube'
import { getGroups, getSearches, getSubscriptions, setChannelGroups, subscribe } from '../../db/index'
import { groups_watch, subscriptions_watch } from '../../db/watches'
import { downloadAvatar } from '../../utils/avatar'
import { getChannelInfoCached } from '../../services/metadata'
import { can_reach_youtube } from '../../utils/youtube_fetch'
import type { Subscription } from '../../types'
import type { ChannelGroup } from '../../../shared/library/types'

// ============================================================================
// Sidebar
// ============================================================================

const UNGROUPED = 'ungrouped'

// A channel's row under one of its groups; a channel in two groups shows under both.
const row_id = (group_id: string, channel_id: string) => `${group_id}/${channel_id}`

// The subscribed channels under their groups, on X-App's TagSidebar: a group folds, a channel opens its page, and
// dragging a channel to another group moves it there.
function Channels({ subscriptions, groups }: { subscriptions: Subscription[]; groups: ChannelGroup[] }) {
  if (subscriptions.length === 0) return null
  const grouped = new Set(groups.flatMap(group => group.channel_ids))
  const by_id = new Map(subscriptions.map(sub => [sub.channelId, sub]))
  const sidebar_groups = [
    ...groups.map((group, position) => ({ id: group.id, name: group.name, position })),
    ...(subscriptions.some(sub => !grouped.has(sub.channelId)) ? [{ id: UNGROUPED, name: 'Other channels', position: groups.length }] : []),
  ]
  const tags = [
    ...groups.flatMap(group => group.channel_ids.filter(id => by_id.has(id)).map((id, position) => ({ id: row_id(group.id, id), group_id: group.id, parent_id: null, name: by_id.get(id)!.channelName, color: null, icon: null, picture: by_id.get(id)!.avatar ?? null, position }))),
    ...subscriptions.filter(sub => !grouped.has(sub.channelId)).map((sub, position) => ({ id: row_id(UNGROUPED, sub.channelId), group_id: UNGROUPED, parent_id: null, name: sub.channelName, color: null, icon: null, picture: sub.avatar ?? null, position })),
  ]
  const channel_of = (tag: { id: string }) => tag.id.slice(tag.id.indexOf('/') + 1)
  const groups_of = (channel_id: string) => groups.filter(group => group.channel_ids.includes(channel_id)).map(group => group.id)

  return (
    <TagSidebar
      groups={sidebar_groups}
      tags={tags}
      selected_ids={new Set()}
      collapsed_pref="x-stream-sidebar-groups"
      label="Channels"
      tree_label="Channels"
      new_group_label="New channel group"
      on_select_tag={tag => { location.hash = link(['channel', channel_of(tag)]) }}
      on_add_group={() => { location.hash = link(['groups']) }}
      on_edit_group={() => { location.hash = link(['groups']) }}
      on_delete_group={() => { location.hash = link(['groups']) }}
      on_move_group={() => {}}
      on_quick_add_tag={(spot, name) => {
        const sub = subscriptions.find(each => each.channelName.toLowerCase() === name.trim().toLowerCase())
        if (sub && spot.group_id !== UNGROUPED) void setChannelGroups(sub.channelId, [...new Set([...groups_of(sub.channelId), spot.group_id])])
      }}
      on_edit_tag={tag => { location.hash = link(['channel', channel_of(tag)]) }}
      on_delete_tag={tag => {
        if (tag.group_id !== UNGROUPED) void setChannelGroups(channel_of(tag), groups_of(channel_of(tag)).filter(id => id !== tag.group_id))
      }}
      on_move_tag={(tag, _parent, _position, group_id) => {
        const channel = channel_of(tag)
        const kept = groups_of(channel).filter(id => id !== tag.group_id)
        void setChannelGroups(channel, group_id === UNGROUPED ? kept : [...new Set([...kept, group_id])])
      }}
    />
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
  const groups = use_resource(getGroups, [], { watch: groups_watch })
  use_avatar_refresh()
  return { sidebar: <Channels subscriptions={subscriptions.data ?? []} groups={groups.data ?? []} />, tools: <TopbarSearch /> }
}
