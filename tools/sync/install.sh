#!/bin/bash
# Installs Coach sync on this Mac: files in ~/gym-sync and two always-on LaunchAgents, the receiver on 127.0.0.1:8795 and a cloudflared
# quick tunnel in front of it (free, no account) that publishes its current address to sync-endpoint.json on GitHub Pages.
# Needs cloudflared and a signed-in gh. Safe to run again: it keeps the secret and all synced data.
# The setup code to paste once in the app is written to ~/gym-sync/setup-code.txt. Never commit it: this repo is public.
set -euo pipefail
umask 077
SRC="$(cd "$(dirname "$0")" && pwd)"; DIR="$HOME/gym-sync"; PORT=8795; AGENTS="$HOME/Library/LaunchAgents"
for c in cloudflared gh; do command -v $c >/dev/null || { echo "Missing $c: brew install $c"; exit 1; }; done
REPO="$(git -C "$SRC" remote get-url origin | sed -E 's#^.*github\.com[:/]##; s#\.git$##')"
mkdir -p "$DIR/history" "$HOME/Library/Logs"
install -m 700 "$SRC/receiver.py" "$SRC/tunnel.py" "$SRC/summarize.py" "$DIR/"
install -m 600 "$SRC/../../data/ex.json" "$DIR/ex.json"
[ -s "$DIR/secret" ] || /usr/bin/python3 -c 'import secrets; print(secrets.token_urlsafe(32))' > "$DIR/secret"
agent() { # label, script, log name
  local plist="$AGENTS/$1.plist"
  cat > "$plist" <<P
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
  <key>Label</key><string>$1</string>
  <key>ProgramArguments</key><array><string>/usr/bin/python3</string><string>$DIR/$2</string></array>
  <key>EnvironmentVariables</key><dict>
    <key>GYM_SYNC_PORT</key><string>$PORT</string>
    <key>GYM_SYNC_REPO</key><string>$REPO</string>
    <key>PATH</key><string>/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin</string>
  </dict>
  <key>RunAtLoad</key><true/>
  <key>KeepAlive</key><true/>
  <key>ThrottleInterval</key><integer>10</integer>
  <key>StandardOutPath</key><string>$HOME/Library/Logs/$3.log</string>
  <key>StandardErrorPath</key><string>$HOME/Library/Logs/$3.log</string>
</dict></plist>
P
  chmod 644 "$plist"
  launchctl bootout "gui/$(id -u)/$1" 2>/dev/null || true
  for _ in $(seq 20); do launchctl bootstrap "gui/$(id -u)" "$plist" 2>/dev/null && return; sleep 1; done
  echo "couldn't start $1"; exit 1
}
agent me.kanvis.gym-sync receiver.py gym-sync
for _ in $(seq 10); do curl -fsS -m 2 "http://127.0.0.1:$PORT/health" >/dev/null 2>&1 && break; sleep .5; done
curl -fsS -m 2 "http://127.0.0.1:$PORT/health"; echo "  receiver up on 127.0.0.1:$PORT"
agent me.kanvis.gym-tunnel tunnel.py gym-tunnel
[ -s "$DIR/setup-code.txt" ] || /usr/bin/python3 - "$DIR" <<'P'
import base64, json, sys
from pathlib import Path
d = Path(sys.argv[1]); code = base64.urlsafe_b64encode(json.dumps({"s": (d / "secret").read_text().strip()}, separators=(",", ":")).encode()).decode().rstrip("=")
(d / "setup-code.txt").write_text("LL1." + code + "\n")
P
echo "tunnel starting; its address goes to $REPO sync-endpoint.json (log: ~/Library/Logs/gym-tunnel.log). Setup code: $DIR/setup-code.txt"
