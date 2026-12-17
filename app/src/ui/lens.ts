// 真实的玻璃折射：给元素生成一张位移贴图（边缘一圈把画面向内弯折），
// 不同颜色的光弯折得不一样多（红光最多、蓝光最少），边缘就散成一道彩虹。
// 分成几层颜色由 bands 决定：3 层就是红绿蓝，7 层是连续的光谱。
// - Chromium（Chrome、Edge 等）：位移贴图直接用作 backdrop-filter，折射的就是背后的真实画面。
// - Safari / iPhone：backdrop-filter 不认位移贴图。停靠栏的胶囊改用"透镜里放一张图"的做法（见 Dock.tsx）：
//   把图标照原位画成一张图放进胶囊，对这张图做位移和色散，真实图标在胶囊底下挖洞。其余玻璃只有 CSS 材质（styles.css 开头）。
import { useEffect, useRef, type RefObject } from 'react'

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
  /** 红光和蓝光位移强度的差异，越大色散越明显 */
  dispersion?: number
  /** 折射前先做的轻微模糊 */
  blur?: number
  /** 光谱分几层：3 是红绿蓝三层（只有红边蓝边）；7 是红橙黄绿青蓝，边缘是连续的彩虹 */
  bands?: number
  /** 各层合起来以后再提多少饱和度，彩虹边更艳（1 不变）。白色和灰色不受影响 */
  vivid?: number
  /** 整体提亮。只给透明底的图标图用；背后是真实画面时别用，会发白 */
  gain?: number
  /** 静止时色散留几成（0~1），剩下的由 spread() 随拖动拉满。默认 1：一直是满的 */
  calm?: number
  /** 拖动时折射整体再加强多少（0.5 表示拉满时弯折是静止时的 1.5 倍）。默认 0 */
  surge?: number
  /** 透镜里的"图标"换成这个颜色。ink 说明图标是浅色（深色配色）还是深色（亮色配色），用来分辨哪些像素算图标 */
  tint?: { color: string; ink: 'light' | 'dark' }
}

export interface LensFilter {
  id: string
  resize(): void
  remove(): void
  /** 色散的强弱：0 是静止时（calm），1 是拉满 */
  spread(t: number): void
}

/** 色相（0~360 度）对应的纯色，RGB 各 0~1 */
function hue(h: number): [number, number, number] {
  const f = (n: number) => { const k = (n + h / 60) % 6; return 1 - Math.max(0, Math.min(k, 4 - k, 1)) }
  return [f(5), f(3), f(1)]
}

