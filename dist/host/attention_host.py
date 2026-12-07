#!/usr/bin/env python3
"""attention-host: lets your Attention agent (Nano, Chat, Attention OS) do things on this computer.

It dials OUT to the Attention server and waits for jobs, so it works on any Wi-Fi with no open port. Each job is one
plain-language instruction.

Fast path: simple instructions ("open Keynote", "打开微信", "volume 30", "open budget.xlsx") are done here directly in
about a second, with no model.

Everything else runs in Claude Code (headless) in your home folder, with three tiers:
  - read (files, search):                       done on its own
  - reversible (write / edit / copy / move a file in your home folder, make a folder, open an app or file, a
    read-only AppleScript or an export to a new file): done on its own, with a backup, so "undo" puts it back
  - everything else (delete, send, a shell command we can't see the effect of, a website, a system file): NOT done;
    it comes back to you as an approval, and only on yes does the same session continue with exactly that allowed.

  attention_host.py pair <key> [--name Mac] [--server https://api.attentionai.dev]
  attention_host.py run          # foreground
  attention_host.py install      # start at login (macOS LaunchAgent) and now
  attention_host.py uninstall
  attention_host.py status
Standard library only. Needs the `claude` CLI (Claude Code), signed in.
"""
import json, os, platform, re, shlex, shutil, subprocess, sys, time, urllib.error, urllib.request

VERSION = 2
HOME = os.path.expanduser("~")
CONF = os.path.join(HOME, ".attention/host.json")
LABEL = "dev.attentionai.host"
PLIST = os.path.join(HOME, f"Library/LaunchAgents/{LABEL}.plist")
LOG = os.path.join(HOME, ".attention/host.log")
WORK = os.path.join(HOME, ".attention/host-work")
UNDO = os.path.join(HOME, ".attention/undo")
SAFE = ["Read", "Glob", "Grep", "WebSearch"]
JOB_TIMEOUT = 15 * 60
UNDO_KEEP = 7 * 86400
SYSTEM = ("You are acting on the user's own computer because they asked from their phone or Attention Nano; they are "
          "not looking at this screen. Do the task directly and quickly, without asking questions unless it's truly "
          "ambiguous. To use apps, prefer the `open` command and AppleScript (`osascript -e`). Prefer one simple "
          "command per step (no pipes or &&) and absolute paths. Save new files to the Desktop unless told otherwise. "
          "Keep the final answer short and plain (1-3 sentences, no markdown): what you did and where the result is. "
          "Never send messages or emails, buy, or delete anything unless the instruction says so explicitly.")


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
                                          "User-Agent": f"attention-host/{VERSION}"})
    with urllib.request.urlopen(req, timeout=timeout) as r: return json.loads(r.read() or b"{}")


def claude_bin():
    return shutil.which("claude") or next((p for p in (os.path.join(HOME, ".local/bin/claude"), "/opt/homebrew/bin/claude",
                                                       "/usr/local/bin/claude") if os.path.exists(p)), None)


def short(p):
    return "~" + p[len(HOME):] if p.startswith(HOME) else p


# ---------------------------------------------------------------- fast path: no model, about a second
ALIAS = {"微信": "WeChat", "备忘录": "Notes", "日历": "Calendar", "邮件": "Mail", "访达": "Finder", "终端": "Terminal",
         "音乐": "Music", "照片": "Photos", "提醒事项": "Reminders", "系统设置": "System Settings", "设置": "System Settings",
         "计算器": "Calculator", "地图": "Maps", "信息": "Messages", "浏览器": "Safari", "预览": "Preview",
         "通讯录": "Contacts", "播客": "Podcasts", "图书": "Books", "天气": "Weather", "时钟": "Clock",
         "chrome": "Google Chrome", "vscode": "Visual Studio Code", "vs code": "Visual Studio Code",
         "settings": "System Settings", "system preferences": "System Settings", "messages": "Messages"}
VAGUE = re.compile(r"\b(the|my|that|this|latest|last|newest|recent|yesterday|today)\b|最新|最近|那个|这个|昨天|今天|刚才", re.I)
COMPOUND = re.compile(r"\b(and|then|after)\b|然后|并且|之后|再|[,，;；]", re.I)
POLITE = re.compile(r"^(?:please\s+|pls\s+|can you\s+|could you\s+|请|帮我|麻烦|给我|你)+", re.I)
APP_DIRS = ["/Applications", "/System/Applications", "/System/Applications/Utilities", "/Applications/Utilities",
            os.path.join(HOME, "Applications")]


