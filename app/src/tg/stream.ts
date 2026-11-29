// 分段下载 + 边下边播。文件按 512KB 一段从 Telegram 取，取到的段既喂给播放器，也攒起来存进本机缓存。
import bigInt from 'big-integer'
import type { Api } from 'telegram'
import { getClient } from './client'

const CHUNK = 512 * 1024
const CACHE = 'audio-v1'
const MAX_OPEN = 4

export interface FileRef { location: Api.TypeInputFileLocation; dcId: number }

class RemoteFile {
  private chunks = new Map<number, Promise<Uint8Array>>()
  private done = 0
  private filling: Promise<string> | null = null
  blobUrl: string | null = null
  blob: Blob | null = null
  readonly count: number
  onProgress?: (ratio: number) => void
  onDownload?: (ratio: number) => void
  get ratio() { return this.done / this.count }

  readonly key: string
  readonly size: number
  readonly mime: string
  private ref: FileRef
  private refresh: () => Promise<FileRef>

  constructor(key: string, size: number, mime: string, ref: FileRef, refresh: () => Promise<FileRef>) {
    this.key = key; this.size = size; this.mime = mime; this.ref = ref; this.refresh = refresh
    this.count = Math.ceil(size / CHUNK)
  }

  chunk(i: number): Promise<Uint8Array> {
    let p = this.chunks.get(i)
    if (!p) {
      p = this.fetchChunk(i)
      p.then(() => { this.done++; this.onProgress?.(this.done / this.count); this.onDownload?.(this.done / this.count) }, () => this.chunks.delete(i))
      this.chunks.set(i, p)
    }
    return p
  }

  private async fetchChunk(i: number, retry = 0): Promise<Uint8Array> {
    const client = await getClient()
    const { Api } = await import('telegram')
    try {
      const r = await client.invoke(new Api.upload.GetFile({ location: this.ref.location, offset: bigInt(i * CHUNK), limit: CHUNK, precise: true }), this.ref.dcId)
      if (!('bytes' in r)) throw new Error('这个文件暂时取不到')
      return new Uint8Array(r.bytes.buffer, r.bytes.byteOffset, r.bytes.byteLength)
    } catch (e) {
      const m = String((e as { errorMessage?: string })?.errorMessage || (e as Error)?.message)
      if (retry < 2 && /FILE_REFERENCE/.test(m)) { this.ref = await this.refresh(); return this.fetchChunk(i, retry + 1) }
      if (retry < 2 && /FLOOD_WAIT_(\d+)/.test(m) && Number(RegExp.$1) <= 8) { await new Promise((r) => setTimeout(r, Number(RegExp.$1) * 1000 + 300)); return this.fetchChunk(i, retry + 1) }
      if (retry < 2 && /timeout|disconnect|network/i.test(m)) return this.fetchChunk(i, retry + 1)
      throw e
    }
  }

  /** 播放器要 [start, end] 这段：返回从 start 到所在分段末尾的数据（可以比请求的短） */
  async range(start: number, end: number | null): Promise<Uint8Array> {
    const i = Math.floor(start / CHUNK)
    const data = await this.chunk(i)
    void this.fill(i + 1)
    const from = start - i * CHUNK
    const to = end == null ? data.length : Math.min(data.length, end - i * CHUNK + 1)
    return data.slice(from, to)
  }

  /** 后台把整首下完（两路并行），存进本机缓存，返回 blob 地址 */
  fill(from = 0): Promise<string> {
    this.filling ??= (async () => {
      const order = [...Array(this.count).keys()].map((k) => (k + from) % this.count)
      let next = 0
      const worker = async () => { while (next < order.length) await this.chunk(order[next++]) }
      await Promise.all([worker(), worker()])
      const parts: Uint8Array[] = []
      for (let i = 0; i < this.count; i++) parts.push(await this.chunk(i))
      const blob = new Blob(parts as BlobPart[], { type: this.mime })
      this.blob = blob
      this.blobUrl = URL.createObjectURL(blob)
      try { await (await caches.open(CACHE)).put(cacheKey(this.key), new Response(blob, { headers: { 'Content-Type': this.mime, 'Content-Length': String(blob.size) } })) } catch { /* 存不下就算了，不影响播放 */ }
      return this.blobUrl
    })()
    this.filling.catch(() => { this.filling = null })
    return this.filling
  }
}

