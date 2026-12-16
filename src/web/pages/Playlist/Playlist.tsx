import { useState } from 'react'
import { confirm_dialog } from '@x-tech-laboratories/x-app/web/react/dialog'
import { MenuButton } from '@x-tech-laboratories/x-app/web/react/menu_button'
import { use_pref } from '@x-tech-laboratories/x-app/web/react/prefs'
import { SpecDialog, type FormSpec } from '@x-tech-laboratories/x-app/web/react/spec_form'
import { DataTable, picture_column, type TableColumn, type TableView } from '@x-tech-laboratories/x-app/web/react/table'
import { Empty, Loaded, use_resource } from '@x-tech-laboratories/x-app/web/react/states'
import { Age } from '@x-tech-laboratories/x-app/web/react/time'
import {
  getPlaylist, deletePlaylist, renamePlaylist,
  removeFromPlaylist, reorderPlaylist,
  getSubscribedPlaylist, unsubscribeFromPlaylist, refreshSubscribedPlaylist,
} from '../../db/playlists'
import { playlists_watch } from '../../db/watches'
import { pluginManager } from '../../plugins/manager'
import type { PlaylistVideo, PersonalPlaylist, SubscribedPlaylist } from '../../types'
import PageLayout from '../../components/PageLayout'
import { HistoryButton } from '@x-tech-laboratories/x-app/app/web/item_history'
import { video_length, video_menu_items } from '../../utils/video'

type Found =
  | { kind: 'personal'; doc: PersonalPlaylist }
  | { kind: 'subscribed'; doc: SubscribedPlaylist }
  | { kind: 'missing' }

async function load_playlist(playlistId: string, subscribed: boolean): Promise<Found> {
  if (subscribed) {
    const doc = await getSubscribedPlaylist(playlistId)
    return doc ? { kind: 'subscribed', doc } : { kind: 'missing' }
  }
  const doc = await getPlaylist(playlistId)
  return doc ? { kind: 'personal', doc } : { kind: 'missing' }
}

const is_view = (value: unknown): value is TableView => value === 'grid' || value === 'table' || value === 'cards'

// The video a drag moved and where to: the first place the orders differ holds either the moved video or the one after it.
export function moved_video(before: PlaylistVideo[], after: PlaylistVideo[]): { video: PlaylistVideo; to: number } | null {
  const at = after.findIndex((video, index) => video !== before[index])
  if (at < 0) return null
  const video = after[at] === before[at + 1] ? before[at] : after[at]
  return { video, to: after.indexOf(video) }
}

const columns: TableColumn<PlaylistVideo>[] = [
  picture_column<PlaylistVideo>({ label: 'Thumbnail', src: video => video.thumbnail, shape: 'thumbnail' }),
  { label: 'Title', cell: video => video.title, text: video => video.title, sortable: false },
  { label: 'Channel', id: 'channel', cell: video => <a href={`#/channel/${encodeURIComponent(video.channelId)}`}>{video.channelName}</a>, text: video => video.channelName, sortable: false },
  { label: 'Views', cell: video => video.viewCountText ?? '', text: video => video.viewCountText ?? '', sortable: false, groupable: false },
  { label: 'Published', cell: video => video.publishedText ?? '', text: video => video.publishedText ?? '', sortable: false, groupable: false },
  { label: 'Length', cell: video => video_length(video.duration) ?? '', text: () => '', sortable: false, tile: false },
]

// A playlist's name and description, edited in one dialog.
const playlist_spec: FormSpec<{ title: string; description: string }> = {
  sections: [{ heading: null, fields: [{ kind: 'text', key: 'title', label: 'Name' }, { kind: 'notes', key: 'description', label: 'Description' }] }],
}

function video_count(count: number): string {
  return `${count} ${count === 1 ? 'video' : 'videos'}`
}

