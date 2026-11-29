// 把音乐 Bot 包装成音源。
// 搜索：内联查询「关键词 平台 音质」，不在聊天里留记录，自带封面。
// 取歌：知道歌曲链接就发 /music 链接 音质；否则把内联结果直接发进与 Bot 的聊天，Bot 会把它改成音频。
import bigInt from 'big-integer'
import { get as idbGet, set as idbSet } from 'idb-keyval'
import type { Api, TelegramClient } from 'telegram'
import type { Loaded, LyricLine, MusicSource, Platform, SearchPage, Track } from '../lib/types'
import { BOT, getClient } from './client'
import { cachedUrl, fullBlob, streamUrl, type FileRef } from './stream'

export type Quality = 'low' | 'high' | 'lossless' | 'hires'
export const QUALITIES: { id: Quality; name: string; note: string }[] = [
  { id: 'low', name: '标准', note: '最省流量' },
  { id: 'high', name: '高品质', note: '推荐，约 8MB 一首' },
  { id: 'lossless', name: '无损', note: '约 30MB 一首' },
  { id: 'hires', name: 'Hi-Res', note: '约 50MB 以上' },
]
export const getQuality = (): Quality => (localStorage.getItem('quality') as Quality) || 'high'
export const setQuality = (q: Quality) => localStorage.setItem('quality', q)

// id 是 Bot 内部的平台名，kw 是搜索时附加的平台词；url 能由歌曲编号拼出链接的平台才有
const PLATFORMS: (Platform & { kw: string; url?: (id: string) => string })[] = [
  { id: 'netease', name: '网易云', kw: '163', url: (id) => `https://music.163.com/song?id=${id}` },
  { id: 'qqmusic', name: 'QQ音乐', kw: 'qq', url: (id) => `https://y.qq.com/n/ryqq/songDetail/${id}` },
  { id: 'kugou', name: '酷狗', kw: 'kugou' },
  { id: 'kuwo', name: '酷我', kw: 'kuwo' },
  { id: 'migu', name: '咪咕', kw: 'migu', url: (id) => `https://h5.nf.migu.cn/app/v4/p/share/song/index.html?id=${id}` },
  { id: 'bilibili', name: 'B站', kw: 'bilibili', url: (id) => `https://www.bilibili.com/video/${id}` },
  { id: 'applemusic', name: 'Apple Music', kw: 'apple' },
  { id: 'spotify', name: 'Spotify', kw: 'spotify', url: (id) => `https://open.spotify.com/track/${id}` },
]
const platformOf = (id: string) => PLATFORMS.find((p) => p.id === id)
const FAIL = /不可用|失败|出错|错误|未找到|找不到|没有找到|无法|不支持|unavailable|failed|error|not found|no result/i

type Msg = Api.Message
interface Ctx { client: TelegramClient; bot: Api.TypeEntityLike; botId: string; api: typeof Api }
let ctx: Promise<Ctx> | null = null
const recent: Msg[] = []
const listeners = new Set<(m: Msg) => void>()

function setup() {
  ctx ??= (async () => {
    const client = await getClient()
    const [{ Api }, { Raw }] = await Promise.all([import('telegram'), import('telegram/events')])
    const bot = await client.getInputEntity(BOT)
    const botId = String((bot as unknown as { userId: unknown }).userId)
    // 监听与 Bot 的聊天里的一切新消息和编辑（包括我方经由 Bot 发出的内联消息）
    client.addEventHandler((u: { message?: Msg }) => {
      const m = u.message
      if (!m || typeof m !== 'object' || String((m.peerId as { userId?: unknown } | undefined)?.userId) !== botId) return
      recent.push(m)
      if (recent.length > 80) recent.shift()
      listeners.forEach((l) => l(m))
    }, new Raw({}))
    // Bot 的文件都在 4 号数据中心，提前连好，第一首歌能少等几秒
    void (client as unknown as { getSender(dc: number): Promise<unknown> }).getSender(4).catch(() => {})
    return { client, bot, botId, api: Api }
  })()
  ctx.catch(() => { ctx = null })
  return ctx
}
export function resetSource() { ctx = null; recent.length = 0; listeners.clear(); fresh.clear() }
export const warmUp = () => void setup().catch(() => {})

