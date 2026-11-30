// 演示音源：不联网、不含任何真实歌曲。封面和音频都在浏览器里现场合成。
import type { Loaded, LyricLine, MusicSource, Platform, SearchPage, Track } from '../lib/types'

const NAMES: [string, string, string][] = [
  ['晨雾电台', '纸船乐队', '城市边缘'],
  ['第七个路口', '南屿', '夜行手记'],
  ['玻璃海', '白昼实验室', '潮汐表'],
  ['慢车', '纸船乐队', '城市边缘'],
  ['橘色信号', '林未', '橘色信号'],
  ['雨停之前', '南屿', '夜行手记'],
  ['折叠星期天', '白昼实验室', '潮汐表'],
  ['像素花园', '八比特先生', '低保真练习'],
  ['回声', '林未', '橘色信号'],
  ['末班地铁', '纸船乐队', '城市边缘'],
  ['长街', '南屿 / 林未', '合作单曲'],
  ['温差', '白昼实验室', '潮汐表'],
  ['晚风备忘录', '八比特先生', '低保真练习'],
  ['蓝色房间', '林未', '橘色信号'],
  ['候鸟', '南屿', '夜行手记'],
  ['静电', '八比特先生', '低保真练习'],
]

const hash = (s: string) => {
  let h = 2166136261
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619)
  return h >>> 0
}

// 占位封面：按名字从几套配色和几种版式里各挑一个，画成一张像唱片封套的图。
// 配色是成套挑好的（深底 + 主色 + 点缀色），不随机取色，所以不会出现脏颜色。
const PALETTES: [string, string, string, string][] = [
  ['#1b1026', '#e86a92', '#f6c9b3', '#fff4e8'], // 夜玫瑰
  ['#0f1c2e', '#3f7cd6', '#a9d6ff', '#f3f8ff'], // 深海蓝
  ['#1f1710', '#d98a3d', '#f5d7a1', '#fff8ea'], // 琥珀
  ['#0e211c', '#2fa58a', '#b8ecd7', '#f1fff9'], // 松石
  ['#241225', '#9b5de5', '#f2b5ff', '#fdf3ff'], // 紫藤
  ['#22110f', '#d9523f', '#ffc2a8', '#fff3ec'], // 赭红
  ['#141a24', '#8d9bb5', '#dfe6f2', '#ffffff'], // 银灰
  ['#1a1d10', '#a4b23c', '#eef0b0', '#fcffe9'], // 橄榄
]

