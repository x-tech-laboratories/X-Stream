// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest'
import { set_page_api } from '@x-tech-laboratories/x-app/app/web/page'
import { synced_storage } from '../src/web/plugins/manager'

let settings: Record<string, unknown>

beforeEach(() => {
  settings = {}
  localStorage.clear()
  const calls = {
    get_settings: async () => settings,
    set_setting: async (key: string, value: unknown) => void (settings[key] = value),
  }
  set_page_api({ host: 'desktop', calls, device: null, backups: null, on_change: () => () => undefined } as never)
})

describe('plugin records', () => {
  it('moves a browser\'s old records into the synced setting once', async () => {
    localStorage.setItem('x-stream.plugins', JSON.stringify({ 'x-stream.youtubejs': { enabled: false } }))
    expect(await synced_storage().read()).toEqual({ 'x-stream.youtubejs': { enabled: false } })
    expect(settings.plugins).toEqual({ 'x-stream.youtubejs': { enabled: false } })
    expect(localStorage.getItem('x-stream.plugins')).toBeNull()
  })

  it('keeps the synced records over a browser\'s old ones', async () => {
    settings.plugins = { 'x-stream.youtubejs': { enabled: true } }
    localStorage.setItem('x-stream.plugins', JSON.stringify({ 'x-stream.youtubejs': { enabled: false } }))
    expect(await synced_storage().read()).toEqual({ 'x-stream.youtubejs': { enabled: true } })
    expect(localStorage.getItem('x-stream.plugins')).toBeNull()
  })

  it('reads and writes the synced setting when there is nothing old', async () => {
    const storage = synced_storage()
    expect(await storage.read()).toBeUndefined()
    await storage.write({ a: { enabled: true } })
    expect(settings.plugins).toEqual({ a: { enabled: true } })
  })

  it('skips an old record that is not JSON', async () => {
    localStorage.setItem('x-stream.plugins', '{')
    expect(await synced_storage().read()).toBeUndefined()
  })
})
