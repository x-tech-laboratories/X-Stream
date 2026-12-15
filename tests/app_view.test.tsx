// X-Stream's pages on the base app: the page the setting names opens first, the subscribed channels sit under their
// groups in the sidebar, and the top bar's search opens a pasted link or searches.

import { describe, it, expect, afterEach } from 'vitest'
import { act, cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { AppView } from '@x-tech-laboratories/x-app/app/web/app_page'

import { app } from '../src/app'
import { use_chrome } from '../src/web/components/Layout/Layout'
import { pages } from '../src/web/pages'
import { stream_settings } from '../src/web/pages/Settings/Settings'
import { api } from '../src/web/db/index'
import { memory_store } from './memory_store'

afterEach(() => {
  cleanup()
  window.location.hash = ''
})

function show(): void {
  render(<AppView pages={{ app, pages, use_chrome, general_settings: stream_settings, default_page_setting: 'stream.startup_page' }} />)
}

describe('X-Stream on the base app', () => {
  it('opens on the startup page the settings name, with the subscribed channels under their groups in the sidebar', async () => {
    memory_store()
    await api().set_setting('stream.startup_page', 'history')
    await api().subscribe_channel('UC1', 'Cool Channel', null)
    await api().subscribe_channel('UC2', 'Music Channel', null)
    const music = await api().create_group('Music')
    await api().set_channel_groups('UC2', [music.id])

    show()

    expect(await screen.findByText('No watch history yet.')).toBeInTheDocument()
    const sidebar = within(await screen.findByRole('navigation', { name: 'Channels' }))
    expect(await sidebar.findByText('Music')).toBeInTheDocument()
    expect(sidebar.getByText('Other channels')).toBeInTheDocument()
    await act(async () => {
      await userEvent.click(sidebar.getByText('Cool Channel'))
    })
    expect(window.location.hash).toBe('#/channel/UC1')
  })

  it('opens a pasted video link, and searches for anything else', async () => {
    memory_store()
    show()
    const box = await screen.findByPlaceholderText(/search or paste a youtube url/i)

    await act(async () => {
      await userEvent.type(box, 'lofi beats{Enter}')
    })
    expect(window.location.hash).toBe('#/search/lofi%20beats')

    await act(async () => {
      await userEvent.type(box, 'https://youtu.be/dQw4w9WgXcQ{Enter}')
    })
    expect(window.location.hash).toBe('#/watch/dQw4w9WgXcQ')
  })
})
