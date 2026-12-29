// What getInfo reads from youtube.js's answer, shaped as the IOS client gives it.
import { describe, it, expect, vi } from 'vitest'

const info = {
  basic_info: { id: 'v1', title: 'How do vaccines work?', channel: null, channel_id: 'UCsooa4yRKGN_zEE8iknghZA', author: 'TED-Ed', duration: 300, thumbnail: [] },
  secondary_info: { owner: { author: { id: 'UCsooa4yRKGN_zEE8iknghZA', thumbnails: [] } } },
  primary_info: {},
  streaming_data: { formats: [], adaptive_formats: [] },
}
const channelVideos = [
  {
    type: 'LockupView',
    content_id: 'abc123',
    content_image: { image: [{ url: 'https://i.ytimg.com/vi/abc123/hq720.jpg' }] },
    metadata: {
      title: { text: 'Compact views' },
      metadata: {
        metadata_rows: [{ metadata_parts: [{ text: { text: '4M' } }, { text: { text: '5d ago' } }] }],
      },
    },
  },
]
vi.mock('youtubei.js', () => ({
  Innertube: {
    create: async () => ({
      getInfo: async () => info,
      getChannel: async () => ({ getVideos: async () => ({ videos: channelVideos }) }),
      session: {},
    }),
  },
}))
vi.mock('../src/web/utils/youtube_fetch', () => ({ can_reach_youtube: () => false, youtube_fetch: vi.fn() }))

const { getChannelVideos, getInfo } = await import('../src/web/plugins/youtubejs/innertube')

describe('getInfo', () => {
  it("reads the channel's id when basic_info.channel is empty", async () => {
    expect(await getInfo('v1')).toMatchObject({ channel_id: 'UCsooa4yRKGN_zEE8iknghZA', channel_name: 'TED-Ed' })
  })

  it("falls back to the owner block's id", async () => {
    info.basic_info.channel_id = undefined as never
    expect((await getInfo('v1')).channel_id).toBe('UCsooa4yRKGN_zEE8iknghZA')
  })
})

describe('getChannelVideos', () => {
  it('reads compact LockupView view counts without the word "views"', async () => {
    const videos = await getChannelVideos('UCtest', 10)
    expect(videos[0]).toMatchObject({ video_id: 'abc123', view_count_text: '4M', published_text: '5d ago' })
  })
})
