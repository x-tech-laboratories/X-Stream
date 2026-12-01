// The page's requests to YouTube, sent by whichever host it runs on, since a page's cross-origin rules block them:
// the desktop app's main process, the server for a browser, or Android's own HTTP on a phone.

import { page } from '@x-tech-laboratories/x-app/app/web/page'

// Whether this host reaches YouTube for the page; a page whose host is not set up yet reaches nothing.
export function can_reach_youtube(): boolean {
  try {
    return page().outside_fetch !== undefined
  } catch {
    return false
  }
}

function outside_fetch(): NonNullable<ReturnType<typeof page>['outside_fetch']> {
  const fetch = page().outside_fetch
  if (!fetch) throw new Error('This host does not reach YouTube')
  return fetch
}

// ============================================================================
// YouTube payload repairs
// ============================================================================

// Patches two comment payload shapes the parser trips on: a missing avatar, and replies moved to subThreads.
export function repairYouTubePayload(node: unknown): void {
  if (!node || typeof node !== 'object') return
  const obj = node as Record<string, any>

  const mutations = obj.frameworkUpdates?.entityBatchUpdate?.mutations
  if (Array.isArray(mutations)) {
    for (const mutation of mutations) {
      const comment = mutation?.payload?.commentEntityPayload
      if (comment && comment.author && !comment.avatar) {
        comment.avatar = { endpoint: undefined, image: { sources: [] } }
      }
    }
  }

  const replies = obj.commentRepliesRenderer
  if (replies && !replies.contents?.length && Array.isArray(replies.subThreads)) {
    replies.contents = replies.subThreads
  }

  for (const value of Array.isArray(obj) ? obj : Object.values(obj)) {
    repairYouTubePayload(value)
  }
}

// ============================================================================
// Fetch
// ============================================================================

// Its Response body streams as the host receives it, so the player decodes a segment while the rest is still arriving.
export function youtube_stream_fetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  return outside_fetch()(input as string | URL | Request, init)
}

// A fetch sent by the host, with YouTube's JSON repaired on the way.
export async function youtube_fetch(
  input: RequestInfo | URL,
  init?: RequestInit,
): Promise<Response> {
  const response = await outside_fetch()(input as string | URL | Request, init)

  // Only InnerTube responses need repairing, and only JSON ones can be.
  if (!response.headers.get('content-type')?.includes('json')) return response

  const text = await response.text()
  try {
    const data = JSON.parse(text)
    repairYouTubePayload(data)
    return new Response(JSON.stringify(data), {
      status: response.status,
      statusText: response.statusText,
      headers: response.headers,
    })
  } catch {
    return new Response(text, {
      status: response.status,
      statusText: response.statusText,
      headers: response.headers,
    })
  }
}

// ============================================================================
// Links
// ============================================================================

// The desktop window hands new windows to the default browser.
export function openInBrowser(url: string): void {
  window.open(url, '_blank', 'noopener,noreferrer')
}