def _clean_q(s): return re.sub(r'["\\*]', "", s).strip()


def find_app(name):
    n = ALIAS.get(name.lower().strip(), ALIAS.get(name.strip(), name.strip()))
    for d in APP_DIRS:
        try:
            for f in os.listdir(d):
                if f.lower() == n.lower() + ".app": return os.path.join(d, f)
        except OSError: pass
    q = _clean_q(n)
    if len(q) < 2: return None
    try:
        out = subprocess.run(["mdfind", f'kMDItemContentType == "com.apple.application-bundle" && kMDItemDisplayName == "{q}"cd'],
                             capture_output=True, text=True, timeout=5).stdout.split("\n")
    except (OSError, subprocess.TimeoutExpired): return None
    apps = [p for p in out if p.endswith(".app") and "/Library/" not in p.replace(HOME + "/Library", "/Library/x")]
    return min(apps, key=len) if apps else None


def find_file(q):
    q = _clean_q(q)
    if len(q) < 3: return None
    try:
        out = subprocess.run(["mdfind", "-onlyin", HOME, f'kMDItemDisplayName == "*{q}*"cd'],
                             capture_output=True, text=True, timeout=6).stdout.split("\n")[:300]
    except (OSError, subprocess.TimeoutExpired): return None
    hits = [p for p in out if p and safe_path(p) and not p.endswith(".app") and os.path.isfile(p)]
    if not hits: return None
    return max(hits, key=lambda p: os.path.getmtime(p))


def fast(text):
    """-> {"ok", "result"} when the instruction is one simple thing we can do without a model, else None."""
    t = POLITE.sub("", (text or "").strip()).strip().rstrip(".。!！?？ ").strip()
    if not t or len(t) > 80 or COMPOUND.search(t): return None
    m = re.match(r"^(?:set\s+(?:the\s+)?volume\s+(?:to\s+)?|volume\s+|(?:把)?音量(?:调到|调成|设为|设成|调)?\s*)(\d{1,3})\s*%?$", t, re.I)
    if m:
        v = min(100, int(m.group(1)))
        subprocess.run(["osascript", "-e", f"set volume output volume {v}"], capture_output=True, timeout=5)
        return {"ok": True, "result": f"Volume set to {v}%."}
    if re.match(r"^(mute|静音)$", t, re.I):
        subprocess.run(["osascript", "-e", "set volume with output muted"], capture_output=True, timeout=5)
        return {"ok": True, "result": "Muted."}
    if re.match(r"^(unmute|取消静音)$", t, re.I):
        subprocess.run(["osascript", "-e", "set volume without output muted"], capture_output=True, timeout=5)
        return {"ok": True, "result": "Unmuted."}
    m = re.match(r"^(?:show|reveal|find)\s+(.+?)\s+in\s+finder$|^在访达(?:中|里)?(?:显示|找到?)\s*(.+)$", t, re.I)
    if m:
        q = (m.group(1) or m.group(2)).strip()
        if VAGUE.search(q): return None
        p = find_file(q)
        if not p: return None
        subprocess.run(["open", "-R", p], capture_output=True, timeout=10)
        return {"ok": True, "result": f"Showed {short(p)} in Finder."}
    m = re.match(r"^(?:open|launch|start|打开|启动|开一下|开)\s*(?:the\s+)?(.+?)(?:\s+app|\s*应用)?$", t, re.I)
    if not m: return None
    target = m.group(1).strip().strip('"“”\'')
    if not target or VAGUE.search(target): return None
    if " " not in target and re.match(r"^(https?://\S+|(?:www\.)?[\w-]+(?:\.[\w-]+)*\.[a-z]{2,}(?:/\S*)?)$", target, re.I):
        url = target if target.lower().startswith("http") else "https://" + target
        subprocess.run(["open", url], capture_output=True, timeout=10)
        return {"ok": True, "result": f"Opened {url}."}
    app = find_app(target)
    if app:
        r = subprocess.run(["open", "-a", app], capture_output=True, timeout=15)
        if r.returncode == 0: return {"ok": True, "result": f"Opened {os.path.basename(app)[:-4]}."}
    p = find_file(target)
    if p:
        subprocess.run(["open", p], capture_output=True, timeout=15)
        return {"ok": True, "result": f"Opened {short(p)}."}
    return None


