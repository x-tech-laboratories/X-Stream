// The Published and Views columns every list of videos shares, each sorting by its value and filtering by ranges.

import type { TableColumn, TableRange } from '@x-tech-laboratories/x-app/web/react/table'
import { age_seconds, view_count } from './age'

interface DatedVideo { publishedAt?: string; publishedText?: string }
interface ViewedVideo { viewCount?: number; viewCountText?: string }

const DAY = 86_400

// When a video came out, in epoch seconds, worked out from its date or YouTube's "3 weeks ago"; unknown is null.
export function published_seconds(video: DatedVideo, now = Date.now()): number | null {
  const age = age_seconds(video, now)
  return Number.isFinite(age) ? Math.round(now / 1000 - age) : null
}

// Ranges back from now, measured when the filter is applied.
const ago = (days: number) => () => Math.round(Date.now() / 1000) - days * DAY

export const published_ranges: TableRange[] = [
  { label: 'Today', from: ago(1) },
  { label: 'This week', from: ago(7) },
  { label: 'This month', from: ago(30) },
  { label: 'This year', from: ago(365) },
  { label: 'Older than a year', to: ago(365) },
]

export const view_ranges: TableRange[] = [
  { label: 'Under 1K', to: 1_000 },
  { label: '1K to 100K', from: 1_000, to: 100_000 },
  { label: '100K to 1M', from: 100_000, to: 1_000_000 },
  { label: 'Over 1M', from: 1_000_000 },
]

export function published_column<Video extends DatedVideo>(options: Partial<TableColumn<Video>> = {}): TableColumn<Video> {
  return {
    label: 'Published',
    id: 'published',
    cell: video => video.publishedText ?? '',
    text: video => video.publishedText ?? '',
    sort: video => published_seconds(video),
    ranges: published_ranges,
    range_input: 'date',
    groupable: false,
    ...options,
  }
}

export function views_column<Video extends ViewedVideo>(text: (video: Video) => string = video => video.viewCountText ?? '', options: Partial<TableColumn<Video>> = {}): TableColumn<Video> {
  return {
    label: 'Views',
    id: 'views',
    cell: text,
    text,
    sort: video => view_count(video),
    ranges: view_ranges,
    range_input: 'number',
    groupable: false,
    ...options,
  }
}
