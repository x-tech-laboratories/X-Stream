// @vitest-environment node
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

import { freetube_read_data, freetube_scan, parse_database } from '../src/daemon/freetube'

function data_folder(files: Record<string, string>): string {
  const folder = mkdtempSync(join(tmpdir(), 'x-stream-freetube-'))
  for (const [name, text] of Object.entries(files)) writeFileSync(join(folder, name), text)
  return folder
}

describe('FreeTube import', () => {
  it('reads both a JSON array and one object per line', () => {
    expect(parse_database('[{"a":1},{"a":2}]')).toHaveLength(2)
    expect(parse_database('{"a":1}\n{"a":2}\n')).toHaveLength(2)
    expect(parse_database('{"a":1}')).toHaveLength(1)
  })

  it('finds the data folders that hold a profiles file', () => {
    const home = mkdtempSync(join(tmpdir(), 'x-stream-home-'))
    mkdirSync(join(home, '.config', 'FreeTube'), { recursive: true })
    writeFileSync(join(home, '.config', 'FreeTube', 'profiles.db'), '')
    mkdirSync(join(home, 'snap', 'freetube', 'current', '.config', 'FreeTube'), { recursive: true })

    expect(freetube_scan(home)).toEqual([join(home, '.config', 'FreeTube')])
  })

  it('reads subscriptions once each, across profiles', () => {
    const folder = data_folder({
      'profiles.db': [
        JSON.stringify({ subscriptions: [{ id: 'UC1', name: 'One', thumbnail: 'https://yt3.ggpht.com/1' }, { id: 'UC2', name: 'Two' }] }),
        JSON.stringify({ subscriptions: [{ id: 'UC1', name: 'One again' }, { id: 'UC3' }] }),
      ].join('\n'),
    })

    expect(freetube_read_data(folder).subscriptions).toEqual([
      { id: 'UC1', name: 'One', thumbnail: 'https://yt3.ggpht.com/1' },
      { id: 'UC2', name: 'Two', thumbnail: '' },
    ])
  })

  it('reads history with a default thumbnail and the watch time as a UTC stamp', () => {
    const now = new Date('2026-11-07T12:00:00.000Z')
    const folder = data_folder({
      'history.db': [
        JSON.stringify({ videoId: 'abc', title: 'A', authorId: 'UC1', author: 'One', lengthSeconds: 61, timeWatched: 1_609_459_200_000, watchProgress: 12.5 }),
        JSON.stringify({ id: 'def', videoThumbnails: [{ url: 'https://i.ytimg.com/x.jpg' }] }),
        JSON.stringify({ title: 'no id' }),
      ].join('\n'),
    })

    expect(freetube_read_data(folder, now).history).toEqual([
      { videoId: 'abc', title: 'A', channelId: 'UC1', channelName: 'One', thumbnail: 'https://i.ytimg.com/vi/abc/hqdefault.jpg', duration: 61, watchedAt: '2021-01-01T00:00:00.000Z', progress: 12.5 },
      { videoId: 'def', title: '', channelId: '', channelName: '', thumbnail: 'https://i.ytimg.com/x.jpg', duration: 0, watchedAt: '2026-11-07T12:00:00.000Z' },
    ])
  })

  it('reads playlists in order with each video once, skipping unnamed ones', () => {
    const folder = data_folder({
      'playlists.db': [
        JSON.stringify({ _id: 'p1', playlistName: 'Mix', description: 'Songs', videos: [
          { videoId: 'b', title: 'B', author: 'Two', authorId: 'UC2', lengthSeconds: 90 },
          { videoId: 'a', title: 'A' },
          { videoId: 'b', title: 'B again' },
          { title: 'no id' },
        ] }),
        JSON.stringify({ _id: 'p2', playlistName: '', videos: [] }),
      ].join('\n'),
    })

    expect(freetube_read_data(folder).playlists).toEqual([{
      id: 'p1',
      title: 'Mix',
      description: 'Songs',
      videos: [
        { videoId: 'b', title: 'B', channelId: 'UC2', channelName: 'Two', thumbnail: 'https://i.ytimg.com/vi/b/hqdefault.jpg', duration: 90 },
        { videoId: 'a', title: 'A', channelId: '', channelName: '', thumbnail: 'https://i.ytimg.com/vi/a/hqdefault.jpg', duration: 0 },
      ],
    }])
  })

  it('reads searches and every profile but the one holding all channels', () => {
    const now = new Date('2026-11-07T12:00:00.000Z')
    const folder = data_folder({
      'search-history.db': [
        JSON.stringify({ _id: ' cats ', lastUpdatedAt: 1_609_459_200_000 }),
        JSON.stringify({ _id: 'dogs' }),
        JSON.stringify({ _id: '  ' }),
      ].join('\n'),
      'profiles.db': [
        JSON.stringify({ _id: 'allChannels', name: 'All Channels', subscriptions: [{ id: 'UC1' }, { id: 'UC2' }] }),
        JSON.stringify({ _id: 'x', name: 'Music', subscriptions: [{ id: 'UC2' }, { name: 'no id' }] }),
        JSON.stringify({ _id: 'y', name: ' ', subscriptions: [{ id: 'UC1' }] }),
      ].join('\n'),
    })

    const data = freetube_read_data(folder, now)
    expect(data.searches).toEqual([{ query: 'cats', searchedAt: '2021-01-01T00:00:00.000Z' }, { query: 'dogs', searchedAt: '2026-11-07T12:00:00.000Z' }])
    expect(data.groups).toEqual([{ name: 'Music', channel_ids: ['UC2'] }])
  })

  it('keeps the last copy of a record, drops a deleted one and skips index lines', () => {
    const rows = parse_database([
      '{"$$indexCreated":{"fieldName":"_id","unique":true}}',
      '{"_id":"a","v":1}',
      '{"_id":"b","v":1}',
      '{"_id":"a","v":2}',
      '{"_id":"b","$$deleted":true}',
    ].join('\n'))
    expect(rows).toEqual([{ _id: 'a', v: 2 }])
  })

  it('does not import a channel dropped from a rewritten profile', () => {
    const folder = data_folder({
      'profiles.db': [
        JSON.stringify({ _id: 'allChannels', name: 'All', subscriptions: [{ id: 'UC1', name: 'One' }, { id: 'UC2', name: 'Two' }] }),
        JSON.stringify({ _id: 'allChannels', name: 'All', subscriptions: [{ id: 'UC2', name: 'Two' }] }),
      ].join('\n'),
    })
    expect(freetube_read_data(folder).subscriptions).toEqual([{ id: 'UC2', name: 'Two', thumbnail: '' }])
  })

  it('reads history without deleted entries and once per video, latest watch', () => {
    const folder = data_folder({
      'history.db': [
        JSON.stringify({ _id: 'h1', videoId: 'v1', title: 'Old', timeWatched: 1_000 }),
        JSON.stringify({ _id: 'h2', videoId: 'v2', title: 'Gone', timeWatched: 2_000 }),
        JSON.stringify({ _id: 'h3', videoId: 'v1', title: 'New', timeWatched: 3_000 }),
        JSON.stringify({ _id: 'h2', $$deleted: true }),
      ].join('\n'),
    })
    const history = freetube_read_data(folder).history
    expect(history.map((entry) => [entry.videoId, entry.title])).toEqual([['v1', 'New']])
  })

  it('reads nothing from a folder without FreeTube files', () => {
    expect(freetube_read_data(data_folder({}))).toEqual({ subscriptions: [], history: [], playlists: [], searches: [], groups: [] })
  })
})
