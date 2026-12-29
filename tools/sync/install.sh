#!/bin/bash
# Installs the Coach sync receiver on this Mac: files in ~/gym-sync, an always-on LaunchAgent on 127.0.0.1:8795, and a private
# HTTPS address through Tailscale Serve (reachable only from devices signed in to the same tailnet, never from the internet).
# Safe to run again: it keeps the secret and all synced data. The setup code to paste in the app is written to ~/gym-sync/setup-code.txt.
set -euo pipefail
umask 077
SRC="$(cd "$(dirname "$0")" && pwd)"; DIR="$HOME/gym-sync"; PORT=8795; HTTPS=8443; LABEL=me.kanvis.gym-sync
PLIST="$HOME/Library/LaunchAgents/$LABEL.plist"
mkdir -p "$DIR/history" "$HOME/Library/Logs"
install -m 700 "$SRC/receiver.py" "$SRC/summarize.py" "$DIR/"
install -m 600 "$SRC/../../data/ex.json" "$DIR/ex.json"
[ -s "$DIR/secret" ] || /usr/bin/python3 -c 'import secrets; print(secrets.token_urlsafe(32))' > "$DIR/secret"
cat > "$PLIST" <<P
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
  <key>Label</key><string>$LABEL</string>
  <key>ProgramArguments</key><array><string>/usr/bin/python3</string><string>$DIR/receiver.py</string></array>
  <key>EnvironmentVariables</key><dict><key>GYM_SYNC_PORT</key><string>$PORT</string></dict>
  <key>RunAtLoad</key><true/>
  <key>KeepAlive</key><true/>
  <key>ThrottleInterval</key><integer>10</integer>
  <key>StandardOutPath</key><string>$HOME/Library/Logs/gym-sync.log</string>
  <key>StandardErrorPath</key><string>$HOME/Library/Logs/gym-sync.log</string>
</dict></plist>
P
chmod 644 "$PLIST"
launchctl bootout "gui/$(id -u)/$LABEL" 2>/dev/null || true
for _ in 1 2 3 4 5; do launchctl bootstrap "gui/$(id -u)" "$PLIST" 2>/dev/null && break; sleep 1; done
for _ in 1 2 3 4 5 6 7 8 9 10; do curl -fsS -m 2 "http://127.0.0.1:$PORT/health" >/dev/null 2>&1 && break; sleep .5; done
curl -fsS -m 2 "http://127.0.0.1:$PORT/health"; echo "  receiver up on 127.0.0.1:$PORT"
HOST="$(tailscale status --json 2>/dev/null | /usr/bin/python3 -c 'import json,sys; print(json.load(sys.stdin)["Self"]["DNSName"].rstrip("."))')"
tailscale serve --bg --https=$HTTPS "http://127.0.0.1:$PORT" >/dev/null 2>&1
URL="https://$HOST:$HTTPS/push" /usr/bin/python3 - "$DIR" <<'P'
import base64, json, os, sys
from pathlib import Path
d = Path(sys.argv[1]); code = base64.urlsafe_b64encode(json.dumps({"u": os.environ["URL"], "s": (d / "secret").read_text().strip()}, separators=(",", ":")).encode()).decode().rstrip("=")
(d / "setup-code.txt").write_text("LL1." + code + "\n")
P
echo "private address: https://$HOST:$HTTPS/push (tailnet only). Setup code: $DIR/setup-code.txt"
