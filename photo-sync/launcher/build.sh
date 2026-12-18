#!/bin/zsh
# Builds "Photo Sync for Website.app" next to this folder, if it's missing or launcher.c changed.
# Rebuilding changes the app's signature, so macOS drops its Full Disk Access: it only
# rebuilds when it has to, and says so when it does. Prints the app's path last.
set -euo pipefail

src="${0:A:h}"
name="Photo Sync for Website"
app="${src:h}/$name.app"
bin="$app/Contents/MacOS/photo-sync-for-website"

if [[ -x "$bin" && "$bin" -nt "$src/launcher.c" ]]; then
  echo "$app"
  exit 0
fi

rm -rf "$app"
mkdir -p "$app/Contents/MacOS"
clang -O2 -Wall -o "$bin" "$src/launcher.c"
cat > "$app/Contents/Info.plist" <<EOF
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>CFBundleName</key><string>$name</string>
  <key>CFBundleDisplayName</key><string>$name</string>
  <key>CFBundleIdentifier</key><string>com.brianvoit.photo-sync-for-website</string>
  <key>CFBundleExecutable</key><string>photo-sync-for-website</string>
  <key>CFBundlePackageType</key><string>APPL</string>
  <key>CFBundleShortVersionString</key><string>1.0</string>
  <key>CFBundleVersion</key><string>1</string>
  <key>LSUIElement</key><true/>
  <key>LSBackgroundOnly</key><true/>
</dict>
</plist>
EOF
codesign --force --sign - --identifier com.brianvoit.photo-sync-for-website "$app" 2>/dev/null
echo "Built a new copy of the app: give it Full Disk Access again if it had it before." >&2
echo "$app"
