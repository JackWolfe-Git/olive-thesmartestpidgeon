// ---------- pop-up windows ----------
// A window is a plain description: {title, image, text, code, embed, preview, link, source, buttons: [{label, say | open | run}]}.
// Everything is put in as plain text, so nothing from the web can run in here.
// Every open window has a tab. Tap a tab to bring it up, tap it again to tuck it away. Drag the title to move, the corner to resize.
// Approvals are different: no tab, just a simple pop-up, one at a time.
const shelf = $("#windows"), tabs = $("#tabs"); let front = null, top_ = 1;
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; }, safe = u => /^https:\/\//.test(u || "") ? u : null;
// on screen she's just Mabel; a line that's about her full name keeps it
const firstNames = s => /full name|surname/i.test(s) ? s : s.replace(/Mabel Marple/g, "Mabel");
const icon = (sign, label, run) => { const b = el("button", "icon", sign); b.setAttribute("aria-label", label); b.title = label; b.onclick = run; return b; };
const opened = () => [...shelf.children].filter(w => !w.classList.contains("going")), findWindow = key => opened().find(w => w.key === key), narrow = () => room.clientWidth < 700;
const isApproval = w => w.classList.contains("approval"), approvals = () => opened().filter(isApproval), plain = () => opened().filter(w => !isApproval(w));
const asking = () => { const list = approvals().filter(w => !w.later); return list.find(w => w.state) || list[0]; }; // the one pop-up on screen
const inView = w => isApproval(w) ? w === asking() : !w.tucked && (!narrow() || w === front), showing = () => opened().some(inView);
// remembered through a refresh: which yeses were sent, which were put off, which windows you closed
const recall = name => { try { return JSON.parse(keep.get(name, "{}")) || {}; } catch { return {}; } };
const remember_ = (name, sig, value) => { const all = recall(name); delete all[sig]; if (value) all[sig] = value; keep.set(name, JSON.stringify(Object.fromEntries(Object.entries(all).slice(-100)))); };
const signature = text => "s" + [...text].reduce((h, c) => (h * 31 + c.charCodeAt(0)) | 0, 0);
const sending = new Set(); let asked = null, tapped = -1e9;
for (const n of ["pointerdown", "keydown"]) addEventListener(n, () => { tapped = performance.now(); }, true);
function arrange() {
  if (front && (!front.isConnected || front.classList.contains("going") || isApproval(front))) front = plain().filter(w => !w.tucked).at(-1) || null;
  const now = asking(); if (now && now !== asked) now.since = performance.now(); asked = now; for (const w of opened()) w.classList.toggle("away", !inView(w));
  const others = plain(), held = approvals().filter(w => w.later && awaitingTap(w)).length;
  tabs.replaceChildren(...others.map(w => { const t = el("div", "tab" + (inView(w) && w === front ? " on" : "")), b = el("button", "", w.name); b.setAttribute("aria-pressed", inView(w) && w === front); b.onclick = () => w === front && !w.tucked ? tuck(w) : raise(w); t.append(b, icon("×", "close " + w.name, () => closeWindow(w))); return t; }));
  if (held) { const b = el("button", "held", held === 1 ? "1 change waiting: see it" : `${held} changes waiting: see them`); b.onclick = () => { for (const w of approvals()) setLater(w, false); arrange(); }; tabs.prepend(b); }
  if (others.length > 1) { const b = el("button", "all", "close all"); b.onclick = closeAll; tabs.append(b); } tabs.hidden = !others.length && !held;
}
const setLater = (w, on) => { w.later = on; remember_("later", w.sig, on && 1); }, notYet = w => { setLater(w, true); arrange(); };
const raise = w => { if (isApproval(w)) { setLater(w, false); return arrange(); } w.tucked = false; front = w; w.style.zIndex = ++top_; arrange(); tabs.querySelector(".on")?.scrollIntoView({block: "nearest", inline: "nearest"}); }, tuck = w => { w.tucked = true; w.classList.remove("big"); front = plain().filter(x => !x.tucked).at(-1) || null; arrange(); };
const closeWindow = w => { if (w.state?.end) keep.set("approved", ""); if (!isApproval(w)) remember_("closed", w.sig, 1); w.classList.add("going");arrange(); setTimeout(() => w.remove(), still ? 0 : 160); }, closeAll = () => { for (const w of [...shelf.children]) tuckOrClose(w); };
// a change still waiting for a yes is only ever put off by closing, never thrown out
const isLiveButton = b => b.run && /^(keep|use)( it)?$/i.test(b.label), awaitingTap = w => w.needsTap && !w.state?.end, tuckOrClose = w => awaitingTap(w) ? notYet(w) : closeWindow(w);
// how much room is left for Olive under the window in front
const birdRoom = () => { const w = front; if (!w || !inView(w) || w.classList.contains("big") || !olive.last) return 1; const rh = room.clientHeight, free = rh - (w.offsetTop + w.y + w.offsetHeight); return w.y > rh * .45 ? 1 : clamp((free - rh * .13 - 10) / (olive.last.S * .8), .32, 1); };
function sizeUp(w, wide, tall) { const r = room.getBoundingClientRect(); w.style.width = clamp(wide, 170, r.width - 12) + "px"; w.style.height = clamp(tall, 120, Math.max(140, r.height - shelf.offsetTop - 8)) + "px"; w.classList.add("sized"); }
function dragging(handle, begin, move, end) { let from = null; handle.addEventListener("pointerdown", e => { if (e.target.closest("button, a") && !handle.matches("button")) return; from = begin(e); if (from) { handle.setPointerCapture(e.pointerId); shelf.classList.add("busy"); } }); handle.addEventListener("pointermove", e => { if (from) move(e, from); }); for (const n of ["pointerup", "pointercancel"]) handle.addEventListener(n, () => { if (from) { from = null; shelf.classList.remove("busy"); end?.(); } }); }

