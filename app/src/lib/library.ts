// 资料库：收藏、最近播放、搜索历史。只存在本机（IndexedDB），不上传。
import { create } from 'zustand'
import { get as idbGet, set as idbSet } from 'idb-keyval'
import type { Track } from './types'

interface LibraryState {
  ready: boolean
  favorites: Track[]
  recents: Track[]
  downloads: Track[]
  searches: string[]
  isFavorite(id: string): boolean
  toggleFavorite(t: Track): void
  pushRecent(t: Track): void
  removeRecent(id: string): void
  addDownload(t: Track): void
  removeDownload(id: string): void
  clearRecents(): void
  pushSearch(q: string): void
  clearSearches(): void
  patchTrack(id: string, patch: Partial<Track>): void
}

const KEY = 'library-v1'
// blob: 地址刷新后就失效，不落盘
const isDemo = (t: Track) => t.id.startsWith('demo:')
const clean = (t: Track): Track => (t.cover?.startsWith('blob:') ? { ...t, cover: undefined } : t)

export const useLibrary = create<LibraryState>((set, get) => {
  const save = () => {
    const { favorites, recents, downloads, searches } = get()
    void idbSet(KEY, { favorites: favorites.map(clean), recents: recents.map(clean), downloads: downloads.map(clean), searches })
  }
  return {
    ready: false,
    favorites: [],
    recents: [],
    downloads: [],
    searches: [],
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
    clearSearches() { set({ searches: [] }); save() },
    patchTrack(id, patch) {
      const apply = (list: Track[]) => list.map((t) => (t.id === id ? { ...t, ...patch } : t))
      set((s) => ({ favorites: apply(s.favorites), recents: apply(s.recents), downloads: apply(s.downloads) }))
    },
  }
})

export async function loadLibrary() {
  const data = (await idbGet(KEY).catch(() => null)) as Partial<LibraryState> | null
  useLibrary.setState({ ready: true, favorites: data?.favorites ?? [], recents: (data?.recents ?? []).filter((t) => !isDemo(t)), downloads: data?.downloads ?? [], searches: data?.searches ?? [] })
}

if (import.meta.env.DEV) (window as unknown as { __lib: typeof useLibrary }).__lib = useLibrary // 只在开发时暴露，方便预览
