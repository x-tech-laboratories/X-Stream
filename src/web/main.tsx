// Starts the page on whichever host it runs: the desktop app, the phone app or a browser. The video source plugins
// are added first; render_app starts them before the pages draw, since pages ask for the active source as they mount.

import './app.css'
import 'shaka-player/dist/controls.css'
import { render_app } from '@x-tech-laboratories/x-app/app/web/app_page'
import { share_modules } from '@x-tech-laboratories/x-app/web/plugin_imports'

import { app } from '../app'
import { use_chrome } from './components/Layout/Layout'
import { getSettings } from './db/index'
import { pages } from './pages'
import { stream_settings } from './pages/Settings/Settings'
import { addPlugins, pluginHost, pluginManager } from './plugins/manager'
import { startRefresher } from './services/refresher'
import * as youtube_fetch_module from './utils/youtube_fetch'
import { load_sign_in } from './utils/youtube_sign_in'

// External video-source plugins import youtube_fetch from the host page rather than bundling X-App's page bridge.
share_modules({ 'x-stream/youtube_fetch': youtube_fetch_module })

await addPlugins().catch((error: unknown) => console.error('Could not add the plugins', error))

await render_app({
  app,
  pages,
  plugins: { host: pluginHost },
  general_settings: stream_settings,
  default_page_setting: 'stream.startup_page',
  use_chrome,
})

// The YouTube client signs in with this device's cookie, and the saved source is in use, falling back to any that works.
void load_sign_in().catch(() => undefined)
pluginHost.watch.subscribe(() => { void load_sign_in().catch(() => undefined) })
getSettings()
  .then(settings => {
    try {
      pluginManager.setActive(settings.activePlugin)
    } catch {
      pluginManager.autoSelect().catch(() => {})
    }
  })
  .catch(() => pluginManager.autoSelect().catch(() => {}))

// Watched videos stored without their channel get it back, once the source is chosen.
setTimeout(() => void import('./services/watch_channels').then(({ repair_watch_channels }) => repair_watch_channels()).catch(() => undefined), 5000)

// Keeps cached channel and video details warm. Starts after a delay and works in small batches, so it never competes
// with what the user is actually loading.
startRefresher()
