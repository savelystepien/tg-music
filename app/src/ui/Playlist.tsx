import { useState } from 'react'
import { create } from 'zustand'
import { say } from '../lib/download'
import { useLibrary } from '../lib/library'
import type { Track } from '../lib/types'
import { useSheet } from './glass'
import { Check, Plus } from './icons'

/** 新建歌单：底栏的加号打开它；换歌时候也能从这里顺手建一个 */
export function NewPlaylistSheet({ onClose, onCreate }: { onClose: () => void; onCreate?: (id: string) => void }) {
  const [name, setName] = useState('')
  const { modal, dim, close, handle } = useSheet('dock-new', onClose)
  const create = () => {
    const id = useLibrary.getState().createPlaylist(name.trim() || `我的歌单 ${useLibrary.getState().playlists.length + 1}`)
    onCreate?.(id)
    close()
  }
  return (
    <div className="modal-back" onClick={close}>
      <i className="dim" ref={dim} />
      <div className="modal glass" ref={modal} onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true" aria-label="新建歌单">
        <div className="modal-grab" {...handle}><i /></div>
        <div className="modal-top"><button className="round-close icon-btn" aria-label="关闭" onClick={close}>×</button></div>
        <form onSubmit={(e) => { e.preventDefault(); create() }}>
          <h2>新建歌单</h2>
          <p className="lead">给它起个名字，之后在每首歌右侧都能把它加进来。</p>
          <input className="field new-name" autoFocus value={name} onChange={(e) => setName(e.target.value)} maxLength={40} placeholder="例如：夜里听的" aria-label="歌单名称" enterKeyHint="done" />
          <button className="pill primary spot" type="submit">{name.trim() ? '创建' : '创建并稍后命名'}</button>
          <button type="button" className="link" onClick={close}>取消</button>
        </form>
      </div>
    </div>
  )
}

interface Picker { track: Track | null; open(t: Track): void; close(): void }
const usePicker = create<Picker>((set) => ({ track: null, open: (track) => set({ track }), close: () => set({ track: null }) }))
export const openPlaylistPicker = (t: Track) => usePicker.getState().open(t)

/** 加入歌单：从歌曲行右侧的“…”打开，列出所有歌单 */
export function PlaylistPicker() {
  const track = usePicker((s) => s.track)
  const [creating, setCreating] = useState(false)
  if (!track) return null
  const done = () => usePicker.getState().close()
  return (
    <>
      <PickSheet track={track} onClose={done} onNew={() => setCreating(true)} />
      {creating && <NewPlaylistSheet onClose={() => setCreating(false)} onCreate={(id) => { useLibrary.getState().addToPlaylist(id, track); say('已加入歌单'); done() }} />}
    </>
  )
}
function PickSheet({ track, onClose, onNew }: { track: Track; onClose: () => void; onNew: () => void }) {
  const playlists = useLibrary((s) => s.playlists)
  const { modal, dim, close, handle } = useSheet('pick', onClose)
  return (
    <div className="modal-back" onClick={close}>
      <i className="dim" ref={dim} />
      <div className="modal glass" ref={modal} onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true" aria-label="加入歌单">
        <div className="modal-grab" {...handle}><i /></div>
        <h2 className="pick-title">加入歌单</h2>
        <p className="lead pick-sub">{track.title}</p>
        <div className="pick-list">
          <button className="pick-row new" onClick={onNew}><i className="pick-icon"><Plus size={18} /></i><span>新建歌单</span></button>
          {playlists.map((p) => {
            const has = p.tracks.some((x) => x.id === track.id)
            return (
              <button key={p.id} className="pick-row" onClick={() => { if (!has) useLibrary.getState().addToPlaylist(p.id, track); say(has ? `已经在「${p.name}」里` : `已加入「${p.name}」`); close() }}>
                <i className="pick-icon">{has ? <Check size={18} /> : <PickerNote />}</i>
                <span>{p.name}</span>
                <small>{p.tracks.length}</small>
              </button>
            )
          })}
        </div>
        {!playlists.length && <p className="hint pick-empty">还没有歌单，先新建一个吧。</p>}
        <button type="button" className="link" onClick={close}>取消</button>
      </div>
    </div>
  )
}
const PickerNote = () => <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round"><path d="M9 18V5.5l10-2V16" /><circle cx="6.5" cy="18" r="2.5" /><circle cx="16.5" cy="16" r="2.5" /></svg>
