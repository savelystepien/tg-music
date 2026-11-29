// 演示音源：不联网、不含任何真实歌曲。封面和音频都在浏览器里现场合成。
import type { Loaded, LyricLine, MusicSource, SearchPage, Track } from '../lib/types'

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

/** 按名字生成一张渐变封面（SVG data 地址） */
export function gradientCover(seed: string): string {
  const h = hash(seed)
  const a = h % 360
  const b = (a + 40 + ((h >> 9) % 80)) % 360
  const x = 20 + ((h >> 5) % 60)
  const y = 20 + ((h >> 13) % 60)
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 300"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="hsl(${a} 72% 56%)"/><stop offset="1" stop-color="hsl(${b} 68% 34%)"/></linearGradient><radialGradient id="r" cx="${x}%" cy="${y}%" r="60%"><stop offset="0" stop-color="#fff" stop-opacity=".38"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient></defs><rect width="300" height="300" fill="url(#g)"/><rect width="300" height="300" fill="url(#r)"/><circle cx="${300 - x * 3}" cy="${300 - y * 2.2}" r="${40 + (h % 50)}" fill="#000" opacity=".12"/></svg>`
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

/** 合成一段 36 秒的小旋律，返回 WAV */
function synth(seed: number): Blob {
  const rate = 22050
  const seconds = 36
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
  platforms: [{ id: 'demo', name: '演示曲库' }],
  async search(query, page = 1): Promise<SearchPage> {
    await wait(220)
    const q = query.trim().toLowerCase()
    const hit = TRACKS.filter((t) => !q || `${t.title} ${t.artists.join(' ')} ${t.album}`.toLowerCase().includes(q))
    const list = hit.length ? hit : TRACKS
    const size = 8
    return { tracks: list.slice((page - 1) * size, page * size), page, pages: Math.max(1, Math.ceil(list.length / size)) }
  },
  async load(track, onProgress): Promise<Loaded> {
    let url = urls.get(track.id)
    if (!url) {
      for (const p of [0.3, 0.7]) { onProgress?.(p); await wait(120) }
      url = URL.createObjectURL(synth(hash(track.id)))
      urls.set(track.id, url)
    }
    onProgress?.(1)
    return { url }
  },
  async lyrics(): Promise<LyricLine[]> {
    return LINES.map((text, i) => ({ t: 1 + i * 4.3, text }))
  },
}

export const demoTracks = TRACKS
