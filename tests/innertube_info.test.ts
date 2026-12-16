// What getInfo reads from youtube.js's answer, shaped as the IOS client gives it.
import { describe, it, expect, vi } from 'vitest'

const info = {
  basic_info: { id: 'v1', title: 'How do vaccines work?', channel: null, channel_id: 'UCsooa4yRKGN_zEE8iknghZA', author: 'TED-Ed', duration: 300, thumbnail: [] },
  secondary_info: { owner: { author: { id: 'UCsooa4yRKGN_zEE8iknghZA', thumbnails: [] } } },
  primary_info: {},
  streaming_data: { formats: [], adaptive_formats: [] },
}
vi.mock('youtubei.js', () => ({ Innertube: { create: async () => ({ getInfo: async () => info, session: {} }) } }))
vi.mock('../src/web/utils/youtube_fetch', () => ({ can_reach_youtube: () => false, youtube_fetch: vi.fn() }))

const { getInfo } = await import('../src/web/plugins/youtubejs/innertube')

describe('getInfo', () => {
  it("reads the channel's id when basic_info.channel is empty", async () => {
    expect(await getInfo('v1')).toMatchObject({ channel_id: 'UCsooa4yRKGN_zEE8iknghZA', channel_name: 'TED-Ed' })
  })

  it("falls back to the owner block's id", async () => {
    info.basic_info.channel_id = undefined as never
    expect((await getInfo('v1')).channel_id).toBe('UCsooa4yRKGN_zEE8iknghZA')
  })
})
