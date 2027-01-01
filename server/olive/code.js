// ---------- attachments, Claude Code and devices ----------
// Part of the safety side of the app, so Marple's jobs can't change this file.
const call = async (path, body, headers = {}) => { // says what went wrong, in words
  let r; try { r = await fetch(path, {method: "POST", headers: {"X-Olive": "1", ...headers}, body: body instanceof Blob ? body : JSON.stringify(body ?? {})}); } catch { throw Error("I can't reach the PC. Is it awake, and is Olive running?"); }
  const o = await r.json().catch(() => null); if (!r.ok || o?.problem) throw Error(o?.problem || `The PC turned it down (error ${r.status}).`); return o;
};
const btn = (label, run, cls) => { const b = el("button", cls, label); b.type = "button"; b.onclick = () => { lastTouch = clock; run(b); }; return b; };

// ---------- the attach button and its previews ----------
let files = []; const tray = el("div"), chooser = el("input"), attachButton = btn("+", () => chooser.click());
tray.id = "tray"; tray.hidden = true; form.before(tray); attachButton.id = "attach"; attachButton.setAttribute("aria-label", "attach a file"); form.prepend(attachButton); chooser.type = "file"; chooser.multiple = true; chooser.hidden = true; chooser.setAttribute("aria-label", "files to attach"); document.body.append(chooser);
chooser.onchange = () => { addFiles([...chooser.files]); chooser.value = ""; };
addEventListener("paste", e => { const list = [...(e.clipboardData?.files || [])]; if (list.length) { e.preventDefault(); addFiles(list); } });
async function smaller(f) { // big photos are shrunk on the phone, so they send quickly
  if (!/^image\//.test(f.type) || f.type === "image/gif") return f; let b; try { b = await createImageBitmap(f); } catch { return f; }
  const k = Math.min(1, 2400 / Math.max(b.width, b.height)); if (k === 1 && f.size < 3.5e6) return f;
  const c = document.createElement("canvas"); c.width = Math.round(b.width * k); c.height = Math.round(b.height * k); c.getContext("2d").drawImage(b, 0, 0, c.width, c.height); const out = await new Promise(r => c.toBlob(r, "image/jpeg", .88)); return out ? new File([out], f.name.replace(/\.\w+$/, "") + ".jpg", {type: "image/jpeg"}) : f;
}
function addFiles(list) {
  const space = 5 - files.length; if (list.length > space) show(said, "Five files is the most I can take at once, so I've left some out.");
  for (const raw of list.slice(0, Math.max(0, space))) { const f = {name: raw.name || "screenshot.png", raw, url: /^image\//.test(raw.type) ? URL.createObjectURL(raw) : null}; files.push(f); upload(f); } drawTray();
}
function upload(f) { f.id = null; f.why = ""; f.going = (async () => { try { if (f.raw.size > 25e6) throw Error(`${f.name} is too big. The most I can take is 25 MB.`); const o = await call("attach", await smaller(f.raw), {"X-Name": encodeURIComponent(f.name)}); f.id = o.id; } catch (e) { f.why = e.message; } drawTray(); })(); drawTray(); }
const dropFile = f => { files = files.filter(x => x !== f); drawTray(); };
function thumb(f, remove) {
  const t = el("div", "thumb" + (f.why ? " bad" : "")); if (f.url) { const i = el("img"); i.src = f.url; i.alt = f.name; t.append(i); } else t.append(el("div", "file", (f.name.match(/\.(\w{1,5})$/)?.[1] || "file").toUpperCase()));
  t.append(el("span", "", f.why ? "didn't send" : f.id ? f.name : "sending...")); t.append(icon("×", "remove " + f.name, () => remove(f))); return t;
}
function drawTray() {
  const bad = files.filter(f => f.why); tray.hidden = !files.length; tray.replaceChildren(...files.map(f => thumb(f, dropFile)));
  if (bad.length) { tray.append(el("p", "why", bad[0].why)); tray.append(btn("send again", () => bad.forEach(upload))); } else if (files.length) tray.append(btn("send without words", () => { letGo(); ask("Have a look at this."); }));
  attachButton.textContent = files.length ? `+${files.length}` : "+"; dispatchEvent(new Event("tray"));
}
async function readyFiles() { // waits for anything still going up; stops if one failed
  await Promise.all(files.map(f => f.going)); const bad = files.find(f => f.why); if (bad) throw Error(bad.why + " Send it again or remove it, then try once more."); return files.slice();
}
const giveBack = list => { files = [...list.filter(f => !files.includes(f)), ...files].slice(0, 5); drawTray(); };
function notSent(why, text, list) { // nothing is lost when something fails
  if (list?.length) giveBack(list); openWindow({title: "That didn't send", text: `${why}\nYou said: ${text}`, buttons: [{label: "send it again", run: () => { closeWindow(findWindow("notsent")); ask(text); }}, {label: "leave it", run: () => closeWindow(findWindow("notsent"))}]}, "notsent").classList.add("tall");
}

// ---------- the card you check before anything goes to Claude Code ----------
let composing = null, strong = keep.get("strong", "no") === "yes", last = null, notice = "", codeTimer, devicesAsking = []; const shown = {}, WHERE = {pigeon: "Olive's app", project: "your project"};
const codeOpen = () => files.length > 0 || !!(composing && composing.isConnected);
function compose({folder = "pigeon", text = "", files: extra = [], warn = ""} = {}) {
  if (composing?.isConnected) { const old = composing.querySelector("textarea").value.trim(); if (old && old !== text) text = text ? old + "\n\n" + text : old; composing.remove(); }
  const box = el("div", "compose"), words = el("textarea"), where = el("div", "pick"), power = el("div", "pick"), list = el("div", "thumbs"), why = el("p", "why"); words.value = text; words.rows = 5; words.setAttribute("aria-label", "words for Claude Code"); words.placeholder = "What should Claude Code do?"; why.setAttribute("role", "alert"); why.textContent = warn; let place = folder;
  const pick = (row, all, now, set) => row.replaceChildren(...Object.entries(all).map(([k, name]) => { const b = btn(name, () => { set(k); pick(row, all, k, set); }); b.setAttribute("aria-pressed", k === now); return b; })); pick(where, WHERE, place, k => { place = k; }); pick(power, {no: "normal", yes: "stronger, uses more"}, strong ? "yes" : "no", k => { strong = k === "yes"; keep.set("strong", k); });
  const look = () => list.replaceChildren(...extra.map(f => thumb(f, x => { extra = extra.filter(y => y !== x); look(); })), ...files.map(f => thumb(f, dropFile))); addEventListener("tray", look); look();
  const send = edits => async b => { why.textContent = ""; const label = b.textContent; b.disabled = true; b.textContent = "sending..."; try { const mine = await readyFiles(); await call("code-send", {words: words.value, folder: place, strong, edits, files: [...extra, ...mine].map(f => f.id)}); files = files.filter(f => !mine.includes(f)); removeEventListener("tray", look); closeWindow(w); composing = null; drawTray(); checkCode(); } catch (e) { why.textContent = e.message; b.disabled = false; b.textContent = label; } }, go = btn("send, and let it make the changes", send(true), "go"), careful = btn("send, but ask me each time", send(false));
  box.append(words, list, el("p", "", "Work on:"), where, power, el("p", "", "Your recent chat goes with it, so Claude Code knows what you mean. The big button also says yes to editing files for this request. Running commands, publishing and Olive's safety files still ask you."), ...(last && ["working", "asking"].includes(last.state) ? [el("p", "", "Claude Code is busy, so this will join the queue and start by itself.")] : []), why, go, careful, btn("attach a file", () => chooser.click()), btn("not now", () => { removeEventListener("tray", look); closeWindow(w); composing = null; }));
  const w = composing = openWindow({title: "Check, then send", node: box}, "compose" + Date.now()); w.classList.add("tall"); return w;
}

// ---------- progress, replies and approvals ----------
const unmark = s => (s || "").replace(/\*\*|`|^#+ /gm, "").replace(/^- /gm, "• "); // cards show plain text
const doCode = async (r, what, more = {}) => { try { await call("code-do", {id: r.id, do: what, ...more}); } catch (e) { openWindow({title: "That didn't go through", text: e.message}, "codefail" + Date.now()); } checkCode(); };
function drawRequest(r) {
  const look = [r.id, r.state, r.log.length, r.doing, r.problem, r.restart, r.undo].join(), key = "code" + r.id, before = shown[r.id]; if (before?.look === look) return; const news = before?.state !== r.state; shown[r.id] = {look, state: r.state};
  if (before && !news && !findWindow(key)) return; // closed on purpose: stay quiet until something happens
  if (!before && !["working", "asking"].includes(r.state) && told.has(r.id + r.state)) return;
  const b = [], live = r.state === "working" || r.state === "asking"; if (r.state === "asking") b.push({label: "see what it's asking", run: () => drawAsk(r, true)}); if (live) b.push({label: "stop", run: () => doCode(r, "stop")});
  if (!live) { if (r.restart) b.push({label: "restart Olive", run: restart}); if (r.reply) b.push({label: "read it to me", run: () => replay("Claude", r.reply)}); b.push({label: "reply", run: () => compose({folder: r.folder})}); if (r.state === "failed") b.push({label: "send it again", run: () => compose({folder: r.folder, text: r.words})}); if (r.undo) b.push({label: "undo these changes", run: () => openWindow({title: "Undo?", text: "This puts Olive's files back as they were before this request, including any change made since.", buttons: [{label: "yes, undo", run: () => { closeWindow(findWindow("undo" + r.id)); doCode(r, "undo"); }}]}, "undo" + r.id).classList.add("tall")}); }
  const lines = live ? ["You asked: " + r.words.slice(0, 160) + (r.words.length > 160 ? "..." : ""), ...r.log.slice(-6).map(unmark), r.state === "asking" ? "Waiting for you." : `Now: ${r.doing}...`] : [r.problem, unmark(r.reply) || (r.state === "done" ? "" : r.log.filter(x => !x.startsWith("·")).at(-1)), r.restart ? "Olive needs a restart to use the new version." : "", r.tokens ? `(about ${r.tokens.toLocaleString("en-GB")} new Claude tokens)` : ""];
  openWindow({title: "Claude Code" + ({asking: ": needs you", failed: ": problem", stopped: ": stopped", done: ": finished"}[r.state] || ""), text: lines.filter(Boolean).join("\n"), links: true, buttons: b}, key, !news || r.state === "asking"); findWindow(key)?.classList.add("tall"); const body = findWindow(key)?.querySelector(".body"); if (body) body.scrollTop = live ? body.scrollHeight : 0;
}
function drawAsk(r, again) {
  const a = r.ask, key = "ask" + a?.n, pile = r.together || []; if (!a) { const m = findWindow("many"); if (m) closeWindow(m); } if (a && shown[key] && pile.length > (shown[key].pile || 1) && findWindow(key)) again = true; for (const w of opened()) if (/^ask/.test(w.key || "") && w.key !== key) closeWindow(w); if (!a || (shown[key] && !again)) return; shown[key] = {pile: pile.length}; const born = performance.now(), ready = run => () => { if (performance.now() - born > 700) run(); }; // not the tail of another tap
  if (a.questions) {
    const box = el("div", "compose"), answers = {}; for (const q of a.questions) {
      const row = el("div", "pick"), other = el("input"), picked = new Set(); other.placeholder = "or type your own answer"; other.setAttribute("aria-label", "your own answer"); const set = () => { answers[q.question] = other.value.trim() || [...picked].join(", "); }; other.oninput = set;
      for (const o of q.options || []) { const b = btn(o.label, () => { if (!q.multiSelect) { picked.clear(); row.querySelectorAll("button").forEach(x => x.setAttribute("aria-pressed", false)); } const on = !picked.has(o.label); picked[on ? "add" : "delete"](o.label); b.setAttribute("aria-pressed", on); set(); }); b.setAttribute("aria-pressed", false); if (o.description) b.title = o.description; row.append(b); } box.append(el("p", "", q.question), row, other);
    }
    box.append(btn("answer", ready(() => { if (a.questions.every(q => answers[q.question])) { closeWindow(findWindow(key)); doCode(r, "answer", {n: a.n, answers}); } else show(said, "Answer each question first."); }), "go"), btn("skip it", ready(() => { closeWindow(findWindow(key)); doCode(r, "no", {n: a.n}); }))); openWindow({title: "Claude Code asks", node: box}, key); return;
  }
  const say = what => ready(() => { closeWindow(findWindow(key)); doCode(r, what, {n: a.n}); }), box = el("div", "compose"); if (a.note) box.append(el("p", "why", a.note)); const code = el("pre"); for (const l of a.detail.split("\n")) code.append(el("div", l.startsWith("==") ? "file" : l[0] === "+" ? "new" : l[0] === "-" ? "old" : "", l || " ")); box.append(el("p", "", `Claude Code wants to ${a.title}:`), code, btn("allow once", say("allow"), "go")); if (a.edits) box.append(btn("allow edits for this request", say("edits"))); for (const g of a.offers || []) box.append(btn(`allow ${g.edit ? "changes" : "looking"} anywhere in "${g.name}", for this request`, ready(() => { closeWindow(findWindow(key)); doCode(r, "folder", {n: a.n, answers: {folder: g.path}}); })));
  if (a.offers?.some(g => g.edit)) box.append(el("p", "", "I can't undo changes made there, so only allow a folder you have a copy of.")); if (pile.length > 1) box.append(btn(`see all ${pile.length} waiting, and answer together`, ready(() => drawMany(r, pile)))); box.append(btn("no", say("no")));
  openWindow({title: "Allow this?", node: box}, key).classList.add("tall");
}
function drawMany(r, pile) { // everything in full, one yes for the lot. Only what's on this list is allowed
  const box = el("div", "compose"), born = performance.now(); box.append(el("p", "", "Claude Code wants to do all of these. Anything that looks like publishing, deleting or sending isn't on this list, and asks by itself. Still, read any commands before you say yes."));
  for (const x of pile) { const code = el("pre"); for (const l of x.detail.split("\n")) code.append(el("div", l.startsWith("==") ? "file" : l[0] === "+" ? "new" : l[0] === "-" ? "old" : "", l || " ")); box.append(el("b", "", x.title), code); }
  box.append(btn(`allow these ${pile.length}`, () => { if (performance.now() - born < 700) return; closeWindow(findWindow("many")); doCode(r, "many", {answers: {all: pile.map(x => x.n)}}); }, "go"), btn("go back", () => closeWindow(findWindow("many")))); openWindow({title: `All ${pile.length} waiting`, node: box}, "many").classList.add("tall", "big");
}
async function oliveSays(r) { mic?.close(); mic = null; const mine = ++take, gone = () => mine !== take, sound = post("voice", JSON.stringify({code: r.id})).then(x => x.json()).catch(() => null); busy = true; clearTimeout(calmDown); feel("neutral"); setState("talking"); menu({"stop": cutOff}); const mineNow = nav.firstElementChild; show(said, "Olive: " + r.say); const s = await sound; if (gone()) return; await speak(r.say, !mute && audio && s?.sound ? decode(s.sound) : mute ? null : Promise.reject(0), mine); if (gone()) return; busy = false; lastTouch = clock; setState("idle"); if (nav.contains(mineNow)) afterNews(); }
// requests waiting their turn. They start by themselves when the one before finishes well, and otherwise wait for a tap
let queueLook = "", queueKey = ""; // a new key each time it opens, because a card you closed once is never shown again
function drawQueue(list, live) {
  const look = JSON.stringify([list, live]); if (look === queueLook) return; const grew = list.length > (queueLook ? JSON.parse(queueLook)[0].length : 0), stuck = list.length && !live && queueLook && JSON.parse(queueLook)[1]; queueLook = look; const open = queueKey && findWindow(queueKey); if (!list.length) return open && closeWindow(open); if (!open && !grew && !stuck) return;
  const box = el("div", "compose"), go = (id, what) => () => doCode({id}, what); box.append(el("p", "", live ? "These start by themselves when Claude Code finishes." : "These are waiting for you to start them."));
  for (const w of list) { box.append(el("pre", "", w.words)); if (!live) box.append(btn("send this one now", go(w.id, "next"), "go")); box.append(btn("drop it", go(w.id, "drop"))); }
  openWindow({title: `Waiting: ${list.length}`, node: box}, open ? queueKey : queueKey = "queue" + Date.now()).classList.add("tall");
}
let toSay = null; setInterval(() => { if (toSay?.state === "asking" && last?.ask?.n !== toSay.ask?.n) toSay = null; if (toSay && free()) { const r = toSay; toSay = null; oliveSays(r); } }, 700);
async function checkCode() {
  clearTimeout(codeTimer); try {
    const o = await call("code"); last = o.request; devicesAsking = o.asking;
    const was = o.before; if (was && shown[was.id] && shown[was.id].state !== was.state) { drawRequest(was); if (was.state === "done" && was.reply && !told.has(was.id + was.state)) { told.add(was.id + was.state); chat.push(["Claude", unmark(was.reply)]); } } // it finished and the next one started between two looks
    drawQueue(o.waiting || [], !!last && ["working", "asking"].includes(last.state));
    if (last) { drawRequest(last); drawAsk(last); const id = last.id + last.state + (last.ask?.n || ""); if (last.say && !told.has(id)) { told.add(id); told.add(last.id + last.state); mark({id, state: ""}); toSay = last; if (last.state === "done" && last.reply) chat.push(["Claude", unmark(last.reply)]); } }
    if (o.notice && o.notice !== notice) { notice = o.notice; openWindow({title: "Olive went back", text: notice}, "notice" + Date.now()); }
    for (const d of devicesAsking) if (!shown["dev" + d.id]) { shown["dev" + d.id] = {}; const key = "dev" + d.id, pick = what => { closeWindow(findWindow(key)); delete shown[key]; call("device", {id: d.id, do: what}).then(checkCode, e => openWindow({title: "That didn't go through", text: e.message}, "codefail" + Date.now())); }; openWindow({title: "New device", text: `${d.name} is asking to join.\nIf you say yes, it can do everything you can here, including using Claude Code.`, buttons: [{label: `let ${d.name} in`, run: () => pick("allow")}, {label: "no", run: () => pick("refuse")}]}, key).classList.add("tall"); }
  } catch {} codeTimer = setTimeout(checkCode, document.hidden ? 10000 : last && (last.state === "working" || last.state === "asking") ? 1500 : 5000);
}
// restarting: one clear card that always says what's happening, even when the PC says no or doesn't answer
const askRestart = () => openWindow({title: "Restart Olive?", text: "It takes under a minute. Your chat is kept.", buttons: [{label: "yes, restart now", run: restart}, {label: "not now", run: () => closeWindow(findWindow("restart"))}]}, "restart").classList.add("tall");
async function restart() {
  const tell = (title, text, buttons = []) => openWindow({title, text, buttons}, "restart").classList.add("tall"), again = [{label: "ask again", run: restart}];
  tell("Restarting Olive", "Asking the PC...");
  try { await Promise.race([call("restart"), rest(15).then(() => { throw Error("The PC didn't answer. Check it's awake and you're connected to Tailscale."); })]); } catch (e) { return tell("Olive didn't restart", e.message, again); }
  tell("Restarting Olive", "It's on its way. This page reloads by itself when Olive is back."); await rest(4);
  for (let i = 0; i < 75; i++) { try { if ((await fetch("health", {cache: "no-store", signal: AbortSignal.timeout(4000)})).ok) { keep.set("restarted", Date.now()); return location.reload(); } } catch {} await rest(2); }
  tell("Olive hasn't come back", "It's taking too long. On the PC, double-click Olive Stop, then Olive Start.", again);
}
if (Date.now() - keep.get("restarted", 0) < 120000) { keep.set("restarted", 0); setTimeout(() => openWindow({title: "\u2713 Olive has restarted", text: "Everything is on the newest version."}, "restart" + Date.now()), 800); }
const claudeMenu = () => menu({"back": more, "new request": () => compose(), "last request": () => { if (last) { delete shown[last.id]; told.delete(last.id + last.state); drawRequest(last); } else show(said, "Nothing's been sent to Claude Code yet."); }, "start a fresh session": () => menu({"back": claudeMenu, ...Object.fromEntries(Object.entries(WHERE).map(([k, n]) => [`fresh for ${n}`, () => call("code-fresh", {folder: k}).then(() => { show(said, "Done. The next request starts a new session."); claudeMenu(); }, e => show(said, e.message))]))}), "restart Olive": askRestart});
async function deviceList() { try { const o = await call("devices"), b = []; for (const [id, n] of Object.entries(o.allowed)) if (id !== o.me) b.push({label: `remove ${n}`, run: () => call("device", {id, do: "forget"}).then(deviceList, e => show(said, e.message))}); for (const [id, n] of Object.entries(o.refused)) b.push({label: `let ${n} ask again`, run: () => call("device", {id, do: "forget"}).then(deviceList, e => show(said, e.message))}); openWindow({title: "Devices", text: `Allowed: ${Object.values(o.allowed).join(", ")}\nBlocked: ${Object.values(o.refused).join(", ") || "none"}`, buttons: b}, "devices"); } catch (e) { show(said, e.message); } }
// ---------- memory: search it, take things out, read and change the notes, or stop saving ----------
async function memoryBox() {
  let o; try { o = await call("memory", {}); } catch (e) { return show(said, e.message); }
  const box = el("div", "compose"), words = el("input"), list = el("div", "compose"), notes = el("textarea"), why = el("p", "why"), count = el("p"); why.setAttribute("role", "status"); words.placeholder = "a few words to look for"; words.setAttribute("aria-label", "search your memory"); notes.rows = 8; notes.value = o.notes; notes.setAttribute("aria-label", "notes");
  const go = (body, then) => call("memory", body).then(x => { why.textContent = ""; o = x; tell(); then?.(x); }, e => { why.textContent = e.message; }), tell = () => { count.textContent = `${o.count.toLocaleString("en-GB")} messages kept on your PC. Saving Olive's chats is ${o.saving ? "on" : "off"}.`; saving.textContent = o.saving ? "stop saving my chats" : "start saving my chats"; };
  const saving = btn("", () => go({do: "saving", on: !o.saving})), draw = (found, whole) => { list.replaceChildren(...(found.length ? found : [null]).map(x => { if (!x) return el("p", "", "Nothing found."); const row = el("div", "found"), del = btn("delete", b => { if (b.textContent === "delete") b.textContent = "tap again to delete"; else go({do: "delete", id: x.id}, () => row.remove()); }); row.append(el("b", "", `${new Date(x.at * 1000).toLocaleDateString("en-GB", {day: "numeric", month: "short", year: "numeric"})}, ${x.who === "Them" ? "you" : x.who} (${x.source})`), el("p", "", unmark(x.text)), ...(whole ? [] : [btn("read around it", () => go({do: "around", id: x.id}, y => draw(y.found, true)))]), del); return row; })); };
  const look = () => words.value.trim() && go({do: "search", words: words.value}, x => draw(x.found)); words.onkeydown = e => { if (e.key === "Enter") look(); };
  box.append(count, words, btn("search", look, "go"), why, list, el("p", "", "Notes everyone reads first. Kept up to date about once a day, and you can change them:"), notes, btn("save notes", () => go({do: "notes", text: notes.value}, () => { why.textContent = "Notes saved."; why.scrollIntoView({block: "nearest"}); })), saving); tell(); openWindow({title: "Memory", node: box}, "memory").classList.add("tall");
}

// ---------- goals and the setup guide ----------
const plainItem = s => unmark(s).replace(/\s*\[\d+\]/g, "").trim();
const GOAL_IS = [["NOT MET", "no"], ["NOT CONFIRMED", "maybe"], ["NOT STARTED", "later"], ["PARTLY", "maybe"], ["MOSTLY", "maybe"], ["WAITING", "maybe"], ["BUILT", "maybe"], ["MET", "yes"]];
async function goalsBox() {
  let o; try { o = await call("goals"); } catch (e) { return show(said, e.message); }
  const box = el("div", "goals"), parts = (o.list || "").split(/^## /m).slice(1); if (!parts.length) box.append(el("p", "", "Nothing on the list yet. It fills in as we talk."));
  parts.forEach((p, n) => {
    const [head, ...rows] = p.split("\n"), items = rows.filter(r => /^\s*(- |\d+\. )/.test(r)).map(r => r.replace(/^\s*- /, "")), isGoals = /^goals/i.test(head), d = el("details"), s = el("summary"); d.open = isGoals; let met = 0;
    for (const raw of items) {
      const text = plainItem(raw), row = el("button", "goal"); row.type = "button"; let shown = text;
      if (isGoals) { const m = text.match(/^(G\d+)\s+(.*?):\s*((?:NOT |PARTLY|MOSTLY|WAITING|MET|BUILT)[\s\S]*)$/), st = m && GOAL_IS.find(([k]) => m[3].startsWith(k)); if (m && st) { if (st[1] === "yes") met++; row.dataset.is = st[1]; row.append(el("i", "", st[0].toLowerCase()), el("b", "", m[2]), el("span", "", m[3].slice(st[0].length).replace(/^[.,:;\s]+/, ""))); shown = m[2]; } }
      if (!row.childNodes.length) row.append(el("span", "", text));
      row.onclick = () => openWindow({title: "Work on this?", text: shown, buttons: [{label: "work on this", run: () => { closeWindow(findWindow("goalpick")); closeWindow(findWindow("goals")); ask(`Let's work on this from my list: "${shown.slice(0, 400)}". Say where it stands and the next step.`); }}, {label: "not now", run: () => closeWindow(findWindow("goalpick"))}]}, "goalpick").classList.add("tall"); d.append(row);
    }
    for (const r of rows) if (r.trim() && !/^\s*(- |\d+\. )/.test(r)) d.append(el("p", "", plainItem(r)));
    s.textContent = isGoals ? `Goals: ${met} of ${items.length} met` : `${head.trim()}${items.length ? ` (${items.length})` : ""}`; d.prepend(s); box.append(d);
  });
  box.append(el("p", "", "Everyone works from this list, and it updates itself after we've talked. Tap anything to work on it."));
  const w = openWindow({title: "Goals and checklist", node: box}, "goals"); w.classList.add("tall", "big"); home();
}
async function guideBox() {
  let o; try { o = await call("goals"); } catch (e) { return show(said, e.message); }
  const box = el("div", "goals"); for (const r of o.guide.split("\n")) if (r.trim()) box.append(r.startsWith("## ") ? el("h3", "", r.slice(3)) : r.startsWith("# ") ? el("h2", "", r.slice(2)) : el("p", "", r.replace(/^- (?=\d)/, "").replace(/^- /, "• ")));
  const w = openWindow({title: "Setup guide", node: box}, "guide"); w.classList.add("tall", "big"); home();
}
checkCode();
// ---------- the Android app's floating pigeon ----------
window.phoneShot = data => { const raw = atob(data), b = new Uint8Array(raw.length); for (let i = 0; i < raw.length; i++) b[i] = raw.charCodeAt(i); addFiles([new File([b], "phone-screen.jpg", {type: "image/jpeg"})]); show(said, "Your screenshot's attached. Say or type what you'd like to know."); };
window.phoneDo = what => {
  lastTouch = clock; const panel = what.startsWith("panel-"); if (panel) window.olivePanel = true;
  if (what.endsWith("talk")) { if (mic?.paused) resumeTurn(mic); else if (!mic && !busy && !delivering) listen(); }
  else if (what.endsWith("type")) { if (mic) { mic.typing = true; pauseTurn(mic); } if (!panel) form.querySelector("input").focus(); }
};
// the pigeon's small panel over other apps shows what this page shows, and taps its buttons. It can't answer Claude Code's approval cards.
const phoneButtons = () => [...nav.querySelectorAll("button:not(#move)")];
window.phonePanel = () => ({you: you.textContent, said: said.textContent, reply: chat.findLast(([w]) => w !== "You")?.[1] || "", buttons: phoneButtons().map(b => b.textContent), call: inCall, ask: last?.state === "asking" ? last.say || "Claude Code needs your OK." : ""});
window.phoneTap = name => { lastTouch = clock; if (poem && name !== "hang up" && name !== "finish the recording") return; if (name === "hang up") return hangUp(); phoneButtons().find(b => b.textContent === name)?.click(); };
window.phoneSend = text => { lastTouch = clock; text = String(text).trim(); if (text) sendTyped(text); else finish(); };
