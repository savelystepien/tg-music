import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { useLibrary } from '../lib/library'
import { fmt, usePlayer } from '../lib/player'
import { artistText } from '../lib/types'
import { gradientCover } from '../source/mock'
import { Cover } from './Cover'
import { fly, originRect, slide, zoom } from './glass'
import { DownloadButton } from './DownloadButton'
import { Chevron, Heart, Lyrics, Next, Pause, Play, Prev, Queue, Repeat, Shuffle } from './icons'

type View = 'cover' | 'lyrics' | 'queue'

export function Scrubber() {
  const time = usePlayer((s) => s.time)
  const duration = usePlayer((s) => s.duration)
  const loading = usePlayer((s) => s.status === 'loading')
  const loadRatio = usePlayer((s) => s.loadRatio)
  const seek = usePlayer((s) => s.seek)
  const [drag, setDrag] = useState<number | null>(null)
  const bar = useRef<HTMLDivElement>(null)
  const at = (x: number) => {
    const r = bar.current!.getBoundingClientRect()
    return Math.max(0, Math.min(1, (x - r.left) / r.width)) * duration
  }
  const shown = drag ?? time
  const ratio = duration ? shown / duration : 0
  return (
    <div className={`scrub ${drag !== null ? 'dragging' : ''}`}>
      <div
        className="scrub-hit" ref={bar}
        onPointerDown={(e) => { if (!duration) return; e.currentTarget.setPointerCapture(e.pointerId); setDrag(at(e.clientX)) }}
        onPointerMove={(e) => drag !== null && setDrag(at(e.clientX))}
        onPointerUp={() => { if (drag !== null) { seek(drag); setDrag(null) } }}
        onPointerCancel={() => setDrag(null)}
      >
        <div className="scrub-track">
          {loading && loadRatio < 1 && <i className="scrub-load" style={{ transform: `scaleX(${loadRatio})` }} />}
          <i className="scrub-fill" style={{ transform: `scaleX(${ratio})` }} />
        </div>
      </div>
      <div className="scrub-time"><span>{fmt(shown)}</span><span>{duration ? `-${fmt(duration - shown)}` : '--:--'}</span></div>
    </div>
  )
}

function LyricsView() {
  const lyrics = usePlayer((s) => s.lyrics)
  const time = usePlayer((s) => s.time)
  const seek = usePlayer((s) => s.seek)
  const box = useRef<HTMLDivElement>(null)
  const touched = useRef(0)
  let active = -1
  const timed = !!lyrics?.some((l) => l.t >= 0)
  if (lyrics && timed) for (let i = 0; i < lyrics.length; i++) { if (lyrics[i].t <= time + 0.25) active = i; else break }
  const center = (smooth: boolean) => {
    const el = box.current?.querySelector<HTMLElement>('.is-now')
    if (!el || !box.current) return
    // offsetTop 相对的是 .sheet-body，要减掉歌词容器自己的偏移，不然每次都多滚一截
    const top = el.offsetTop - box.current.offsetTop - box.current.clientHeight * 0.32
    box.current.scrollTo({ top: Math.max(0, top), behavior: smooth ? 'smooth' : 'auto' })
  }
  useEffect(() => {
    if (Date.now() - touched.current < 2500) return
    center(true)
  }, [active]) // eslint-disable-line react-hooks/exhaustive-deps
  // 旋转屏幕 / 改变窗口大小后重新量一次，当前行不会留在旧布局的滚动位置上
  useEffect(() => {
    const onResize = () => center(false)
    window.addEventListener('resize', onResize)
    return () => window.removeEventListener('resize', onResize)
  }, []) // eslint-disable-line react-hooks/exhaustive-deps
  if (!lyrics) return <div className="lyrics empty-lyrics">正在找歌词…</div>
  if (!lyrics.length) return <div className="lyrics empty-lyrics">这首歌没有歌词</div>
  return (
    <div className={`lyrics ${timed ? '' : 'plain'}`} ref={box} onTouchMove={() => { touched.current = Date.now() }} onWheel={() => { touched.current = Date.now() }}>
      {lyrics.map((l, i) => (
        <p key={i} className={i === active ? 'is-now' : i < active ? 'is-past' : ''} onClick={() => { if (timed) { touched.current = 0; seek(l.t) } }}>{l.text || '·'}</p>
      ))}
    </div>
  )
}

function QueueView() {
  const queue = usePlayer((s) => s.queue)
  const index = usePlayer((s) => s.index)
  const jump = usePlayer((s) => s.jump)
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => { box.current?.querySelector('.is-active')?.scrollIntoView({ block: 'center' }) }, [])
  return (
    <div className="queue" ref={box}>
      <div className="queue-head">播放队列 · {queue.length} 首</div>
      {queue.map((t, i) => (
        <div key={t.id} className={`row ${i === index ? 'is-active' : ''}`} onClick={() => jump(i)} role="button">
          <div className="row-cover"><Cover track={t} /></div>
          <div className="row-text"><div className="row-title">{t.title}</div><div className="row-sub">{artistText(t)}</div></div>
        </div>
      ))}
    </div>
  )
}

