// 外观：背景样式 + 配色，存在本机。配色同时决定背景的三团光和有色玻璃的颜色，整套界面跟着走。
import { create } from 'zustand'

export const BACKDROPS = [
  { id: 'flow', name: '流光' },
  { id: 'aurora', name: '极光' },
  { id: 'horizon', name: '晨昏' },
  { id: 'stars', name: '星野' },
  { id: 'ripple', name: '涟漪' },
  { id: 'bokeh', name: '光斑' },
  { id: 'prism', name: '棱彩' },
  { id: 'calm', name: '静夜' },
] as const
export type Backdrop = (typeof BACKDROPS)[number]['id']

export interface Palette {
  id: string
  name: string
  /** 背景底色 */
  base: string
  /** 三团环境光，"r g b" */
  amb: [string, string, string]
  /** 有色玻璃的上沿、下沿 */
  tintA: string
  tintB: string
  /** 强调文字、强调色 */
  soft: string
  accent: string
  /** 亮色模式：浅底、深色文字 */
  light?: boolean
}
export const PALETTES: Palette[] = [
  { id: 'rose', name: '玫瑰香槟', base: '#0a0a12', amb: ['160 44 85', '42 60 150', '154 106 52'], tintA: '255 208 190', tintB: '216 98 130', soft: '#f4c9ba', accent: '#ee7590' },
  { id: 'abyss', name: '深海', base: '#050c12', amb: ['14 116 128', '24 52 140', '36 150 122'], tintA: '190 240 236', tintB: '40 150 172', soft: '#bfe9e4', accent: '#4fc3c8' },
  { id: 'dusk', name: '暮紫', base: '#0b0814', amb: ['98 44 168', '178 66 126', '34 46 130'], tintA: '228 208 255', tintB: '138 92 214', soft: '#dccdf8', accent: '#b08cf0' },
  { id: 'amber', name: '琥珀', base: '#100a07', amb: ['172 84 26', '120 30 42', '186 138 40'], tintA: '255 226 172', tintB: '222 132 54', soft: '#f6dcae', accent: '#f0a04a' },
  { id: 'moss', name: '松林', base: '#070d0a', amb: ['44 112 66', '118 104 32', '18 84 78'], tintA: '224 238 192', tintB: '96 152 92', soft: '#dfe9c4', accent: '#9bc46a' },
  { id: 'moon', name: '月白', base: '#090b11', amb: ['74 88 118', '40 50 86', '112 116 130'], tintA: '232 238 250', tintB: '128 146 184', soft: '#dfe6f4', accent: '#a8b8dc' },
  { id: 'sunset', name: '落日', base: '#110810', amb: ['214 88 44', '176 44 110', '82 40 150'], tintA: '255 206 160', tintB: '232 96 96', soft: '#ffd0b0', accent: '#ff8a6a' },
  { id: 'neon', name: '霓虹', base: '#07060f', amb: ['214 40 170', '20 170 214', '110 50 230'], tintA: '250 190 255', tintB: '96 130 250', soft: '#e6c8ff', accent: '#c08bff' },
  { id: 'glacier', name: '冰川', base: '#061016', amb: ['40 150 196', '150 200 220', '30 80 150'], tintA: '214 244 255', tintB: '70 160 214', soft: '#cfeaf6', accent: '#6cc4ea' },
  { id: 'wine', name: '酒红', base: '#10060a', amb: ['140 22 48', '70 20 60', '150 80 40'], tintA: '255 196 190', tintB: '176 44 70', soft: '#f2c2bc', accent: '#e0647a' },
  { id: 'ink', name: '墨', base: '#08080a', amb: ['58 58 66', '30 31 38', '82 76 66'], tintA: '242 238 230', tintB: '150 146 138', soft: '#e8e2d6', accent: '#d8cfc0' },
  // —— 亮色 ——
  { id: 'mist', name: '晨雾', light: true, base: '#f3eff6', amb: ['246 178 200', '178 190 246', '252 214 178'], tintA: '244 150 178', tintB: '196 82 128', soft: '#a83f6c', accent: '#d2547e' },
  { id: 'cream', name: '奶油', light: true, base: '#f8f2e7', amb: ['250 200 140', '246 170 150', '236 220 150'], tintA: '244 178 96', tintB: '208 120 52', soft: '#9a5a1e', accent: '#d07a2c' },
  { id: 'mint', name: '薄荷', light: true, base: '#ecf5f1', amb: ['150 226 200', '160 206 240', '214 236 160'], tintA: '96 204 174', tintB: '36 146 132', soft: '#1c7a6c', accent: '#2a9c8a' },
  { id: 'sky', name: '晴空', light: true, base: '#ecf2fa', amb: ['150 196 250', '196 180 250', '170 232 240'], tintA: '120 176 248', tintB: '58 110 214', soft: '#2c5cb4', accent: '#3f78dc' },
  { id: 'sakura', name: '樱', light: true, base: '#fcf0f3', amb: ['252 176 198', '250 206 190', '226 186 240'], tintA: '250 150 180', tintB: '222 84 132', soft: '#b83a6a', accent: '#e05588' },
  { id: 'lilac', name: '丁香', light: true, base: '#f3f0fa', amb: ['200 180 250', '246 184 226', '176 204 250'], tintA: '186 160 250', tintB: '124 88 214', soft: '#6642b8', accent: '#8a62e0' },
  { id: 'paper', name: '纸', light: true, base: '#f4f2ee', amb: ['214 208 198', '226 222 214', '198 200 206'], tintA: '120 116 110', tintB: '52 50 48', soft: '#4a4640', accent: '#6a655c' },
]

interface Look { backdrop: Backdrop; palette: string; coverTint: boolean }
const KEY = 'look-v1'
const saved = ((): Partial<Look> => { try { return JSON.parse(localStorage.getItem(KEY) || '{}') } catch { return {} } })()
const initial: Look = {
  backdrop: BACKDROPS.some((b) => b.id === saved.backdrop) ? saved.backdrop! : 'flow',
  palette: PALETTES.some((p) => p.id === saved.palette) ? saved.palette! : 'rose',
  coverTint: saved.coverTint ?? true,
}
export const useLook = create<Look>(() => initial)

/** 把一套配色写到某个元素上（默认整页）；预览小样也用它 */
export function paletteVars(p: Palette): Record<string, string> {
  return { '--amb-base': p.base, '--amb-1': p.amb[0], '--amb-2': p.amb[1], '--amb-3': p.amb[2], '--ink': p.light ? '34 28 44' : '255 255 255', '--tint-a': p.tintA, '--tint-b': p.tintB, '--champagne': p.soft, '--accent': p.accent }
}
function apply(l: Look) {
  const p = PALETTES.find((x) => x.id === l.palette) ?? PALETTES[0]
  const root = document.documentElement
  for (const [k, v] of Object.entries(paletteVars(p))) root.style.setProperty(k, v)
  root.style.backgroundColor = p.base
  root.classList.toggle('light', !!p.light)
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', p.base)
}
apply(initial)
export function setLook(patch: Partial<Look>) {
  useLook.setState(patch)
  const l = useLook.getState()
  apply(l)
  try { localStorage.setItem(KEY, JSON.stringify({ backdrop: l.backdrop, palette: l.palette, coverTint: l.coverTint })) } catch { /* 存不了就只在这次生效 */ }
}
