// X-Stream's own sections under General in Settings: how lists show, the page it opens on, this device's YouTube
// cookie, the FreeTube import where this computer's daemon reads FreeTube's data, and the video source plugins. The
// theme, backups and how long the history reaches back are the base's.

import { useState } from 'react'
import type { PageSettingsProps } from '@x-tech-laboratories/x-app/app/web/app_page'
import { host_table } from '@x-tech-laboratories/x-app/app/web/page'
import { Badge } from '@x-tech-laboratories/x-app/web/react/badges'
import { Segmented } from '@x-tech-laboratories/x-app/web/react/controls'
import { SettingRow, type SettingsSection } from '@x-tech-laboratories/x-app/web/react/layout'
import { PluginSettings } from '@x-tech-laboratories/x-app/web/react/plugins'
import type { FreetubeData } from '../../../shared/library/types'
import type { FreetubeMethods } from '../../../shared/this_computer'
import type { StartupPage, WatchedStyle } from '../../../shared/settings'
import { api, subscribe } from '../../db/index'
import { pluginManager } from '../../plugins/manager'
import { STARTUP_PAGES } from '../../types'
import { downloadAvatar } from '../../utils/avatar'
import { read_sign_in, save_sign_in } from '../../utils/youtube_sign_in'
import './Settings.css'

// ============================================================================
// YouTube account
// ============================================================================

function CookieEditor() {
  const [draft, setDraft] = useState(read_sign_in)
  const [saved, setSaved] = useState(() => read_sign_in() !== '')

  function handleSave() {
    const cookie = draft.trim()
    save_sign_in(cookie)
    setSaved(cookie !== '')
  }

  function handleClear() {
    setDraft('')
    save_sign_in('')
    setSaved(false)
  }

  return (
    <>
      <textarea
        className="yt-cookie-input"
        rows={3}
        placeholder="VISITOR_INFO1_LIVE=...; __Secure-1PSID=..."
        aria-label="YouTube session cookie"
        value={draft}
        onChange={e => setDraft(e.target.value)}
        spellCheck={false}
      />
      <div className="toolbar">
        <button type="button" onClick={handleSave} disabled={draft.trim() === ''}>Save cookie</button>
        {saved && <button type="button" onClick={handleClear}>Clear</button>}
        {saved && <Badge tone="good">Cookie saved</Badge>}
      </div>
    </>
  )
}

// ============================================================================
// FreeTube import
// ============================================================================

type ImportPhase =
  | { status: 'idle' }
  | { status: 'scanning' }
  | { status: 'not-found' }
  | { status: 'preview'; dir: string; data: FreetubeData }
  | { status: 'importing' }
  | { status: 'done'; subs: number; hist: number }
  | { status: 'error'; message: string }

// Fetches each imported channel's avatar in the background, one at a time with a pause between.
function fetch_avatars(subscriptions: FreetubeData['subscriptions']): void {
  let plugin
  try { plugin = pluginManager.getActive() } catch { return }
  const source = plugin
  void (async () => {
    for (let i = 0; i < subscriptions.length; i++) {
      if (i > 0) await new Promise<void>(r => setTimeout(r, 800))
      const sub = subscriptions[i]!
      try {
        const info = await source.getChannelInfo(sub.id)
        if (info.avatar) {
          const blob = await downloadAvatar(info.avatar)
          if (blob) await subscribe(sub.id, sub.name, blob)
        }
      } catch { /* skip unreachable channels */ }
    }
  })()
}