const docOf = (m: Msg | undefined) => {
  const d = (m?.media as Api.MessageMediaDocument | undefined)?.document
  return d && 'attributes' in d ? d : null
}
const isAudio = (m: Msg) => !!docOf(m)?.attributes.some((a) => a.className === 'DocumentAttributeAudio')
const fileName = (m: Msg) => (docOf(m)?.attributes.find((a) => a.className === 'DocumentAttributeFilename') as Api.DocumentAttributeFilename | undefined)?.fileName || ''

/** 等聊天里出现"属于这次请求"且满足条件的消息 */
function waitFor(mine: (m: Msg) => boolean, want: (m: Msg) => boolean, mark: number, timeout: number, onIdle?: () => void): Promise<Msg> {
  return new Promise<Msg>((resolve, reject) => {
    let failTimer: ReturnType<typeof setTimeout> | undefined
    const idle = onIdle && setTimeout(onIdle, 8000)
    const timer = setTimeout(() => finish(() => reject(new Error('Bot 没有回应，请稍后再试'))), timeout)
    const finish = (fn: () => void) => { clearTimeout(timer); clearTimeout(failTimer); clearTimeout(idle); listeners.delete(check); fn() }
    const check = (m: Msg) => {
      if (!mine(m)) return
      if (want(m)) return finish(() => resolve(m))
      // 状态消息里出现失败字样：稍等一下（Bot 可能还会重试），仍没结果就报错
      if (!m.media && FAIL.test(m.message || '')) {
        clearTimeout(failTimer)
        const line = (m.message || '').split('\n').filter(Boolean).pop() || '这首歌暂时取不到'
        failTimer = setTimeout(() => finish(() => reject(new Error(line))), 6000)
      }
    }
    listeners.add(check)
    recent.slice(mark).forEach(check)
  })
}

/** 发一条指令，等 Bot 对它的回复 */
async function ask(text: string, want: (m: Msg) => boolean, timeout = 90000): Promise<Msg> {
  const { client, bot } = await setup()
  const mark = recent.length
  const sent = await client.sendMessage(bot, { message: text })
  return waitFor((m) => m.replyTo?.replyToMsgId === sent.id, want, mark, timeout)
}

interface InlineHit { queryId: unknown; resultId: string; at: number }
const fresh = new Map<string, InlineHit>() // 最近搜索到的内联结果，短时间内可以直接发送

function decodeId(raw: string): { platform: string; id: string } | null {
  try {
    const b64 = raw.replace(/^p_/, '').replace(/-/g, '+').replace(/_/g, '/')
    const text = atob(b64 + '='.repeat((4 - (b64.length % 4)) % 4))
    if (!/^[\x20-\x7e]+$/.test(text)) return null
    const [platform, id] = text.split('|')
    return platform && id ? { platform, id } : null
  } catch { return null }
}

function coverSizes(url: string | undefined): [string | undefined, string | undefined] {
  if (!url) return [undefined, undefined]
  const u = url.replace(/^http:/, 'https:')
  if (/music\.126\.net/.test(u)) { const b = u.replace(/\?param=\d+y\d+$/, ''); return [`${b}?param=200y200`, `${b}?param=800y800`] }
  if (/gtimg\.cn|y\.qq\.com/.test(u)) return [u.replace(/R\d+x\d+M/, 'R300x300M'), u.replace(/R\d+x\d+M/, 'R800x800M')]
  if (/mzstatic\.com/.test(u)) return [u.replace(/\/\d+x\d+bb\./, '/300x300bb.'), u.replace(/\/\d+x\d+bb\./, '/900x900bb.')]
  return [u, u]
}

const sameSong = (a: Track, b: Track) => a.id === b.id || (a.title === b.title && a.artists.join('/') === b.artists.join('/') && (a.album || '') === (b.album || ''))

