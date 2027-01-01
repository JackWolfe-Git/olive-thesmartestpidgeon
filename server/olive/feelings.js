// ---------- feelings (Olive only; Marple stays professional) ----------
// Each feeling can have: pose (how her body bends, added to what she's already doing), place (hops, falls and turns),
// room (what the background does) and fx (things drawn around her). T is seconds since the feeling started.
const EYE = [691, 99], TOP = [655, 64], BEAK = [738, 150], NAPE = [598, 120], CHEST = [585, 370];
const fxc = $("#fx"), g = fxc.getContext("2d"), RED = "#E3261B", SKY = "#BFE3FF", GOLD = "#FFD94A", TAU = Math.PI * 2;
let feeling = "neutral", felt = 0, bits = [], U = 1, due = {}; const body = {air: 0, squash: 0, tilt: 0, flip: 1, s: 1, shade: 0}, air = {wash: [1, 1, 1, 0]};
const pop = T => T <= 0 ? 0 : clamp(T / .07) * (1 + .55 * Math.exp(-9 * T) * Math.cos(24 * T)), fade = (T, a, b) => 1 - ease(clamp((T - a) / (b - a))), wob = (T, f) => Math.sin(T * f);
const every = (key, gap) => { if (still) return false; if (clock < (due[key] || 0)) return false; due[key] = clock + gap; return true; };

// drawing: white stickers with black outlines
const ink = (path, fill = "#FFF", w = 2.5) => { g.lineJoin = g.lineCap = "round"; g.beginPath(); path(); g.lineWidth = w * 2; g.strokeStyle = "#000"; g.stroke(); if (fill) { g.fillStyle = fill; g.fill(); } };
const line = (path, colour, w) => { g.lineJoin = g.lineCap = "round"; for (const [c, k] of [["#000", w + 4], [colour, w]]) { g.beginPath(); path(); g.lineWidth = k; g.strokeStyle = c; g.stroke(); } };
const at = (x, y, s, r, draw) => { g.save(); g.translate(x, y); g.rotate(r); g.scale(s, s); draw(); g.restore(); };
const spiky = (n, a, b) => { for (let i = 0; i < n * 2; i++) { const r = i % 2 ? b : a, q = i * Math.PI / n - Math.PI / 2; g[i ? "lineTo" : "moveTo"](Math.cos(q) * r, Math.sin(q) * r); } g.closePath(); };
const words = (s, size, fill = "#FFF") => { g.font = `900 ${size}px "Courier New", monospace`; g.textAlign = "center"; g.textBaseline = "middle"; g.lineJoin = "round"; g.lineWidth = Math.max(4, size * .2); g.strokeStyle = "#000"; g.strokeText(s, 0, 0); g.fillStyle = fill; g.fillText(s, 0, 0); };
const blobs = (list, fill = "#FFF") => { g.fillStyle = "#000"; for (const [x, y, r] of list) { g.beginPath(); g.arc(x, y, r + 2.5, 0, TAU); g.fill(); } g.fillStyle = fill; for (const [x, y, r] of list) { g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); } };
const CLOUD = [[-24, 2, 13], [-9, -8, 17], [12, -7, 16], [26, 3, 12], [0, 6, 15]];
const SHAPES = {
  star: b => ink(() => spiky(5, 11, 4.8), b.fill || GOLD), spark: b => ink(() => spiky(4, 11, 3), b.fill || "#FFF", 2),
  heart: () => ink(() => { g.moveTo(0, 10); g.bezierCurveTo(-17, -2, -9, -15, 0, -6); g.bezierCurveTo(9, -15, 17, -2, 0, 10); }, RED),
  note: b => { ink(() => { g.moveTo(5, 7); g.lineTo(5, -13); if (b.two) { g.lineTo(18, -16); g.lineTo(18, 4); } else g.quadraticCurveTo(14, -10, 13, -2); }, null, 1.6); blobs(b.two ? [[1, 8, 5], [14, 5, 5]] : [[1, 8, 5]], "#000"); },
  drop: () => ink(() => { g.moveTo(0, -10); g.quadraticCurveTo(8, 1, 5, 6); g.arc(0, 6, 5, 0, Math.PI); g.quadraticCurveTo(-8, 1, 0, -10); }, SKY, 2),
  feather: () => { ink(() => g.ellipse(0, 0, 12, 4, 0, 0, TAU), "#7C8A9C", 1.5); g.beginPath(); g.moveTo(-15, 0); g.lineTo(10, 0); g.lineWidth = 1; g.stroke(); },
  puff: b => blobs([[0, 0, 7], [8, -3, 5], [-7, -2, 5]]), text: b => words(b.text, b.big || 22, b.fill),
};
const toss = (kind, [x, y], o = {}) => { if (still || bits.length > 90) return; const a = o.angle ?? -Math.PI / 2 + (Math.random() - .5) * (o.spread ?? 1.2), v = (o.speed ?? 70) * (.7 + Math.random() * .6) * U; bits.push({kind, x: x + (Math.random() - .5) * (o.wide || 0) * U, y: y + (Math.random() - .5) * (o.tall || 0) * U, vx: Math.cos(a) * v, vy: Math.sin(a) * v, g: (o.g || 0) * U, life: o.life || 1.3, age: 0, size: (o.size || 1) * (.8 + Math.random() * .4), rot: o.rot ?? (Math.random() - .5) * .6, vr: o.spin || 0, sway: o.sway || 0, ...o.b}); };
// stick something to her head, so it moves and turns with it
const onHead = (p, draw) => { const [x, y] = olive.point(p), L = olive.last, a = L.at; g.save(); g.translate(x, y); g.rotate(a.tilt || 0); g.scale((a.flip ?? 1) * U, U); g.rotate((L.set.head + L.set.tilt + L.set.lean)); draw(); g.restore(); };
const lines = (x, y, a, b, n, turn = 0, w = 4) => line(() => { for (let i = 0; i < n; i++) { const q = i / n * TAU + turn; g.moveTo(x + Math.cos(q) * a * U, y + Math.sin(q) * a * U); g.lineTo(x + Math.cos(q) * b * U, y + Math.sin(q) * b * U); } }, "#FFF", w * U);
const over = (dx, dy) => { const [x, y] = olive.point(TOP); return [clamp(x + dx * U, 34 * U, room.clientWidth - 34 * U), Math.max(30 * U, y + dy * U)]; };
const stamp = (T, good) => { if (T > 1.9) return; const [x, y] = over(-78, -34); g.globalAlpha = fade(T, 1.5, 1.9); at(x, y, U * pop(T - .1), -.12, () => { ink(() => g.arc(0, 0, 25, 0, TAU), good ? "#FFF" : RED); g.beginPath(); if (good) { g.moveTo(-11, 1); g.lineTo(-3, 10); g.lineTo(12, -10); } else { g.moveTo(-9, -9); g.lineTo(9, 9); g.moveTo(9, -9); g.lineTo(-9, 9); } g.lineWidth = 7; g.strokeStyle = good ? "#000" : "#FFF"; g.stroke(); }); g.globalAlpha = 1; };

