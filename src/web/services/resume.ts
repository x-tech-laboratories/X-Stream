// Where a video resumes, and how often the playhead is saved while it plays.

import type { PlayMoment } from '../components/SabrPlayer/SabrPlayer'

// Past the first 5 seconds and more than 10 before the end; a live or unknown length starts at the start.
export function resume_point(progress: number, duration: number): number {
  return duration > 0 && progress > 5 && progress < duration - 10 ? progress : 0
}

// Saves every interval while playing, at once on a pause, a seek or leaving, and 0 at the end.
export function progress_saver(save: (seconds: number) => void, interval_ms = 10_000, now: () => number = Date.now): (seconds: number, moment: PlayMoment) => void {
  let saved_at = now()
  return (seconds, moment) => {
    if (moment === 'tick' && now() - saved_at < interval_ms) return
    saved_at = now()
    save(moment === 'end' ? 0 : seconds)
  }
}
