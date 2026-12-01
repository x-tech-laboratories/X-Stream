// The desktop app's AppImage and Flatpak bundle, from X-App's preset.

import { electron_builder_config } from '@x-tech-laboratories/x-app/config/electron_builder'

export default electron_builder_config({
  id: 'x-stream',
  name: 'X-Stream',
  app_id: 'com.xtechlaboratories.xstream',
  comment: 'A private YouTube client: subscriptions, playlists and watch history',
  categories: ['AudioVideo', 'Video', 'Network']
})
