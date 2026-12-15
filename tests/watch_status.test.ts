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
