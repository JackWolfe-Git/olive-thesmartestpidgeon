"""Other AI providers Olive can hand small jobs to. Each takes words and gives words back: no files, no commands, no web.
Only the words passed in are sent, never the chat, notes or memory. Part of the safety side of the app.
To add a provider (a local model, say), write a function like opencode() and add it to PROVIDERS."""
import json, os, pathlib, subprocess, sys, tempfile
from devices import DATA

EXE = pathlib.Path.home() / ".opencode" / "bin" / "opencode.exe"
# Free, and listed by OpenCode (opencode.ai/docs/zen) as keeping no data and not training on it. Check there before changing it.
MODEL = "opencode/deepseek-v4.1-flash-free"
HOME = DATA / "opencode"; LIMIT = 5 * 60

def opencode(words, started=lambda p: None):
    """One answer from OpenCode. It gets its own settings, which refuse every tool, and an empty folder to sit in."""
    if not EXE.is_file(): raise RuntimeError("OpenCode isn't installed on the PC.")
    settings = HOME / "settings" / "opencode"; settings.mkdir(parents=True, exist_ok=True); desk = HOME / "desk"; desk.mkdir(exist_ok=True)
    (settings / "opencode.jsonc").write_text(json.dumps({"permissions": [{"action": "*", "resource": "*", "effect": "deny"}]}), "utf-8")
    env = {k: v for k, v in os.environ.items() if not k.upper().startswith(("CLAUDE", "ANTHROPIC", "OPENCODE"))} | {"XDG_CONFIG_HOME": str(HOME / "settings")}  # your usual OpenCode settings, skills and plugins stay out of it
    with tempfile.TemporaryFile("w+", encoding="utf-8", errors="replace") as out, tempfile.TemporaryFile("w+", encoding="utf-8", errors="replace") as err:
        p = subprocess.Popen([str(EXE), "run", "--standalone", "--format", "json", "--model", MODEL, "--title", "Olive job", words], stdin=subprocess.DEVNULL, stdout=out, stderr=err, env=env, cwd=desk, creationflags=subprocess.CREATE_NO_WINDOW); started(p)
        try: p.wait(LIMIT)
        except subprocess.TimeoutExpired: raise RuntimeError("OpenCode took too long, so I stopped it.")
        finally:
            if p.poll() is None: subprocess.run(["taskkill", "/PID", str(p.pid), "/T", "/F"], capture_output=True, creationflags=subprocess.CREATE_NO_WINDOW)
        out.seek(0); err.seek(0); raw, wrong = out.read(), err.read()
    said, trouble = read(raw)
    if not said and "provider.quota" in trouble: raise RuntimeError("OpenCode's free limit is used up for now. Nothing was spent. Try again later.")
    if not said: raise RuntimeError("OpenCode gave no answer. " + (trouble or wrong.strip())[-250:])
    return said

def read(raw):
    """The answer, and any error, from OpenCode's line-by-line output."""
    said, trouble = [], ""
    for line in raw.splitlines():
        try: e = json.loads(line)
        except ValueError: continue
        if not isinstance(e, dict): continue
        if e.get("type") == "text": said.append(str((e.get("part") or e.get("data") or e).get("text") or ""))
        elif "error" in str(e.get("type")): trouble = json.dumps(e)[:300]
    return "\n".join(x for x in said if x).strip(), trouble

# what each helper is and can do. "ask" gives an answer while you wait; Muse has none, because it collects its tasks itself (jobs.py)
# "notice" is the section of notices.md that has to be accepted before anything is sent
PROVIDERS = {"opencode": {"name": "OpenCode", "model": "DeepSeek V4.1 Flash, free", "can": "Drafts, ideas and second opinions. No files, web or memory.", "notice": "opencode", "ask": opencode},
             "sonnet": {"name": "Sonnet", "model": "Claude Sonnet, on your Claude plan", "can": "A second opinion from Claude, without your chat or files.", "notice": "claude", "ask": None},
             "muse": {"name": "Muse", "model": "Meta's Muse", "can": "Answers when it next checks in, so it can take a while. Has the web on its own side.", "notice": "muse", "ask": None}}

if __name__ == "__main__":  # a quick trial: python providers.py "your words"
    sys.stdout.reconfigure(encoding="utf-8")
    try: print(opencode(" ".join(sys.argv[1:])))
    except RuntimeError as e: print("FAILED:", e)
