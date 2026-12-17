// 底部居中的玻璃停靠栏：只放图标；鼠标悬停时光标下的图标放大，两侧图标跟着让位。
// 选中胶囊是一块会折射的透镜，可以按住拖到别的图标上：拖动时边缘散出彩虹，胶囊里的图标染成配色的强调色。
import { PALETTES, useLook } from '../lib/theme'
import { useEffect, useLayoutEffect, useRef, type ReactNode } from 'react'
import { useLiquidPill, type PillFrame } from './glass'
import { DOCK_PILL_LENS, ICON_LENS, makeFilter, MIRROR, PANEL_LENS, useLens, type LensFilter } from './lens'

export interface DockItem { id: string; label: string; icon: ReactNode; badge?: boolean }

const MAX = 0.46      // 最大放大量
const REACH = 78      // 影响范围（像素）
const PAD = 6         // 停靠栏内边距，也是胶囊离上下边的距离
const SINK = 26       // 胶囊浮起时往下沉多少（乘 L - 1），和 styles.css 里 .dock-pill 的 translateY 一致

/** 一个圆角矩形的洞：真实图标在胶囊底下不画，由胶囊里的那张图来显示 */
function hole(cx: number, cy: number, w: number, h: number) {
  const r = Math.min(w, h) / 2, x0 = cx - w / 2, x1 = cx + w / 2, y0 = cy - h / 2, y1 = cy + h / 2, f = (n: number) => n.toFixed(2), a = `A${f(r)} ${f(r)} 0 0 1 `
  return `path(evenodd,"M-999 -999H9999V999H-999Z M${f(x0 + r)} ${f(y0)}H${f(x1 - r)}${a}${f(x1)} ${f(y0 + r)}V${f(y1 - r)}${a}${f(x1 - r)} ${f(y1)}H${f(x0 + r)}${a}${f(x0)} ${f(y1 - r)}V${f(y0 + r)}${a}${f(x0 + r)} ${f(y0)}Z")`
}

/** 把停靠栏里的图标照原位拼成一张 SVG 图（图标用文字色），当作胶囊里透镜的内容。
 *  亮色配色垫一层白底：深色图标的边缘要有亮光可以"散开"，彩虹边才出得来；胶囊也因此比底栏更白 */
