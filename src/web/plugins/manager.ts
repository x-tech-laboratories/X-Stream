// Video sources as plugins on X-App's plugin host: each plugin provides a video_source, and the one picked in the
// settings is in use. On/off and each plugin's settings are kept in the synced plugins setting, and Settings'
// Plugins section shows and starts the host.

import { create_plugin_host, type PluginHost, type PluginRecords, type PluginStorage } from '@x-tech-laboratories/x-app/plugins'
import { page_plugin_storage } from '@x-tech-laboratories/x-app/app/web/page'
import { browser_storage } from '@x-tech-laboratories/x-app/web/prefs'
import packageJson from '../../../package.json'
import { app } from '../../app'
import type { VideoPlugin, XStreamApi } from './types'
import { youtubejs_plugin } from './youtubejs/index'

export type { XStreamApi } from './types'

export type XStreamPluginHost = PluginHost<XStreamApi>

export function createPluginManager(host: XStreamPluginHost) {
  let activeId: string | null = null
  // Added (external/updated) plugins take precedence over built-in ones that provide the same source id.
  const ordered = () => {
    const addedIds = new Set(host.list().filter(status => status.source === 'added').map(status => status.manifest.id))
    const all = host.providers('video_source')
    return [
      ...all.filter(provided => addedIds.has(provided.plugin_id)),
      ...all.filter(provided => !addedIds.has(provided.plugin_id)),
    ]
  }
  const sources = () => ordered().map(provided => provided.value)

  return {
    host,
    list: sources,
    get: (id: string) => ordered().find(provided => provided.id === id)?.value,

    setActive(id: string): void {
      if (!ordered().some(provided => provided.id === id)) throw new Error(`Plugin "${id}" is not registered`)
      activeId = id
    },

    // The picked source (preferring an added override over a built-in one), or the first running source.
    getActive(): VideoPlugin {
      const list = ordered()
      const provided = (activeId ? list.find(item => item.id === activeId) : undefined) ?? list[0]
      if (!provided) throw new Error('No plugins registered')
      return provided.value
    },

    async autoSelect(): Promise<VideoPlugin> {
      for (const source of sources()) {
        if (await source.isAvailable()) {
          activeId = source.id
          return source
        }
      }
      throw new Error('No available plugins found')
    },
  }
}

// The plugins X-Stream ships, each defined in its own folder.
export const built_in_plugins = [youtubejs_plugin]

// What this browser kept before the records were synced, moved into the synced setting once.
const old_key = 'x-stream.plugins'
export function synced_storage(): PluginStorage {
  const synced = page_plugin_storage()
  return {
    read: async () => {
      const kept = await synced.read()
      const local = browser_storage()
      const old = local?.getItem(old_key)
      if (!old) return kept
      local?.removeItem(old_key)
      if (kept && Object.keys(kept).length > 0) return kept
      try {
        const records = JSON.parse(old) as PluginRecords
        await synced.write(records)
        return records
      } catch {
        return kept
      }
    },
    write: synced.write,
  }
}

export const pluginHost: XStreamPluginHost = create_plugin_host<XStreamApi>({
  app: { id: 'x-stream', version: packageJson.version },
  kinds: [...(app.plugin_kinds ?? [])],
  storage: synced_storage(),
  on_error: (pluginId, error) => console.warn(`plugin ${pluginId}:`, error),
})

// Singleton — import this everywhere
export const pluginManager = createPluginManager(pluginHost)

// Adds the built-in plugins; render_app starts the host once the page can read the synced records.
export async function addPlugins(): Promise<void> {
  for (const plugin of built_in_plugins) await pluginHost.add(plugin)
}
