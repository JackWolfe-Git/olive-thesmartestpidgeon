// ---------- talking with Olive ----------
const said = $("#said"), you = $("#you"), foot = $(".credit"), logBox = $("#log"), form = $("#type"), rest = s => new Promise(r => setTimeout(r, s * 1000));
let audio, ear, wave, playing = null, mic = null, take = 0, busy = false, spoke = false, mute = false, chat = [], calmDown, poem = null, lastTouch = 0, pokes = 0, tune = null, party = null;
const keep = {get: (k, d) => { try { return localStorage.getItem("olive-" + k) ?? d; } catch { return d; } }, set: (k, v) => { try { localStorage.setItem("olive-" + k, v); } catch {} }};
let handsFree = keep.get("hands-free", "no") === "yes", brainy = keep.get("brain", "clever");
let bargeIn = keep.get("barge-in", "yes") === "yes", barge = null, micOk = false;
let waitNote = "", thinkWith = ""; // the status line under her while a request runs: the stage it's at, and the model
const thinker = b => keep.get("model-" + b, `the ${b} brain`); // the model the PC last named for that brain

// how loud she is, or you are, drives the birds and the room
const level = (n, buf, gain) => { n.getFloatTimeDomainData(buf); let s = 0; for (const x of buf) s += x * x; return clamp(Math.sqrt(s / buf.length) * gain); };
function hear(dt) {
  const v = {olive: speaker === "olive" ? (mute ? voice(clock) : ear ? level(ear, wave, 7) : 0) : 0, marple: speaker === "marple" ? (mute ? voice(clock) : ear ? level(ear, wave, 7) : 0) : 0, you: mic?.ear && !mic.paused ? level(mic.ear, mic.buf, 9) : poem?.ear && !poem.ended ? level(poem.ear, poem.buf, 9) : 0};
  for (const n in loud) loud[n] += (v[n] - loud[n]) * (1 - Math.exp(-dt * (v[n] > loud[n] ? 40 : 14)));
  if (feeling === "dancing") keepTime(dt); else if (!busy && !mic && !still && state === "idle" && feeling === "neutral" && clock - lastTouch > 90) feel("sleepy");
}
const show = (box, text) => { const s = document.createElement("span"); s.textContent = box === you ? text : firstNames(text); box.replaceChildren(...(text ? [s] : [])); box.scrollTop = box.scrollHeight; };
let lastMenu = {};
let menuSheet = null; // the menu, while it's open. It lies over the page, so nothing that arrives can swap it away
const menu = list => { lastMenu = list; drawMenu(list); paintMenu(); };
const drawMenu = list => { nav.querySelectorAll("button:not(#move)").forEach(b => b.remove()); Object.entries(list).reverse().forEach(([n, f]) => { const b = document.createElement("button"); b.textContent = n; b.dataset.name = n; b.onclick = () => { lastTouch = clock; f(); }; nav.prepend(b); }); };
const post = (path, body, signal) => fetch(path, {method: "POST", headers: {"X-Olive": "1"}, body, signal});
const usage = u => { // a moving newsreel line; tap it for the details
  const text = u?.replies ? `This chat: ${u.replies} ${u.replies === 1 ? "reply" : "replies"}, about ${u.tokens.toLocaleString("en-GB")} new Claude tokens` : "Your voice stays on your PC. Only the words go to Claude, and are kept in your memory on the PC.";
  const b = document.createElement("button"); b.type = "button"; b.className = "ticker"; show(b, text); b.onclick = () => openWindow({title: "This chat", text}, "usage"); foot.replaceChildren(b);
};