async function inlineSearch(query: string, platform: string, quality: Quality): Promise<Track[]> {
  const { client, bot, api } = await setup()
  const p = platformOf(platform) ?? PLATFORMS[0]
  const r = await client.invoke(new api.messages.GetInlineBotResults({ bot: bot as Api.TypeInputUser, peer: new api.InputPeerSelf(), query: `${query.trim()} ${p.kw} ${quality}`, offset: '' }))
  const tracks: Track[] = []
  for (const item of r.results) {
    const raw = String(item.id)
    if (raw.startsWith('inline_') || !('title' in item) || !item.title) continue
    const desc = ('description' in item && item.description) || ''
    const cut = desc.lastIndexOf(' · ')
    const album = cut >= 0 ? desc.slice(0, cut) : ''
    const artists = (cut >= 0 ? desc.slice(cut + 3) : desc).split('/').map((s) => s.trim()).filter(Boolean)
    const key = decodeId(raw)
    // 有的平台只给一次性的令牌，没有稳定编号：用「歌名|歌手|专辑」当编号
    const id = key ? `${key.platform}:${key.id}` : `${p.id}:~${item.title}|${artists.join('/')}|${album}`
    if (tracks.some((t) => t.id === id)) continue
    const [cover, coverLarge] = coverSizes('thumb' in item && item.thumb && 'url' in item.thumb ? item.thumb.url : undefined)
    tracks.push({ id, title: item.title, artists: artists.length ? artists : ['未知'], album: album || undefined, cover, coverLarge, platform: p.name, q: query.trim() })
    fresh.set(`${id}@${quality}`, { queryId: r.queryId, resultId: raw, at: Date.now() })
  }
  return tracks
}

/** 把内联结果发进与 Bot 的聊天，等它被改成音频 */
async function sendInline(track: Track, quality: Quality): Promise<Msg> {
  const { client, bot, api } = await setup()
  const platform = track.id.split(':')[0]
  const key = `${track.id}@${quality}`
  const attempt = async (hit: InlineHit): Promise<Msg> => {
    const mark = recent.length
    const res = (await client.invoke(new api.messages.SendInlineBotResult({ peer: bot, randomId: bigInt(Date.now()).multiply(1000).add(Math.floor(Math.random() * 1000)), queryId: hit.queryId as never, id: hit.resultId }))) as { updates?: { className: string; id?: number; message?: Msg }[] }
    const msgId = res.updates?.find((u) => u.className === 'UpdateMessageID')?.id ?? res.updates?.find((u) => u.message)?.message?.id
    if (!msgId) throw new Error('发送失败')
    // 8 秒没动静就点一下消息上的"刷新"按钮
    const nudge = () => {
      const m = [...recent].reverse().find((x) => x.id === msgId) ?? res.updates?.find((u) => u.message)?.message
      const data = (m?.replyMarkup as Api.ReplyInlineMarkup | undefined)?.rows?.[0]?.buttons?.[0] as Api.KeyboardButtonCallback | undefined
      if (data?.data) void client.invoke(new api.messages.GetBotCallbackAnswer({ peer: bot, msgId, data: data.data })).catch(() => {})
    }
    return waitFor((m) => m.id === msgId, isAudio, mark, 120000, nudge)
  }
  const cached = fresh.get(key)
  if (cached && Date.now() - cached.at < 45000) {
    try { return await attempt(cached) } catch (e) { if (!/QUERY_ID|RESULT_ID|expired/i.test(String((e as { errorMessage?: string })?.errorMessage || (e as Error)?.message))) throw e }
  }
  // 结果过期了：按当初的关键词重新搜一次，找回同一首
  for (const q of [track.q, `${track.title} ${track.artists[0] ?? ''}`]) {
    if (!q) continue
    const list = await inlineSearch(q, platform, quality)
    const same = list.find((t) => sameSong(t, track))
    const hit = same && fresh.get(`${same.id}@${quality}`)
    if (hit) return attempt(hit)
  }
  throw new Error('在这个平台上找不到这首歌了')
}

export function parseLrc(text: string): LyricLine[] {
  const out: LyricLine[] = []
  for (const raw of text.split(/\r?\n/)) {
    const stamps = [...raw.matchAll(/\[(\d+):(\d+(?:\.\d+)?)\]/g)]
    const line = raw.replace(/\[[^\]]*\]/g, '').trim()
    if (!stamps.length || !line) continue
    for (const s of stamps) out.push({ t: Number(s[1]) * 60 + Number(s[2]), text: line })
  }
  return out.sort((a, b) => a.t - b.t)
}

interface Meta { msgId: number; duration?: number; url?: string }
const metaKey = (t: Track, q: Quality) => `meta:${t.id}@${q}`
const knownUrl = (t: Track, meta?: Meta | null) => {
  if (meta?.url) return meta.url
  const [platform, id] = [t.id.slice(0, t.id.indexOf(':')), t.id.slice(t.id.indexOf(':') + 1)]
  return id.startsWith('~') ? undefined : platformOf(platform)?.url?.(id)
}
const inflight = new Map<string, Promise<Loaded>>()

