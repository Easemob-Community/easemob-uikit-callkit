const STORE = 'logs'
const LIMIT = 3000
const fields = [
  'mediaType', 'callId', 'callType', 'action', 'type', 'status', 'state', 'reason', 'code',
  'name', 'message', 'uid', 'duration', 'enabled', 'audioEnabled', 'videoEnabled',
  'core', 'vue3', 'logLevel',
]

function redact(value: string): string {
  return value.slice(0, 4096)
    .replace(/Bearer\s+[^\s"',]+/gi, 'Bearer ***')
    .replace(/((?:token|password|secret|authorization|cookie|appkey)["']?\s*[:=]\s*)(?:"[^"]*"|'[^']*'|[^\s,;&}]+)/gi, '$1***')
    .replace(/https?:\/\/[^\s"']+/gi, '[url]')
    .slice(0, 1000)
}

// Only snapshot diagnostic primitives. Never traverse SDK clients, tracks or signal bodies.
export function formatLog(level: string, message: string, args: unknown[]): string {
  const details = args.slice(0, 6).map(arg => {
    if (typeof arg === 'number' || typeof arg === 'boolean') return arg
    if (typeof arg === 'string') return redact(arg)
    if (!arg || typeof arg !== 'object') return null
    const result: Record<string, unknown> = {}
    for (const key of fields) {
      const value = Object.getOwnPropertyDescriptor(arg, key)?.value
      if (typeof value === 'string') result[key] = redact(value)
      if (typeof value === 'number' || typeof value === 'boolean') result[key] = value
    }
    return result
  })
  const suffix = details.length ? ' ' + JSON.stringify(details).slice(0, 2000) : ''
  return new Date().toISOString() + ' [' + level + '] ' + redact(message).replace(/[\r\n]/g, ' ') + suffix
}

let database: Promise<IDBDatabase> | undefined
function openDatabase(): Promise<IDBDatabase> {
  if (!database) {
    database = new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open('easemob-callkit-v5', 1)
      request.onupgradeneeded = () => request.result.createObjectStore(STORE, { autoIncrement: true })
      request.onerror = () => reject(request.error)
      request.onsuccess = () => {
        const db = request.result
        db.onversionchange = () => {
          db.close()
          database = undefined
        }
        db.onclose = () => { database = undefined }
        resolve(db)
      }
    }).catch(error => {
      database = undefined
      throw error
    })
  }
  return database
}

async function transaction<T>(mode: IDBTransactionMode, run: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await openDatabase()
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, mode)
    const request = run(tx.objectStore(STORE))
    tx.oncomplete = () => resolve(request.result)
    tx.onabort = () => reject(tx.error)
  })
}

let enabled = false
let pending: string[] = []
let writing: Promise<unknown> | undefined
let writeFailed = false

function flush(): void {
  if (writing) return
  if (!pending.length) return
  writing = transaction('readwrite', store => {
    const batch = pending
    pending = []
    const last = batch.pop()!
    for (const line of batch) store.add(line)
    const request = store.add(last)
    // Auto-increment keys are shared across tabs and survive clear().
    request.onsuccess = () => {
      const cutoff = Number(request.result) - LIMIT
      if (cutoff > 0) store.delete(IDBKeyRange.upperBound(cutoff))
    }
    return request
  }).catch(error => {
    pending = []
    enabled = false
    writeFailed = true
    console.warn('[EasemobCallKit] 本地日志写入失败，已暂停记录', error)
  }).finally(() => {
    writing = undefined
    if (pending.length) flush()
  })
}

export function recordLog(level: string, message: string, args: unknown[]): void {
  if (!enabled) return
  try {
    pending.push(formatLog(level, message, args))
    if (pending.length > LIMIT) pending.shift()
    flush()
  } catch {
    // A revoked proxy or malformed SDK argument must not interrupt a call.
  }
}

async function drain(): Promise<void> {
  while (writing) await writing
}

export const callKitLogs = {
  setEnabled(value: boolean): void {
    enabled = value
    if (value) writeFailed = false
  },
  async exportText(): Promise<string> {
    await drain()
    const lines = await transaction('readonly', store => store.getAll())
    if (writeFailed) lines.push('[WARN] 本地日志写入失败，日志可能不完整')
    return lines.join('\n')
  },
  /** Returns false when there are no logs to download. */
  async download(): Promise<boolean> {
    const text = await callKitLogs.exportText()
    if (!text) return false
    const link = document.createElement('a')
    link.href = URL.createObjectURL(new Blob([text], { type: 'text/plain;charset=utf-8' }))
    link.download = `callkit-v5-${Date.now()}.log`
    link.click()
    setTimeout(() => URL.revokeObjectURL(link.href), 1000)
    return true
  },
  async clear(): Promise<void> {
    await drain()
    await transaction('readwrite', store => store.clear())
    writeFailed = false
  },
}
