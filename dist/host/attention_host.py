#!/usr/bin/env python3
"""attention-host: lets your Attention agent (Nano, Chat, Attention OS) do things on this computer.

It dials OUT to the Attention server and waits for jobs, so it works on any Wi-Fi with no open port. Each job is one
plain-language instruction, run here by Claude Code in headless mode, in your home folder.

Safety: by default Claude Code may only READ files and search the web. Anything else it wants to do (run a command,
write or edit a file, open an app, fetch a site) is NOT done: it comes back to you as an approval ("Your Mac wants to
run: ..."). Only when you say yes does the same session continue, with exactly those permissions added.

  attention_host.py pair <key> [--name Mac] [--server https://api.attentionai.dev]
  attention_host.py run          # foreground
  attention_host.py install      # start at login (macOS LaunchAgent) and now
  attention_host.py uninstall
  attention_host.py status
Standard library only. Needs the `claude` CLI (Claude Code), signed in.
"""
import json, os, platform, shutil, subprocess, sys, time, urllib.error, urllib.request

CONF = os.path.expanduser("~/.attention/host.json")
LABEL = "dev.attentionai.host"
PLIST = os.path.expanduser(f"~/Library/LaunchAgents/{LABEL}.plist")
LOG = os.path.expanduser("~/.attention/host.log")
WORK = os.path.expanduser("~/.attention/host-work")
SAFE = ["Read", "Glob", "Grep", "WebSearch"]
JOB_TIMEOUT = 15 * 60
SYSTEM = ("You are acting on the user's own computer because they asked from their phone or Attention Nano; they are "
          "not looking at this screen. Do the task directly. To use apps, prefer the `open` command and AppleScript "
          "(`osascript`). Keep the final answer short and plain (2-5 sentences, no markdown tables): what you did, "
          "where the result is, and anything they must decide. Never send messages or emails, buy, or delete anything "
          "unless the instruction says so explicitly.")


def load():
    try:
        with open(CONF) as f: return json.load(f)
    except (OSError, ValueError): return {}


def save(c):
    os.makedirs(os.path.dirname(CONF), exist_ok=True)
    fd = os.open(CONF, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600)
    with os.fdopen(fd, "w") as f: json.dump(c, f, indent=1)


def post(c, path, body, timeout=40):
    req = urllib.request.Request(c["server"].rstrip("/") + path, data=json.dumps(body).encode(), method="POST",
                                 headers={"Content-Type": "application/json", "Authorization": "Bearer " + c["key"],
                                          "User-Agent": "attention-host/1"})
    with urllib.request.urlopen(req, timeout=timeout) as r: return json.loads(r.read() or b"{}")


def claude_bin():
    return shutil.which("claude") or next((p for p in (os.path.expanduser("~/.local/bin/claude"), "/opt/homebrew/bin/claude",
                                                       "/usr/local/bin/claude") if os.path.exists(p)), None)


def rule_for(d):
    """A Claude Code permission denial -> (exact permission rule, what to show the user)."""
    tool, inp = d.get("tool_name", ""), d.get("tool_input") or {}
    if tool == "Bash":
        cmd = str(inp.get("command", ""))[:280]
        return f"Bash({cmd})", f"run: {cmd}"
    if tool in ("Edit", "Write", "MultiEdit", "NotebookEdit"):
        p = str(inp.get("file_path") or inp.get("notebook_path") or "")
        return (f"Edit(/{p})" if p.startswith("/") else f"Edit({p})"), f"{'write' if tool == 'Write' else 'edit'} {p}"
    if tool == "WebFetch":
        from urllib.parse import urlsplit
        host = urlsplit(str(inp.get("url", ""))).hostname or ""
        return f"WebFetch(domain:{host})", f"open the website {host}"
    return tool, f"use {tool}"


def run_job(job):
    exe = claude_bin()
    if not exe: return {"ok": False, "result": "Claude Code (the `claude` command) isn't installed on this computer."}
    allow = SAFE + [a for a in job.get("allow") or [] if isinstance(a, str)]
    # isolated from the user's own Claude Code setup: no personal allow-rules, no MCP servers, its own project dir;
    # the home folder is reachable (--add-dir) but every write / command still needs an allow-rule from an approval
    cmd = [exe, "-p", job["text"], "--output-format", "json", "--append-system-prompt", SYSTEM,
           "--permission-mode", "default", "--setting-sources", "project", "--strict-mcp-config",
           "--add-dir", os.path.expanduser("~"), "--allowedTools", *allow]
    if job.get("session"): cmd += ["--resume", job["session"]]
    try:
        os.makedirs(WORK, exist_ok=True)
        p = subprocess.run(cmd, cwd=WORK, capture_output=True, text=True, timeout=JOB_TIMEOUT)
        out = json.loads(p.stdout.strip().splitlines()[-1]) if p.stdout.strip() else {}
    except subprocess.TimeoutExpired:
        return {"ok": False, "result": "It took longer than 15 minutes and was stopped."}
    except (ValueError, IndexError):
        return {"ok": False, "result": "Claude Code returned something unexpected: " + (p.stderr or p.stdout)[-300:]}
    den, seen = [], set()
    for d in out.get("permission_denials") or []:
        r, what = rule_for(d)
        if r not in seen: seen.add(r); den.append({"rule": r, "what": what})
    return {"ok": not out.get("is_error"), "result": str(out.get("result") or "")[:6000], "session": out.get("session_id", ""),
            "denials": den, "cost": out.get("total_cost_usd") or 0}


