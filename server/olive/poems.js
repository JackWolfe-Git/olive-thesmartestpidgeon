// ---------- poems: recordings you choose to make ----------
// Part of the safety side of the app. Nothing is recorded until you tap record, and the sound only ever goes to your own PC.
const clockFace = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`, poemDay = at => new Date(at * 1000).toLocaleString("en-GB", {day: "numeric", month: "short", hour: "2-digit", minute: "2-digit"});
addEventListener("beforeunload", e => { if (poem) e.preventDefault(); });
async function recordPoem() {
  if (poem) return; if (micOff) { nudge(); return show(said, "You're muted. Tap the microphone first, then record."); }
  if (busy || delivering) return show(said, "I'm in the middle of something. Tap stop first, then record.");
  const p = poem = {id: Array.from(crypto.getRandomValues(new Uint8Array(8)), b => b.toString(16).padStart(2, "0")).join(""), parts: [], sent: 0, ended: false, thrown: false, heard: false};
  letGo(); hush(); inCall = false; for (const m of [...mics]) m.close(); letLineGo(); barLook(); // a call and a recording never share the microphone
  const pad = el("div"), time = el("p", "time", "0:00"), meter = el("div", "meter"), fill = el("i"), why = el("p", "why"), done = btn("done", () => p.finish(), "go"), drop = btn("throw it away", b => { if (b.dataset.sure) p.drop(); else { b.dataset.sure = "yes"; b.textContent = "tap again to throw it away"; setTimeout(() => { delete b.dataset.sure; b.textContent = "throw it away"; }, 4000); } });
  pad.id = "poempad"; pad.setAttribute("role", "dialog"); pad.setAttribute("aria-label", "recording a poem"); why.setAttribute("role", "status"); meter.append(fill); const sheet = el("div", "sheet"); sheet.append(el("h2", "", "Recording"), time, meter, why, done, drop); pad.append(sheet); document.body.append(pad);
  const end = words => { clearInterval(tick); p.stream?.getTracks().forEach(t => t.stop()); p.ctx?.close().catch(() => {}); p.lock?.release?.().catch(() => {}); pad.remove(); if (poem === p) poem = null; barLook(); setState("idle"); feel("neutral"); show(said, words); home(); };
  const say = text => { if (why.textContent !== text) why.textContent = text; }; let tick;
  p.drop = async () => { p.thrown = true; try { if (p.rec?.state !== "inactive") p.rec?.stop(); } catch {} end("Thrown away."); for (let i = 0; i < 5; i++) try { await call("poems", {do: "delete", id: p.id}); return; } catch { await rest(3); } };
  // each few seconds goes to the PC as you speak, and stays here until the PC has it
  p.pump = async () => { if (p.pumping) return; p.pumping = true; while (!p.thrown && p.sent < p.parts.length) try { await call("poem-part", p.parts[p.sent], {"X-Poem": p.id, "X-Part": p.sent}); p.sent++; p.cut = false; } catch { p.cut = true; await rest(2); } p.pumping = false; };
  p.finish = async () => {
    if (p.ended) return; p.ended = true; done.disabled = true; sheet.querySelector("h2").textContent = "Keeping it safe"; const stopped = new Promise(r => p.rec.addEventListener("stop", r, {once: true})); if (p.rec.state !== "inactive") { p.rec.stop(); await Promise.race([stopped, rest(4)]); }
    p.stream.getTracks().forEach(t => t.stop()); await rest(.1);
    while (!p.thrown) { // keeps trying for as long as it takes
      await p.pump(); while (p.pumping && !p.thrown) await rest(.2); if (p.thrown) return;
      if (!p.parts.length) return end("There was no sound in that, so there's nothing to keep.");
      try { const o = await call("poems", {do: "finish", id: p.id, count: p.parts.length}); if (!o.missing.length) break; for (const n of o.missing) await call("poem-part", p.parts[n], {"X-Poem": p.id, "X-Part": n}); } catch (e) { say("I can't reach the PC. Your recording is safe on this phone. Keep this open and I'll keep trying."); await rest(3); }
    }
    if (p.thrown) return; end("Got it. I'm writing it down."); poemCard(p.id);
  };
  setState("listening"); feel("neutral"); show(you, ""); show(said, ""); menu({"finish the recording": () => p.finish()}, true);
  try {
    if (!window.MediaRecorder) throw Error("no recorder"); p.stream = await navigator.mediaDevices.getUserMedia({audio: {channelCount: 1, echoCancellation: false, noiseSuppression: false, autoGainControl: false}}); if (p.thrown) return p.stream.getTracks().forEach(t => t.stop());
    const kind = ["audio/webm;codecs=opus", "audio/mp4"].find(k => MediaRecorder.isTypeSupported(k)); p.rec = new MediaRecorder(p.stream, {audioBitsPerSecond: 128000, ...(kind ? {mimeType: kind} : {})});
    p.rec.ondataavailable = e => { if (e.data.size && !p.thrown) { p.parts.push(e.data); p.pump(); } }; p.stream.getAudioTracks()[0].addEventListener("ended", () => { if (!p.ended) p.finish(); }); p.rec.start(4000);
    p.ctx = new AudioContext(); const n = p.ctx.createAnalyser(); n.fftSize = 1024; p.ctx.createMediaStreamSource(p.stream).connect(n); p.buf = new Float32Array(1024); p.ear = n; p.ctx.resume().catch(() => {});
  } catch (e) { p.thrown = true; end(e.name === "NotAllowedError" ? "I need permission to use the microphone before I can record." : "I couldn't start the recording."); return; }
  const began = performance.now(); navigator.wakeLock?.request("screen").then(l => { p.ended ? l.release() : p.lock = l; }, () => {});
  tick = setInterval(() => {
    if (p.ended) return; const s = (performance.now() - began) / 1000; lastTouch = clock; time.textContent = clockFace(s); p.ear.getFloatTimeDomainData(p.buf); const loudest = Math.max(...p.buf.map(Math.abs)); if (loudest > .0005) p.heard = true; fill.style.width = clamp(loudest * 2.2) * 100 + "%";
    say(!p.heard && s > 4 ? "I'm not hearing anything from your microphone." : p.cut ? "I can't reach the PC just now. I'm still recording, and keeping it on this phone." : "Take as long as you like. I won't say a word."); if (s > 3600) p.finish();
  }, 100);
}
// ---------- the list, and each poem ----------
async function poemsBox() {
  let o; try { o = await call("poems", {do: "list"}); } catch (e) { return show(said, e.message); }
  const box = el("div", "compose"); box.append(btn("record a poem", () => { closeWindow(findWindow("poems")); recordPoem(); }, "go")); if (!o.poems.length) box.append(el("p", "", "Nothing here yet."));
  for (const x of o.poems) { const b = btn("", () => poemCard(x.id)); b.append(el("b", "", x.title), el("br"), el("span", "", `${poemDay(x.at)}${x.seconds ? ", " + clockFace(x.seconds) : ""}${x.state === "writing" ? ", being written down" : ""}`)); b.className = "poemrow"; box.append(b); }
  box.append(el("p", "", "Recordings stay on your PC. Only the words and timings go to Claude.")); openWindow({title: "Poems", node: box}, "poems").classList.add("tall", "big"); home();
}
async function poemCard(id) {
  const key = "poem" + id, fail = e => { why.textContent = e.message; why.scrollIntoView({block: "nearest"}); }, why = el("p", "why"); why.setAttribute("role", "status"); let o; try { o = (await call("poems", {do: "get", id})).poem; } catch (e) { return show(said, e.message); }
  const box = el("div", "compose poem"), words = el("div", "lines"), notes = el("div", "noticed"), player = el("div"), tools = el("div", "compose"); box.append(why, player, words, notes, tools);
  const w = openWindow({title: o.title, node: box}, key); w.classList.add("tall", "big"); let sound = null, spans = [], editing = false;
  const change = (body, then) => call("poems", {id, ...body}).then(x => { if (x.poem) { o = x.poem; } why.textContent = ""; draw(); then?.(x); }, fail);
  const drawWords = () => { spans = []; words.replaceChildren(...o.lines.flatMap((l, n) => { const row = el("p", n && l[0][3] >= 3 ? "verse" : ""); for (const [at, word, sure] of l) { const s = el("span", sure ? "pw" : "pw unsure", word); s.at = at; s.onclick = () => { if (sound) { sound.currentTime = Math.max(0, at - .15); sound.play().catch(() => {}); } }; spans.push(s); row.append(s, " "); } return n && l[0][3] >= 1.2 ? [el("small", "", `rest, ${l[0][3]} seconds`), row] : [row]; })); if (o.lines.flat().some(x => !x[2])) words.append(el("small", "", "I wasn't sure of the underlined words.")); };
  // three separate controls, so you always know what changed: another go, a new angle, or fewer words
  const ANGLE = {all: "everything", rhyme: "rhyming", rhythm: "rhythm", hidden: "hidden intention"}, HOW = {first: "first look", again: "fresh take, same angle", angle: "new angle", less: "same point, fewer words", more: "same points, fuller"};
  const drawNotes = () => {
    if (!o.notes) return drawFirst(); const had = o.takes || [], n = Math.min(o.take ?? had.length - 1, had.length - 1), now = had[n] || {angle: "all", short: false, how: "first"}, busy = o.noticing, go = body => change({do: "notice", ...body}, watch);
    const off = b => { b.disabled = busy; return b; }, angles = el("div", "pick"), step = el("div", "pick");
    for (const [k, name] of Object.entries(ANGLE)) { const b = off(btn(name, () => go({how: "angle", angle: k}))); b.setAttribute("aria-pressed", now.angle === k); angles.append(b); }
    if (had.length > 1) { const back = btn("\u25C0 back", () => change({do: "look", n: n - 1})), on = btn("forward \u25B6", () => change({do: "look", n: n + 1})); back.disabled = busy || n < 1; on.disabled = busy || n >= had.length - 1; step.append(back, on); }
    notes.replaceChildren(el("b", "", "What I noticed"), el("small", "", `${had.length > 1 ? `Take ${n + 1} of ${had.length}. ` : ""}Angle: ${ANGLE[now.angle]}. Length: ${now.short ? "short" : "full"}. ${now.how === "first" ? "" : `Changed: ${HOW[now.how]}.`}`), el("p", "", o.notes), ...(busy ? [el("p", "busy", `Working on a ${o.want ? HOW[o.want.how] : "new take"}${o.want?.how === "angle" ? `: ${ANGLE[o.want.angle]}` : ""}. You can carry on, or record the next one.`)] : []), step,
      el("b", "", "Another take"), off(btn("fresh take, same angle", () => go({how: "again"}))), el("b", "", "Angle"), angles, el("b", "", "Length"), off(now.short ? btn("say more", () => go({how: "more"})) : btn("say less", () => go({how: "less"}))), btn("read it to me", () => { sound?.pause(); replay("Olive", o.notes); }), btn("record the next take", () => { sound?.pause(); tuck(w); recordPoem(); }, "go"));
  };
  const drawFirst = () => notes.replaceChildren(...(o.noticing ? [el("p", "", "Thinking about what I noticed...")] : o.lines.length ? [btn("tell me what you noticed", () => change({do: "notice"}, watch))] : []));
  const edit = (field, value, save) => { editing = true; const box2 = el("div", "compose"); field.value = value; box2.append(field, btn("save", () => save(field.value).finally?.(() => {}), "go"), btn("leave it", () => { editing = false; draw(); })); tools.replaceChildren(box2); field.focus(); };
  const drawTools = () => tools.replaceChildren(...(o.lines.length ? [btn("change the words", () => { const t = el("textarea"); t.rows = 10; t.setAttribute("aria-label", "the words"); edit(t, o.lines.map(l => l.map(x => x[1]).join(" ")).join("\n"), v => change({do: "words", text: v}, () => { editing = false; draw(); })); }), btn("talk about it with me", () => { sound?.pause(); closeWindow(w); ask(`I'd like to talk about "${o.title}", which I recorded. The words, with my longer pauses marked:\n${o.lines.map(l => (l[0][3] >= 1.2 ? "(pause)\n" : "") + l.map(x => x[1]).join(" ")).join("\n")}`.slice(0, 18000)); })] : []),
    btn("rename it", () => { const t = el("input"); t.maxLength = 100; t.setAttribute("aria-label", "its name"); edit(t, o.title, v => change({do: "name", title: v}, () => { editing = false; w.querySelector("header h2").textContent = o.title; draw(); })); }), btn("save a copy in Documents", b => { b.disabled = true; call("poems", {do: "export", id}).then(x => { b.disabled = false; why.textContent = `Saved on your PC, in Documents, Olive poems: "${x.saved}".`; why.scrollIntoView({block: "nearest"}); }, e => { b.disabled = false; fail(e); }); }),
    btn("delete it", b => { if (!b.dataset.sure) { b.dataset.sure = "yes"; b.textContent = "tap again to delete the recording and words"; setTimeout(() => { delete b.dataset.sure; b.textContent = "delete it"; }, 4000); return; } sound?.pause(); call("poems", {do: "delete", id}).then(() => { closeWindow(w); show(said, "Deleted."); const list = findWindow("poems"); if (list) poemsBox(); }, fail); }));
  const draw = () => { if (o.state === "writing") { words.replaceChildren(el("p", "", "Writing down your words...")); return; } if (o.problem) why.textContent = o.problem; drawWords(); drawNotes(); if (!editing) drawTools(); };
  const load = async () => { if (sound || o.state === "writing") return; try { const r = await fetch("poem-sound/" + id); if (!r.ok) throw 0; const url = URL.createObjectURL(await r.blob()), a = sound = el("audio"); a.controls = true; a.src = url; a.setAttribute("aria-label", "your recording"); player.replaceChildren(a);
    const t = setInterval(() => { if (!w.isConnected || w.classList.contains("going")) { clearInterval(t); a.pause(); URL.revokeObjectURL(url); return; } const now = a.paused ? null : spans.findLast(s => s.at <= a.currentTime + .05); for (const s of spans) if (s !== now) s.classList.remove("now"); now?.classList.add("now"); }, 120); } catch { player.replaceChildren(btn("load the recording", load)); } };
  let watching = false; const watch = async () => { if (watching) return; watching = true; try { for (let i = 0; i < 400 && w.isConnected && (o.state === "writing" || o.noticing || o.busy); i++) { await rest(1.5); try { const was = JSON.stringify(o); o = (await call("poems", {do: "get", id})).poem; if (!editing && was !== JSON.stringify(o)) { w.querySelector("header h2").textContent = o.title; draw(); } load(); } catch {} } } finally { watching = false; } };
  draw(); load(); watch();
}
