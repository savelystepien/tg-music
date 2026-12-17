// 播放器核心：一个全局 <audio>，队列、进度、锁屏控制都在这里
import { create } from 'zustand'
import { getSource } from '../source'
import { useLibrary } from './library'
import type { LyricLine, Track } from './types'
import { artistText } from './types'

export type Repeat = 'off' | 'all' | 'one'
type Status = 'idle' | 'loading' | 'playing' | 'paused' | 'error'

interface PlayerState {
  queue: Track[]
  index: number
  status: Status
  loadRatio: number
  time: number
  duration: number
  shuffle: boolean
  repeat: Repeat
  lyrics: LyricLine[] | null
  error: string | null
  sheet: boolean
  current(): Track | null
  play(tracks: Track[], index?: number): void
  playNext(t: Track): void
  toggle(): void
  next(auto?: boolean): void
  prev(): void
  seek(sec: number): void
  jump(index: number): void
  setShuffle(v: boolean): void
  cycleRepeat(): void
  openSheet(v: boolean): void
}

const audio = new Audio()
audio.preload = 'auto'
// 一段极短的静音，用来在用户点按的瞬间"解锁"iOS 的音频播放
const SILENCE = 'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEARKwAAIhYAQACABAAZGF0YQAAAAA='
let unlocked = false
function unlock() {
  if (unlocked) return
  unlocked = true
  audio.src = SILENCE
  void audio.play().catch(() => {})
}

let ticket = 0 // 防止快速切歌时旧的加载结果覆盖新的

