import { useRef } from 'react'
import { usePlayer } from '../lib/player'
import { artistText } from '../lib/types'
import { Cover } from './Cover'
import { Next, Pause, Play } from './icons'
import { PANEL_LENS, useLens } from './lens'

function Bar({ children }: { children: React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null)
  useLens(ref, { ...PANEL_LENS, radius: 22, blur: 4 })
  const { openSheet } = usePlayer.getState()
  return <div ref={ref} className="mini glass" data-origin="player" onClick={() => openSheet(true)} role="button" aria-label="打开播放页">{children}</div>
}

/** 手机上浮在停靠栏上方的迷你播放条；点它会原位放大成播放页 */
export function MiniPlayer() {
  const track = usePlayer((s) => s.queue[s.index])
  const status = usePlayer((s) => s.status)
  const ratio = usePlayer((s) => (s.duration ? s.time / s.duration : 0))
  const { toggle, next } = usePlayer.getState()
  if (!track) return null
  const active = status === 'playing' || status === 'loading'
  return (
    <Bar>
      <div data-part="cover"><Cover track={track} /></div>
      <div className="mini-text">
        <div className="mini-title">{track.title}</div>
        <div className="mini-sub">{status === 'error' ? '无法播放，点右侧重试' : artistText(track)}</div>
      </div>
      <button className="icon-btn" aria-label={active ? '暂停' : '播放'} onClick={(e) => { e.stopPropagation(); toggle() }}>
        {status === 'loading' ? <span className="spinner" /> : active ? <Pause size={24} /> : <Play size={24} />}
      </button>
      <button className="icon-btn" aria-label="下一首" onClick={(e) => { e.stopPropagation(); next() }}><Next size={26} /></button>
      <div className="mini-bar"><i style={{ transform: `scaleX(${ratio})` }} /></div>
    </Bar>
  )
}
