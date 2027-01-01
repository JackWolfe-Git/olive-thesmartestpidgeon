"""One check of the whole app, used the way its owner uses it: python olive/check.py (add --claude to spend a few tokens on one real answer, or --page FILE to check a page before it goes live).
The server, page, hearing, voice, jobs and storage are the real ones, in a throwaway folder on their own port, so the live Olive isn't touched.
The microphone is Chrome's own test microphone, playing a spoken line. Only the thinking is pretend.
For a new feature, add a step to STEPS. Don't write a separate test, a pretend server or a pretend microphone."""
import io, json, os, pathlib, shutil, subprocess, sys, tempfile, threading, time, base64, wave
T = pathlib.Path(tempfile.mkdtemp(prefix="olive-check-")); os.environ["OLIVE_DATA"] = str(T / "data")
import devices, jobs, server as s, tryout
PORT, LINE = 8078, "Good morning Olive. What are we building today?"
STEPS = """
  await step("first use asks about the risks", () => has("#welcome")); press("I've read", "#welcome"); await step("accepting them lets you in", () => !has("#welcome"));
  type("This is a typed message"); await step("a typed message is answered", () => chat().includes("You said: This is a typed message"));
  await step("she's ready for you again", () => button("talk to Olive", "nav")); press("talk to Olive", "nav"); await step("your words show while you talk", () => /morning/i.test(document.body.innerText), 25); await rest(4);
  await step("I'm done is there", () => seen("#done")); fits("in a call"); $("#done").click(); await step("speech is heard and answered", () => /You said: .*building today/i.test(chat()), 40); await step("the call carries on", () => inCall);
  $("#hang").click(); await step("hang up ends the call", () => !inCall);
  await step("the bottom buttons are the three", () => [...document.querySelectorAll("#quick button")].map(b => b.textContent).join() === "check in,last request,repeat that");
  $("#extras").click(); await step("the menu opens", () => has("#menu")); fits("menu");
  await step("the menu is one column, about half the screen", () => { const m = $("#menu").getBoundingClientRect(), bs = [...document.querySelectorAll("#menu .grid button")]; return m.width <= innerWidth * .55 && new Set(bs.map(b => Math.round(b.getBoundingClientRect().left))).size === 1; });
  await step("restart Olive shows without scrolling", () => button("restart Olive", "#menu .all").getBoundingClientRect().bottom <= $("#menu .all").getBoundingClientRect().bottom + 1);
  await step("the chat is beside the menu, not under it", () => [...document.querySelectorAll(".msg")].every(m => m.getBoundingClientRect().right <= $("#menu").getBoundingClientRect().left + 1));
  press("+ add a button", "#menu"); await step("a box to make a button opens", () => has(".compose textarea")); $(".compose input").value = "my prompt"; $(".compose textarea").value = "Say my prompt"; press("save", ".compose");
  await step("your button is kept", () => myButtons.some(b => b.name === "my prompt")); buttonBox(0); await step("it can be edited or removed", () => button("remove it", ".compose")); press("remove it", ".compose"); press("tap again", ".compose"); await step("removing works", () => !myButtons.length);
  if (has("#menu")) $("#extras").click(); await step("the menu shuts", () => !has("#menu"));
  await call("notices", {agree: ["opencode", "muse"]}); await call("flock", {words: "Which is it?", to: ["opencode", "sonnet", "muse"]}); checkJobs(); await step("helpers are compared, and Muse is still waiting", () => /They differ/.test(chat()) && jobs.some(j => j.kind === "muse" && /waiting for Muse/.test(j.doing)), 20); await step("Muse's bird is out after being asked", () => phoneFlock().some(b => b.id === "muse" && b.art === "muse") && FLOCK.muse);
"""
WALK = """<script>addEventListener("load", async () => { const bad = [], done = [], wait = s => new Promise(r => setTimeout(r, s * 1000)), has = q => document.querySelector(q), seen = q => has(q) && !has(q).hidden && has(q).getBoundingClientRect().width > 0, chat = () => has(".thread")?.textContent || "";
const button = (t, q) => [...(has(q)?.querySelectorAll("button") || [])].find(b => b.textContent.trim().startsWith(t)), press = (t, q) => { const b = button(t, q); if (!b) throw Error(`no "${t}" button`); b.click(); }, type = t => { has("#type input").value = t; has("#type").requestSubmit(); };
const step = async (name, ok, most = 12) => { const t = Date.now(); while (Date.now() - t < most * 1000) { try { if (ok()) { done.push(name); return; } } catch {} await wait(.2); } throw Error(name); };
const fits = where => { for (const b of document.querySelectorAll("nav button, #callbar button, #type button, #menu .now button")) { const r = b.getBoundingClientRect(); if (r.width && (r.left < -1 || r.right > innerWidth + 1 || r.bottom > innerHeight + 1)) bad.push(`${where}: "${b.textContent || b.id}" is off the screen`); } };
try { await wait(1); %s } catch (e) { bad.push("stopped at: " + e.message + ". On screen: " + document.body.innerText.slice(0, 500)); }
if (document.documentElement.dataset.broken) bad.push("script fault: " + document.documentElement.dataset.broken); fetch("check-result", {method: "POST", headers: {"X-Olive": "1"}, body: JSON.stringify({done, bad})}); });</script>"""
PAGE = pathlib.Path(sys.argv[sys.argv.index("--page") + 1]) if "--page" in sys.argv else s.HERE / "olive.html"; got, came = {}, threading.Event()
class Handler(s.Handler):
    def do_GET(self):
        if self.path != "/": return super().do_GET()
        t = PAGE.read_text("utf-8"); i = t.rindex("</body>"); self.reply(200, (t[:i] + WALK.replace("%s", STEPS) + t[i:]).encode(), "text/html; charset=utf-8")
    def do_POST(self):
        if self.path != "/check-result": return super().do_POST()
        got.update(json.loads(self.rfile.read(int(self.headers["Content-Length"])))); self.reply(200, {}); came.set()
