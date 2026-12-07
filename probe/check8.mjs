// 第八轮：点 Jamendo 的搜索按钮，确认音频消息的回复链（replyTo）与形态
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
const brief = (x) => ({ cls: x.cls, id: x.m.id, replyTo: x.m.replyTo?.replyToMsgId, text: (x.m.message || '').slice(0, 160), doc: docOf(x.m) && { mime: docOf(x.m).mimeType, size: Number(docOf(x.m).size), dur: docOf(x.m).attributes?.find((a) => a.className === 'DocumentAttributeAudio')?.duration } });
const out = {};
const sent = await client.sendMessage(bot, { message: '/search love jamendo' });
out.command = { id: sent.id };
let list = null; const end = Date.now() + 30000;
while (Date.now() < end && !list) { await sleep(250); list = ups.reverse().find((x) => x.m.replyTo?.replyToMsgId === sent.id && x.m.replyMarkup); }
const btn = list?.m.replyMarkup.rows.flatMap((r) => r.buttons).find((b) => /^\d+$/.test(b.text));
out.list = list ? { id: list.m.id, replyTo: list.m.replyTo?.replyToMsgId, btn: btn ? btn.data.toString('utf8') : null } : 'no list';
if (btn) {
  const mark = ups.length; const t = Date.now(); let ans;
  try { ans = (await client.invoke(new Api.messages.GetBotCallbackAnswer({ peer: bot, msgId: list.m.id, data: btn.data }))).message; } catch (e) { ans = 'ERR ' + e.message; }
  out.answer = ans;
  let audio = null; const stop = Date.now() + 180000;
  while (Date.now() < stop && !audio) {
    await sleep(500);
    audio = ups.slice(mark).find((x) => docOf(x.m) && x.m.media?.document?.attributes?.some?.((y) => y.className === 'DocumentAttributeAudio'));
  }
  out.audioMs = audio ? audio.t - t : null;
  out.audio = audio ? brief(audio) : null;
  out.events = ups.slice(mark).map(brief).slice(-12);
  const after = (await client.getMessages(bot, { ids: [list.m.id] }))[0];
  out.listAfter = after ? brief({ cls: 'after', m: after }) : null;
}
fs.writeFileSync('out/check8.json', JSON.stringify(out, null, 1));
console.log(JSON.stringify(out, null, 1));
await client.disconnect(); process.exit(0);
