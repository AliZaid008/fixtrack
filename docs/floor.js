// The workshop floor: every ticket is a device standing at the station of its status.
import * as T from "./vendor/three.min.js";

const STATIONS = ["Received", "Diagnosing", "Waiting for Parts", "Repairing", "Ready", "Delivered"];
const C = { floor: 0x1d4034, deck: 0xe9dfca, edge: 0xc99538, dark: 0x16211c, red: 0xcf4b28, green: 0x4f9a5d, wood: 0xa8743f, steel: 0x8b9895, bone: 0xf4ecdc, sky: 0x9cc3bd, orange: 0xe07a2f };
const GAP = 6.95, sx = (i) => (i - 2.5) * GAP;
const ease = (k) => (k < .5 ? 4 * k ** 3 : 1 - (-2 * k + 2) ** 3 / 2), out = (k) => 1 - (1 - k) ** 3, clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const mats = {};
const mat = (c, o = {}) => { const k = c + JSON.stringify(o); return mats[k] || (mats[k] = new T.MeshStandardMaterial({ color: c, roughness: .72, metalness: .05, ...o })); };

export function createFloor(canvas, on) {
  const r = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
  r.outputColorSpace = T.SRGBColorSpace; r.toneMapping = T.ACESFilmicToneMapping; r.toneMappingExposure = 1.18;
  r.shadowMap.enabled = true; r.shadowMap.autoUpdate = false;
  const scene = new T.Scene(), cam = new T.PerspectiveCamera(31, 1, .5, 160);
  scene.background = new T.Color(0x17352b); scene.fog = new T.Fog(0x17352b, 42, 84);
  const hemi = new T.HemisphereLight(0xfff3dc, 0x24493d, 1.5), sun = new T.DirectionalLight(0xffe7c2, 2.7);
  sun.position.set(-13, 25, 14); sun.castShadow = true; sun.shadow.mapSize.set(1536, 1536); sun.shadow.radius = 5; sun.shadow.bias = -.0006; sun.shadow.normalBias = .04;
  Object.assign(sun.shadow.camera, { left: -27, right: 27, top: 19, bottom: -17, near: 2, far: 64 });
  scene.add(hemi, sun);
  const lamps = [1, 3].map((i) => { const l = new T.SpotLight(0xffc98a, 0, 16, .62, .7, 1.2); l.position.set(sx(i), 7, -1); l.target.position.set(sx(i), 0, 0); scene.add(l, l.target); return l; });

  const press = [];                       // things that answer when pressed
  const anims = new Set();
  const anim = (ms, step, done) => { const a = { t0: clock, ms, step, done }; anims.add(a); return a; };
  let clock = 0;

  const mesh = (g, m, x = 0, y = 0, z = 0, p = scene) => { const o = new T.Mesh(g, m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; p.add(o); return o; };
  const box = (w, h, d, c, x, y, z, p, o) => mesh(new T.BoxGeometry(w, h, d), typeof c === "number" ? mat(c, o) : c, x, y, z, p);
  const cyl = (a, b, h, c, x, y, z, p, o) => mesh(new T.CylinderGeometry(a, b, h, 24), mat(c, o), x, y, z, p);
  const slab = (w, d, h, rad, c, o) => { const s = new T.Shape(), a = w / 2, b = d / 2; s.moveTo(-a + rad, -b); s.lineTo(a - rad, -b); s.quadraticCurveTo(a, -b, a, -b + rad); s.lineTo(a, b - rad); s.quadraticCurveTo(a, b, a - rad, b); s.lineTo(-a + rad, b); s.quadraticCurveTo(-a, b, -a, b - rad); s.lineTo(-a, -b + rad); s.quadraticCurveTo(-a, -b, -a + rad, -b);
    const g = new T.ExtrudeGeometry(s, { depth: h, bevelEnabled: true, bevelThickness: .03, bevelSize: .03, bevelSegments: 2, curveSegments: 8 }); g.rotateX(-Math.PI / 2); const m = new T.Mesh(g, typeof c === "number" ? mat(c, o) : c); m.castShadow = m.receiveShadow = true; return m; };
  const decal = (w, h, draw, x, y, z, p = scene, flat = true) => { const c = document.createElement("canvas"); c.width = 1024; c.height = Math.round(1024 * h / w); const g = c.getContext("2d"); draw(g, c.width, c.height); const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8;
    const m = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false })); if (flat) m.rotation.x = -Math.PI / 2; m.position.set(x, y, z); p.add(m); m.userData.redraw = (d) => { g.clearRect(0, 0, c.width, c.height); d(g, c.width, c.height); t.needsUpdate = true; }; return m; };
  const type = (g, s, x, y, px, col, w = 800, al = "left", max = 0) => { g.font = `${w} ${px}px Archivo, Arial, sans-serif`; g.fontStretch = "expanded"; g.textAlign = al; g.textBaseline = "alphabetic"; g.fillStyle = col; const wide = g.measureText(s).width; if (max && wide > max) { g.save(); g.translate(x, y); g.scale(Math.max(max / wide, .5), Math.max(max / wide, .5) ** .6); g.fillText(s, 0, 0); g.restore(); } else g.fillText(s, x, y); };

  /* ---- the room ---- */
  const ground = mesh(new T.PlaneGeometry(240, 160), mat(C.floor, { roughness: .95 })); ground.rotation.x = -Math.PI / 2; ground.castShadow = false;
  const wall = box(70, 7.5, .5, 0x2a5747, 0, 3.75, -11.4); wall.castShadow = false;
  box(70, .18, .7, C.edge, 0, 7.55, -11.35); box(70, .5, .6, 0x1a3a2f, 0, .25, -11.3);
  decal(11.5, 2, (g, w, h) => { type(g, "FixTrack", w / 2, h * .84, 190, "#efe3cb", 900, "center", w * .96); }, -14.2, 4.9, -11.1, scene, false);
  /* belt that joins the stations */
  box(GAP * 5 + 7, .22, 1.5, 0x122a22, 0, .11, 5.2); [-.78, .78].forEach((z) => box(GAP * 5 + 7, .3, .1, C.edge, 0, .15, 5.2 + z, scene, { metalness: .5, roughness: .4 }));
  const slats = new T.InstancedMesh(new T.BoxGeometry(.1, .05, 1.36), mat(0x31584a), 60), dummy = new T.Object3D(); slats.receiveShadow = true; scene.add(slats);

  const decks = STATIONS.map((name, i) => {
    const g = new T.Group(); g.position.x = sx(i); scene.add(g);
    const trim = slab(6.55, 8.1, .2, .5, mat(C.edge, { metalness: .45, roughness: .42 })), top = slab(6.31, 7.86, .2, .42, new T.MeshStandardMaterial({ color: C.deck, roughness: .8 }));
    trim.position.y = .02; top.position.y = .13; g.add(trim, top); top.userData.station = i; press.push(top);
    decal(6, 1.5, (c, w, h) => { type(c, "0" + (i + 1), 26, h * .74, 178, "rgba(22,33,28,.2)", 900); }, 0, .38, 3.05, g);
    const label = decal(6, 1.5, () => {}, 0, .385, 3.05, g);
    return { g, top, label, name, n: -1 };
  });
  const paintCount = (d, n) => { if (d.n === n) return; d.n = n; d.label.userData.redraw((c, w, h) => { type(c, d.name, 262, h * .74, 90, "#16211c", 800, "left", w - 330 - String(n).length * 128); type(c, String(n), w - 26, h * .74, 178, n ? "#cf4b28" : "rgba(22,33,28,.25)", 900, "right"); }); };

  /* ---- furniture ---- */
  const bench = (g, z = -2.7, w = 5.2) => { box(w, .16, 1.5, C.wood, 0, 1.36, z, g); [-1, 1].forEach((a) => box(.18, 1.05, 1.2, C.dark, a * (w / 2 - .3), .82, z, g)); };
  // 1 reception: counter and bell
  { const g = decks[0].g; box(5.2, 1.3, 1.3, 0x2f6b57, 0, .98, -2.8, g); box(5.5, .14, 1.6, C.wood, 0, 1.7, -2.8, g); box(1.5, .95, .1, C.dark, -1.4, 2.35, -2.9, g); box(1.35, .8, .03, mat(C.sky, { emissive: 0x9cc3bd, emissiveIntensity: .5 }), -1.4, 2.35, -2.83, g); cyl(.05, .05, .3, C.dark, -1.4, 1.86, -2.9, g);
    const bell = new T.Group(); bell.position.set(1.35, 1.78, -2.55); g.add(bell); cyl(.42, .46, .08, C.dark, 0, .04, 0, bell); const dome = mesh(new T.SphereGeometry(.38, 24, 12, 0, 7, 0, Math.PI / 2), mat(C.edge, { metalness: .85, roughness: .22 }), 0, .1, 0, bell); cyl(.06, .06, .12, C.edge, 0, .52, 0, bell, { metalness: .8, roughness: .25 });
    [dome].forEach((m) => { m.userData.press = "bell"; press.push(m); }); bell.userData.ring = () => anim(700, (k) => { bell.rotation.z = Math.sin(k * 40) * .16 * (1 - k); bell.scale.setScalar(1 + .18 * Math.sin(k * Math.PI)); }); decks[0].bell = bell; }
  // 2 diagnosing: bench, lamp, scope
  const lampHeads = [];
  const lamp = (g, x) => { cyl(.28, .32, .1, C.dark, x, 1.5, -3, g); const a = cyl(.05, .05, 1.5, C.edge, x + .25, 2.15, -3, g, { metalness: .7, roughness: .3 }); a.rotation.z = -.35; const h = mesh(new T.CylinderGeometry(.16, .5, .5, 24, 1, true), new T.MeshStandardMaterial({ color: C.red, side: T.DoubleSide, roughness: .5 }), x + .62, 2.78, -2.7, g); h.rotation.x = -.35; const b = mesh(new T.SphereGeometry(.17, 16, 12), new T.MeshStandardMaterial({ color: 0xffe2b0, emissive: 0xffc46b, emissiveIntensity: .7 }), x + .62, 2.66, -2.62, g); b.castShadow = false; h.userData.press = b.userData.press = "lamp"; press.push(h, b); lampHeads.push(b); };
  let scope;
  { const g = decks[1].g; bench(g); lamp(g, -2.2); box(1.7, 1.15, .7, 0x35463f, 1.1, 2.02, -2.9, g); scope = decal(1.3, .8, () => {}, 1.1, 2.07, -2.53, g, false); cyl(.55, .55, .05, C.steel, -.5, 1.47, -2.6, g); }
  // 3 waiting: a rack with a clock
  let hands;
  { const g = decks[2].g; [-2.4, 2.4].forEach((x) => box(.14, 3.1, 1.1, C.dark, x, 1.85, -2.9, g)); [.7, 1.75, 2.8].forEach((y) => box(4.9, .1, 1.1, C.wood, 0, y, -2.9, g)); const clk = new T.Group(); clk.position.set(0, 4.1, -2.9); g.add(clk); const f = cyl(.82, .82, .14, C.bone, 0, 0, 0, clk); f.rotation.x = Math.PI / 2; const rim = mesh(new T.TorusGeometry(.82, .08, 12, 40), mat(C.edge, { metalness: .7, roughness: .3 }), 0, 0, .05, clk); hands = [box(.07, .62, .04, C.dark, 0, 0, .1, clk), box(.09, .42, .04, C.red, 0, 0, .12, clk)]; hands.forEach((h, i) => h.geometry.translate(0, i ? .19 : .28, 0)); f.userData.press = rim.userData.press = "clock"; press.push(f, rim);
    [[-1.6, 1.0], [.4, .95], [1.6, 2.05]].forEach(([x, y]) => box(.9, .5, .7, 0xc79a62, x, y + .02, -2.85, g)); }
  // 4 repairing: bench, tools on a board
  { const g = decks[3].g; bench(g); lamp(g, -2.3); box(4, 1.7, .12, 0x2f6b57, .5, 2.75, -3.4, g); [[-.9, C.red], [-.3, C.edge], [.3, C.steel], [.9, C.orange], [1.5, C.bone]].forEach(([x, c]) => { box(.1, .95, .08, C.steel, x + .4, 2.75, -3.3, g); box(.2, .42, .16, c, x + .4, 2.35, -3.3, g); }); }
  // 5 ready: pickup shelves with a green light
  let beacon;
  { const g = decks[4].g; box(5, 2.5, .3, 0x2f6b57, 0, 1.55, -3.3, g); [1, 2].forEach((y) => box(5, .1, 1.1, C.wood, 0, y + .1, -2.8, g)); beacon = mesh(new T.SphereGeometry(.26, 20, 14), new T.MeshStandardMaterial({ color: C.green, emissive: C.green, emissiveIntensity: .8 }), 0, 3.1, -3.2, g); }
  // 6 delivered: the van
  const van = new T.Group(); van.position.set(sx(5), .33, -2.5); scene.add(van);
  { box(3.5, 1.7, 1.7, C.bone, -.35, 1.25, 0, van); box(1.05, 1.15, 1.65, C.red, 1.9, .98, 0, van); box(.06, .6, 1.35, 0x24433a, 2.44, 1.2, 0, van); box(.55, .5, 1.68, 0x24433a, 1.95, 1.22, 0, van); box(4.7, .22, 1.72, C.dark, .1, .35, 0, van); decal(2.8, .8, (c, w, h) => type(c, "FixTrack", w / 2, h * .74, 190, "#cf4b28", 900, "center"), -.35, 1.35, .87, van, false);
    van.userData.wheels = [[-1.4, .87], [1.6, .87], [-1.4, -.87], [1.6, -.87]].map(([x, z]) => { const w = cyl(.42, .42, .28, C.dark, x, .3, z, van); w.rotation.x = Math.PI / 2; return w; }); van.traverse((m) => { if (m.isMesh) { m.userData.press = "van"; press.push(m); } }); }
  const drive = () => { if (van.userData.busy) return; van.userData.busy = true; const x0 = sx(5); anim(4200, (k) => { const a = k < .5 ? ease(k * 2) * 30 : (1 - ease((k - .5) * 2)) * 30; van.position.x = x0 + a; van.position.y = .33 + Math.abs(Math.sin(k * 90)) * .03; van.userData.wheels.forEach((w) => (w.rotation.y = -a * 2)); }, () => { van.position.x = x0; van.userData.busy = false; }); };

  /* ---- the parts wall: one box per unit in stock ---- */
  const wallG = new T.Group(); wallG.position.set(6.2, 0, -10); scene.add(wallG); let bins = [];
  function setParts(parts) {
    if (!bins.length) bins = parts.map((p, i) => { const g = new T.Group(); g.position.x = (i - (parts.length - 1) / 2) * 3.5; wallG.add(g); [1.1, 2.5, 3.9].forEach((y) => box(3.2, .1, 1.3, C.wood, 0, y, 0, g)); [-1.6, 1.6].forEach((x) => box(.1, 4.2, 1.3, C.dark, x, 2.3, 0, g)); const tag = decal(3.1, .62, () => {}, 0, .68, .72, g, false); const back = box(3.2, 4, .08, 0x234c3e, 0, 2.4, -.6, g); back.userData.part = p.part_id; press.push(back); return { g, tag, boxes: [], id: p.part_id }; });
    parts.forEach((p, i) => { const b = bins[i]; if (!b) return; const n = Math.min(p.stock_qty, 24);
      while (b.boxes.length > n) { const m = b.boxes.pop(), y = m.position.y; anim(700, (k) => { m.position.z = k * 3; m.position.y = y + Math.sin(k * Math.PI) * 1.4 - k * k * 2; m.rotation.x = k * 4; m.scale.setScalar(1 - k * .7); }, () => b.g.remove(m)); }
      while (b.boxes.length < n) { const j = b.boxes.length, m = box(.34, .42, .8, [0xc79a62, 0xb9874c, 0xd3ab78][j % 3], -1.3 + (j % 8) * .372, [1.37, 2.77, 4.17][Math.floor(j / 8)], .05, b.g); m.userData.part = p.part_id; press.push(m); b.boxes.push(m); const y = m.position.y; m.position.y = y + 5; m.visible = false; const a = anim(520, (k) => { m.visible = true; m.position.y = y + 5 * (1 - out(k)); }); a.t0 += j * 26 + i * 40; }
      b.tag.userData.redraw((c, w, h) => { c.fillStyle = p.low ? "#cf4b28" : "#efe3cb"; c.fillRect(0, 0, w, h); type(c, p.name, 28, h * .7, 92, p.low ? "#fff" : "#16211c", 700, "left", w - 210); type(c, String(p.stock_qty), w - 26, h * .74, 128, p.low ? "#fff" : "#16211c", 900, "right"); }); });
  }

  /* ---- devices ---- */
  const devices = new Map();
  const screenTex = (id, col) => { const c = document.createElement("canvas"); c.width = 256; c.height = 256; const g = c.getContext("2d"); g.fillStyle = "#14241d"; g.fillRect(0, 0, 256, 256); g.fillStyle = col; g.fillRect(0, 214, 256, 42); type(g, "#" + id, 128, 156, 118, "#f7efdf", 900, "center", 236); const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; return t; };
  function build(t) {
    const g = new T.Group(), body = new T.Group(); g.add(body);
    const scr = new T.MeshStandardMaterial({ map: screenTex(t.ticket_id, t.warranty_return ? "#cf4b28" : "#c99538"), roughness: .35, emissive: 0xffffff, emissiveMap: null, emissiveIntensity: 0 }), face = (w, h, p) => { const m = new T.Mesh(new T.PlaneGeometry(w, h), scr); p.add(m); return m; };
    const ty = t.device_type;
    if (ty === "Phone") { const m = slab(1.0, 1.55, .13, .2, t.device.includes("Samsung") ? 0x3c4a55 : t.device.includes("Xiaomi") ? 0x557a86 : 0x24302b, { roughness: .4, metalness: .4 }); body.add(m); const f = face(.88, 1.36, body); f.rotation.x = -Math.PI / 2; f.position.y = .175; body.rotation.x = .42; body.position.y = .36; box(.7, .5, .14, C.wood, 0, .02, -.42, body).rotation.x = -.42; }
    else if (ty === "Tablet") { const m = slab(1.7, 1.3, .12, .14, 0xaab4b2, { metalness: .6, roughness: .35 }); body.add(m); const f = face(1.52, 1.12, body); f.rotation.x = -Math.PI / 2; f.position.y = .165; body.rotation.x = .5; body.position.y = .4; box(1.1, .5, .14, C.wood, 0, 0, -.38, body).rotation.x = -.5; }
    else if (ty === "Laptop") { const m = slab(1.8, 1.15, .1, .08, 0x9aa5a2, { metalness: .6, roughness: .35 }); body.add(m); m.position.z = .2; box(1.5, .02, .5, 0x2a3732, 0, .14, .1, body); const l = new T.Group(); l.position.set(0, .12, -.36); l.rotation.x = -.28; body.add(l); box(1.8, 1.12, .06, 0x9aa5a2, 0, .56, 0, l, { metalness: .6, roughness: .35 }); const f = face(1.66, .98, l); f.position.set(0, .56, .036); }
    else { const white = t.device.includes("Sony"); if (white) { [-.24, .24].forEach((x) => { const p = slab(.12, 1.0, 1.5, .05, 0xf2efe8, { roughness: .5 }); p.position.set(x, 0, 0); p.rotation.z = -x * .16; body.add(p); }); box(.36, 1.4, .85, 0x1d2522, 0, .72, 0, body); } else box(.95, 1.45, .95, 0x202a26, 0, .74, 0, body); const f = face(.62, .62, body); f.position.set(0, .86, white ? .56 : .49); if (white) box(.68, .68, .05, 0x1d2522, 0, .86, .52, body); }
    if (t.warranty_return) { const ring = mesh(new T.TorusGeometry(1.08, .05, 10, 48), mat(C.red, { emissive: C.red, emissiveIntensity: .35 }), 0, .04, 0, g); ring.rotation.x = Math.PI / 2; ring.castShadow = false; }
    g.scale.setScalar(.98); g.traverse((m) => { if (m.isMesh) { m.userData.ticket = t.ticket_id; press.push(m); } });
    g.userData = { t, body, phase: Math.random() * 6, by: body.position.y }; return g;
  }
  const slot = (st, k) => new T.Vector3(sx(st) + (k % 3 - 1) * 2.02, .36, 1.75 - Math.floor(k / 3) * 2.35);
  function setTickets(list) {
    const count = [0, 0, 0, 0, 0, 0], sorted = [...list].sort((a, b) => (a.status === "Delivered") - (b.status === "Delivered") || b.ticket_id - a.ticket_id), seen = new Set();
    for (const t of sorted) {
      const st = STATIONS.indexOf(t.status), k = count[st]++; if (k >= 6) { const old = devices.get(t.ticket_id); if (old) old.visible = false; if (!old) continue; }
      seen.add(t.ticket_id); let d = devices.get(t.ticket_id), pos = slot(st, Math.min(k, 5));
      if (!d) { d = build(t); devices.set(t.ticket_id, d); scene.add(d); d.position.copy(pos); const wait = booted ? 0 : 900 + devices.size * 90; d.position.y = 14; const a = anim(760, (q) => { const e = q < .72 ? (q / .72) ** 2 : 1; d.position.y = 14 + (pos.y - 14) * e + (q > .72 ? Math.sin((q - .72) / .28 * Math.PI) * .45 : 0); }, () => { d.position.copy(pos); if (booted) dust(pos); }); a.t0 += wait; d.userData.st = st; }
      else { d.userData.t = t; d.visible = k < 6; if (d.position.distanceTo(pos) > .05 && !d.userData.held) hop(d, pos, st !== d.userData.st); d.userData.st = st; }
      d.userData.k = k;
    }
    decks.forEach((d, i) => paintCount(d, count[i])); booted = true; placeTechs();
  }
  let booted = false;
  function hop(d, to, big) { const a = d.position.clone(), h = big ? 3.2 : .8; d.userData.busy = true; anim(big ? 780 : 420, (k) => { const e = ease(k); d.position.lerpVectors(a, to, e); d.position.y = a.y + (to.y - a.y) * e + Math.sin(k * Math.PI) * h; d.rotation.y = big ? Math.PI * 2 * e : 0; }, () => { d.rotation.y = 0; d.position.copy(to); d.userData.busy = false; dust(to); if (big && d.userData.st === 5) drive(); if (big && d.userData.st === 4) confetti(to); on.land && on.land(d.userData.st); }); }

  /* ---- small particles ---- */
  const bits = [], bitGeo = new T.BoxGeometry(.09, .09, .09);
  const bit = (p, v, col, life, grav = 9, glow = false) => { if (bits.length > 220) return; const m = new T.Mesh(bitGeo, glow ? new T.MeshBasicMaterial({ color: col }) : mat(col)); m.position.copy(p); scene.add(m); bits.push({ m, v, life, max: life, grav }); };
  const rnd = (a) => (Math.random() - .5) * a;
  const dust = (p) => { for (let i = 0; i < 9; i++) bit(new T.Vector3(p.x + rnd(1), .42, p.z + rnd(1)), new T.Vector3(rnd(4), 1 + Math.random(), rnd(4)), C.bone, .5, 5); };
  const confetti = (p) => { for (let i = 0; i < 46; i++) bit(new T.Vector3(p.x, p.y + 1, p.z), new T.Vector3(rnd(7), 6 + Math.random() * 5, rnd(7)), [C.red, C.edge, C.green, C.sky, C.bone][i % 5], 1.6, 9); };
  const spark = (p) => { for (let i = 0; i < 5; i++) bit(new T.Vector3(p.x, p.y + .5, p.z + .3), new T.Vector3(rnd(4), 2 + Math.random() * 3, rnd(4)), i % 2 ? 0xffd27a : 0xff8a3a, .45, 12, true); };

  /* ---- technicians walk to the ticket they are working on ---- */
  const techs = new Map(), COATS = [C.red, 0x3f7fa0, C.edge, C.green, 0x9c4a6b, 0x5a8f8a, C.orange, 0x6b6f8a];
  function setTechs(list) { list.forEach((t, i) => { if (techs.has(t.name)) { techs.get(t.name).userData.info = t; return; }
      const g = new T.Group(); g.scale.setScalar(1.18); scene.add(g); const coat = COATS[i % 8]; const legs = [-.17, .17].map((x) => { const l = box(.22, .6, .24, C.dark, x, .3, 0, g); l.geometry.translate(0, -.25, 0); l.position.y = .58; return l; });
      const torso = mesh(new T.CapsuleGeometry(.36, .5, 6, 16), mat(coat), 0, 1.05, 0, g); const apron = box(.5, .62, .1, C.bone, 0, .92, .33, g); const head = mesh(new T.SphereGeometry(.3, 22, 16), mat([0xd9a06f, 0xe6b78e, 0xc68b5b][i % 3]), 0, 1.76, 0, g); const cap = mesh(new T.SphereGeometry(.315, 22, 12, 0, 7, 0, Math.PI / 2), mat(coat), 0, 1.81, 0, g); const brim = box(.42, .05, .3, coat, 0, 1.84, .28, g);
      [-.05, .05].forEach((q) => { const e = mesh(new T.SphereGeometry(.035, 8, 8), mat(C.dark), q * 2.2, 1.78, .28, g); e.castShadow = false; });
      const arms = [-1, 1].map((q) => { const a = mesh(new T.CapsuleGeometry(.1, .42, 4, 10), mat(coat), q * .44, 1.32, 0, g); a.geometry.translate(0, -.24, 0); return a; });
      g.position.set(sx(i % 6), .02, 6.9 + (i > 5 ? 1.2 : 0)); g.userData = { info: t, legs, arms, body: [torso, apron, head, cap, brim], to: g.position.clone(), step: 0 }; g.traverse((m) => { if (m.isMesh) { m.userData.tech = t.name; press.push(m); } }); techs.set(t.name, g); }); placeTechs(); }
  const RANK = { Repairing: 3, Diagnosing: 2, Received: 1 };
  function placeTechs(prefer) { techs.forEach((g, name) => { let best = null; devices.forEach((d) => { const t = d.userData.t; if (!d.visible || t.technician !== name || !RANK[t.status]) return; const s = RANK[t.status] + (t.ticket_id === prefer ? 5 : 0) + t.ticket_id / 1000; if (!best || s > best.s) best = { s, d, t }; });
      const u = g.userData; u.job = best && best.t; if (best) { u.dev = best.d; const at = slot(best.d.userData.st, best.d.userData.k || 0); u.to = new T.Vector3(at.x + .1, .36, at.z - 1.12); } else { u.dev = null; u.to = new T.Vector3(0, .02, 7.4); } }); 
let idle = 0; techs.forEach((g) => { if (!g.userData.dev) g.userData.to.x = sx(1) + 2.2 * idle++; }); }

  /* ---- camera ---- */
  const look = new T.Vector3(), base = { p: new T.Vector3(0, 18.5, 27), l: new T.Vector3(0, .6, -1.6) }, view = { p: base.p.clone(), l: base.l.clone() }; let mx = 0, my = 0, intro = 0, W = 1, H = 1, padR = 0, focus = null;
  const path = new T.CatmullRomCurve3([new T.Vector3(-20, 1.7, 4.2), new T.Vector3(-10, 2.6, 6.4), new T.Vector3(3, 6.5, 12), base.p.clone()]), lpath = new T.CatmullRomCurve3([new T.Vector3(-16, 1.1, -1), new T.Vector3(-4, 1.2, -2), new T.Vector3(3, 1.2, -3), base.l.clone()]);
  function size() { W = canvas.clientWidth; H = canvas.clientHeight; r.setPixelRatio(Math.min(devicePixelRatio || 1, quality)); r.setSize(W, H, false); cam.aspect = W / H; const a = (W - padR) / H; const k = Math.max(.9, 2.52 / a); path.points[3].copy(base.p.set(0, 18.5 * k, 27 * k)); base.l.z = .9; path.updateArcLengths(); cam.setViewOffset(W, H, padR / 2, 0, W, H); cam.updateProjectionMatrix(); scene.fog.near = 42 * k; scene.fog.far = 84 * k; }
  let quality = 1.35; addEventListener("resize", size);

  /* ---- pressing and dragging ---- */
  const ray = new T.Raycaster(), v2 = new T.Vector2(), plane = new T.Plane(new T.Vector3(0, 1, 0), -1.4), hit = new T.Vector3(); let held = null, down = null, hot = -1;
  const cast = (e) => { const b = canvas.getBoundingClientRect(); v2.set((e.clientX - b.left) / b.width * 2 - 1, -(e.clientY - b.top) / b.height * 2 + 1); ray.setFromCamera(v2, cam); return ray.intersectObjects(press, false).find((h) => { let o = h.object; while (o) { if (!o.visible) return false; o = o.parent; } return true; }); };
  canvas.addEventListener("pointerdown", (e) => { if (intro < 1) { intro = 1; return; } const h = cast(e); down = { x: e.clientX, y: e.clientY, h, moved: false }; if (h && h.object.userData.ticket) { const d = devices.get(h.object.userData.ticket); if (!d.userData.busy) { held = d; canvas.setPointerCapture(e.pointerId); } } });
  canvas.addEventListener("pointermove", (e) => { mx = e.clientX / innerWidth - .5; my = e.clientY / innerHeight - .5;
    if (held && down && (down.moved || Math.hypot(e.clientX - down.x, e.clientY - down.y) > 7)) { if (!down.moved) { down.moved = true; held.userData.held = true; on.lift && on.lift(held.userData.t); } cast(e); if (ray.ray.intersectPlane(plane, hit)) { held.userData.goal = hit.clone(); hot = clamp(Math.round(hit.x / GAP + 2.5), 0, 5); } on.hover && on.hover(null); return; }
    if (e.pointerType === "touch") return; const h = cast(e), u = h && h.object.userData; canvas.style.cursor = u && (u.ticket || u.tech || u.press || u.part) ? "pointer" : "default"; on.hover && on.hover(u && u.ticket ? { ticket: devices.get(u.ticket).userData.t } : u && u.tech ? { tech: techs.get(u.tech).userData.info } : u && u.part ? { part: u.part } : null, e.clientX, e.clientY); });
  const up = (e) => { on.hover && on.hover(null); const h = down && down.h, mv = down && down.moved; const d = held; held = null; down = null; const to = hot; hot = -1;
    if (d && mv) { d.userData.held = false; d.userData.goal = null; const t = d.userData.t; if (to >= 0 && STATIONS[to] !== t.status) on.move(t, STATIONS[to]); else hop(d, slot(d.userData.st, 0), false), on.refresh && on.refresh(); return; }
    if (!h) return; const u = h.object.userData;
    if (u.ticket) { const q = devices.get(u.ticket); anim(420, (k) => (q.scale.setScalar(.98 * (1 + .16 * Math.sin(k * Math.PI))))); on.open(u.ticket); }
    else if (u.tech) { const g = techs.get(u.tech); anim(620, (k) => { g.position.y = g.userData.to.y + Math.abs(Math.sin(k * Math.PI * 2)) * .7 * (1 - k); g.userData.arms[1].rotation.z = 2.6 * Math.sin(Math.min(1, k * 4) * Math.PI / 2) * (k < .85 ? 1 : (1 - k) / .15); }); on.tech(g.userData.info, e.clientX, e.clientY); }
    else if (u.part) { const b = bins.find((q) => q.id === u.part); b.boxes.forEach((m, i) => { const y = m.position.y; const a = anim(360, (k) => (m.position.y = y + Math.sin(k * Math.PI) * .5), () => (m.position.y = y)); a.t0 += i * 28; }); on.part(u.part); }
    else if (u.press === "bell") { decks[0].bell.userData.ring(); on.bell(); } else if (u.press === "lamp") on.lamp(); else if (u.press === "van") { drive(); on.van(); } else if (u.press === "clock") { spin = 1; on.clock(); }
    else if (u.station !== undefined) { on.station(STATIONS[u.station]); } };
  canvas.addEventListener("pointerleave", () => on.hover && on.hover(null)); canvas.addEventListener("pointerup", up); canvas.addEventListener("pointercancel", up);

  /* ---- light switch ---- */
  let night = 0, nightTo = 0, spin = 0; const day = new T.Color(0x17352b), dark = new T.Color(0x0c1c17);
  /* ---- frame ---- */
  let nth = 0, last = 0, running = true, raf = 0, acc = 0, slow = 0, frames = 0, shake = 0;
  function frame(now) {
    raf = requestAnimationFrame(frame); if (!running) { last = now; return; } const dt = Math.min(.05, (now - last) / 1000 || .016); acc += now - last; if (++frames === 60) { const avg = acc / 60; if (avg > 30 && intro >= 1) { slow++; quality = [1, .85, .7][slow - 1] || .6; if (slow === 3) { r.shadowMap.enabled = false; scene.traverse((o) => o.material && (o.material.needsUpdate = true)); } if (slow < 4) size(); } frames = 0; acc = 0; } last = now; tick(dt); }
  function tick(dt) {
    clock += dt * 1000; const s = clock / 1000;
    anims.forEach((a) => { const k = clamp((clock - a.t0) / a.ms); if (clock < a.t0) return; a.step(k); if (k >= 1) { anims.delete(a); a.done && a.done(); } });
    for (let i = bits.length - 1; i >= 0; i--) { const b = bits[i]; b.life -= dt; b.v.y -= b.grav * dt; b.m.position.addScaledVector(b.v, dt); if (b.m.position.y < .4 && b.v.y < 0) { b.v.y *= -.35; b.v.x *= .7; b.v.z *= .7; } b.m.rotation.x += dt * 9; b.m.rotation.z += dt * 7; b.m.scale.setScalar(Math.max(.01, b.life / b.max)); if (b.life <= 0) { scene.remove(b.m); bits.splice(i, 1); } }
    for (let i = 0; i < 60; i++) { dummy.position.set(((i * .72 + s * .8) % 43.2) - 21.6, .24, 5.2); dummy.updateMatrix(); slats.setMatrixAt(i, dummy.matrix); } slats.instanceMatrix.needsUpdate = true;
    devices.forEach((d) => { const u = d.userData; if (u.held && u.goal) { d.position.lerp(u.goal, 1 - Math.pow(.0001, dt)); d.rotation.z = clamp((d.position.x - u.goal.x) * .22, -.5, .5); } else { d.rotation.z *= .85; if (!u.busy) u.body.position.y = u.by + (u.t.status === "Ready" ? Math.abs(Math.sin(s * 2.4 + u.phase)) * .16 : 0); } });
    decks.forEach((d, i) => { const k = hot === i && held ? 1 : 0; d.g.position.y += (k * .28 - d.g.position.y) * .2; d.top.material.color.lerp(new T.Color(k ? 0xfff6e2 : C.deck), .2); });
    techs.forEach((g) => { const u = g.userData, dx = u.to.x - g.position.x, dz = u.to.z - g.position.z, dist = Math.hypot(dx, dz);
      if (dist > .12) { let tx = u.to.x, tz = u.to.z; if (Math.abs(dx) > 2.2) { tz = 4.05; if (Math.abs(g.position.z - 4.05) > .5) tx = g.position.x; } const ex = tx - g.position.x, ez = tz - g.position.z, el = Math.hypot(ex, ez) || 1, v = Math.min(dist, 5.2 * dt); g.position.x += ex / el * v; g.position.z += ez / el * v; const want = Math.atan2(ex, ez); let q = want - g.rotation.y; q = Math.atan2(Math.sin(q), Math.cos(q)); g.rotation.y += q * .2; u.step += dt * 11; g.position.y = u.to.y + Math.abs(Math.sin(u.step)) * .09; u.legs.forEach((l, i) => (l.rotation.x = Math.sin(u.step + i * Math.PI) * .7)); u.arms.forEach((a, i) => (a.rotation.x = Math.sin(u.step + (i ? 0 : Math.PI)) * .7)); u.arrived = false; }
      else { if (!u.arrived) { u.arrived = true; u.legs.forEach((l) => (l.rotation.x = 0)); } if (u.dev) { const want = Math.atan2(u.dev.position.x - g.position.x, u.dev.position.z - g.position.z); let q = want - g.rotation.y; q = Math.atan2(Math.sin(q), Math.cos(q)); g.rotation.y += q * .1; const fix = u.job && u.job.status === "Repairing"; u.arms[1].rotation.x = -1.15 + Math.sin(s * (fix ? 13 : 3) + u.step) * (fix ? .28 : .14); u.arms[0].rotation.x = -.8; if (fix && !u.dev.userData.busy && Math.sin(s * 1.7 + u.step) > .25 && Math.random() < dt * 14) { spark(u.dev.position); on.spark && Math.random() < .3 && on.spark(); } } else { u.arms.forEach((a) => (a.rotation.x *= .9)); u.body[2].rotation.y = Math.sin(s + u.step) * .5; } } });
    spin *= .985; hands[0].rotation.z -= dt * (.5 + spin * 26); hands[1].rotation.z -= dt * (.05 + spin * 3); beacon.material.emissiveIntensity = decks[4].n > 0 ? .5 + .9 * Math.abs(Math.sin(s * 2.4)) : .08;
    if (Math.floor(s * 16) !== scope.userData.f) { scope.userData.f = Math.floor(s * 16); const busy = decks[1].n > 0; scope.userData.redraw((c, w, h) => { c.fillStyle = "#0e1f19"; c.fillRect(0, 0, w, h); c.strokeStyle = "#8fe0b0"; c.lineWidth = 14; c.beginPath(); for (let x = 0; x <= w; x += 16) { const q = x / w * 18 + s * 6, y = h / 2 + (busy ? Math.sin(q) * h * .2 + (Math.sin(q * .5) > .92 ? -h * .3 : 0) : 0); x ? c.lineTo(x, y) : c.moveTo(x, y); } c.stroke(); }); }
    if (Math.abs(nightTo - night) > .002) { night += (nightTo - night) * .06; hemi.intensity = 1.5 - night * 1.08; sun.intensity = 2.7 - night * 2.25; lamps.forEach((l) => (l.intensity = night * 260)); lampHeads.forEach((b) => (b.material.emissiveIntensity = .7 + night * 2.4)); scene.background.lerpColors(day, dark, night); scene.fog.color.copy(scene.background); }
    if (intro < 1) { intro = Math.min(1, intro + dt / 4.6); const k = ease(intro); path.getPoint(k, view.p); lpath.getPoint(k, view.l); if (intro >= 1) on.ready && on.ready(); }
    else { const p = focus ? focus.p : base.p, l = focus ? focus.l : base.l; view.p.lerp(new T.Vector3(p.x + (focus ? 0 : mx * 3.4), p.y - (focus ? 0 : my * 1.8), p.z), .06); view.l.lerp(l, .06); }
    cam.position.copy(view.p); cam.position.x += Math.sin(s * .35) * .18; look.copy(view.l); cam.lookAt(look); if (++nth % 2 === 0) r.shadowMap.needsUpdate = true; r.render(scene, cam);
  }
  size(); raf = requestAnimationFrame((n) => { last = n; frame(n); });
  return { setTickets, setTechs, setParts, placeTechs, drive, size,
    night(v) { nightTo = v ? 1 : 0; }, run(v) { running = v; }, skip() { if (intro < 1) { intro = 1; view.p.copy(base.p); view.l.copy(base.l); on.ready && on.ready(); } },
    pad(px) { padR = px; size(); }, focus(id) { const d = id && devices.get(id); focus = d ? { p: new T.Vector3(d.position.x + 2.2, 6.6, d.position.z + 10.5), l: new T.Vector3(d.position.x + 2.2, .7, d.position.z - .6) } : null; },
    get info() { return r.info.render; }, step(sec) { for (let i = 0; i < sec * 30; i++) tick(1 / 30); }, get intro() { return intro; }, screen(id) { const d = devices.get(id); if (!d) return null; const v = d.position.clone().project(cam); return [(v.x + 1) / 2 * W, (1 - v.y) / 2 * H]; } };
}
