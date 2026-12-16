import { describe, it, expect, vi } from 'vitest'

const getWatchesWithoutChannel = vi.fn().mockResolvedValue(['v1', 'v2', 'v3', 'v4'])
const setWatchChannel = vi.fn().mockResolvedValue(undefined)
vi.mock('../src/web/db/index', () => ({ getWatchesWithoutChannel, setWatchChannel }))
const getVideoInfo = vi.fn(async (id: string) => {
  if (id === 'v3') throw new Error('gone')
  return { videoId: id, channelId: id === 'v4' ? '' : 'UCsooa4yRKGN_zEE8iknghZA', channelName: 'TED-Ed' }
})
vi.mock('../src/web/plugins/manager', () => ({ pluginManager: { getActive: () => ({ getVideoInfo }) } }))

const { repair_watch_channels } = await import('../src/web/services/watch_channels')

describe('repair_watch_channels', () => {
  it("fills in each video's channel from YouTube, leaving ones it cannot find", async () => {
    expect(await repair_watch_channels()).toBe(2)
    expect(setWatchChannel).toHaveBeenCalledWith('v1', 'UCsooa4yRKGN_zEE8iknghZA', 'TED-Ed')
    expect(setWatchChannel).toHaveBeenCalledWith('v2', 'UCsooa4yRKGN_zEE8iknghZA', 'TED-Ed')
    expect(setWatchChannel).toHaveBeenCalledTimes(2)
  })
})
