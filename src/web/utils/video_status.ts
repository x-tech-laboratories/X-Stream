// Whether a video is unwatched, part watched or watched, from its watch history.

import { resume_point } from '../services/resume'

export type VideoStatus = 'Unwatched' | 'In progress' | 'Watched'

// A watched video left where it would resume is in progress; one never opened is unwatched.
export function video_status(watched: boolean, progress = 0, duration = 0): VideoStatus {
  if (!watched) return 'Unwatched'
  return resume_point(progress, duration) > 0 ? 'In progress' : 'Watched'
}

export const video_statuses: VideoStatus[] = ['Unwatched', 'In progress', 'Watched']