# ---------------------------------------------------------------- risk tiers (a Claude Code PreToolUse hook)
SENSITIVE = [os.path.join(HOME, d) for d in ("Library", "Applications")]
READ_ONLY = {"ls", "cat", "head", "tail", "wc", "file", "stat", "mdls", "mdfind", "du", "df", "pwd", "date", "which",
             "sw_vers", "uname", "grep", "egrep", "sort", "uniq", "cut", "basename", "dirname", "echo", "tree", "shasum",
             "md5", "realpath", "whoami", "cal", "find"}
FIND_BAD = {"-delete", "-exec", "-execdir", "-ok", "-okdir", "-fprint", "-fprint0", "-fprintf", "-fls"}
RISKY_AS = re.compile(r"\b(send|delete|remove|erase|empty|trash|shell|keystroke|key\s+code|click|quit|close|save|make|"
                      r"reply|forward|post|purchase|buy|pay|password|move|duplicate|set|restart|shut|log\s*out|sleep|"
                      r"system\s+events|do\s+javascript|run\s+script|load\s+script|store\s+script)\b", re.I)


def safe_path(p):
    """A path in the home folder, outside Library and hidden folders: fine to write with a backup."""
    try: p = os.path.realpath(os.path.expanduser(p))
    except (OSError, ValueError): return False
    if not (p == HOME or p.startswith(HOME + os.sep)): return False
    if any(p == s or p.startswith(s + os.sep) for s in SENSITIVE): return False
    return not any(part.startswith(".") for part in p[len(HOME):].split(os.sep) if part)


def _abs(p, cwd):
    p = os.path.expanduser(p)
    return os.path.normpath(p if os.path.isabs(p) else os.path.join(cwd or HOME, p))


def _undo_dir(job): return os.path.join(UNDO, re.sub(r"[^\w-]", "", job or "nojob"))


def _backup(job, path):
    d = os.path.join(_undo_dir(job), "files"); os.makedirs(d, exist_ok=True)
    b = os.path.join(d, f"{int(time.time() * 1000)}_{os.path.basename(path)}")
    shutil.copy2(path, b)
    return b


def _ops(job):
    try:
        with open(os.path.join(_undo_dir(job), "ops.jsonl")) as f: return [json.loads(l) for l in f if l.strip()]
    except (OSError, ValueError): return []


def _record(job, ops):
    d = _undo_dir(job); os.makedirs(d, exist_ok=True)
    with open(os.path.join(d, "ops.jsonl"), "a") as f:
        for o in ops: f.write(json.dumps(o) + "\n")


def _file_write_ops(job, path, verb):
    if any(o.get("path") == path for o in _ops(job)): return [{"op": "note", "what": f"{verb} {short(path)}"}]
    if os.path.isdir(path): return None
    if os.path.exists(path): return [{"op": "restore", "path": path, "backup": _backup(job, path), "what": f"{verb} {short(path)}"}]
    return [{"op": "remove_new", "path": path, "what": f"created {short(path)}"}]


def _targets(srcs, dst):
    if os.path.isdir(dst) or len(srcs) > 1: return [(s, os.path.join(dst, os.path.basename(s.rstrip("/")))) for s in srcs]
    return [(srcs[0], dst)]