function fillApproval(w, spec, yes) {
  const main = el("div", "body"), row = el("footer"), title = w.name.replace(/^(approve|ready)\s*:\s*/i, ""), more = (spec.text || "").split("\n").find(p => p.trim() && p.trim() !== title);
  w.classList.remove("page", "code", "card", "sized", "big"); w.classList.add("approval"); w.style.cssText = ""; w.tucked = false; w.setAttribute("role", "dialog");
  main.append(el("h2", "", "Feature complete: " + title)); if (more) main.append(el("p", "", firstNames(more)));
  if (yes) { const go = el("button", "go", "Yes, make it live"), no = el("button", "", "No, not yet"), meant = () => performance.now() - w.since > 600; // not the second half of a double tap
    go.onclick = () => { if (meant()) cardApprove(w, yes.run); }; no.onclick = () => { if (meant()) notYet(w); }; row.append(go, no); }
  w.replaceChildren(main, row);
}
function openWindow(spec, key = null, quietly = false) {
  const buttons = (spec.buttons || []).filter(b => !/^try\b|exact lines/i.test(b.label)), yes = buttons.find(isLiveButton);
  const sig = signature(JSON.stringify([key, spec.title, spec.text, spec.code])); if (yes) key ||= sig;
  let w = key && findWindow(key); const again = !!w; if (!w) { for (let old; plain().length > 6 && (old = plain()[0]);) old.remove(); w = el("section", "win"); w.key = key; const n = plain().length % 4; w.x = n * 8; w.y = n * 8; w.addEventListener("pointerdown", () => { if (front !== w && !isApproval(w)) raise(w); }); }
  const approval = !!(yes || spec.approval || (w.state && isApproval(w))), sent = yes && recall("sent")[sig], recent = sent && Date.now() - sent.at < (sent.ok ? 864e5 : 12e4);
  // something you've dealt with stays dealt with, unless you've just tapped to see it
  const done = !again && (yes ? recent && sent.ok : !approval && recall("closed")[sig] && performance.now() - tapped > 4000);
  if (!w.state?.wait) w.sig = sig; w.needsTap = !!yes; w.name = firstNames(spec.title || "Olive"); w.setAttribute("aria-label", w.name);
  if (yes && w.state && !w.state.wait && w.state.sig !== sig) w.state = null; // a new change under an old name
  if (approval) {
    fillApproval(w, spec, yes); w.orig = [...w.querySelector("footer").children]; if (!again) w.later = !!(yes && recall("later")[sig]);
    if (w.state) cardMark(w); else w.removeAttribute("data-working"); if (done) return w;
    if (!again) shelf.append(w);
    if (!again && recent) { // the page was refreshed while your yes was on its way, so don't send it twice
      w.state = {title: w.name, sig, pending: true, head: "I've already sent your yes.", why: "Waiting to hear from the PC.", wait: "waiting..."}; cardMark(w);
      setTimeout(() => { if (!w.state?.pending) return; w.state = null; w.querySelector(".note")?.remove(); w.querySelector("footer").replaceChildren(...w.orig); w.removeAttribute("data-working"); arrange(); }, Math.max(0, sent.at + 12e4 - Date.now()));
    }
    arrange(); return w;
  }
  w.classList.remove("approval"); w.removeAttribute("role"); w.later = false;
  const kind = spec.embed || spec.preview ? "page" : spec.code ? "code" : "card", bar = el("header"), main = el("div", "body"), row = el("footer");
  bar.append(el("h2", "", w.name)); if (kind === "page" && safe(spec.link)) { const a = el("a", "icon", "↗"); a.href = spec.link; a.target = "_blank"; a.rel = "noopener noreferrer"; a.title = "open in the browser"; a.setAttribute("aria-label", a.title); bar.append(a); }
  // the address the window opened, on request. A page from elsewhere doesn't tell us where you've clicked to since
  const at = kind === "page" && safe(spec.embed), where = el("p", "where", at ? `${/\.ts\.net/.test(at) ? "Private copy" : "Opened"}: ${at}` : ""); where.hidden = true;
  if (at) bar.append(icon("ⓘ", "show the address", () => { where.hidden = !where.hidden; }));
  bar.append(icon("–", "tuck away",() => tuck(w)), icon("⤢", "full screen", () => { w.classList.toggle("big"); }), icon("×", "close", () => tuckOrClose(w)));
  if (spec.node) main.append(spec.node);
  if (spec.waiting) main.append(el("p", "", "Fetching it..."));
  if (kind === "page") { const f = el("iframe"); f.title = w.name; f.referrerPolicy = "no-referrer"; f.allow = "autoplay; fullscreen; encrypted-media; picture-in-picture"; f.setAttribute("sandbox", spec.preview ? "allow-scripts allow-popups" : "allow-scripts allow-same-origin allow-forms allow-popups allow-popups-to-escape-sandbox"); f.src = spec.preview ? "draft/" + spec.preview.replace(/^draft\//, "") : safe(spec.embed) || "about:blank"; main.append(f); main.classList.add("full"); }
  if (spec.image) { const i = el("img"); i.alt = w.name; i.referrerPolicy = "no-referrer"; i.onerror = () => i.remove(); i.src = safe(spec.image) || (spec.image.startsWith("shelf?") ? spec.image : ""); main.append(i); }
  if (spec.text) for (const p of spec.text.split("\n").map(firstNames)) if (p.trim()) { const line = el("p"); for (const bit of spec.links ? p.split(/(https:\/\/[^\s)>\]]+)/) : [p]) if (spec.links && safe(bit)) { const a = el("a", "", bit.replace(/^https:\/\/(www\.)?/, "").slice(0, 60)); a.href = bit; a.target = "_blank"; a.rel = "noopener noreferrer"; line.append(a); } else line.append(bit); main.append(line); }
  if (spec.code) { const c = el("pre"); for (const l of spec.code.split("\n")) c.append(el("div", l.startsWith("==") ? "file" : l[0] === "+" ? "new" : l[0] === "-" ? "old" : "", l || " ")); main.append(c); }
  for (const b of buttons) { const k = el("button", "", firstNames(b.label)); k.onclick = () => { if (b.run) { k.disabled = true; setTimeout(() => { k.disabled = false; }, 1500); b.run(); } else if (b.open && safe(b.open)) open(b.open, "_blank", "noopener"); else if (b.say) { tuckOrClose(w); mic?.close(); mic = null; ask(b.say); } }; row.append(k); }
  if (kind !== "page" && safe(spec.link)) { const a = el("a", "", spec.source ? `open ${spec.source}` : "open the page"); a.href = spec.link; a.target = "_blank"; a.rel = "noopener noreferrer"; row.append(a); }
  const grip = el("button", "grip", "◢"); grip.setAttribute("aria-label", "resize: drag, or use the arrow keys"); w.replaceChildren(bar, ...(at ? [where] : []), main,...(row.childElementCount ? [row] : []), grip); lastTouch = clock;
  w.orig = [...row.children]; if (w.state) cardMark(w); else w.removeAttribute("data-working"); // a redrawn card keeps its result
  const place = () => { w.style.translate = `${w.x}px ${w.y}px`; }, remember = () => keep.set("size-" + kind, JSON.stringify([w.offsetWidth, w.offsetHeight]));
  dragging(bar, e => w.classList.contains("big") ? null : [e.clientX - w.x, e.clientY - w.y], (e, f) => { const r = room.getBoundingClientRect(); w.x = clamp(e.clientX - f[0], 60 - w.offsetWidth, r.width - 60); w.y = clamp(e.clientY - f[1], 0, r.height - shelf.offsetTop - 50); place(); });
  dragging(grip, e => [e.clientX - w.offsetWidth, e.clientY - w.offsetHeight], (e, f) => sizeUp(w, e.clientX - f[0], e.clientY - f[1]), remember);
  grip.onkeydown = e => { const d = {ArrowRight: [20, 0], ArrowLeft: [-20, 0], ArrowDown: [0, 20], ArrowUp: [0, -20]}[e.key]; if (d) { e.preventDefault(); sizeUp(w, w.offsetWidth + d[0], w.offsetHeight + d[1]); remember(); } };
  const same = w.classList.contains(kind); w.classList.remove("page", "code", "card"); w.classList.add(kind); if (done) return w; place(); if (!again) shelf.append(w);
  if (again && same) { if (quietly) arrange(); else raise(w); return w; } let size = null; try { size = JSON.parse(keep.get("size-" + kind, "null")); } catch {} if (size && kind !== "card") sizeUp(w, ...size); else if (kind !== "card") sizeUp(w, Math.min(room.clientWidth * .8, 420), room.clientHeight * .42);
  if (quietly && front) { if (!again && !narrow()) w.tucked = true; arrange(); } else raise(w); return w;
}

