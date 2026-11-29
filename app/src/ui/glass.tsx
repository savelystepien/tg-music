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
// 从 from 这个矩形"长"成 el 的完整大小；关闭时原路收回。返回动画，方便等它结束。
const EASE = 'cubic-bezier(0.32, 0.72, 0, 1)'
export function expandFrom(el: HTMLElement, from: DOMRect | null, opening: boolean, radius = 22): Animation | null {
  if (!from || matchMedia('(prefers-reduced-motion: reduce)').matches) return null
  const box = el.getBoundingClientRect()
  const inset = `inset(${Math.max(0, from.top - box.top)}px ${Math.max(0, box.right - from.right)}px ${Math.max(0, box.bottom - from.bottom)}px ${Math.max(0, from.left - box.left)}px round ${radius}px)`
  const full = 'inset(0px 0px 0px 0px round 0px)'
  const frames = [{ clipPath: inset, opacity: 0.4 }, { clipPath: inset, opacity: 1, offset: 0.12 }, { clipPath: full, opacity: 1 }]
  return el.animate(opening ? frames : [{ clipPath: full, opacity: 1 }, { clipPath: inset, opacity: 1, offset: 0.85 }, { clipPath: inset, opacity: 0 }], { duration: opening ? 520 : 420, easing: EASE, fill: 'both' })
}

/** 让 el 从 from 矩形的位置和大小滑到自己现在的位置（共享元素过渡） */
export function flyFrom(el: HTMLElement, from: DOMRect | null, opening: boolean): Animation | null {
  if (!from || matchMedia('(prefers-reduced-motion: reduce)').matches) return null
  const to = el.getBoundingClientRect()
  if (!to.width || !from.width) return null
  const t = `translate(${from.left + from.width / 2 - (to.left + to.width / 2)}px, ${from.top + from.height / 2 - (to.top + to.height / 2)}px) scale(${from.width / to.width})`
  const frames = [{ transform: t }, { transform: 'none' }]
  return el.animate(opening ? frames : frames.reverse(), { duration: opening ? 520 : 420, easing: EASE, fill: opening ? 'backwards' : 'forwards' })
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
