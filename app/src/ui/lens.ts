// 真实的玻璃折射：给元素生成一张位移贴图（边缘一圈把背后的画面向内弯折），
// 红、绿、蓝三个通道用不同的位移强度，边缘就出现色散。
// - Chromium（Chrome、Edge 等）：位移贴图直接用作 backdrop-filter，折射的就是背后的真实画面。
// - Safari / iPhone 等：backdrop-filter 不认位移贴图，但元素自身内容的 filter 认。
//   所以把背后的内容（当前页面、停靠栏图标）克隆一份放进玻璃里对齐，再对这份克隆做位移和色散。
import { useEffect, type RefObject } from 'react'

export const LENS = /Chrome\//.test(navigator.userAgent) && !/Firefox\//.test(navigator.userAgent)
export const MIRROR = !LENS
document.documentElement.classList.add(LENS ? 'lens' : 'mirror')

export interface LensOptions {
  /** 圆角半径；'pill' 表示高度的一半 */
  radius: number | 'pill'
  /** 发生折射的边缘宽度（像素） */
  bezel: number
  /** 最边缘处的位移量（像素） */
  strength: number
  /** 三个通道位移强度的差异，越大色散越明显 */
  dispersion?: number
  /** 折射前先做的轻微模糊 */
  blur?: number
  /** 接在折射后面的普通滤镜 */
  after?: string
  /** 克隆模式下要克隆什么：'page' 只有页面内容，'dock' 再加上停靠栏图标；不填则这块玻璃在克隆模式下不做折射 */
  scene?: 'page' | 'dock'
  /** 这块玻璃的横向位置由别处逐帧写进 --px（弹簧驱动的胶囊） */
  tracksX?: boolean
}

const NS = 'http://www.w3.org/2000/svg'
let defs: SVGDefsElement | null = null
let count = 0
const maps = new Map<string, string>()

function root() {
  if (defs) return defs
  const svg = document.createElementNS(NS, 'svg')
  svg.setAttribute('width', '0'); svg.setAttribute('height', '0'); svg.setAttribute('aria-hidden', 'true')
  svg.style.cssText = 'position:absolute;width:0;height:0;pointer-events:none'
  defs = document.createElementNS(NS, 'defs')
  svg.appendChild(defs)
  document.body.appendChild(svg)
  return defs
}

/** 圆角矩形的位移贴图：R 通道是横向位移，G 通道是纵向位移，128 表示不动 */
function displacementMap(w: number, h: number, radius: number, bezel: number): string {
  const key = `${w}x${h}r${radius}b${bezel}`
  const hit = maps.get(key)
  if (hit) return hit
  const canvas = document.createElement('canvas')
  canvas.width = w; canvas.height = h
  const ctx = canvas.getContext('2d')!
  const img = ctx.createImageData(w, h)
  const r = Math.min(radius, w / 2, h / 2), hx = w / 2 - r, hy = h / 2 - r
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const px = x + 0.5 - w / 2, py = y + 0.5 - h / 2
      const qx = Math.abs(px) - hx, qy = Math.abs(py) - hy
      const ox = Math.max(qx, 0), oy = Math.max(qy, 0)
      const outer = Math.hypot(ox, oy)
      const inside = r - (outer + Math.min(Math.max(qx, qy), 0)) // 离边缘多远
      let nx = 0, ny = 0 // 指向外侧的法线
      if (outer > 0) { nx = (ox / outer) * Math.sign(px); ny = (oy / outer) * Math.sign(py) }
      else if (qx > qy) nx = Math.sign(px) || 1
      else ny = Math.sign(py) || 1
      let m = 0
      if (inside >= 0 && inside < bezel) { const t = 1 - inside / bezel; m = 1 - Math.sqrt(1 - t * t) } // 凸透镜边缘：越靠边弯得越厉害
      const i = (y * w + x) * 4
      img.data[i] = 128 - nx * m * 127      // 向内取样
      img.data[i + 1] = 128 - ny * m * 127
      img.data[i + 2] = 128
      img.data[i + 3] = 255
    }
  }
  ctx.putImageData(img, 0, 0)
  const url = canvas.toDataURL('image/png')
  if (maps.size > 60) maps.clear()
  maps.set(key, url)
  return url
}

