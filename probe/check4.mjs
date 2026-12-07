// 第四轮：/search 命令对无内联平台的可用性；/search 能否带音质；点数字按钮取歌的交付形态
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
const brief = (x) => ({ cls: x.cls, id: x.m.id, replyTo: x.m.replyTo?.replyToMsgId, text: (x.m.message || '').slice(0, 320), urls: (x.m.entities || []).filter((e) => e.url).map((e) => e.url).slice(0, 4), doc: docOf(x.m) && { mime: docOf(x.m).mimeType, size: Number(docOf(x.m).size) }, btn: (x.m.replyMarkup?.rows || []).flatMap((r) => r.buttons.map((b) => `${b.text}=${b.data?.toString('utf8') ?? b.query ?? ''}`)).slice(0, 22) });
const out = {};
const lastHtml = {};
const waitReply = async (sentId, ms = 30000) => {
  const mark = ups.length; const end = Date.now() + ms; let hit = null;
  while (Date.now() < end && !hit) {
    await sleep(250);
    hit = ups.slice(mark).reverse().find((x) => x.m.replyTo?.replyToMsgId === sentId && (x.m.replyMarkup || /失败|没有|未找到|不支持|error|fail|not/i.test(x.m.message || '')));
  }
  return hit;
};
// a) /search 各平台（放慢节奏，避免触发限流）
for (const [q, p] of [['恋曲1990', 'qianqian'], ['恋曲1990', '5sing'], ['love', 'jamendo'], ['love', 'youtube'], ['恋曲1990', 'fivesing']]) {
  const sent = await client.sendMessage(bot, { message: `/search ${q} ${p}` });
  const hit = await waitReply(sent.id);
  out[`search ${q} ${p}`] = hit ? brief(hit) : 'timeout';
  if (hit && p === 'qianqian') lastHtml.qianqian = hit.m;
  if (hit && p === '5sing') lastHtml.fivesing = hit.m;
  if (hit && p === 'jamendo') lastHtml.jamendo = hit.m;
  if (hit && p === 'youtube') lastHtml.youtube = hit.m;
  await sleep(2500);
}
// b) /search 带音质参数
{
  const sent = await client.sendMessage(bot, { message: '/search 稻香 migu high' });
  const hit = await waitReply(sent.id);
  out['search migu high'] = hit ? brief(hit) : 'timeout';
  if (hit) lastHtml.miguhigh = hit.m;
  await sleep(1500);
}
// c) 真实点第一个数字按钮，看 Bot 怎么交付音频
const host = lastHtml.qianqian || lastHtml.jamendo || lastHtml.youtube || lastHtml.miguhigh;
if (host) {
  out.host = brief({ cls: 'host', m: host });
  const first = host.replyMarkup.rows.flatMap((r) => r.buttons).find((b) => /^\d+$/.test(b.text));
  if (first) {
    const mark = ups.length; const t = Date.now(); let ans;
    try { ans = (await client.invoke(new Api.messages.GetBotCallbackAnswer({ peer: bot, msgId: host.id, data: first.data }))).message; } catch (e) { ans = 'ERR ' + e.message; }
    let a = null; const end = Date.now() + 60000;
    while (Date.now() < end && !a) { await sleep(250); a = ups.slice(mark).find((x) => docOf(x.m)); }
    out.press = { text: first.text, data: first.data.toString('utf8'), ans, ms: a ? a.t - t : null, events: ups.slice(mark).map(brief) };
    await sleep(1500);
    try { const again = (await client.getMessages(bot, { ids: [host.id] }))[0]; out.hostAfter = again ? brief({ cls: 'after', m: again }) : null; } catch (e) { out.hostAfter = 'ERR ' + e.message; }
  } else out.press = 'no numeric button';
}
fs.writeFileSync('out/check4.json', JSON.stringify(out, null, 1));
console.log(JSON.stringify(out, null, 1));
await client.disconnect(); process.exit(0);
