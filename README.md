<p align="center">
  <img src="docs/icon.png" width="120" height="120" alt="">
</p>

<h1 align="center">景枫的音乐小屋</h1>

<p align="center">
  给 Telegram 音乐 Bot 套上一层液态玻璃的网页播放器。<br>
  <b><a href="https://savelystepien.github.io/tg-music/">现在打开 →</a></b><br>
  <sub>免费 · 开源 · 没有后端 · 不用注册新账号 · 可以装到手机主屏幕</sub>
</p>

<p align="center">
  <img src="docs/phone-home.png" width="190" alt="首页">
  <img src="docs/phone-player.png" width="190" alt="播放页">
  <img src="docs/phone-look.png" width="190" alt="外观">
</p>

---

## 这是什么

一个只有网页的播放器。它把 Telegram 上那些点歌 Bot 包进了一个像音乐 App 的界面里：你用自己的 Telegram 账号登录，播放器替你向 Bot 搜索、点歌，再把 Bot 发回来的音频边下边播。

没有服务器，没有数据库，没有需要安装的东西。所有数据——登录凭证、收藏、歌单、播放记录——都只在你自己的设备上。

## 怎么用

**手机上最简单**：用 Safari 打开 <https://savelystepien.github.io/tg-music/>，点右上角的头像，用手机号或扫码登录 Telegram，然后「分享 → 添加到主屏幕」。之后它就像一个 App 一样，全屏打开，有自己的图标。

**电脑上**：直接打开同一个网址。Mac 还可以用仓库里的 `app/make-mac-app.sh` 打包成一个能放进 Dock 的应用。

不想登录也可以先逛：不登录时是演示模式，曲目由浏览器合成，用来试界面。

搜索时写上平台名可以限定来源，比如 `晴天 网易云 无损`。十二个平台：网易云、QQ音乐、酷狗、酷我、咪咕、千千、5sing、哔哩哔哩、Apple Music、Spotify、Jamendo、YouTube Music。

## 界面

<p align="center">
  <img src="docs/desktop.png" width="860" alt="电脑上的样子">
</p>

- **液态玻璃**：停靠栏和选中的胶囊是会折射的透镜，能按住拖着走，由弹簧物理驱动；静止时收成规整的长椭圆，按住才鼓起来
- **原位展开**：播放页从迷你播放条长出来，账号面板从头像长出来，外观面板从你点的那一行长出来；关掉时原路缩回
- **外观**：8 种背景 × 18 套配色（11 深色 + 7 浅色），还能让背景随当前封面变色
- **两套布局**：手机上是底栏 + 弹出面板，电脑上是左侧内容 + 右侧播放栏

折射在两类浏览器里用不同的办法：Chromium（Chrome、Edge、Arc）把位移贴图直接用在背景滤镜上，带一点色散；Safari 和 iPhone 不支持这样用，于是把玻璃背后的内容克隆一份放进玻璃里，再对克隆做位移。所以两边的观感会略有差别。

## 功能

- 十二个平台搜索、选音质（标准 / 高品质 / 无损 / Hi-Res）
- 边下边播，播过的缓存在本机；也能整首下载，iOS 上会交给系统分享面板保存
- 逐行滚动的歌词、播放队列、随机与循环、锁屏和后台控制
- 收藏、最近播放、最近搜索、已下载、自己建的歌单，都能逐条移除
- 手机和电脑两套布局，可以添加到手机主屏幕，也能打包成 Mac 应用

## 隐私

- 登录凭证只保存在你这台设备的浏览器里，不经过任何第三方服务器
- 应用只和音乐 Bot 对话，不读你的其他聊天
- 收藏、歌单、播放记录留在本机；换设备不会同步
- 每点一首歌，你和 Bot 的聊天里会多出一条记录——这是 Bot 的工作方式，绕不开

## 自己部署

网页是纯静态的，`api_hash` 会被打包进页面，所以部署就意味着公开它。仓库里带有 GitHub Pages 的自动发布配置，Fork 之后：

1. 在 <https://my.telegram.org> 的「API development tools」里创建一个应用，拿到 `api_id` 和 `api_hash`
2. 在 fork 的 Settings → Secrets and variables → Actions 里添加 `TG_API_ID` 和 `TG_API_HASH`
3. 在 Settings → Pages 里把 Source 设为 GitHub Actions
4. 推送到 `main`

本地开发需要 Node 22 以上：

```bash
cd app
cp .env.example .env.local   # 填入 api_id 和 api_hash
npm install
npm run dev
```

浏览器需要能直接连上 Telegram。

## 目录

```
app/      网页应用（Vite + React + GramJS）
  src/tg/     和 Bot 通信、取歌、边下边播
  src/ui/     界面与液态玻璃
  src/lib/    播放器、资料库、外观
probe/    开发时用来探测 Bot 回复格式的脚本
docs/     README 里的截图
```

## 已知限制

- Bot 不属于本项目，它改了回复格式或下线，播放器就会失效。音源是可替换的接口，见 `app/src/lib/types.ts` 里的 `MusicSource`
- 千千、5sing、Jamendo、YouTube Music 没有内联搜索：每次搜索会在和 Bot 的聊天里发一条 `/search` 命令、留下结果列表，取歌也由 Bot 完成，有时要等它下载几十秒到几分钟。这几个平台的音质由 Bot 的按钮决定（通常是它能拿到的最好音质，比如千千是 FLAC），应用里的音质设置对它们不起作用；千千曲库偏小，YouTube Music 偶尔会提示「获取歌曲信息失败」
- 个别平台没有对应音质时，会给最接近的
- iPhone 主屏幕模式下，系统的可视区域比屏幕短，已经做了撑满处理；但离线和锁屏播放还没有在真机上逐一验证

## 说明

本项目不提供、不存储任何音乐内容，所有内容来自第三方 Bot。请只在你所在地区法律允许的范围内使用，并支持正版。

界面风格参考了常见的音乐应用布局，与 Apple、Telegram 及各音乐平台均无关联。

## English

A liquid-glass web player for Telegram music bots. Open the [web app](https://savelystepien.github.io/tg-music/), sign in with your own Telegram account, and the player searches and streams through the bot you already use. No backend, no accounts, no tracking; everything stays in your browser. Built with React, Vite and GramJS. MIT licensed.

## 许可

MIT

液态玻璃的材质（染色、轻模糊、边缘受光与斜面）移植自 [Glasswork](https://github.com/kubai087/glasswork) 的 Lumno 预设，MIT License，Copyright (c) 2026 Kubai087。