const el = <K extends keyof SVGElementTagNameMap>(tag: K, attrs: Record<string, string | number>) => {
  const node = document.createElementNS(NS, tag)
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, String(v))
  return node
}
const ONLY = { r: '1 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1 0', g: '0 0 0 0 0  0 1 0 0 0  0 0 0 0 0  0 0 0 1 0', b: '0 0 0 0 0  0 0 0 0 0  0 0 1 0 0  0 0 0 1 0' }

/** 建一个折射滤镜。box 为真时用相对坐标（克隆模式，滤镜作用在元素自身内容上），否则用像素坐标（backdrop-filter）。 */
function makeFilter(target: HTMLElement, o: LensOptions, box: boolean) {
  const id = `lens-${++count}`
  const d = o.dispersion ?? 0.3
  const filter = box
    ? el('filter', { id, x: 0, y: 0, width: 1, height: 1, 'color-interpolation-filters': 'sRGB' })
    : el('filter', { id, filterUnits: 'userSpaceOnUse', primitiveUnits: 'userSpaceOnUse', 'color-interpolation-filters': 'sRGB', x: 0, y: 0, width: 1, height: 1 })
  const image = el('feImage', box ? { preserveAspectRatio: 'none', result: 'map' } : { x: 0, y: 0, width: 1, height: 1, preserveAspectRatio: 'none', result: 'map' })
  filter.append(
    el('feGaussianBlur', { in: 'SourceGraphic', stdDeviation: o.blur ?? 0, result: 'src' }),
    image,
    el('feDisplacementMap', { in: 'src', in2: 'map', scale: o.strength * 2 * (1 + d), xChannelSelector: 'R', yChannelSelector: 'G', result: 'dr' }),
    el('feColorMatrix', { in: 'dr', type: 'matrix', values: ONLY.r, result: 'r' }),
    el('feDisplacementMap', { in: 'src', in2: 'map', scale: o.strength * 2, xChannelSelector: 'R', yChannelSelector: 'G', result: 'dg' }),
    el('feColorMatrix', { in: 'dg', type: 'matrix', values: ONLY.g, result: 'g' }),
    el('feDisplacementMap', { in: 'src', in2: 'map', scale: o.strength * 2 * (1 - d), xChannelSelector: 'R', yChannelSelector: 'G', result: 'db' }),
    el('feColorMatrix', { in: 'db', type: 'matrix', values: ONLY.b, result: 'b' }),
    el('feBlend', { in: 'r', in2: 'g', mode: 'screen', result: 'rg' }),
    el('feBlend', { in: 'rg', in2: 'b', mode: 'screen' }),
  )
  root().appendChild(filter)

  let timer: ReturnType<typeof setTimeout> | undefined
  let drawn = ''
  const redraw = () => {
    const w = Math.round(target.offsetWidth), h = Math.round(target.offsetHeight)
    if (w < 4 || h < 4) return
    const key = `${w}x${h}`
    if (key === drawn) return
    drawn = key
    const url = displacementMap(w, h, o.radius === 'pill' ? h / 2 : o.radius, o.bezel)
    image.setAttribute('href', url)
    image.setAttributeNS('http://www.w3.org/1999/xlink', 'xlink:href', url)
  }
  /** 尺寸变了：贴图先跟着拉伸，停下来后再按最终尺寸重画 */
  const resize = () => {
    const w = target.offsetWidth, h = target.offsetHeight
    if (w < 1 || h < 1) return
    if (!box) for (const node of [filter, image]) { node.setAttribute('width', String(w)); node.setAttribute('height', String(h)) }
    if (!drawn) redraw()
    clearTimeout(timer)
    timer = setTimeout(redraw, 110)
  }
  return { id, resize, remove: () => { clearTimeout(timer); filter.remove() } }
}

