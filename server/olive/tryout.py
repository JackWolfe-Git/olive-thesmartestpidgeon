"""Tries a finished page the way the owner would: at phone size, in a real browser, tapping the buttons.
Nothing it does reaches Claude, the microphone or the real Olive. Part of the safety side of the app."""
import html, json, pathlib, re, subprocess, tempfile
from concurrent.futures import ThreadPoolExecutor
from settings import BROWSER as CHROME
QUIET = {"creationflags": subprocess.CREATE_NO_WINDOW}
PRETEND = """<script>try { localStorage.clear(); } catch {} window.fetch = async (p, o) => { p = String(p); const R = x => new Response(JSON.stringify(x)); if (p === "health") return new Response("ok");
if (p === "ask") return new Response(JSON.stringify({say: "Testing, one two three.", mood: "happy", sound: ""}) + "\\n" + JSON.stringify({done: {replies: 1, tokens: 10}}) + "\\n");
return R({chat: {history: [["Them", "Hello Olive, are you there?"], ["You (Olive)", "I am. What are we doing today?"]], replies: 1, tokens: 10}, jobs: {jobs: []}, code: {request: null, asking: [], notice: ""}, goals: {list: "# Where things stand\\n\\n## Goals they've stated\\n- G1 A test goal [1]: MET. It works.\\n- G2 Another: NOT MET.\\n\\n## Open\\n- One thing [2].", guide: "# Guide\\n\\n## Step 1\\n- Turn it on."}, memory: {count: 1, saving: true, notes: "", found: []}, devices: {allowed: {}, refused: {}, me: ""}}[p] || {ok: true}); };</script>"""
WALK = """<script>(async () => { const bad = [], wait = s => new Promise(r => setTimeout(r, s * 1000)), name = b => (b.textContent.trim() || b.getAttribute("aria-label") || b.id || "a button").slice(0, 40);
const scene = location.hash.slice(1), tap = n => { const b = [...document.querySelectorAll("nav button")].find(b => b.textContent.trim() === n); if (!b) { bad.push(`the "${n}" button is missing`); return false; } b.click(); return true; };
const look = where => { for (const b of document.querySelectorAll("nav button, #callbar button, #type button, #type input, .win header .icon, .win footer button, #menu button")) { const r = b.getBoundingClientRect(); if (!r.width || b.closest(".away, [hidden]")) continue; const x = r.left + r.width / 2, y = r.top + r.height / 2, box = b.closest("nav, #menu .all")?.getBoundingClientRect(); if (box && (y > box.bottom || y < box.top)) continue;
  if (x < 0 || x > innerWidth || y < 0 || y > innerHeight) { bad.push(`${where}: "${name(b)}" is off the screen`); continue; } const top = document.elementFromPoint(x, y); if (top && !b.contains(top) && !top.closest(".win") && !(top.closest("#menu") && !b.closest("#menu"))) bad.push(`${where}: "${name(b)}" is covered by something`); } };
try { await wait(1.5); look("first screen"); const box = document.querySelector("#type input");
  if (!scene || scene === "chat") { box.value = "This is a test message"; document.querySelector("#type").requestSubmit(); await wait(7); const t = document.querySelector(".thread")?.textContent || ""; if (!t.includes("This is a test message")) bad.push("a typed message doesn't show in the chat"); if (!t.includes("Testing, one two three")) bad.push("a reply doesn't show in the chat"); look("after a reply"); }
  if (!scene || scene === "small") { document.querySelector("#grow")?.click(); await wait(1); look("small pigeon view"); }
  if (!scene || scene === "menu") { document.querySelector("#extras")?.click(); await wait(.4); look("menu"); const list = document.querySelector("#menu .all"); if (!list) bad.push("the menu doesn't open"); else if (!scene) { list.scrollTop = list.scrollHeight; await wait(.2); look("the end of the menu"); document.querySelector("#extras").click(); await wait(.2); if (document.querySelector("#menu")) bad.push("the menu doesn't close"); } }
  if (!scene || scene === "window") { openWindow({title: "A test card", text: "Some words to read.", buttons: [{label: "a button", run() {}}]}, "tryout"); await wait(1); look("a card"); if (!document.querySelector(".win")) bad.push("cards don't open"); }
} catch (e) { bad.push("it broke while being used: " + e.message); } document.documentElement.dataset.tryout = JSON.stringify([...new Set(bad)].slice(0, 8)); })();</script>"""
def ready(page, folder):
    t = pathlib.Path(page).read_text("utf-8"); i = t.index("<script"); j = t.rindex("</body>"); f = pathlib.Path(folder) / "tryout.html"; f.write_text(t[:i] + PRETEND + t[i:j] + WALK + t[j:], "utf-8"); return f
def chrome(folder, n, url, *a):
    return subprocess.run([CHROME, "--headless=new", "--enable-unsafe-swiftshader", "--no-first-run", "--mute-audio", "--hide-scrollbars", f"--user-data-dir={pathlib.Path(folder) / ('chrome' + str(n))}", "--window-size=500,844", "--virtual-time-budget=16000", *a, url], capture_output=True, text=True, encoding="utf-8", errors="replace", timeout=60, **QUIET).stdout
def walk(page):
    """What goes wrong when it's used, in words. Empty if it all works."""
    with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as t:
        try: out = chrome(t, 0, ready(page, t).as_uri(), "--dump-dom")
        except (OSError, subprocess.TimeoutExpired): return ["it never finished loading"]
        top = out[out.find("<html"):][:3000].split(">")[0]; m = re.search(r'data-tryout="([^"]*)"', top); broken = re.search(r'data-broken="([^"]*)"', top)
        return ([html.unescape(broken[1])] if broken else []) + (json.loads(html.unescape(m[1])) if m else ["it stopped before the try-out finished"])
def new_faults(page, before):
    """Only what this change broke, not what was already wrong."""
    with ThreadPoolExecutor(2) as pool: a, b = pool.map(walk, (page, before))
    return "; ".join(x for x in a if x not in b)
def pictures(page, folder):
    """The app as it looks in use, for Mabel to check her work against."""
    folder = pathlib.Path(folder); folder.mkdir(exist_ok=True)
    with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as t:
        f = ready(page, t).as_uri()
        with ThreadPoolExecutor(2) as pool: list(pool.map(lambda n: chrome(t, n, f"{f}#{n}", f"--screenshot={folder / (n + '.png')}"), ("chat", "menu", "small")))
    return [p.name for p in sorted(folder.glob("*.png"))]
