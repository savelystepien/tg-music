// 真实的玻璃折射：给元素生成一张位移贴图（边缘一圈把背后的画面向内弯折），
// 作为 backdrop-filter 的 SVG 滤镜；红、绿、蓝三个通道用不同的位移强度，边缘就出现色散。
// Chromium 使用完整位移；Safari/WebKit 使用实时模糊加边缘放大采样与色散高光。
import { useEffect, type RefObject } from 'react'

export const LENS = /Chrome\//.test(navigator.userAgent) && !/Firefox\//.test(navigator.userAgent)
const BACKDROP = CSS.supports('backdrop-filter', 'blur(1px)') || CSS.supports('-webkit-backdrop-filter', 'blur(1px)')
export const SOFT_LENS = !LENS && BACKDROP
if (LENS) document.documentElement.classList.add('lens')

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

/** 给元素装上折射透镜；尺寸变化时贴图跟着拉伸，停下来后再按最终尺寸重画。返回卸载函数。 */
export function attachLens(target: HTMLElement, o: LensOptions): () => void {
  if (!LENS) {
    if (!SOFT_LENS) return () => {}
    target.dataset.softLens = ''
    return () => { delete target.dataset.softLens }
  }
  const id = `lens-${++count}`
  const d = o.dispersion ?? 0.3
  const filter = el('filter', { id, filterUnits: 'userSpaceOnUse', primitiveUnits: 'userSpaceOnUse', 'color-interpolation-filters': 'sRGB', x: 0, y: 0, width: 1, height: 1 })
  const image = el('feImage', { x: 0, y: 0, width: 1, height: 1, preserveAspectRatio: 'none', result: 'map' })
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
  const resize = () => {
    const w = target.offsetWidth, h = target.offsetHeight
    if (w < 1 || h < 1) return
    for (const node of [filter, image]) { node.setAttribute('width', String(w)); node.setAttribute('height', String(h)) }
    if (!drawn) redraw()
    clearTimeout(timer)
    timer = setTimeout(redraw, 110)
  }
  const ro = new ResizeObserver(resize)
  ro.observe(target)
  resize()
  const value = `url(#${id}) ${o.after ?? ''}`.trim()
  target.style.setProperty('backdrop-filter', value)
  target.style.setProperty('-webkit-backdrop-filter', value)
  return () => { ro.disconnect(); clearTimeout(timer); filter.remove(); target.style.removeProperty('backdrop-filter'); target.style.removeProperty('-webkit-backdrop-filter') }
}

export function useLens(ref: RefObject<HTMLElement | null>, o: LensOptions) {
  useEffect(() => (ref.current ? attachLens(ref.current, o) : undefined), []) // eslint-disable-line react-hooks/exhaustive-deps
}

// 胶囊的位移量要小于边缘到中间文字或图标的距离，否则会把图标卷进边缘形成杂色
export const PILL_LENS: LensOptions = { radius: 'pill', bezel: 9, strength: 7, dispersion: 0.36, after: 'saturate(1.6) brightness(1.14)' }
export const DOCK_PILL_LENS: LensOptions = { radius: 'pill', bezel: 14, strength: 12, dispersion: 0.36, after: 'saturate(1.6) brightness(1.14)' }
// 面板：比胶囊多一点点雾，保证上面的字和图标看得清，但仍能看出背后画面在边缘被弯折
export const PANEL_LENS: LensOptions = { radius: 'pill', bezel: 22, strength: 38, dispersion: 0.42, blur: 2.2, after: 'saturate(1.8) brightness(0.92)' }
