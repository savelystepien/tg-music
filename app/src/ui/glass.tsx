// 液态玻璃的三个通用部件：滑动胶囊菜单、聚光（光斑 + 边框提亮 + 倾斜）、原位展开
import { useEffect, useLayoutEffect, useRef, type ReactNode, type RefObject } from 'react'
import { PILL_LENS, useLens } from './lens'

/* ---------- 1. 液态玻璃胶囊 ---------- */
// 胶囊的左右两条边各是一根弹簧。朝前进方向的那条边弹簧硬、先到；另一条边软、慢半拍跟上，
// 所以移动中胶囊被拉长成一段液体，到位后回弹收拢。拉长时变扁、压缩时变鼓（体积守恒），
// 移动和拖动时整体微微"浮起"放大。按住可以直接拖着胶囊走，松手吸附到最近的一项。
const LEAD = { k: 460, c: 29 }, TRAIL = { k: 120, c: 13 }, DRAG = { k: 700, c: 40 }

export interface PillFrame { cx: number; w: number; left: number; lift: number; sy: number }
export interface PillOptions {
  /** 胶囊的盒子宽度保持不变，拉伸改用横向缩放（里面挂了滤镜的内容才不会错位） */
  fixedWidth?: boolean
  /** 每一帧的位置和形变 */
  onFrame?: (f: PillFrame) => void
}

