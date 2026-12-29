// The page's YouTube requests: the sites each host may reach with the headers YouTube insists on, and the fetch the
// YouTube client uses, which repairs YouTube's JSON on the way back.

import { afterEach, describe, expect, it, vi } from 'vitest'
import { set_page_api } from '@x-tech-laboratories/x-app/app/web/page'
import { with_site_headers } from '@x-tech-laboratories/x-app/app/outside_fetch'
import { is_allowed_url } from '@x-tech-laboratories/x-app/electron/fetch'
import type { PageApi } from '@x-tech-laboratories/x-app/app/protocol'

import { youtube_sites } from '../src/shared/youtube'
import { can_reach_youtube, youtube_fetch, youtube_stream_fetch } from '../src/web/utils/youtube_fetch'

function host_with(outside_fetch?: PageApi['outside_fetch']): void {
  set_page_api({ host: 'desktop', calls: {} as PageApi['calls'], device: null, backups: null, on_change: () => () => undefined, ...(outside_fetch ? { outside_fetch } : {}) })
}

afterEach(() => vi.restoreAllMocks())

describe('youtube_sites', () => {
  // InnerTube answers 403 to any cross-origin Origin, an empty one included.
  it('pins Origin and Referer to youtube.com over whatever the page sent', () => {
    const headers = new Headers(with_site_headers([['origin', 'file://'], ['content-type', 'application/json']], youtube_sites))

    expect(headers.get('origin')).toBe('https://www.youtube.com')
    expect(headers.get('referer')).toBe('https://www.youtube.com/')
    expect(headers.get('content-type')).toBe('application/json')
  })

  // The page also runs YouTube's BotGuard script, so only YouTube's own hosts are reached.
  it("reaches YouTube's API, images, BotGuard and video hosts, and nothing else", () => {
    for (const url of ['https://www.youtube.com/youtubei/v1/player', 'https://i.ytimg.com/vi/a/hqdefault.jpg', 'https://jnn-pa.googleapis.com/$rpc', 'https://rr1---sn-abc.googlevideo.com/videoplayback']) {
      expect(is_allowed_url(url, youtube_sites)).toBe(true)
    }
    expect(is_allowed_url('https://example.com/', youtube_sites)).toBe(false)
    expect(is_allowed_url('http://www.youtube.com/', youtube_sites)).toBe(false)
  })
})

describe('youtube_fetch', () => {
  it('reaches YouTube only where the host sends its requests', () => {
    host_with()
    expect(can_reach_youtube()).toBe(false)

    host_with(vi.fn())
    expect(can_reach_youtube()).toBe(true)
  })

  it('repairs a comment payload on the way back', async () => {
    const payload = { frameworkUpdates: { entityBatchUpdate: { mutations: [{ payload: { commentEntityPayload: { author: { displayName: 'a' } } } }] } } }
    host_with(vi.fn(async () => new Response(JSON.stringify(payload), { headers: { 'content-type': 'application/json' } })))

    const repaired = await (await youtube_fetch('https://www.youtube.com/youtubei/v1/next', { method: 'POST', body: '{}' })).json()

    expect(repaired.frameworkUpdates.entityBatchUpdate.mutations[0].payload.commentEntityPayload.avatar).toEqual({ endpoint: undefined, image: { sources: [] } })
  })

  it('leaves an answer that is not JSON as it came, and streams a segment through the host', async () => {
    const outside = vi.fn(async () => new Response('segment', { headers: { 'content-type': 'application/vnd.yt-ump' } }))
    host_with(outside)

    expect(await (await youtube_fetch('https://rr1.googlevideo.com/videoplayback')).text()).toBe('segment')
    expect(await (await youtube_stream_fetch('https://rr1.googlevideo.com/videoplayback', { method: 'POST' })).text()).toBe('segment')
    expect(outside).toHaveBeenLastCalledWith('https://rr1.googlevideo.com/videoplayback', { method: 'POST' })
  })

  it('preserves the request URL when outside_fetch returns a constructed Response', async () => {
    const url = 'https://www.youtube.com/youtubei/v1/player?prettyPrint=false'
    host_with(vi.fn(async () => new Response('{"error":{"code":400}}', { status: 400, headers: { 'content-type': 'application/json' } })))

    const response = await youtube_fetch(url, { method: 'POST', body: '{}' })
    expect(response.status).toBe(400)
    expect(response.url).toBe(url)
  })

  it('says when the host does not reach YouTube', async () => {
    host_with()
    await expect(youtube_fetch('https://www.youtube.com/')).rejects.toThrow('does not reach YouTube')
  })
})
