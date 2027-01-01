"""What's different on each computer: where things are, and the few choices in settings.json.
Part of the safety side of the app."""
import json, os, pathlib, shutil

DATA = pathlib.Path(os.environ.get("OLIVE_DATA") or pathlib.Path(os.environ["LOCALAPPDATA"]) / "OliveApp"); DATA.mkdir(parents=True, exist_ok=True)
SETTINGS = {"name": "", "project": "", "port": 8020, "read_claude_code_chats": False}
try: SETTINGS |= json.loads((DATA / "settings.json").read_text("utf-8-sig"))
except (OSError, ValueError): pass
PORT = int(os.environ.get("OLIVE_PORT") or SETTINGS["port"]); NAME = str(SETTINGS["name"]).strip()[:60]
PROJECT = pathlib.Path(SETTINGS["project"]) if SETTINGS["project"] and pathlib.Path(SETTINGS["project"]).is_dir() else None  # a folder Claude Code may also work in
CLAUDE = shutil.which("claude.exe") or os.path.expanduser(r"~\.local\bin\claude.exe")
_homes = [os.environ.get(k) for k in ("ProgramFiles", "ProgramFiles(x86)", "LOCALAPPDATA")]
BROWSER = next((str(p) for tail in (r"Google\Chrome\Application\chrome.exe", r"Microsoft\Edge\Application\msedge.exe") for h in _homes if h and (p := pathlib.Path(h) / tail).is_file()), "chrome.exe")
# Claude Code runs exactly as Anthropic ships it, with whatever sign-in or API key its owner has set up. Only the marks of a session it was started from are left out.
ENV = {k: v for k, v in os.environ.items() if not (k.upper().startswith("CLAUDE") and not k.upper().startswith(("CLAUDE_CODE_USE_", "CLAUDE_CONFIG_DIR", "CLAUDE_CODE_OAUTH_TOKEN")))} | {"GIT_TERMINAL_PROMPT": "0"}