def run():
    c = load()
    if not c.get("key"): sys.exit("Not paired. Run: attention_host.py pair <key>")
    info = {"name": c.get("name", "Mac"), "platform": f"{platform.system()} {platform.mac_ver()[0] or platform.release()}"}
    print(f"attention-host: {info['name']} connected to {c['server']}", flush=True)
    back = 2
    while True:
        try:
            job = post(c, "/hosts/link/poll", info, timeout=45).get("job")
            back = 2
        except urllib.error.HTTPError as e:
            if e.code == 401: sys.exit("The key was revoked or replaced. Pair again.")
            print("poll:", e.code, flush=True); time.sleep(back); back = min(back * 2, 60); continue
        except Exception as e:
            print("poll:", type(e).__name__, flush=True); time.sleep(back); back = min(back * 2, 60); continue
        if not job: continue
        print(f"job {job['id']}: {job['text'][:80]!r}", flush=True)
        res = run_job(job)
        print(f"job {job['id']}: ok={res['ok']} denials={len(res.get('denials') or [])}", flush=True)
        for _ in range(3):
            try: post(c, "/hosts/link/result", dict(res, job=job["id"])); break
            except Exception as e: print("result:", type(e).__name__, flush=True); time.sleep(3)


def install():
    if sys.platform != "darwin": sys.exit("install is for macOS; on Linux run `attention_host.py run` under systemd.")
    me = os.path.abspath(__file__)
    path = os.pathsep.join([os.path.dirname(claude_bin() or "/usr/local/bin/claude"), "/opt/homebrew/bin", "/usr/local/bin", "/usr/bin", "/bin"])
    plist = f"""<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
 <key>Label</key><string>{LABEL}</string>
 <key>ProgramArguments</key><array><string>{sys.executable}</string><string>{me}</string><string>run</string></array>
 <key>EnvironmentVariables</key><dict><key>PATH</key><string>{path}</string></dict>
 <key>RunAtLoad</key><true/><key>KeepAlive</key><true/>
 <key>StandardOutPath</key><string>{LOG}</string><key>StandardErrorPath</key><string>{LOG}</string>
</dict></plist>"""
    os.makedirs(os.path.dirname(PLIST), exist_ok=True)
    with open(PLIST, "w") as f: f.write(plist)
    subprocess.run(["launchctl", "bootout", f"gui/{os.getuid()}/{LABEL}"], capture_output=True)
    subprocess.run(["launchctl", "bootstrap", f"gui/{os.getuid()}", PLIST], check=True)
    print(f"Installed. It starts at login. Log: {LOG}")


def main(a):
    if not a or a[0] in ("-h", "--help"): print(__doc__); return
    if a[0] == "pair":
        if len(a) < 2: sys.exit("usage: pair <key> [--name Mac] [--server URL]")
        c = load(); c.update(key=a[1], name=a[a.index("--name") + 1] if "--name" in a else c.get("name", "Mac"),
                             server=a[a.index("--server") + 1] if "--server" in a else c.get("server", "https://api.attentionai.dev"))
        save(c); print(f"Paired as {c['name']}. Now run: {sys.argv[0]} install")
    elif a[0] == "run": run()
    elif a[0] == "install": install()
    elif a[0] == "uninstall":
        subprocess.run(["launchctl", "bootout", f"gui/{os.getuid()}/{LABEL}"], capture_output=True)
        if os.path.exists(PLIST): os.remove(PLIST)
        print("Uninstalled.")
    elif a[0] == "status":
        c = load(); print(json.dumps({"paired": bool(c.get("key")), "name": c.get("name"), "server": c.get("server"),
                                      "claude": claude_bin(), "launch_agent": os.path.exists(PLIST)}, indent=1))
    else: sys.exit("unknown command; see --help")


if __name__ == "__main__":
    main(sys.argv[1:])
