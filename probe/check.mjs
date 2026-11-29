// 用和网页端相同的调用方式，在 Node 里核对 Bot 协议：内联搜索解析、/music 取歌、512KB 分段并行下载、歌词
import { TelegramClient, Api } from 'telegram';
import { StringSession } from 'telegram/sessions/index.js';
import { NewMessage } from 'telegram/events/index.js';
import { EditedMessage } from 'telegram/events/EditedMessage.js';
import { execFileSync } from 'node:child_process';
import bigInt from 'big-integer';
import fs from 'node:fs';
const kc = (a) => execFileSync('security', ['find-generic-password', '-s', 'codex-telegram-bot-probe', '-a', a, '-w'], { encoding: 'utf8' }).trim();
const client = new TelegramClient(new StringSession(fs.readFileSync('.session', 'utf8').trim()), Number(kc('api_id')), kc('api_hash'), { connectionRetries: 5, langCode: 'zh-hans', systemLangCode: 'zh-hans' });
client.setLogLevel('error');
await client.connect();
const bot = await client.getInputEntity('Music163DownBot');
const recent = []; const listeners = new Set();
const onMsg = (e) => { recent.push(e.message); listeners.forEach((l) => l(e.message)); };
client.addEventHandler(onMsg, new NewMessage({ fromUsers: [bot] }));
client.addEventHandler(onMsg, new EditedMessage({ fromUsers: [bot] }));
const docOf = (m) => m?.media?.document;
const isAudio = (m) => !!docOf(m)?.attributes.some((a) => a.className === 'DocumentAttributeAudio');
async function ask(text, want, timeout = 60000) {
  const mark = recent.length;
  const sent = await client.sendMessage(bot, { message: text });
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => { listeners.delete(check); reject(new Error('timeout')); }, timeout);
    const check = (m) => { if (m.replyTo?.replyToMsgId !== sent.id) return; if (want(m)) { clearTimeout(timer); listeners.delete(check); resolve(m); } };
    listeners.add(check); recent.slice(mark).forEach(check);
  });
}
const q = process.argv[2] || '陈奕迅';
let t = Date.now();
const r = await client.invoke(new Api.messages.GetInlineBotResults({ bot, peer: new Api.InputPeerSelf(), query: q, offset: '' }));
const tracks = r.results.map((it) => { const b = String(it.id).replace(/^p_/, '').replace(/-/g, '+').replace(/_/g, '/'); const [platform, id] = Buffer.from(b, 'base64').toString().split('|'); return { id: `${platform}:${id}`, title: it.title, desc: it.description, thumb: it.thumb?.url }; });
console.log('搜索', q, '→', tracks.length, '首', Date.now() - t, 'ms'); console.log(tracks.slice(0, 4));
const pick = tracks[0]; const url = `https://music.163.com/song?id=${pick.id.split(':')[1]}`;
t = Date.now();
const msg = await ask(`/music ${url} high`, isAudio);
const doc = docOf(msg);
console.log('取歌', Date.now() - t, 'ms', doc.mimeType, Number(doc.size), 'dc', doc.dcId);
const CH = 512 * 1024; const n = Math.ceil(Number(doc.size) / CH);
const loc = new Api.InputDocumentFileLocation({ id: doc.id, accessHash: doc.accessHash, fileReference: doc.fileReference, thumbSize: '' });
const get = async (i) => (await client.invoke(new Api.upload.GetFile({ location: loc, offset: bigInt(i * CH), limit: CH, precise: true }), doc.dcId)).bytes;
t = Date.now(); const first = await get(0); console.log('第一段', first.length, '字节', Date.now() - t, 'ms');
t = Date.now(); let next = 1, total = first.length; const w = async () => { while (next < n) total += (await get(next++)).length; };
await Promise.all([w(), w()]);
console.log('其余', n - 1, '段两路并行', Date.now() - t, 'ms，合计', total, '==', Number(doc.size), total === Number(doc.size));
t = Date.now();
const lm = await ask(`/lyric ${url}`, (x) => /\.lrc$/i.test(docOf(x)?.attributes.find((a) => a.fileName)?.fileName || ''), 25000).catch((e) => e.message);
if (typeof lm === 'string') console.log('歌词：', lm); else { const text = (await client.downloadMedia(lm)).toString('utf8'); console.log('歌词', Date.now() - t, 'ms', text.split('\n').length, '行；', text.split('\n').slice(3, 6)); }
const img = await fetch(tracks[0].thumb.replace(/\?param=.*/, '?param=800y800')); console.log('封面大图', img.status, img.headers.get('content-type'), img.headers.get('access-control-allow-origin'));
await client.disconnect(); process.exit(0);
