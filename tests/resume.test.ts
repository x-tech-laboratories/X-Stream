// Where a video resumes, and how often its playhead is saved.
import { describe, expect, it } from 'vitest'

import { progress_saver, resume_point } from '../src/web/services/resume'

describe('resume_point', () => {
  it('resumes past the first 5 seconds and more than 10 before the end', () => {
    expect(resume_point(120, 600)).toBe(120)
    expect(resume_point(5, 600)).toBe(0)
    expect(resume_point(590, 600)).toBe(0)
    expect(resume_point(120, 0)).toBe(0)
  })
})

describe('progress_saver', () => {
  it('saves every interval while playing, at once on a pause, seek or leave, and 0 at the end', () => {
    let clock = 0
    const saved: number[] = []
    const send = progress_saver(seconds => saved.push(seconds), 10_000, () => clock)

    send(3, 'tick')
    clock = 10_000
    send(13, 'tick')
    clock = 12_000
    send(15, 'tick')
    send(15, 'pause')
    send(40, 'seek')
    send(42, 'leave')
    send(600, 'end')

    expect(saved).toEqual([13, 15, 40, 42, 0])
  })
})