export const usePlayer = create<PlayerState>((set, get) => {
  async function start(index: number) {
    const { queue } = get()
    const track = queue[index]
    if (!track) return
    const my = ++ticket
    audio.pause()
    set({ index, status: 'loading', loadRatio: 0, time: 0, duration: track.duration ?? 0, lyrics: null, error: null })
    setMeta(track)
    try {
      const src = getSource()
      const loaded = await src.load(track, (r) => my === ticket && set({ loadRatio: r }))
      if (my !== ticket) return
      if (loaded.patch) patch(track.id, loaded.patch)
      audio.src = loaded.url
      await audio.play()
      const now = get().queue[index] ?? track
      useLibrary.getState().pushRecent(now)
      void src.lyrics(now).then((l) => my === ticket && set({ lyrics: l })).catch(() => {})
      preload(index)
    } catch (err) {
      if (my !== ticket) return
      const name = (err as Error)?.name
      if (name === 'NotAllowedError') set({ status: 'paused' })
      else set({ status: 'error', error: (err as Error)?.message || '播放失败' })
    }
  }

  // 提前把下一首加载好，切歌不用等
  function preload(index: number) {
    const { queue, repeat } = get()
    const n = index + 1 < queue.length ? index + 1 : repeat === 'all' ? 0 : -1
    const t = queue[n]
    if (!t || n === index) return
    const my = ticket
    setTimeout(() => {
      if (my !== ticket) return
      void getSource().load(t).then((l) => l.patch && patch(t.id, l.patch)).catch(() => {})
    }, 4000)
  }

  function patch(id: string, p: Partial<Track>) {
    set((s) => ({ queue: s.queue.map((t) => (t.id === id ? { ...t, ...p } : t)) }))
    useLibrary.getState().patchTrack(id, p)
    const cur = get().current()
    if (cur?.id === id) setMeta(cur)
  }

  // 锁屏按钮：iOS 只在有声音在放时才有接收按钮的对象，停播后它会被销毁、再开播时重建成空的。
  // 空的时候系统就用默认的 ±10 秒快进快退，所以每次开播都要重新登记一遍。
  // 开播的那一刻接收对象可能还没建好，所以在开播后第一次 timeupdate 时再补登一次。
  function bindMediaSession() {
    if (!('mediaSession' in navigator)) return
    const ms = navigator.mediaSession
    ms.setActionHandler('play', () => get().toggle())
    ms.setActionHandler('pause', () => get().toggle())
    ms.setActionHandler('nexttrack', () => get().next())
    ms.setActionHandler('previoustrack', () => get().prev())
    ms.setActionHandler('seekto', (d) => d.seekTime != null && get().seek(d.seekTime))
    // 明确关掉快进快退：只要它们在，iOS 就会用它们顶掉上一首 / 下一首
    ms.setActionHandler('seekbackward', null)
    ms.setActionHandler('seekforward', null)
  }
  let rebind = false

  audio.addEventListener('playing', () => { set({ status: 'playing' }); bindMediaSession(); rebind = true })
  audio.addEventListener('pause', () => { if (get().status === 'playing') set({ status: 'paused' }) })
  audio.addEventListener('waiting', () => { if (get().status === 'playing') set({ status: 'loading' }) })
  audio.addEventListener('timeupdate', () => {
    set({ time: audio.currentTime })
    if (rebind) { rebind = false; bindMediaSession() }
  })
  audio.addEventListener('durationchange', () => { if (isFinite(audio.duration) && audio.duration > 0.5) set({ duration: audio.duration }) })
  audio.addEventListener('ended', () => { if (audio.src !== SILENCE) get().next(true) })
  audio.addEventListener('error', () => { if (audio.src && audio.src !== SILENCE && get().status !== 'idle') set({ status: 'error', error: '这首歌无法播放' }) })

  bindMediaSession()

  return {
    queue: [], index: -1, status: 'idle', loadRatio: 0, time: 0, duration: 0,
    shuffle: false, repeat: 'off', lyrics: null, error: null, sheet: false,
    current: () => get().queue[get().index] ?? null,
    play(tracks, index = 0) {
      unlock()
      set({ queue: tracks })
      void start(index)
    },
    playNext(t) {
      const { queue, index } = get()
      if (index < 0) return get().play([t])
      const rest = queue.filter((x, i) => x.id !== t.id || i === index)
      const at = rest.findIndex((x) => x.id === queue[index].id)
      rest.splice(at + 1, 0, t)
      set({ queue: rest, index: at })
    },
    toggle() {
      const { status, index } = get()
      if (index < 0) return
      unlock()
      if (status === 'playing' || status === 'loading') { audio.pause(); if (status === 'loading') { ticket++; set({ status: 'paused' }) } }
      else if (status === 'error' || !audio.src || audio.src === SILENCE) void start(index)
      else void audio.play().catch(() => {})
    },
    next(auto = false) {
      const { queue, index, shuffle, repeat } = get()
      if (!queue.length) return
      if (auto && repeat === 'one') { audio.currentTime = 0; void audio.play(); return }
      let n: number
      if (shuffle && queue.length > 1) { do n = Math.floor(Math.random() * queue.length); while (n === index) }
      else n = index + 1
      if (n >= queue.length) {
        if (repeat === 'all' || !auto) n = 0
        else { set({ status: 'paused', time: 0 }); audio.currentTime = 0; return }
      }
      void start(n)
    },
    prev() {
      const { queue, index } = get()
      if (!queue.length) return
      if (audio.currentTime > 3) { audio.currentTime = 0; return }
      void start((index - 1 + queue.length) % queue.length)
    },
    seek(sec) { if (isFinite(sec)) { audio.currentTime = sec; set({ time: sec }) } },
    jump(index) { unlock(); void start(index) },
    setShuffle: (v) => set({ shuffle: v }),
    cycleRepeat: () => set((s) => ({ repeat: s.repeat === 'off' ? 'all' : s.repeat === 'all' ? 'one' : 'off' })),
    openSheet: (v) => set({ sheet: v }),
  }
})

function setMeta(t: Track) {
  if (!('mediaSession' in navigator)) return
  navigator.mediaSession.metadata = new MediaMetadata({
    title: t.title,
    artist: artistText(t),
    album: t.album ?? '',
    artwork: t.cover && !t.cover.startsWith('data:image/svg') ? [{ src: t.coverLarge || t.cover, sizes: '512x512' }] : [],
  })
}

export const fmt = (s: number) => {
  if (!isFinite(s) || s < 0) s = 0
  const m = Math.floor(s / 60)
  return `${m}:${String(Math.floor(s % 60)).padStart(2, '0')}`
}
