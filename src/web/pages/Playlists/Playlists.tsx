import { useMemo, useState } from 'react'
import { use_pref } from '@x-tech-laboratories/x-app/web/react/prefs'
import { SpecDialog, type FormSpec } from '@x-tech-laboratories/x-app/web/react/spec_form'
import { Empty, Loaded, use_resource } from '@x-tech-laboratories/x-app/web/react/states'
import { DataTable, picture_column, type RowGroup, type TableColumn, type TableView } from '@x-tech-laboratories/x-app/web/react/table'
import { getAllPlaylists, createPlaylist } from '../../db/playlists'
import { playlists_watch } from '../../db/watches'
import { isPersonalPlaylist, type AnyPlaylist } from '../../types'
import PageLayout from '../../components/PageLayout'

function video_count(count: number): string {
  return `${count} ${count === 1 ? 'video' : 'videos'}`
}

const playlist_link = (playlist: AnyPlaylist) =>
  isPersonalPlaylist(playlist) ? `#/playlist/${playlist.playlistId}` : `#/playlist/yt/${playlist.playlistId}`

const author = (playlist: AnyPlaylist) => ('author' in playlist ? playlist.author : '')

const columns: TableColumn<AnyPlaylist>[] = [
  picture_column<AnyPlaylist>({ label: 'Thumbnail', src: playlist => ('thumbnail' in playlist && playlist.thumbnail) || playlist.videos[0]?.thumbnail, shape: 'thumbnail' }),
  { label: 'Title', cell: playlist => playlist.title, text: playlist => playlist.title, sort: playlist => playlist.title.toLowerCase() },
  { label: 'Videos', cell: playlist => video_count(playlist.videos.length), text: playlist => video_count(playlist.videos.length), sort: playlist => playlist.videos.length },
  { label: 'Author', cell: author, text: author },
]

// The new playlist's one field.
const new_playlist_spec: FormSpec<{ title: string }> = { sections: [{ heading: null, fields: [{ kind: 'text', key: 'title', label: 'Name' }] }] }

const is_view = (value: unknown): value is TableView => value === 'grid' || value === 'table'

// The user's own playlists and the YouTube ones they follow, under their own headings, as tiles or a table.
export default function Playlists() {
  const playlists = use_resource(getAllPlaylists, [], { watch: playlists_watch })
  const [creating, setCreating] = useState(false)
  const [view, setView] = use_pref<TableView>('x-stream-playlists-view', 'grid', is_view)

  const grid = useMemo(() => ({
    href: playlist_link,
    view,
    on_view_change: setView,
  }), [view, setView])

  return (
    <PageLayout title="Playlists">
      <Loaded resource={playlists} lines={4}>
        {all => {
          const groups: RowGroup<AnyPlaylist>[] = [
            { key: 'personal', label: 'Your playlists', rows: all.filter(isPersonalPlaylist) },
            { key: 'subscribed', label: 'Subscribed', rows: all.filter(playlist => !isPersonalPlaylist(playlist)) },
          ].filter(group => group.rows.length > 0)
          return (
            <>
              <DataTable
                caption="Playlists"
                columns={columns}
                rows={all}
                groups={groups}
                row_key={playlist => (isPersonalPlaylist(playlist) ? 'p:' : 'y:') + playlist.playlistId}
                search
                tools={<a className="button" href="#/changes">Playlist history</a>}
                grid={grid}
                on_add={() => setCreating(true)}
                add_label="Add playlist"
                on_row_click={playlist => { location.hash = playlist_link(playlist) }}
              />
              {all.length === 0 && <Empty title="No playlists yet." hint="Add one, or subscribe to a playlist from a channel page." />}
            </>
          )
        }}
      </Loaded>
      {creating && (
        <SpecDialog
          title="New playlist"
          spec={new_playlist_spec}
          initial={{ title: '' }}
          can_save={record => record.title.trim() !== ''}
          on_save={async record => { await createPlaylist(record.title.trim()); setCreating(false) }}
          on_cancel={() => setCreating(false)}
        />
      )}
    </PageLayout>
  )
}
