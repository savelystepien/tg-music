// Telegram 连接与登录。GramJS 体积大，按需加载；登录凭证只存在本机 localStorage。
import type { TelegramClient } from 'telegram'
import { create } from 'zustand'

const API_ID = Number(import.meta.env.VITE_TG_API_ID || 0)
const API_HASH = String(import.meta.env.VITE_TG_API_HASH || '')
export const BOT = String(import.meta.env.VITE_TG_BOT || 'Music163DownBot')
export const configured = API_ID > 0 && !!API_HASH
const SESSION_KEY = 'tg-session'

export type AuthStep = 'unknown' | 'out' | 'connecting' | 'qr' | 'phone' | 'code' | 'password' | 'in'
interface AuthState {
  step: AuthStep
  qr: string | null
  hint: string
  error: string
  busy: boolean
  me: { name: string; username?: string } | null
}
export const useAuth = create<AuthState>(() => ({ step: 'unknown', qr: null, hint: '', error: '', busy: false, me: null }))
const put = (p: Partial<AuthState>) => useAuth.setState(p)

let clientP: Promise<TelegramClient> | null = null
export function getClient(): Promise<TelegramClient> {
  clientP ??= (async () => {
    const [{ TelegramClient }, { StringSession }] = await Promise.all([import('telegram'), import('telegram/sessions')])
    const client = new TelegramClient(new StringSession(localStorage.getItem(SESSION_KEY) || ''), API_ID, API_HASH, {
      connectionRetries: 5,
      useWSS: true,
      deviceModel: '景枫的音乐小屋',
      systemVersion: navigator.platform || 'Web',
      appVersion: '0.1',
      langCode: 'zh-hans',
      systemLangCode: 'zh-hans',
    })
    // 浏览器只能走 WebSocket 域名；如果保存的是 IP 地址（比如从别处导入的登录），换成对应域名
    const s = client.session as unknown as { dcId: number; serverAddress?: string; setDC(id: number, host: string, port: number): void }
    if (s.serverAddress && /^[\d.:a-f]+$/i.test(s.serverAddress)) s.setDC(s.dcId, `${['pluto', 'venus', 'aurora', 'vesta', 'flora'][s.dcId - 1] ?? 'vesta'}.web.telegram.org`, 443)
    client.setLogLevel('error' as never)
    await client.connect()
    return client
  })()
  clientP.catch(() => { clientP = null })
  return clientP
}

const message = (e: unknown) => {
  const m = (e as { errorMessage?: string; message?: string })?.errorMessage || (e as Error)?.message || String(e)
  if (/PHONE_NUMBER_INVALID/.test(m)) return '手机号格式不对，记得带国际区号，例如 +86'
  if (/PHONE_CODE_INVALID/.test(m)) return '验证码不对'
  if (/PHONE_CODE_EXPIRED/.test(m)) return '验证码过期了，请重新获取'
  if (/PASSWORD_HASH_INVALID/.test(m)) return '两步验证密码不对'
  if (/FLOOD_WAIT_(\d+)/.test(m)) return `操作太频繁，请 ${RegExp.$1} 秒后再试`
  if (/AUTH_TOKEN_EXPIRED/.test(m)) return '二维码过期了'
  if (/Failed to fetch|WebSocket|timeout|ECONN|network/i.test(m)) return '连不上 Telegram，请检查网络或代理'
  return m
}

async function finish(client: TelegramClient) {
  localStorage.setItem(SESSION_KEY, client.session.save() as unknown as string)
  const me = (await client.getMe()) as { firstName?: string; lastName?: string; username?: string }
  put({ step: 'in', qr: null, error: '', busy: false, me: { name: [me.firstName, me.lastName].filter(Boolean).join(' ') || '已登录', username: me.username } })
}

/** 启动时调用：有保存的登录就直接恢复 */
export async function restore() {
  if (!configured || !localStorage.getItem(SESSION_KEY)) return put({ step: 'out' })
  put({ step: 'connecting' })
  try {
    const client = await getClient()
    if (await client.checkAuthorization()) await finish(client)
    else { localStorage.removeItem(SESSION_KEY); put({ step: 'out' }) }
  } catch (e) {
    put({ step: 'out', error: message(e) })
  }
}

// 界面提交验证码 / 密码时，用它把值交回给正在等待的登录流程
let answer: ((v: string) => void) | null = null
const ask = (step: AuthStep, hint = '') => new Promise<string>((resolve) => { put({ step, hint, busy: false }); answer = resolve })
export function submit(value: string) { const a = answer; answer = null; put({ busy: true, error: '' }); a?.(value) }

let run = 0
export async function loginWithQr() {
  const my = ++run
  put({ step: 'connecting', error: '', qr: null })
  try {
    const client = await getClient()
    await client.signInUserWithQrCode({ apiId: API_ID, apiHash: API_HASH }, {
      qrCode: async ({ token }) => {
        if (my !== run) throw new Error('cancelled')
        const b64 = btoa(String.fromCharCode(...token)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
        put({ step: 'qr', qr: `tg://login?token=${b64}` })
      },
      password: (hint) => ask('password', hint || ''),
      onError: async (e) => { if (my === run) put({ error: message(e), busy: false }); return my !== run || !/PASSWORD/.test(String((e as Error)?.message)) },
    })
    if (my === run) await finish(client)
  } catch (e) {
    if (my === run && (e as Error)?.message !== 'cancelled') put({ step: 'out', error: message(e), busy: false })
  }
}

export async function loginWithPhone(phone: string) {
  const my = ++run
  put({ busy: true, error: '' })
  try {
    const client = await getClient()
    await client.start({
      phoneNumber: async () => phone,
      phoneCode: () => ask('code'),
      password: (hint) => ask('password', hint || ''),
      onError: async (e) => {
        const m = String((e as Error)?.message)
        if (my === run) put({ error: message(e), busy: false })
        // 验证码或密码输错可以重试，其余错误直接中止
        return my !== run || !/PHONE_CODE_INVALID|PASSWORD_HASH_INVALID/.test(m)
      },
    })
    if (my === run) await finish(client)
  } catch (e) {
    if (my === run) put({ step: 'phone', error: useAuth.getState().error || message(e), busy: false })
  }
}

export function cancelLogin(step: AuthStep = 'out') { run++; answer = null; put({ step, qr: null, error: '', busy: false }) }

export async function logout() {
  try {
    const client = await getClient()
    const { Api } = await import('telegram')
    await client.invoke(new Api.auth.LogOut())
    await client.disconnect()
  } catch { /* 即使退出请求失败，也清掉本机凭证 */ }
  localStorage.removeItem(SESSION_KEY)
  clientP = null
  void import('./source').then((m) => m.resetSource())
  put({ step: 'out', me: null, qr: null, error: '' })
}
