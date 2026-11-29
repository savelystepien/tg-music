// 外观：背景样式 + 配色，存在本机。配色同时决定背景的三团光和有色玻璃的颜色，整套界面跟着走。
import { create } from 'zustand'

export const BACKDROPS = [
  { id: 'flow', name: '流光' },
  { id: 'aurora', name: '极光' },
  { id: 'horizon', name: '晨昏' },
  { id: 'stars', name: '星野' },
  { id: 'ripple', name: '涟漪' },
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
}
export const PALETTES: Palette[] = [
  { id: 'rose', name: '玫瑰香槟', base: '#0a0a12', amb: ['160 44 85', '42 60 150', '154 106 52'], tintA: '255 208 190', tintB: '216 98 130', soft: '#f4c9ba', accent: '#ee7590' },
  { id: 'abyss', name: '深海', base: '#050c12', amb: ['14 116 128', '24 52 140', '36 150 122'], tintA: '190 240 236', tintB: '40 150 172', soft: '#bfe9e4', accent: '#4fc3c8' },
  { id: 'dusk', name: '暮紫', base: '#0b0814', amb: ['98 44 168', '178 66 126', '34 46 130'], tintA: '228 208 255', tintB: '138 92 214', soft: '#dccdf8', accent: '#b08cf0' },
  { id: 'amber', name: '琥珀', base: '#100a07', amb: ['172 84 26', '120 30 42', '186 138 40'], tintA: '255 226 172', tintB: '222 132 54', soft: '#f6dcae', accent: '#f0a04a' },
  { id: 'moss', name: '松林', base: '#070d0a', amb: ['44 112 66', '118 104 32', '18 84 78'], tintA: '224 238 192', tintB: '96 152 92', soft: '#dfe9c4', accent: '#9bc46a' },
  { id: 'moon', name: '月白', base: '#090b11', amb: ['74 88 118', '40 50 86', '112 116 130'], tintA: '232 238 250', tintB: '128 146 184', soft: '#dfe6f4', accent: '#a8b8dc' },
  { id: 'ink', name: '墨', base: '#08080a', amb: ['58 58 66', '30 31 38', '82 76 66'], tintA: '242 238 230', tintB: '150 146 138', soft: '#e8e2d6', accent: '#d8cfc0' },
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
  return { '--amb-base': p.base, '--amb-1': p.amb[0], '--amb-2': p.amb[1], '--amb-3': p.amb[2], '--tint-a': p.tintA, '--tint-b': p.tintB, '--champagne': p.soft, '--accent': p.accent }
}
function apply(l: Look) {
  const p = PALETTES.find((x) => x.id === l.palette) ?? PALETTES[0]
  const root = document.documentElement
  for (const [k, v] of Object.entries(paletteVars(p))) root.style.setProperty(k, v)
  root.style.backgroundColor = p.base
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', p.base)
}
apply(initial)
export function setLook(patch: Partial<Look>) {
  useLook.setState(patch)
  const l = useLook.getState()
  apply(l)
  try { localStorage.setItem(KEY, JSON.stringify({ backdrop: l.backdrop, palette: l.palette, coverTint: l.coverTint })) } catch { /* 存不了就只在这次生效 */ }
}
