import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

const video = { videoId: 'v1', title: 'Big Buck Bunny', channelId: 'UC1', channelName: 'Blender', thumbnail: 'https://i.ytimg.com/vi/v1/mqdefault.jpg', duration: 635 }
const personal = { type: 'playlist', playlistId: 'p1', title: 'Open movies', videos: [video], createdAt: '', updatedAt: '' }
const subscribed = { type: 'subscribed-playlist', playlistId: 'PL1', title: 'Blender Open Projects', author: 'Blender', thumbnail: '', videos: [video, video], subscribedAt: '', fetchedAt: '' }
const getAllPlaylists = vi.fn()
const createPlaylist = vi.fn().mockResolvedValue(undefined)
vi.mock('../src/web/db/playlists', () => ({ getAllPlaylists, createPlaylist }))

const Playlists = (await import('../src/web/pages/Playlists/Playlists')).default

describe('Playlists page', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    localStorage.clear()
    getAllPlaylists.mockResolvedValue([personal, subscribed])
  })

  it('shows the user\'s playlists and the subscribed ones under their own headings', async () => {
    render(<Playlists />)
    expect(await screen.findByText('Open movies')).toBeInTheDocument()
    expect(screen.getByText('Blender Open Projects')).toBeInTheDocument()
    expect(screen.getByText('Your playlists')).toBeInTheDocument()
    expect(screen.getByText('Subscribed')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Playlist history' })).toHaveAttribute('href', '#/changes')
  })

  it('narrows the playlists to a search', async () => {
    render(<Playlists />)
    await screen.findByText('Open movies')
    await userEvent.type(screen.getByRole('searchbox'), 'blender')
    await waitFor(() => expect(screen.queryByText('Open movies')).not.toBeInTheDocument())
    expect(screen.getByText('Blender Open Projects')).toBeInTheDocument()
  })

  it('adds a playlist from its dialog', async () => {
    render(<Playlists />)
    await userEvent.click(await screen.findByRole('button', { name: 'Add playlist' }))
    await userEvent.type(screen.getByRole('textbox', { name: 'Name' }), 'Watch later')
    await userEvent.click(screen.getByRole('button', { name: 'Save' }))
    expect(createPlaylist).toHaveBeenCalledWith('Watch later')
  })

  it('says so when there are none', async () => {
    getAllPlaylists.mockResolvedValue([])
    render(<Playlists />)
    expect(await screen.findByText('No playlists yet.')).toBeInTheDocument()
  })
})
