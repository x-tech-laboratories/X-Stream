import { describe, it, expect, beforeEach } from 'vitest'
import { memory_store } from './memory_store.ts'

const { cache: db, clear } = memory_store()

const { getStaleChannelIds, setCachedChannelVideos, CHANNEL_CACHE_TTL_MS } =
  await import('../src/web/db/index')

async function reset() {
  clear()
}

describe('getStaleChannelIds', () => {
  beforeEach(reset)

  it('treats a channel with no cache as stale', async () => {
    expect(await getStaleChannelIds(['ch1'])).toEqual(new Set(['ch1']))
  })

  it('treats a freshly cached channel as fresh', async () => {
    await setCachedChannelVideos('ch1', [])
    expect(await getStaleChannelIds(['ch1'])).toEqual(new Set())
  })

  it('treats a cache older than the TTL as stale', async () => {
    await setCachedChannelVideos('ch1', [])
    const doc = await db.get<{ fetchedAt: string }>('channelcache-ch1')
    await db.put({
      ...doc,
      fetchedAt: new Date(Date.now() - CHANNEL_CACHE_TTL_MS - 60_000).toISOString(),
    })
    expect(await getStaleChannelIds(['ch1'])).toEqual(new Set(['ch1']))
  })

  it('distinguishes fresh from stale across several channels', async () => {
    await setCachedChannelVideos('fresh', [])
    await setCachedChannelVideos('old', [])
    const doc = await db.get<{ fetchedAt: string }>('channelcache-old')
    await db.put({ ...doc, fetchedAt: new Date(Date.now() - 86_400_000).toISOString() })

    const stale = await getStaleChannelIds(['fresh', 'old', 'never-cached'])
    expect(stale).toEqual(new Set(['old', 'never-cached']))
  })

  it('treats an unparseable timestamp as stale rather than trusting it', async () => {
    await setCachedChannelVideos('ch1', [])
    const doc = await db.get<{ fetchedAt: string }>('channelcache-ch1')
    await db.put({ ...doc, fetchedAt: 'not a date' })
    expect(await getStaleChannelIds(['ch1'])).toEqual(new Set(['ch1']))
  })
})

