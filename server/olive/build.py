"""Joins the birds and room (puppet folder) with Olive's feelings and the chat code. Run it after changing any of them."""
import base64, json, pathlib, re, sys
d = pathlib.Path(__file__).parent; src = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else d; p = d.parent / "puppet"; t = (p / "talk-template.html").read_text("utf-8")
def sub(a, b):
    global t
    assert t.count(a) == 1, (t.count(a), a); t = t.replace(a, b)
birds = (p / "birds.json").read_text("utf-8")
sub("SCENES = __SCENES__, CLIPS = __CLIPS__;", "HEADS = {olive: {headC: [668, 118], headY: [225, 150]}, marple: {headC: [190, 140], headY: [300, 200]}};\nfor (const n in HEADS) Object.assign(BIRDS[n].at, HEADS[n]);")
flock = json.loads((p / "flock.json").read_text("utf-8"))  # birds added since, cut by puppet/cut-flock.py
for n, b in flock.items(): b["img"] = "data:image/webp;base64," + base64.b64encode((p / f"{n}.webp").read_bytes()).decode()
sub("BIRDS = __BIRDS__", "BIRDS = " + json.dumps(json.loads(birds) | flock))
# her head can tilt, her neck can stretch, her eyes can widen, half close or smile
sub("tail, lean, time, chestR; uniform vec2 chest,", "tail, lean, time, chestR, tilt, stretch; uniform vec2 headC, headY, chest,")
sub("  q.x -= (q.x - neck.x) * yaw * n;", "  q = turn(q, headC, tilt * ramp(headY, p.y) * ramp(neckX, p.x)); q.y -= stretch * n;\n  q.x -= (q.x - neck.x) * yaw * n;")
sub("uniform float lid; uniform vec2 eye, eyeR;", "uniform float lid, wide, smile; uniform vec2 eye, eyeR;")
sub("vec4 c = texture2D(t, uv); vec2 e = (uv * size - eye) / eyeR;", "vec2 P = uv * size - eye, e = P / eyeR; float L = length(e) / 1.9; vec4 c = texture2D(t, L < 1. ? (eye + P * mix(1., 1. / (1. + wide), 1. - L * L)) / size : uv);")
sub("  gl_FragColor = vec4(c.rgb * c.a, c.a); }`;\nfunction program", "  if (smile > .5 && dot(e, e) < 1.15) c.rgb = mix(vec3(.06), lidA, smoothstep(.16, .30, abs(e.y + .35 - .95 * e.x * e.x)));\n  gl_FragColor = vec4(c.rgb * c.a, c.a); }`;\nfunction program")
t = t.replace("head: 0, nod: 0, yaw: 0, puff: 0, ruffle: 0, tail: 0, lean: 0", "head: 0, nod: 0, yaw: 0, puff: 0, ruffle: 0, tail: 0, lean: 0, tilt: 0, stretch: 0, wide: 0, lid: 0, smile: 0")
sub("      set({fit: [fit, fit * H / W],", "      const pull = {fit: [fit, fit * H / W],")
sub("lid: burst(t + B.offset, 2.7, .12, 9)});", "lid: Math.max(now.lid, burst(t + B.offset, 2.7, .12, 9)), smile: now.smile, wide: now.wide, tilt: now.tilt * dir, stretch: now.stretch * px}; set(pull); bird.last = {S, at, x, y, rh, set: pull};")
sub("scale(${at.s * (1 + sq * .7)}, ", "scale(${at.s * (1 + sq * .7) * (at.flip ?? 1)}, ")
sub("far = clamp(1 - (at.air || 0) / (rh * .4), .25)", "far = clamp(1 - (at.shade ?? at.air ?? 0) / (rh * .4), .25)")
sub('* S * .9 * at.s}px, ', '* S * .9 * at.s * (at.flip ?? 1)}px, ')  # the shadow turns with them
# where a spot on the photo is on screen right now (same sums as the drawing code)
sub("  const image = new Image(); bird.loaded", """  bird.point = p => {
    const {S, at, x, y, rh, set: u} = bird.last, A = B.at, r = (e, v) => ease(clamp((v - e[0]) / (e[1] - e[0]))), turn = (v, c, a) => { const s = Math.sin(a), k = Math.cos(a), X = v[0] - c[0], Y = v[1] - c[1]; return [c[0] + k * X - s * Y, c[1] + s * X + k * Y]; };
    const n = r(A.neckY, p[1]) * r(A.neckX, p[0]); let q = turn(p, A.headC, u.tilt * r(A.headY, p[1]) * r(A.neckX, p[0])); q[1] -= u.stretch * n; q[0] -= (q[0] - A.neck[0]) * u.yaw * n; q = turn(q, A.neck, u.head * n); q[0] += u.nod * n; q[1] += Math.abs(u.nod) * .25 * n; q = turn(q, A.foot, u.lean * r(A.leanY, p[1]));
    const [fx, fy] = u.fit, sq = at.squash || 0, X = (q[0] / W * 2 - 1) * fx / 2 * S * at.s * (1 + sq * .7) * (at.flip ?? 1), Y = -(1 - q[1] / H) * fy * S * at.s * (1 - sq), a = at.tilt || 0;
    return [x + S / 2 + X * Math.cos(a) - Y * Math.sin(a), rh + y - (at.air || 0) + X * Math.sin(a) + Y * Math.cos(a)];
  };
  const image = new Image(); bird.loaded""")
