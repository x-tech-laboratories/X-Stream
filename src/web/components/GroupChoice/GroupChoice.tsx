// The channel group this device shows: every channel, or one group's, chosen from X-App's Select and kept in a setting
// of this device's own.

import { useState } from 'react'
import { Select } from '@x-tech-laboratories/x-app/web/react/controls'
import { use_resource } from '@x-tech-laboratories/x-app/web/react/states'
import type { ChannelGroup } from '../../../shared/library/types'
import { getGroups, getSettings, saveSettings } from '../../db/index'
import { groups_watch } from '../../db/watches'

export interface ActiveGroup {
  groups: ChannelGroup[]
  // The chosen group's id, or '' for every channel; a deleted group counts as none.
  active: string
  choose: (id: string) => void
  // Whether a channel shows under the chosen group.
  shows: (channelId: string) => boolean
}

async function load_groups() {
  const [groups, settings] = await Promise.all([getGroups(), getSettings()])
  return { groups, saved: settings.activeGroup ?? '' }
}

export function use_active_group(): ActiveGroup {
  const loaded = use_resource(load_groups, [], { watch: groups_watch })
  const [chosen, setChosen] = useState<string | null>(null)
  const groups = loaded.data?.groups ?? []
  const wanted = chosen ?? loaded.data?.saved ?? ''
  const group = groups.find(each => each.id === wanted)
  const members = new Set(group?.channel_ids ?? [])
  return {
    groups,
    active: group?.id ?? '',
    choose: id => {
      setChosen(id)
      saveSettings({ activeGroup: id }).catch(() => {})
    },
    shows: channelId => !group || members.has(channelId),
  }
}

// Nothing shows until there is a group to choose.
export default function GroupChoice({ group }: { group: ActiveGroup }) {
  if (group.groups.length === 0) return null
  return (
    <Select<string>
      label="Channel group"
      bare
      options={[['', 'All channels'], ...group.groups.map(each => [each.id, each.name] as [string, string])]}
      value={group.active}
      on_change={group.choose}
    />
  )
}
