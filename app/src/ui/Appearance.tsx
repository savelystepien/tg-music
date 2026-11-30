import type { CSSProperties } from 'react'
import { BACKDROPS, PALETTES, paletteVars, setLook, useLook } from '../lib/theme'
import { useSheet } from './glass'
import { Check, Close } from './icons'

/** 背景本体。整页和选择面板里的小样用的是同一个东西，尺寸全按容器算，所以小样就是真实效果 */
export function Backdrop({ kind, children }: { kind: string; children?: React.ReactNode }) {
  return (
    <div className="ambient" data-bg={kind} aria-hidden>
      <i className="blob b1" /><i className="blob b2" /><i className="blob b3" />
      {children}
      <div className="ambient-veil" />
    </div>
  )
}

export function AppearanceSheet({ onClose, from }: { onClose: () => void; from?: DOMRect | null }) {
  const { backdrop, palette, coverTint } = useLook()
  // 从账号面板里那一行原位展开，也算是一层“二级页”；关掉时缩回同一处
  const { modal, dim, close, handle } = useSheet('look-row', onClose, undefined, from)
  return (
    <div className="modal-back look-back" onClick={close}>
      <i className="dim" ref={dim} />
      <div className="modal glass look" ref={modal} onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true" aria-label="外观">
        <div className="modal-grab" {...handle}><i /></div>
        <div className="look-top" {...handle}><h2>外观</h2><button className="round-close icon-btn" aria-label="关闭" onClick={close}><Close size={18} /></button></div>

        <div className="set-label">背景</div>
        <div className="look-row" role="radiogroup" aria-label="背景样式">
          {BACKDROPS.map((b) => (
            <button key={b.id} role="radio" aria-checked={backdrop === b.id} className={`look-tile${backdrop === b.id ? ' on' : ''}`} onClick={() => setLook({ backdrop: b.id })}>
              <span className="look-thumb"><Backdrop kind={b.id} /></span>
              <span className="look-name">{b.name}</span>
            </button>
          ))}
        </div>

        {([['深色', false], ['浅色', true]] as const).map(([title, light]) => (
          <div key={title}>
            <div className="set-label">配色 · {title}</div>
            <div className="look-row swatches" role="radiogroup" aria-label={`${title}配色`}>
              {PALETTES.filter((p) => !!p.light === light).map((p) => (
                <button key={p.id} role="radio" aria-checked={palette === p.id} className={`swatch${palette === p.id ? ' on' : ''}`} style={paletteVars(p) as CSSProperties} onClick={() => setLook({ palette: p.id })}>
                  <span className="swatch-dot">{palette === p.id && <Check size={18} />}</span>
                  <span className="look-name">{p.name}</span>
                </button>
              ))}
            </div>
          </div>
        ))}

        <button className="switch-row" role="switch" aria-checked={coverTint} onClick={() => setLook({ coverTint: !coverTint })}>
          <span><b>随封面变色</b><small>播放时，背景会染上当前封面的颜色</small></span>
          <i className={`switch${coverTint ? ' on' : ''}`} />
        </button>
      </div>
    </div>
  )
}