// the beat, for dancing: from the microphone, or from her own tune
const beat = {pos: 0, gap: .52, last: 0};
const FEEL = {
  neutral: {},
  happy: {
    pose: T => ({head: -.05, tilt: wob(T, 5) * .07, smile: T % 2.4 < 1.7 ? 1 : 0, tail: wob(T, 16) * .06}), place: T => ({air: Math.abs(wob(T, 5.2)) * .022, squash: -.03 * Math.abs(wob(T, 5.2))}),
    room: () => ({energy: .35, edge: .25}), fx: () => { if (every("happy", .22)) toss("spark", olive.point(CHEST), {wide: 260, tall: 260, speed: 25, life: .8, size: .9, spin: 2}); },
  },
  excited: {
    pose: T => ({calm: .5, head: -.1 + wob(T, 19) * .07, stretch: 14, wide: .3, ruffle: .6, tail: wob(T, 26) * .1}), place: T => { const q = Math.abs(wob(T, 8.5)); return {air: q * .075, squash: .1 * (1 - q) - .05, tilt: wob(T, 8.5) * .05}; },
    room: () => ({energy: .9, edge: .7, speed: .4}), fx: T => { const c = olive.point(CHEST); if (T < .1 && every("burst", 1)) for (let i = 0; i < 16; i++) toss("star", c, {angle: i / 16 * TAU, speed: 270, life: .9, g: 220, spin: 6}); if (every("excited", .13)) toss("star", c, {wide: 220, speed: 190, spread: 2, life: 1, g: 260, spin: 6, size: .8}); },
  },
  laughing: {
    pose: T => ({calm: .2, head: -.24 + wob(T, 24) * .035, smile: 1, ruffle: .45, puff: .03 + .03 * wob(T, 24)}), place: T => ({air: Math.abs(wob(T, 12)) * .014, tilt: -.05 + wob(T, 12) * .02, squash: wob(T, 24) * .025}),
    room: () => ({energy: .6, edge: .4}), fx: T => { if (every("ha", .27)) toss("text", olive.point(BEAK), {angle: -1.1 + Math.random() * .9 - .5, speed: 120, life: 1, size: 1, b: {text: "HA", big: 24}}); if (every("tear", .5)) toss("drop", olive.point(EYE), {angle: -2.4, speed: 90, g: 380, life: .8, size: .6}); },
  },
  love: {
    pose: T => ({calm: .4, tilt: .14 + wob(T, 2.6) * .05, wide: .35, puff: .04}), place: T => ({tilt: wob(T, 2.6) * .025}), room: () => ({wash: [1, .52, .5, .35], energy: .5, edge: .45}),
    fx: () => { if (every("love", .2)) toss("heart", olive.point(TOP), {wide: 90, tall: 30, speed: 65, life: 1.8, sway: 26, size: 1.1, rot: 0}); },
  },
  proud: {
    pose: T => ({calm: .35, head: -.2, stretch: 20, puff: .15, breathe: .03, smile: T % 3 > 1.6 ? 1 : 0, tail: -.06}), place: () => ({s: 1.05}), room: () => ({energy: .5, edge: .6}),
    fx: T => { const f = clamp(T / .45), y = -70 * (1 - ease(f)) - 1; onHead(TOP, () => { g.translate(0, y - 8); g.rotate(-.12); g.scale(pop(T), pop(T)); ink(() => { g.moveTo(-20, 8); g.lineTo(-24, -15); g.lineTo(-10, -4); g.lineTo(0, -21); g.lineTo(10, -4); g.lineTo(24, -15); g.lineTo(20, 8); g.closePath(); }, GOLD); }); if (every("proud", .5)) toss("spark", over(0, -20), {wide: 80, tall: 40, speed: 12, life: .7}); },
  },
  cool: {
    pose: T => ({calm: .25, head: -.07 + (T > .9 ? .09 * Math.max(0, wob(T - .9, 5)) : 0), stretch: 6}), room: () => ({energy: .35, edge: .5, speed: .14}),
    fx: T => onHead(EYE, () => { g.translate(0, -130 * (1 - ease(clamp(T / .75)))); g.fillStyle = "#000"; for (const [x, y, w, h] of [[-50, -11, 74, 6], [-15, -7, 36, 7], [-12, 0, 30, 6], [-8, 6, 20, 5]]) g.fillRect(x, y, w, h); g.fillStyle = "#FFF"; for (const [x, y] of [[-9, -4], [-4, 1], [1, -4], [6, 1]]) g.fillRect(x, y, 5, 5); if (T > .8 && T < 1.5) at(16, -10, pop(T - .8) * fade(T, 1.2, 1.5) * 1.3, T * 2, () => SHAPES.spark({})); }),
  },
  thinking: {
    pose: () => ({head: -.1, tilt: -.08}), room: () => ({}),
    fx: T => { const [x, y] = over(-62, -62), [hx, hy] = olive.point(TOP), s = U * pop(T); at(hx - 16 * U, hy - 18 * U, s, 0, () => blobs([[0, 0, 4]])); at(hx - 30 * U, hy - 32 * U, s, 0, () => blobs([[0, 0, 6]])); at(x, y + wob(T, 2) * 3, s, 0, () => { blobs(CLOUD); g.fillStyle = "#000"; for (let i = 0; i < 3; i++) { g.beginPath(); g.arc(-13 + i * 13, -1 - 5 * Math.max(0, wob(T - i * .18, 6)), 4, 0, TAU); g.fill(); } }); },
  },
  idea: {
    pose: T => ({calm: .4, head: -.16, stretch: 24 * fade(T, .1, 1), wide: .4 * fade(T, .4, 1.6)}), place: T => ({air: T < .35 ? Math.sin(T / .35 * Math.PI) * .06 : 0}), room: T => ({energy: .5, edge: .5 + fade(T, 0, .8)}),
    fx: T => { const [x, y] = over(-14, -58), on = T > .25 && !(T > .42 && T < .5); if (on) lines(x, y, 28, 38 + 3 * wob(T, 9), 9, T * .4, 3); at(x, y, U * pop(T), wob(T, 3) * .06, () => { ink(() => { g.arc(0, -3, 16, 2.2, .95); g.lineTo(6, 17); g.lineTo(-6, 17); g.closePath(); }, on ? GOLD : "#FFF"); ink(() => g.rect(-6, 17, 12, 7), "#999", 2); }); },
  },
  confused: { // the dog tilt: over to one side, hold, then snap to the other
    pose: T => { const k = Math.floor(T / 1.5), f = ease(clamp((T % 1.5) / .09)), a = k % 2 ? .36 : -.44, b = k ? (k % 2 ? -.44 : .36) : 0; return {calm: .12, tilt: mix(b, a, f), yaw: .12, wide: .2, nod: 6}; }, room: () => ({energy: .25, edge: .15, speed: .05}),
    fx: T => [[-66, -30, 34, 0], [-22, -62, 46, .16], [30, -44, 30, .32]].forEach(([x, y, s, d], i) => { const [a, b] = over(x, y + wob(T + i, 3) * 4); at(a, b, U * pop(T - d), wob(T + i * 2, 2.4) * .25 + (i - 1) * .2, () => words("?", s)); }),
  },
  startled: {
    pose: T => ({calm: .15, stretch: 44 * fade(T, .15, 1.1) + 6, wide: .95 * fade(T, .5, 2) + .15, head: -.12, ruffle: fade(T, .2, .8), nod: -12 * fade(T, .2, 1), tail: .14 * fade(T, .3, 1)}), place: T => ({air: T < .42 ? Math.sin(T / .42 * Math.PI) * .14 : 0, squash: T < .42 ? -.1 : landing(T - .42)}), room: T => ({edge: 1.2 * fade(T, 0, .7), energy: .6 * fade(T, .1, 1)}),
    fx: T => { const h = olive.point(EYE); if (T < .1 && every("fright", .6)) for (let i = 0; i < 9; i++) toss("feather", olive.point(CHEST), {angle: i / 9 * TAU, speed: 170, life: 1.7, g: 90, spin: 4, sway: 30}); if (T < .5) lines(...h, 52 + T * 60, 74 + T * 90, 12, .1); if (T < 1.8) { g.globalAlpha = fade(T, 1.4, 1.8); const [x, y] = over(6, -52); at(x, y, U * pop(T), .1, () => words("!", 66, RED)); g.globalAlpha = 1; } },
  },
  yes: { pose: T => ({calm: .3, head: T < 1.5 ? .34 * Math.abs(wob(T, 7)) - .06 : 0, nod: T < 1.5 ? 10 * Math.abs(wob(T, 7)) : 0, smile: T > .9 && T < 2 ? 1 : 0}), room: T => ({edge: .4 * fade(T, .5, 1.6), energy: .3}), fx: T => stamp(T, true) },
  no: { pose: T => { const k = fade(T, 1.2, 1.8); return {calm: .3, yaw: (.3 + .3 * wob(T, 13)) * k, nod: wob(T, 13) * 20 * k, head: .04, lid: .3 * k}; }, room: T => ({wash: [.95, .35, .15, .3 * fade(T, .8, 1.8)]}), fx: T => stamp(T, false) },
  sorry: { // head hung low, with her own personal rain cloud
    pose: T => { const k = ease(clamp(T / .5)); return {calm: .12, head: .5 * k, nod: 8 * k, lean: .07 * k, stretch: -14 * k, lid: .45 * k, tail: .06 * k}; }, place: T => ({s: 1 - .05 * ease(clamp(T / .5))}), room: () => ({wash: [.42, .52, .68, .62], edge: -.2, energy: -.05, speed: -.04}),
    fx: T => { const [x, y] = over(-6, -64); at(x, y + wob(T, 1.6) * 3, U * pop(T) * 1.15, 0, () => blobs(CLOUD, "#C9D2DE")); if (every("rain", .09)) toss("drop", [x, y + 18 * U], {wide: 56, angle: Math.PI / 2, speed: 170, life: .5, size: .45, rot: 0, g: 200}); },
  },
  angry: {
    pose: T => ({calm: .2, head: .12 + wob(T, 46) * .012, nod: 8 + wob(T, 52) * 2.5, lean: .04, puff: .11, lid: .36, ruffle: .3, tail: wob(T, 30) * .05}), place: T => { const q = (T * 1.9) % 1; return {squash: q < .18 ? .09 * Math.sin(q / .18 * Math.PI) : 0, air: q > .8 ? Math.sin((q - .8) / .2 * Math.PI) * .012 : 0}; }, room: T => ({wash: [1, .2, .08, .6], energy: .7, edge: .5 + .3 * wob(T, 12), speed: .35}),
    fx: T => { const k = 1 + .16 * Math.max(0, wob(T, 9)); onHead([632, 78], () => { g.scale(1.5 * k * pop(T), 1.5 * k * pop(T)); for (let i = 0; i < 4; i++) { g.save(); g.rotate(i * Math.PI / 2 + .2); line(() => { g.moveTo(3.5, -13); g.quadraticCurveTo(3.5, -3.5, 13, -3.5); }, RED, 4); g.restore(); } }); if (every("steam", .16)) { const s = due.side = -(due.side || 1); toss("puff", olive.point(NAPE), {angle: -Math.PI / 2 + s * .9, speed: 120, life: .6, size: .9}); } },
  },
  sleepy: {
    pose: T => { const k = ease(clamp(T / 1.6)); return {calm: .05, head: (.34 + wob(T, 1.5) * .04) * k, lid: .3 + .68 * k, stretch: -12 * k, puff: .05 * k * (1 + wob(T, 1.5))}; }, room: () => ({wash: [.32, .22, .42, .6], edge: -.25, energy: -.08, speed: -.05}),
    fx: T => { if (T > 1.5 && every("zed", .95)) toss("text", olive.point(TOP), {angle: -1.15, speed: 42, life: 2.6, sway: 14, rot: -.15, b: {text: "Z", big: 26, grow: 1}}); if (T > 2) { const q = (T % 4.2) / 4.2, r = q < .93 ? 3 + 15 * Math.sin(q / .93 * Math.PI * .5) * (1 + .05 * wob(T, 5)) : 0, [x, y] = olive.point(BEAK); if (r) { g.globalAlpha = .75; ink(() => g.arc(x + r * .8 * U, y + r * .5 * U, r * U, 0, TAU), SKY, 1.5); g.globalAlpha = 1; } } },
  },
  dead: { // goes stiff, keels over, and leaves for a better place
    pose: T => ({calm: 0, stretch: 12, head: -.1, tail: T > 1 && T % 1.7 < .12 ? .16 : 0, wide: T < .5 ? .5 : 0, lid: T > .3 ? 1 : 0}),
    place: T => { const f = ease(clamp((T - .55) / .42)), k = T - .97; return {tilt: (T < .55 ? wob(T, 30) * .02 : 0) + f * 2.86, air: f * .5 + (T > .55 && T < .97 ? Math.sin((T - .55) / .42 * Math.PI) * .1 : 0), squash: k > 0 ? landing(k) * .5 : 0, shade: 0, s: 1 - .12 * f}; }, room: () => ({wash: [.36, .36, .4, .82], edge: -.3, energy: -.1, speed: -.06}),
    fx: T => { onHead(EYE, () => { if (T > .3) line(() => { g.moveTo(-9, -9); g.lineTo(9, 9); g.moveTo(9, -9); g.lineTo(-9, 9); }, "#FFF", 5); }); if (T > 1.35) { const q = T - 1.35, S = olive.last.S * roomy, [cx, cy] = olive.point(CHEST), s = .4, x = cx + wob(q, 1.8) * 22 * U, y = cy - 30 * U - Math.min(q * 34 * U, S * .35) + wob(q, 2.4) * 5, w = S * s; g.save(); g.globalAlpha = .72 * clamp(q / .4); g.filter = "grayscale(1) brightness(1.9)"; g.drawImage($("#olive"), x - w / 2, y - w / 2, w, w); g.filter = "none"; g.restore(); g.globalAlpha = clamp(q / .4); line(() => g.ellipse(x + w * .3, y - w * .33, w * .13, w * .045, -.1, 0, TAU), GOLD, 4); g.globalAlpha = 1; } },
  },
  dancing: {
    pose: () => { const b = beat.pos, q = b % 1, hit = q < .25 ? ease(q / .25) : 1 - ease((q - .25) / .75), side = Math.floor(b) % 2 ? 1 : -1; return {calm: 0, nod: hit * 26 - 6, head: hit * .1 + side * .06, tilt: side * .16 * hit, lean: side * .06 * Math.sin(q * Math.PI), smile: Math.floor(b / 8) % 2, tail: side * .12 * hit, ruffle: Math.floor(b) % 16 > 13 ? .8 : 0}; },
    place: () => { const b = beat.pos, q = b % 1; return {flip: Math.floor(b / 4) % 2 ? -1 : 1, air: Math.sin(q * Math.PI) * (Math.floor(b) % 8 > 5 ? .07 : .022), squash: .09 * Math.exp(-7 * q), tilt: Math.sin(b * Math.PI) * .05}; },
    room: () => { const b = beat.pos, h = b / 8 * TAU; return {wash: [.62 + .38 * Math.sin(h), .42 + .3 * Math.sin(h + 2.1), .5 + .45 * Math.sin(h + 4.2), .62], energy: .3 + .9 * Math.exp(-5 * (b % 1)), edge: .3 + 1.1 * Math.exp(-5 * (b % 1)), speed: .35}; },
    fx: () => { const n = Math.floor(beat.pos); if (n !== due.note && !still) { due.note = n; toss("note", over(n % 2 ? 40 : -60, -10), {speed: 80, life: 1.5, sway: 24, size: 1.3, b: {two: n % 3 === 0}}); if (n % 4 === 0) ripple(room.clientWidth / 2, room.clientHeight * .85); } },
  },
};
const feel = name => { if (!FEEL[name]) name = "neutral"; if (name === feeling) return; feeling = name; felt = clock; due = {}; if (still) frame(clock, 0); };
const feltFor = () => still ? 1.2 : clock - felt;
const feelPose = base => (t, who) => { const b = base(t, who), m = FEEL[feeling].pose?.(feltFor()) || {}, calm = m.calm ?? 1, out = {}; for (const k of new Set([...Object.keys(b), ...Object.keys(m)])) out[k] = (b[k] || 0) * calm + (m[k] || 0); out.yaw = clamp(out.yaw || 0, 0, .7); return out; };
function feelPlace(p, dt) { const m = FEEL[feeling].place?.(feltFor()) || {}, rh = room.clientHeight, k = still ? 1 : 1 - Math.exp(-dt * 26); for (const n in body) { const want = n === "s" ? (m.s ?? 1) * birdRoom() : m[n] ?? (n === "flip" || n === "s" ? 1 : n === "shade" ? m.air ?? 0 : 0); body[n] += (want - body[n]) * k; } return {...p, air: (p.air || 0) + body.air * rh, shade: (p.air || 0) + body.shade * rh, squash: (p.squash || 0) + body.squash, tilt: (p.tilt || 0) + body.tilt, flip: body.flip, s: p.s * body.s}; }
function feelRoom(want, dt) { const m = FEEL[feeling].room?.(feltFor()) || {}, w = m.wash || [...air.wash.slice(0, 3), 0], k = still ? 1 : 1 - Math.exp(-dt * 8); air.wash = air.wash.map((x, i) => x + (w[i] - x) * k); for (const n of ["energy", "edge", "speed"]) want[n] = Math.max(0, want[n] + (m[n] || 0)); return want; }
function drawFeeling(dt) {
  const w = room.clientWidth, h = room.clientHeight, d = Math.min(2, devicePixelRatio || 1); if (fxc.width !== Math.round(w * d) || fxc.height !== Math.round(h * d)) { fxc.width = Math.round(w * d); fxc.height = Math.round(h * d); } g.setTransform(d, 0, 0, d, 0, 0); g.clearRect(0, 0, w, h); if (!olive.last) return;
  you.hidden = showing() && (state === "talking" || state === "idle"); U = clamp(olive.last.S * roomy / 390, .42, 1.5); FEEL[feeling].fx?.(feltFor());
  bits = bits.filter(b => (b.age += dt) < b.life); for (const b of bits) { b.vy += b.g * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.rot += b.vr * dt; const f = b.age / b.life; g.globalAlpha = clamp((1 - f) * 3); at(b.x + Math.sin(b.age * 4) * b.sway * U * f, b.y, U * b.size * clamp(b.age / .08) * (b.grow ? .5 + f : 1), b.rot, () => SHAPES[b.kind](b)); } g.globalAlpha = 1;
}
