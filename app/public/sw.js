// 边下边播：<audio> 请求 __stream/<key> 时，由这里向页面要对应的字节段（页面再去 Telegram 取）
self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()))

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url)
  const at = url.pathname.indexOf('/__stream/')
  if (at < 0) return
  e.respondWith(serve(e, decodeURIComponent(url.pathname.slice(at + 10))))
})

async function serve(e, key) {
  const m = /bytes=(\d+)-(\d*)/.exec(e.request.headers.get('range') || '')
  const start = m ? Number(m[1]) : 0
  const end = m && m[2] ? Number(m[2]) : null
  let client = e.clientId ? await self.clients.get(e.clientId) : null
  if (!client) client = (await self.clients.matchAll({ type: 'window' }))[0]
  if (!client) return new Response('', { status: 503 })
  const reply = await new Promise((resolve) => {
    const ch = new MessageChannel()
    const timer = setTimeout(() => resolve(null), 45000)
    ch.port1.onmessage = (ev) => { clearTimeout(timer); resolve(ev.data) }
    client.postMessage({ type: 'stream-range', key, start, end }, [ch.port2])
  })
  if (!reply || !reply.ok) return new Response('', { status: reply && reply.status ? reply.status : 504 })
  const last = start + reply.bytes.byteLength - 1
  return new Response(reply.bytes, {
    status: 206,
    headers: {
      'Content-Type': reply.mime || 'audio/mpeg',
      'Content-Length': String(reply.bytes.byteLength),
      'Content-Range': `bytes ${start}-${last}/${reply.size}`,
      'Accept-Ranges': 'bytes',
      'Cache-Control': 'no-store',
    },
  })
}