def classify(tool, inp, cwd, job):
    """-> (ops, what) when the call is read-only or reversible (we allow it and keep how to undo it), else None
    (Claude Code's normal permissions decide: anything not allowed comes back to the user as an approval)."""
    if tool in ("Write", "Edit", "MultiEdit", "NotebookEdit"):
        p = _abs(str(inp.get("file_path") or inp.get("notebook_path") or ""), cwd)
        if not safe_path(p): return None
        ops = _file_write_ops(job, p, "wrote" if tool == "Write" else "edited")
        return (ops, ops[-1]["what"]) if ops is not None else None
    if tool != "Bash": return None
    cmd = str(inp.get("command") or "").strip()
    if not cmd or "\n" in cmd: return None
    try: args = shlex.split(cmd)
    except ValueError: return None
    if not args: return None
    prog = os.path.basename(args[0])
    glob_ok = prog in READ_ONLY
    if re.search(r"[;&|<>`$]" if glob_ok else r"[;&|<>`$*?\[\]{}]", cmd): return None
    if prog in READ_ONLY:
        if prog == "find" and any(a in FIND_BAD for a in args): return None
        return [], None
    if prog == "open":
        if any(a in ("--new", "-n") for a in args) or any(a.startswith("--env") for a in args): return None
        return [], None
    if prog == "osascript":
        if len(args) < 3 or any(a != "-e" for a in args[1::2]): return None
        script = " ".join(args[2::2])
        if RISKY_AS.search(script): return None
        outs = [_abs(p, cwd) for p in re.findall(r'POSIX file\s+"([^"]+)"', script)]
        if re.search(r"\bexport\b", script, re.I):
            if not outs or any(not safe_path(o) or os.path.exists(o) for o in outs): return None
            return [{"op": "remove_new", "path": o, "what": f"exported {short(o)}"} for o in outs], f"exported {short(outs[0])}"
        return [], None
    flags = [a for a in args[1:] if a.startswith("-")]
    paths = [_abs(a, cwd) for a in args[1:] if not a.startswith("-")]
    if prog == "mkdir":
        if any(f not in ("-p",) for f in flags) or not paths or not all(safe_path(p) for p in paths): return None
        ops = []
        for p in paths:
            top = p
            while not os.path.exists(os.path.dirname(top)): top = os.path.dirname(top)
            if not os.path.exists(top): ops.append({"op": "remove_new", "path": top, "what": f"made folder {short(p)}"})
        return ops, (ops[0]["what"] if ops else None)
    if prog in ("mv", "cp"):
        if any(f not in ("-n", "-v", "-p", "-r", "-R", "-pR", "-Rp") for f in flags) or len(paths) < 2: return None
        if not all(safe_path(p) for p in paths): return None
        pairs = _targets(paths[:-1], paths[-1])
        ops = []
        for s, d in pairs:
            if not os.path.exists(s): return None
            if prog == "mv":
                if os.path.exists(d): return None              # would overwrite: ask
                ops.append({"op": "move_back", "path": d, "src": s, "what": f"moved {short(s)} → {short(d)}"})
            else:
                if os.path.isdir(d): return None
                if os.path.exists(d):
                    if os.path.isdir(s): return None
                    ops.append({"op": "restore", "path": d, "backup": _backup(job, d), "what": f"copied over {short(d)}"})
                else: ops.append({"op": "remove_new", "path": d, "what": f"copied {short(s)} → {short(d)}"})
        return ops, ops[0]["what"]
    return None


def hook_main():
    """Claude Code PreToolUse hook. Prints an allow decision for read-only / reversible calls, nothing otherwise.
    Never fails the tool call: any error just means 'no decision' (the user is asked)."""
    try:
        d = json.load(sys.stdin)
        job = os.environ.get("ATTN_JOB", "")
        r = classify(d.get("tool_name", ""), d.get("tool_input") or {}, d.get("cwd") or WORK, job)
        if r is None: return
        ops, what = r
        if ops: _record(job, ops)
        print(json.dumps({"hookSpecificOutput": {"hookEventName": "PreToolUse", "permissionDecision": "allow",
                                                 "permissionDecisionReason": what or "read-only"}}))
    except Exception:
        return


def _to_trash(p):
    t = os.path.join(HOME, ".Trash"); os.makedirs(t, exist_ok=True)
    dst = os.path.join(t, os.path.basename(p.rstrip("/")))
    if os.path.exists(dst):
        b, e = os.path.splitext(dst); dst = f"{b} {time.strftime('%H.%M.%S')}{e}"
    shutil.move(p, dst)


def run_undo(jid):
    """Put back what job `jid` changed, newest first. Removed new files go to the Trash, never deleted."""
    ops = [o for o in _ops(jid) if o.get("op") != "note"]
    if not ops: return {"ok": False, "result": "There's nothing to undo for that."}
    done, skipped = [], []
    for o in reversed(ops):
        p = o["path"]
        try:
            if o["op"] == "restore":
                shutil.copy2(o["backup"], p); done.append(f"restored {short(p)}")
            elif o["op"] == "remove_new":
                if os.path.exists(p): _to_trash(p); done.append(f"removed {short(p)} (in the Trash)")
            elif o["op"] == "move_back":
                if os.path.exists(p) and not os.path.exists(o["src"]): shutil.move(p, o["src"]); done.append(f"moved back {short(o['src'])}")
                else: skipped.append(short(p))
        except OSError: skipped.append(short(p))
    shutil.rmtree(_undo_dir(jid), ignore_errors=True)
    msg = ("Undone: " + "; ".join(done) + ".") if done else "Nothing needed undoing."
    if skipped: msg += " Couldn't undo: " + ", ".join(skipped) + "."
    return {"ok": True, "result": msg, "changes": [], "undoable": False}


def _gc_undo():
    try:
        for n in os.listdir(UNDO):
            p = os.path.join(UNDO, n)
            if time.time() - os.path.getmtime(p) > UNDO_KEEP: shutil.rmtree(p, ignore_errors=True)
    except OSError: pass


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


