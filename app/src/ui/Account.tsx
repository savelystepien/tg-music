import qrcode from 'qrcode-generator'
import { useEffect, useMemo, useRef, useState } from 'react'
import { cancelLogin, configured, loginWithPhone, loginWithQr, logout, resendCode, submit, useAuth } from '../tg/client'
import { getQuality, QUALITIES, setQuality, type Quality } from '../tg/source'
import { GlassTabs, useSheet } from './glass'
import { Bubble, Chevron, Close, Lock, Phone, QrIcon } from './icons'

function Qr({ value }: { value: string }) {
  const svg = useMemo(() => {
    const q = qrcode(0, 'M')
    q.addData(value)
    q.make()
    return q.createSvgTag({ cellSize: 4, margin: 0, scalable: true })
  }, [value])
  return <div className="qr" dangerouslySetInnerHTML={{ __html: svg }} />
}

const isPhone = () => matchMedia('(pointer: coarse)').matches && innerWidth < 700

/** 常用地区；groups 是本地号码的分组方式，只影响显示 */
const REGIONS: { code: string; flag: string; name: string; groups?: number[] }[] = [
  { code: '86', flag: '🇨🇳', name: '中国大陆', groups: [3, 4, 4] },
  { code: '852', flag: '🇭🇰', name: '中国香港', groups: [4, 4] },
  { code: '853', flag: '🇲🇴', name: '中国澳门', groups: [4, 4] },
  { code: '886', flag: '🇹🇼', name: '中国台湾', groups: [3, 3, 3] },
  { code: '1', flag: '🇺🇸', name: '美国 / 加拿大', groups: [3, 3, 4] },
  { code: '44', flag: '🇬🇧', name: '英国', groups: [4, 6] },
  { code: '81', flag: '🇯🇵', name: '日本', groups: [2, 4, 4] },
  { code: '82', flag: '🇰🇷', name: '韩国', groups: [2, 4, 4] },
  { code: '65', flag: '🇸🇬', name: '新加坡', groups: [4, 4] },
  { code: '60', flag: '🇲🇾', name: '马来西亚', groups: [2, 4, 4] },
  { code: '66', flag: '🇹🇭', name: '泰国' },
  { code: '84', flag: '🇻🇳', name: '越南' },
  { code: '63', flag: '🇵🇭', name: '菲律宾' },
  { code: '62', flag: '🇮🇩', name: '印度尼西亚' },
  { code: '91', flag: '🇮🇳', name: '印度', groups: [5, 5] },
  { code: '61', flag: '🇦🇺', name: '澳大利亚', groups: [3, 3, 3] },
  { code: '64', flag: '🇳🇿', name: '新西兰' },
  { code: '49', flag: '🇩🇪', name: '德国' },
  { code: '33', flag: '🇫🇷', name: '法国' },
  { code: '39', flag: '🇮🇹', name: '意大利' },
  { code: '34', flag: '🇪🇸', name: '西班牙' },
  { code: '31', flag: '🇳🇱', name: '荷兰' },
  { code: '7', flag: '🇷🇺', name: '俄罗斯', groups: [3, 3, 4] },
  { code: '380', flag: '🇺🇦', name: '乌克兰' },
  { code: '90', flag: '🇹🇷', name: '土耳其' },
  { code: '971', flag: '🇦🇪', name: '阿联酋' },
  { code: '55', flag: '🇧🇷', name: '巴西' },
]
const group = (digits: string, groups?: number[]) => {
  if (!groups) return digits
  const out: string[] = []
  let i = 0
  for (const g of groups) { if (i >= digits.length) break; out.push(digits.slice(i, i + g)); i += g }
  if (i < digits.length) out.push(digits.slice(i))
  return out.join(' ')
}
const pretty = (full: string) => {
  const d = full.replace(/\D/g, '')
  const r = [...REGIONS].sort((x, y) => y.code.length - x.code.length).find((x) => d.startsWith(x.code))
  return r ? `+${r.code} ${group(d.slice(r.code.length), r.groups)}` : `+${d}`
}

