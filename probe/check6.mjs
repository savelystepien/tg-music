// 第六轮：点 /search 结果的数字按钮后，Bot 怎么交付音频（编辑搜索消息 / 新消息）；千千、5sing、YouTube 各自的形态
import { TelegramClient, Api } from 'telegram';
import { StringSession } from 'telegram/sessions/index.js';
import { Raw } from 'telegram/events/index.js';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
const kc = (a) => execFileSync('security', ['find-generic-password', '-s', 'codex-telegram-bot-probe', '-a', a, '-w'], { encoding: 'utf8' }).trim();
const client = new TelegramClient(new StringSession(fs.readFileSync('.session', 'utf8').trim()), Number(kc('api_id')), kc('api_hash'), { connectionRetries: 5, langCode: 'zh-hans', systemLangCode: 'zh-hans' });
client.setLogLevel('error');
await client.connect();
const bot = await client.getInputEntity('Music163DownBot');
const botId = String((await client.getEntity('Music163DownBot')).id);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const ups = [];
client.addEventHandler((u) => {
  const m = u.message;
  if (!m || typeof m !== 'object' || !m.peerId) return;
  if (String(m.peerId.userId) !== botId) return;
  ups.push({ t: Date.now(), cls: u.className, m });
}, new Raw({}));
const docOf = (m) => m?.media?.document;
const brief = (x) => ({ cls: x.cls, id: x.m.id, replyTo: x.m.replyTo?.replyToMsgId, text: (x.m.message || '').slice(0, 240), urls: (x.m.entities || []).filter((e) => e.url).map((e) => e.url).slice(0, 3), doc: docOf(x.m) && { mime: docOf(x.m).mimeType, size: Number(docOf(x.m).size), dur: docOf(x.m).attributes?.find((a) => a.className === 'DocumentAttributeAudio')?.duration }, btn: (x.m.replyMarkup?.rows || []).flatMap((r) => r.buttons.map((b) => `${b.text}=${b.data?.toString('utf8') ?? b.query ?? JSON.stringify(b.url) ?? ''}`)).slice(0, 10) });
const out = {};
const search = async (q, p, timeout = 30000) => {
  const mark = ups.length; const sent = await client.sendMessage(bot, { message: `/search ${q} ${p}` });
  const end = Date.now() + timeout; let hit = null;
  while (Date.now() < end && !hit) { await sleep(250); hit = ups.slice(mark).reverse().find((x) => x.m.replyTo?.replyToMsgId === sent.id && (x.m.replyMarkup || /未找到|不支持|失败/.test(x.m.message || ''))); }
  return hit?.m;
};
const press = async (label, host, waitMs = 90000) => {
  if (!host) { out[label] = 'no host'; return; }
  const first = host.replyMarkup?.rows.flatMap((r) => r.buttons).find((b) => /^\d+$/.test(b.text));
  if (!first) { out[label] = { host: brief({ cls: 'host', m: host }), press: 'no numeric button' }; return; }
  const mark = ups.length; const t = Date.now(); let ans;
  try { ans = (await client.invoke(new Api.messages.GetBotCallbackAnswer({ peer: bot, msgId: host.id, data: first.data }))).message; } catch (e) { ans = 'ERR ' + e.message; }
  let a = null; const end = Date.now() + waitMs;
  while (Date.now() < end && !a) { await sleep(250); a = ups.slice(mark).find((x) => docOf(x.m) && x.m.media?.document?.attributes?.some?.((y) => y.className === 'DocumentAttributeAudio')); }
  await sleep(1200);
  let after = null;
  try { after = (await client.getMessages(bot, { ids: [host.id] }))[0]; } catch { /* ignore */ }
  out[label] = { data: first.data.toString('utf8'), ans, audioMs: a ? a.t - t : null, events: ups.slice(mark).map(brief), hostAfter: after ? brief({ cls: 'after', m: after }) : null };
};
// 5sing
const h5 = await search('恋曲1990', '5sing');
await press('press 5sing', h5, 120000);
await sleep(2000);
// YouTube Music
const hy = await search('love', 'youtube');
await press('press youtube', hy, 120000);
await sleep(2000);
// 千千音乐
const hq = await search('晴天', 'qianqian');
await press('press qianqian', hq, 90000);
fs.writeFileSync('out/check6.json', JSON.stringify(out, null, 1));
console.log(JSON.stringify(out, null, 1));
await client.disconnect(); process.exit(0);
