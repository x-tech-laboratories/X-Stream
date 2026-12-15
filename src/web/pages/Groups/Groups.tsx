// The channel groups as records: a name each, added and renamed in a dialog, deleted after asking.

import { confirm_dialog } from '@x-tech-laboratories/x-app/web/react/dialog'
import { SpecRecords, type ColumnSpec, type FormSpec } from '@x-tech-laboratories/x-app/web/react/spec_form'
import { Loaded, use_resource } from '@x-tech-laboratories/x-app/web/react/states'
import type { ChannelGroup } from '../../../shared/library/types'
import { createGroup, deleteGroup, getGroups, renameGroup } from '../../db/index'
import { groups_watch } from '../../db/watches'
import PageLayout from '../../components/PageLayout'

const blank_group = (): ChannelGroup => ({ id: '', name: '', created_at: '', channel_ids: [] })

const group_form: FormSpec<ChannelGroup> = { sections: [{ heading: null, fields: [{ kind: 'text', key: 'name', label: 'Name' }] }] }

const group_columns: ColumnSpec<ChannelGroup>[] = [
  { kind: 'text', key: 'name', label: 'Name' },
  { kind: 'computed', label: 'Channels', text: group => String(group.channel_ids.length), align: 'right' },
]

// The page the Channels page's Channel groups button opens.
export default function Groups() {
  const groups = use_resource(getGroups, [], { watch: groups_watch })

  // The saved row already holds the new name; changes holds it only when it changed.
  async function save(group: ChannelGroup, changes: Partial<ChannelGroup>, adding: boolean) {
    const name = group.name.trim()
    if (adding) await createGroup(name)
    else if (changes.name !== undefined) await renameGroup(group.id, name)
  }

  function remove(group: ChannelGroup) {
    confirm_dialog({
      title: 'Delete channel group',
      message: `Delete ${group.name}? Its channels stay subscribed.`,
      confirm_label: 'Delete group',
      danger: true,
      run: () => deleteGroup(group.id),
    })
  }

  return (
    <PageLayout title="Channel groups" subtitle="Sort your subscriptions into groups, and choose one on the Subscriptions and Channels pages.">
      <Loaded resource={groups} lines={2}>
        {found => (
          <SpecRecords
            caption="Channel groups"
            columns={group_columns}
            rows={found}
            row_key={group => group.id}
            row_label={group => group.name}
            form={group_form}
            can_save={group => group.name.trim() !== ''}
            on_save={save}
            new_row={blank_group}
            add_label="Add channel group"
            on_remove={remove}
            empty="No channel groups yet."
          />
        )}
      </Loaded>
    </PageLayout>
  )
}

