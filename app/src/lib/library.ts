// 资料库：收藏、最近播放、已下载、歌单、搜索历史。只存在本机（IndexedDB），不上传。
import { create } from 'zustand'
import { get as idbGet, set as idbSet } from 'idb-keyval'
import type { Track } from './types'

export interface Playlist { id: string; name: string; tracks: Track[]; created: number }

interface LibraryState {
  ready: boolean
  favorites: Track[]
  recents: Track[]
  downloads: Track[]
  searches: string[]
  playlists: Playlist[]
  createPlaylist(name: string): string
  renamePlaylist(id: string, name: string): void
  deletePlaylist(id: string): void
  addToPlaylist(id: string, t: Track): void
  removeFromPlaylist(id: string, trackId: string): void
  isFavorite(id: string): boolean
  toggleFavorite(t: Track): void
  pushRecent(t: Track): void
  removeRecent(id: string): void
  addDownload(t: Track): void
  removeDownload(id: string): void
  clearRecents(): void
  pushSearch(q: string): void
  removeSearch(q: string): void
  clearSearches(): void
  patchTrack(id: string, patch: Partial<Track>): void
}

const KEY = 'library-v1'
// blob: 地址刷新后就失效，不落盘
const isDemo = (t: Track) => t.id.startsWith('demo:')
const clean = (t: Track): Track => (t.cover?.startsWith('blob:') ? { ...t, cover: undefined } : t)

export const useLibrary = create<LibraryState>((set, get) => {
  const save = () => {
    const { favorites, recents, downloads, playlists, searches } = get()
    const cleanList = (l: Track[]) => l.map(clean)
    void idbSet(KEY, { favorites: cleanList(favorites), recents: cleanList(recents), downloads: cleanList(downloads), searches,
      playlists: playlists.map((p) => ({ ...p, tracks: cleanList(p.tracks) })) })
  }
  return {
    ready: false,
    favorites: [],
    recents: [],
    downloads: [],
    searches: [],
    playlists: [],
    createPlaylist(name) {
      const id = `mix:${Date.now().toString(36)}`
      set((s) => ({ playlists: [...s.playlists, { id, name: name.trim() || '新建歌单', tracks: [], created: Date.now() }] }))
      save()
      return id
    },
    renamePlaylist(id, name) {
      const n = name.trim()
      if (!n) return
      set((s) => ({ playlists: s.playlists.map((p) => (p.id === id ? { ...p, name: n } : p)) }))
      save()
    },
    deletePlaylist(id) { set((s) => ({ playlists: s.playlists.filter((p) => p.id !== id) })); save() },
    addToPlaylist(id, t) {
      if (isDemo(t)) return // 演示曲目登录后放不了，不往歌单里放
      set((s) => ({ playlists: s.playlists.map((p) => (p.id === id ? { ...p, tracks: [t, ...p.tracks.filter((x) => x.id !== t.id)] } : p)) }))
      save()
    },
    removeFromPlaylist(id, trackId) {
      set((s) => ({ playlists: s.playlists.map((p) => (p.id === id ? { ...p, tracks: p.tracks.filter((x) => x.id !== trackId) } : p)) }))
      save()
    },
    isFavorite: (id) => get().favorites.some((t) => t.id === id),
    toggleFavorite(t) {
      set((s) => ({ favorites: s.favorites.some((x) => x.id === t.id) ? s.favorites.filter((x) => x.id !== t.id) : [t, ...s.favorites] }))
      save()
    },
    pushRecent(t) {
      if (isDemo(t)) return // 演示曲目登录后放不了，不记进历史
      set((s) => ({ recents: [t, ...s.recents.filter((x) => x.id !== t.id)].slice(0, 60) }))
      save()
    },
    removeRecent(id) { set((s) => ({ recents: s.recents.filter((x) => x.id !== id) })); save() },
    addDownload(t) { set((s) => ({ downloads: [t, ...s.downloads.filter((x) => x.id !== t.id)] })); save() },
    removeDownload(id) { set((s) => ({ downloads: s.downloads.filter((x) => x.id !== id) })); save() },
    clearRecents() { set({ recents: [] }); save() },
    pushSearch(q) {
      const v = q.trim()
      if (!v) return
      set((s) => ({ searches: [v, ...s.searches.filter((x) => x !== v)].slice(0, 12) }))
      save()
    },
    removeSearch(q) { set((s) => ({ searches: s.searches.filter((x) => x !== q) })); save() },
    clearSearches() { set({ searches: [] }); save() },
    patchTrack(id, patch) {
      const apply = (list: Track[]) => list.map((t) => (t.id === id ? { ...t, ...patch } : t))
      set((s) => ({ favorites: apply(s.favorites), recents: apply(s.recents), downloads: apply(s.downloads), playlists: s.playlists.map((p) => ({ ...p, tracks: apply(p.tracks) })) }))
    },
  }
})

export async function loadLibrary() {
  const data = (await idbGet(KEY).catch(() => null)) as Partial<LibraryState> | null
  useLibrary.setState({ ready: true, favorites: data?.favorites ?? [], recents: (data?.recents ?? []).filter((t) => !isDemo(t)), downloads: data?.downloads ?? [], searches: data?.searches ?? [],
    playlists: data?.playlists ?? [] })
}

if (import.meta.env.DEV) (window as unknown as { __lib: typeof useLibrary }).__lib = useLibrary // 只在开发时暴露，方便预览