def _write_hook_settings():
    d = os.path.join(WORK, ".claude"); os.makedirs(d, exist_ok=True)
    cmd = f"{shlex.quote(sys.executable)} {shlex.quote(os.path.abspath(__file__))} hook"
    s = {"hooks": {"PreToolUse": [{"matcher": "*", "hooks": [{"type": "command", "command": cmd, "timeout": 20}]}]}}
    p = os.path.join(d, "settings.json")
    try:
        with open(p) as f:
            if json.load(f) == s: return
    except (OSError, ValueError): pass
    with open(p, "w") as f: json.dump(s, f, indent=1)


def run_job(job):
    if job.get("undo"): return run_undo(str(job["undo"]))
    if not job.get("session") and not job.get("no_fast"):
        try:
            r = fast(job.get("text", ""))
            if r: return dict(r, fast=True, changes=[], undoable=False)
        except Exception: pass
    exe = claude_bin()
    if not exe: return {"ok": False, "result": "Claude Code (the `claude` command) isn't installed on this computer."}
    allow = SAFE + [a for a in job.get("allow") or [] if isinstance(a, str)]
    # isolated from the user's own Claude Code setup: no personal allow-rules or hooks, no MCP servers, its own
    # project dir (whose only setting is our risk-tier hook); the home folder is reachable (--add-dir)
    cmd = [exe, "-p", job["text"], "--output-format", "json", "--append-system-prompt", SYSTEM,
           "--permission-mode", "default", "--setting-sources", "project", "--strict-mcp-config",
           "--add-dir", HOME, "--allowedTools", *allow]
    if job.get("session"): cmd += ["--resume", job["session"]]
    try:
        os.makedirs(WORK, exist_ok=True); _write_hook_settings()
        p = subprocess.run(cmd, cwd=WORK, capture_output=True, text=True, timeout=JOB_TIMEOUT, stdin=subprocess.DEVNULL,
                           env=dict(os.environ, ATTN_JOB=str(job.get("undo_key") or job["id"])))
        out = json.loads(p.stdout.strip().splitlines()[-1]) if p.stdout.strip() else {}
    except subprocess.TimeoutExpired:
        return {"ok": False, "result": "It took longer than 15 minutes and was stopped."}
    except (ValueError, IndexError):
        return {"ok": False, "result": "Claude Code returned something unexpected: " + (p.stderr or p.stdout)[-300:]}
    den, seen = [], set()
    for d in out.get("permission_denials") or []:
        r, what = rule_for(d)
        if r not in seen: seen.add(r); den.append({"rule": r, "what": what})
    ops = _ops(str(job.get("undo_key") or job["id"]))
    changes = list(dict.fromkeys(o["what"] for o in ops if o.get("what")))[:12]
    return {"ok": not out.get("is_error"), "result": str(out.get("result") or "")[:6000], "session": out.get("session_id", ""),
            "denials": den, "cost": out.get("total_cost_usd") or 0, "changes": changes,
            "undoable": any(o.get("op") != "note" for o in ops)}


def run():
    c = load()
    if not c.get("key"): sys.exit("Not paired. Run: attention_host.py pair <key>")
    info = {"name": c.get("name", "Mac"), "platform": f"{platform.system()} {platform.mac_ver()[0] or platform.release()}",
            "version": VERSION}
    print(f"attention-host v{VERSION}: {info['name']} connected to {c['server']}", flush=True)
    _gc_undo()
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
        t0 = time.time()
        print(f"job {job['id']}: {('undo ' + str(job['undo'])) if job.get('undo') else repr(job['text'][:80])}", flush=True)
        try: res = run_job(job)
        except Exception as e: res = {"ok": False, "result": f"attention-host error: {type(e).__name__}"}
        print(f"job {job['id']}: ok={res['ok']} fast={bool(res.get('fast'))} changes={len(res.get('changes') or [])} "
              f"denials={len(res.get('denials') or [])} {time.time() - t0:.1f}s", flush=True)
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
    if a[0] == "hook": hook_main(); return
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
        c = load(); print(json.dumps({"version": VERSION, "paired": bool(c.get("key")), "name": c.get("name"), "server": c.get("server"),
                                      "claude": claude_bin(), "launch_agent": os.path.exists(PLIST)}, indent=1))
    else: sys.exit("unknown command; see --help")


if __name__ == "__main__":
    main(sys.argv[1:])