const cacheKey = (key: string) => `/__cached/${encodeURIComponent(key)}`
const open = new Map<string, RemoteFile>()
const blobs = new Map<string, string>()

let swReady: Promise<boolean> | null = null
/** 注册 Service Worker；拿不到（比如隐私模式）就退回"整首下完再播" */
export function initStreaming(): Promise<boolean> {
  swReady ??= (async () => {
    if (!('serviceWorker' in navigator)) return false
    try {
      await navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`)
      navigator.serviceWorker.addEventListener('message', (e) => {
        const d = e.data as { type?: string; key: string; start: number; end: number | null }
        if (d?.type !== 'stream-range') return
        const port = e.ports[0]
        const file = open.get(d.key)
        if (!file) return port.postMessage({ ok: false, status: 404 })
        file.range(d.start, d.end).then(
          (bytes) => port.postMessage({ ok: true, bytes: bytes.buffer, size: file.size, mime: file.mime }, [bytes.buffer as ArrayBuffer]),
          () => port.postMessage({ ok: false, status: 502 }),
        )
      })
      await navigator.serviceWorker.ready
      if (!navigator.serviceWorker.controller) await new Promise<void>((r) => { navigator.serviceWorker.addEventListener('controllerchange', () => r(), { once: true }); setTimeout(r, 3000) })
      return !!navigator.serviceWorker.controller
    } catch { return false }
  })()
  return swReady
}

/** 本机缓存里已经有整首：直接给 blob 地址 */
export async function cachedUrl(key: string): Promise<string | null> {
  const hit = blobs.get(key) ?? open.get(key)?.blobUrl
  if (hit) return hit
  try {
    const res = await (await caches.open(CACHE)).match(cacheKey(key))
    if (!res) return null
    const url = URL.createObjectURL(await res.blob())
    blobs.set(key, url)
    return url
  } catch { return null }
}

/** 给一个远程文件开播放地址。能边下边播就立刻返回，否则等整首下完。 */
export async function streamUrl(key: string, size: number, mime: string, ref: FileRef, refresh: () => Promise<FileRef>, onProgress?: (r: number) => void): Promise<string> {
  let file = open.get(key)
  if (!file) {
    file = new RemoteFile(key, size, mime, ref, refresh)
    open.set(key, file)
    for (const k of [...open.keys()].slice(0, Math.max(0, open.size - MAX_OPEN))) open.delete(k)
  }
  if (file.blobUrl) return file.blobUrl
  file.onProgress = onProgress
  if (await initStreaming()) {
    await file.chunk(0) // 第一段到手再开播，避免播放器空等
    void file.fill(1)
    return `${import.meta.env.BASE_URL}__stream/${encodeURIComponent(key)}`
  }
  return file.fill(0)
}

/** 整首文件：正在边下边播的就等它补全，已经在本机缓存里的直接取 */
export async function fullBlob(key: string, onProgress?: (r: number) => void): Promise<Blob> {
  const file = open.get(key)
  if (file) {
    onProgress?.(file.ratio)
    file.onDownload = onProgress
    await file.fill(0)
    if (file.blob) return file.blob
  }
  const res = await (await caches.open(CACHE)).match(cacheKey(key)).catch(() => undefined)
  if (res) { onProgress?.(1); return res.blob() }
  throw new Error('文件没有取全，请再试一次')
}

/** 把一首歌从本机缓存里清掉（各个音质都清） */
export async function dropCached(id: string) {
  const prefix = cacheKey(`${id}@`)
  for (const k of [...open.keys()]) if (k.startsWith(`${id}@`)) open.delete(k)
  for (const k of [...blobs.keys()]) if (k.startsWith(`${id}@`)) { URL.revokeObjectURL(blobs.get(k)!); blobs.delete(k) }
  try {
    const cache = await caches.open(CACHE)
    for (const req of await cache.keys()) if (new URL(req.url).pathname.includes(prefix)) await cache.delete(req)
  } catch { /* 没有缓存可清 */ }
}
