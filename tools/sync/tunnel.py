#!/usr/bin/env python3
"""Coach sync tunnel: gives the receiver a free public HTTPS address and tells the app where it is. Standard library + cloudflared + gh.

A cloudflared quick tunnel needs no account, but its https://<random>.trycloudflare.com address changes on every start. So this
  1. runs cloudflared and reads the address it prints,
  2. checks the receiver answers through it,
  3. writes it to sync-endpoint.json on the repo's main branch (GitHub API, only that file, only when it changed), so GitHub Pages serves it
     next to the app, which reads it before every push,
  4. keeps checking; if the address stops working while the internet is fine, it starts a new tunnel and publishes that.
The address is public by design; the secret that lets anything be stored is never published."""
import base64, json, os, re, signal, subprocess, sys, threading, time
from datetime import datetime, timezone

PORT = os.environ.get("GYM_SYNC_PORT", "8795")
REPO = os.environ.get("GYM_SYNC_REPO", "")
FILE = "sync-endpoint.json"
ADDRESS = re.compile(r"https://[a-z0-9]+(?:-[a-z0-9]+)+\.trycloudflare\.com")
CHECK, FAILS = 60, 5  # seconds between checks; failed checks in a row before a working tunnel is replaced
GRACE = 30 * 60  # Cloudflare can take many minutes to publish a new name (cloudflared issue 1835); starting over only loses the place in line
child = None


def say(*a):
    print(datetime.now().isoformat(timespec="seconds"), *a, flush=True)


def fetches(url, want=""):
    # --doh-url: a brand-new name asked too early would otherwise stay "not found" in this Mac's DNS cache
    r = subprocess.run(["/usr/bin/curl", "-fsS", "-m", "15", "--doh-url", "https://1.1.1.1/dns-query", url], capture_output=True, text=True)
    return r.returncode == 0 and want in r.stdout


healthy = lambda base: fetches(base + "/health", "gym-sync")
internet = lambda: fetches("https://api.github.com/zen")
receiver = lambda: healthy(f"http://127.0.0.1:{PORT}")


def gh(*args, body=None):
    return subprocess.run(["gh", "api", *args], input=body, capture_output=True, text=True, timeout=60)


def publish(base):
    """Point sync-endpoint.json at this address. True once main has it."""
    url, sha = base + "/push", None
    r = gh(f"repos/{REPO}/contents/{FILE}?ref=main")
    if r.returncode == 0:
        cur = json.loads(r.stdout); sha = cur["sha"]
        try:
            if json.loads(base64.b64decode(cur["content"]))["url"] == url:
                return True
        except (ValueError, KeyError, TypeError):
            pass
    elif "404" not in r.stderr:
        say("couldn't read the pointer:", r.stderr.strip()[:200]); return False
    text = json.dumps({"url": url, "updated": datetime.now(timezone.utc).isoformat(timespec="seconds")}) + "\n"
    body = {"message": "Coach sync: new tunnel address", "branch": "main", "content": base64.b64encode(text.encode()).decode()}
    if sha:
        body["sha"] = sha
    r = gh("-X", "PUT", f"repos/{REPO}/contents/{FILE}", "--input", "-", body=json.dumps(body))
    say("published" if r.returncode == 0 else "publish failed: " + r.stderr.strip()[:200], url)
    return r.returncode == 0


def publish_safe(base):
    try:
        return publish(base)
    except (subprocess.SubprocessError, OSError, ValueError, KeyError) as e:
        say("publish failed:", type(e).__name__); return False


def stop(*_):
    if child and child.poll() is None:
        child.terminate()
        try:
            child.wait(10)
        except subprocess.TimeoutExpired:
            child.kill()


def run():
    """One tunnel, from start until it dies or stops working. Returns True if it ever worked."""
    global child
    child = subprocess.Popen(["cloudflared", "tunnel", "--no-autoupdate", "--url", f"http://127.0.0.1:{PORT}"], stdout=subprocess.DEVNULL, stderr=subprocess.PIPE, text=True)
    found, seen = threading.Event(), []

    def read():  # keep draining, or cloudflared blocks on a full pipe
        for line in child.stderr:
            m = ADDRESS.search(line)
            if m and not seen and "api.trycloudflare.com" not in m.group():
                seen.append(m.group()); found.set()
            elif " ERR " in line:
                say("cloudflared:", line.strip()[:240])
    threading.Thread(target=read, daemon=True).start()
    if not found.wait(60):
        say("no address from cloudflared"); stop(); return False
    base, worked, published, fails = seen[0], False, False, 0
    say("tunnel", base, "waiting for Cloudflare to publish it"); started = time.monotonic(); time.sleep(5)
    while child.poll() is None:
        if healthy(base):
            if not worked:
                say("reachable after", round(time.monotonic() - started), "s")
            worked, fails = True, 0
            published = published or publish_safe(base)
        elif receiver() and internet():  # only then is the tunnel itself to blame
            if worked:
                fails += 1; say("tunnel check failed", fails)
            if fails >= FAILS or (not worked and time.monotonic() - started > GRACE):
                break
        time.sleep(CHECK if published else 20)
    stop(); say("tunnel ended"); return worked


if __name__ == "__main__":
    if not REPO:
        sys.exit("GYM_SYNC_REPO is not set. Run tools/sync/install.sh")
    signal.signal(signal.SIGTERM, lambda *_: (stop(), os._exit(0)))
    wait = 10
    while True:
        wait = 10 if run() else min(wait * 2, 600)  # quick tunnels are rate limited, so back off
        time.sleep(wait)