export function useLiquidPill(box: RefObject<HTMLElement | null>, pill: RefObject<HTMLElement | null>, active: string, onPick: (id: string) => void, inflate = 0, opts: PillOptions = {}) {
  const st = useRef({ x1: 0, x2: 0, v1: 0, v2: 0, t1: 0, t2: 0, lift: 1, lv: 0, raf: 0, last: 0, ready: false, drag: false })
  const ptr = useRef<{ id: number; x: number; on: boolean } | null>(null)
  const swallow = useRef(false)
  const dragging = useRef(false)
  const activeRef = useRef(active)
  activeRef.current = active
  const optsRef = useRef(opts)
  optsRef.current = opts

  const measure = (): [number, number] | null => {
    const btn = box.current?.querySelector<HTMLElement>(`[data-id="${CSS.escape(activeRef.current)}"]`)
    return btn ? [btn.offsetLeft - inflate, btn.offsetLeft + btn.offsetWidth + inflate] : null // inflate：胶囊比按钮左右各宽出多少
  }
  const apply = () => {
    const p = pill.current, s = st.current
    if (!p) return
    const w = Math.max(10, s.x2 - s.x1), rest = Math.max(10, s.t2 - s.t1)
    const o = optsRef.current, sy = Math.max(0.74, Math.min(1.14, 1 - ((w - rest) / rest) * 0.2))
    const left = o.fixedWidth ? (s.x1 + s.x2) / 2 - rest / 2 : s.x1
    p.style.left = `${left.toFixed(2)}px`
    p.style.width = `${(o.fixedWidth ? rest : w).toFixed(2)}px`
    if (o.fixedWidth) p.style.setProperty('--stx', (w / rest).toFixed(4))
    p.style.setProperty('--lift', s.lift.toFixed(4))
    p.style.setProperty('--sy', sy.toFixed(4))
    o.onFrame?.({ cx: (s.x1 + s.x2) / 2, w, left, lift: s.lift, sy })
  }
  const tick = (now: number) => {
    const s = st.current
    const total = Math.min(0.034, (now - s.last) / 1000)
    s.last = now
    for (let n = 0; n < 3; n++) {
      const dt = total / 3
      const right = (s.t1 + s.t2) / 2 >= (s.x1 + s.x2) / 2
      const a = s.drag ? DRAG : right ? TRAIL : LEAD, b = s.drag ? DRAG : right ? LEAD : TRAIL
      s.v1 += (-a.k * (s.x1 - s.t1) - a.c * s.v1) * dt; s.x1 += s.v1 * dt
      s.v2 += (-b.k * (s.x2 - s.t2) - b.c * s.v2) * dt; s.x2 += s.v2 * dt
      const moving = s.drag || Math.abs(s.x1 - s.t1) + Math.abs(s.x2 - s.t2) > 3
      s.lv += (-260 * (s.lift - (s.drag ? 1.2 : moving ? 1.1 : 1)) - 24 * s.lv) * dt; s.lift += s.lv * dt
    }
    const still = !s.drag && Math.abs(s.x1 - s.t1) < 0.2 && Math.abs(s.x2 - s.t2) < 0.2 && Math.abs(s.v1) + Math.abs(s.v2) < 3 && Math.abs(s.lift - 1) < 0.003 && Math.abs(s.lv) < 0.02
    if (still) { s.x1 = s.t1; s.x2 = s.t2; s.v1 = s.v2 = s.lv = 0; s.lift = 1; s.raf = 0 }
    apply()
    if (!still) s.raf = requestAnimationFrame(tick)
  }
  const kick = () => { const s = st.current; if (!s.raf) { s.last = performance.now(); s.raf = requestAnimationFrame(tick) } }
  const retarget = (snap = false) => {
    const m = measure(), s = st.current, p = pill.current
    if (p) p.style.opacity = m ? '1' : '0'
    if (!m) return
    s.t1 = m[0]; s.t2 = m[1]
    if (snap || !s.ready || matchMedia('(prefers-reduced-motion: reduce)').matches) { s.x1 = m[0]; s.x2 = m[1]; s.v1 = s.v2 = 0; s.ready = true; apply() }
    else kick()
  }

  useLayoutEffect(() => { if (!st.current.drag) retarget() }, [active]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const el = box.current
    if (!el) return
    const ro = new ResizeObserver(() => {
      el.style.touchAction = el.scrollWidth > el.clientWidth + 1 ? 'pan-x' : 'pan-y'
      if (!st.current.raf && !st.current.drag) retarget(true)
    })
    ro.observe(el)
    return () => { ro.disconnect(); cancelAnimationFrame(st.current.raf); st.current.raf = 0 }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  const end = (pick: boolean) => {
    const p = ptr.current, el = box.current, s = st.current
    ptr.current = null
    if (!p?.on || !el) return
    s.drag = false; dragging.current = false
    el.classList.remove('dragging')
    let best: string | null = null
    if (pick) {
      const c = (s.t1 + s.t2) / 2
      let gap = Infinity
      for (const b of el.querySelectorAll<HTMLElement>('[data-id]')) { const g = Math.abs(b.offsetLeft + b.offsetWidth / 2 - c); if (g < gap) { gap = g; best = b.dataset.id! } }
    }
    swallow.current = true
    setTimeout(() => { swallow.current = false }, 0)
    if (best && best !== activeRef.current) onPick(best)
    requestAnimationFrame(() => retarget()) // 没换项（或点的是不会成为选中项的按钮）就弹回原位
  }
  const handlers = {
    onPointerDown: (e: React.PointerEvent) => { if (e.button === 0) ptr.current = { id: e.pointerId, x: e.clientX, on: false } },
    onPointerMove: (e: React.PointerEvent) => {
      const p = ptr.current, el = box.current, s = st.current
      if (!p || p.id !== e.pointerId || !el) return
      if (!p.on) {
        if (Math.abs(e.clientX - p.x) < 6 || el.scrollWidth > el.clientWidth + 1) return
        p.on = true; s.drag = true; dragging.current = true
        el.classList.add('dragging')
        try { el.setPointerCapture(e.pointerId) } catch { /* 捕获失败也能拖 */ }
      }
      const w = s.t2 - s.t1, half = w / 2
      const c = Math.max(half + 2, Math.min(el.clientWidth - half - 2, e.clientX - el.getBoundingClientRect().left))
      s.t1 = c - half; s.t2 = c + half
      kick()
    },
    onPointerUp: () => end(true),
    onPointerCancel: () => end(false),
    onClickCapture: (e: React.MouseEvent) => { if (swallow.current) { e.stopPropagation(); e.preventDefault() } },
  }
  return { handlers, dragging }
}

export function GlassTabs<T extends string>({ items, value, onChange, className = '', label }: {
  items: { id: T; label: ReactNode; title?: string }[]
  value: T
  onChange: (v: T) => void
  className?: string
  label?: string
}) {
  const box = useRef<HTMLDivElement>(null)
  const pill = useRef<HTMLDivElement>(null)
  const { handlers } = useLiquidPill(box, pill, value, (id) => onChange(id as T))
  useLens(pill, PILL_LENS)
  const first = useRef(true)
  useEffect(() => {
    if (first.current) { first.current = false; return }
    box.current?.querySelector<HTMLElement>(`[data-id="${CSS.escape(value)}"]`)?.scrollIntoView({ block: 'nearest', inline: 'center', behavior: 'smooth' })
  }, [value])
  return (
    <div className={`gtabs ${className}`} ref={box} role="tablist" aria-label={label} {...handlers}>
      {items.map((it) => (
        <button key={it.id} data-id={it.id} role="tab" aria-selected={it.id === value} title={it.title} className={it.id === value ? 'on' : ''} onClick={() => onChange(it.id)}>
          {it.label}
        </button>
      ))}
      <div className="gpill" ref={pill} aria-hidden />
    </div>
  )
}

/* ---------- 2. 聚光 ---------- */
// 给元素加 class="spot" 就有跟随光标的光斑和边框提亮；再加 "tilt" 就有不超过 4 度的 3D 倾斜。
// 全页只挂一个监听，卡片再多也不卡。
const MAX_TILT = 4
export function initSpotlight() {
  if (!matchMedia('(hover: hover) and (pointer: fine)').matches) return
  let current: HTMLElement | null = null
  const leave = () => {
    if (!current) return
    current.classList.remove('spot-on')
    current.style.setProperty('--rx', '0deg')
    current.style.setProperty('--ry', '0deg')
    current = null
  }
  document.addEventListener('pointermove', (e) => {
    const el = (e.target as Element | null)?.closest?.<HTMLElement>('.spot') ?? null
    if (el !== current) { leave(); current = el; el?.classList.add('spot-on') }
    if (!el) return
    const r = el.getBoundingClientRect()
    const x = e.clientX - r.left, y = e.clientY - r.top
    el.style.setProperty('--mx', `${x}px`)
    el.style.setProperty('--my', `${y}px`)
    if (el.classList.contains('tilt')) {
      const nx = Math.max(-1, Math.min(1, (x / r.width) * 2 - 1)), ny = Math.max(-1, Math.min(1, (y / r.height) * 2 - 1))
      el.style.setProperty('--ry', `${(nx * MAX_TILT).toFixed(2)}deg`)
      el.style.setProperty('--rx', `${(-ny * MAX_TILT).toFixed(2)}deg`)
    }
  }, { passive: true })
  document.addEventListener('pointerleave', leave)
  window.addEventListener('blur', leave)
}

/* ---------- 3. 原位展开 ---------- */
// 窗口的开合只动位移、缩放和透明度（都由合成器处理，不用每帧重画带模糊的玻璃），曲线是真弹簧采样出来的：
// 打开时略微冲过头再回稳，关闭时干脆利落、不回弹。
const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches
const STEPS = 48
/** 弹簧从 0 到 1 的采样。zeta<1 会回弹，=1 不回弹 */
function spring(zeta: number, omega: number, seconds: number): number[] {
  const out: number[] = []
  for (let i = 0; i <= STEPS; i++) {
    const t = (i / STEPS) * seconds
    if (zeta >= 1) out.push(1 - Math.exp(-omega * t) * (1 + omega * t))
    else {
      const wd = omega * Math.sqrt(1 - zeta * zeta)
      out.push(1 - Math.exp(-zeta * omega * t) * (Math.cos(wd * t) + ((zeta * omega) / wd) * Math.sin(wd * t)))
    }
  }
  out[STEPS] = 1
  return out
}
const OPEN = { ms: 620, p: spring(0.8, 13.5, 0.62) }
const SHUT = { ms: 360, p: spring(1, 19, 0.36) }
const clamp01 = (v: number) => Math.max(0, Math.min(1, v))
type Frame = { transform: string; opacity?: number }
const run = (el: HTMLElement, frames: Frame[], ms: number) => el.animate(frames, { duration: ms, easing: 'linear', fill: 'both' })
/** 量尺寸前先停掉还在跑的开合动画，否则量到的是动画中途的大小 */
const settle = (el: HTMLElement) => { for (const a of el.getAnimations()) if (!(a instanceof CSSTransition) && !(a instanceof CSSAnimation)) a.cancel(); return el.getBoundingClientRect() }

/** 从 from 这个小矩形的位置等比放大成 el；关闭时缩回去。startY 是关闭前已经被手拖下去的距离 */
export function zoom(el: HTMLElement, from: DOMRect | null, opening: boolean, startY = 0): Animation | null {
  if (still()) return null
  const box = settle(el)
  const top = box.top - startY
  if (!from) return slide(el, innerHeight - top, opening, startY)
  const s0 = Math.max(0.14, Math.min(0.7, from.width / box.width))
  const dx = from.left + from.width / 2 - (box.left + box.width / 2)
  const dy = from.top + from.height / 2 - (top + box.height / 2)
  const { ms, p } = opening ? OPEN : SHUT
  const frames = p.map((v, i): Frame => {
    const k = opening ? 1 - v : v // 离起点的远近：1 在起点，0 完全展开
    const t = i / STEPS
    return {
      transform: `translate(${(dx * k).toFixed(2)}px, ${(dy * k + startY * (1 - k)).toFixed(2)}px) scale(${(1 - (1 - s0) * k).toFixed(4)})`,
      opacity: opening ? clamp01(t / 0.22) : 1 - clamp01((t - 0.3) / 0.45),
    }
  })
  return run(el, frames, ms)
}

/** 整块从下方 distance 处滑上来；关闭时滑回去 */
export function slide(el: HTMLElement, distance: number, opening: boolean, startY = 0): Animation | null {
  if (still()) return null
  settle(el)
  const { ms, p } = opening ? OPEN : SHUT
  const frames = p.map((v, i): Frame => {
    const t = i / STEPS
    const y = opening ? distance * (1 - v) : startY + (distance - startY) * v
    return { transform: `translateY(${y.toFixed(2)}px)`, opacity: opening ? clamp01(t / 0.16) : 1 - clamp01((t - 0.55) / 0.4) }
  })
  return run(el, frames, ms)
}

/** 共享元素：让 el 从 from 矩形飞到自己的位置。shiftY 是它所在的窗口同时在移动的距离，要扣掉 */
export function fly(el: HTMLElement, from: DOMRect | null, opening: boolean, shiftY = 0, startY = 0): Animation | null {
  if (!from || still()) return null
  const to = settle(el)
  if (!to.width || !from.width) return null
  const dx = from.left + from.width / 2 - (to.left + to.width / 2)
  const dy = from.top + from.height / 2 - (to.top - startY + to.height / 2) - shiftY
  const s0 = from.width / to.width
  const { ms, p } = opening ? OPEN : SHUT
  const frames = p.map((v): Frame => {
    const k = opening ? 1 - v : v
    return { transform: `translate(${(dx * k).toFixed(2)}px, ${(dy * k).toFixed(2)}px) scale(${(1 - (1 - s0) * k).toFixed(4)})` }
  })
  return run(el, frames, ms)
}

/** 弹出面板（账号、外观）共用的开合：从起点放大出来，背后的暗幕同步淡入淡出；手机上可以按住顶部往下拖着关掉 */
export function useSheet(origin: string, onClose: () => void, beforeClose?: () => void, from?: DOMRect | null) {
  const modal = useRef<HTMLDivElement>(null)
  const dim = useRef<HTMLElement>(null)
  const closing = useRef(false)
  // 起点在打开那一刻定下来：面板关掉时出发点的元素可能已经不在页面上了，也要能缩回原处
  const start = useRef(from ?? originRect(origin))
  const anchor = () => start.current ?? originRect(origin)
  const drag = useRef<{ y: number; t: number; dy: number; v: number } | null>(null)

  // 键盘弹出时：面板的高度和位置跟着“看得见的那块区域”走，输入框永远在键盘上方；
  // 同时把系统为了露出输入框而推上去的页面拉回原位，否则底栏会跑到屏幕中间。
  useEffect(() => {
    const back = modal.current?.parentElement as HTMLElement | null
    const app = back?.parentElement as HTMLElement | null
    const vv = window.visualViewport
    if (!back || !app) return
    document.documentElement.classList.add('modal-open')
    const fit = () => {
      if (!vv) return
      const box = app.getBoundingClientRect()
      const top = Math.max(0, Math.round(vv.offsetTop - box.top))
      const h = Math.max(200, Math.min(Math.round(vv.height), Math.round(box.height - top)))
      back.style.top = `${top}px`
      back.style.height = `${h}px`
      back.style.bottom = 'auto'
      // 面板没贴到屏幕底（键盘在的时候）就四个角都是圆的，否则贴着底的样子
      back.classList.toggle('lifted', h < box.height - 2)
    }
    const home = () => { if (window.scrollY) window.scrollTo(0, 0) }
    const onFocus = (e: FocusEvent) => {
      if (!(e.target instanceof HTMLElement) || !/^(INPUT|TEXTAREA)$/.test(e.target.tagName)) return
      home(); setTimeout(() => { fit(); home() }, 80); setTimeout(() => { fit(); home() }, 320)
    }
    fit()
    vv?.addEventListener('resize', fit)
    vv?.addEventListener('scroll', fit)
    document.addEventListener('focusin', onFocus)
    return () => {
      document.documentElement.classList.remove('modal-open')
      vv?.removeEventListener('resize', fit)
      vv?.removeEventListener('scroll', fit)
      document.removeEventListener('focusin', onFocus)
      back.style.top = back.style.height = back.style.bottom = ''
    }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  useLayoutEffect(() => {
    const m = modal.current
    if (!m) return
    const a = zoom(m, anchor(), true)
    a?.finished.then(() => a.cancel()).catch(() => {})
    dim.current?.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 340, easing: 'ease-out', fill: 'backwards' })
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  const close = (pulled = 0, flick = false) => {
    if (closing.current) return
    closing.current = true
    beforeClose?.()
    const m = modal.current
    // 拖着关的顺势滑下去，点按钮关的缩回起点
    const a = m && (flick ? slide(m, m.getBoundingClientRect().height + 40, false, pulled) : zoom(m, anchor(), false, pulled))
    if (m) m.style.transform = ''
    dim.current?.animate([{ opacity: getComputedStyle(dim.current).opacity }, { opacity: 0 }], { duration: 300, easing: 'ease-in', fill: 'forwards' })
    if (a) a.finished.then(onClose).catch(onClose)
    else onClose()
  }

  const sheetLike = () => innerWidth < 1000
  const handle = {
    onPointerDown: (e: React.PointerEvent) => {
      if (!sheetLike() || (e.target as Element).closest('button')) return
      drag.current = { y: e.clientY, t: e.timeStamp, dy: 0, v: 0 }
      e.currentTarget.setPointerCapture(e.pointerId)
    },
    onPointerMove: (e: React.PointerEvent) => {
      const d = drag.current, m = modal.current
      if (!d || !m) return
      const dy = Math.max(0, e.clientY - d.y)
      d.v = (dy - d.dy) / Math.max(1, e.timeStamp - d.t)
      d.dy = dy; d.t = e.timeStamp
      m.style.transform = `translateY(${dy}px)`
      if (dim.current) dim.current.style.opacity = String(1 - Math.min(0.7, dy / 500))
    },
    onPointerUp: () => {
      const d = drag.current, m = modal.current
      drag.current = null
      if (!d || !m) return
      if (d.dy > 120 || d.v > 0.55) return close(d.dy, true)
      // 没拖够：弹回原位
      m.style.transform = ''
      if (dim.current) dim.current.style.opacity = ''
      if (d.dy > 0 && !still()) m.animate(OPEN.p.map((v) => ({ transform: `translateY(${(d.dy * (1 - v)).toFixed(2)}px)` })), { duration: OPEN.ms, easing: 'linear' })
    },
    onPointerCancel: () => { drag.current = null; if (modal.current) modal.current.style.transform = ''; if (dim.current) dim.current.style.opacity = '' },
  }
  return { modal, dim, close: () => close(), handle }
}

/** 当前可见的展开起点（带 data-origin="name" 的元素） */
export function originRect(name: string, part?: string): DOMRect | null {
  for (const el of document.querySelectorAll<HTMLElement>(`[data-origin="${name}"]`)) {
    const target = part ? el.querySelector<HTMLElement>(`[data-part="${part}"]`) : el
    const r = target?.getBoundingClientRect()
    if (r && r.width > 0 && r.height > 0) return r
  }
  return null
}