/** 给元素装上折射透镜，返回卸载函数。 */
export function attachLens(target: HTMLElement, o: LensOptions): () => void {
  if (!LENS) return o.scene ? attachMirror(target, o) : () => {}
  const f = makeFilter(target, o, false)
  const ro = new ResizeObserver(f.resize)
  ro.observe(target)
  f.resize()
  const value = `url(#${f.id}) ${o.after ?? ''}`.trim()
  target.style.setProperty('backdrop-filter', value)
  target.style.setProperty('-webkit-backdrop-filter', value)
  return () => { ro.disconnect(); f.remove(); target.style.removeProperty('backdrop-filter'); target.style.removeProperty('-webkit-backdrop-filter') }
}

/* ---------- 克隆模式（Safari / iPhone） ---------- */
interface Mirror { target: HTMLElement; o: LensOptions; stage: HTMLElement; main: HTMLElement; scroll: HTMLElement; icons: HTMLElement | null; scrollers: HTMLElement[] }
const mirrors = new Set<Mirror>()
const SCROLLERS = '.cards, .gtabs'
let mainEl: HTMLElement | null = null
let realScrollers: HTMLElement[] = []
let pending: ReturnType<typeof setTimeout> | undefined

/** 克隆出来的节点不能被别处的查询当成真的 */
function scrub(node: HTMLElement) {
  for (const e of [node, ...node.querySelectorAll<HTMLElement>('[data-id], [data-origin], [id]')]) { e.removeAttribute('data-id'); e.removeAttribute('data-origin'); e.removeAttribute('id') }
  for (const img of node.querySelectorAll('img')) img.loading = 'eager'
}

/** 让克隆的画面和真实画面对齐：舞台整体反向平移到这块玻璃在屏幕上的位置 */
function place(m: Mirror) {
  const parent = m.target.offsetParent as HTMLElement | null
  if (!parent) return
  const pr = parent.getBoundingClientRect()
  m.stage.style.setProperty('--bx', `${-(pr.left + parent.clientLeft)}px`)
  m.stage.style.setProperty('--by', `${-(pr.top + parent.clientTop + m.target.offsetTop)}px`)
  if (!m.o.tracksX) m.stage.style.setProperty('--px', `${m.target.offsetLeft}px`)
}

function syncScroll() {
  if (!mainEl) return
  const y = mainEl.scrollTop
  for (const m of mirrors) m.scroll.style.transform = `translate3d(0, ${-y}px, 0)`
}

function rebuild() {
  if (!mainEl?.isConnected) return
  const page = mainEl.querySelector<HTMLElement>(':scope > div:not([hidden])')
  realScrollers = page ? [...page.querySelectorAll<HTMLElement>(SCROLLERS)] : []
  const mr = mainEl.getBoundingClientRect()
  for (const m of mirrors) {
    const copy = page?.cloneNode(true) as HTMLElement | undefined
    if (copy) scrub(copy)
    m.scroll.replaceChildren(...(copy ? [copy] : []))
    Object.assign(m.main.style, { left: `${mr.left}px`, top: `${mr.top}px`, width: `${mainEl.clientWidth}px`, height: `${mr.height}px` })
    m.scrollers = copy ? [...copy.querySelectorAll<HTMLElement>(SCROLLERS)] : []
    m.scrollers.forEach((el, i) => { el.scrollLeft = realScrollers[i]?.scrollLeft ?? 0 })
    const inner = m.target.offsetParent as HTMLElement | null
    if (m.icons && inner) {
      const ir = inner.getBoundingClientRect()
      Object.assign(m.icons.style, { left: `${ir.left + inner.clientLeft}px`, top: `${ir.top + inner.clientTop}px` })
      m.icons.replaceChildren(...[...inner.querySelectorAll<HTMLElement>(':scope > .dock-item')].map((it) => {
        const c = it.cloneNode(true) as HTMLElement
        scrub(c)
        c.style.cssText = `position:absolute;left:${it.offsetLeft}px;top:${it.offsetTop}px;width:${it.offsetWidth}px;height:${it.offsetHeight}px;transform:none`
        return c
      }))
    }
    place(m)
  }
  syncScroll()
}
const schedule = () => { clearTimeout(pending); pending = setTimeout(rebuild, 60) }

