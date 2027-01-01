"""What each model's risks are, and whether the owner has accepted them. Part of the safety side of the app.
The words are in notices.md. Each company's section has to be accepted once before anything is sent to it, and again if its wording changes."""
import hashlib, json, os, pathlib, re, threading, time
from settings import DATA

FILE, SAID = pathlib.Path(__file__).parent / "notices.md", DATA / "agreed.json"; LOCK = threading.Lock()
KEYS = {"Before you start": "start", "Claude, by Anthropic": "claude", "OpenCode's free models": "opencode", "Muse, by Meta": "muse"}
FIRST = ("start", "claude")  # needed before Olive can be used at all

def parts():
    top, *rest = re.split(r"^## ", FILE.read_text("utf-8-sig").replace("\r\n", "\n"), flags=re.M); out = [{"key": "", "title": "", "text": top.partition("\n")[2].strip()}]
    for p in rest: title, _, text = p.partition("\n"); out.append({"key": KEYS.get(title.strip(), ""), "title": title.strip(), "text": text.strip()})
    return out
def _mark(text): return hashlib.sha256(" ".join(text.split()).encode()).hexdigest()[:16]
def _said():
    try: o = json.loads(SAID.read_text("utf-8")); return o if isinstance(o, dict) else {}
    except (OSError, ValueError): return {}
def missing(*keys):
    """Which of these haven't been accepted as they're worded now."""
    now, said = {p["key"]: _mark(p["text"]) for p in parts() if p["key"]}, _said(); return [k for k in keys if k not in now or (said.get(k) or {}).get("words") != now[k]]
def agreed(*keys): return not missing(*keys)
def agree(keys, who=""):
    now = {p["key"]: _mark(p["text"]) for p in parts() if p["key"]}
    with LOCK:
        said = _said() | {k: {"words": now[k], "at": time.time(), "device": who} for k in keys if k in now}; new = SAID.with_suffix(".new"); new.write_text(json.dumps(said, indent=1), "utf-8"); os.replace(new, SAID)
def show(): return {"parts": [p | {"agreed": agreed(p["key"]) if p["key"] else None} for p in parts()], "needs": missing(*FIRST)}
