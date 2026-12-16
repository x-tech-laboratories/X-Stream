import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { ContextMenus } from '@x-tech-laboratories/x-app/web/react/menus'

const db = {
  getSubscriptions: vi.fn(), subscribe: vi.fn().mockResolvedValue(undefined), unsubscribe: vi.fn().mockResolvedValue(undefined),
  isSubscribed: vi.fn(), getSettings: vi.fn(), getHistory: vi.fn(),
}
vi.mock('../src/web/db/index', () => db)
const playlists = { getSubscribedPlaylists: vi.fn(), subscribeToPlaylist: vi.fn().mockResolvedValue(undefined), unsubscribeFromPlaylist: vi.fn().mockResolvedValue(undefined) }
vi.mock('../src/web/db/playlists', () => playlists)
const getPlaylist = vi.fn()
vi.mock('../src/web/plugins/manager', () => ({ pluginManager: { getActive: () => ({ getPlaylist }) } }))

const { ChannelPlaylists, FeaturedChannels } = await import('../src/web/pages/Channel/Channel')

const open_movies = { playlistId: 'PL1', title: 'Open movies', thumbnail: '', videoCount: 12 }
const shorts = { playlistId: 'PL2', title: 'Shorts', thumbnail: '' }

describe("A channel's Playlists tab", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    localStorage.clear()
    playlists.getSubscribedPlaylists.mockResolvedValue([{ playlistId: 'PL2' }])
  })

  it('lists the playlists, each linking to its page, with Subscribed for saved ones', async () => {
    render(<><ContextMenus /><ChannelPlaylists playlists={[open_movies, shorts]} channelName="Blender" channelId="UC1" /></>)
    expect(await screen.findByText('Open movies')).toBeInTheDocument()
    expect(screen.getByText('12 videos')).toBeInTheDocument()
    expect(screen.getAllByRole('link').some(link => link.getAttribute('href') === '#/playlist/yt/PL1')).toBe(true)
    expect(await screen.findByText('Subscribed')).toBeInTheDocument()
  })

  it('subscribes to a playlist with a copy of its videos', async () => {
    getPlaylist.mockResolvedValue({ title: 'Open movies', author: 'Blender', authorId: 'UC1', videos: [{ videoId: 'v1', title: 'Sintel', channelId: 'UC1', channelName: 'Blender', thumbnail: '', duration: 888 }] })
    render(<><ContextMenus /><ChannelPlaylists playlists={[open_movies]} channelName="Blender" channelId="UC1" /></>)
    await userEvent.click(await screen.findByRole('button', { name: 'Options for Open movies' }))
    await userEvent.click(await screen.findByRole('menuitem', { name: 'Subscribe', hidden: true }))
    await waitFor(() => expect(playlists.subscribeToPlaylist).toHaveBeenCalledWith(expect.objectContaining({ playlistId: 'PL1', videos: [expect.objectContaining({ videoId: 'v1' })] })))
  })

  it('unsubscribes from a saved playlist', async () => {
    render(<><ContextMenus /><ChannelPlaylists playlists={[shorts]} channelName="Blender" channelId="UC1" /></>)
    await screen.findByText('Subscribed')
    await userEvent.click(screen.getByRole('button', { name: 'Options for Shorts' }))
    await userEvent.click(await screen.findByRole('menuitem', { name: 'Unsubscribe', hidden: true }))
    await waitFor(() => expect(playlists.unsubscribeFromPlaylist).toHaveBeenCalledWith('PL2'))
  })
})

describe("A channel's Channels tab", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    localStorage.clear()
    db.getSubscriptions.mockResolvedValue([{ channelId: 'UC2' }])
  })

  it('lists the featured channels with Subscribe, and subscribes to one', async () => {
    render(<><ContextMenus /><FeaturedChannels channels={[{ channelId: 'UC2', name: 'Primer', avatar: '' }, { channelId: 'UC3', name: 'Veritasium', avatar: 'a.jpg' }]} /></>)
    expect(await screen.findByText('Subscribed')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Options for Veritasium' }))
    await userEvent.click(await screen.findByRole('menuitem', { name: 'Subscribe', hidden: true }))
    await waitFor(() => expect(db.subscribe).toHaveBeenCalledWith('UC3', 'Veritasium', 'a.jpg'))
  })

  it('unsubscribes from a followed channel', async () => {
    render(<><ContextMenus /><FeaturedChannels channels={[{ channelId: 'UC2', name: 'Primer', avatar: '' }]} /></>)
    await screen.findByText('Subscribed')
    await userEvent.click(screen.getByRole('button', { name: 'Options for Primer' }))
    await userEvent.click(await screen.findByRole('menuitem', { name: 'Unsubscribe', hidden: true }))
    await waitFor(() => expect(db.unsubscribe).toHaveBeenCalledWith('UC2'))
  })
})