/** 区号 + 号码：区号是一枚玻璃小片，点开是系统自带的选择器；号码边输边分组 */
function PhoneField({ region, onRegion, number, onNumber, autoFocus }: { region: string; onRegion: (c: string) => void; number: string; onNumber: (n: string) => void; autoFocus?: boolean }) {
  const r = REGIONS.find((x) => x.code === region) ?? REGIONS[0]
  const change = (raw: string) => {
    // 粘贴了带区号的完整号码：自动拆开
    if (raw.trim().startsWith('+')) {
      const d = raw.replace(/\D/g, '')
      const hit = [...REGIONS].sort((x, y) => y.code.length - x.code.length).find((x) => d.startsWith(x.code))
      if (hit) { onRegion(hit.code); onNumber(d.slice(hit.code.length).slice(0, 14)); return }
    }
    onNumber(raw.replace(/\D/g, '').slice(0, 14))
  }
  return (
    <div className="phone-field">
      <label className="region">
        <span className="region-flag">{r.flag}</span>
        <span className="region-code">+{r.code}</span>
        <svg width="10" height="6" viewBox="0 0 10 6" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"><path d="m1 1 4 4 4-4" /></svg>
        <select aria-label="国家或地区" value={r.code} onChange={(e) => onRegion(e.target.value)}>
          {REGIONS.map((x) => <option key={x.code} value={x.code}>{x.flag} {x.name} +{x.code}</option>)}
        </select>
      </label>
      <input className="phone-input" autoFocus={autoFocus} value={group(number, r.groups)} onChange={(e) => change(e.target.value)} type="tel" inputMode="tel" autoComplete="tel-national" placeholder="手机号" aria-label="手机号" />
    </div>
  )
}

/** 分格验证码：上面盖着一个看不见的真输入框（短信自动填充、粘贴都照常），填满自动提交 */
function CodeBoxes({ length, value, onChange, busy, bad }: { length: number; value: string; onChange: (v: string) => void; busy: boolean; bad: number }) {
  const [focus, setFocus] = useState(false)
  return (
    <div className={`code${busy ? ' busy' : ''}${focus ? ' focus' : ''}`} key={bad} data-bad={bad > 0 || undefined}>
      {Array.from({ length }, (_, i) => (
        <span key={i} className={`code-cell${value[i] ? ' filled' : ''}${focus && i === Math.min(value.length, length - 1) && !busy ? ' cur' : ''}`}>{value[i] ?? ''}</span>
      ))}
      <input autoFocus aria-label="验证码" value={value} disabled={busy} onFocus={() => setFocus(true)} onBlur={() => setFocus(false)} onChange={(e) => onChange(e.target.value.replace(/\D/g, '').slice(0, length))} type="text" inputMode="numeric" pattern="[0-9]*" autoComplete="one-time-code" maxLength={length} />
    </div>
  )
}

function useCountdown(until: number) {
  const [left, setLeft] = useState(() => Math.max(0, Math.ceil((until - Date.now()) / 1000)))
  useEffect(() => {
    const tick = () => setLeft(Math.max(0, Math.ceil((until - Date.now()) / 1000)))
    tick()
    const t = setInterval(tick, 500)
    return () => clearInterval(t)
  }, [until])
  return left
}

const Head = ({ icon, title, children }: { icon: React.ReactNode; title: string; children?: React.ReactNode }) => (
  <header className="auth-head">
    <div className="auth-badge">{icon}</div>
    <h2>{title}</h2>
    {children && <p className="lead">{children}</p>}
  </header>
)

