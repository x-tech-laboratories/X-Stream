// The YouTube session cookie, kept on this device alone, since it signs in to YouTube: never synced, backed up or shown
// to other programs. One an older version kept in its settings moves here once.

import { browser_storage } from '@x-tech-laboratories/x-app/web/prefs'

import { api } from '../db/index'
import { pluginManager } from '../plugins/manager'

const key = 'x-stream.youtube-cookie'

async function apply_cookie(cookie: string): Promise<void> {
  await Promise.all(pluginManager.list().map(source => source.setCookie?.(cookie)))
}

export function read_sign_in(): string {
  return browser_storage()?.getItem(key) ?? ''
}

// Kept here and handed to the YouTube client at once; an empty one clears it.
export function save_sign_in(cookie: string): void {
  const storage = browser_storage()
  if (cookie) storage?.setItem(key, cookie)
  else storage?.removeItem(key)
  void apply_cookie(cookie)
}

// Takes the cookie an older version kept, unless this device has its own, and hands the kept one to the YouTube client.
export async function load_sign_in(): Promise<void> {
  const old = await api().take_old_youtube_cookie().catch(() => null)
  if (old && !read_sign_in()) browser_storage()?.setItem(key, old)
  const cookie = read_sign_in()
  if (cookie) await apply_cookie(cookie)
}
