import { describe, it, expect, vi, beforeEach } from 'vitest'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { ContextMenus } from '@x-tech-laboratories/x-app/web/react/menus'

const bunny = { videoId: 'v1', title: 'Big Buck Bunny', channelId: 'UC1', channelName: 'Blender', thumbnail: '', duration: 635 }
const sintel = { videoId: 'v2', title: 'Sintel', channelId: 'UC1', channelName: 'Blender', thumbnail: '', duration: 888 }
const spring = { videoId: 'v3', title: 'Spring', channelId: 'UC1', channelName: 'Blender', thumbnail: '', duration: 465 }
const personal = { type: 'playlist', playlistId: 'p1', title: 'Open movies', videos: [bunny, sintel, spring], createdAt: '', updatedAt: '' }
const subscribed = { type: 'subscribed-playlist', playlistId: 'PL1', title: 'Blender Open Projects', author: 'Blender', thumbnail: '', videos: [bunny], subscribedAt: '', fetchedAt: '2026-01-01T00:00:00Z' }

const db = {
  getPlaylist: vi.fn(), getSubscribedPlaylist: vi.fn(),
  deletePlaylist: vi.fn(), renamePlaylist: vi.fn().mockResolvedValue(undefined),
  removeFromPlaylist: vi.fn().mockResolvedValue(undefined), reorderPlaylist: vi.fn().mockResolvedValue(undefined),
  unsubscribeFromPlaylist: vi.fn(), refreshSubscribedPlaylist: vi.fn().mockResolvedValue(undefined),
}
vi.mock('../src/web/db/playlists', () => db)
const getPlaylist = vi.fn()
vi.mock('../src/web/plugins/manager', () => ({ pluginManager: { getActive: () => ({ getPlaylist }) } }))
vi.mock('@x-tech-laboratories/x-app/app/web/item_history', () => ({ HistoryButton: () => null }))

const { default: Playlist, moved_video } = await import('../src/web/pages/Playlist/Playlist')

describe('moved_video', () => {
  it('finds a video moved down', () => {
    expect(moved_video([bunny, sintel, spring], [sintel, bunny, spring])).toEqual({ video: bunny, to: 1 })
    expect(moved_video([bunny, sintel, spring], [sintel, spring, bunny])).toEqual({ video: bunny, to: 2 })
  })

  it('finds a video moved up', () => {
    expect(moved_video([bunny, sintel, spring], [spring, bunny, sintel])).toEqual({ video: spring, to: 0 })
  })

  it('finds nothing when the order is the same', () => {
    expect(moved_video([bunny, sintel], [bunny, sintel])).toBeNull()
  })
})

describe('Playlist page', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    localStorage.clear()
    db.getPlaylist.mockResolvedValue(personal)
    db.getSubscribedPlaylist.mockResolvedValue(subscribed)
  })

  it('shows the videos as numbered cards by default', async () => {
    render(<Playlist playlistId="p1" />)
    expect(await screen.findByText('Big Buck Bunny')).toBeInTheDocument()
    expect(screen.getByText('3 videos')).toBeInTheDocument()
    expect(screen.getByRole('radio', { name: 'Cards' })).toBeChecked()
  })

  it('removes a video from a personal playlist through its menu', async () => {
    render(<><Playlist playlistId="p1" /><ContextMenus /></>)
    await userEvent.click(await screen.findByRole('button', { name: 'Options for Sintel' }))
    await userEvent.click(await screen.findByRole('menuitem', { name: 'Remove from playlist', hidden: true }))
    expect(db.removeFromPlaylist).toHaveBeenCalledWith('p1', 'v2')
  })

  it('moves a video down with Alt+ArrowDown and saves the new place', async () => {
    render(<Playlist playlistId="p1" />)
    await screen.findByText('Big Buck Bunny')
    const first = document.querySelector('[data-row-key="v1"]') ?? screen.getByText('Big Buck Bunny').closest('[tabindex]')
    fireEvent.keyDown(first as Element, { key: 'ArrowDown', altKey: true })
    await waitFor(() => expect(db.reorderPlaylist).toHaveBeenCalledWith('p1', 'v1', 1))
  })

  it('renames a personal playlist and changes its description in the Edit dialog', async () => {
    render(<Playlist playlistId="p1" />)
    await userEvent.click(await screen.findByRole('button', { name: 'Edit' }))
    const dialog = within(await screen.findByRole('dialog', { name: 'Edit playlist' }))
    const name = dialog.getByRole('textbox', { name: 'Name' })
    await userEvent.clear(name)
    await userEvent.type(name, 'Blender films')
    await userEvent.type(dialog.getByRole('textbox', { name: 'Description' }), 'The open movies')
    await userEvent.click(dialog.getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(db.renamePlaylist).toHaveBeenCalledWith('p1', 'Blender films', 'The open movies'))
  })

  it('keeps Save off while the name is empty', async () => {
    render(<Playlist playlistId="p1" />)
    await userEvent.click(await screen.findByRole('button', { name: 'Edit' }))
    const dialog = within(await screen.findByRole('dialog', { name: 'Edit playlist' }))
    await userEvent.clear(dialog.getByRole('textbox', { name: 'Name' }))
    expect(dialog.getByRole('button', { name: 'Save' })).toBeDisabled()
  })

  it('refreshes a subscribed playlist from YouTube, with no remove option', async () => {
    getPlaylist.mockResolvedValue({ videos: [{ ...sintel }] })
    render(<><Playlist playlistId="PL1" subscribed /><ContextMenus /></>)
    expect(await screen.findByText('Blender · 1 video')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Refresh' }))
    await waitFor(() => expect(db.refreshSubscribedPlaylist).toHaveBeenCalled())
    await userEvent.click(screen.getByRole('button', { name: 'Options for Big Buck Bunny' }))
    await screen.findAllByRole('menuitem', { hidden: true })
    expect(screen.queryByRole('menuitem', { name: 'Remove from playlist', hidden: true })).not.toBeInTheDocument()
  })

  it('says when the playlist is gone', async () => {
    db.getPlaylist.mockResolvedValue(null)
    render(<Playlist playlistId="nope" />)
    expect(await screen.findByText('Playlist not found.')).toBeInTheDocument()
  })
})
