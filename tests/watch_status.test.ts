import { describe, it, expect } from 'vitest'
import { video_total, watch_status } from '../src/web/pages/Channels/Channels'

describe('a channel\'s watch status', () => {
  it('reads YouTube\'s video counts', () => {
    expect(video_total('35 videos')).toBe(35)
    expect(video_total('1,234 videos')).toBe(1234)
    expect(video_total('1.2K videos')).toBe(1200)
    expect(video_total(undefined)).toBeUndefined()
    expect(video_total('No videos')).toBeUndefined()
  })

  it('is unwatched, watched some or all watched', () => {
    expect(watch_status(0, 35)).toBe('Unwatched')
    expect(watch_status(0, undefined)).toBe('Unwatched')
    expect(watch_status(3, 35)).toBe('Watched some')
    expect(watch_status(3, undefined)).toBe('Watched some')
    expect(watch_status(35, 35)).toBe('All watched')
    expect(watch_status(40, 35)).toBe('All watched')
  })
})

describe('a video\'s watch status', () => {
  it('is unwatched, in progress where it would resume, or watched', async () => {
    const { video_status } = await import('../src/web/utils/video_status')
    expect(video_status(false)).toBe('Unwatched')
    expect(video_status(true, 120, 600)).toBe('In progress')
    expect(video_status(true, 0, 600)).toBe('Watched')
    expect(video_status(true, 595, 600)).toBe('Watched')
  })
})

describe('a feed video\'s age', () => {
  it('comes from its date, or roughly from YouTube\'s relative text', async () => {
    const { age_seconds } = await import('../src/web/utils/age')
    const now = Date.parse('2026-12-15T00:00:00Z')
    expect(age_seconds({ publishedAt: '2026-12-14T23:00:00Z' }, now)).toBe(3600)
    expect(age_seconds({ publishedText: '9 hours ago' }, now)).toBe(9 * 3600)
    expect(age_seconds({ publishedText: '3 weeks ago' }, now)).toBe(3 * 604800)
    expect(age_seconds({ publishedText: 'Streamed live' }, now)).toBe(Infinity)
    expect(age_seconds({}, now)).toBe(Infinity)
  })
})

describe('a video\'s views', () => {
  it('come from its count, or from YouTube\'s words', async () => {
    const { view_count } = await import('../src/web/utils/age')
    expect(view_count({ viewCount: 12 })).toBe(12)
    expect(view_count({ viewCountText: '1.2M views' })).toBe(1200000)
    expect(view_count({ viewCountText: '1,234 views' })).toBe(1234)
    expect(view_count({ viewCountText: 'No views' })).toBe(0)
  })
})
