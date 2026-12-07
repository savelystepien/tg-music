// 第五轮：千千音乐是否可用；/search 结果拼出的直链能否用 /music 直接取歌（5sing / Jamendo / YouTube Music）；/lyric 直链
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
const brief = (x) => ({ cls: x.cls, id: x.m.id, replyTo: x.m.replyTo?.replyToMsgId, text: (x.m.message || '').slice(0, 260), doc: docOf(x.m) && { mime: docOf(x.m).mimeType, size: Number(docOf(x.m).size), dur: docOf(x.m).attributes?.find((a) => a.className === 'DocumentAttributeAudio')?.duration }, btn: (x.m.replyMarkup?.rows || []).flatMap((r) => r.buttons.map((b) => `${b.text}=${b.data?.toString('utf8') ?? b.query ?? ''}`)).slice(0, 12) });
const out = {};
const ask = async (label, text, want, timeout = 45000) => {
  const mark = ups.length; const sent = await client.sendMessage(bot, { message: text });
  const end = Date.now() + timeout; let hit = null;
  while (Date.now() < end && !hit) { await sleep(250); hit = ups.slice(mark).reverse().find((x) => x.m.replyTo?.replyToMsgId === sent.id && want(x.m)); }
  out[label] = hit ? brief(hit) : 'timeout';
  await sleep(1200);
  return hit;
};
const hasMarkup = (m) => !!m.replyMarkup || /未找到|不支持|失败|没有/.test(m.message || '');
// 千千音乐换几种关键词再试
for (const q of ['晴天', '周杰伦', 'love']) {
  await ask(`qianqian ${q}`, `/search ${q} qianqian`, hasMarkup, 30000);
  await sleep(1500);
}
// 用 /search 结果里的直链取歌
const audio = (m) => !!docOf(m);
await ask('music 5sing', '/music https://5sing.kugou.com/bz/503649.html high', audio);
await ask('music jamendo', '/music https://www.jamendo.com/track/1538710 high', audio);
await ask('music youtube', '/music https://music.youtube.com/watch?v=QX2dqXr8mOU high', audio);
// 歌词直链
await ask('lyric 5sing', '/lyric https://5sing.kugou.com/bz/503649.html', (m) => !!docOf(m) || (!!m.message && m.message.split('\n').length > 6));
fs.writeFileSync('out/check5.json', JSON.stringify(out, null, 1));
console.log(JSON.stringify(out, null, 1));
await client.disconnect(); process.exit(0);