/** 忽略克隆自己引起的变化，以及鼠标聚光反复开关的 spot-on */
function relevant(m: MutationRecord) {
  const t = (m.target.nodeType === 1 ? m.target : m.target.parentElement) as Element | null
  if (!t || t.closest('.lens-mirror')) return false
  if (m.type === 'attributes' && m.attributeName === 'class') {
    const strip = (v: string | null) => (v || '').replace(/\bspot-on\b/, '').replace(/\s+/g, ' ').trim()
    return strip(m.oldValue) !== strip(t.getAttribute('class'))
  }
  return true
}

function watch() {
  if (mainEl?.isConnected) return
  mainEl = document.querySelector('main')
  if (!mainEl) return
  // 滚动事件不冒泡，用捕获同时拿到页面的纵向滚动和里面横向货架的滚动
  mainEl.addEventListener('scroll', (e) => {
    if (e.target === mainEl) return syncScroll()
    const i = realScrollers.indexOf(e.target as HTMLElement)
    if (i >= 0) for (const m of mirrors) if (m.scrollers[i]) m.scrollers[i].scrollLeft = (e.target as HTMLElement).scrollLeft
  }, { capture: true, passive: true })
  const onChange = (list: MutationRecord[]) => { if (list.some(relevant)) schedule() }
  new MutationObserver(onChange).observe(mainEl, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ['class', 'hidden', 'src'], attributeOldValue: true })
  const dock = document.querySelector('.dock-inner')
  if (dock) new MutationObserver((list) => { if (list.some((m) => relevant(m) && (m.target as Element).closest?.('.dock-item'))) schedule() }).observe(dock, { subtree: true, childList: true, attributes: true, attributeFilter: ['class'], attributeOldValue: true })
  window.addEventListener('resize', schedule)
}

function attachMirror(target: HTMLElement, o: LensOptions): () => void {
  const f = makeFilter(target, o, true)
  const box = document.createElement('div')
  box.className = 'lens-mirror'
  box.setAttribute('aria-hidden', 'true')
  box.inert = true
  box.innerHTML = `<div class="lens-stage"><div class="lens-main"><div class="lens-scroll"></div></div>${o.scene === 'dock' ? '<div class="lens-icons"></div>' : ''}</div>`
  const value = `url(#${f.id}) ${o.after ?? ''}`.trim()
  box.style.setProperty('-webkit-filter', value)
  box.style.setProperty('filter', value)
  target.appendChild(box)
  const m: Mirror = { target, o, stage: box.firstElementChild as HTMLElement, main: box.querySelector('.lens-main')!, scroll: box.querySelector('.lens-scroll')!, icons: box.querySelector('.lens-icons'), scrollers: [] }
  mirrors.add(m)
  watch()
  const ro = new ResizeObserver(() => { f.resize(); place(m) })
  ro.observe(target)
  f.resize()
  schedule()
  return () => { ro.disconnect(); mirrors.delete(m); box.remove(); f.remove() }
}

export function useLens(ref: RefObject<HTMLElement | null>, o: LensOptions) {
  useEffect(() => (ref.current ? attachLens(ref.current, o) : undefined), []) // eslint-disable-line react-hooks/exhaustive-deps
}

// 胶囊的位移量要小于边缘到中间文字或图标的距离，否则会把图标卷进边缘形成杂色
export const PILL_LENS: LensOptions = { radius: 'pill', bezel: 9, strength: 7, dispersion: 0.36, after: 'saturate(1.6) brightness(1.14)' }
export const DOCK_PILL_LENS: LensOptions = { radius: 'pill', bezel: 14, strength: 12, dispersion: 0.36, after: 'saturate(1.6) brightness(1.14)', scene: 'dock', tracksX: true }
// 面板：比胶囊多一点点雾，保证上面的字和图标看得清，但仍能看出背后画面在边缘被弯折
export const PANEL_LENS: LensOptions = { radius: 'pill', bezel: 22, strength: 38, dispersion: 0.42, blur: 2.2, after: 'saturate(1.8) brightness(0.92)', scene: 'page' }
