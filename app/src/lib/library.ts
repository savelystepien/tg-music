// 资料库：收藏、最近播放、搜索历史。只存在本机（IndexedDB），不上传。
import { create } from 'zustand'
import { get as idbGet, set as idbSet } from 'idb-keyval'
import type { Track } from './types'

interface LibraryState {
  ready: boolean
  favorites: Track[]
  recents: Track[]
  searches: string[]
  isFavorite(id: string): boolean
  toggleFavorite(t: Track): void
  pushRecent(t: Track): void
  pushSearch(q: string): void
  clearSearches(): void
  patchTrack(id: string, patch: Partial<Track>): void
}

const KEY = 'library-v1'
// blob: 地址刷新后就失效，不落盘
const clean = (t: Track): Track => (t.cover?.startsWith('blob:') ? { ...t, cover: undefined } : t)

export const useLibrary = create<LibraryState>((set, get) => {
  const save = () => {
    const { favorites, recents, searches } = get()
    void idbSet(KEY, { favorites: favorites.map(clean), recents: recents.map(clean), searches })
  }
  return {
    ready: false,
    favorites: [],
    recents: [],
    searches: [],
    isFavorite: (id) => get().favorites.some((t) => t.id === id),
    toggleFavorite(t) {
      set((s) => ({ favorites: s.favorites.some((x) => x.id === t.id) ? s.favorites.filter((x) => x.id !== t.id) : [t, ...s.favorites] }))
      save()
    },
    pushRecent(t) {
      set((s) => ({ recents: [t, ...s.recents.filter((x) => x.id !== t.id)].slice(0, 60) }))
      save()
    },
    pushSearch(q) {
      const v = q.trim()
      if (!v) return
      set((s) => ({ searches: [v, ...s.searches.filter((x) => x !== v)].slice(0, 12) }))
      save()
    },
    clearSearches() { set({ searches: [] }); save() },
    patchTrack(id, patch) {
      const apply = (list: Track[]) => list.map((t) => (t.id === id ? { ...t, ...patch } : t))
      set((s) => ({ favorites: apply(s.favorites), recents: apply(s.recents) }))
    },
  }
})

export async function loadLibrary() {
  const data = (await idbGet(KEY).catch(() => null)) as Partial<LibraryState> | null
  useLibrary.setState({ ready: true, favorites: data?.favorites ?? [], recents: data?.recents ?? [], searches: data?.searches ?? [] })
}
