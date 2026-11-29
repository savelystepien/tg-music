import qrcode from 'qrcode-generator'
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { cancelLogin, configured, loginWithPhone, loginWithQr, logout, resendCode, submit, useAuth } from '../tg/client'
import { getQuality, QUALITIES, setQuality, type Quality } from '../tg/source'
import { expandFrom, GlassTabs, originRect } from './glass'
import { Close } from './icons'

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

export function AccountSheet({ onClose }: { onClose: () => void }) {
  const { step, qr, hint, error, busy, me, via } = useAuth()
  const [mode, setMode] = useState<'qr' | 'phone'>(isPhone() ? 'phone' : 'qr')
  const [phone, setPhone] = useState('+86')
  const [value, setValue] = useState('')
  const [quality, setQ] = useState<Quality>(getQuality())
  const modal = useRef<HTMLDivElement>(null)
  const closing = useRef(false)

  // 从停靠栏的账号图标原位展开
  useLayoutEffect(() => {
    const a = modal.current && expandFrom(modal.current, originRect('dock-account'), true, 26)
    a?.finished.then(() => a.cancel()).catch(() => {})
  }, [])
  // 登录成功后稍等一下自动收起
  useEffect(() => { if (step === 'in' && !opened.current) { const t = setTimeout(() => close(), 900); return () => clearTimeout(t) } }, [step]) // eslint-disable-line react-hooks/exhaustive-deps
  const opened = useRef(step === 'in')

  // 扫码方式：打开就开始取二维码
  useEffect(() => {
    if (configured && mode === 'qr' && (step === 'out' || step === 'phone')) void loginWithQr()
  }, [mode]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { setValue('') }, [step])

  const close = () => {
    if (closing.current) return
    closing.current = true
    if (step !== 'in' && step !== 'unknown') cancelLogin('out')
    const a = modal.current && expandFrom(modal.current, originRect('dock-account'), false, 26)
    if (a) a.finished.then(onClose).catch(onClose)
    else onClose()
  }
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
    </>)
  } else if (step === 'code' || step === 'password') {
    const pw = step === 'password'
    body = (
      <form onSubmit={(e) => { e.preventDefault(); if (value) submit(value) }}>
        <h2>{pw ? '两步验证' : '输入验证码'}</h2>
        <p className="lead">{pw ? `你的账号开启了两步验证，请输入密码${hint ? `（提示：${hint}）` : ''}。` : via === 'app' ? '验证码不是短信：请打开手机或电脑上的 Telegram，在名为“Telegram”的官方聊天里查看，一般几秒内就到。' : '验证码已通过短信发出，国内号码有时要等一两分钟。'}</p>
        <input className="field" autoFocus value={value} onChange={(e) => setValue(e.target.value)} type={pw ? 'password' : 'text'} inputMode={pw ? undefined : 'numeric'} autoComplete={pw ? 'current-password' : 'one-time-code'} placeholder={pw ? '密码' : '验证码'} />
        {error && <p className="form-error">{error}</p>}
        <button className="pill primary spot" disabled={busy || !value}>{busy ? '正在验证…' : '继续'}</button>
        {!pw && <button type="button" className="link" onClick={() => void resendCode()}>{via === 'app' ? '没收到？改发短信' : '没收到？重新发送'}</button>}
        <button type="button" className="link" onClick={() => pick(mode)}>重新开始</button>
      </form>
    )
  } else if (mode === 'qr') {
    body = (<>
      <h2>扫码登录</h2>
      <p className="lead">用手机上的 Telegram 扫描二维码，把这个播放器连接到你的账号。</p>
      <div className="qr-wrap">{qr ? <Qr value={qr} /> : <div className="qr">{error ? <span style={{ fontSize: 14, textAlign: 'center' }}>{error}</span> : <span className="spinner" />}</div>}</div>
      <ol className="steps"><li>打开手机上的 Telegram</li><li>进入 设置 → 设备 → 连接桌面设备</li><li>对准上面的二维码</li></ol>
      {error && !qr && <button className="pill primary spot" onClick={() => void loginWithQr()}>重试</button>}
      <button className="link" onClick={() => pick('phone')}>改用手机号登录</button>
    </>)
  } else {
    body = (
      <form onSubmit={(e) => { e.preventDefault(); void loginWithPhone(phone.replace(/[\s-]/g, '')) }}>
        <h2>登录 Telegram</h2>
        <p className="lead">输入你的 Telegram 手机号，带国际区号。</p>
        <input className="field" autoFocus value={phone} onChange={(e) => setPhone(e.target.value)} type="tel" autoComplete="tel" placeholder="+86 138 0000 0000" />
        {error && <p className="form-error">{error}</p>}
        <button className="pill primary spot" disabled={busy || phone.replace(/\D/g, '').length < 7}>{busy ? '正在发送验证码…' : '获取验证码'}</button>
        <button type="button" className="link" onClick={() => pick('qr')}>改用扫码登录</button>
      </form>
    )
  }

  return (
    <div className="modal-back" onClick={close}>
      <div className="modal glass" ref={modal} onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true">
        <div className="modal-top"><button className="round-close icon-btn" aria-label="关闭" onClick={close}><Close size={18} /></button></div>
        {body}
        {configured && step !== 'in' && <div className="note">登录凭证只保存在这台设备的浏览器里，不经过任何第三方服务器。本应用开源，只会和音乐 Bot 对话，不读取你的其他聊天。</div>}
      </div>
    </div>
  )
}