function useWide() {
  const [wide, setWide] = useState(() => matchMedia('(min-width: 1000px)').matches)
  useEffect(() => {
    const m = matchMedia('(min-width: 1000px)')
    const on = () => setWide(m.matches)
    m.addEventListener('change', on)
    return () => m.removeEventListener('change', on)
  }, [])
  return wide
}

export function Transport({ size = 40 }: { size?: number }) {
  const status = usePlayer((s) => s.status)
  const { toggle, next, prev } = usePlayer.getState()
  const playing = status === 'playing' || status === 'loading'
  return (
    <div className="transport">
      <button className="icon-btn" aria-label="上一首" onClick={prev}><Prev size={size} /></button>
      <button className="icon-btn play" aria-label={playing ? '暂停' : '播放'} onClick={toggle}>
        {status === 'loading' ? <span className="spinner big" /> : playing ? <Pause size={size * 1.25} /> : <Play size={size * 1.25} />}
      </button>
      <button className="icon-btn" aria-label="下一首" onClick={() => next()}><Next size={size} /></button>
    </div>
  )
}

/** 电脑版右侧常驻的"正在播放"面板；点封面原位放大成沉浸播放页 */
export function SidePanel() {
  const track = usePlayer((s) => s.queue[s.index])
  const queue = usePlayer((s) => s.queue)
  const index = usePlayer((s) => s.index)
  const status = usePlayer((s) => s.status)
  const error = usePlayer((s) => s.error)
  const fav = useLibrary((s) => !!track && s.favorites.some((t) => t.id === track.id))
  const { openSheet, jump } = usePlayer.getState()
  const upNext = queue.slice(index + 1, index + 30)
  return (
    <aside className="side glass" data-origin="player">
      {!track ? (
        <div className="side-empty"><div className="side-disc" /><p>还没有在播放的歌</p><span>从左边挑一首开始</span></div>
      ) : (<>
        <button className="side-cover spot tilt" data-part="cover" aria-label="展开播放页" onClick={() => openSheet(true)}><Cover track={track} large /></button>
        <div className="meta">
          <div className="meta-text"><div className="meta-title">{track.title}</div><div className="meta-sub">{status === 'error' ? error : artistText(track)}</div></div>
          <DownloadButton track={track} className="round" size={18} />
          <button className={`round ${fav ? 'on' : ''}`} aria-label={fav ? '取消收藏' : '收藏'} onClick={() => useLibrary.getState().toggleFavorite(track)}><Heart size={18} filled={fav} /></button>
        </div>
        <Scrubber />
        <Transport size={30} />
        <div className="side-next">
          <div className="queue-head">接下来播放</div>
          {upNext.length ? upNext.map((t, i) => (
            <div key={t.id} className="row spot" role="button" onClick={() => jump(index + 1 + i)}>
              <div className="row-cover"><Cover track={t} /></div>
              <div className="row-text"><div className="row-title">{t.title}</div><div className="row-sub">{artistText(t)}</div></div>
            </div>
          )) : <div className="side-none">队列里没有更多歌曲</div>}
        </div>
      </>)}
    </aside>
  )
}