// ---------- making a change live: the card says what's happening until you dismiss it ----------
const CARD_LIVE = "✓ Done. This change is live.";
function cardMark(w) {
  const s = w.state, main = w.querySelector(".body"); let row = w.querySelector("footer");
  if (!row) { row = el("footer"); w.append(row); }
  const note = el("div", s.bad ? "note bad" : "note"); note.setAttribute("role", "status"); note.append(el("strong", "", firstNames(s.head))); if (s.why) note.append(el("span", "", firstNames(s.why)));
  main.querySelector(".note")?.remove(); main.prepend(note); main.scrollTop = 0; w.toggleAttribute("data-working", !!s.wait);
  const bye = el("button", "go", "dismiss"); bye.onclick = () => closeWindow(w);
  if (s.wait) { const b = el("button", "go", s.wait); b.disabled = true; row.replaceChildren(b); if (isApproval(w)) { const h = el("button", "", "hide for now"); h.onclick = () => notYet(w); row.append(h); } }
  else if (s.end) {
    const all = [bye]; if (s.end === "done") { const u = el("button", "", "undo"); u.onclick = () => { if (u.textContent === "undo") u.textContent = "tap again to undo"; else cardUndo(w); }; all.push(u); }
    for (const b of all) { b.disabled = true; setTimeout(() => { b.disabled = false; }, 600); } row.replaceChildren(...all); // so a double tap can't hit them
  } else { row.replaceChildren(...w.orig); const again = row.querySelector(".go"); if (again) again.textContent = "try again"; else row.append(bye); }
}
function cardReport(w, state) { // brings the card back if something closed it in the meantime
  if (!opened().includes(w)) { const sig = w.sig; w = openWindow({title: w.name, approval: true}, w.key); w.sig = sig; }
  w.state = {title: w.name, sig: w.sig, ...state}; cardMark(w); if (!state.wait) raise(w); else arrange(); return w;
}
async function cardVerdict(r) { // what the PC answered
  const text = (await r.clone().text()).trim(); let o = null; try { o = JSON.parse(text); } catch {}
  const problem = o?.problem || o?.error; if (r.ok && !problem && o?.ok !== false) return {ok: true};
  const why = [problem, o?.why, o?.message, !o && !text.startsWith("<") && text].find(x => x && typeof x === "string");
  return {ok: false, sure: true, why: why ? why.slice(0, 300) : `The PC turned it down (error ${r.status}).`};
}
async function cardAttempt(run) { // runs a button's action and watches the request it sends, to learn whether it worked
  const real = window.fetch, pause = rest(.6); let sent = null;
  window.fetch = (...a) => { const p = real(...a); if (!sent && a[1]?.method === "POST") { sent = p.then(cardVerdict); sent.catch(() => {}); } return p; };
  try { Promise.resolve(run()).catch(() => {}); } catch { return {ok: false, sure: true, why: "The button hit an error inside the app."}; } finally { window.fetch = real; }
  await pause; if (!sent) return {ok: false, why: "I couldn't see an answer from the PC."};
  try { return await Promise.race([sent, rest(45).then(() => ({ok: false, why: "The PC is taking too long to answer.", later: sent}))]); } catch { return {ok: false, why: "I lost touch with the PC."}; }
}
async function cardApprove(w, run) {
  const sig = w.sig; if (w.state?.wait || sending.has(sig)) return; // one yes, sent once
  sending.add(sig); remember_("sent", sig, {at: Date.now()}); setLater(w, false);
  w = cardReport(w, {head: "Working on it...", wait: "making it live..."}); let r = await cardAttempt(run);
  if (r.later) { w = cardReport(w, {head: "Still working on it...", why: r.why, wait: "waiting for the PC..."}); try { r = await r.later; } catch { r = {ok: false, why: "I lost touch with the PC."}; } }
  sending.delete(sig); remember_("sent", sig, r.ok && {at: Date.now(), ok: true});
  if (!r.ok) return cardReport(w, {head: r.sure ? "✗ It didn't go live." : "I couldn't confirm it went live.", why: r.why, bad: true});
  for (const x of opened()) if (x !== w && x.state?.end === "done") cardReport(x, {head: CARD_LIVE, end: "gone"}); // undo only takes back the newest
  w = cardReport(w, {head: CARD_LIVE, end: "done"}); keep.set("approved", JSON.stringify({key: w.key, title: w.name, sig, at: Date.now()}));
}
async function cardUndo(w) {
  w = cardReport(w, {head: "Undoing...", wait: "undoing..."}); const r = await cardAttempt(() => undoLast());
  if (!r.ok) return cardReport(w, {head: r.sure ? "✗ The undo didn't work." : "I couldn't confirm the undo.", why: r.why, bad: true, end: "done"});
  keep.set("approved", ""); remember_("sent", w.sig); cardReport(w, {head: "✓ Undone. The change is out again.", end: "gone"});
}
async function showMe(request) {
  if (/^close\b/i.test(request)) return closeAll();
  const key = "show" + Math.random(), w = openWindow({title: "One second", waiting: true}, key); let spec;
  try { const r = await post("show", JSON.stringify({request})); if (!r.ok) throw 0; spec = await r.json(); } catch { spec = {title: "Couldn't open that", text: "I can't reach the PC."}; }
  if (findWindow(key)) openWindow(spec, key, front !== w || w.tucked); // unless it was closed while loading
}
addEventListener("resize", () => { for (const w of opened()) if (w.classList.contains("sized")) sizeUp(w, w.offsetWidth, w.offsetHeight); arrange(); });