/** 按名字生成一张占位封面（SVG data 地址） */
export function gradientCover(seed: string): string {
  const h = hash(seed || '·')
  const [bg, main, soft, light] = PALETTES[h % PALETTES.length]
  const kind = (h >>> 5) % 4
  const r = (n: number, lo: number, hi: number) => lo + ((h >>> n) % 1000) / 1000 * (hi - lo)
  const glyph = [...(seed.trim() || '♪')][0].replace(/[<>&"']/g, '♪')
  let art = ''
  if (kind === 0) {
    // 日出：一轮大圆压在地平线上，下面几道渐细的横纹
    const cy = r(7, 150, 178)
    const lines = Array.from({ length: 6 }, (_, i) => `<rect x="0" y="${cy + 14 + i * 20}" width="300" height="${11 - i * 1.6}" fill="${bg}"/>`).join('')
    art = `<circle cx="150" cy="${cy}" r="${r(11, 82, 98)}" fill="url(#m)"/>${lines}`
  } else if (kind === 1) {
    // 唱片：偏出画面的同心圆
    const cx = r(7, 190, 250), cy = r(13, 190, 250)
    art = Array.from({ length: 9 }, (_, i) => `<circle cx="${cx}" cy="${cy}" r="${30 + i * 24}" fill="none" stroke="${i % 3 === 0 ? soft : main}" stroke-width="${i % 3 === 0 ? 2.2 : 1}" opacity="${0.85 - i * 0.07}"/>`).join('') + `<circle cx="${cx}" cy="${cy}" r="16" fill="${soft}"/>`
  } else if (kind === 2) {
    // 斜带：三条宽窄不一的斜向色带
    const a = r(9, -34, -22)
    art = `<g transform="rotate(${a} 150 150)"><rect x="-80" y="${r(3, 70, 96)}" width="460" height="64" fill="url(#m)"/><rect x="-80" y="${r(15, 152, 170)}" width="460" height="22" fill="${soft}" opacity=".9"/><rect x="-80" y="${r(17, 190, 204)}" width="460" height="6" fill="${light}" opacity=".8"/></g>`
  } else {
    // 拱门：一道拱形加一个小圆点
    const x = r(7, 84, 110)
    art = `<path d="M${x} 300V${150}a${150 - x} ${150 - x} 0 0 1 ${2 * (150 - x)} 0V300z" fill="url(#m)"/><circle cx="${r(13, 52, 76)}" cy="${r(15, 54, 84)}" r="13" fill="${soft}"/>`
  }
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 300"><defs><linearGradient id="m" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${soft}"/><stop offset="1" stop-color="${main}"/></linearGradient><radialGradient id="v" cx="30%" cy="18%" r="95%"><stop offset="0" stop-color="${main}" stop-opacity=".34"/><stop offset="1" stop-color="${bg}" stop-opacity="0"/></radialGradient></defs><rect width="300" height="300" fill="${bg}"/><rect width="300" height="300" fill="url(#v)"/>${art}<text x="22" y="46" font-family="'Songti SC','Noto Serif SC',Georgia,serif" font-size="30" font-weight="700" fill="${light}" opacity=".92">${glyph}</text><rect x="22" y="58" width="22" height="2" fill="${light}" opacity=".7"/></svg>`
  return `data:image/svg+xml,${encodeURIComponent(svg)}`
}

const TRACKS: Track[] = NAMES.map(([title, artist, album], i) => ({
  id: `demo:${i + 1}`,
  title,
  artists: artist.split(' / '),
  album,
  duration: 36,
  cover: gradientCover(album),
  platform: '演示',
}))

// 开发时拍宣传片用：把真实的歌曲信息从外面注入进来（`window.__promo`）。
// 生产构建里 import.meta.env.DEV 是常量 false，这段会被整个去掉。
type Promo = { tracks?: Track[]; platforms?: Platform[] }
const promo: Promo | undefined = import.meta.env.DEV
  ? (globalThis as unknown as { __promo?: Promo }).__promo
  : undefined
const CATALOG: Track[] = promo?.tracks?.length ? promo.tracks : TRACKS
/** 正在拍宣传片：界面按已登录的样子显示，但音源仍是本地的 */
export const promoMode = !!promo

/** 合成一段小旋律，返回 WAV */
function synth(seed: number, seconds = 36): Blob {
  const rate = 22050
  const n = rate * seconds
  const pcm = new Int16Array(n)
  const scale = [0, 2, 4, 7, 9, 12, 14, 16]
  const root = 196 * Math.pow(2, (seed % 7) / 12)
  const beat = 0.3 + (seed % 3) * 0.04
  let r = seed || 1
  const rnd = () => ((r = (Math.imul(r, 1103515245) + 12345) >>> 0) / 4294967296)
  const notes: number[] = []
  for (let i = 0; i < Math.ceil(seconds / beat); i++) notes.push(scale[Math.floor(rnd() * scale.length)])
  for (let i = 0; i < n; i++) {
    const t = i / rate
    const k = Math.floor(t / beat)
    const local = t - k * beat
    const f = root * Math.pow(2, notes[k] / 12)
    const env = Math.exp(-local * 5) * Math.min(1, local * 200)
    const bassF = root / 2 * Math.pow(2, scale[Math.floor(k / 8) % 4] / 12)
    const lead = Math.sin(2 * Math.PI * f * t) + 0.3 * Math.sin(4 * Math.PI * f * t)
    const bass = Math.sin(2 * Math.PI * bassF * t)
    const fade = Math.min(1, t / 0.5, (seconds - t) / 1.5)
    pcm[i] = Math.max(-1, Math.min(1, (lead * env * 0.32 + bass * 0.16) * fade)) * 32767
  }
  const header = new DataView(new ArrayBuffer(44))
  const w = (o: number, s: string) => [...s].forEach((c, j) => header.setUint8(o + j, c.charCodeAt(0)))
  w(0, 'RIFF'); header.setUint32(4, 36 + n * 2, true); w(8, 'WAVEfmt ')
  header.setUint32(16, 16, true); header.setUint16(20, 1, true); header.setUint16(22, 1, true)
  header.setUint32(24, rate, true); header.setUint32(28, rate * 2, true)
  header.setUint16(32, 2, true); header.setUint16(34, 16, true); w(36, 'data'); header.setUint32(40, n * 2, true)
  return new Blob([header, pcm], { type: 'audio/wav' })
}

const LINES = ['这是一首演示曲目', '旋律由浏览器现场合成', '封面也是即时生成的', '登录 Telegram 之后', '这里会显示真正的歌词', '逐行滚动', '点任意一行可以跳转', '感谢收听']

const urls = new Map<string, string>()
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))

export const mockSource: MusicSource = {
  name: '演示',
  platforms: promo?.platforms ?? [{ id: 'demo', name: '演示曲库' }],
  async search(query, page = 1): Promise<SearchPage> {
    await wait(220)
    if (promo) return { tracks: CATALOG.slice(0, 8), page, pages: 1 }
    const q = query.trim().toLowerCase()
    const hit = CATALOG.filter((t) => !q || `${t.title} ${t.artists.join(' ')} ${t.album}`.toLowerCase().includes(q))
    const list = hit.length ? hit : CATALOG
    const size = 8
    return { tracks: list.slice((page - 1) * size, page * size), page, pages: Math.max(1, Math.ceil(list.length / size)) }
  },
  async load(track, onProgress): Promise<Loaded> {
    let url = urls.get(track.id)
    if (!url) {
      for (const p of [0.3, 0.7]) { onProgress?.(p); await wait(120) }
      url = URL.createObjectURL(synth(hash(track.id), promo ? Math.max(20, track.duration ?? 36) : 36))
      urls.set(track.id, url)
    }
    onProgress?.(1)
    return { url }
  },
  async download(track, onProgress) {
    // 拍片时让进度环走完一圈，看得清
    if (promo) for (let i = 1; i <= 12; i++) { onProgress?.(i / 13); await wait(70) }
    const { url } = await this.load(track, onProgress)
    return (await fetch(url)).blob()
  },
  async lyrics(): Promise<LyricLine[]> {
    return LINES.map((text, i) => ({ t: 1 + i * 4.3, text }))
  },
}

export const demoTracks = TRACKS