function iconSheet(root: HTMLElement, light: boolean): string {
  const box = root.getBoundingClientRect(), W = root.clientWidth, H = root.clientHeight
  const k = box.width / root.offsetWidth || 1
  const rel = (r: DOMRect) => ({ x: (r.left - box.left) / k - root.clientLeft, y: (r.top - box.top) / k - root.clientTop, w: r.width / k, h: r.height / k })
  let body = ''
  for (const item of root.querySelectorAll<HTMLElement>('.dock-item')) {
    const svg = item.querySelector<SVGSVGElement>('.dock-icon > svg')
    if (svg) {
      const r = rel(svg.getBoundingClientRect()), c = svg.cloneNode(true) as SVGSVGElement
      for (const [a, v] of [['x', r.x], ['y', r.y], ['width', r.w], ['height', r.h]] as const) c.setAttribute(a, v.toFixed(2))
      c.removeAttribute('class'); c.setAttribute('style', `color:rgb(${getComputedStyle(root).getPropertyValue('--ink').trim().replace(/ /g, ',') || '255,255,255'})`)
      body += new XMLSerializer().serializeToString(c)
    }
    const me = item.querySelector<HTMLElement>('.dock-me')
    if (me) {
      const r = rel(me.getBoundingClientRect()), cx = r.x + r.w / 2, cy = r.y + r.h / 2
      const ch = (me.textContent || '').replace(/[<>&"']/g, '')
      body += `<circle cx="${cx.toFixed(2)}" cy="${cy.toFixed(2)}" r="${(r.w / 2).toFixed(2)}" fill="url(#me)"/><text x="${cx.toFixed(2)}" y="${(cy + 5).toFixed(2)}" text-anchor="middle" font-family="-apple-system,'PingFang SC',sans-serif" font-size="14" font-weight="700" fill="#fff">${ch}</text>`
    }
    const badge = item.querySelector<HTMLElement>('.dock-badge')
    if (badge) { const r = rel(badge.getBoundingClientRect()); body += `<circle cx="${(r.x + r.w / 2).toFixed(2)}" cy="${(r.y + r.h / 2).toFixed(2)}" r="${(r.w / 2).toFixed(2)}" fill="#ee7590"/>` }
  }
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}"><defs><linearGradient id="me" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f6c7b8"/><stop offset="1" stop-color="#d86282"/></linearGradient></defs>${light ? `<rect width="${W}" height="${H}" fill="#fff"/>` : ''}${body}</svg>`
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`
}

export function Dock({ items, active, onPick }: { items: DockItem[]; active: string; onPick: (id: string) => void }) {
  const root = useRef<HTMLDivElement>(null)
  const pill = useRef<HTMLDivElement>(null)
  const bg = useRef<HTMLDivElement>(null)
  const list = useRef<HTMLDivElement>(null)
  const lensIn = useRef<HTMLElement>(null)
  const index = items.findIndex((i) => i.id === active)
  const palette = useLook((l) => l.palette)
  const scheme = PALETTES.find((p) => p.id === palette) ?? PALETTES[0]
  // 胶囊里的图标染成配色的强调色；滤镜靠亮度分辨哪里是图标，所以要知道图标是浅色还是深色
  const tint = { color: scheme.accent, ink: scheme.light ? 'dark' : 'light' } as const

  const filter = useRef<LensFilter | null>(null)
  const onFrame = (f: PillFrame) => {
    // 彩虹边跟着胶囊"浮起"走：静止时（lift = 1）很淡，按住拖动时（lift ≈ 1.2）拉满
    const t = (f.lift - 1) / 0.2
    pillLens.current?.spread(t)
    filter.current?.spread(t)
    if (!MIRROR) return
    // Safari / iPhone：胶囊每动一帧，里面的图跟着对齐，真实图标上的洞跟着走
    const L = 1 + (f.lift - 1) * 1.9, h = (root.current?.clientHeight ?? 64) - PAD * 2
    if (lensIn.current && root.current) {
      // 胶囊浮起、拉伸时整个被放大（transform: scale，以底边中点为原点），里面那张图标图也跟着被放大，
      // 图标就对不准真实位置、看起来跟着手指走。所以反过来缩放、平移这张图：
      // 胶囊里每一点显示的，永远是停靠栏里同一个位置上的图标——胶囊滑过去，图标不动。
      const rest = 2 * (f.cx - f.left)               // fixedWidth：盒子宽度不变，拉伸全靠 --stx
      const sx = L * (f.w / rest), sy = L * f.sy, ty = (L - 1) * SINK
      const W = root.current.clientWidth, H = root.current.clientHeight
      const s = lensIn.current.style
      s.backgroundSize = `${(W / sx).toFixed(2)}px ${(H / sy).toFixed(2)}px`
      s.backgroundPosition = `${(rest / 2 - (f.left + rest / 2) / sx).toFixed(2)}px ${(h - (PAD + ty + h) / sy).toFixed(2)}px`
    }
    if (list.current) { const v = hole(f.cx - PAD, h / 2, f.w * L - 1, h * L * f.sy - 1); list.current.style.setProperty('clip-path', v); list.current.style.setProperty('-webkit-clip-path', v) }
  }
  const { handlers, dragging } = useLiquidPill(root, pill, active, onPick, 0, MIRROR ? { fixedWidth: true, onFrame } : { onFrame })
  const pillLens = useLens(pill, { ...DOCK_PILL_LENS, tint }, [palette])
  useLens(bg, PANEL_LENS)

  const signature = items.map((i) => `${i.id}${i.badge ? '!' : ''}${i.label}`).join('|') + palette
  useLayoutEffect(() => {
    if (!MIRROR || !root.current || !lensIn.current || !pill.current) return
    const draw = () => {
      if (!root.current || !lensIn.current) return
      lensIn.current.style.backgroundImage = iconSheet(root.current, !!scheme.light)
      lensIn.current.style.backgroundSize = `${root.current.clientWidth}px ${root.current.clientHeight}px`
      filter.current?.resize()
    }
    draw()
    window.addEventListener('resize', draw)
    return () => window.removeEventListener('resize', draw)
  }, [signature, scheme.light])
  useEffect(() => {
    if (!MIRROR || !pill.current || !lensIn.current) return
    const f = makeFilter(pill.current, { ...ICON_LENS, tint }, false)
    filter.current = f
    f.resize()
    const value = `url(#${f.id})`
    lensIn.current.style.setProperty('-webkit-filter', value)
    lensIn.current.style.setProperty('filter', value)
    return () => { f.remove(); filter.current = null }
  }, [palette]) // eslint-disable-line react-hooks/exhaustive-deps

  const magnify = (clientX: number | null) => {
    const r = root.current
    if (!r || MIRROR) return // 透镜模式下图标位置要和胶囊里的图对齐，不做悬停放大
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
        <div className="dock-items" ref={list}>
          {items.map((it) => (
            <button key={it.id} data-id={it.id} className={`dock-item ${it.id === active ? 'on' : ''}`} aria-label={it.label} aria-current={it.id === active ? 'page' : undefined} data-origin={`dock-${it.id}`} onClick={() => onPick(it.id)}>
              <span className="dock-icon">{it.icon}{it.badge && <i className="dock-badge" />}</span>
              <span className="dock-tip">{it.label}</span>
            </button>
          ))}
        </div>
        <div className="gpill dock-pill" ref={pill} aria-hidden>{MIRROR && <i className="lens-in" ref={lensIn} />}</div>
      </div>
    </nav>
  )
}