// `/playlist/yt/:id` is a subscribed YouTube list; `/playlist/:id` is a personal one.
export default function Playlist({ playlistId, subscribed = false }: { playlistId: string, subscribed?: boolean }) {
  const playlist = use_resource(() => load_playlist(playlistId, subscribed), [playlistId, subscribed], { watch: playlists_watch })
  const [refreshing, setRefreshing] = useState(false)
  const [editing, setEditing] = useState(false)
  const [view, setView] = use_pref<TableView>('x-stream-playlist-view', 'cards', is_view)

  async function handleRefresh() {
    const plugin = pluginManager.getActive()
    if (!plugin.getPlaylist) return
    setRefreshing(true)
    try {
      const fresh = await plugin.getPlaylist(playlistId)
      await refreshSubscribedPlaylist(playlistId, fresh.videos.map(toPlaylistVideo))
    } catch {
      // The stored copy stays rather than being cleared.
    } finally {
      setRefreshing(false)
    }
  }

  function remove_playlist(is_personal: boolean, title: string) {
    confirm_dialog({
      title: is_personal ? 'Delete playlist' : 'Unsubscribe from playlist',
      message: is_personal ? `Delete "${title}"? It can be brought back from Playlist history on the Playlists page.` : `Stop following "${title}" and drop its stored copy?`,
      confirm_label: is_personal ? 'Delete' : 'Unsubscribe',
      danger: true,
      run: async () => {
        if (is_personal) await deletePlaylist(playlistId)
        else await unsubscribeFromPlaylist(playlistId)
        window.history.back()
      },
    })
  }

  return (
    <Loaded resource={playlist} lines={6}>
      {found => {
        if (found.kind === 'missing') return <Empty title="Playlist not found." />
        const { doc } = found
        const isPersonal = found.kind === 'personal'
        const videos = doc.videos

        return (
          <PageLayout
            title={doc.title}
            subtitle={found.kind === 'personal' ? video_count(videos.length) : `${found.doc.author} · ${video_count(videos.length)}`}
            actions={<>
              {!isPersonal && <button type="button" onClick={handleRefresh} disabled={refreshing}>{refreshing ? 'Refreshing…' : 'Refresh'}</button>}
              {isPersonal && <button type="button" onClick={() => setEditing(true)}>Edit</button>}
              {isPersonal && <HistoryButton kind="playlist" item_id={playlistId} name={doc.title} />}
              <button type="button" className="danger" onClick={() => remove_playlist(isPersonal, doc.title)}>{isPersonal ? 'Delete' : 'Unsubscribe'}</button>
            </>}
            extra={<>
              {found.kind === 'subscribed' && <p className="muted">Snapshot taken <Age epoch={Date.parse(found.doc.fetchedAt) / 1000} />.</p>}
              {doc.description && <p className="playlist-description">{doc.description}</p>}
            </>}
          >
            {videos.length === 0
              ? <Empty title={isPersonal ? 'No videos yet.' : 'This playlist is empty.'} hint={isPersonal ? "Add some from a video's menu." : undefined} />
              : (
                <DataTable
                  caption="Playlist"
                  remember="playlist"
                  columns={columns}
                  rows={videos}
                  row_key={video => video.videoId}
                  search
                  grid={{
                    cards: true,
                    href: video => `#/watch/${video.videoId}`,
                    lead: (_video, index) => index + 1,
                    corner: video => video_length(video.duration),
                    actions: video => <MenuButton label={`Options for ${video.title}`} items={() => [
                      ...video_menu_items(video),
                      ...(isPersonal ? [{ label: 'Remove from playlist', run: () => void removeFromPlaylist(playlistId, video.videoId), danger: true, separator_before: true }] : []),
                    ]} />,
                    view,
                    on_view_change: setView,
                  }}
                  on_reorder={isPersonal ? reordered => { const moved = moved_video(videos, reordered); if (moved) void reorderPlaylist(playlistId, moved.video.videoId, moved.to) } : undefined}
                  on_remove={isPersonal ? video => void removeFromPlaylist(playlistId, video.videoId) : undefined}
                  row_label={video => video.title}
                  on_row_click={video => { location.hash = `#/watch/${video.videoId}` }}
                />
              )}
            {editing && isPersonal && (
              <SpecDialog
                title="Edit playlist"
                spec={playlist_spec}
                initial={{ title: doc.title, description: doc.description ?? '' }}
                can_save={record => record.title.trim() !== ''}
                on_save={async record => { await renamePlaylist(playlistId, record.title.trim(), record.description.trim()); setEditing(false) }}
                on_cancel={() => setEditing(false)}
              />
            )}
          </PageLayout>
        )
      }}
    </Loaded>
  )
}

function toPlaylistVideo(v: {
  videoId: string; title: string; channelId: string; channelName: string
  thumbnail: string; duration: number; viewCountText?: string; publishedText?: string
}): PlaylistVideo {
  return {
    videoId: v.videoId,
    title: v.title,
    channelId: v.channelId,
    channelName: v.channelName,
    thumbnail: v.thumbnail,
    duration: v.duration,
    viewCountText: v.viewCountText,
    publishedText: v.publishedText,
  }
}