/** 饱和度 s、亮度增益 g 的颜色矩阵（和 CSS saturate() 同一套系数，但允许 s > 1） */
function saturateMatrix(s: number, g: number): string {
  const [r, gr, b] = [0.2126, 0.7152, 0.0722]
  const rows = [
    [r + (1 - r) * s, gr - gr * s, b - b * s],
    [r - r * s, gr + (1 - gr) * s, b - b * s],
    [r - r * s, gr - gr * s, b + (1 - b) * s],
  ]
  return rows.map((row) => `${row.map((v) => (v * g).toFixed(4)).join(' ')} 0 0`).join('  ') + '  0 0 0 1 0'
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
/** 建一个折射滤镜。box 为真时用相对坐标（克隆模式，滤镜作用在元素自身内容上），否则用像素坐标（backdrop-filter）。 */
export function makeFilter(target: HTMLElement, o: LensOptions, box: boolean): LensFilter {
  const id = `lens-${++count}`
  const d = o.dispersion ?? 0.3
  const filter = box
    ? el('filter', { id, x: 0, y: 0, width: 1, height: 1, 'color-interpolation-filters': 'sRGB' })
    : el('filter', { id, filterUnits: 'userSpaceOnUse', primitiveUnits: 'userSpaceOnUse', 'color-interpolation-filters': 'sRGB', x: 0, y: 0, width: 1, height: 1 })
  const image = el('feImage', box ? { preserveAspectRatio: 'none', result: 'map' } : { x: 0, y: 0, width: 1, height: 1, preserveAspectRatio: 'none', result: 'map' })
  filter.append(el('feGaussianBlur', { in: 'SourceGraphic', stdDeviation: o.blur ?? 0, result: 'src' }), image)

  // 光谱：色相从 0 度（红）均匀排到 240 度（蓝）。每层只留自己那种颜色，各通道的权重归一化，
  // 所以几层叠回去正好是原来的颜色（白还是白）；只有在各层错开的边缘，才露出彩虹。
  // 3 层时正好是纯红、纯绿、纯蓝。
  const n = Math.max(3, Math.round(o.bands ?? 3))
  const colors = Array.from({ length: n }, (_, i) => hue((240 * i) / (n - 1)))
  const total = [0, 1, 2].map((c) => colors.reduce((sum, rgb) => sum + rgb[c], 0))
  // 红光弯得最多（1 + d），蓝光最少（1 - d）。t 是拖动的程度（0 静止，1 拉满）：
  // 色散从 calm 涨到满，整体弯折再乘上 1 + surge
  const calm = o.calm ?? 1, surge = o.surge ?? 0
  const scale = (i: number, t: number) => {
    const k = calm + (1 - calm) * t
    return o.strength * 2 * (1 + surge * t) * (1 + d * k * (1 - (2 * i) / (n - 1)))
  }
  const displacers: SVGFEDisplacementMapElement[] = []
  colors.forEach((rgb, i) => {
    const w = rgb.map((v, c) => (v / total[c]).toFixed(4))
    const shifted = el('feDisplacementMap', { in: 'src', in2: 'map', scale: scale(i, 0), xChannelSelector: 'R', yChannelSelector: 'G', result: `d${i}` })
    displacers.push(shifted)
    filter.append(shifted, el('feColorMatrix', { in: `d${i}`, type: 'matrix', values: `${w[0]} 0 0 0 0  0 ${w[1]} 0 0 0  0 0 ${w[2]} 0 0  0 0 0 1 0`, result: `c${i}` }))
    // 一层层加起来（arithmetic：k2 * 前面的和 + k3 * 这一层）
    if (i > 0) filter.append(el('feComposite', { in: i === 1 ? 'c0' : `s${i - 1}`, in2: `c${i}`, operator: 'arithmetic', k1: 0, k2: 1, k3: 1, k4: 0, result: `s${i}` }))
  })
  let last = `s${n - 1}`
  if ((o.vivid ?? 1) !== 1 || (o.gain ?? 1) !== 1) {
    filter.append(el('feColorMatrix', { in: last, type: 'matrix', values: saturateMatrix(o.vivid ?? 1, o.gain ?? 1), result: 'vivid' }))
    last = 'vivid'
  }
  if (o.tint) {
    // 换色：按亮度挑出"图标"——深色配色里图标是亮的，亮色配色里图标是暗的。
    // 阈值很陡，只有接近图标颜色的像素才换色；玻璃本身和彩虹边都保持原样。
    const lum = o.tint.ink === 'light' ? '0.2126 0.7152 0.0722 0 0' : '-0.2126 -0.7152 -0.0722 0 1'
    // 门槛：深色配色里，亮度 0.45 以下（玻璃）不换、0.8 以上（图标）全换；
    // 亮色配色里，灰色图标压在白玻璃上只比玻璃暗一点，所以"比白暗 0.2 以上"就开始换、暗 0.4 全换
    const [slope, intercept] = o.tint.ink === 'light' ? [2.857, -1.286] : [5, -1]
    const mask = el('feComponentTransfer', { in: 'lum', result: 'mask' })
    mask.append(el('feFuncA', { type: 'linear', slope, intercept }))
    filter.append(
      el('feColorMatrix', { in: last, type: 'matrix', values: `0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  ${lum}`, result: 'lum' }),
      mask,
      el('feComposite', { in: 'mask', in2: last, operator: 'in', result: 'mask2' }), // 透明的地方不算图标
      el('feFlood', { 'flood-color': o.tint.color, result: 'ink' }),
      el('feComposite', { in: 'ink', in2: 'mask2', operator: 'in', result: 'inked' }),
      el('feComposite', { in: 'inked', in2: last, operator: 'over' }),
    )
  }
  // 最后一个滤镜单元的输出就是整个滤镜的结果
  root().appendChild(filter)

  let spreadAt = 0
  const spread = (t: number) => {
    const v = Math.max(0, Math.min(1, t))
    if (Math.abs(v - spreadAt) < 0.005) return // 没变就不碰 DOM，免得每帧都让滤镜重算
    spreadAt = v
    displacers.forEach((node, i) => node.setAttribute('scale', scale(i, v).toFixed(2)))
  }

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
  return { id, resize, spread, remove: () => { clearTimeout(timer); filter.remove() } }
}

/** 给元素装上折射透镜。不支持的浏览器里 filter 是 null，什么也不做。 */
export function attachLens(target: HTMLElement, o: LensOptions): { filter: LensFilter | null; detach: () => void } {
  if (!LENS) return { filter: null, detach: () => {} }
  const f = makeFilter(target, o, false)
  const ro = new ResizeObserver(f.resize)
  ro.observe(target)
  f.resize()
  // 只把折射写进 --g-lens，由 CSS 接在玻璃材质（模糊、提色）的后面：backdrop-filter: var(--g-filter) var(--g-lens,)
  target.style.setProperty('--g-lens', `url(#${f.id})`)
  return { filter: f, detach: () => { ro.disconnect(); f.remove(); target.style.removeProperty('--g-lens') } }
}

/** deps 变了（比如换了配色）就重建滤镜。返回的 ref 指向当前的滤镜，可以调 spread() */
export function useLens(ref: RefObject<HTMLElement | null>, o: LensOptions, deps: unknown[] = []) {
  const handle = useRef<LensFilter | null>(null)
  useEffect(() => {
    if (!ref.current) return
    const { filter, detach } = attachLens(ref.current, o)
    handle.current = filter
    return () => { detach(); handle.current = null }
  }, deps) // eslint-disable-line react-hooks/exhaustive-deps
  return handle
}

// 胶囊的位移量要小于边缘到中间文字或图标的距离，否则会把图标卷进边缘形成杂色
export const PILL_LENS: LensOptions = { radius: 'pill', bezel: 9, strength: 7, dispersion: 0.36 }
// 停靠栏的胶囊：七层光谱的彩虹边。静止时色散只留三成、弯折也轻；按住拖动时色散拉满、弯折加强到 2.2 倍，
// 经过的图标被拉进边缘、散成彩虹（见 Dock.tsx 的 spread）。折射带 20px：静止时碰不到正中的图标，胶囊是干净的
export const DOCK_PILL_LENS: LensOptions = { radius: 'pill', bezel: 20, strength: 12, dispersion: 0.6, bands: 7, vivid: 2.2, calm: 0.3, surge: 1.2 }
// 面板：边缘折射得更深，能看出背后画面在边缘被弯折；模糊和提色由 CSS 的玻璃材质先做
export const PANEL_LENS: LensOptions = { radius: 'pill', bezel: 22, strength: 38, dispersion: 0.42 }
// Safari / iPhone 上胶囊里那张图标图用的折射：边缘一圈把经过的图标挤弯，拖动时散出彩虹边。
// 这张图是透明底上的图标，所以可以整体提亮（gain），彩虹边更亮
export const ICON_LENS: LensOptions = { radius: 'pill', bezel: 18, strength: 9, dispersion: 0.6, bands: 7, vivid: 2.2, gain: 1.4, calm: 0.25, surge: 1.2 }
