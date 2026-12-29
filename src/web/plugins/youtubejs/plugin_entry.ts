// Entry point for the standalone, updatable youtube.js plugin zip loaded by X-App's plugin host.

import { define_plugin } from '@x-tech-laboratories/x-app/plugins'

import ytjsPackage from '../../../../node_modules/youtubei.js/package.json'
import type { XStreamApi } from '../types'
import { YoutubeJsPlugin } from './index'

export default define_plugin<XStreamApi>({
  id: 'x-stream.youtubejs-plugin',
  name: `youtube.js ${ytjsPackage.version}`,
  version: ytjsPackage.version,
  app: 'x-stream',
  kind: 'video_source',
  description: 'Updatable youtube.js video source plugin; overrides the bundled youtube.js without reinstalling X-Stream.',
  start: context => context.provide('video_source', 'youtubejs', new YoutubeJsPlugin()),
})
