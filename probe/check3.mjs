// 第三轮：各平台内联结果的 id 形态；内联查询能否带音质；按构造的链接 /music 取歌；内联结果直接发送后 Bot 怎么交付
import { TelegramClient, Api } from 'telegram';
import { StringSession } from 'telegram/sessions/index.js';
import { Raw } from 'telegram/events/index.js';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import bigInt from 'big-integer';
const kc = (a) => execFileSync('security', ['find-generic-password', '-s', 'codex-telegram-bot-probe', '-a', a, '-w'], { encoding: 'utf8' }).trim();
const client = new TelegramClient(new StringSession(fs.readFileSync('.session', 'utf8').trim()), Number(kc('api_id')), kc('api_hash'), { connectionRetries: 5, langCode: 'zh-hans', systemLangCode: 'zh-hans' });
client.setLogLevel('error');
await client.connect();
const bot = await client.getInputEntity('Music163DownBot');
const botId = (await client.getEntity('Music163DownBot')).id.toString();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const ups = [];
client.addEventHandler((u) => {
  const m = u.message;
  if (!m || typeof m !== 'object' || !m.peerId) return;
  if (m.peerId.userId?.toString() !== botId) return;
  ups.push({ t: Date.now(), cls: u.className, m });
}, new Raw({}));
const docOf = (m) => m?.media?.document;
const brief = (x) => ({ cls: x.cls, id: x.m.id, out: x.m.out, via: x.m.viaBotId?.toString(), replyTo: x.m.replyTo?.replyToMsgId, text: (x.m.message || '').slice(0, 160), urls: (x.m.entities || []).filter((e) => e.url).map((e) => e.url).slice(0, 3), doc: docOf(x.m) && { mime: docOf(x.m).mimeType, size: Number(docOf(x.m).size) }, btn: (x.m.replyMarkup?.rows || []).flatMap((r) => r.buttons.map((b) => `${b.text}=${b.data?.toString('utf8') ?? b.query ?? ''}`)).slice(0, 4) });
const dec = (id) => { const s = Buffer.from(String(id).replace(/^p_/, '').replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString(); return /^[\x20-\x7e]+$/.test(s) && s.includes('|') ? s : String(id); };
const inline = (q) => client.invoke(new Api.messages.GetInlineBotResults({ bot, peer: new Api.InputPeerSelf(), query: q, offset: '' }));
const out = {};
for (const q of ['稻香 qq high', '稻香 high', '稻香 kuwo', '稻香 migu', '稻香 apple', '稻香 youtube', '稻香 qianqian', '稻香 5sing', 'love jamendo', '稻香 kugou']) {
  try { const r = await inline(q); out['inline ' + q] = { n: r.results.length, cache: r.cacheTime, ids: r.results.slice(0, 2).map((x) => [dec(x.id), x.title, x.description, x.thumb?.url]) }; } catch (e) { out['inline ' + q] = e.message; }
  await sleep(400);
}
const music = async (label, text, wait = 45000) => {
  const mark = ups.length; const t = Date.now();
  const sent = await client.sendMessage(bot, { message: text });
  let a = null; const end = Date.now() + wait;
  while (Date.now() < end && !a) { await sleep(250); a = ups.slice(mark).find((x) => docOf(x.m)); if (!a && ups.slice(mark).some((x) => /不可用|失败|未找到|不支持|无法/.test(x.m.message || '')) ) { await sleep(3000); break; } }
  out[label] = { text, ms: a ? a.t - t : null, last: ups.slice(mark).slice(-2).map(brief) };
};
await music('url qq', '/music https://y.qq.com/n/ryqq/songDetail/003aAYrm3GE0Ac high');
await music('url bilibili', '/music https://www.bilibili.com/video/BV1Ki4y1y7HC high');
await music('url spotify', '/music https://open.spotify.com/track/69pyHCoBn4Ki0BzDJ2xPGI high');
await music('url apple', '/music https://music.apple.com/cn/song/1721460924 high');
await music('url migu', '/music https://h5.nf.migu.cn/app/v4/p/share/song/index.html?id=600902000006889010 high');
fs.writeFileSync('out/check3.json', JSON.stringify(out, null, 1));
// 内联结果直接发送（酷狗，id 是不透明令牌）
try {
  const r = await inline('稻香 kugou');
  const mark = ups.length; const t = Date.now();
  await client.invoke(new Api.messages.SendInlineBotResult({ peer: bot, randomId: bigInt(Date.now()).multiply(1000).add(Math.floor(Math.random() * 1000)), queryId: r.queryId, id: r.results[0].id }));
  let a = null; for (let i = 0; i < 200 && !a; i++) { await sleep(250); a = ups.slice(mark).find((x) => docOf(x.m)); }
  out['send inline kugou'] = { ms: a ? a.t - t : null, events: ups.slice(mark).map(brief) };
} catch (e) { out['send inline kugou'] = e.message; }
fs.writeFileSync('out/check3.json', JSON.stringify(out, null, 1));
console.log(JSON.stringify(out, null, 1));
await client.disconnect(); process.exit(0);
