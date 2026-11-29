// 第二轮探测：歌词按钮返回什么；指定 high 音质时文件多大、下载多快
import { TelegramClient, Api } from 'telegram';
import { StringSession } from 'telegram/sessions/index.js';
import { NewMessage } from 'telegram/events/index.js';
import { EditedMessage } from 'telegram/events/EditedMessage.js';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
const kc = (a) => execFileSync('security', ['find-generic-password', '-s', 'codex-telegram-bot-probe', '-a', a, '-w'], { encoding: 'utf8' }).trim();
const client = new TelegramClient(new StringSession(fs.readFileSync('.session', 'utf8').trim()), Number(kc('api_id')), kc('api_hash'), { connectionRetries: 5 });
client.setLogLevel('error');
await client.connect();
const bot = await client.getEntity('Music163DownBot');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const evs = [];
const brief = (m) => ({ id: m.id, replyTo: m.replyTo?.replyToMsgId, text: m.message, doc: m.media?.document && { mime: m.media.document.mimeType, size: Number(m.media.document.size), attrs: m.media.document.attributes.map((a) => ({ c: a.className, fileName: a.fileName, title: a.title, performer: a.performer, duration: a.duration })) }, buttons: (m.replyMarkup?.rows || []).map((r) => r.buttons.map((b) => [b.text, b.data?.toString('utf8')])) });
client.addEventHandler((e) => evs.push({ t: Date.now(), k: 'new', ...brief(e.message), _m: e.message }), new NewMessage({ fromUsers: [bot] }));
client.addEventHandler((e) => evs.push({ t: Date.now(), k: 'edit', ...brief(e.message), _m: e.message }), new EditedMessage({ fromUsers: [bot] }));
const out = {};
const show = (from) => evs.slice(from).map(({ _m, ...x }) => x);

// 1) 歌词：直接发 /lyric 链接
let mark = evs.length, t = Date.now();
await client.sendMessage(bot, { message: '/lyric https://music.163.com/song?id=2668397359' });
await sleep(7000);
out.lyric = show(mark).map((x) => ({ ...x, dt: x.t - t }));
const lyrDoc = evs.slice(mark).find((x) => x.doc);
if (lyrDoc) out.lyricFile = (await client.downloadMedia(lyrDoc._m)).toString('utf8').slice(0, 900);

// 2) 指定 high 音质
mark = evs.length; t = Date.now();
await client.sendMessage(bot, { message: '/music https://music.163.com/song?id=2668397359 high' });
let audio = null;
for (let i = 0; i < 300 && !audio; i++) { await sleep(200); audio = evs.slice(mark).find((x) => x.doc && /audio/.test(x.doc.mime)); }
out.high = show(mark).map((x) => ({ ...x, dt: x.t - t }));
if (audio) {
  const t2 = Date.now();
  const buf = await client.downloadMedia(audio._m, { progressCallback: () => {} });
  out.highDownload = { bytes: buf.length, ms: Date.now() - t2, head: buf.subarray(0, 4).toString('hex') };
}
// 3) 同一首再请求一次，看缓存命中有多快
mark = evs.length; t = Date.now();
await client.sendMessage(bot, { message: '/music https://music.163.com/song?id=2668397359 high' });
audio = null;
for (let i = 0; i < 150 && !audio; i++) { await sleep(200); audio = evs.slice(mark).find((x) => x.doc); }
out.highAgainMs = audio ? audio.t - t : null;
fs.writeFileSync('out/probe2.json', JSON.stringify(out, null, 1));
console.log(JSON.stringify(out, null, 1).slice(0, 6000));
await client.disconnect(); process.exit(0);