function home(replied) { menu({"talk to Olive": listen, ...(replied ? {"yes": sayYes} : {}), }); }
// ---------- the menu: one list of everything, the most used first ----------
// Opening it never touches a turn or a reply that's under way. The turn's own buttons are repeated at its top.
let menuNote = "", menuTimer = 0, menuLooks = {};
// for things that start something new: stop listening first, without losing what you'd said
const first = run => () => { letGo(); if (!busy && !party && !tune) home(); run(); };
const wear = n => { hush(); setState("idle"); home(); clearTimeout(calmDown); feeling = "neutral"; feel(n); settle(8); };
const takeShot = () => { home(); takeShots().then(why => show(said, why.trim() || "Screenshot attached. Say or type what's wrong.")); };
async function newChat() { letGo(); hush(); chat = []; keep.set("asked", ""); closeAll(); await post("new").catch(() => {}); usage(); show(you, ""); show(said, "Fresh start. What's on your mind?"); feel("happy"); settle(2.5); home(); }
// [label, what it does, "stay" to keep the menu open, or "sure" to ask for a second tap]
const setting = (label, flip) => [label, () => { menuNote = flip(); show(said, menuNote); }, "stay"];
const menuList = () => [
  ["Most used", [["restart Olive", askRestart], ...(window.OliveApp?.birds ? [["bring the birds back", () => window.OliveApp.birds()]] : []), ["check in", tapCheckIn], ["last request", showLast], ["screenshot", first(takeShot)], ["repeat that", first(repeatLast)], ["record a poem", () => recordPoem()], ["goals", () => goalsBox()]]],
  ["Yours", [...myButtons.map(b => [b.name, () => pressMine(b)]), ["+ add a button", () => buttonBox()], ...(myButtons.length ? [["change my buttons", buttonsBox]] : [])]],
  ["Ask the flock", [["ask several helpers", () => flockBox()], ["nudge Muse", () => museBox()]]],
  ["Ask Mabel", [["tweak the app", () => mabelBox("olive")], ["look this up", () => mabelBox("research")]]],
  ["Claude Code", [["new request", () => compose()], ...Object.entries(WHERE).map(([k, n]) => [`fresh session: ${n}`, () => call("code-fresh", {folder: k}).then(() => { menuNote = `Done. The next request for ${n} starts a new session.`; paintMenu(); }, e => { menuNote = e.message; paintMenu(); }), "sure"])]],
  ["Settings", [
    setting(clearSound ? "sound: clear" : "sound: call", () => { clearSound = !clearSound; keep.set("clear-sound", clearSound ? "yes" : "no"); if (!mic) letLineGo(); return clearSound ? "Clear: best sound, and I listen through the phone's own microphone." : "Call: I listen through your headset, but everything sounds more like a phone call."; }),
    setting(handsFree ? "hands-free: on" : "hands-free: off", () => { handsFree = !handsFree; keep.set("hands-free", handsFree ? "yes" : "no"); return handsFree ? "I'll answer when you pause for a couple of seconds, then listen again." : "Tap when you've finished talking."; }),
    setting(bargeIn ? "voice interrupt: on" : "voice interrupt: off", () => { bargeIn = !bargeIn; keep.set("barge-in", bargeIn ? "yes" : "no"); return bargeIn ? "Talk over me and I'll stop and listen." : "Tap stop if you want to cut in."; }),
    setting(`brain: ${brainy}`, () => { brainy = brainy === "clever" ? "quick" : "clever"; keep.set("brain", brainy); return brainy === "clever" ? "Clever: better company, a touch slower." : "Quick: faster, and lighter on your Claude plan."; }),
    ...(hearing.there ? [setting(`hearing: ${hearing.now}`, () => { const pick = hearing.now === "quick" ? "careful" : "quick"; askHearing(pick); return pick === "quick" ? "Quick: writes you down faster and uses far less memory, but mishears more." : "Careful: fewer mistakes, a little slower."; })] : []),
    ...(window.OliveApp?.bird ? [["floating pigeon", () => window.OliveApp.bird()]] : []), ["devices", deviceList]]],
  ["About and saved", [["saved poems", () => poemsBox()], ["memory", memoryBox], ["setup guide", () => guideBox()], ["risks and licences", () => risksBox()]]],
  ["Fun", [["dance", first(() => dance())], ...Object.keys(FEEL).filter(n => n !== "neutral" && n !== "dancing").map(n => [n, first(() => wear(n))]),
    ...[["show wikipedia", "wiki common wood pigeon"], ["show a web page", "web bbc.co.uk/news"], ["show a question", "choices What shall we work on? | Something new | Something half finished | Nothing, let's just talk"]].map(([n, what]) => [n, () => showMe(what)])]],
  ["Start over", [["undo last change", () => { keep.set("sent", "{}"); undoLast(); }, "sure"], ["new chat", newChat, "sure"]]],
];
function menuButtonFor([name, run, kind]) {
  const b = el("button", "", name); b.type = "button"; let armed = 0;
  b.onclick = () => {
    lastTouch = clock;
    if (kind === "sure" && !(armed && performance.now() - armed > 400)) { if (!armed) { armed = performance.now(); b.classList.add("armed"); b.textContent = `tap again: ${name}`; setTimeout(() => { armed = 0; b.classList.remove("armed"); b.textContent = name; }, 4000); } return; }
    armed = 0; if (kind === "stay") { run(); return paintMenu(); }
    if (kind !== "sure" || name === "undo last change" || name === "new chat") closeMenu(); else { b.classList.remove("armed"); b.textContent = name; }
    run();
  };
  return b;
}
function paintMenu() {
  if (!menuSheet) return;
  const now = [...nav.querySelectorAll("button:not(#move)")].map(b => b.dataset.name).filter(Boolean), news = strip.hidden ? "" : strip.textContent, groups = menuList(), [top, note, all] = menuSheet.parts;
  const changed = (part, what) => menuLooks[part] !== (menuLooks[part] = JSON.stringify(what));
  if (changed("top", [now, news])) {
    top.replaceChildren(...now.map(name => menuButtonFor([name, () => [...nav.querySelectorAll("button")].find(b => b.dataset.name === name)?.click()])));
    if (news) { const b = menuButtonFor([news, () => strip.click()]); b.className = "news"; top.append(b); }
  }
  note.textContent = menuNote; note.hidden = !menuNote;
  if (changed("all", groups.map(([title, items]) => [title, items.map(i => i[0])]))) { const at = all.scrollTop; all.replaceChildren(...groups.flatMap(([title, items]) => { const grid = el("div", "grid"); grid.append(...items.map(menuButtonFor)); return [el("h2", "", title), grid]; })); all.scrollTop = at; }
}
function openMenu() { // down the right-hand side, with the chat still there to read and use beside it
  menuSheet = el("div"); menuSheet.id = "menu"; menuSheet.setAttribute("role", "dialog"); menuSheet.setAttribute("aria-label", "Menu");
  const head = el("header"), shut = el("button", "", "close"); shut.type = "button"; shut.onclick = closeMenu; head.append(el("b", "", "Menu"), shut);
  menuSheet.parts = [el("div", "now"), el("p", "said"), el("div", "all")]; menuSheet.append(head, ...menuSheet.parts);
  menuNote = ""; menuLooks = {}; document.body.append(menuSheet); document.body.classList.add("menued"); const list = menuSheet.parts[2], more = el("button", "more", "\u25BC more"); more.type = "button"; more.onclick = () => list.scrollBy({top: list.clientHeight * .8, behavior: still ? "auto" : "smooth"}); menuSheet.append(more); list.onscroll = () => { const end = list.scrollHeight - list.scrollTop - list.clientHeight < 12; more.hidden = end; }; menuButton.setAttribute("aria-expanded", "true"); paintMenu(); menuTimer = setInterval(paintMenu, 1000);
}
function closeMenu() { if (!menuSheet) return; clearInterval(menuTimer); document.body.classList.remove("menued"); menuSheet.remove(); menuSheet = null; menuButton.setAttribute("aria-expanded", "false"); }
// ---------- the chat: a message thread, with the birds perched on it ----------
const NAME = n => n === "Marple" ? "Mabel" : n === "Claude" ? "Claude Code" : n; // "Marple" is only the name in the code and the saved chat
const thread = el("div", "thread"), quoteBar = el("button", "quoting");
const statusLine = el("div", "status-note"); statusLine.hidden = true; statusLine.setAttribute("role", "status");
let quoted = null, picked = -1, reacts = {};
try { reacts = JSON.parse(keep.get("reacts", "{}")); } catch {}
quoteBar.type = "button"; quoteBar.hidden = true; quoteBar.onclick = () => { quoted = null; quoteBar.hidden = true; };
logBox.replaceChildren(thread, statusLine, quoteBar);
// ---------- where the birds are ----------
// Big: on a stage above the messages. Small: perched on the message they're dealing with. Same birds, same feelings, either way.
let view = keep.get("view", "big"), typing = false, roomy = 1;
const roost = {olive: {}, marple: {}, gull: {}, goose: {}, muse: {}}, isBig = () => view === "big" && !typing && !(narrow() && showing());
function applyView() {
  const big = isBig(); if (document.body.classList.contains("big") === big) return;
  const atEnd = logBox.scrollHeight - logBox.scrollTop - logBox.clientHeight < 120; document.body.classList.toggle("big", big); if (atEnd) logBox.scrollTop = logBox.scrollHeight;
}
function place(n, at) { // turns "where in the room" into "where on this screen", with a hop whenever that changes
  const b = roost[n], B = BIRDS[n], rw = room.clientWidth, rh = room.clientHeight, S = Math.min(rw, rh * .8), log = logBox.getBoundingClientRect(), big = isBig(), box = b.box?.isConnected ? b.box : null, stage = big || (n === "olive" && !box);
  const off = () => { b.now = b.key = null; b.hit.hidden = true; return {hide: true}; }; let X, Y, s, air, face = 1, key, k;
  if (stage) {
    if (at.hide) return off(); const top = big ? 32 : log.top, tall = big ? rh * .4 : log.height * .8; k = Math.min(rw, tall * .98) / S;
    X = at.x * rw; Y = top + tall * (1 - at.y); s = at.s * k; air = tall / rh; key = "stage" + big;
  } else {
    if (!box) return off(); const r = box.getBoundingClientRect(); s = k = Math.min(.56, 230 / S); const w = S * s * .36, h = S * s * .69, mine = box.classList.contains("me");
    const wander = !still && state === "idle" && r.width > w * 3.4 ? Math.floor(clock / 11 + B.offset) % 2 : 0, both = roost.olive.box === roost.marple.box && n === "marple"; // now and then, a hop to the other end
    X = clamp((mine ? 1 : 0) ^ wander ^ (both ? 1 : 0) ? r.right - w : r.left + w, w, rw - w); Y = clamp(r.top + 5, log.top + h * .85, log.bottom); face = (X > rw / 2 ? -1 : 1) * B.dir; key = "msg" + b.i + wander;
    if (b.away) { key = "away" + b.away.id; if (b.away.X !== undefined) { X = b.away.X; Y = b.away.Y; } else { s = k *= .8; X = b.away.left ? 14 : rw - 14; Y = log.top + h + 4; } face = (X > rw / 2 ? -1 : 1) * B.dir; }
    // two birds never share a spot: Olive picks first, and each of the others takes the first free place
    if (n !== "olive" && !b.away) {
      const before = {gull: ["olive"], goose: ["olive", "gull"], muse: ["olive", "gull", "goose"], marple: ["olive", "gull", "goose", "muse"]}[n].map(m => roost[m].now).filter(Boolean), taken = (x, y) => before.some(o => Math.abs(o.X - x) < w * .95 && Math.abs(o.Y - (y + S * s * B.toe)) < h * .8);
      const spots = [X, r.right - w, r.left + w, rw - w, w, rw / 2].map(x => clamp(x, w, rw - w)), free = [Y, Y - h, Y + h].flatMap(y => spots.map(x => [x, y])).findIndex(([x, y]) => !taken(x, y));
      if (free > 0) { X = spots[free % spots.length]; Y += [0, -h, h][Math.floor(free / spots.length)]; face = (X > rw / 2 ? -1 : 1) * B.dir; key += "spot" + free; }
    }
    Y += S * s * B.toe; air = n === "olive" ? k * S / (rh * .8) : 0; if (n !== "olive") at = {z: 3};
  }
  if (b.key !== key) { b.from = b.now || (stage ? null : {X: X > rw / 2 ? rw * 1.3 : -rw * .3, Y: Y - 60, s, face}); if (!b.key && n === "olive") b.from = null; b.key = key; b.since = clock; }
  const T = clock - b.since, f = still || !b.from || b.drag ? 1 : clamp(T / .5), e = ease(f); let hop = 0;
  if (f < 1) { const o = b.from; hop = Math.sin(f * Math.PI) * clamp(Math.hypot(X - o.X, Y - o.Y) * .35, 18, 110); X = mix(o.X, X, e); Y = mix(o.Y, Y, e); s = mix(o.s, s, e); face = f < .5 ? o.face : face; }
  b.now = {X, Y, s, face}; if (n === "olive") roomy = k; const H = S * k * .69, h = b.hit; h.hidden = stage; if (!stage) { h.style.width = H * .95 + "px"; h.style.height = H + "px"; h.style.translate = `${X - H * .475}px ${Y - S * s * B.toe - H}px`; }
  const squash = (at.squash || 0) + (b.from && !still ? landing(T - .5) * .6 : 0);
  return {...at, x: X / rw, y: (rh - Y) / rh, s: stage ? s : s * (n === "olive" ? body.s : 1), air: (at.air || 0) * air + hop, shade: (at.shade ?? at.air ?? 0) * air + hop, squash, flip: (at.flip ?? 1) * face};
}
// The rest of the flock: one bird for each helper, about only while it's busy. A new one is an entry here and in puppet/cut-flock.py.
const FLOCK = {gull: {name: "OpenCode", what: "gull", who: "OpenCode", spot: {x: .11, y: .62, s: .38, z: 1}}, goose: {name: "Claude Code", what: "goose", who: "Claude", spot: {x: .89, y: .62, s: .46, z: 1}}, ...(BIRDS.muse ? {muse: {name: "Muse", what: "pigeon", who: "Muse", spot: {x: .5, y: .66, s: .4, z: 1}}} : {})}; // Muse appears once its picture is in puppet/flock.json
let gullOn = false, gooseOn = false, museOn = false, sonnetOn = false; const about = n => ({gull: gullOn, goose: gooseOn, muse: museOn})[n];
const newBirds = Object.entries(FLOCK).map(([n, f]) => { const shade = el("div", "shadow"), c = el("canvas", "bird"); c.id = n; c.setAttribute("role", "img"); c.setAttribute("aria-label", `${f.name} the ${f.what}`); room.insertBefore(shade, $("#fx")); room.insertBefore(c, $("#fx")); return [n, puppet(n)]; });
for (const [n, bird] of [["olive", olive], ["marple", marple], ...newBirds]) {
  const b = roost[n], draw = bird.draw, h = b.hit = el("button", "hit"); h.type = "button"; h.hidden = true; h.setAttribute("aria-label", `move ${{olive: "Olive", marple: "Mabel"}[n] || FLOCK[n].name} out of the way, or bring them back`); room.append(h);
  bird.draw = (t, dt, pose, at) => draw(t, dt, pose, place(n, at));
  // tap: off to the edge, tap again: back. Drag: put them wherever you like
  // tapping Mabel asks her something instead; she can still be dragged out of the way
  let from = null; const aside = () => { if (n === "marple") return mabelBox(); b.away = b.away ? null : {id: clock, left: b.now.X > room.clientWidth / 2}; };
  if (n === "marple") queueMicrotask(() => h.setAttribute("aria-label", "ask Mabel"));
  h.onpointerdown = e => { lastTouch = clock; from = {x: e.clientX, y: e.clientY, X: b.now.X, Y: b.now.Y - olive.last.S * b.now.s * BIRDS[n].toe}; h.setPointerCapture(e.pointerId); };
  h.onpointermove = e => { if (!from) return; const dx = e.clientX - from.x, dy = e.clientY - from.y; if (!b.drag && Math.hypot(dx, dy) < 9) return; if (!b.drag) b.drag = {id: clock}; b.away = {id: b.drag.id, X: clamp(from.X + dx, 20, room.clientWidth - 20), Y: clamp(from.Y + dy, 120, room.clientHeight - 20)}; };
  h.onpointerup = () => { if (from && !b.drag) aside(); from = b.drag = null; }; h.onpointercancel = () => { from = b.drag = null; };
  h.onclick = e => { if (e.detail === 0) aside(); }; // from a keyboard
}
// they have no scenes of their own, so they're drawn just after Olive
{ const draw = olive.draw; olive.draw = (t, dt, pose, at) => { draw(t, dt, pose, at); for (const [n, b] of newBirds) b.draw(t, dt, POSE.thinking, about(n) ? FLOCK[n].spot : {hide: true}); }; }
function fill(box, r, i, key) {
  box.className = "msg " + (r.who === "You" ? "me" : r.who.toLowerCase()) + (r.draft ? " draft" : "");
  const reply = /^\(Replying to (.+?) message "(.*?)"\) /s.exec(r.text), parts = [];
  if (r.who !== "You") parts.push(el("b", "", NAME(r.who)));
  if (reply) parts.push(el("small", "", `↩ ${reply[2]}`));
  const body = reply ? r.text.slice(reply[0].length) : r.text, line = el("span", "", r.who === "You" ? body : ""); if (r.who !== "You") line.append(...firstNames(body).split(/(\s+)/).map(x => /\S/.test(x) ? el("span", "w", x) : x)); parts.push(line);
  if (reacts[key]) parts.push(el("i", "", reacts[key]));
  if (r.failed) parts.unshift(el("b", "", "Not sent. Tap to send or edit."));
  if (picked === i && !r.draft) {
    const row = el("div", "acts"), act = (label, run) => { const b = el("button", "", label); b.type = "button"; b.onclick = e => { e.stopPropagation(); lastTouch = clock; run(b); }; row.append(b); };
    if (r.failed) {
      const clear = () => { keep.set("failed", ""); picked = -1; paint(); };
      act("send", () => { clear(); letGo(); ask(r.text); }); act("edit", () => { const box = form.querySelector("input"); box.value = [box.value.trim(), r.text].filter(Boolean).join(" "); keep.set("unsent", box.value); clear(); box.focus(); }); act("delete", clear);
    } else {
    act("copy", b => Promise.resolve().then(() => navigator.clipboard.writeText(r.text)).then(() => b.textContent = "copied", () => b.textContent = "couldn't copy"));
    act("reply", () => { quoted = {who: r.who, text: (reply ? r.text.slice(reply[0].length) : r.text).replace(/"/g, "'").slice(0, 120)}; quoteBar.textContent = `replying to "${quoted.text}" ✕`; quoteBar.hidden = false; picked = -1; paint(); form.querySelector("input").focus(); });
    if (r.who !== "You") act("hear", () => replay(r.who, r.text));
    for (const face of ["❤️", "👍", "😂"]) act(face, () => { if (reacts[key] === face) delete reacts[key]; else reacts[key] = face; keep.set("reacts", JSON.stringify(Object.fromEntries(Object.entries(reacts).slice(-100)))); picked = -1; paint(); });
    }
    parts.push(row);
  }
  box.replaceChildren(...parts);
  box.tabIndex = 0;
  if (r.failed) box.classList.add("failed");
  box.onclick = e => { if (dragged || getSelection().toString() || (box.querySelector(".w.now") && jumpIn(box, e.target.closest(".w")))) return; picked = picked === i ? -1 : i; paint(); };
  box.onkeydown = e => { if (e.target !== box || (e.key !== "Enter" && e.key !== " ")) return; e.preventDefault(); e.stopPropagation(); box.click(); };
}
function paint() {
  applyView(); document.body.classList.toggle("status", !!said.textContent && !/^(Olive|Mabel|Mabel Marple):/.test(said.textContent)); // replies are already in the thread
  const rows = chat.map(([who, text]) => ({who, text}));
  if (mic) rows.push({who: "You", text: [...mic.parts, mic.words].filter(Boolean).join(" ") || (mic.paused ? "muted" : "listening..."), draft: true}); // your words, where the message will be
  const unsent = keep.get("failed", ""); if (unsent) rows.splice(chat.length, 0, {who: "You", text: unsent, failed: true});
  const atEnd = logBox.scrollHeight - logBox.scrollTop - logBox.clientHeight < 120;
  let changed = false;
  const status = waitNote && !mic ? `thinking with ${thinkWith}\n${waitNote}` : "";
  if ((statusLine.dataset.sig || "") !== status) { statusLine.dataset.sig = status; statusLine.hidden = !status; statusLine.replaceChildren(el("b", "", `thinking with ${thinkWith}`), el("span", "", waitNote)); changed = true; }
  rows.forEach((r, i) => {
    const box = thread.children[i] || thread.appendChild(el("div", "")), key = r.who + "|" + r.text.slice(0, 200), sig = [r.who, r.text, r.draft, r.failed, picked === i, reacts[key]].join("~");
    if (box.dataset.sig !== sig) { box.dataset.sig = sig; fill(box, r, i, key); changed = true; }
  });
  while (thread.children.length > rows.length) thread.lastChild.remove();
  // she perches on the message she's working on; otherwise on her latest one
  const last = test => rows.findLastIndex(test), mine = r => r.who === "You";
  const spots = {olive: mic ? last(mine) : status ? "status" : last(r => r.who === "Olive"), // while a request runs she sits just above the status line
    marple: speaker === "marple" || state === MARPLE ? last(r => r.who === "Marple") : working ? last(r => mine(r) && r.text === keep.get("job-line", "")) : -1, gull: gullOn ? Math.max(last(r => r.who === "OpenCode"), last(r => mine(r) && r.text === keep.get("job-line", ""))) : -1, goose: gooseOn ? last(r => r.who === "Claude" || r.who === "Sonnet") : -1, muse: museOn && FLOCK.muse ? Math.max(last(r => r.who === "Muse"), last(r => mine(r) && r.text === keep.get("job-line", ""))) : -1};
  for (const n in spots) {
    const box = spots[n] === "status" ? statusLine : thread.children[spots[n]] || null, b = roost[n]; if (b.i !== spots[n]) { b.i = spots[n]; b.away = null; changed = true; } // a new message brings them back
    b.box = box;
  }
  for (const box of [...thread.children, statusLine]) box.classList.toggle("perched", Object.values(roost).some(b => b.box === box));
  if (changed && atEnd) logBox.scrollTop = logBox.scrollHeight;
}
setInterval(paint, 250);
logBox.hidden = form.hidden = false; document.body.classList.add("chatting"); applyView(); setTimeout(() => { paint(); logBox.scrollTop = logBox.scrollHeight; });
const settle = s => { clearTimeout(calmDown); calmDown = setTimeout(() => feel("neutral"), s * 1000); };

// ---------- her voice ----------
async function wake() { try { if (!audio) { audio = new AudioContext(); ear = audio.createAnalyser(); ear.fftSize = 1024; wave = new Float32Array(1024); ear.connect(audio.destination); } await Promise.race([audio.resume(), rest(.8)]); mute = audio.state !== "running"; } catch { mute = true; } navigator.wakeLock?.request("screen").catch(() => {}); }
const decode = b64 => audio.decodeAudioData(Uint8Array.from(atob(b64), c => c.charCodeAt(0)).buffer);
let skips = 0, unrest = null; // "skip" silences her without ending the reply
// phones swallow the start of a sound while their audio wakes up, so a tone too low to hear goes first and she waits behind it.
// It used to be a faint hiss, which phones in call mode turned up loud. During a call it keeps going, so replies start sooner
let hum = null, humOff;
const lowTone = (n, rate) => Float32Array.from({length: n}, (_, i) => Math.sin(i / rate * 30 * TAU) * .003);
const cool = () => { clearTimeout(humOff); if (inCall) return; try { hum?.stop(); } catch {} hum = null; keeper?.pause(); };
// phones pause a page you've left unless it's playing "media", so a ten second loop, too low to hear, plays while a reply is on its way
let keeper = null;
function stayAwake() {
  if (mute) return;
  if (!keeper) { keeper = new Audio(URL.createObjectURL(new Blob([wav([lowTone(160000, 16000)])], {type: "audio/wav"}))); keeper.loop = true; }
  keeper.play().catch(() => {});
}
async function warm() {
  clearTimeout(humOff);
  if (audio.state !== "running") await Promise.race([audio.resume(), rest(.8)]);
  if (!hum) {
    const b = audio.createBuffer(1, audio.sampleRate, audio.sampleRate); b.copyToChannel(lowTone(audio.sampleRate, audio.sampleRate), 0);
    hum = audio.createBufferSource(); hum.buffer = b; hum.loop = true; hum.connect(audio.destination); hum.start();
    hum.ready = (async () => { const from = audio.currentTime; for (let i = 0; i < 40 && audio.currentTime < from + 1.5; i++) await rest(.1); })(); // 1.5 seconds of sound really played, giving up after about 4
  }
  await hum.ready;
}
async function speak(text, sound, mine, who = "olive", again = false) { // again: a repeat, so nothing new to record
  speaker = null; let ok = false; const n = skips;
  if (!again) keepClip(who, text, sound);
  if (!again && who === "marple" && text && chat.at(-1)?.[0] !== "Marple" && !chat.at(-1)?.[1].includes(text)) chat.push(["Marple", text.replace(/^Marple:\s*/i, "")]); // so the history has him too
  if (!mute) try { const b = await sound; if (mine !== take || n !== skips) return; await warm(); if (mine !== take || n !== skips) return; const t = track && track.mine === mine && track.who === who ? track : (track = {mine, who, lines: [], line: 0, word: 0}); t.lines.push({text, sound: b}); ok = true; await follow(t, mine); herLast = clock; clearTimeout(humOff); humOff = setTimeout(cool, 8000); } catch {}
  if (!ok && n === skips) { speaker = who; await Promise.race([rest(text.length * .06), new Promise(r => unrest = r)]); } if (mine === take) speaker = null;
}

// ---------- saying it again: replays the sound already made for Olive's and Marple's lines, never yours ----------
const clips = new Map(), plainLine = s => s.replace(/^(olive|marple):\s*/i, "").replace(/\s+/g, " ").trim();
function keepClip(who, text, sound) {
  if (!text || !sound) return; clips.set(who + "|" + plainLine(text), sound); if (clips.size > 200) clips.delete(clips.keys().next().value);
}
function clipsFor(who, text) { // a line can be several sentences; all of it or nothing
  let left = plainLine(text); const found = [], mine = [...clips].filter(([k]) => k.startsWith(who + "|")).map(([k, s]) => [k.slice(who.length + 1), s]).sort((a, b) => b[0].length - a[0].length);
  while (left) { const hit = mine.find(([k]) => k && left.startsWith(k)); if (!hit) return null; found.push(hit); left = left.slice(hit[0].length).trim(); }
  return found.length ? found : null;
}
// one voice, followed word by word inside its chat bubble. Pause it, tap a word, or drag the lit one
let track = null, dragged = false;
const bare = w => w.toLowerCase().replace(/[^a-z0-9]/g, ""), wordsIn = s => s.split(/\s+/).filter(Boolean);
function placeIn(box, line) { // where a spoken sentence starts among a bubble's words, or -1
  const have = [...box.querySelectorAll(".w")].map(s => bare(s.textContent)), want = wordsIn(firstNames(line)).map(bare); let at = -1, most = Math.min(2, want.length - 1);
  for (let i = 0; i < have.length; i++) { let k = 0; while (k < want.length && have[i + k] === want[k]) k++; if (k > most) { most = k; at = i; } }
  return at;
}
function light(t) {
  if (dragged) return; let target = null; const line = t?.lines[Math.min(t.line, t.lines.length - 1)];
  if (line) { const box = [...thread.children].findLast(b => b.classList.contains(t.who) && placeIn(b, line.text) >= 0); if (box) target = box.querySelectorAll(".w")[placeIn(box, line.text) + t.word]; }
  const lit = thread.querySelector(".w.now"); if (lit === (target || null)) return; lit?.classList.remove("now"); target?.classList.add("now"); target?.scrollIntoView({block: "nearest"});
}
const readButton = el("button", "quoting reading"); readButton.type = "button"; readButton.hidden = true; logBox.append(readButton);
const readBar = () => { readButton.hidden = !track?.on; const label = track?.paused ? "\u25B6 carry on reading" : "\u275A\u275A pause reading"; if (readButton.textContent !== label) readButton.textContent = label; };
const halt = () => { if (track) track.moved = true; try { playing?.stop(); } catch {} };
readButton.onclick = () => { if (!track) return; lastTouch = clock; track.paused = !track.paused; if (track.paused) { halt(); speaker = null; } readBar(); };
async function follow(t, mine) { // plays from wherever the track points until it runs out
  const n = skips, over = () => mine !== take || n !== skips || track !== t;
  t.on = true; readBar();
  try {
    while (t.line < t.lines.length && !over()) {
      if (t.paused) { light(t); await rest(.15); continue; }
      const {text, sound} = t.lines[t.line], b = await sound; if (over()) break; await warm(); if (over()) break; if (t.paused) continue;
      const lengths = wordsIn(firstNames(text)).map(w => w.length + 1), total = lengths.reduce((a, c) => a + c, 0), skip = Math.min(b.duration, b.duration * lengths.slice(0, t.word).reduce((a, c) => a + c, 0) / total);
      speaker = t.who; t.moved = false; playing = audio.createBufferSource(); playing.buffer = b; playing.connect(ear); const done = new Promise(r => playing.onended = r); playing.start(0, skip);
      // the voice gives no word timings, so each word gets a share of the sentence by its length
      const t0 = audio.currentTime - skip, tick = setInterval(() => { if (dragged || t.moved || over()) return; let past = (audio.currentTime - t0) / b.duration * total, k = 0; while (k < lengths.length - 1 && past > lengths[k]) past -= lengths[k++]; t.word = k; light(t); }, 100);
      await done; clearInterval(tick); if (!t.moved && !over()) { t.line++; t.word = 0; }
    }
  } finally { if (track === t) { t.on = false; light(null); readBar(); } }
}
function jumpIn(box, span) { // true if that word belongs to what's being read
  if (!track?.on || !span) return false; const i = [...box.querySelectorAll(".w")].indexOf(span);
  for (let n = 0; n < track.lines.length; n++) { const a = placeIn(box, track.lines[n].text); if (a >= 0 && i >= a && i < a + wordsIn(firstNames(track.lines[n].text)).length) { track.line = n; track.word = i - a; track.paused = false; halt(); light(track); readBar(); return true; } }
  return false;
}
{
  let from = null, to = null; const drop = () => { from = to = null; setTimeout(() => { dragged = false; }); };
  thread.addEventListener("pointerdown", e => { if (e.target.classList?.contains("now")) from = e.target.closest(".msg"); });
  thread.addEventListener("pointermove", e => { const w = from && document.elementFromPoint(e.clientX, e.clientY)?.closest(".w"); if (!w || !from.contains(w) || (!dragged && w.classList.contains("now"))) return; dragged = true; thread.querySelector(".w.now")?.classList.remove("now"); w.classList.add("now"); to = w; });
  thread.addEventListener("pointerup", () => { const box = from, w = to; if (w) { dragged = false; jumpIn(box, w); dragged = true; } drop(); });
  thread.addEventListener("pointercancel", drop);
}
async function replay(name, text) {
  if (poem) return;
  letGo(); hush(); const mine = take, who = name.toLowerCase(), gone = () => mine !== take; wake(); setState("idle"); feel("neutral"); show(you, ""); show(said, ""); home(who === "olive");
  const parts = clipsFor(who, text) || remake(who, text); if (!parts) return show(said, "There's nothing there to read.");
  await wake(); if (gone()) return; if (mute) return show(said, "I can't play sound just now.");
  if (who === "olive") setState("talking"); menu({"stop": () => { hush(); setState("idle"); home(); }});
  const t = track = {who, lines: parts.map(([line, sound]) => ({text: line, sound})), line: 0, word: 0};
  try { await follow(t, mine); } catch { if (!gone()) show(said, "I couldn't make the sound for that."); }
  if (gone()) return; speaker = null; clearTimeout(humOff); humOff = setTimeout(cool, 8000); setState("idle"); home(who === "olive");
}
// "read that out" is handled here on the phone, so it's hands-free and costs no Claude tokens
const READ = /^\W*((ok(ay)?|olive|please|can you|could you)\W+)*(read|say) (that|it|this|the last (one|message|reply)|(what )?claude( code)?('s)?( said| reply| answer)?)( (out|loud|aloud|to me|again|please))*\W*$/i;
async function readOut(text) {
  const last = chat.findLast(([who, line]) => who !== "You" && line?.trim() && (!/claude/i.test(text) || who === "Claude"));
  if (!last) return show(said, "There's nothing to read yet.");
  await replay(...last); if (inCall && !micOff && !mic && !busy) listen();
}
// no sound kept? The PC says it again, a sentence at a time, with no Claude tokens
function remake(who, text) {
  const say = plainLine(unmark(text).replace(/https?:\/\/\S+/g, "").replace(/[•|]/g, " ")), bits = say.match(/[^.!?\n]{1,280}(?:[.!?]+|\s|$)/g)?.map(s => s.trim()).filter(s => /\w/.test(s)).slice(0, 60); if (!bits?.length) return null;
  let line = Promise.resolve(); return bits.map(b => { const sound = line = line.catch(() => {}).then(() => post("line", JSON.stringify({text: b, who}))).then(r => r.json()).then(o => decode(o.sound)); sound.catch(() => {}); return [b, sound]; });
}
async function repeatLast() {
  if (busy) return show(said, "I'm still working on your last request.");
  hush(); const mine = take; wake(); show(said, "One second..."); // the sound is woken inside the tap, so phones allow it
  try { const r = await post("chat", undefined, AbortSignal.timeout(4000)); if (r.ok) { const c = await r.json(); if (mine === take && c.history.length) chat = fromPC(c.history); } } catch {} // the PC's copy is the fullest; without it, use what's here
  if (mine !== take) return;
  const last = chat.findLast(([who, text]) => who !== "You" && text?.trim());
  if (!last) return show(said, "I haven't got a line to repeat yet.");
  replay(...last);
}
let calling = null, herLast = -99; // herLast: when she last stopped talking
function hush() { take++; const was = busy; calling?.abort(); calling = null; try { playing?.stop(); } catch {} playing = null; speaker = null; busy = false; waitNote = ""; cool(); earsOff(); stopMusic(); clearTimeout(calmDown); return was; }

async function ask(text, checkOn = null) { // checkOn: set for a check in, and is the message being checked on
  if (poem) { form.querySelector("input").value ||= checkOn ? "" : text; return; } // nothing interrupts a recording. What you typed is still in the box
  if (!checkOn && !files.length && READ.test(text)) return readOut(text);
  if (!checkOn && LOOK_AT.test(text)) text += await takeShots();
  let sent = []; const before = take; if (files.length && !checkOn) { show(said, "Sending your files..."); thinkWith = thinker(checkOn ? "quick" : brainy); waitNote = "sending your files"; try { sent = await readyFiles(); } catch (e) { waitNote = ""; setState("idle"); feel("neutral"); home(); show(said, ""); return notSent(e.message, text); } if (before !== take) return; files = files.filter(f => !sent.includes(f)); drawTray(); }
  if (quoted && !checkOn) { text = `(Replying to ${quoted.who === "You" ? "my" : NAME(quoted.who) + "'s"} message "${quoted.text}") ${text}`; quoted = null; quoteBar.hidden = true; }
  hushed = quietNext; quietNext = false; if (!checkOn) { keep.set("unsent", form.querySelector("input").value); keep.set("spoken", ""); }
  if (!checkOn) keep.set("asked", text); // so "check in" still knows what you asked after a refresh
  const interrupted = spoke; spoke = false; hush(); const mine = take, gone = () => mine !== take; busy = true; lastTouch = clock; show(you, checkOn ? `You asked: "${checkOn}"` : "You: " + text); show(said, checkOn ? "Checking in..." : ""); chat.push(["You", checkOn ? "check in" : text + (sent.length ? ` (attached: ${sent.map(f => f.name).join(", ")})` : "")]);
  const brain = brainy; thinkWith = thinker(brain); waitNote = "formulating a response"; let looking = false; // looking: she's said she's searching her memory
  setState("thinking"); feel("thinking"); menu({"stop": cutOff}); paint(); await wake(); if (gone()) return; stayAwake();
  const lines = [], bell = {}; let ended = false, reply = null, total = null; const ring = () => bell.go?.(), next = () => new Promise(r => { bell.go = r; });
  calling = new AbortController();
  let skipped = false; const skip = () => { skipped = spoke = true; skips++; earsOff(); try { playing?.stop(); } catch {} playing = null; speaker = null; unrest?.(); show(said, "Olive: " + reply[1]); menu({"stop": cutOff, "yes": sayYes}); };
  const reading = (async () => {
    try {
      const r = await post("ask", JSON.stringify({text, brain, interrupted, files: sent.map(f => f.id)}), calling.signal); if (!r.ok) { lines.push({problem: (await r.json().catch(() => null))?.problem || `The PC turned it down (error ${r.status}).`}); ended = true; return ring(); } const from = r.body.getReader(), words = new TextDecoder(); let buf = "";
      for (;;) { const {done, value} = await from.read(); if (done) break; buf += words.decode(value, {stream: true}); const rows = buf.split("\n"); buf = rows.pop(); for (const row of rows) { const o = JSON.parse(row); if (o.model && !gone()) { thinkWith = o.model; keep.set("model-" + brain, o.model); } if (o.say) { o.ready = mute ? null : decode(o.sound); o.ready?.catch(() => {}); keepClip("olive", o.say, o.ready); delete o.sound; lines.push(o); } else if (o.done) total = o.done; else if (o.show || o.job || o.code) lines.push(o); else if (o.problem) lines.push({problem: o.problem}); ring(); } }
    } catch { if (!gone()) lines.push({problem: "I can't reach the PC. Is it awake?"}); }
    ended = true; ring();
  })();
  while (!gone()) {
    const o = lines.shift(); if (!o) { if (ended) break; waitNote = looking ? "searching" : "formulating a response"; paint(); await next(); continue; }
    if (o.show) { showMe(o.show); continue; } if (o.job) { keep.set("job-line", text); checkJobs(); continue; } if (o.code) { if (!checkOn) compose(o.code); continue; }
    if (o.problem) { waitNote = ""; setState("idle"); feel("dead"); show(said, "Olive: " + o.problem); settle(7); if (!reply) { chat.pop(); if (!checkOn) notSent(o.problem, text, sent); } break; }
    looking = /let me think back/i.test(o.say);
    if (state !== "talking") { setState("talking"); menu({"stop": cutOff, "skip": skip, "yes": sayYes}); } feel(o.mood); if (reply) reply[1] += " " + o.say; else chat.push(reply = ["Olive", o.say]);
    if (skipped || hushed) { show(said, "Olive: " + reply[1]); continue; } // the rest is written, not spoken
    waitNote = !mute ? "generating voice" : ended ? "" : "formulating a response"; paint();
    show(said, "Olive: " + o.say); await Promise.race([earsOpen(mine), rest(3)]); // opening the mic can interrupt the phone's sound, so it goes first
    if (gone()) break; if (skipped || hushed) { show(said, "Olive: " + reply[1]); continue; }
    await speak(o.say, o.ready, mine);
  }
  if (gone()) return; waitNote = ""; paint(); earsOff(); await reading; if (gone()) return; clearTimeout(humOff); humOff = setTimeout(cool, 8000); busy = false; calling = null; lastTouch = clock; if (total) usage(total); if (state !== "idle") { setState("idle"); settle(feeling === "dead" ? 5 : 3); } home(!!reply);
  if ((handsFree && !hushed || inCall) && reply && !micOff) { await rest(.3); if (!gone() && !mic) listen(); }
}
function cutOff() { spoke = state === "talking"; hush(); post("stop").catch(() => {}); setState("idle"); feel("neutral"); show(said, "Go on, I'm listening when you are."); home(); if (inCall && !micOff) listen(); }

// "check in" shows your last message and pokes Olive with it, so she can say where things stand without doing it again
const POKE = "[check in]";
const fromPC = history => history.map(([w, s]) => w === "Them" ? ["You", s.includes(POKE) ? "check in" : s] : w === "Marple" || /^Marple:/i.test(s) ? ["Marple", s.replace(/^Marple:\s*/i, "")] : w === "Claude Code" ? ["Claude", unmark(s)] : ["OpenCode", "Muse", "Sonnet"].includes(w) ? [w, unmark(s)] : ["Olive", s]);
let checking = false;
async function checkIn() {
  if (busy) return show(said, "I'm still working on your last request.");
  if (checking) return;
  checking = true;
  try {
    const mine = take; show(said, "Checking in..."); let c;
    try { const r = await post("chat", undefined, AbortSignal.timeout(10000)); if (!r.ok) throw 0; c = await r.json(); } catch { if (mine === take) show(said, "I can't reach the PC. Is it awake?"); return; }
    if (mine !== take) return;
    await Promise.race([Promise.resolve(checkJobs()).catch(() => {}), rest(2)]); if (mine !== take) return;
    const asked = keep.get("asked", ""), i = c.history.findLastIndex(([w, s]) => w === "Them" && !s.includes(POKE) && s.includes(asked));
    if (c.history.length) { chat = fromPC(c.history); usage(c); }
    const request = asked || (i < 0 ? "" : c.history[i][1]), after = i < 0 ? [] : c.history.slice(i + 1), end = after.findIndex(([w]) => w === "Them");
    const answer = after.slice(0, end < 0 ? after.length : end).map(([, s]) => s).join(" ");
    const jobs = opened().filter(w => isApproval(w) || w.hasAttribute("data-working") || /mabel|marple|claude/i.test(w.name)).map(w => `${w.name}${isApproval(w) && !w.state ? " (waiting for my yes)" : ""}: ${w.querySelector(".body")?.textContent.slice(0, 200) || ""}`);
    if (!request && !jobs.length) return show(said, "I can't find any request waiting for an answer.");
    checking = false; // from here "busy" guards against a second tap
    await ask(`${POKE} This is my check in button, not a new request. Don't do, redo or start anything, and write no job or code tags. Briefly tell me where things stand. If work was interrupted or lost, end by asking whether to carry it on, so I can just say yes.\nMy last message: ${request ? `"${request.slice(0, 1500)}"` : "none found"}\nThe PC's record of it: ${i < 0 ? "not there" : answer ? `answered with "${answer.slice(0, 600)}"` : "received, no reply yet"}\nMarple and Claude Code cards on my screen: ${jobs.join(" | ") || "none"}`, request || "nothing found");
  } finally { checking = false; }
}

// check in and Claude Code's last request, one tap each. They have their own row, so nothing can swap them away
function tapCheckIn() {
  if (delivering) return show(said, "I'm still working on your last request."); // your words are still on their way
  wake(); if (mic) { letGo(); setState("idle"); home(); } checkIn();
}
{
  const row = el("div"); row.id = "quick";
  const add = (name, run) => { const b = el("button", "", name); b.type = "button"; b.onclick = () => { lastTouch = clock; run(); }; row.append(b); };
  add("check in", tapCheckIn);
  add("last request", () => showLast());
  add("repeat that", () => { letGo(); if (!busy && !party && !tune) home(); repeatLast(); });
  nav.before(row);
  // --floor is how much of the screen the buttons and everything under them take, so big cards can stop above them
  const floor = () => document.body.style.setProperty("--floor", `${Math.round(innerHeight - row.getBoundingClientRect().top) + 6}px`);
  if (window.ResizeObserver) { const seen = new ResizeObserver(floor); for (const e of [document.body, row, nav, form, foot]) seen.observe(e); } addEventListener("resize", floor); setInterval(floor, 1000);
}

// "yes" is only a chat reply, the same as typing it. It never approves a waiting change.
async function sayYes() {
  letGo();
  if (busy) { spoke ||= state === "talking"; hush(); const mine = take; await post("stop").catch(() => {}); if (mine !== take) return; } // stop lands first, so it can't cut off the new reply
  ask("yes");
}

// ---------- talking over her ----------
// While she talks, the mic listens for you. Nothing from it is sent anywhere unless you cut in.
function earsOff() { barge?.close?.(); barge = null; }
async function earsOpen(mine) {
  if (barge || !bargeIn || !micOk || mute || micOff || hushed || document.hidden && !inCall) return; const waiting = barge = {};
  const m = await openMic(true, true); if (barge !== waiting || mine !== take) return m?.close(); barge = m; if (!m) return;
  const out = new Float32Array(1024), rms = a => Math.sqrt(a.reduce((s, x) => s + x * x, 0) / a.length);
  let bits = [], echoes = [], floor = .01, leak = 0, hers = 0, heard = 0, voiced = 0, run = 0, gap = 0, check = null; // check: a sound that might be you, while the PC writes it down
  // loud isn't enough, because her own voice can be loud too: she only stops if the words aren't hers
  const weigh = async () => {
    let text = null; try { const r = await Promise.race([post("hear", wav(bits.slice(check.from))), rest(4)]); if (r?.ok) text = (await r.json()).text; } catch {}
    if (barge !== m) return; if (text !== null && onlyHer(text)) { check = null; voiced = run = gap = 0; return; }
    const before = bits.slice(check.from); barge = null; spoke = true; post("stop").catch(() => {}); listen(m, before); // nothing you said meanwhile is lost
  };
  m.tape.port.onmessage = ({data}) => {
    if (barge !== m) return; bits.push(data); if (bits.length > 200 && !check) bits.shift();
    ear.getFloatTimeDomainData(out); const o = rms(out), s = rms(data); hers = Math.max(o, hers * .985); // her recent loudness, allowing for the speaker's delay
    if (hers < .01) { floor = s < floor ? mix(floor, s, .05) : floor * 1.0004; if (!heard) return; } // nothing to talk over until she has started
    else if (heard < 9600) { heard += data.length; if (hers > .02) echoes.push(s / hers); if (heard >= 9600) { leak = Math.min(.5, echoes.sort((a, b) => a - b)[Math.floor(echoes.length * .75)] || 0); if (clearSound && leak > .05) earsOff(); } return; } // clear sound has nothing to cancel the echo, so on a loudspeaker she'd interrupt herself // first, learn how much of her own voice usually comes back, ignoring the odd spike
    const loudEnough = s > Math.max(clearSound ? .012 : .025, floor * 4, Math.min(.12, hers * leak * 1.6)); // never ask you to shout
    if (loudEnough) { voiced += data.length; gap = 0; } else gap += data.length;
    if (gap > 3200) voiced = run = 0; else if (voiced) run += data.length;
    if (check) { check.more += data.length; if (!check.sent && (check.more >= 11200 || gap > 6400)) { check.sent = true; weigh(); } return; } // a second or so, enough to tell what was said
    if (voiced < 4800) return; // about a third of a second of you, so a cough or a clink won't do it
    check = {from: Math.max(0, bits.length - Math.ceil((run + 4800) / data.length)), more: 0};
  };
}
// true if what came through the mic is only what she's saying herself, or no words at all
function onlyHer(text) {
  const words = s => s.toLowerCase().replace(/['’]/g, "").match(/[a-z0-9]+/g) || [];
  const said = words([chat.findLast(([w]) => w !== "You")?.[1] || "", ...(track?.lines.map(l => l.text) || [])].join(" ")), mine = words(text), known = new Set(said), pairs = new Set(said.map((w, i) => w + " " + said[i + 1]));
  if (mine.length < 3) return mine.every(w => known.has(w)); // "stop" or "wait" still cuts in, unless she just said it
  return mine.slice(1).filter((w, i) => pairs.has(mine[i] + " " + w)).length / (mine.length - 1) >= .4; // her words come back in her order
}

// ---------- the call: hang up, mute, and bigger or smaller ----------
// One microphone stream is held for the whole call. Opening and closing it each turn made phones flip between
// call sound and media sound. Muting switches it off at the source; hanging up lets it go completely.
let inCall = false, held = null, hushed = false, quietNext = false, delivering = false, clearSound = keep.get("clear-sound", "yes") === "yes";
const mics = new Set(), letLineGo = () => { held?.getTracks().forEach(t => t.stop()); held = null; };
let micOff = keep.get("mic-off", "no") === "yes"; // remembered, so an update can't quietly unmute you
const DRAWN = {mic: '<path d="M9 5a3 3 0 0 1 6 0v6a3 3 0 0 1-6 0zM5 11a7 7 0 0 0 14 0M12 18v4M8 22h8"/>', off: '<path d="M9 5a3 3 0 0 1 6 0v6a3 3 0 0 1-6 0zM5 11a7 7 0 0 0 14 0M12 18v4M8 22h8M3 3l18 18"/>', hang: '<path d="M3 15c-1-5 4-8 9-8s10 3 9 8l-5-1v-3c-2-1-6-1-8 0v3z"/>', grow: '<path d="M14 4h6v6M20 4l-7 7M10 20H4v-6M4 20l7-7"/>', shrink: '<path d="M20 10h-6V4M14 10l7-7M4 14h6v6M10 14l-7 7"/>', menu: '<path d="M4 7h16M4 12h16M4 17h16"/>'};
const bar = el("div"), barButton = (id, run) => { const b = el("button"); b.id = id; b.type = "button"; b.onclick = run; return b; };
const face = (b, drawing, label, word = "") => { b.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true">${DRAWN[drawing]}</svg>`; if (word) b.append(el("span", "", word)); b.setAttribute("aria-label", label); b.title = label; };
const micButton = barButton("mute", () => {
  lastTouch = clock; micOff = !micOff; keep.set("mic-off", micOff ? "yes" : "no"); barLook(); held?.getAudioTracks().forEach(t => { t.enabled = !micOff; });
  if (!micOff) { if (mic) resumeTurn(mic); else if (busy && state === "talking") earsOpen(take); else if (inCall && !busy && !delivering) listen(); return; }
  earsOff(); if (mic) pauseTurn(mic); for (const m of [...mics]) if (m !== mic) m.close();
  party = null;
}), hangButton = barButton("hang", () => hangUp()), viewButton = barButton("grow", () => { view = view === "big" ? "small" : "big"; keep.set("view", view); for (const n in roost) roost[n].away = null; barLook(); applyView(); }), menuButton = barButton("extras", () => { lastTouch = clock; menuSheet ? closeMenu() : openMenu(); });
function barLook() {
  hangButton.hidden = !inCall; try { window.OliveApp?.call(inCall || !!poem); } catch {} /* the Android app keeps the call going in the background */ face(hangButton, "hang", "hang up, and send what you've said"); face(micButton, micOff ? "off" : "mic", micOff ? "microphone muted, tap to unmute" : "microphone on, tap to mute", micOff ? "muted" : ""); micButton.setAttribute("aria-pressed", micOff);
  face(viewButton, view === "big" ? "shrink" : "grow", view === "big" ? "smaller pigeon, more messages" : "bigger pigeon"); face(menuButton, "menu", "menu");
}
const nudge = () => micButton.animate?.([{scale: 1}, {scale: 1.25}, {scale: 1}], 450); // for when you ask to talk while muted
// "I'm done" sits beside hang up: it sends what you've said and the call carries on
const doneButton = barButton("done", () => { lastTouch = clock; finish(); }); doneButton.textContent = "I'm done"; doneButton.hidden = true; setInterval(() => { doneButton.hidden = !mic; }, 200);
bar.id = "callbar"; bar.append(doneButton, hangButton, menuButton, micButton, viewButton); room.append(bar); barLook(); // bottom right: hang up goes first, so the others never shift
{ const i = form.querySelector("input"); i.addEventListener("focus", () => { typing = narrow(); applyView(); }); i.addEventListener("blur", () => setTimeout(() => { typing = false; applyView(); }, 250)); i.addEventListener("input", () => { if (!mic) keep.set("unsent", i.value); }); }
// stops listening without losing anything: whatever you'd said goes in the message box
function letGo() {
  const m = mic; if (!m) return; const text = [...m.parts, m.words].filter(Boolean).join(" ").trim(); mic = null; m.close(); if (!text) return keep.set("unsent", form.querySelector("input").value);
  keep.set("failed", [keep.get("failed", ""), text].filter(Boolean).join(" ")); keep.set("spoken", "");
}
function hangUp(why = "") {
  if (poem) return poem.finish?.();
  const had = !!mic && !!(mic.words || mic.heard || mic.parts.some(Boolean)), going = busy || delivering;
  if (had && !why && !mic.gone) { // what you've said goes, the call ends, and the answer comes in writing
    inCall = false; quietNext = true; earsOff(); barLook(); finish().finally(() => { for (const m of [...mics]) m.close(); letLineGo(); cool(); }); return show(said, "Call ended. I've sent what you said, and I'll write the answer here.");
  }
  inCall = false; letGo(); earsOff();
  if (delivering) quietNext = true; // what you said still gets sent, and the answer comes in writing
  if (busy) { hushed = true; skips++; try { playing?.stop(); } catch {} speaker = null; unrest?.(); } else if (!delivering) { hush(); setState("idle"); feel("neutral"); show(you, ""); home(); }
  for (const m of [...mics]) m.close(); letLineGo(); if (!going) cool(); barLook(); show(said, why || (had ? "Call ended. What you'd said is there as a message that didn't send." : going ? "Call ended. I'll write the rest here." : "Call ended."));
}
// something to tell you: only when nobody's mid-sentence. In a call she's always listening, so a silent mic counts as free
const free = () => !poem && !busy && !delivering && !party && !tune && (!document.hidden || inCall) && (mic ? !mic.any && !mic.words && !mic.parts.length : state === "idle");
const afterNews = () => { home(); if (inCall && !micOff) listen(); };

// ---------- your voice: written down while you're still talking ----------
async function getLine(tidy) {
  if (held?.tidy === tidy && held.getAudioTracks()[0]?.readyState === "live") return held;
  const s = await navigator.mediaDevices.getUserMedia({audio: {channelCount: 1, echoCancellation: tidy, noiseSuppression: tidy, autoGainControl: tidy}}); s.tidy = tidy; if (inCall) { letLineGo(); held = s; } return s;
}
async function openMic(tidyUp, quietly = false) {
  if (micOff) return null;
  const ctx = new AudioContext({sampleRate: 16000}); let stream;
  try {
    await ctx.resume(); await ctx.audioWorklet.addModule(URL.createObjectURL(new Blob(['registerProcessor("tape", class extends AudioWorkletProcessor { process(i) { if (i[0][0]) this.port.postMessage(i[0][0].slice()); return true; } })'], {type: "text/javascript"})));
    stream = await getLine(tidyUp && !clearSound); // any tidying puts Android into call sound
  } catch (e) { ctx.close(); if (quietly) return null; show(said, e.name === "NotAllowedError" ? "I need permission to use the microphone. Tap the icon next to the web address to allow it." : "I couldn't open the microphone. You can type to me instead."); feel("confused"); settle(4); return null; }
  const from = ctx.createMediaStreamSource(stream), n = ctx.createAnalyser(), tape = new AudioWorkletNode(ctx, "tape"); n.fftSize = 1024; from.connect(n); from.connect(tape); micOk = true;
  const handle = {ctx, ear: n, buf: new Float32Array(1024), tape, close() { if (!mics.delete(handle)) return; if (stream !== held) stream.getTracks().forEach(t => t.stop()); ctx.close(); }};
  stream.getAudioTracks()[0].addEventListener("ended", () => { if (held === stream) held = null; if (mic && mic.tape === tape) { mic.gone = true; pauseTurn(mic); } });
  mics.add(handle); if (micOff) { handle.close(); return null; } return handle; // muted while it was opening
}
function wav(chunks) {
  const n = chunks.reduce((a, c) => a + c.length, 0), b = new DataView(new ArrayBuffer(44 + n * 2)), put = (o, s) => [...s].forEach((c, i) => b.setUint8(o + i, c.charCodeAt(0)));
  put(0, "RIFF"); b.setUint32(4, 36 + n * 2, true); put(8, "WAVEfmt "); b.setUint32(16, 16, true); b.setUint16(20, 1, true); b.setUint16(22, 1, true); b.setUint32(24, 16000, true); b.setUint32(28, 32000, true); b.setUint16(32, 2, true); b.setUint16(34, 16, true); put(36, "data"); b.setUint32(40, n * 2, true);
  let o = 44; for (const c of chunks) for (const x of c) { b.setInt16(o, clamp(x, -1, 1) * 32767, true); o += 2; } return b.buffer;
}
// asking to talk while muted never unmutes by itself: the button changes, and a second press does it
function askUnmute() {
  const b = [...nav.querySelectorAll("button")].find(x => x.dataset.name === "talk to Olive" || x.dataset.armed); nudge(); if (!b) return;
  if (b.dataset.armed) { const was = inCall; micButton.onclick(); if (!was && !mic) listen(); return; }
  b.dataset.armed = "yes"; b.classList.add("armed"); b.textContent = "press again to unmute"; navigator.vibrate?.(60);
  setTimeout(() => { if (b.isConnected && micOff) { delete b.dataset.armed; b.classList.remove("armed"); b.textContent = b.dataset.name; } }, 5000);
}
async function listen(already = null, before = []) { // both are only used when you talk over her
  if (poem) return; if (micOff) return askUnmute();
  inCall = true; barLook(); const cut = spoke; hush(); spoke = cut; const mine = take; lastTouch = clock; feel("neutral"); show(you, ""); show(said, "One second..."); menu({"cancel": quit}); wake().then(() => { if (inCall && !mute) { warm().catch(() => {}); stayAwake(); } });
  const m = already || await openMic(true); if (mine !== take) return m?.close(); if (!m) { if (micOff) { show(said, ""); nudge(); } else { inCall = false; barLook(); } return home(); }
  const length = before.reduce((a, c) => a + c.length, 0), cutIn = length > 0;
  mic = Object.assign(m, {nearHer: cutIn || clock - herLast < 2.5, bits: before.slice(), length, quiet: 0, floor: .01, heard: cutIn, any: cutIn, voiced: cutIn ? 4800 : 0, paused: false, parts: [], jobs: [], all: [], kept: [], fresh: before.slice(), words: "", stretch: newStretch(), since: clock}); setState("listening"); turnMenu(m);
  m.takeIn = ({data}) => {
    if (mic !== m || m.paused) return; if (!m.alive) m.alive = data.some(x => Math.abs(x) > .0002); m.bits.push(data); m.fresh.push(data); m.length += data.length; if (m.fresh.length > 24) sendLive(m); let s = 0; for (const x of data) s += x * x; s = Math.sqrt(s / data.length); m.floor = s < m.floor ? mix(m.floor, s, .05) : m.floor * 1.0004;
    if (s > Math.max(clearSound ? .003 : .006, Math.min(.02, m.floor * 3))) { m.quiet = 0; m.voiced = (m.voiced || 0) + data.length; if (m.voiced > 2400) m.heard = m.any = true; } else m.quiet += data.length;
    if (m.quiet > 9600 && m.length > 48000 && m.heard) snip(m, 30); // a natural pause: write down what we have so far
    if (m.length > 16000 * 14 && m.heard) snip(m, 12); // no pause for a while: cut anyway, so it stays quick
    while (!m.heard && !m.words && m.length > 16000 * 30) m.length -= m.bits.shift().length; // half a minute of nothing: keep only the recent part
    if (m.any && m.quiet > 16000 * (!window.olivePanel && (document.hidden || window.oliveAway) ? 3.5 : handsFree ? 2.2 : 1e9)) finish(); /* away from the page there is no button to tap, so a pause does it */ else if (clock - m.since > 1200) { if (m.any) finish(); else hangUp("It went quiet, so I hung up."); }
  };
  m.tape.port.onmessage = m.takeIn; checkHearing(m);
}
// a microphone can open and then send nothing but silence, often just after a reload, so check and reconnect it once
function checkHearing(m, again = false) {
  m.alive = false;
  setTimeout(async () => {
    if (mic !== m || m.paused || m.gone) return;
    if (m.alive) { if (again) show(said, "Mic reconnected. Go ahead."); return; }
    const failed = () => { navigator.vibrate?.([200, 100, 200]); hangUp("Your mic isn't hearing anything, so I've ended the call. Tap to try again, or close the app and reopen it."); };
    if (again) return failed();
    navigator.vibrate?.(200); show(said, "Your mic isn't hearing anything. Reconnecting it, hang on...");
    m.close(); letLineGo(); const h = await openMic(true); if (mic !== m) return h?.close(); if (!h) return failed();
    Object.assign(m, {ear: h.ear, buf: h.buf, tape: h.tape, close: () => h.close()}); h.tape.port.onmessage = m.takeIn; checkHearing(m, true);
  }, 3000);
}
const turnMenu = m => { show(said, handsFree ? "I'm listening. I'll answer when you pause." : "I'm listening. Tap when you're done."); menu({"I'm done": finish, "cancel": quit, "yes": sayYes}); };
// muting mid-turn, or the phone taking the microphone away, only pauses: everything so far is kept
function pauseTurn(m) { if (mic !== m) return; if (!m.paused) m.since -= clock; m.paused = true; const some = m.words || m.parts.some(Boolean); if (m.typing && !m.gone) { show(said, some ? "I've stopped listening and kept your words. Add to them, or send them as they are." : "I've stopped listening while you type."); return menu({"keep talking": () => resumeTurn(m), "I'm done": finish, "cancel": quit}); } show(said, m.gone ?"Your phone took the microphone away. I've kept what you said." : some ? "Muted. I've kept what you've said so far." : "Muted."); menu({...(m.gone ? {"carry on": () => resumeTurn(m)} : {}), "I'm done": finish, "cancel": quit}); }
async function resumeTurn(m) {
  if (mic !== m || !m.paused) return;
  if (m.gone) { const h = await openMic(true); if (!h) return; if (mic !== m) return h.close(); m.close(); Object.assign(m, {ear: h.ear, buf: h.buf, tape: h.tape, close: () => h.close(), gone: false}); h.tape.port.onmessage = m.takeIn; }
  m.paused = m.typing = false; m.since += clock; m.quiet = 0; m.any = false; turnMenu(m); // hands-free waits until you've spoken again
}
const newStretch = () =>Math.random().toString(36).slice(2), heardSoFar = m => { const text = [...m.parts, m.words].filter(Boolean).join(" "); show(you, "You: " + text); if (mic === m || m.finishing) keep.set("spoken", text); }; // kept as you go, so a refresh or a crash can't lose it
async function sendLive(m) { // rough words, about five times a second
  if (m.sending || !m.fresh.length) return; m.sending = true; const bits = m.fresh, name = m.stretch; m.fresh = [];
  try { const r = await fetch("live", {method: "POST", headers: {"X-Olive": "1", "X-Stretch": name}, body: wav(bits).slice(44)}); if (r.ok) { const {text} = await r.json(); if (name === m.stretch && mic === m && text) { m.words = text; m.heard = m.any = true; heardSoFar(m); } } } catch {} m.sending = false;
}
// Each stretch is written down properly by the PC. If that comes back empty the rough words stand, and if the PC can't be reached the sound is kept.
async function writeDown(m, i, chunk) {
  for (let go = 1; go < 4; go++) try { const r = await post("hear", wav(chunk)); if (!r.ok) throw 0; const text = (await r.json()).text.trim(); if (text) m.parts[i] = text; if (mic === m || m.finishing) heardSoFar(m); return; } catch { await rest(go * .5); }
  m.kept.push([i, chunk]);
}
function snip(m, spare = 0) {
  const chunk = m.bits.slice(0, m.bits.length - spare || undefined), i = m.all.length; m.bits = spare ? m.bits.slice(-spare) : []; m.length = m.bits.reduce((a, c) => a + c.length, 0); const worth = m.heard || m.words; m.heard = false; m.voiced = 0; const rough = m.words; m.words = ""; m.stretch = newStretch(); m.fresh = m.bits.slice(); if (!worth || !chunk.length) return; m.parts[i] = rough;
  m.all.push(chunk); m.jobs.push(writeDown(m, i, chunk));
}
const quit = () => { mic?.close(); mic = null; keep.set("spoken", ""); keep.set("unsent", form.querySelector("input").value); hush(); setState("idle"); show(said, ""); show(you, ""); home(); };
// ---------- her own voice, heard through a loudspeaker ----------
// Takes words off the front of what was heard if they're what she'd just been saying. Only used when you spoke over her, or straight after her.
function withoutEcho(text) {
  const plain = w => w.toLowerCase().replace(/[^a-z0-9]/g, ""), hers = (chat.findLast(([w]) => w !== "You")?.[1] || "").split(/\s+/).map(plain).filter(Boolean).slice(-160), all = text.split(/\s+/), heard = all.map(plain);
  const same = (a, b) => a === b || a.length > 2 && b.length > 2 && (a.startsWith(b) || b.startsWith(a)); let at = -1, hits = 0, cut = 0;
  for (let n = 0; n < heard.length; n++) { // walks through both in order, allowing the odd misheard word
    let i = -1; for (let k = at + 1; k < Math.min(hers.length, at < 0 ? hers.length : at + 7); k++) if (heard[n] && same(heard[n], hers[k]) && (at >= 0 || same(heard[n + 1] || "", hers[k + 1] || "-"))) { i = k; break; }
    if (i >= 0) { at = i; hits++; if (hits >= 4 && hits / (n + 1) >= .5) cut = n + 1; } else if (n - cut > 6 && n > 8) break;
  }
  const end = heard.filter(Boolean); if (end.length >= 3 && end.length <= hers.length && hers.slice(-end.length).every((w, i) => same(w, end[i]))) return ""; // just the last few words of hers, trailing in
  return cut ? all.slice(cut).join(" ").replace(/^[\s.,!?]+/, "") : text;
}
const louder = chunk => { let top = 0; for (const c of chunk) for (const x of c) top = Math.max(top, Math.abs(x)); return top > .0005 ? chunk.map(c => c.map(x => x * .7 / top)) : null; };
async function finish() {
  const m = mic; if (!m) return; await rest(.12); if (mic !== m) return; mic = null; m.finishing = delivering = true; m.close(); if (m.bits.length > 40) m.heard = true; const whole = m.all.length ? null : m.bits.slice(); snip(m); await deliver(m, whole);
}
async function deliver(m, whole = null) {
  const mine = take, gone = () => mine !== take; delivering = true; setState("thinking"); feel("thinking"); show(said, ""); menu({"cancel": quit}); thinkWith = thinker(brainy); waitNote = "processing your words"; paint(); await Promise.all(m.jobs.splice(0)); if (gone()) { delivering = false; return; }
  if (m.kept.length) { waitNote = ""; delivering = false; quietNext = false; setState("idle"); feel("confused"); settle(4); show(said, "I can't reach the PC. I've kept your recording, so nothing's lost."); return menu({"try again": () => { m.jobs = m.kept.splice(0).map(([i, c]) => writeDown(m, i, c)); deliver(m); }, "throw it away": quit}); }
  let text = m.parts.filter(Boolean).join(" ").trim(); const loud = !text && whole && louder(whole); if (loud) { await writeDown(m, 0, loud); if (gone()) { delivering = false; return; } text = (m.parts[0] || "").trim(); } // very quiet? turn it up and listen again
  delivering = false; if (text && m.nearHer) { const mineOnly = withoutEcho(text); if (mineOnly !== text && !/\w{2}/.test(mineOnly) && !m.extra) { waitNote = ""; quietNext = false; keep.set("unsent", ""); setState("idle"); feel("neutral"); home(); show(said, "That was only me, coming back through your mic. Go ahead."); if (inCall && !micOff) listen(); return; } text = mineOnly; } text = [text, m.extra].filter(Boolean).join(" "); if (text) return ask(text); waitNote = ""; quietNext = false; setState("idle"); feel("confused"); settle(4); home(); show(said, "I couldn't make out any words. Is the right microphone picking you up?");
}
// typing while there are spoken words waiting adds to them, so neither gets stranded
const sendTyped = text => { const m = mic; if (m && (m.words || m.parts.some(Boolean) || m.heard)) { m.extra = text; finish(); } else { letGo(); ask(text); } };
form.onsubmit = e => { e.preventDefault(); const i = form.querySelector("input"), text = i.value.trim(); if (!text) return; i.value = ""; i.blur(); sendTyped(text); };
// while something is attached, the text box says a message can go with it
if (!form.querySelector("button")) { const b = document.createElement("button"); b.textContent = "send"; form.append(b); }
const hint = form.querySelector("input").placeholder; let attached = false;
new MutationObserver(() => {
  const tray = $("#tray"), now = !!tray && !tray.hidden && files.length > 0; if (now === attached) return; attached = now;
  const i = form.querySelector("input"); i.placeholder = now ? "add a message (optional)" : hint;
}).observe(document.body, {subtree: true, childList: true, attributes: true, attributeFilter: ["hidden"]});

// ---------- dancing: to your music through the microphone, or to a little tune of her own ----------
async function dance() {
  hush(); const mine = take; await wake(); if (mine !== take) return; setState("idle"); beat.pos = 0; beat.gap = .52; feel("dancing"); show(you, "");
  show(said, "Put some music on near your phone, or I'll hum one of mine."); menu({"stop dancing": stopDance, "hum one": () => ownTune()});
  const m = await openMic(false); if (mine !== take || party || tune || feeling !== "dancing") return m?.close(); if (!m && micOff) return show(said, "Your mic is muted, so I can't hear your music. Unmute, or play one of mine."); if (!m) { feel("dancing"); clearTimeout(calmDown); return ownTune(); }
  party = listenTo(m.ear, () => m.close());
}
const listenTo = (n, close) => { n.fftSize = 1024; n.smoothingTimeConstant = .2; return {ear: n, close, now: new Uint8Array(512), was: new Uint8Array(512), mean: 0, hits: []}; };
async function ownTune() { party?.close(); party = null; show(said, "Here's one of mine."); await wake(); return playTune(); }
function keepTime(dt) {
  if (tune) { beat.pos = Math.max(0, (audio.currentTime - tune.start) / tune.gap); return; }
  if (party) {
    const p = party; p.ear.getByteFrequencyData(p.now); let rise = 0; for (let i = 2; i < 220; i++) rise += Math.max(0, p.now[i] - p.was[i]) * (i < 14 ? 3 : 1); p.was.set(p.now); const big = rise > p.mean * 1.9 + 260; p.mean = mix(p.mean, rise, .06);
    const last = p.hits.at(-1) ?? -9; if (big && clock - last > .27) { let gap = clock - last; if (gap < 2) { while (gap > .76) gap /= 2; while (gap < .36) gap *= 2; beat.gap = mix(beat.gap, gap, .18); } p.hits.push(clock); if (p.hits.length > 8) p.hits.shift(); const off = beat.pos - Math.round(beat.pos); beat.pos -= off * .4; if (p.hits.length === 5) show(said, "Oh, I like this one."); }
  }
  beat.pos += dt / beat.gap;
}
function playTune() { // a small house loop made from scratch: kick, hat, bass and chords
  if (mute) return; const gap = 60 / 118, t = tune = {gap, start: audio.currentTime + .1, n: 0}, bus = audio.createGain(); bus.gain.value = .55; bus.connect(ear); t.bus = bus; show(said, "This one's mine.");
  const tone = (type, f, at, len, vol, to) => { const o = audio.createOscillator(), a = audio.createGain(); o.type = type; o.frequency.setValueAtTime(f, at); if (to) o.frequency.exponentialRampToValueAtTime(to, at + len); a.gain.setValueAtTime(vol, at); a.gain.exponentialRampToValueAtTime(.001, at + len); o.connect(a); a.connect(bus); o.start(at); o.stop(at + len); };
  const hiss = audio.createBuffer(1, 2400, audio.sampleRate), h = hiss.getChannelData(0); for (let i = 0; i < h.length; i++) h[i] = (Math.random() * 2 - 1) * (1 - i / h.length) ** 3; const roots = [55, 55, 65.4, 49];
  t.timer = setInterval(() => { while (t.start + t.n * gap / 2 < audio.currentTime + .3) { const at = t.start + t.n * gap / 2, half = t.n % 2, r = roots[Math.floor(t.n / 8) % 4]; if (!half) tone("sine", 130, at, .22, .9, 42); else { const s = audio.createBufferSource(), a = audio.createGain(); s.buffer = hiss; a.gain.value = .22; s.connect(a); a.connect(bus); s.start(at); } if (t.n % 8 !== 0) tone("triangle", r * (t.n % 3 === 2 ? 2 : 1), at, .2, .5); if ([1, 4, 7].includes(t.n % 8)) for (const k of [4, 4.8, 6]) tone("sawtooth", r * k, at, .16, .05); t.n++; } }, 80);
}
function stopMusic() { party?.close(); party = null; if (tune) { clearInterval(tune.timer); tune.bus.disconnect(); tune = null; } }
function stopDance() { hush(); show(said, ""); feel("proud"); settle(3); home(); }

// ---------- a picture of the app as it looks now, for "do you see this?" ----------
// A web page can't screenshot a phone, so this redraws its own contents as an image. Web pages shown inside windows are left out.
const LOOK_AT = /\b((take|grab|send|get) (me )?(a )?screen ?shot|(do|can) you see (this|that|what i)|look(ing)? at (this|that) (bug|issue|problem|glitch|on (the |my )?screen)|look(ing)? at what('s| is) on (the |my )?screen)\b/i;
// the app as it looks. Returns "" or what went wrong
async function takeShots() {
  let wrong = "";
  if (files.length < 5) try { addFiles([await snapshot()]); } catch (e) { console.warn(e); wrong += " (The screenshot didn't work.)"; }
  return wrong;
}
async function snapshot() {
  await Promise.race([new Promise(r => requestAnimationFrame(() => r())), rest(1)]); // just after the birds are drawn, or they'd come out blank
  const W = innerWidth, H = innerHeight, page = document.documentElement, copy = page.cloneNode(true), real = page.querySelectorAll("*"), twin = copy.querySelectorAll("*");
  const picture = (from, to, src) => { const i = document.createElement("img"); for (const a of to.attributes) i.setAttribute(a.name, a.value); i.src = src; i.style.width = from.offsetWidth + "px"; i.style.height = from.offsetHeight + "px"; to.replaceWith(i); };
  real.forEach((a, n) => {
    const b = twin[n];
    if (a.scrollTop && b.firstElementChild) b.firstElementChild.style.marginTop = -a.scrollTop + "px";
    if (a.tagName === "INPUT" && a.type !== "file") b.setAttribute("value", a.value);
    if (a.tagName === "TEXTAREA") b.textContent = a.value;
    try {
      if (a.tagName === "CANVAS") picture(a, b, a.toDataURL());
      if (a.tagName === "IMG" && a.naturalWidth) { const c = document.createElement("canvas"); c.width = a.naturalWidth; c.height = a.naturalHeight; c.getContext("2d").drawImage(a, 0, 0); b.setAttribute("src", c.toDataURL()); }
    } catch {} // a picture from another site can't be copied
  });
  copy.querySelectorAll("script, iframe, audio").forEach(x => x.remove());
  const calm = document.createElement("style"); calm.textContent = "* { animation: none !important; transition: none !important; }"; copy.querySelector("body").append(calm);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}"><foreignObject width="100%" height="100%">${new XMLSerializer().serializeToString(copy)}</foreignObject></svg>`.replace(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g, "");
  const shot = new Image(); shot.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg); await shot.decode();
  const out = document.createElement("canvas"), g = out.getContext("2d"); out.width = W * 2; out.height = H * 2; g.fillStyle = "#FFA500"; g.fillRect(0, 0, out.width, out.height); g.drawImage(shot, 0, 0, out.width, out.height);
  const blob = await new Promise(r => out.toBlob(r, "image/jpeg", .85)); if (!blob) throw Error("no picture");
  return new File([blob], "olive-screen.jpg", {type: "image/jpeg"});
}

// ---------- picking up new versions ----------
const page = () => fetch(location.href, {cache: "no-store"}).then(r => r.ok ? r.text() : Promise.reject());
const resting = () => state === "idle" && !busy && !mic && !inCall && !delivering && !party && !tune && feeling !== "dancing" && !quoted && !getSelection().toString() &&!form.querySelector("input").value && !shelf.querySelector(".win[data-working]") && !codeOpen();
async function watchVersion() {
  const first = await page(); await rest(2); if (await page() !== first) return; // if it differs every time, comparing would reload for ever
  const mark = String([...first].reduce((h, c) => (h * 31 + c.charCodeAt(0)) | 0, 0)), before = keep.get("version", mark); keep.set("version", mark);
  if (before !== mark && resting()) { show(said, "✓ Updated. You're on the newest version now."); feel("happy"); settle(3); }
  for (;;) {
    await rest(8); if (document.hidden || !resting()) continue;
    try { const now = await page(); if (now !== first && await page() === now && resting()) return location.reload(); } catch {}
  }
}

// ---------- give her a poke ----------
addEventListener("pointerdown", e => {
  lastTouch = clock; if (e.target.closest("button, form, .msg, .win, #tabs, #tray") || busy || mic || feeling === "dancing" || !olive.last) return; if (feeling === "sleepy") { feel("startled"); return settle(2.5); }
  const [x, y] = olive.point(CHEST); if (Math.hypot(e.clientX - x, e.clientY - y) > olive.last.S * roomy * .38) return; pokes = clock - (addEventListener.last || -9) < 3 ? pokes + 1 : 1; addEventListener.last = clock; feeling = "neutral"; feel(pokes > 5 ? "dead" : pokes > 2 ? "angry" : pokes > 1 ? "confused" : "startled"); settle(pokes > 5 ? 6 : 2.5);
});
addEventListener("keydown", e => { if (e.code !== "Space" || e.target.closest("input, textarea, button")) return; e.preventDefault(); nav.querySelector("button").click(); });
document.addEventListener("visibilitychange", () => { if (document.hidden && !inCall) earsOff(); if (document.hidden && (party || tune)) stopDance(); }); // away from the page, other apps' sound mustn't cut her off, unless you're on a call

// a new version reloads the page, so bring back the "it's live" card if it wasn't dismissed (for ten minutes)
try { const a = JSON.parse(keep.get("approved", "")); if (Date.now() - a.at < 600000) { const w = openWindow({title: a.title, approval: true}, a.key); w.sig = a.sig; cardReport(w, {head: CARD_LIVE, end: "done"}); } } catch {}
usage(); show(said, "Tap the button and talk to me."); if (keep.get("unsent", "")) form.querySelector("input").value = keep.get("unsent", ""); if (keep.get("spoken", "")) { keep.set("failed", [keep.get("failed", ""), keep.get("spoken", "")].filter(Boolean).join(" ")); keep.set("spoken", ""); } home();
post("chat").then(r => r.json()).then(c => { if (!c.history.length) return; chat = fromPC(c.history); usage(c); show(said, "Welcome back. Where were we?"); }).catch(() => show(said, "I can't reach the PC. Is it awake?")).finally(() => watchVersion().catch(() => {}));
