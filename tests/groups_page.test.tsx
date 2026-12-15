// The Channel groups page: adding, renaming and deleting groups on X-App's record table.

import { describe, it, expect, afterEach } from 'vitest'
import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Dialogs } from '@x-tech-laboratories/x-app/web/react/dialog'

import Groups from '../src/web/pages/Groups'
import { api } from '../src/web/db/index'
import { memory_store } from './memory_store'

afterEach(cleanup)

const names = async () => (await api().list_groups()).map(group => group.name)

describe('Channel groups page', () => {
  it('says so when there are none, then adds one from its dialog', async () => {
    memory_store()
    render(<><Groups /><Dialogs /></>)

    expect(await screen.findByText('No channel groups yet.')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Add channel group' }))
    const dialog = within(await screen.findByRole('dialog'))
    await userEvent.type(dialog.getByRole('textbox', { name: 'Name' }), 'Music')
    await userEvent.click(dialog.getByRole('button', { name: 'Save' }))

    await waitFor(async () => expect(await names()).toEqual(['Music']))
  })

  it('renames a group and deletes one after asking', async () => {
    memory_store()
    await api().create_group('Music')
    await api().create_group('Science')
    render(<><Groups /><Dialogs /></>)

    await userEvent.click(await screen.findByRole('button', { name: /Edit Music/ }))
    const dialog = within(await screen.findByRole('dialog'))
    const field = dialog.getByRole('textbox', { name: 'Name' })
    await userEvent.clear(field)
    await userEvent.type(field, 'Songs')
    await userEvent.click(dialog.getByRole('button', { name: 'Save' }))
    await waitFor(async () => expect(await names()).toEqual(['Science', 'Songs']))

    await userEvent.click(await screen.findByRole('button', { name: /Remove Science|Delete Science/ }))
    await userEvent.click(await screen.findByRole('button', { name: 'Delete group' }))
    await waitFor(async () => expect(await names()).toEqual(['Songs']))
  })
})
