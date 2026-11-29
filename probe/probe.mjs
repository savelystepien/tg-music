// 探测 Bot 的原始消息结构：扫码登录 → 发测试指令 → 点按钮 → 全部存成 JSON
// 用法：node probe.mjs            （首次会显示二维码，用手机 Telegram 扫）
import { TelegramClient, Api } from 'telegram';
import { StringSession } from 'telegram/sessions/index.js';
import { NewMessage } from 'telegram/events/index.js';
import { EditedMessage } from 'telegram/events/EditedMessage.js';
import { Raw } from 'telegram/events/index.js';
import qrcode from 'qrcode-terminal';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline/promises';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const SESSION_FILE = path.join(HERE, '.session');
const OUT_DIR = path.join(HERE, 'out');
const BOT = process.env.BOT || 'Music163DownBot';

const keychain = (account) =>
  execFileSync('security', ['find-generic-password', '-s', 'codex-telegram-bot-probe', '-a', account, '-w'], {
    encoding: 'utf8',
  }).trim();

const apiId = Number(process.env.TELEGRAM_API_ID || keychain('api_id'));
const apiHash = process.env.TELEGRAM_API_HASH || keychain('api_hash');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const t0 = Date.now();
const now = () => Date.now() - t0;

// ---- JSON 序列化：Buffer 转 base64，TL 对象保留 className ----
function plain(v, depth = 0) {
  if (v === null || v === undefined) return v;
  if (depth > 14) return '[depth]';
  if (Buffer.isBuffer(v)) return { $bytes: v.length > 96 ? `${v.length} bytes` : v.toString('base64') };
  if (typeof v === 'bigint') return v.toString();
  if (typeof v !== 'object') return v;
  if (typeof v.toJSNumber === 'function' && typeof v.toString === 'function' && 'value' in v) return v.toString();
  if (v instanceof Date) return v.toISOString();
  if (Array.isArray(v)) return v.map((x) => plain(x, depth + 1));
  const out = {};
  if (v.className) out.$ = v.className;
  for (const k of Object.keys(v)) {
    if (k.startsWith('_') || k === 'originalArgs' || k === 'client' || k === 'CONSTRUCTOR_ID' || k === 'SUBCLASS_OF_ID' || k === 'classType')
      continue;
    const val = v[k];
    if (typeof val === 'function') continue;
    out[k] = plain(val, depth + 1);
  }
  return out;
}

const log = []; // 所有事件按时间顺序
const record = (kind, data) => {
  log.push({ t: now(), kind, ...data });
};

