// How old a video is and how often it was viewed, from YouTube's dates or its own words such as "3 weeks ago" and "1.2M views".

const unit_seconds: Record<string, number> = { second: 1, minute: 60, hour: 3600, day: 86400, week: 604800, month: 2629800, year: 31557600 }

// How long ago a video came out, in seconds: from its date, or roughly from YouTube's "3 weeks ago"; unknown is Infinity.
export function age_seconds(video: { publishedAt?: string; publishedText?: string }, now = Date.now()): number {
  if (video.publishedAt) return (now - Date.parse(video.publishedAt)) / 1000
  const found = video.publishedText?.match(/(\d+)\s+(second|minute|hour|day|week|month|year)s?\s+ago/i)
  return found ? Number(found[1]) * unit_seconds[found[2].toLowerCase()] : Infinity
}

// YouTube's "1.2M views" or "532K views" as a number; unknown is 0.
export function view_count(video: { viewCount?: number; viewCountText?: string }): number {
  if (video.viewCount !== undefined) return video.viewCount
  const found = video.viewCountText?.replace(/,/g, '').match(/([\d.]+)\s*([KMB])?/i)
  if (!found) return 0
  return Math.round(Number(found[1]) * ({ K: 1e3, M: 1e6, B: 1e9 }[found[2]?.toUpperCase() as 'K' | 'M' | 'B'] ?? 1))
}
