#!/bin/bash
# 把网页应用打包成一个可以放进 Dock 的 Mac 应用：
# 应用里带着构建好的网页；点开时在本机 5199 端口起一个只对本机开放的小服务器，再用 Chrome 的无边框应用窗口打开。
set -euo pipefail
cd "$(dirname "$0")"
NAME="景枫的音乐小屋"
APP="$HOME/Applications/$NAME.app"
PY="$(command -v python3 || echo /usr/bin/python3)"

npm run build
rm -rf "$APP"
mkdir -p "$APP/Contents/MacOS" "$APP/Contents/Resources"
cp -R dist "$APP/Contents/Resources/web"
cp build-icons/app.icns "$APP/Contents/Resources/app.icns"
cat > "$APP/Contents/Info.plist" <<PLIST
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
  <key>CFBundleName</key><string>$NAME</string>
  <key>CFBundleDisplayName</key><string>$NAME</string>
  <key>CFBundleIdentifier</key><string>local.jingfeng.music-cabin</string>
  <key>CFBundleExecutable</key><string>launch</string>
  <key>CFBundleIconFile</key><string>app</string>
  <key>CFBundlePackageType</key><string>APPL</string>
  <key>CFBundleShortVersionString</key><string>0.1</string>
  <key>LSMinimumSystemVersion</key><string>11.0</string>
</dict></plist>
PLIST
cat > "$APP/Contents/MacOS/launch" <<LAUNCH
#!/bin/bash
WEB="\$(cd "\$(dirname "\$0")/../Resources/web" && pwd)"
PORT=5199
URL="http://localhost:\$PORT/"
up() { /usr/bin/curl -s -o /dev/null -m 1 --noproxy '*' "\$URL"; }
if ! up; then
  PY="$PY"; [ -x "\$PY" ] || PY=/usr/bin/python3
  nohup "\$PY" -m http.server "\$PORT" --bind 127.0.0.1 --directory "\$WEB" >/dev/null 2>&1 &
  disown
  for _ in 1 2 3 4 5 6 7 8 9 10 11 12 13 14 15 16 17 18 19 20; do up && break; sleep 0.2; done
fi
# 折射效果只有 Chromium 内核支持，优先用 Chrome，其次 Edge，都没有就用默认浏览器
for B in "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" "/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge"; do
  if [ -x "\$B" ]; then "\$B" --app="\$URL" >/dev/null 2>&1 & disown; exit 0; fi
done
/usr/bin/open "\$URL"
LAUNCH
chmod +x "$APP/Contents/MacOS/launch"
touch "$APP"
echo "已生成：$APP"
