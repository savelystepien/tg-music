import type { SVGProps } from 'react'

type P = SVGProps<SVGSVGElement> & { size?: number }
const base = (size = 24, p: P) => ({ width: size, height: size, viewBox: '0 0 24 24', fill: 'currentColor', ...p, size: undefined })
const line = (size = 24, p: P) => ({ ...base(size, p), fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const })

export const Play = ({ size, ...p }: P) => <svg {...base(size, p)}><path d="M7.5 4.6c0-1 1.1-1.6 2-1.1l11 7.4c.8.5.8 1.7 0 2.2l-11 7.4c-.9.5-2-.1-2-1.1z" /></svg>
export const Pause = ({ size, ...p }: P) => <svg {...base(size, p)}><rect x="5.5" y="4" width="4.6" height="16" rx="1.4" /><rect x="13.9" y="4" width="4.6" height="16" rx="1.4" /></svg>
export const Next = ({ size, ...p }: P) => <svg {...base(size, p)}><path d="M2.5 6.2c0-.9 1-1.4 1.7-.9l7.3 5v-4.1c0-.9 1-1.4 1.7-.9l8.2 5.8c.6.4.6 1.300 0 1.700l-8.200 5.800c-.7.5-1.700 0-1.700-.9v-4.100l-7.300 5c-.7.5-1.700 0-1.700-.9z" /></svg>
export const Prev = ({ size, ...p }: P) => <svg {...base(size, p)} style={{ transform: 'scaleX(-1)', ...p.style }}><path d="M2.5 6.2c0-.9 1-1.4 1.7-.9l7.3 5v-4.1c0-.9 1-1.4 1.7-.9l8.2 5.8c.6.4.6 1.300 0 1.700l-8.200 5.800c-.7.5-1.700 0-1.700-.9v-4.100l-7.300 5c-.7.5-1.700 0-1.700-.9z" /></svg>
export const Heart = ({ size, filled, ...p }: P & { filled?: boolean }) => <svg {...line(size, p)} fill={filled ? 'currentColor' : 'none'}><path d="M12 20.5s-7.500-4.400-7.500-10.200a4.300 4.300 0 0 1 7.500-2.900 4.300 4.300 0 0 1 7.500 2.900c0 5.800-7.500 10.200-7.500 10.200z" /></svg>
export const Search = ({ size, ...p }: P) => <svg {...line(size, p)} strokeWidth={2.2}><circle cx="10.800" cy="10.800" r="6.300" /><path d="m20 20-4.500-4.500" /></svg>
export const Home = ({ size, ...p }: P) => <svg {...base(size, p)}><path d="M10.700 3.300a2 2 0 0 1 2.600 0l6.500 5.600c.4.400.7 1 .7 1.500v8.100a2 2 0 0 1-2 2h-3.200a.8.800 0 0 1-.8-.8v-4.200a1 1 0 0 0-1-1h-3a1 1 0 0 0-1 1v4.200c0 .4-.4.8-.8.8H5.500a2 2 0 0 1-2-2v-8.100c0-.6.300-1.100.700-1.500z" /></svg>
export const Library = ({ size, ...p }: P) => <svg {...base(size, p)}><rect x="3" y="4" width="3.400" height="16" rx="1.200" /><rect x="8.300" y="4" width="3.400" height="16" rx="1.200" /><path d="M14.200 6.500a1.200 1.200 0 0 1 .900-1.500l1-.300a1.200 1.200 0 0 1 1.500.900l3.400 12.800a1.200 1.200 0 0 1-.900 1.500l-1 .300a1.200 1.200 0 0 1-1.500-.900z" /></svg>
export const Lyrics = ({ size, ...p }: P) => <svg {...line(size, p)}><path d="M5 5.500h14a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2h-6l-4.500 3.500v-3.500H5a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2z" /><path d="M7.500 9.500h9M7.500 12.800h5.500" /></svg>
export const Queue = ({ size, ...p }: P) => <svg {...line(size, p)} strokeWidth={2.200}><path d="M4 6.500h16M4 12h16M4 17.500h10" /></svg>
export const Shuffle = ({ size, ...p }: P) => <svg {...line(size, p)}><path d="M3 7h3.500c2 0 3.200 1 4.300 2.700l2.400 4.600c1.100 1.700 2.300 2.700 4.300 2.700H21M17.500 4.500 21 7l-3.500 2.500M3 17h3.500c1.300 0 2.300-.4 3.100-1.200M17.500 14.500 21 17l-3.500 2.500M13.900 8.200C14.700 7.400 15.700 7 17 7h4" /></svg>
export const Repeat = ({ size, one, ...p }: P & { one?: boolean }) => <svg {...line(size, p)}><path d="M17 3.500 20.500 7 17 10.500M20.500 7H8a4.500 4.500 0 0 0-4.500 4.500v.5M7 20.500 3.500 17 7 13.500M3.500 17H16a4.500 4.500 0 0 0 4.500-4.500V12" />{one && <text x="12" y="14.600" fontSize="7" fontWeight="800" textAnchor="middle" stroke="none" fill="currentColor">1</text>}</svg>
export const Chevron = ({ size, ...p }: P) => <svg {...line(size, p)} strokeWidth={2.400}><path d="m9 5 7 7-7 7" /></svg>
export const Close = ({ size, ...p }: P) => <svg {...line(size, p)} strokeWidth={2.400}><path d="M6 6l12 12M18 6 6 18" /></svg>
export const More = ({ size, ...p }: P) => <svg {...base(size, p)}><circle cx="5" cy="12" r="1.900" /><circle cx="12" cy="12" r="1.900" /><circle cx="19" cy="12" r="1.900" /></svg>
export const Note = ({ size, ...p }: P) => <svg {...base(size, p)}><path d="M19.500 3.600v11.700a3.300 3.300 0 1 1-2-3V7.400l-8 1.800v8.300a3.300 3.300 0 1 1-2-3V6.200c0-.7.500-1.300 1.200-1.500l9-2.100a1.500 1.500 0 0 1 1.800 1z" /></svg>
export const User = ({ size, ...p }: P) => <svg {...base(size, p)}><circle cx="12" cy="8.500" r="4" /><path d="M4.500 19.500c0-3.300 3.400-5.500 7.500-5.500s7.500 2.200 7.500 5.500c0 .6-.4 1-1 1h-13c-.6 0-1-.4-1-1z" /></svg>
export const Phone = ({ size, ...p }: P) => <svg {...line(size, p)} strokeWidth={1.8}><rect x="6.500" y="2.500" width="11" height="19" rx="3" /><path d="M10.500 5.300h3" /></svg>
export const Bubble = ({ size, ...p }: P) => <svg {...line(size, p)} strokeWidth={1.8}><path d="M12 3.500c5 0 9 3.400 9 7.700s-4 7.700-9 7.700c-.9 0-1.800-.1-2.600-.3L5 20.500l.9-3.500C4.100 15.600 3 13.500 3 11.200c0-4.300 4-7.700 9-7.700z" /><path d="M8.300 11.300h.01M12 11.300h.01M15.700 11.300h.01" strokeWidth={2.4} /></svg>
export const Lock = ({ size, ...p }: P) => <svg {...line(size, p)} strokeWidth={1.8}><rect x="4.500" y="10.500" width="15" height="10.500" rx="3" /><path d="M8 10.500V7.800a4 4 0 0 1 8 0v2.700" /></svg>
export const QrIcon = ({ size, ...p }: P) => <svg {...line(size, p)} strokeWidth={1.8}><rect x="3.500" y="3.500" width="6.500" height="6.500" rx="1.500" /><rect x="14" y="3.500" width="6.500" height="6.500" rx="1.500" /><rect x="3.500" y="14" width="6.500" height="6.500" rx="1.500" /><path d="M14 14h2.500v2.500M20.500 14v.01M14 20.500h.01M17.500 20.500h3v-3" /></svg>
export const Download = ({ size, ...p }: P) => <svg {...line(size, p)}><path d="M12 4v10.500M7.500 10.500 12 15l4.500-4.500M5 19.500h14" /></svg>
export const Share = ({ size, ...p }: P) => <svg {...line(size, p)}><path d="M12 14.500V3.500M8 7l4-3.500L16 7M6.500 11H6a2 2 0 0 0-2 2v5.500a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V13a2 2 0 0 0-2-2h-.5" /></svg>
export const Check = ({ size, ...p }: P) => <svg {...line(size, p)} strokeWidth={2.400}><path d="m5 12.500 4.500 4.500L19 7.500" /></svg>
