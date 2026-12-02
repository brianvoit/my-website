#!/bin/zsh
# Run the sync once, exactly the way the schedule does, and show what it printed.
#
#   ./try.sh --dry-run    list what would be published; changes nothing
#   ./try.sh --preview    upload and write gallery files into this checkout; no commit
#   ./try.sh              one real run
#
# Why not just run `python -m photo_sync` in a terminal? macOS checks the *terminal app*
# for permission to read your Photos library, so you'd have to give the terminal Full Disk
# Access. Going through launchd means only this folder's Python needs it, which is the
# same single permission the 15-minute schedule uses.
set -euo pipefail

here="${0:A:h}"
label="com.brianvoit.photo-sync.try"
domain="gui/$(id -u)"
python="$here/.venv/bin/python"

case "${1:-}" in
  ""|--dry-run|--preview) ;;
  *) echo "Usage: ./try.sh [--dry-run | --preview]"; exit 2 ;;
esac
[[ -x "$python" ]] || { echo "Set up the Python environment first (see README)."; exit 1; }

work="$(mktemp -d -t photo-sync-try)"
log="$work/sync.log"
plist="$work/$label.plist"
trap 'launchctl bootout "$domain/$label" 2>/dev/null || true; rm -rf "$work"' EXIT

extra=""
[[ -n "${1:-}" ]] && extra="<string>$1</string>"
cat > "$plist" <<EOF
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key><string>$label</string>
  <key>ProgramArguments</key>
  <array><string>$python</string><string>-m</string><string>photo_sync</string>$extra</array>
  <key>WorkingDirectory</key><string>$here</string>
  <key>EnvironmentVariables</key><dict><key>PATH</key><string>$PATH</string></dict>
  <key>RunAtLoad</key><true/>
  <key>StandardOutPath</key><string>$log</string>
  <key>StandardErrorPath</key><string>$log</string>
</dict>
</plist>
EOF

launchctl bootout "$domain/$label" 2>/dev/null || true
launchctl bootstrap "$domain" "$plist"

# Wait for the run to finish (launchctl reports an exit code once it has).
code=""
for _ in {1..3600}; do
  code="$(launchctl print "$domain/$label" 2>/dev/null | sed -nE 's/.*last exit code = ([0-9]+).*/\1/p' | head -1)"
  [[ -n "$code" ]] && break
  sleep 1
done
cat "$log" 2>/dev/null

if grep -q "Couldn't open the Photos library" "$log" 2>/dev/null; then
  real="$(realpath "$python")"
  app="${real:h:h}/Resources/Python.app"
  cat <<MSG

macOS blocked access to your Photos library. Give this Python Full Disk Access:
System Settings > Privacy & Security > Full Disk Access > + , press Cmd-Shift-G and paste:

  $real
MSG
  [[ -d "$app" ]] && echo "  $app   (add this one too)"
  echo
  echo "Then run ./try.sh ${1:-} again."
fi
exit "${code:-1}"
