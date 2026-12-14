// X-Stream's own Settings sections: how lists show and the startup page, the channel groups, this device's YouTube cookie,
// and the FreeTube import where this computer's daemon reads FreeTube's data.

import { describe, it, expect, vi, afterEach } from 'vitest'
import { cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { set_page_api } from '@x-tech-laboratories/x-app/app/web/page'
import type { PageApi } from '@x-tech-laboratories/x-app/app/protocol'

import { stream_settings } from '../src/web/pages/Settings/Settings'
import { load_sign_in, read_sign_in, save_sign_in } from '../src/web/utils/youtube_sign_in'
import { api } from '../src/web/db/index'
import { memory_store } from './memory_store'

afterEach(() => {
  cleanup()
  localStorage.clear()
})

function show(settings: Record<string, unknown> = {}, set_setting = vi.fn(async () => undefined)) {
  const sections = stream_settings({ settings, set_setting })
  render(<>{sections.map(section => <section key={section.id} aria-label={section.heading}>{section.content}</section>)}</>)
  return { sections, set_setting }
}

describe('Settings', () => {
  it('sets the startup page and how watched videos show', async () => {
    memory_store()
    const { set_setting } = show({ 'stream.startup_page': 'subscriptions' })

    await userEvent.click(screen.getByText('History'))
    await userEvent.click(screen.getByText('Dim'))

    expect(set_setting).toHaveBeenCalledWith('stream.startup_page', 'history')
    expect(set_setting).toHaveBeenCalledWith('stream.watched_style', 'dim')
  })

  it('keeps the YouTube cookie on this device and clears it', async () => {
    memory_store()
    show()

    await userEvent.type(screen.getByLabelText('YouTube session cookie'), 'SID=abc')
    await userEvent.click(screen.getByRole('button', { name: 'Save cookie' }))
    expect(read_sign_in()).toBe('SID=abc')
    expect(screen.getByText('Cookie saved')).toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'Clear' }))
    expect(read_sign_in()).toBe('')
  })

  it("moves an older version's cookie to this device once, unless this device has its own", async () => {
    const take_old_youtube_cookie = vi.fn(async () => 'SID=old')
    set_page_api({ host: 'desktop', calls: { take_old_youtube_cookie } as unknown as PageApi['calls'], device: null, backups: null, on_change: () => () => undefined })

    await load_sign_in()
    expect(read_sign_in()).toBe('SID=old')

    save_sign_in('SID=mine')
    await load_sign_in()
    expect(read_sign_in()).toBe('SID=mine')
  })

  it('offers the FreeTube import only where this computer reads FreeTube', () => {
    memory_store()
    const { sections } = show()

    expect(sections.map(section => section.id)).not.toContain('freetube')
  })

  it('finds FreeTube, shows what it holds and brings in what was chosen', async () => {
    const { database } = memory_store()
    const bound = (await import('../src/app')).app.bind_methods(() => database, () => undefined) as Record<string, (...args: unknown[]) => unknown>
    const freetube = {
      find_freetube_folders: vi.fn(async () => ['/home/me/.config/FreeTube']),
      read_freetube_folder: vi.fn(async () => ({
        subscriptions: [{ id: 'UC1', name: 'Cool', thumbnail: '' }],
        history: [{ videoId: 'v1', title: 'One', channelId: 'UC1', channelName: 'Cool', thumbnail: '', duration: 5, watchedAt: '2026-01-01T00:00:00.000Z' }],
      })),
    }
    const calls = Object.fromEntries(Object.entries(bound).map(([name, call]) => [name, async (...args: unknown[]) => call(...args)]))
    set_page_api({ host: 'desktop', calls: calls as PageApi['calls'], device: null, backups: null, tables: { freetube }, on_change: () => () => undefined })
    show()

    await userEvent.click(screen.getByRole('button', { name: 'Find FreeTube Data' }))
    expect(await screen.findByText('/home/me/.config/FreeTube')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('checkbox', { name: /Subscriptions/ }))
    await userEvent.click(screen.getByRole('button', { name: 'Import' }))

    expect(await screen.findByText(/Import complete/)).toHaveTextContent('1 history entry')
    expect((await api().list_watches()).total).toBe(1)
    expect(await api().list_subscriptions()).toEqual([])
  })

  it('says when reading FreeTube fails and lets the import be tried again or cancelled', async () => {
    memory_store()
    const read_freetube_folder = vi.fn()
      .mockRejectedValueOnce(new Error('FreeTube data is unreadable'))
      .mockResolvedValueOnce({ subscriptions: [], history: [] })
    const tables = { freetube: { find_freetube_folders: vi.fn(async () => ['/home/me/.config/FreeTube']), read_freetube_folder } }
    set_page_api({ host: 'desktop', calls: {} as PageApi['calls'], device: null, backups: null, tables, on_change: () => () => undefined })
    show()

    await userEvent.click(screen.getByRole('button', { name: 'Find FreeTube Data' }))
    expect(await within(screen.getByRole('region', { name: 'Import from FreeTube' })).findByRole('alert')).toHaveTextContent('FreeTube data is unreadable')
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }))
    await userEvent.click(screen.getByRole('button', { name: 'Find FreeTube Data' }))
    expect(await screen.findByRole('checkbox', { name: /Subscriptions/ })).toBeDisabled()
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }))

    expect(screen.getByRole('button', { name: 'Find FreeTube Data' })).toBeInTheDocument()
  })

  it('brings in playlists, searches, profiles and watch progress, and says how many of each came in', async () => {
    const { database } = memory_store()
    const bound = (await import('../src/app')).app.bind_methods(() => database, () => undefined) as Record<string, (...args: unknown[]) => unknown>
    const video = { videoId: 'a', title: 'A', channelId: 'UC1', channelName: 'Cool', thumbnail: '', duration: 60 }
    const freetube = {
      find_freetube_folders: vi.fn(async () => ['/home/me/.config/FreeTube']),
      read_freetube_folder: vi.fn(async () => ({
        subscriptions: [{ id: 'UC1', name: 'Cool', thumbnail: '' }],
        history: [{ videoId: 'v1', title: 'One', channelId: 'UC1', channelName: 'Cool', thumbnail: '', duration: 100, watchedAt: '2026-01-01T00:00:00.000Z', progress: 42 }],
        playlists: [{ id: 'p1', title: 'Mix', description: null, videos: [video] }, { id: 'p2', title: 'Later', description: null, videos: [] }],
        searches: [{ query: 'cats', searchedAt: '2026-01-01T00:00:00.000Z' }],
        groups: [],
      })),
    }
    const calls = Object.fromEntries(Object.entries(bound).map(([name, call]) => [name, async (...args: unknown[]) => call(...args)]))
    set_page_api({ host: 'desktop', calls: calls as PageApi['calls'], device: null, backups: null, tables: { freetube }, on_change: () => () => undefined })
    show()

    await userEvent.click(screen.getByRole('button', { name: 'Find FreeTube Data' }))
    expect(await screen.findByRole('checkbox', { name: /Profiles/ })).toBeDisabled()
    await userEvent.click(screen.getByRole('button', { name: 'Import' }))

    expect(await screen.findByText(/Import complete/)).toHaveTextContent('1 subscription, 1 history entry, 2 playlists, 1 search')
    expect((await api().list_watches()).entries[0]).toMatchObject({ progress: 42 })
    expect((await api().list_playlists()).map(each => each.id)).toEqual(['freetube-p2', 'freetube-p1'])
    expect(await api().list_searches()).toMatchObject([{ query: 'cats' }])
  })

  it('makes a channel group from its section', async () => {
    memory_store()
    show()
    const section = within(screen.getByRole('region', { name: 'Channel groups' }))

    expect(await section.findByText('No channel groups yet.')).toBeInTheDocument()
    await userEvent.type(section.getByRole('textbox', { name: 'New group name' }), 'Music')
    await userEvent.click(section.getByRole('button', { name: 'Add group' }))
    expect((await api().list_groups()).map(group => group.name)).toEqual(['Music'])
  })

  it('says when FreeTube is not on this computer', async () => {
    memory_store()
    const tables = { freetube: { find_freetube_folders: vi.fn(async () => []), read_freetube_folder: vi.fn() } }
    set_page_api({ host: 'desktop', calls: {} as PageApi['calls'], device: null, backups: null, tables, on_change: () => () => undefined })
    show()

    await userEvent.click(screen.getByRole('button', { name: 'Find FreeTube Data' }))

    expect(await screen.findByText(/No FreeTube installation found/)).toBeInTheDocument()
  })
})