function FreetubeImport({ freetube }: { freetube: { [Name in keyof FreetubeMethods]: (...args: Parameters<FreetubeMethods[Name]>) => Promise<ReturnType<FreetubeMethods[Name]>> } }) {
  const [importState, setImportState] = useState<ImportPhase>({ status: 'idle' })
  const [importSubs, setImportSubs] = useState(true)
  const [importHist, setImportHist] = useState(true)

  async function handleScan() {
    setImportState({ status: 'scanning' })
    try {
      const dirs = await freetube.find_freetube_folders()
      const dir = dirs[0]
      if (!dir) { setImportState({ status: 'not-found' }); return }
      setImportState({ status: 'preview', dir, data: await freetube.read_freetube_folder(dir) })
    } catch (e) {
      setImportState({ status: 'error', message: (e as Error).message })
    }
  }

  async function handleImport() {
    if (importState.status !== 'preview') return
    const { data } = importState
    setImportState({ status: 'importing' })
    try {
      const counts = await api().import_freetube(data, { subscriptions: importSubs, history: importHist })
      setImportState({ status: 'done', subs: counts.subscriptions, hist: counts.history })
      if (importSubs && data.subscriptions.length > 0) fetch_avatars(data.subscriptions)
    } catch (e) {
      setImportState({ status: 'error', message: (e as Error).message })
    }
  }

  return (
    <div className="stack tight">
      {(importState.status === 'idle' || importState.status === 'not-found') && (
        <>
          <div><button type="button" onClick={handleScan}>Find FreeTube Data</button></div>
          {importState.status === 'not-found' && (
            <p className="tone-warn">No FreeTube installation found. Install FreeTube or check that it has been run at least once.</p>
          )}
        </>
      )}

      {importState.status === 'scanning' && <p className="muted">Searching for FreeTube data…</p>}

      {importState.status === 'preview' && (
        <>
          <code className="path">{importState.dir}</code>
          <label className="check">
            <input type="checkbox" checked={importSubs} disabled={!importState.data.subscriptions.length} onChange={e => setImportSubs(e.target.checked)} />
            Subscriptions <Badge>{importState.data.subscriptions.length}</Badge>
          </label>
          <label className="check">
            <input type="checkbox" checked={importHist} disabled={!importState.data.history.length} onChange={e => setImportHist(e.target.checked)} />
            Watch history <Badge>{importState.data.history.length}</Badge>
          </label>
          <div className="toolbar">
            <button type="button" className="accent solid" onClick={handleImport} disabled={!importSubs && !importHist}>Import</button>
            <button type="button" onClick={() => setImportState({ status: 'idle' })}>Cancel</button>
          </div>
        </>
      )}

      {importState.status === 'importing' && <p className="muted">Importing…</p>}

      {importState.status === 'done' && (
        <>
          <p className="tone-good">
            Import complete —
            {importState.subs > 0 && ` ${importState.subs} subscription${importState.subs !== 1 ? 's' : ''}`}
            {importState.subs > 0 && importState.hist > 0 && ','}
            {importState.hist > 0 && ` ${importState.hist} history entr${importState.hist !== 1 ? 'ies' : 'y'}`}
            {importState.subs === 0 && importState.hist === 0 && ' nothing to import'}
          </p>
          <div><button type="button" onClick={() => setImportState({ status: 'idle' })}>Import again</button></div>
        </>
      )}

      {importState.status === 'error' && (
        <>
          <p className="tone-bad" role="alert">{importState.message}</p>
          <div><button type="button" onClick={() => setImportState({ status: 'idle' })}>Try again</button></div>
        </>
      )}
    </div>
  )
}

// ============================================================================
// Sections
// ============================================================================

export function stream_settings({ settings, set_setting }: PageSettingsProps): SettingsSection[] {
  const watched = (settings['stream.watched_style'] ?? 'normal') as WatchedStyle
  const startup = (settings['stream.startup_page'] ?? 'subscriptions') as StartupPage
  const freetube = host_table<FreetubeMethods>('freetube')
  return [
    {
      id: 'lists',
      heading: 'Lists',
      content: (
        <>
          <SettingRow label="Previously watched" hint="How videos you have already watched show in lists.">
            <Segmented<WatchedStyle>
              label="Previously watched"
              choices={[{ value: 'normal', label: 'Normal' }, { value: 'dim', label: 'Dim' }, { value: 'hide', label: 'Hide' }]}
              value={watched}
              on_change={style => void set_setting('stream.watched_style', style)}
            />
          </SettingRow>
          <SettingRow label="Startup Page">
            <Segmented<StartupPage>
              label="Startup Page"
              choices={STARTUP_PAGES.map(page => ({ value: page.value, label: page.label }))}
              value={startup}
              on_change={page => void set_setting('stream.startup_page', page)}
            />
          </SettingRow>
        </>
      ),
    },
    {
      id: 'youtube-account',
      heading: 'YouTube Account',
      hint: <>
        Paste your YouTube session cookie to enable high-quality streams (720p+). It is kept on this device only. In a
        browser signed into YouTube, open DevTools → Network → copy the full <code>Cookie:</code> header value from any
        youtube.com request.
      </>,
      content: <CookieEditor />,
    },
    ...(freetube ? [{ id: 'freetube', heading: 'Import from FreeTube', hint: "Reads FreeTube's data on this computer.", content: <FreetubeImport freetube={freetube as never} /> }] : []),
    { id: 'plugins', heading: 'Video sources', content: <PluginSettings host={pluginManager.host} heading={null} /> },
  ]
}
