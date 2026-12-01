// This device's copies of YouTube's data, such as a channel's videos and its details, kept in the page's own IndexedDB
// so every host keeps them alike; they never sync or go into a backup, since YouTube hands them out again. Each entry is
// a document under a prefixed id, such as channelcache-<channel> or metadata-video-<id>, read by its id or a range of them.

// ── Documents ────────────────────────────────────────────────────────────────

export interface CachedDocument {
  _id: string
  _rev?: string
}

export type Kept<Document> = Document & { _id: string, _rev: string }

export interface CacheRow<Document> {
  id: string
  doc?: Kept<Document>
}

export class NotCachedError extends Error {
  readonly status = 404
  constructor(id: string) {
    super(`Not cached: ${id}`)
  }
}

export interface CacheStore {
  get<Document>(id: string): Promise<Kept<Document>>
  put<Document>(document: Document & CachedDocument): Promise<{ ok: true, id: string, rev: string }>
  // The entries whose ids fall from startkey to endkey, in order; their documents when asked for.
  allDocs<Document>(options: { startkey: string, endkey: string, include_docs?: boolean }): Promise<{ rows: CacheRow<Document>[] }>
  bulkDocs<Document>(documents: (Document & CachedDocument)[]): Promise<{ ok: true, id: string, rev: string }[]>
  clear(): Promise<void>
}

// The revision is only there for callers written against PouchDB, so every copy is revision "1".
const kept = <Document>(document: Document & CachedDocument): Kept<Document> => ({ ...document, _rev: '1' })

// ── Memory ───────────────────────────────────────────────────────────────────

// For a page without IndexedDB, such as a test's, kept as long as the page.
export function memory_cache(): CacheStore {
  const entries = new Map<string, unknown>()
  const put = async <Document>(document: Document & CachedDocument) => {
    entries.set(document._id, kept(document))
    return { ok: true as const, id: document._id, rev: '1' }
  }
  return {
    get: async <Document>(id: string) => {
      const found = entries.get(id)
      if (!found) throw new NotCachedError(id)
      return found as Kept<Document>
    },
    put,
    allDocs: async <Document>({ startkey, endkey, include_docs }: { startkey: string, endkey: string, include_docs?: boolean }) => ({
      rows: [...entries.keys()].filter((id) => id >= startkey && id <= endkey).sort().map((id) => ({ id, ...(include_docs ? { doc: entries.get(id) as Kept<Document> } : {}) })),
    }),
    bulkDocs: async (documents) => Promise.all(documents.map(put)),
    clear: async () => entries.clear(),
  }
}

// ── IndexedDB ────────────────────────────────────────────────────────────────

const store_name = 'documents'

function request_of<Result>(request: IDBRequest<Result>): Promise<Result> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
}

function done(transaction: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    transaction.oncomplete = () => resolve()
    transaction.onerror = () => reject(transaction.error)
    transaction.onabort = () => reject(transaction.error)
  })
}

export function indexed_db_cache(database_name: string): CacheStore {
  let opening: Promise<IDBDatabase> | null = null
  const open = (): Promise<IDBDatabase> => {
    opening ??= new Promise((resolve, reject) => {
      const request = indexedDB.open(database_name, 1)
      request.onupgradeneeded = () => request.result.createObjectStore(store_name, { keyPath: '_id' })
      request.onsuccess = () => resolve(request.result)
      request.onerror = () => reject(request.error)
    })
    return opening
  }
  const write = async <Document>(documents: (Document & CachedDocument)[]) => {
    const transaction = (await open()).transaction(store_name, 'readwrite')
    for (const document of documents) transaction.objectStore(store_name).put(kept(document))
    await done(transaction)
    return documents.map((document) => ({ ok: true as const, id: document._id, rev: '1' }))
  }
  return {
    get: async <Document>(id: string) => {
      const found = await request_of((await open()).transaction(store_name).objectStore(store_name).get(id))
      if (!found) throw new NotCachedError(id)
      return found as Kept<Document>
    },
    put: async (document) => (await write([document]))[0]!,
    allDocs: async <Document>({ startkey, endkey, include_docs }: { startkey: string, endkey: string, include_docs?: boolean }) => {
      const store = (await open()).transaction(store_name).objectStore(store_name)
      const range = IDBKeyRange.bound(startkey, endkey)
      if (!include_docs) return { rows: ((await request_of(store.getAllKeys(range))) as string[]).map((id) => ({ id })) }
      const documents = (await request_of(store.getAll(range))) as Kept<Document>[]
      return { rows: documents.map((doc) => ({ id: doc._id, doc })) }
    },
    bulkDocs: write,
    clear: async () => {
      const transaction = (await open()).transaction(store_name, 'readwrite')
      transaction.objectStore(store_name).clear()
      await done(transaction)
    },
  }
}

// ── This page's ──────────────────────────────────────────────────────────────

let current: CacheStore | null = null

export function cache(): CacheStore {
  current ??= typeof indexedDB === 'undefined' ? memory_cache() : indexed_db_cache('x-stream-cache')
  return current
}

// A test's own store in place of the page's.
export function set_cache(store: CacheStore | null): void {
  current = store
}
