// Fills in the channel of watched videos an older version stored without one, asking YouTube a few at a time.

import { getWatchesWithoutChannel, setWatchChannel } from '../db/index'
import { pluginManager } from '../plugins/manager'

const BATCH_SIZE = 3

// Gives back how many it filled in; a video YouTube no longer gives, or gives without a channel, stays as it is.
export async function repair_watch_channels(): Promise<number> {
  const video_ids = await getWatchesWithoutChannel()
  let repaired = 0
  for (let i = 0; i < video_ids.length; i += BATCH_SIZE) {
    await Promise.allSettled(video_ids.slice(i, i + BATCH_SIZE).map(async video_id => {
      const info = await pluginManager.getActive().getVideoInfo(video_id)
      if (!info.channelId) return
      await setWatchChannel(video_id, info.channelId, info.channelName)
      repaired += 1
    }))
  }
  return repaired
}