export const telegramSource: MusicSource = {
  name: 'Telegram',
  platforms: PLATFORMS.map(({ id, name }) => ({ id, name })),

  async search(query, page = 1, platform = 'netease'): Promise<SearchPage> {
    return { tracks: await inlineSearch(query, platform, getQuality()), page, pages: 1 }
  },

  load(track, onProgress): Promise<Loaded> {
    const quality = getQuality()
    const key = `${track.id}@${quality}`
    let p = inflight.get(key)
    if (!p) {
      p = loadTrack(track, key, quality, onProgress)
      inflight.set(key, p)
      void p.finally(() => inflight.delete(key)).catch(() => {})
    }
    return p
  },

  async download(track, onProgress) {
    const key = `${track.id}@${getQuality()}`
    await this.load(track)
    return fullBlob(key, onProgress)
  },

  async lyrics(track): Promise<LyricLine[] | null> {
    const saved = (await idbGet(`lrc:${track.id}`).catch(() => null)) as LyricLine[] | null
    if (saved) return saved
    const meta = (await idbGet(metaKey(track, getQuality())).catch(() => null)) as Meta | null
    const url = knownUrl(track, meta)
    if (!url) return []
    const { client } = await setup()
    let lines: LyricLine[] = []
    try {
      const m = await ask(`/lyric ${url}`, (x) => /\.lrc$/i.test(fileName(x)) || (!!x.replyMarkup && !docOf(x) && (x.message || '').split('\n').length > 6), 25000)
      if (docOf(m)) {
        const buf = (await client.downloadMedia(m, {})) as Uint8Array | undefined
        if (buf) lines = parseLrc(new TextDecoder().decode(buf))
      }
      if (!lines.length) lines = (m.message || '').split('\n').slice(1).filter((s) => s.trim()).map((text) => ({ t: -1, text }))
    } catch { return [] }
    if (lines.length) void idbSet(`lrc:${track.id}`, lines).catch(() => {})
    return lines
  },
}

async function loadTrack(track: Track, key: string, quality: Quality, onProgress?: (r: number) => void): Promise<Loaded> {
  const meta = (await idbGet(metaKey(track, quality)).catch(() => null)) as Meta | null
  const cached = await cachedUrl(key)
  if (cached) { onProgress?.(1); return { url: cached, patch: meta?.duration ? { duration: meta.duration } : undefined } }

  const { client, bot, api } = await setup()
  const fetchMsg = async (id: number) => ((await client.getMessages(bot, { ids: [id] })) as (Msg | undefined)[])[0]
  // 以前取过这首：直接复用那条消息里的文件，不用再麻烦 Bot
  let msg = meta?.msgId ? await fetchMsg(meta.msgId).catch(() => undefined) : undefined
  if (!msg || !isAudio(msg)) {
    const url = knownUrl(track, meta)
    msg = url ? await ask(`/music ${url} ${quality}`, isAudio) : await sendInline(track, quality)
  }
  const msgId = msg.id
  const doc = docOf(msg)!
  const audio = doc.attributes.find((a) => a.className === 'DocumentAttributeAudio') as Api.DocumentAttributeAudio
  // 音频说明里的第一个链接就是歌曲链接，记下来以后取歌词、重新取歌都用它
  const link = (msg.entities?.find((e) => e.className === 'MessageEntityTextUrl') as Api.MessageEntityTextUrl | undefined)?.url
  void idbSet(metaKey(track, quality), { msgId, duration: audio.duration, url: link ?? meta?.url } satisfies Meta).catch(() => {})

  const toRef = (d: Api.Document): FileRef => ({ location: new api.InputDocumentFileLocation({ id: d.id, accessHash: d.accessHash, fileReference: d.fileReference, thumbSize: '' }), dcId: d.dcId })
  const refresh = async () => { const again = docOf(await fetchMsg(msgId)); if (!again) throw new Error('文件已失效'); return toRef(again) }
  const url = await streamUrl(key, Number(doc.size), doc.mimeType || 'audio/mpeg', toRef(doc), refresh, onProgress)
  return { url, patch: { duration: audio.duration || track.duration } }
}