# the room can change colour with her mood
sub("uniform float dpr, ph, t, energy", "uniform vec4 wash; uniform float dpr, ph, t, energy")
sub("  gl_FragColor = vec4(col, 1.); }`;", "  col = mix(col, wash.rgb * (.35 + .85 * dot(col, vec3(.4, .5, .1))), wash.a);\n  gl_FragColor = vec4(col, 1.); }`;")
sub("const want = {energy: 0, edge: 0, spin: 0, side: 0, speed: .1, ...MOOD[state](t)}, k", "const want = feelRoom({energy: 0, edge: 0, spin: 0, side: 0, speed: .1, ...MOOD[state](t)}, dt), k")
sub("side: mood.side, r0:", "side: mood.side, wash: air.wash, r0:")
sub("const loud = {olive: 0, marple: 0};", "const loud = {olive: 0, marple: 0, you: 0};")
sub("head: .13 + l(0) * .06, nod: 15 + l(1) * 5", "head: .13 + l(0) * .06 + loud.you * .03, nod: 15 + l(1) * 5 + loud.you * 5")
sub("edge: .7 + .55 * voice(t + 9)", "edge: .35 + 1.1 * loud.you")
m = re.search(r"olive\.draw\(t, dt, (POSE\[.*\]), placeOlive\(T\)\);", t); t = t.replace(m[0], f"olive.draw(t, dt, feelPose({m[1]}), feelPlace(placeOlive(T), dt)); drawFeeling(dt);")
# while a job is on, Marple works away quietly at the back
sub('POSE["needs you"], placeMarple(T));', 'POSE["needs you"], placeMarple(T)); if (working && state !== MARPLE) marple.draw(t, dt, POSE.thinking, {...BACK, z: 1, air: still ? 0 : Math.max(0, Math.sin(t * 2.1) - .93) * 60});')
a, b = t.index("// ---------- the voices ----------"), t.index('addEventListener("pointerdown"')
t = t[:a] + "\n".join((src / f).read_text("utf-8") for f in ("feelings.js", "windows.js", "chat.js")) + "\n" + (d / "jobs.js").read_text("utf-8") + "\n" + (d / "code.js").read_text("utf-8") + "\n" + (d / "poems.js").read_text("utf-8") + '\ndocument.documentElement.dataset.ready = "yes";' + "\n" + t[b:]
# the page around her
sub('<canvas class="bird" id="marple" role="img" aria-label="Marple the pigeon"></canvas></div>', '<canvas class="bird" id="marple" role="img" aria-label="Mabel Marple the pigeon"></canvas><canvas id="fx" aria-hidden="true"></canvas><div id="tabs" hidden></div><div id="windows"></div></div>\n<div id="log" role="log" hidden></div>')
sub('<p id="said" aria-live="polite"></p>', '<p id="you"></p>\n<p id="said" aria-live="polite"></p>')
t, n = re.subn(r'<p class="credit">.*?</p>', '<form id="type" hidden><input aria-label="Type to Olive" placeholder="type to Olive" autocomplete="off" maxlength="4000"><button>send</button></form>\n<p class="credit"></p>', t); assert n == 1
sub("<title>Olive and Marple</title>", '<script>addEventListener("error", e => { document.documentElement.dataset.broken = e.message + " (line " + e.lineno + ")"; });</script><link rel="icon" href="data:,"><title>Olive</title>')
sub("</style>", (src / "style.css").read_text("utf-8") + "</style>")
(src / "olive.html").write_text(t, "utf-8"); print("olive.html", len(t) // 1024, "KB")
