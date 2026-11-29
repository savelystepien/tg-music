// 底部居中的玻璃停靠栏：只放图标；鼠标悬停时光标下的图标放大，两侧图标跟着让位。
// 选中胶囊是一块会折射的透镜，可以按住拖到别的图标上。
import { useRef, type ReactNode } from 'react'
import { useLiquidPill } from './glass'
import { DOCK_PILL_LENS, PANEL_LENS, useLens } from './lens'

export interface DockItem { id: string; label: string; icon: ReactNode; badge?: boolean }

const MAX = 0.46      // 最大放大量
const REACH = 78      // 影响范围（像素）

export function Dock({ items, active, onPick }: { items: DockItem[]; active: string; onPick: (id: string) => void }) {
  const root = useRef<HTMLDivElement>(null)
  const pill = useRef<HTMLDivElement>(null)
  const bg = useRef<HTMLDivElement>(null)
  const index = items.findIndex((i) => i.id === active)
  const { handlers, dragging } = useLiquidPill(root, pill, active, onPick)
  useLens(pill, DOCK_PILL_LENS)
  useLens(bg, PANEL_LENS)

  const magnify = (clientX: number | null) => {
    const r = root.current
    if (!r) return
    const els = [...r.querySelectorAll<HTMLElement>('.dock-item')]
    const centers = els.map((el) => el.offsetLeft + el.offsetWidth / 2)
    const x = clientX === null || dragging.current ? null : clientX - r.getBoundingClientRect().left
    const scales = centers.map((c) => (x === null ? 1 : 1 + MAX * Math.exp(-(((c - x) / REACH) ** 2))))
    const extra = els.map((el, i) => el.offsetWidth * (scales[i] - 1))
    const total = extra.reduce((a, b) => a + b, 0)
    let run = -total / 2
    els.forEach((el, i) => {
      const dx = run + extra[i] / 2
      run += extra[i]
      el.style.setProperty('--s', scales[i].toFixed(3))
      el.style.setProperty('--dx', `${dx.toFixed(1)}px`)
      if (i === index && pill.current) { pill.current.style.setProperty('--s', scales[i].toFixed(3)); pill.current.style.setProperty('--dx', `${dx.toFixed(1)}px`) }
    })
    r.style.setProperty('--grow', `${(total / 2).toFixed(1)}px`)
    r.classList.toggle('hovering', x !== null)
  }

  return (
    <nav className="dock" aria-label="主菜单">
      <div className="dock-inner" ref={root} {...handlers}
        onPointerMove={(e) => { handlers.onPointerMove(e); if (e.pointerType === 'mouse') magnify(e.clientX) }}
        onPointerLeave={() => magnify(null)}>
        <div className="dock-bg glass" ref={bg} aria-hidden />
        {items.map((it) => (
          <button key={it.id} data-id={it.id} className={`dock-item ${it.id === active ? 'on' : ''}`} aria-label={it.label} aria-current={it.id === active ? 'page' : undefined} data-origin={`dock-${it.id}`} onClick={() => onPick(it.id)}>
            <span className="dock-icon">{it.icon}{it.badge && <i className="dock-badge" />}</span>
            <span className="dock-tip">{it.label}</span>
          </button>
        ))}
        <div className="gpill dock-pill" ref={pill} aria-hidden />
      </div>
    </nav>
  )
}
