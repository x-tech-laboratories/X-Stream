import { describe, it, expect } from 'vitest'
import { published_column, published_ranges, published_seconds, view_ranges, views_column } from '../src/web/utils/video_columns'

const now = Date.parse('2026-12-16T12:00:00Z')

describe('published_seconds', () => {
  it('reads a date, YouTube\'s "N units ago", or gives null', () => {
    expect(published_seconds({ publishedAt: '2026-12-15T12:00:00Z' }, now)).toBe(now / 1000 - 86_400)
    expect(published_seconds({ publishedText: '2 days ago' }, now)).toBe(now / 1000 - 2 * 86_400)
    expect(published_seconds({}, now)).toBeNull()
  })
})

describe('the shared video columns', () => {
  it('sort Published by when it came out and Views by the count, with ranges to filter by', () => {
    const published = published_column<{ publishedText?: string }>()
    const views = views_column<{ viewCountText?: string }>()
    expect(published.ranges).toBe(published_ranges)
    expect(published.range_input).toBe('date')
    expect(views.sort?.({ viewCountText: '1.2M views' })).toBe(1_200_000)
    expect(views.range_input).toBe('number')
    expect(view_ranges.map(range => range.label)).toEqual(['Under 1K', '1K to 100K', '100K to 1M', 'Over 1M'])
  })

  it('measure "this week" back from when the filter is applied', () => {
    const week = published_ranges.find(range => range.label === 'This week')!
    const from = typeof week.from === 'function' ? week.from() : week.from!
    expect(Math.abs(from - (Date.now() / 1000 - 7 * 86_400))).toBeLessThan(5)
  })

  it('let a page keep its own settings, such as a playlist that never sorts', () => {
    expect(published_column({ sortable: false }).sortable).toBe(false)
  })
})
