// Builds the standalone, updatable youtube.js X-App plugin and packages it into out/plugins/x-stream-youtubejs.zip.

import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { zip_text_files } from '@x-tech-laboratories/x-app/zip'
import { build } from 'vite'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const ytjs_pkg = JSON.parse(readFileSync(resolve(root, 'node_modules/youtubei.js/package.json'), 'utf8'))
const version = ytjs_pkg.version
const out_dir = resolve(root, 'out/plugins/youtubejs')
const dist_dir = resolve(out_dir, 'dist')
const zip_path = resolve(root, 'out/plugins/x-stream-youtubejs.zip')
const youtube_fetch_path = resolve(root, 'src/web/utils/youtube_fetch.ts')

// Redirect youtube_fetch imports to the bare specifier X-Stream shares via share_modules().
const external_youtube_fetch = {
  name: 'external-youtube-fetch',
  enforce: 'pre',
  resolveId(source, importer) {
    if (source === 'x-stream/youtube_fetch') return { id: 'x-stream/youtube_fetch', external: true }
    if (importer && source.endsWith('/youtube_fetch')) {
      const target = resolve(dirname(importer), `${source}.ts`)
      if (target === youtube_fetch_path) return { id: 'x-stream/youtube_fetch', external: true }
    }
    return null
  },
}

await build({
  root,
  configFile: false,
  logLevel: 'warn',
  plugins: [external_youtube_fetch],
  build: {
    outDir: dist_dir,
    emptyOutDir: true,
    minify: true,
    lib: {
      entry: resolve(root, 'src/web/plugins/youtubejs/plugin_entry.ts'),
      formats: ['es'],
      fileName: () => 'web.js',
    },
    rolldownOptions: {
      external: ['x-stream/youtube_fetch'],
      output: {
        codeSplitting: false,
      },
    },
  },
})

const manifest = {
  name: 'x-stream.youtubejs-plugin',
  display_name: `youtube.js ${version}`,
  version,
  type: 'module',
  'x-plugin': {
    web: 'dist/web.js',
  },
}

const manifest_json = `${JSON.stringify(manifest, null, 2)}\n`
mkdirSync(out_dir, { recursive: true })
writeFileSync(resolve(out_dir, 'package.json'), manifest_json)

const web_js = readFileSync(resolve(dist_dir, 'web.js'), 'utf8')
const archive = zip_text_files({
  'package.json': manifest_json,
  'dist/web.js': web_js,
})
writeFileSync(zip_path, archive)

process.stdout.write(`Built ${zip_path} (youtubei.js ${version}, ${(archive.byteLength / 1024).toFixed(1)} kB)\n`)
