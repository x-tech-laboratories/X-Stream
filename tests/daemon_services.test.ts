// The daemon's reading of FreeTube's data on this computer, which reads only the folders FreeTube keeps.

import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it, vi } from 'vitest'
import type { HostContext } from '@x-tech-laboratories/x-app/app/services'

import type { FreetubeMethods } from '../src/shared/this_computer'

describe('daemon services', () => {
  it("reads a folder the scan found, and refuses any other", async () => {
    const home = mkdtempSync(join(tmpdir(), 'x-stream-home-'))
    const folder = join(home, '.config', 'FreeTube')
    mkdirSync(folder, { recursive: true })
    writeFileSync(join(folder, 'profiles.db'), JSON.stringify({ subscriptions: [{ id: 'UC1', name: 'Cool', thumbnail: '' }] }))
    vi.resetModules()
    vi.doMock('node:os', async (original) => ({ ...(await original<typeof import('node:os')>()), homedir: () => home }))
    const { daemon_services } = await import('../src/daemon/services')

    const services = await daemon_services()({} as HostContext)
    const freetube = services.tables!.freetube!.methods as FreetubeMethods

    expect(freetube.find_freetube_folders()).toEqual([folder])
    expect(freetube.read_freetube_folder(folder).subscriptions).toEqual([{ id: 'UC1', name: 'Cool', thumbnail: '' }])
    expect(() => freetube.read_freetube_folder('/etc')).toThrow('/etc holds no FreeTube data.')
    await services.stop()
    vi.doUnmock('node:os')
  })
})
