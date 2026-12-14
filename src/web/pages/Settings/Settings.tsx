// X-Stream's own sections under General in Settings: how lists show, the page it opens on, resuming and remembering
// searches, the channel groups, this device's YouTube cookie, the FreeTube import where this computer's daemon reads
// FreeTube's data, and the video source plugins. The theme, backups and how long the history reaches back are the base's.

import { useState } from 'react'
import type { PageSettingsProps } from '@x-tech-laboratories/x-app/app/web/app_page'
import { host_table } from '@x-tech-laboratories/x-app/app/web/page'
import { Badge } from '@x-tech-laboratories/x-app/web/react/badges'
import { CommitInput } from '@x-tech-laboratories/x-app/web/react/controls'
import { confirm_dialog } from '@x-tech-laboratories/x-app/web/react/dialog'
import { Empty, Loaded, use_resource } from '@x-tech-laboratories/x-app/web/react/states'
import type { SettingsSection } from '@x-tech-laboratories/x-app/web/react/layout'
import { PluginSettings } from '@x-tech-laboratories/x-app/web/react/plugins'
import { SettingRows } from '@x-tech-laboratories/x-app/web/react/setting_rows'
import type { FreetubeData, ImportChoice, ImportCounts } from '../../../shared/library/types'
import type { FreetubeMethods } from '../../../shared/this_computer'
import { stream_settings as stream_specs } from '../../../shared/settings'
import { api, createGroup, deleteGroup, getGroups, renameGroup, subscribe } from '../../db/index'
import { groups_watch } from '../../db/watches'
import { pluginManager } from '../../plugins/manager'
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
  | { status: 'done'; counts: ImportCounts }
  | { status: 'error'; message: string }

type ImportKind = keyof ImportCounts

// Each kind FreeTube keeps, with how it is named in the list and in the summary.
const import_kinds: { kind: ImportKind; label: string; one: string; many: string }[] = [
  { kind: 'subscriptions', label: 'Subscriptions', one: 'subscription', many: 'subscriptions' },
  { kind: 'history', label: 'Watch history', one: 'history entry', many: 'history entries' },
  { kind: 'playlists', label: 'Playlists', one: 'playlist', many: 'playlists' },
  { kind: 'searches', label: 'Search history', one: 'search', many: 'searches' },
  { kind: 'groups', label: 'Profiles, as channel groups', one: 'channel group', many: 'channel groups' },
]

const found_count = (data: FreetubeData, kind: ImportKind): number => (data[kind] ?? []).length

// What came in, such as "3 subscriptions, 1 playlist".
function import_summary(counts: ImportCounts): string {
  const parts = import_kinds.filter(each => counts[each.kind] > 0).map(each => `${counts[each.kind]} ${counts[each.kind] === 1 ? each.one : each.many}`)
  return parts.length > 0 ? parts.join(', ') : 'nothing to import'
}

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
  const [choice, setChoice] = useState<Required<ImportChoice>>({ subscriptions: true, history: true, playlists: true, searches: true, groups: true })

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
    // A kind FreeTube has none of is left out, whatever its box says.
    const chosen = Object.fromEntries(import_kinds.map(({ kind }) => [kind, choice[kind] && found_count(data, kind) > 0])) as Required<ImportChoice>
    setImportState({ status: 'importing' })
    try {
      const counts = await api().import_freetube(data, chosen)
      setImportState({ status: 'done', counts })
      if (chosen.subscriptions) fetch_avatars(data.subscriptions)
    } catch (e) {
      setImportState({ status: 'error', message: (e as Error).message })
    }
  }

  const preview = importState.status === 'preview' ? importState.data : null
  const any_chosen = preview !== null && import_kinds.some(({ kind }) => choice[kind] && found_count(preview, kind) > 0)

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

      {importState.status === 'preview' && preview && (
        <>
          <code className="path">{importState.dir}</code>
          {import_kinds.map(({ kind, label }) => (
            <label key={kind} className="check">
              <input
                type="checkbox"
                checked={choice[kind] && found_count(preview, kind) > 0}
                disabled={found_count(preview, kind) === 0}
                onChange={e => setChoice(before => ({ ...before, [kind]: e.target.checked }))}
              />
              {label} <Badge>{found_count(preview, kind)}</Badge>
            </label>
          ))}
          <div className="toolbar">
            <button type="button" className="accent solid" onClick={handleImport} disabled={!any_chosen}>Import</button>
            <button type="button" onClick={() => setImportState({ status: 'idle' })}>Cancel</button>
          </div>
        </>
      )}

      {importState.status === 'importing' && <p className="muted">Importing…</p>}

      {importState.status === 'done' && (
        <>
          <p className="tone-good">Import complete — {import_summary(importState.counts)}</p>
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
// Channel groups
// ============================================================================

function ChannelGroupsEditor() {
  const groups = use_resource(getGroups, [], { watch: groups_watch })
  const [draft, setDraft] = useState('')

  async function add() {
    const name = draft.trim()
    if (!name) return
    await createGroup(name)
    setDraft('')
  }

  return (
    <div className="stack tight">
      <Loaded resource={groups} lines={2}>
        {found => found.length === 0
          ? <Empty title="No channel groups yet." hint="Make one here, or from a subscribed channel's page." />
          : (
            <ul className="stack tight" aria-label="Channel groups">
              {found.map(group => (
                <li key={group.id} className="toolbar">
                  <CommitInput
                    aria-label={`Name of ${group.name}`}
                    value={group.name}
                    on_commit={event => { const name = event.currentTarget.value.trim(); if (name && name !== group.name) void renameGroup(group.id, name) }}
                  />
                  <Badge title={`${group.channel_ids.length} channels`}>{group.channel_ids.length}</Badge>
                  <button
                    type="button"
                    className="danger"
                    onClick={() => confirm_dialog({
                      title: 'Delete channel group',
                      message: `Delete ${group.name}? Its channels stay subscribed.`,
                      confirm_label: 'Delete group',
                      danger: true,
                      run: () => deleteGroup(group.id),
                    })}
                  >
                    Delete
                  </button>
                </li>
              ))}
            </ul>
          )}
      </Loaded>
      <form className="toolbar" onSubmit={event => { event.preventDefault(); void add() }}>
        <input type="text" aria-label="New group name" placeholder="New group…" value={draft} onChange={event => setDraft(event.target.value)} />
        <button type="submit" disabled={!draft.trim()}>Add group</button>
      </form>
    </div>
  )
}

// ============================================================================
// Sections
// ============================================================================

export function stream_settings({ settings, set_setting }: PageSettingsProps): SettingsSection[] {
  const freetube = host_table<FreetubeMethods>('freetube')
  return [
    {
      id: 'lists',
      heading: 'Lists',
      content: <SettingRows specs={stream_specs} keys={['stream.watched_style', 'stream.startup_page', 'stream.resume_playback', 'stream.remember_searches']} settings={settings} set_setting={set_setting} />,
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
    { id: 'channel-groups', heading: 'Channel groups', hint: 'Sort your subscriptions into groups, and choose one on the Subscriptions and Channels pages.', content: <ChannelGroupsEditor /> },
    ...(freetube ? [{ id: 'freetube', heading: 'Import from FreeTube', hint: "Reads FreeTube's data on this computer.", content: <FreetubeImport freetube={freetube as never} /> }] : []),
    { id: 'plugins', heading: 'Video sources', content: <PluginSettings host={pluginManager.host} heading={null} /> },
  ]
}
