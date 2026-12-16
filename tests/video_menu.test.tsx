import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { ContextMenus } from '@x-tech-laboratories/x-app/web/react/menus'
import { Dialogs } from '@x-tech-laboratories/x-app/web/react/dialog'
import { Toasts } from '@x-tech-laboratories/x-app/web/react/toasts'

const recordWatch = vi.fn().mockResolvedValue(undefined)
vi.mock('../src/web/db/index', () => ({ recordWatch }))
const addToPlaylist = vi.fn().mockResolvedValue(undefined)
vi.mock('../src/web/db/playlists', () => ({
  getPlaylists: vi.fn().mockResolvedValue([
    { playlistId: 'p1', title: 'Favourites', videos: [{ videoId: 'abc' }] },
    { playlistId: 'p2', title: 'Later', videos: [] },
  ]),
  addToPlaylist,
  createPlaylist: vi.fn(),
}))
const openInBrowser = vi.fn()
vi.mock('../src/web/utils/youtube_fetch', () => ({ openInBrowser }))

const { video_menu_items } = await import('../src/web/utils/video')
const { MenuButton } = await import('@x-tech-laboratories/x-app/web/react/menu_button')

function renderCard(onMarkWatched?: () => void) {
  return render(
    <>
      <div role="list">
        <MenuButton label="Options for Cool Video" items={() => video_menu_items({ videoId: 'abc', title: 'Cool Video', channelId: 'UC1', channelName: 'Cool Channel', duration: 187, viewCountText: '1.4M views', publishedText: '2 weeks ago' }, onMarkWatched)} />
      </div>
      <ContextMenus />
      <Dialogs />
      <Toasts />
    </>,
  )
}

async function openMenu() {
  await userEvent.click(screen.getByRole('button', { name: 'Options for Cool Video' }))
}

describe('video_menu_items', () => {
  beforeEach(() => { vi.clearAllMocks() })


  it('offers the video actions in its menu', async () => {
    renderCard()
    await openMenu()
    expect(screen.getAllByRole('menuitem').map(item => item.textContent)).toEqual(['Mark as watched', 'Open in YouTube', 'Copy link', 'Add to playlist'])
  })

  it('marks the video watched and says so', async () => {
    const onMarkWatched = vi.fn()
    renderCard(onMarkWatched)
    await openMenu()
    await userEvent.click(screen.getByRole('menuitem', { name: 'Mark as watched' }))

    expect(recordWatch).toHaveBeenCalledWith('abc', 'Cool Video', 'UC1', 'Cool Channel', '', 187)
    expect(await screen.findByText('Marked as watched.')).toBeInTheDocument()
    expect(onMarkWatched).toHaveBeenCalled()
  })

  it('opens the video in the browser', async () => {
    renderCard()
    await openMenu()
    await userEvent.click(screen.getByRole('menuitem', { name: 'Open in YouTube' }))
    expect(openInBrowser).toHaveBeenCalledWith('https://www.youtube.com/watch?v=abc')
  })

  it('adds the video to a playlist from the picker', async () => {
    renderCard()
    await openMenu()
    await userEvent.click(screen.getByRole('menuitem', { name: 'Add to playlist' }))

    expect(await screen.findByRole('button', { name: /Favourites/ })).toBeDisabled()
    await userEvent.click(screen.getByRole('button', { name: /Later/ }))
    await waitFor(() => expect(addToPlaylist).toHaveBeenCalledWith('p2', expect.objectContaining({ videoId: 'abc', title: 'Cool Video' })))
  })

})

describe('video_length', () => {
  it('reads seconds as a clock, and nothing for a live video', async () => {
    const { video_length } = await import('../src/web/utils/video')
    expect(video_length(187)).toBe('3:07')
    expect(video_length(0)).toBeUndefined()
  })
})
