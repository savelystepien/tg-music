// 多平台探测：内联查询能否指定平台；/search 带平台时按钮和链接长什么样；能否用回调数据直接点歌并指定音质
import { TelegramClient, Api } from 'telegram';
import { StringSession } from 'telegram/sessions/index.js';
import { NewMessage } from 'telegram/events/index.js';
import { EditedMessage } from 'telegram/events/EditedMessage.js';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
const kc = (a) => execFileSync('security', ['find-generic-password', '-s', 'codex-telegram-bot-probe', '-a', a, '-w'], { encoding: 'utf8' }).trim();
const client = new TelegramClient(new StringSession(fs.readFileSync('.session', 'utf8').trim()), Number(kc('api_id')), kc('api_hash'), { connectionRetries: 5, langCode: 'zh-hans', systemLangCode: 'zh-hans' });
client.setLogLevel('error');
await client.connect();
const me = await client.getMe(); const uid = me.id.toString();
const bot = await client.getInputEntity('Music163DownBot');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const recent = [];
const onMsg = (k) => (e) => recent.push({ k, m: e.message, t: Date.now() });
client.addEventHandler(onMsg('new'), new NewMessage({ fromUsers: [bot] }));
client.addEventHandler(onMsg('edit'), new EditedMessage({ fromUsers: [bot] }));
const docOf = (m) => m?.media?.document;
const brief = (x) => ({ k: x.k, id: x.m.id, replyTo: x.m.replyTo?.replyToMsgId, text: (x.m.message || '').slice(0, 260), urls: (x.m.entities || []).filter((e) => e.url).map((e) => e.url).slice(0, 4), doc: docOf(x.m) && { mime: docOf(x.m).mimeType, size: Number(docOf(x.m).size) }, btn: (x.m.replyMarkup?.rows || []).flatMap((r) => r.buttons.map((b) => `${b.text}=${b.data?.toString('utf8') ?? b.query ?? ''}`)).slice(0, 14) });
const dec = (id) => { try { return Buffer.from(String(id).replace(/^p_/, '').replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString(); } catch { return id; } };
const out = {};
// a) 内联查询带平台词
for (const q of ['稻香 qq', 'qq 稻香', '稻香 kugou', '稻香 bilibili', '稻香 spotify']) {
  try { const r = await client.invoke(new Api.messages.GetInlineBotResults({ bot, peer: new Api.InputPeerSelf(), query: q, offset: '' })); out['inline ' + q] = { n: r.results.length, next: r.nextOffset, first: r.results.slice(0, 2).map((x) => ({ id: dec(x.id), title: x.title, desc: x.description, thumb: x.thumb?.url, data: x.sendMessage?.replyMarkup?.rows?.[0]?.buttons?.[0]?.data?.toString('utf8') })) }; } catch (e) { out['inline ' + q] = e.message; }
}
// b) /search 带平台
const lists = {};
for (const p of ['qq', 'kugou', 'kuwo', 'migu', 'bilibili', 'apple', 'spotify', 'youtube', 'qianqian', '5sing', 'jamendo', 'douyin']) {
  const mark = recent.length; const sent = await client.sendMessage(bot, { message: `/search 稻香 ${p}` });
  let hit = null; for (let i = 0; i < 75 && !hit; i++) { await sleep(200); hit = recent.slice(mark).reverse().find((x) => x.m.replyTo?.replyToMsgId === sent.id && (x.m.replyMarkup || /失败|没有|未找到|不支持|error|fail|not/i.test(x.m.message || ''))); }
  out['search ' + p] = hit ? brief(hit) : 'timeout'; if (hit?.m.replyMarkup) lists[p] = hit.m;
  await sleep(600);
}
fs.writeFileSync('out/check2.json', JSON.stringify(out, null, 1));
// c) 用回调数据直接点歌并指定 high：借 qq 的列表消息，点一首网易云的歌
const host = lists.qq || Object.values(lists)[0];
const press = async (label, data) => {
  const mark = recent.length; const t = Date.now(); let ans;
  try { ans = (await client.invoke(new Api.messages.GetBotCallbackAnswer({ peer: bot, msgId: host.id, data: Buffer.from(data) }))).message; } catch (e) { ans = 'ERR ' + e.message; }
  let a = null; for (let i = 0; i < 150 && !a; i++) { await sleep(200); a = recent.slice(mark).find((x) => docOf(x.m)); }
  out[label] = { data, ans, ms: a ? a.t - t : null, events: recent.slice(mark).map(brief) };
};
if (host) {
  await press('forged netease high', `music netease 66842 high ${uid}`);
  const firstBtn = host.replyMarkup.rows[0].buttons[0].data.toString('utf8');
  out.hostFirstBtn = firstBtn;
  const parts = firstBtn.split(' ');
  await press('forged qq high', `music ${parts[1]} ${parts[2]} high ${uid}`);
}
fs.writeFileSync('out/check2.json', JSON.stringify(out, null, 1));
console.log(JSON.stringify(out, null, 1));
await client.disconnect(); process.exit(0);
