// 第九轮：Bot 空闲时，千千 / 5sing 的歌曲页链接 + 音质能否直接取歌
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
const brief = (x) => ({ cls: x.cls, id: x.m.id, replyTo: x.m.replyTo?.replyToMsgId, text: (x.m.message || '').slice(0, 180), doc: docOf(x.m) && { mime: docOf(x.m).mimeType, size: Number(docOf(x.m).size), dur: docOf(x.m).attributes?.find((a) => a.className === 'DocumentAttributeAudio')?.duration } });
const out = {};
const music = async (label, text, wait = 180000) => {
  const mark = ups.length; const t = Date.now();
  const sent = await client.sendMessage(bot, { message: text });
  let a = null; const end = Date.now() + wait; let last = null;
  while (Date.now() < end && !a) {
    await sleep(500);
    const list = ups.slice(mark);
    last = list[list.length - 1] || last;
    a = list.find((x) => docOf(x.m) && x.m.media?.document?.attributes?.some?.((y) => y.className === 'DocumentAttributeAudio'));
    if (!a && list.some((x) => /失败|不可用|不支持|无法/.test(x.m.message || ''))) { await sleep(3000); break; }
  }
  out[label] = { text, commandId: sent.id, audioMs: a ? a.t - t : null, audio: a ? brief(a) : null, last: last ? brief(last) : null };
  await sleep(3000);
};
await music('qianqian url high', '/music https://music.91q.com/song/T10063944833 high');
await music('5sing url high', '/music https://5sing.kugou.com/bz/503649.html high');
fs.writeFileSync('out/check9.json', JSON.stringify(out, null, 1));
console.log(JSON.stringify(out, null, 1));
await client.disconnect(); process.exit(0);
