// How old a video is and how often it was viewed, from YouTube's dates or its own words such as "3 weeks ago" and "1.2M views".

import { age_of_relative } from '@x-tech-laboratories/x-app/web/format'

// How long ago a video came out, in seconds: from its date, or roughly from YouTube's "3 weeks ago"; unknown is Infinity.
export function age_seconds(video: { publishedAt?: string; publishedText?: string }, now = Date.now()): number {
  if (video.publishedAt) return (now - Date.parse(video.publishedAt)) / 1000
  return (video.publishedText ? age_of_relative(video.publishedText) : undefined) ?? Infinity
}

// YouTube's "1.2M views" or "532K views" as a number; unknown is 0.
export function view_count(video: { viewCount?: number; viewCountText?: string }): number {
  if (video.viewCount !== undefined) return video.viewCount
  const found = video.viewCountText?.replace(/,/g, '').match(/([\d.]+)\s*([KMB])?/i)
  if (!found) return 0
  return Math.round(Number(found[1]) * ({ K: 1e3, M: 1e6, B: 1e9 }[found[2]?.toUpperCase() as 'K' | 'M' | 'B'] ?? 1))
}