class Server(s.ThreadingHTTPServer):
    daemon_threads = True
    def handle_error(self, *a): isinstance(sys.exc_info()[1], ConnectionError) or super().handle_error(*a)  # the browser closing is normal
def thinking(text, *a, **k): s.brain.history.append(("Them", text)); yield "text", f"[happy] You said: {text}"; yield "done", {"replies": 1, "tokens": 0}; s.brain.history.append(("You (Olive)", f"You said: {text}"))
def main():
    began = time.time(); devices.HERE.add(f"127.0.0.1:{PORT}"); jobs.DRAFTS = T / "drafts"; s.jobs.file, s.jobs.checked, s.jobs.all = jobs.DRAFTS / "jobs.json", jobs.DRAFTS / "muse.txt", []
    real = s.brain.ask; s.brain.ask, s.brain.start = thinking, lambda *a: None; s.jobs.tell = s.mabel_said
    jobs.providers.PROVIDERS["opencode"]["ask"] = lambda w, st: "It's the first."; jobs.providers.PROVIDERS["sonnet"]["ask"] = lambda w, st: "It's the second."; jobs.ask_sonnet = lambda w, st: "They differ: first or second.\nSAY: They differ."
    with wave.open(io.BytesIO(base64.b64decode(s.voice.say(LINE)))) as w: rate, sound = w.getframerate(), w.readframes(w.getnframes())
    with wave.open(str(T / "mic.wav"), "wb") as w: w.setnchannels(1); w.setsampwidth(2); w.setframerate(rate); w.writeframes(b"\0\0" * rate * 2 + sound + b"\0\0" * rate * 30)  # quiet, the line, then quiet
    s.ears.warm(); s.live.warm(); srv = Server(("127.0.0.1", PORT), Handler); threading.Thread(target=srv.serve_forever, daemon=True).start()
    browser = subprocess.Popen([tryout.CHROME, "--headless=new", "--enable-unsafe-swiftshader", "--no-first-run", "--mute-audio", "--autoplay-policy=no-user-gesture-required", "--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream", f"--use-file-for-fake-audio-capture={T / 'mic.wav'}%noloop", f"--user-data-dir={T / 'chrome'}", "--window-size=500,844", f"http://127.0.0.1:{PORT}/"], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, **tryout.QUIET)
    try:
        if not came.wait(110): got.update(done=[], bad=["the page never reported back"])
    finally: browser.kill(); browser.wait(10); srv.shutdown()
    if "--claude" in sys.argv:
        import types; s.brain.start = types.MethodType(s.Brain.start, s.brain); said = "".join(x for k, x in real("Say hello in three words.", "quick") if k in ("text", "problem")); s.brain.stop(); print("real Claude:", said[:200]); got["bad"] += [] if said else ["Claude gave no answer"]
    print("\n".join(["ok   " + x for x in got["done"]] + ["FAIL " + x for x in got["bad"]])); print(f"{'FAILED' if got['bad'] else 'All good'} in {time.time() - began:.0f} s"); return 1 if got["bad"] else 0
if __name__ == "__main__":
    try: code = main()
    finally: sys.stdout.flush(); shutil.rmtree(T, ignore_errors=True)
    os._exit(code)