// 把歌保存到设备：先把整首取全，再交给系统去存（电脑和安卓直接进“下载”，iPhone 走分享面板里的“存储到文件”）
import { create } from 'zustand'
import { getSource } from '../source'
import { useLibrary } from './library'
import { artistText, type Track } from './types'

export interface DlState { state: 'loading' | 'ready' | 'done' | 'error'; ratio: number }
interface Store { items: Record<string, DlState>; toast: string }
export const useDownloads = create<Store>(() => ({ items: {}, toast: '' }))

const files = new Map<string, File>()
const mark = (id: string, v: DlState) => useDownloads.setState((s) => ({ items: { ...s.items, [id]: v } }))
let toastTimer = 0
export function say(text: string) {
  clearTimeout(toastTimer)
  useDownloads.setState({ toast: text })
  toastTimer = window.setTimeout(() => useDownloads.setState({ toast: '' }), 3200)
}

const EXT: [RegExp, string][] = [[/flac/, 'flac'], [/mp4|m4a|aac/, 'm4a'], [/ogg|opus/, 'ogg'], [/wav/, 'wav']]
const fileName = (t: Track, mime: string) => {
  const ext = EXT.find(([re]) => re.test(mime))?.[1] ?? 'mp3'
  const base = `${artistText(t) ? `${artistText(t)} - ` : ''}${t.title}`.replace(/[\\/:*?"<>|\n\r]+/g, ' ').trim().slice(0, 120) || '歌曲'
  return `${base}.${ext}`
}
const iOS = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)

/** 交给系统保存。返回是否已经存好；iPhone 上系统要求由一次点按直接触发，不满足时返回 false，等用户再点一下 */
async function save(file: File): Promise<boolean> {
  if (iOS && navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file] }); return true } catch { return false }
  }
  const url = URL.createObjectURL(file)
  const a = document.createElement('a')
  a.href = url; a.download = file.name
  document.body.append(a); a.click(); a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 60_000)
  return true
}

export async function download(track: Track) {
  const id = track.id
  const cur = useDownloads.getState().items[id]
  if (cur?.state === 'loading') return
  let file = files.get(id)
  if (!file) {
    mark(id, { state: 'loading', ratio: 0 })
    try {
      const blob = await getSource().download(track, (r) => useDownloads.getState().items[id]?.state === 'loading' && mark(id, { state: 'loading', ratio: r }))
      file = new File([blob], fileName(track, blob.type), { type: blob.type || 'audio/mpeg' })
      files.set(id, file)
      if (!id.startsWith('demo:')) useLibrary.getState().addDownload(track)
    } catch (e) {
      mark(id, { state: 'error', ratio: 0 })
      say((e as Error)?.message || '下载失败，请再试一次')
      return
    }
  }
  if (await save(file)) {
    mark(id, { state: 'done', ratio: 1 })
    say(iOS ? '已保存，可在 资料库 → 已下载 里找到' : `已保存到“下载”文件夹：${file.name}`)
  } else {
    mark(id, { state: 'ready', ratio: 1 })
    say('已下好，再点一下这个按钮，选“存储到文件”')
  }
}
