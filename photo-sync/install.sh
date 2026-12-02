#!/bin/zsh
# Start (or restart) the nightly sync (every day at midnight).   ./install.sh
# Stop it.                                                        ./install.sh --remove
set -euo pipefail

here="${0:A:h}"
label="com.brianvoit.photo-sync"
plist="$HOME/Library/LaunchAgents/$label.plist"
log="$HOME/Library/Logs/brianvoit-photo-sync.log"
domain="gui/$(id -u)"

launchctl bootout "$domain/$label" 2>/dev/null || true
if [[ "${1:-}" == "--remove" ]]; then
  rm -f "$plist"
  echo "Stopped. Photos will no longer sync."
  exit 0
fi

python="$here/.venv/bin/python"
[[ -x "$python" ]] || { echo "Set up the Python environment first (see README)."; exit 1; }
[[ -f "$here/.env" ]] || { echo "Create $here/.env first (copy .env.example)."; exit 1; }

mkdir -p "${plist:h}" "${log:h}"
sed -e "s#__PYTHON__#$python#" -e "s#__DIR__#$here#" -e "s#__LOG__#$log#" -e "s#__PATH__#$PATH#" "$here/launchd.plist" > "$plist"
launchctl bootstrap "$domain" "$plist"

real="$(realpath "$python")"
app="${real:h:h}/Resources/Python.app"
cat <<MSG
Runs every day at midnight (when the Mac wakes, if it was asleep). Log: $log
To publish right away, run ./try.sh

One-time step: give this Python Full Disk Access so it can read your Photos library.
System Settings > Privacy & Security > Full Disk Access > + , press Cmd-Shift-G and paste:

  $real
MSG
[[ -d "$app" ]] && echo "  $app   (add this one too)"
echo
echo "Re-run ./install.sh after Homebrew upgrades Python: the path above changes and macOS drops the permission."
