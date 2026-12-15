// A subscribed channel's groups in X-App's TagPicker: picking a group puts the channel in it, new text makes the group.

import { TagPicker } from '@x-tech-laboratories/x-app/web/react/chip_field'
import { use_resource } from '@x-tech-laboratories/x-app/web/react/states'
import { createGroup, getGroups, setChannelGroups } from '../../db/index'
import { groups_watch } from '../../db/watches'

export default function ChannelGroups({ channelId, channelName }: { channelId: string; channelName: string }) {
  const groups = use_resource(getGroups, [], { watch: groups_watch })
  const all = groups.data ?? []
  const items = all.map((group, position) => ({ ...group, parent_id: null, position }))
  const chosen = all.filter(group => group.channel_ids.includes(channelId)).map(group => group.id)

  // Ids stay as they are; text that names no group yet becomes a new group.
  async function change(values: string[]) {
    const ids = await Promise.all(values.map(async value => (all.some(group => group.id === value) ? value : (await createGroup(value)).id)))
    await setChannelGroups(channelId, ids)
  }

  return (
    <TagPicker
      label={`Groups for ${channelName}`}
      items={items}
      name_of={group => group.name}
      values={chosen}
      on_change={values => void change(values)}
      placeholder="Add to a group…"
      can_create
    />
  )
}
