# 景枫的音乐小屋

给 Telegram 音乐 Bot 套上一层液态玻璃界面的网页播放器。免费、开源、没有后端。

它本质上是一个“只和音乐 Bot 对话的 Telegram 客户端”：你用自己的 Telegram 账号登录，应用替你向 Bot 搜索和点歌，再把 Bot 发回的音频直接播放出来。

## 功能

- 搜索网易云、QQ音乐、酷狗、酷我、咪咕、B站、Apple Music、Spotify 八个平台
- 边下边播，播过的歌缓存在本机
- 逐行滚动的歌词、播放队列、随机和循环、锁屏控制
- 收藏、最近播放、搜索历史，只保存在你自己的设备上
- 手机和电脑两套布局，可以添加到手机主屏幕

## 界面

- 液态玻璃：停靠栏和选中胶囊是会折射、带色散的透镜，由弹簧物理驱动，可以按住拖动
- 聚光卡片：光斑跟随光标，边框局部提亮，轻微 3D 倾斜
- 原位展开：播放页从迷你播放条放大出来，关闭时原路收回

折射和色散在两类浏览器里用不同的办法实现：Chromium 内核（Chrome、Edge 等）把位移贴图直接用在背景滤镜上；Safari 和 iPhone 不支持这样做，改为把玻璃背后的内容克隆一份放进玻璃里，再对克隆做位移和色散。

## 隐私

- 登录凭证只保存在你设备的浏览器里，不经过任何第三方服务器
- 应用只和音乐 Bot 对话，不读取你的其他聊天
- 每播放一首新歌，你和 Bot 的聊天里会多出一条点歌记录

## 自己运行

需要 Node 22 以上，以及在 <https://my.telegram.org> 的 “API development tools” 里创建应用得到的 `api_id` 和 `api_hash`。

```bash
cd app
cp .env.example .env.local   # 填入 api_id 和 api_hash
npm install
npm run dev
```

浏览器需要能直接连上 Telegram。

在 Mac 上可以用 `app/make-mac-app.sh` 打包成一个能放进 Dock 的应用。

## 自己部署

仓库带有 GitHub Pages 的自动发布配置。Fork 之后：

1. 在 Settings → Secrets and variables → Actions 里添加 `TG_API_ID` 和 `TG_API_HASH`
2. 在 Settings → Pages 里把 Source 设为 GitHub Actions
3. 推送到 `main`，等构建完成

注意：这是纯前端应用，`api_hash` 会被打包进网页，任何访问者都能看到。

## 目录

- `app/`：网页应用（Vite + React + GramJS）
- `probe/`：开发时用来探测 Bot 消息格式的脚本

## 说明

- 本项目不提供、不存储任何音乐内容，所有内容来自第三方 Bot。请只在你所在地区法律允许的范围内使用，并支持正版。
- 依赖的 Bot 不属于本项目，它改了回复格式或下线，应用就会失效。音源做成了可替换的接口，见 `app/src/lib/types.ts` 里的 `MusicSource`。
- 界面风格参考了常见的音乐应用布局，与 Apple、Telegram 及各音乐平台均无关联。

## 许可

MIT
