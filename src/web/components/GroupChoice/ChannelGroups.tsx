// A subscribed channel's groups as X-App's ChipField: picking a group puts the channel in it, a new name makes the group.

import { ChipField } from '@x-tech-laboratories/x-app/web/react/chip_field'
import { use_resource } from '@x-tech-laboratories/x-app/web/react/states'
import { createGroup, getGroups, setChannelGroups } from '../../db/index'
import { groups_watch } from '../../db/watches'

export default function ChannelGroups({ channelId, channelName }: { channelId: string; channelName: string }) {
  const groups = use_resource(getGroups, [], { watch: groups_watch })
  const all = groups.data ?? []
  const names = all.filter(group => group.channel_ids.includes(channelId)).map(group => group.name)

  async function change(chosen: string[]) {
    const ids = await Promise.all(chosen.map(async name => (await createGroup(name)).id))
    await setChannelGroups(channelId, ids)
  }

  return (
    <ChipField
      label={`Groups for ${channelName}`}
      values={names}
      on_change={next => void change(next)}
      suggestions={all.map(group => group.name)}
      placeholder="Add to a group…"
      empty_text="In no group."
    />
  )
}
