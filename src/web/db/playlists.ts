// The user's own playlists and the YouTube playlists they saved, through the host's calls. Both keep their videos
// whole rather than by reference, so a personal playlist survives a video being pulled from YouTube and a saved one
// shows without asking YouTube again.

import type { OwnPlaylist, SavedPlaylist } from '../../shared/library/types'
import { api } from './index'
import type { AnyPlaylist, PersonalPlaylist, SubscribedPlaylist, PlaylistVideo } from '../types'

const personal_of = (playlist: OwnPlaylist): PersonalPlaylist => ({
  _id: `playlist-${playlist.id}`,
  type: 'playlist',
  playlistId: playlist.id,
  title: playlist.title,
  ...(playlist.description ? { description: playlist.description } : {}),
  videos: playlist.videos,
  createdAt: playlist.created_at,
  updatedAt: playlist.updated_at,
})

const subscribed_of = (playlist: SavedPlaylist): SubscribedPlaylist => ({
  _id: `playlistsub-${playlist.playlist_id}`,
  type: 'playlist-sub',
  playlistId: playlist.playlist_id,
  title: playlist.title,
  author: playlist.author,
  ...(playlist.author_id ? { authorId: playlist.author_id } : {}),
  thumbnail: playlist.thumbnail,
  ...(playlist.description ? { description: playlist.description } : {}),
  videos: playlist.videos,
  subscribedAt: playlist.subscribed_at,
  fetchedAt: playlist.fetched_at,
})

// ─── Personal playlists ───────────────────────────────────────────────────────

export async function createPlaylist(title: string, description?: string): Promise<PersonalPlaylist> {
  return personal_of(await api().create_playlist(title, description ?? null))
}

export async function getPlaylist(playlistId: string): Promise<PersonalPlaylist | null> {
  const playlist = await api().get_playlist(playlistId)
  return playlist ? personal_of(playlist) : null
}

export async function getPlaylists(): Promise<PersonalPlaylist[]> {
  return (await api().list_playlists()).map(personal_of)
}

export async function renamePlaylist(playlistId: string, title: string, description?: string): Promise<void> {
  if (!(await api().get_playlist(playlistId))) return
  await api().rename_playlist(playlistId, title, description)
}

export async function deletePlaylist(playlistId: string): Promise<void> {
  await api().delete_playlist(playlistId)
}

/** Appends a video, ignoring duplicates. */
export async function addToPlaylist(playlistId: string, video: PlaylistVideo): Promise<void> {
  if (!(await api().get_playlist(playlistId))) return
  await api().add_to_playlist(playlistId, video)
}

export async function removeFromPlaylist(playlistId: string, videoId: string): Promise<void> {
  if (!(await api().get_playlist(playlistId))) return
  await api().remove_from_playlist(playlistId, videoId)
}

/** Moves a video to a new index; a place past either end moves it to that end. */
export async function reorderPlaylist(playlistId: string, videoId: string, toIndex: number): Promise<void> {
  if (!(await api().get_playlist(playlistId))) return
  await api().move_in_playlist(playlistId, videoId, toIndex)
}

// ─── Subscribed playlists ─────────────────────────────────────────────────────

export async function subscribeToPlaylist(playlist: Omit<SubscribedPlaylist, '_id' | '_rev' | 'type' | 'subscribedAt' | 'fetchedAt'>): Promise<void> {
  await api().save_playlist({
    playlist_id: playlist.playlistId,
    title: playlist.title,
    author: playlist.author,
    author_id: playlist.authorId ?? null,
    thumbnail: playlist.thumbnail,
    description: playlist.description ?? null,
    videos: playlist.videos,
  })
}

export async function unsubscribeFromPlaylist(playlistId: string): Promise<void> {
  await api().remove_saved_playlist(playlistId)
}

export async function getSubscribedPlaylist(playlistId: string): Promise<SubscribedPlaylist | null> {
  const playlist = await api().get_saved_playlist(playlistId)
  return playlist ? subscribed_of(playlist) : null
}

export async function getSubscribedPlaylists(): Promise<SubscribedPlaylist[]> {
  return (await api().list_saved_playlists()).map(subscribed_of)
}

export async function isPlaylistSubscribed(playlistId: string): Promise<boolean> {
  return (await getSubscribedPlaylist(playlistId)) !== null
}

/** Replaces a snapshot's videos with a freshly fetched list. */
export async function refreshSubscribedPlaylist(playlistId: string, videos: PlaylistVideo[]): Promise<void> {
  await api().refresh_saved_playlist(playlistId, videos)
}

/** Both kinds, for the playlists index. */
export async function getAllPlaylists(): Promise<AnyPlaylist[]> {
  const [personal, subscribed] = await Promise.all([getPlaylists(), getSubscribedPlaylists()])
  return [...personal, ...subscribed]
}
