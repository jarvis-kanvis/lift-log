#!/usr/bin/env python3
"""Coach sync receiver: Lift Log POSTs its full log here and it lands in ~/gym-sync/. Standard library only.

  <dir>/<name>-latest.json       the newest log, same shape as Export backup
  <dir>/history/<time>.json      every push that changed something
  <dir>/last-push.json           when the last push arrived
  <dir>/name                     optional: the <name> above (default "log")
  <dir>/secret                   shared secret (mode 600), created by install.sh

Listens on 127.0.0.1 only; tunnel.py puts a public HTTPS address in front. Every push needs the X-Coach-Secret header."""
import hmac, json, os, sys, tempfile, threading
from datetime import datetime
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

DIR = Path(os.environ.get("GYM_SYNC_DIR", Path.home() / "gym-sync"))
PORT = int(os.environ.get("GYM_SYNC_PORT", "8795"))
ORIGINS = set(filter(None, os.environ.get("GYM_SYNC_ORIGINS", "https://jarvis-kanvis.github.io").split(",")))
try:
    NAME = (DIR / "name").read_text().strip() or "log"
except OSError:
    NAME = "log"
LATEST, HISTORY, LAST = DIR / f"{NAME}-latest.json", DIR / "history", DIR / "last-push.json"
MAX = 20 * 1024 * 1024
LOCK = threading.Lock()


def secret():
    try:
        return (DIR / "secret").read_text().strip()
    except OSError:
        return ""


def write(path, text):  # atomic: a reader never sees half a file
    fd, tmp = tempfile.mkstemp(dir=path.parent, prefix=".tmp-")
    with os.fdopen(fd, "w", encoding="utf-8") as f:
        f.write(text); f.flush(); os.fsync(f.fileno())
    os.replace(tmp, path)


def training_days(d):
    return sum(1 for ents in d["log"].values() if isinstance(ents, list) and any(isinstance(e, dict) and e.get("sets") for e in ents))


def store(data):
    """Returns what happened: stored | unchanged | kept-latest."""
    text = json.dumps(data, ensure_ascii=False, indent=1, sort_keys=True)
    with LOCK:
        HISTORY.mkdir(parents=True, exist_ok=True)
        now, old = datetime.now(), None
        try:
            old_text = LATEST.read_text(encoding="utf-8"); old = json.loads(old_text)
        except (OSError, ValueError):
            old_text = None
        result = "unchanged" if text == old_text else "stored"
        if result == "stored":
            write(HISTORY / (now.strftime("%Y%m%d-%H%M%S-%f") + ".json"), text)
            if old and training_days(data) == 0 and training_days(old) > 0:
                result = "kept-latest"  # a fresh install with an empty log must not replace the real one
            else:
                write(LATEST, text)
        write(LAST, json.dumps({"at": now.astimezone().isoformat(timespec="seconds"), "result": result, "days": training_days(data)}))
    return result


class Handler(BaseHTTPRequestHandler):
    server_version, sys_version, timeout = "gym-sync", "", 30

    def reply(self, code, body=None):
        raw = json.dumps(body).encode() if body is not None else b""
        self.send_response(code)
        origin = self.headers.get("Origin", "")
        if origin in ORIGINS:
            self.send_header("Access-Control-Allow-Origin", origin)
            self.send_header("Access-Control-Allow-Methods", "POST, OPTIONS")
            self.send_header("Access-Control-Allow-Headers", "content-type, x-coach-secret")
            self.send_header("Access-Control-Allow-Private-Network", "true")
            self.send_header("Access-Control-Max-Age", "86400")
        self.send_header("Vary", "Origin")
        self.send_header("Cache-Control", "no-store")
        if raw:
            self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(raw)))
        self.end_headers()
        if raw:
            self.wfile.write(raw)

    def do_OPTIONS(self):
        self.reply(204)

    def do_GET(self):  # tells you it's up, and nothing about the log
        self.reply(200, {"ok": True, "service": "gym-sync"}) if self.path in ("/health", "/ping") else self.reply(404, {"ok": False})

    def do_POST(self):
        want = secret()
        if self.path.split("?")[0] != "/push":
            self.close_connection = True; return self.reply(404, {"ok": False})
        if not want or not hmac.compare_digest(want.encode(), self.headers.get("X-Coach-Secret", "").encode("utf-8", "replace")):
            self.close_connection = True; return self.reply(401, {"ok": False, "error": "secret"})
        try:
            n = int(self.headers.get("Content-Length", ""))
        except ValueError:
            n = -1
        if not 0 < n <= MAX:
            self.close_connection = True; return self.reply(413 if n > MAX else 411, {"ok": False, "error": "size"})
        try:
            data = json.loads(self.rfile.read(n))["data"]
            if not isinstance(data, dict) or not isinstance(data.get("log"), dict):
                raise ValueError
        except (ValueError, KeyError, TypeError):
            return self.reply(400, {"ok": False, "error": "not a Lift Log backup"})
        try:
            result = store(data)
        except OSError as e:
            print("store failed:", e, file=sys.stderr, flush=True); return self.reply(500, {"ok": False, "error": "disk"})
        self.reply(200, {"ok": True, "result": result, "days": training_days(data)})

    def log_message(self, fmt, *args):
        print(datetime.now().isoformat(timespec="seconds"), self.command, self.path.split("?")[0], *args[1:2], flush=True)


if __name__ == "__main__":
    os.umask(0o077); DIR.mkdir(parents=True, exist_ok=True)
    if not secret():
        sys.exit(f"No secret in {DIR / 'secret'}. Run tools/sync/install.sh")
    srv = ThreadingHTTPServer(("127.0.0.1", PORT), Handler)
    print("listening on 127.0.0.1:%d, writing to %s" % (srv.server_port, DIR), flush=True)
    srv.serve_forever()