export function NowPlaying() {
  const open = usePlayer((s) => s.sheet)
  const track = usePlayer((s) => s.queue[s.index])
  const status = usePlayer((s) => s.status)
  const error = usePlayer((s) => s.error)
  const shuffle = usePlayer((s) => s.shuffle)
  const repeat = usePlayer((s) => s.repeat)
  const fav = useLibrary((s) => !!track && s.favorites.some((t) => t.id === track.id))
  const { openSheet, setShuffle, cycleRepeat } = usePlayer.getState()
  const wide = useWide()
  const [view, setView] = useState<View>('cover')
  const [shown, setShown] = useState(false)
  const [pull, setPull] = useState(0)
  const startY = useRef<number | null>(null)
  const sheet = useRef<HTMLDivElement>(null)
  const art = useRef<HTMLDivElement>(null)

  // 打开：手机上整页从迷你播放条的位置滑上来，电脑上从侧栏放大出来，封面同时飞到位；关闭：原路收回。
  // 被手拖下去一截再松开的，从松手的位置接着走，不会跳一下。
  const pulled = useRef(0)
  useLayoutEffect(() => {
    const el = sheet.current
    if (!el) return
    const from = originRect('player')
    const move = (opening: boolean, startY: number) => {
      const shift = !wide && from ? from.top : 0
      for (const x of el.getAnimations()) if (!(x instanceof CSSTransition)) x.cancel()
      // 封面跟着整页一起动，所以它自己要走的路程得扣掉整页的位移；要趁整页还没动先量好它的位置
      const b = !wide && art.current ? fly(art.current, originRect('player', 'cover'), opening, shift, startY) : null
      const a = wide || !from ? zoom(el, from, opening, startY) : slide(el, from.top, opening, startY)
      return [a, b] as const
    }
    if (open) {
      setShown(true)
      el.style.visibility = 'visible'
      for (const a of move(true, 0)) a?.finished.then(() => a.cancel()).catch(() => {})
    } else if (shown) {
      const [a, b] = move(false, pulled.current)
      pulled.current = 0
      setPull(0)
      // 收完后动画停在最后一帧（透明、在起点）不撤掉，等下次打开再清；否则整页会在原位闪现一帧
      const end = () => { setShown(false); setView('cover'); el.style.visibility = '' }
      void b
      if (a) a.finished.then(end).catch(() => {})
      else end()
    }
  }, [open]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && openSheet(false)
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, openSheet])

  if (!track) return null
  const playing = status === 'playing' || status === 'loading'
  const bg = track.cover || gradientCover(track.album || track.artists[0] || track.title)
  // 电脑版左边永远是封面，右边在歌词和队列之间切换
  const right: View = view === 'queue' ? 'queue' : 'lyrics'
  const showCover = wide || view === 'cover'

  // 只有从顶部把手或封面区域向下拖才收起，避免和歌词滚动冲突
  const dragProps = wide ? {} : {
    onPointerDown: (e: React.PointerEvent) => { startY.current = e.clientY; e.currentTarget.setPointerCapture(e.pointerId) },
    onPointerMove: (e: React.PointerEvent) => { if (startY.current !== null) setPull(Math.max(0, e.clientY - startY.current)) },
    onPointerUp: () => { if (startY.current === null) return; startY.current = null; if (pull > 110) { pulled.current = pull; openSheet(false) } else setPull(0) },
    onPointerCancel: () => { startY.current = null; setPull(0) },
  }

  return (
    <div ref={sheet} className={`sheet ${shown ? 'open' : ''} ${pull ? 'pulling' : ''} ${wide ? 'wide' : ''}`} style={pull ? { transform: `translateY(${pull}px)` } : undefined} aria-hidden={!open}>
      <div className="sheet-bg" style={{ backgroundImage: `url("${bg}")` }} />
      <div className="sheet-shade" />
      <div className="sheet-body">
        <div className="grab" {...dragProps}>{wide ? <button className="round" aria-label="收起" onClick={() => openSheet(false)}><Chevron size={18} style={{ transform: 'rotate(90deg)' }} /></button> : <i />}</div>
        <div className="sheet-main">
          <div className={`stage view-${showCover ? 'cover' : view}`}>
            {showCover && <div ref={art} className={`big-cover ${playing ? '' : 'small'}`} {...dragProps}><Cover track={track} large /></div>}
            {!wide && view === 'lyrics' && <LyricsView />}
            {!wide && view === 'queue' && <QueueView />}
          </div>
          <div className="controls">
            <div className="meta">
              {!showCover && <button className="meta-cover" onClick={() => setView('cover')} aria-label="回到封面"><Cover track={track} /></button>}
              <div className="meta-text">
                <div className="meta-title">{track.title}</div>
                <div className="meta-sub">{status === 'error' ? error : artistText(track)}</div>
              </div>
              <DownloadButton track={track} className="round" />
              <button className={`round ${fav ? 'on' : ''}`} aria-label={fav ? '取消收藏' : '收藏'} onClick={() => useLibrary.getState().toggleFavorite(track)}><Heart size={20} filled={fav} /></button>
            </div>
            <Scrubber />
            <Transport />
            <div className="tools glass">
              <button className={`tool ${shuffle ? 'on' : ''}`} aria-label="随机播放" onClick={() => setShuffle(!shuffle)}><Shuffle size={21} /></button>
              <button className={`tool ${repeat !== 'off' ? 'on' : ''}`} aria-label="循环" onClick={cycleRepeat}><Repeat size={21} one={repeat === 'one'} /></button>
              <button className={`tool ${(wide ? right : view) === 'lyrics' ? 'on' : ''}`} aria-label="歌词" onClick={() => setView(wide ? 'lyrics' : view === 'lyrics' ? 'cover' : 'lyrics')}><Lyrics size={21} /></button>
              <button className={`tool ${(wide ? right : view) === 'queue' ? 'on' : ''}`} aria-label="播放队列" onClick={() => setView(wide ? (view === 'queue' ? 'lyrics' : 'queue') : view === 'queue' ? 'cover' : 'queue')}><Queue size={21} /></button>
            </div>
          </div>
        </div>
        {wide && <div className="sheet-aside">{right === 'lyrics' ? <LyricsView /> : <QueueView />}</div>}
      </div>
    </div>
  )
}