async function main() {
  fs.mkdirSync(OUT_DIR, { recursive: true });
  const saved = fs.existsSync(SESSION_FILE) ? fs.readFileSync(SESSION_FILE, 'utf8').trim() : '';
  const client = new TelegramClient(new StringSession(saved), apiId, apiHash, {
    connectionRetries: 5,
    deviceModel: 'Music Probe',
    appVersion: '0.1',
  });
  client.setLogLevel('error');
  await client.connect();

  if (!(await client.checkAuthorization())) {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
    await client.signInUserWithQrCode(
      { apiId, apiHash },
      {
        qrCode: async ({ token }) => {
          const url = `tg://login?token=${token.toString('base64url')}`;
          console.clear();
          console.log('用手机 Telegram 扫码登录：设置 → 设备 → 连接桌面设备\n');
          qrcode.generate(url, { small: true });
          console.log('\n（二维码约 30 秒刷新一次，扫最新的那个）');
        },
        password: async (hint) => rl.question(`\n你开了两步验证，请输入密码${hint ? `（提示：${hint}）` : ''}：`),
        onError: async (err) => {
          console.error('登录出错：', err.message);
          return true; // 停止重试
        },
      },
    );
    rl.close();
    fs.writeFileSync(SESSION_FILE, client.session.save(), { mode: 0o600 });
    console.clear();
  }
  const me = await client.getMe();
  console.log(`已登录：${me.firstName || ''} (@${me.username || '-'})`);

  const bot = await client.getEntity(BOT);
  const botId = bot.id.toString();
  const result = { bot: plain(bot), steps: {}, log };

  // Bot 的指令表和简介
  const full = await client.invoke(new Api.users.GetFullUser({ id: bot }));
  result.botInfo = plain(full.fullUser.botInfo);
  console.log('指令数：', full.fullUser.botInfo?.commands?.length ?? 0);

  // 监听 Bot 发来的新消息、编辑、删除
  const incoming = [];
  client.addEventHandler((e) => {
    incoming.push({ type: 'new', msg: e.message, t: now() });
    record('new', { message: plain(e.message) });
  }, new NewMessage({ fromUsers: [bot] }));
  client.addEventHandler((e) => {
    incoming.push({ type: 'edit', msg: e.message, t: now() });
    record('edit', { message: plain(e.message) });
  }, new EditedMessage({ fromUsers: [bot] }));
  client.addEventHandler((u) => {
    if (u instanceof Api.UpdateDeleteMessages) record('delete', { ids: u.messages });
  }, new Raw({}));

  // 等待满足条件的事件
  const waitFor = async (pred, timeout, from = 0) => {
    const end = Date.now() + timeout;
    let i = from;
    while (Date.now() < end) {
      for (; i < incoming.length; i++) if (pred(incoming[i])) return incoming[i];
      await sleep(150);
    }
    return null;
  };
  const say = async (text) => {
    const mark = incoming.length;
    const sent = Date.now();
    record('send', { text });
    await client.sendMessage(bot, { message: text });
    return { mark, sent };
  };
  const findButton = (msg, test) => {
    for (const row of msg?.replyMarkup?.rows || []) for (const b of row.buttons) if (test(b)) return b;
    return null;
  };
  const press = async (msg, button) => {
    const mark = incoming.length;
    const sent = Date.now();
    record('press', { msgId: msg.id, text: button.text, data: button.data?.toString('utf8') });
    let answer = null;
    try {
      answer = await client.invoke(
        new Api.messages.GetBotCallbackAnswer({ peer: bot, msgId: msg.id, data: button.data }),
      );
    } catch (err) {
      answer = { error: err.message };
    }
    record('answer', { answer: plain(answer) });
    return { mark, sent };
  };
  const step = async (name, fn) => {
    console.log(`\n▶ ${name}`);
    try {
      result.steps[name] = await fn();
      console.log('  ', JSON.stringify(result.steps[name]).slice(0, 300));
    } catch (err) {
      result.steps[name] = { error: err.message };
      console.log('   出错：', err.message);
    }
    fs.writeFileSync(path.join(OUT_DIR, 'probe.json'), JSON.stringify(result, null, 1));
  };

  // 1. /help 和 /start
  for (const cmd of ['/help', '/start']) {
    await step(cmd, async () => {
      const { mark, sent } = await say(cmd);
      const ev = await waitFor(() => true, 12000, mark);
      await sleep(1500);
      return { ms: ev ? Date.now() - sent : null, replies: incoming.length - mark, text: ev?.msg?.message };
    });
  }

  // 2. 搜索 → 翻页 → 选歌 → 等音频
  let audioMsg = null;
  await step('搜索', async () => {
    const { mark, sent } = await say('晴天 周杰伦');
    const ev = await waitFor((e) => e.msg?.replyMarkup, 20000, mark);
    if (!ev) return { ok: false };
    const searchMs = Date.now() - sent;
    const listMsg = ev.msg;

    // 翻到下一页再翻回来，看是编辑原消息还是发新消息
    const next = findButton(listMsg, (b) => /下一页/.test(b.text));
    let pageMs = null;
    let pageKind = null;
    if (next) {
      const p = await press(listMsg, next);
      const pe = await waitFor((e) => e.msg?.replyMarkup, 15000, p.mark);
      pageMs = pe ? Date.now() - p.sent : null;
      pageKind = pe?.type;
      const prev = pe && findButton(pe.msg, (b) => /上一页/.test(b.text));
      if (prev) {
        const b = await press(pe.msg, prev);
        await waitFor((e) => e.msg?.replyMarkup, 15000, b.mark);
      }
    }

    // 选第 1 首
    const latest = (await client.getMessages(bot, { ids: [listMsg.id] }))[0] || listMsg;
    const one = findButton(latest, (b) => b.text.trim() === '1');
    if (!one) return { ok: false, searchMs, pageMs, note: '没找到数字按钮' };
    const p = await press(latest, one);
    const ae = await waitFor((e) => e.msg?.media?.document, 120000, p.mark);
    await sleep(4000); // 之后可能还有歌词等消息
    audioMsg = ae?.msg || null;
    return {
      ok: !!ae,
      searchMs,
      pageMs,
      pageKind,
      pickToAudioMs: ae ? Date.now() - p.sent - 4000 : null,
      eventsAfterPick: incoming.slice(p.mark).map((e) => ({
        type: e.type,
        id: e.msg?.id,
        hasDoc: !!e.msg?.media?.document,
        text: (e.msg?.message || '').slice(0, 80),
      })),
    };
  });

  // 3. 音频文件：属性 + 封面 + 分段下载速度（验证边下边播）
  await step('音频', async () => {
    if (!audioMsg) return { ok: false };
    const doc = audioMsg.media.document;
    const info = {
      mime: doc.mimeType,
      size: Number(doc.size),
      dc: doc.dcId,
      attributes: plain(doc.attributes),
      thumbs: plain(doc.thumbs),
      caption: audioMsg.message,
      entities: plain(audioMsg.entities),
      buttons: (audioMsg.replyMarkup?.rows || []).map((r) =>
        r.buttons.map((b) => ({ text: b.text, cls: b.className, data: b.data?.toString('utf8'), url: b.url, query: b.query })),
      ),
    };
    // 封面
    try {
      const t = Date.now();
      const thumb = await client.downloadMedia(audioMsg, { thumb: doc.thumbs?.length ? doc.thumbs.length - 1 : 0 });
      if (thumb?.length) {
        fs.writeFileSync(path.join(OUT_DIR, 'cover.jpg'), thumb);
        info.coverBytes = thumb.length;
        info.coverMs = Date.now() - t;
      }
    } catch (err) {
      info.coverError = err.message;
    }
    // 取前 1MB，测首包和吞吐
    try {
      const t = Date.now();
      let got = 0;
      let first = null;
      for await (const chunk of client.iterDownload({
        file: new Api.InputDocumentFileLocation({
          id: doc.id,
          accessHash: doc.accessHash,
          fileReference: doc.fileReference,
          thumbSize: '',
        }),
        dcId: doc.dcId,
        requestSize: 512 * 1024,
        fileSize: doc.size,
      })) {
        if (first === null) first = Date.now() - t;
        got += chunk.length;
        if (got >= 1024 * 1024) break;
      }
      info.firstChunkMs = first;
      info.oneMbMs = Date.now() - t;
      info.gotBytes = got;
    } catch (err) {
      info.downloadError = err.message;
    }
    return info;
  });

  // 4. 内联模式
  await step('内联', async () => {
    const r = await client.invoke(
      new Api.messages.GetInlineBotResults({ bot, peer: new Api.InputPeerSelf(), query: '周杰伦', offset: '' }),
    );
    return { count: r.results.length, nextOffset: r.nextOffset, sample: plain(r.results.slice(0, 2)) };
  });

  // 5. 直接发歌曲链接 / 歌单链接 / 专辑链接，只记录回复，不再点按钮
  const links = {
    歌曲链接: 'https://music.163.com/song?id=186016',
    歌单链接: 'https://music.163.com/playlist?id=3778678',
    专辑链接: 'https://music.163.com/album?id=18905',
  };
  for (const [name, url] of Object.entries(links)) {
    await step(name, async () => {
      const { mark, sent } = await say(url);
      const ev = await waitFor(() => true, 25000, mark);
      await sleep(name === '歌曲链接' ? 15000 : 4000);
      return {
        firstMs: ev ? Date.now() - sent : null,
        events: incoming.slice(mark).map((e) => ({
          type: e.type,
          id: e.msg?.id,
          hasDoc: !!e.msg?.media?.document,
          text: (e.msg?.message || '').slice(0, 200),
          buttons: (e.msg?.replyMarkup?.rows || []).map((r) => r.buttons.map((b) => b.text)),
        })),
      };
    });
  }

  fs.writeFileSync(path.join(OUT_DIR, 'probe.json'), JSON.stringify(result, null, 1));
  console.log(`\n完成，结果已写入 ${path.join(OUT_DIR, 'probe.json')}`);
  await client.disconnect();
  process.exit(0);
}

main().catch((err) => {
  console.error('运行失败：', err);
  process.exit(1);
});