export function AccountSheet({ onClose, onAppearance }: { onClose: () => void; onAppearance: () => void }) {
  const { step, qr, hint, error, busy, me, via, codeLen, sentTo, retryAt, canResend } = useAuth()
  const [mode, setMode] = useState<'qr' | 'phone'>(isPhone() ? 'phone' : 'qr')
  const [region, setRegion] = useState('86')
  const [number, setNumber] = useState('')
  const [value, setValue] = useState('')
  const [bad, setBad] = useState(0)
  const [show, setShow] = useState(false)
  const [resending, setResending] = useState(false)
  const wait = useCountdown(retryAt)
  const back = useRef<HTMLDivElement>(null)
  const [quality, setQ] = useState<Quality>(getQuality())
  // 从右上角的头像原位展开；关掉时如果登录走到一半就取消
  const { modal, dim, close, handle } = useSheet('account', onClose, () => { if (step !== 'in' && step !== 'unknown') cancelLogin('out') })

  // 登录成功后稍等一下自动收起
  useEffect(() => { if (step === 'in' && !opened.current) { const t = setTimeout(() => close(), 900); return () => clearTimeout(t) } }, [step]) // eslint-disable-line react-hooks/exhaustive-deps
  const opened = useRef(step === 'in')

  // 扫码方式：打开就开始取二维码
  useEffect(() => {
    if (configured && mode === 'qr' && (step === 'out' || step === 'phone')) void loginWithQr()
  }, [mode]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { setValue(''); setShow(false) }, [step])
  // 验证码不对：清空重填，格子抖一下
  useEffect(() => { if (error && step === 'code') { setValue(''); setBad((n) => n + 1) } }, [error, step])
  // 键盘弹出时把面板顶到键盘上方；收起后把被系统推走的页面拉回原位
  useEffect(() => {
    const vv = window.visualViewport
    if (!vv) return
    const fit = () => back.current?.style.setProperty('--kb', `${Math.max(0, Math.round(innerHeight - vv.height - vv.offsetTop))}px`)
    const home = () => setTimeout(() => { if (!(document.activeElement instanceof HTMLInputElement)) scrollTo(0, 0) }, 60)
    fit()
    vv.addEventListener('resize', fit)
    vv.addEventListener('scroll', fit)
    addEventListener('focusout', home)
    return () => { vv.removeEventListener('resize', fit); vv.removeEventListener('scroll', fit); removeEventListener('focusout', home) }
  }, [])

  const pick = (m: 'qr' | 'phone') => { cancelLogin(m === 'phone' ? 'phone' : 'out'); setMode(m) }

  let body: React.ReactNode
  if (!configured) {
    body = (<>
      <h2>还没配置</h2>
      <p className="lead">这份部署没有填写 Telegram 的 api_id 和 api_hash。请参照 .env.example 创建 .env.local 后重新构建。现在可以先用演示模式体验界面。</p>
    </>)
  } else if (step === 'in' && me) {
    body = (<>
      <h2>账号</h2>
      <div className="me">
        <div className="avatar in">{me.name.slice(0, 1)}</div>
        <div><div className="me-name">{me.name}</div><div className="me-sub">{me.username ? `@${me.username}` : '已通过 Telegram 登录'}</div></div>
      </div>
      <div className="set-label">音质</div>
      <GlassTabs className="glass quality" label="音质" items={QUALITIES.map((q) => ({ id: q.id, label: q.name }))} value={quality} onChange={(q) => { setQ(q); setQuality(q) }} />
      <p className="set-note">{QUALITIES.find((q) => q.id === quality)?.note}。对之后播放的歌生效；个别平台没有对应音质时会给最接近的。</p>
      <button className="pill danger glass" onClick={() => void logout()}>退出登录</button>
      <div className="note">退出后会清除这台设备上保存的登录凭证，收藏和播放记录不受影响。</div>
      <p className="diag">屏幕 {screen.width}×{screen.height} · 窗口 {innerWidth}×{innerHeight} · 可视 {Math.round(visualViewport?.height ?? 0)} · 文档 {document.documentElement.clientHeight} · {document.documentElement.classList.contains('tall') ? '已撑满' : '默认'} · {(navigator as { standalone?: boolean }).standalone ? '主屏幕' : '浏览器'}</p>
    </>)
  } else if (step === 'password') {
    body = (
      <form onSubmit={(e) => { e.preventDefault(); if (value) submit(value) }}>
        <Head icon={<Lock size={28} />} title="两步验证">你的账号开启了两步验证，请输入密码。{hint && <><br />提示：{hint}</>}</Head>
        <div className="pw-field">
          <input autoFocus value={value} onChange={(e) => setValue(e.target.value)} type={show ? 'text' : 'password'} autoComplete="current-password" placeholder="密码" aria-label="两步验证密码" />
          <button type="button" onClick={() => setShow(!show)}>{show ? '隐藏' : '显示'}</button>
        </div>
        <p className="form-error" role="alert">{error}</p>
        <button className="pill primary spot" disabled={busy || !value}>{busy ? <><span className="spinner sm" />正在验证</> : '登录'}</button>
        <button type="button" className="link" onClick={() => pick(mode)}>重新开始</button>
      </form>
    )
  } else if (step === 'code') {
    const where = via === 'app' ? <>验证码已发到你的 <b>Telegram 应用</b>，<br />在名为“Telegram”的官方对话里。</> : via === 'sms' ? <>短信验证码已发往<br /><b>{pretty(sentTo)}</b></> : <>验证码已发往 <b>{pretty(sentTo)}</b></>
    const type = (v: string) => { setValue(v); if (v.length === codeLen) submit(v) }
    const again = async () => { setResending(true); await resendCode(); setResending(false) }
    body = (
      <form onSubmit={(e) => e.preventDefault()}>
        <Head icon={<Bubble size={28} />} title="输入验证码">{where}</Head>
        <CodeBoxes length={codeLen} value={value} onChange={type} busy={busy} bad={bad} />
        <p className="form-error" role="alert">{error}</p>
        <div className="code-foot">
          {busy ? <span className="code-wait"><span className="spinner sm" />正在验证</span>
            : !canResend ? <span className="code-wait">没收到？到 Telegram 应用里找找看</span>
            : wait > 0 ? <span className="code-wait">{wait} 秒后可以{via === 'app' ? '改发短信' : '重新发送'}</span>
            : <button type="button" className="chip" disabled={resending} onClick={() => void again()}>{resending ? '正在发送…' : via === 'app' ? '改发短信' : '重新发送'}</button>}
        </div>
        <button type="button" className="link" onClick={() => pick('phone')}>换一个号码</button>
      </form>
    )
  } else if (mode === 'qr') {
    body = (<>
      <Head icon={<QrIcon size={28} />} title="扫码登录">用手机上的 Telegram 扫描二维码，把这个播放器连接到你的账号。</Head>
      <div className="qr-wrap">{qr ? <Qr value={qr} /> : <div className="qr">{error ? <span style={{ fontSize: 14, textAlign: 'center' }}>{error}</span> : <span className="spinner" />}</div>}</div>
      <ol className="steps"><li>打开手机上的 Telegram</li><li>进入 设置 → 设备 → 连接桌面设备</li><li>对准上面的二维码</li></ol>
      {error && !qr && <button className="pill primary spot" onClick={() => void loginWithQr()}>重试</button>}
      <button className="link" onClick={() => pick('phone')}>改用手机号登录</button>
    </>)
  } else {
    const ok = number.length >= 6
    body = (
      <form onSubmit={(e) => { e.preventDefault(); if (ok && !busy) void loginWithPhone(`+${region}${number}`) }}>
        <Head icon={<Phone size={28} />} title="用手机号登录">输入注册 Telegram 时用的手机号，<br />我们会请 Telegram 给你发一个验证码。</Head>
        <PhoneField region={region} onRegion={setRegion} number={number} onNumber={setNumber} autoFocus={!isPhone()} />
        <p className="form-error" role="alert">{error}</p>
        <button className="pill primary spot" disabled={busy || !ok}>{busy ? <><span className="spinner sm" />正在发送</> : '获取验证码'}</button>
        <button type="button" className="link" onClick={() => pick('qr')}>改用扫码登录</button>
      </form>
    )
  }

  return (
    <div className="modal-back" ref={back} onClick={close}>
      <i className="dim" ref={dim} />
      <div className="modal glass" ref={modal} onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true">
        <div className="modal-grab" {...handle}><i /></div>
        <div className="modal-top"><button className="round-close icon-btn" aria-label="关闭" onClick={close}><Close size={18} /></button></div>
        <div className="auth-step" key={step === 'in' ? 'in' : step === 'code' || step === 'password' ? step : mode}>{body}</div>
        <button className="appearance-row" data-origin="look-row" onClick={onAppearance}>
          <span className="appearance-icon"><PaletteIcon /></span>
          <span className="appearance-text"><b>外观</b><small>背景样式与配色</small></span>
          <Chevron size={16} />
        </button>
        {configured && step !== 'in' && <p className="privacy"><Lock size={13} />登录凭证只存在这台设备上，不经过任何第三方服务器。<br />本应用开源，只和音乐 Bot 对话，不读取你的其他聊天。</p>}
      </div>
    </div>
  )
}

const PaletteIcon = () => <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round"><path d="M12 3.5a8.5 8.5 0 1 0 0 17c1.3 0 2-.9 2-1.9 0-.5-.2-.9-.5-1.3-.3-.4-.5-.8-.5-1.3 0-1.1.9-2 2-2h1.8a3.7 3.7 0 0 0 3.7-3.7C20.5 6.5 16.7 3.5 12 3.5z" /><path d="M7.8 12.3h.01M9.3 8.3h.01M13.3 7.3h.01M16.6 9.8h.01" strokeWidth="2.6" /></svg>
