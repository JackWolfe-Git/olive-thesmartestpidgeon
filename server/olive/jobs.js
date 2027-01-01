// ---------- Marple's jobs: cards with buttons, and a word when one is finished ----------
// Part of the safety side of the app, so jobs can't change this file.
let jobs = [], working = false, polling, news = []; const told = new Set(JSON.parse(keep.get("told", "[]"))), drawn = {};
const mark = j => { told.add(j.id + j.state); keep.set("told", JSON.stringify([...told].slice(-60))); };
async function tapJob(j, what) {
  const r = await post("job", JSON.stringify({id: j.id, do: what})).then(r => r.json()).catch(() => null); if (!r) return show(said, "I can't reach the PC. Is it awake?");
  await checkJobs(); const now = jobs.find(x => x.id === j.id); if (now?.used && !now.problem) { show(said, "New version coming up..."); setTimeout(() => location.reload(), 900); }
}
function drawJob(j) {
  const look = [j.state, j.state === "working" && j.doing, j.problem].join(); if (drawn[j.id] === look) return; const first = !(j.id in drawn), over = j.state === "done" || j.state === "failed" || j.state === "binned"; drawn[j.id] = look;
  if (first && over && told.has(j.id + j.state)) return; if (first === false && !findWindow(j.id) && j.state === "working") return; // closed on purpose: stay quiet until it's finished
  const b = [], go = (label, what) => b.push({label, run: () => tapJob(j, what)});
  if (j.state === "working") go("stop", "stop");
  if (j.state === "ready") { b.push({label: "try it", run: () => openWindow({title: "Preview", preview: j.preview}, j.id + "-preview")}, {label: "see the exact lines", run: () => openWindow({title: "Exact lines", code: j.lines}, j.id + "-lines")}); go("use it", "use"); go("bin it", "bin"); }
  if (["done", "binned"].includes(j.state)) for (const x of ["-preview", "-lines"]) { const w = findWindow(j.id + x); if (w) closeWindow(w); }
  openWindow({title: j.title, text: [j.problem, j.state === "working" ? `Mabel Marple is ${j.doing}...` : j.text, j.tokens ? `(about ${j.tokens.toLocaleString("en-GB")} new Claude tokens)` : ""].filter(Boolean).join("\n"), links: true, buttons: b}, j.id, !first);
}
async function checkJobs() {
  clearTimeout(polling); try { const r = await post("jobs"); if (r.ok) jobs = (await r.json()).jobs; } catch {} working = jobs.some(j => j.state === "working");
  for (const j of jobs) { drawJob(j); if (["ready", "done", "failed"].includes(j.state) && !told.has(j.id + j.state)) { mark(j); if (j.say) news.push(j); } } polling = setTimeout(checkJobs, working ? 2000 : 20000);
}
async function marpleSpeaks(j) { // hops to the front, says one line, hops off
  mic?.close(); mic = null; const mine = ++take, gone = () => mine !== take, sound = post("voice", JSON.stringify({id: j.id})).then(r => r.json()).catch(() => null); busy = true; clearTimeout(calmDown); feel("neutral"); setState(MARPLE); since -= 1.2; menu({"stop": cutOff});
  await rest(still ? .3 : 1.1); const s = await sound; if (gone()) return; show(said, "Mabel Marple: " + j.say); chat.push(["Marple", j.text && !j.text.includes(j.say) ? j.say + "\n" + unmark(j.text) : unmark(j.text || j.say)]); await speak(j.say, !mute && audio && s?.sound ? decode(s.sound) : null, mine, "marple"); if (gone()) return; await rest(.6); if (gone()) return; busy = false; lastTouch = clock; setState("idle"); afterNews();
}
setInterval(() => { if (news.length && free()) marpleSpeaks(news.shift()); }, 700);
async function undoLast() { const r = await post("undo").then(r => r.json()).catch(() => null); show(said, r?.ok ? "Putting it back how it was..." : "There's nothing to undo."); if (r?.ok) setTimeout(() => location.reload(), 900); }
checkJobs();
