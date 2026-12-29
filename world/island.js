import * as THREE from "../vendor/three.js";
import { ink, flat, clear, at, model, shared, box, cyl, ball, cone, ring } from "./ink.js";

const PI = Math.PI;
export const C = {
  sand: 0xffdf8c, cliff: 0xd9743c, grass: 0x18a58c, grass2: 0x12857f, rock: 0x7a4a8c, rock2: 0x5b3278,
  pad: 0xf6ecff, ink: 0x1d0b2e, red: 0xff3b2f, yellow: 0xffd21f, blue: 0x2f7bff, white: 0xffffff, pink: 0xff8fbe, teal: 0x46e0d0, orange: 0xff8a1f, steel: 0xb9b3d6,
};

/** Shoreline radius. The sea shader repeats this formula to draw foam. */
export const shore = (r, seed, a) => r * (1 + 0.07 * Math.sin(3 * a + seed) + 0.05 * Math.sin(5 * a + 2 * seed));

function slab(r, seed, y0, y1, top, side, inset = 0.25) {
  const N = 72, pos = [], col = [];
  const ct = new THREE.Color(top), cs = new THREE.Color(side);
  const P = (i, rr, y) => { const a = (i / N) * PI * 2, q = shore(rr, seed, a); return [Math.cos(a) * q, y, Math.sin(a) * q]; };
  const tri = (a, b, c, k) => { pos.push(...a, ...b, ...c); for (let j = 0; j < 3; j++) col.push(k.r, k.g, k.b); };
  for (let i = 0; i < N; i++) {
    const a0 = P(i, r + inset, y0), a1 = P(i + 1, r + inset, y0), b0 = P(i, r, y1), b1 = P(i + 1, r, y1);
    tri(a0, b0, a1, cs); tri(a1, b0, b1, cs);
    tri(b0, [0, y1, 0], b1, ct);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute("color", new THREE.BufferAttribute(new Float32Array(col), 3));
  g.computeVertexNormals();
  return g;
}

export function palm(x, y, z, s = 1, lean = 0.2, turn = 0) {
  const p = [];
  for (let i = 0; i < 5; i++) p.push(at(cyl(0.1 - i * 0.008, 0.13 - i * 0.008, 0.42, 8), i % 2 ? 0xa5552f : 0xc26a35, [x + lean * i * i * 0.05 * s, y + (0.2 + i * 0.38) * s, z], [0, 0, -lean * i * 0.13], s));
  const top = [x + lean * 0.95 * s, y + 2.05 * s, z];
  for (let i = 0; i < 7; i++) {
    const a = turn + (i / 7) * PI * 2;
    p.push(at(cone(0.24, 1.35, 4), i % 2 ? C.grass : C.grass2, [top[0] + Math.cos(a) * 0.55 * s, top[1] + 0.02 * s, top[2] + Math.sin(a) * 0.55 * s], [0, -a, -PI / 2 - 0.35], [s, s, s * 0.55]));
  }
  p.push(at(ball(0.14, 8, 6), 0x7a3b22, [top[0], top[1] - 0.12 * s, top[2] + 0.12], [0, 0, 0], s));
  return p;
}

const glassFrag = /* glsl */ `
  vec3 n = normalize(vN), v = normalize(vV);
  float f = 1. - abs(dot(n, v));
  float rim = smoothstep(.62, .95, f);
  float a = atan(vP.x, vP.z);
  float panes = max(smoothstep(.93, .96, abs(sin(a * 4.))), smoothstep(.03, .0, abs(vP.y - .52)));
  float glint = smoothstep(.93, .95, dot(n, normalize(vec3(-.45, .62, .65)))) + smoothstep(.985, .99, dot(n, normalize(vec3(-.1, .75, .65))));
  float al = clamp(.1 + rim * .55 + panes * .32 + glint * .9, 0., .95);
  oCol = vec4(mix(uTint, vec3(1.), clamp(glint + rim * .5 + panes * .4, 0., 1.)), al * uShow);`;

export function dome(r, tint = 0x9ff4ff) {
  const m = new THREE.Mesh(new THREE.SphereGeometry(1, 40, 20, 0, PI * 2, 0, PI / 2), clear(glassFrag, { uTint: { value: new THREE.Color(tint) }, uShow: { value: 1 } }));
  m.scale.setScalar(r);
  m.renderOrder = 5;
  return m;
}

// ---- the apps ----
export const APPS = {
  billing: () => {
    const p = [at(box(1.5, 0.7, 1), C.red, [0, 0.35, 0]), at(box(1.56, 0.12, 1.06), C.ink, [0, 0.06, 0])];
    for (let i = 0; i < 3; i++) p.push(at(cyl(0.29, 0.29, 1, 3), 0xffb0a0, [-0.5 + i * 0.5, 0.8, 0], [PI / 2, 0.52, 0], [1, 1, 1]));
    p.push(at(cyl(0.13, 0.17, 1.1), C.white, [0.52, 1.1, -0.28]), at(cyl(0.14, 0.14, 0.16), C.red, [0.52, 1.5, -0.28]));
    for (let i = 0; i < 3; i++) p.push(at(box(0.26, 0.26, 0.04), C.yellow, [-0.48 + i * 0.48, 0.4, 0.51]));
    return model(p);
  },
  docs: () =>
    model([
      at(box(1.35, 0.32, 1), C.blue, [0, 0.16, 0], [0, 0.15, 0]), at(box(1.2, 0.2, 1.02), C.white, [0.09, 0.16, 0.02], [0, 0.15, 0]),
      at(box(1.2, 0.3, 0.9), C.pink, [0.05, 0.47, 0], [0, -0.22, 0]), at(box(1.06, 0.18, 0.92), C.white, [0.13, 0.47, 0.03], [0, -0.22, 0]),
      at(box(1.25, 0.3, 0.92), C.yellow, [0, 0.77, 0], [0, 0.3, 0]), at(box(1.1, 0.18, 0.94), C.white, [0.09, 0.77, 0], [0, 0.3, 0]),
      at(box(0.95, 0.06, 0.62), C.red, [0, 1.12, 0.02], [0.5, 0.3, 0]),
    ]),
  worker: () => {
    const g = new THREE.Group();
    g.add(model([at(cyl(0.34, 0.55, 1.1, 8), 0xffffff, [0, 0.55, 0]), at(cone(0.46, 0.4, 8), C.orange, [0, 1.3, 0]), at(box(0.24, 0.4, 0.1), C.ink, [0, 0.22, 0.5])]));
    const w = model([0, 1, 2, 3].map((i) => at(box(0.2, 0.85, 0.05), i % 2 ? C.yellow : C.white, [Math.sin((i * PI) / 2) * 0.5, Math.cos((i * PI) / 2) * 0.5, 0], [0, 0, (-i * PI) / 2])).concat(at(ball(0.12), C.red)));
    w.position.set(0, 1.05, 0.55);
    w.userData.spin = ["z", -1.6];
    g.add(w);
    return g;
  },
  uptime: () => {
    const g = new THREE.Group();
    const p = [];
    for (let i = 0; i < 4; i++) p.push(at(cyl(0.36 - i * 0.045, 0.4 - i * 0.045, 0.36), i % 2 ? C.red : C.white, [0, 0.18 + i * 0.36, 0]));
    p.push(at(cyl(0.3, 0.3, 0.08), C.ink, [0, 1.48, 0]), at(cone(0.26, 0.26), C.red, [0, 1.9, 0]));
    g.add(model(p));
    const l = new THREE.Mesh(cyl(0.15, 0.15, 0.3), flat(C.yellow));
    l.position.y = 1.65;
    g.add(l);
    return g;
  },
  analytics: () => {
    const p = [at(box(1.7, 0.14, 1.1), C.ink, [0, 0.07, 0])];
    [[0.55, C.teal], [1.0, C.yellow], [1.6, C.pink]].forEach(([h, c], i) => {
      p.push(at(box(0.44, h, 0.7), c, [-0.54 + i * 0.54, 0.14 + h / 2, 0]));
      for (let y = 0.35; y < h; y += 0.28) p.push(at(box(0.28, 0.1, 0.03), C.ink, [-0.54 + i * 0.54, y + 0.03, 0.36]));
    });
    p.push(at(cyl(0.03, 0.03, 0.5, 6), C.ink, [0.54, 1.98, 0]), at(ball(0.1), C.red, [0.54, 2.24, 0]));
    return model(p);
  },
};

export function lot(app, x, y, z, r = 1.35, turn = 0) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  const pad = model([at(cyl(r + 0.18, r + 0.3, 0.24, 36), C.pad, [0, 0.12, 0]), at(cyl(r + 0.02, r + 0.02, 0.05, 36), 0xcdbbe8, [0, 0.25, 0])]);
  g.add(pad);
  const slot = new THREE.Group();
  slot.position.y = 0.27;
  slot.rotation.y = turn;
  if (app) slot.add(APPS[app]());
  slot.scale.setScalar(r / 1.35);
  g.add(slot);
  const d = dome(r);
  d.scale.y = r * 1.42;
  d.position.y = 0.26;
  g.add(d);
  g.userData = { slot, dome: d, r };
  return g;
}

function volcano() {
  const g = new THREE.Group();
  const prof = [[3.5, 0], [2.9, 0.7], [2.2, 1.9], [1.65, 3.1], [1.3, 4.1], [1.25, 4.35], [0.95, 4.3], [0.8, 3.6]].map(([x, y]) => new THREE.Vector2(x, y));
  const geo = new THREE.LatheGeometry(prof, 14).toNonIndexed();
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const a = Math.atan2(p.getZ(i), p.getX(i)), y = p.getY(i), k = 1 + 0.09 * Math.sin(a * 5 + y * 0.9) * (1 - y / 5);
    p.setX(i, p.getX(i) * k); p.setZ(i, p.getZ(i) * k);
  }
  geo.computeVertexNormals();
  g.add(model([at(geo, C.rock), at(ring(1.18, 0.16, 28), C.rock2, [0, 4.32, 0], [PI / 2, 0, 0])]));
  const lava = new THREE.Mesh(new THREE.CircleGeometry(0.98, 24), flat(0xff7a1f));
  lava.rotation.x = -PI / 2; lava.position.y = 4.15;
  g.add(lava);
  const lid = new THREE.Group();
  const bolts = [];
  for (let i = 0; i < 8; i++) bolts.push(at(cyl(0.1, 0.1, 0.14, 8), C.ink, [Math.cos((i * PI) / 4) * 1.1, 0.24, Math.sin((i * PI) / 4) * 1.1]));
  lid.add(model([at(cyl(1.36, 1.46, 0.3, 28), C.steel, [0, 0.02, 0]), at(cyl(0.8, 0.95, 0.2, 28), C.yellow, [0, 0.25, 0]), at(box(0.5, 0.42, 0.24), C.red, [0, 0.56, 0]), at(ring(0.19, 0.06, 20), C.ink, [0, 0.82, 0]), ...bolts]));
  lid.position.y = 4.5;
  g.add(lid);
  g.userData = { lid };
  return g;
}

export function mainIsland() {
  const g = new THREE.Group();
  const parts = [
    slab(10, 1, -1.2, 0.42, C.sand, C.cliff, 0.5),
    slab(8.7, 1, 0.42, 1.0, C.grass, C.cliff, 0.12),
    ...palm(-8.3, 0.4, 2.6, 1.15, 0.3), ...palm(-7.2, 0.4, 4.9, 0.95, -0.2, 1), ...palm(8.6, 0.4, 0.8, 1.15, -0.3, 0.5), ...palm(7.6, 0.4, 5.1, 0.85, 0.35, 0.3), ...palm(4.6, 0.95, -6.4, 1.2, 0.2), ...palm(-1.6, 0.95, -7.0, 1.1, -0.25, 0.8),
  ];
  for (const [x, z, s] of [[-4.0, 7.9, 0.5], [5.2, 7.2, 0.42], [9.1, -2.6, 0.7], [-8.6, -1.6, 0.6], [-3.3, 8.2, 0.3]]) parts.push(at(new THREE.IcosahedronGeometry(s, 0), C.rock, [x, 0.5, z], [s * 9, s * 5, 0]));
  // jetty
  for (let i = 0; i < 5; i++) parts.push(at(box(1.1, 0.1, 0.42), i % 2 ? 0xc26a35 : 0xa5552f, [0.4, 0.5, 9.4 + i * 0.5]));
  for (const x of [-0.05, 0.85]) for (const z of [10.0, 11.3]) parts.push(at(cyl(0.09, 0.09, 1.6, 8), 0x7a3b22, [x, 0, z]));
  g.add(model(parts));
  const v = volcano();
  v.position.set(-5.0, 0.9, -3.4);
  g.add(v);
  const lots = {
    worker: lot("worker", -4.9, 1, 3.1, 1.3, 0.2),
    billing: lot("billing", -1.5, 1, 5.4, 1.35, 0.15),
    docs: lot("docs", 2.4, 1, 5.2, 1.25, -0.2),
    uptime: lot("uptime", 6.1, 1, 2.6, 1.25),
    analytics: lot(null, 0.7, 1, 1.9, 1.5),
  };
  for (const l of Object.values(lots)) g.add(l);
  g.userData = { lots, volcano: v };
  return g;
}

export function sisterIsland(kind, r, seed) {
  const g = new THREE.Group();
  const land = { london: [C.grass, C.sand], frankfurt: [0xff9a4a, C.sand], tokyo: [C.pink, 0xfff0c4] }[kind];
  const p = [slab(r, seed, -1.2, 0.4, land[1], C.cliff, 0.4), slab(r * 0.84, seed, 0.4, 0.95, land[0], C.cliff, 0.1), ...palm(-r * 0.7, 0.4, r * 0.45, 1, 0.3), ...palm(r * 0.72, 0.4, r * 0.3, 1.1, -0.3, 0.6)];
  if (kind === "london") {
    p.push(at(box(1.0, 4.2, 1.0), 0xffc45a, [0, 3, -1.8]), at(box(1.2, 1.1, 1.2), 0xffe0a0, [0, 5.4, -1.8]), at(cone(0.9, 1.6, 4), C.blue, [0, 6.7, -1.8], [0, PI / 4, 0]));
    p.push(at(cyl(0.42, 0.42, 0.08, 24), C.white, [0, 5.4, -1.17], [PI / 2, 0, 0]), at(box(0.06, 0.34, 0.04), C.ink, [0, 5.52, -1.11]), at(box(0.24, 0.06, 0.04), C.ink, [0.1, 5.4, -1.11]));
  } else if (kind === "frankfurt") {
    [[-1.1, 4.4, C.blue], [0.2, 6.0, C.steel], [1.4, 3.4, C.yellow]].forEach(([x, h, c]) => {
      p.push(at(box(1.05, h, 1.05), c, [x, 0.95 + h / 2, -1.8]));
      for (let y = 0.5; y < h - 0.3; y += 0.6) p.push(at(box(0.8, 0.22, 0.04), C.ink, [x, 0.95 + y, -1.26]));
    });
    p.push(at(cyl(0.05, 0.05, 1.3, 6), C.red, [0.2, 7.6, -1.8]));
  } else {
    for (let i = 0; i < 4; i++) p.push(at(cyl(0.85 - i * 0.18, 1.1 - i * 0.18, 0.7, 4), C.white, [0, 1.3 + i * 1.15, -1.5], [0, PI / 4, 0]), at(cone(1.7 - i * 0.28, 0.55, 4), C.red, [0, 1.92 + i * 1.15, -1.5], [0, PI / 4, 0]));
    p.push(at(cyl(0.05, 0.05, 1.2, 6), C.yellow, [0, 6.0, -1.5]));
  }
  g.add(model(p));
  const names = { london: ["docs", "uptime"], frankfurt: ["billing", "worker"], tokyo: ["uptime", "docs"] }[kind];
  g.add(lot(names[0], -r * 0.38, 0.95, r * 0.3, 1.2), lot(names[1], r * 0.38, 0.95, r * 0.34, 1.2));
  return g;
}

/** A big cutaway of one app, with every protection as a physical part. */
export function specimen() {
  const g = new THREE.Group();
  const parts = {};
  g.add(model([slab(8.6, 2.4, -1.2, 0.4, C.sand, C.cliff, 0.5), at(cyl(5.9, 6.0, 0.7, 60), 0xb9a3dc, [0, 0.5, 0]), at(cyl(4.6, 4.7, 0.9, 60), C.pad, [0, 0.62, 0]), at(cyl(4.15, 4.15, 0.06, 60), 0xcdbbe8, [0, 1.08, 0]), ...palm(-7.2, 0.4, 2.4, 1.3, -0.25), ...palm(7.3, 0.4, 1.2, 1.4, 0.3, 0.7)]));
  const y = 1.1;
  const app = APPS.billing();
  app.scale.setScalar(2.1);
  app.position.set(0, y, -0.9);
  g.add(app);

  const part = (name, obj, p, lift) => {
    const h = new THREE.Group();
    h.position.set(...p);
    h.add(obj);
    h.userData = { lift, pop: 0 };
    parts[name] = h;
    g.add(h);
  };
  // moat
  const water = new THREE.Group();
  const moat = new THREE.Mesh(new THREE.RingGeometry(4.68, 5.72, 64), ink({ color: 0x1fb6ff, hatch: 0 }, { key: "moat", color: "float rr = fract(length(vViewPosition.xy) * .0 + gl_FragCoord.x * .0 + uTime * .25); " }));
  moat.rotation.x = -PI / 2;
  water.add(moat);
  for (let i = 0; i < 9; i++) { const d = model([at(box(0.7, 0.03, 0.07), C.white)], { shadow: false }); const a = (i / 9) * PI * 2; d.position.set(Math.cos(a) * 5.2, 0.03, Math.sin(a) * 5.2); d.rotation.y = -a + PI / 2; water.add(d); }
  water.userData.spin = ["y", 0.35];
  part("network", water, [0, 0.88, 0], [0, 1.4, 5.3]);
  // padlock
  part("caps", model([at(box(1.25, 1.0, 0.5), C.yellow), at(ring(0.38, 0.12, 30), C.ink, [0, 0.62, 0]), at(cyl(0.14, 0.14, 0.1, 16), C.ink, [0, 0.08, 0.25], [PI / 2, 0, 0]), at(box(0.12, 0.34, 0.1), C.ink, [0, -0.14, 0.25])]), [0.2, 1.72, 4.45], [0, 1.7, 0]);
  // meter
  const meter = new THREE.Group();
  meter.add(model([at(cyl(0.12, 0.12, 1.2, 10), C.ink, [0, 0.6, 0]), at(cyl(0.78, 0.78, 0.26, 32), C.white, [0, 1.7, 0], [PI / 2, 0, 0]), at(ring(0.78, 0.11, 36), C.blue, [0, 1.7, 0.06]), at(box(0.36, 0.1, 0.04), C.red, [0.44, 1.98, 0.15], [0, 0, -0.9])]));
  const needle = model([at(box(0.08, 0.6, 0.05), C.ink, [0, 0.24, 0])]);
  needle.position.set(0, 1.6, 0.18);
  needle.userData.needle = true;
  meter.add(needle);
  part("limits", meter, [-2.75, y, 0.4], [0, 2.9, 0]);
  // database
  const db = [];
  for (let i = 0; i < 3; i++) db.push(at(cyl(0.72, 0.72, 0.48, 28), i % 2 ? 0x2f9bff : C.blue, [0, 0.27 + i * 0.56, 0]), at(cyl(0.74, 0.74, 0.07, 28), C.white, [0, 0.54 + i * 0.56, 0]));
  db.push(at(cyl(0.11, 0.11, 1.4, 10), C.orange, [-0.9, 0.3, -0.3], [0, 0, PI / 2]));
  part("database", model(db), [2.75, y, 0.3], [0, 2.4, 0]);
  // safe
  part("secrets", model([at(box(1.25, 1.2, 0.95), 0x6a27a8, [0, 0.66, 0]), at(box(1.0, 0.95, 0.08), 0xa04de0, [0, 0.66, 0.48]), at(ring(0.24, 0.06, 20), C.yellow, [0, 0.68, 0.56]), at(box(0.56, 0.07, 0.06), C.yellow, [0, 0.68, 0.56]), at(box(0.07, 0.56, 0.06), C.yellow, [0, 0.68, 0.56])]), [-1.35, y, 2.35], [0, 2.0, 0]);
  // mailbox
  part("https", model([at(cyl(0.1, 0.1, 1.4, 10), 0x7a3b22, [0, 0.7, 0]), at(box(0.7, 0.5, 1.1), C.red, [0, 1.6, 0]), at(cyl(0.35, 0.35, 1.1, 24), C.red, [0, 1.85, 0], [PI / 2, 0, 0]), at(box(0.5, 0.42, 0.04), C.white, [0, 1.72, 0.56]), at(box(0.06, 0.7, 0.06), C.ink, [0.42, 2.1, 0]), at(box(0.06, 0.28, 0.42), C.yellow, [0.42, 2.4, 0.2])]), [4.7, 0.4, 5.0], [0, 3.1, 0]);
  const d = dome(4.2);
  d.scale.y = 4.6;
  d.position.y = y;
  g.add(d);
  const arrow = model([at(cone(0.5, 0.75, 20), C.red, [0, 0, 0], [PI, 0, 0]), at(cyl(0.19, 0.19, 0.7, 12), C.red, [0, 0.65, 0])], { shadow: false });
  arrow.visible = false;
  g.add(arrow);
  g.userData = { parts, arrow, needle };
  return g;
}

export function helicopter() {
  const g = new THREE.Group();
  g.add(model([
    at(ball(0.5, 20, 14), C.white, [0, 0, 0.1], [0, 0, 0], [0.85, 0.9, 1.25]), at(ball(0.42, 18, 12), C.blue, [0, 0.08, 0.42], [0, 0, 0], [0.85, 0.8, 0.9]),
    at(cyl(0.07, 0.15, 1.4, 10), C.red, [0, 0.1, -1.0], [PI / 2, 0, 0]), at(box(0.06, 0.55, 0.3), C.red, [0, 0.35, -1.6]), at(cyl(0.05, 0.05, 0.3, 8), C.ink, [0, 0.55, 0]),
    at(cyl(0.04, 0.04, 1.1, 6), C.ink, [0.34, -0.55, 0.1], [PI / 2, 0, 0]), at(cyl(0.04, 0.04, 1.1, 6), C.ink, [-0.34, -0.55, 0.1], [PI / 2, 0, 0]),
  ]));
  const rotor = model([at(box(3.0, 0.04, 0.16), C.ink), at(box(0.16, 0.04, 3.0), C.ink)], { shadow: false });
  rotor.position.y = 0.72;
  rotor.userData.spin = ["y", 26];
  g.add(rotor);
  return g;
}

export function cloud(seed, color = 0xffffff) {
  const rnd = (i) => { const s = Math.sin(seed * 91.7 + i * 37.3) * 4375.5; return s - Math.floor(s); };
  const p = [];
  for (let i = 0; i < 6; i++) p.push(at(ball(1 + rnd(i) * 0.9, 16, 12), color, [(i - 2.5) * 1.25, rnd(i + 9) * 0.9 - Math.abs(i - 2.5) * 0.28, rnd(i + 20) * 0.8]));
  return model(p, { shadow: false });
}

// Big props for the "shout an order" section.
export const PROPS = {
  deploy: () => { const a = APPS.analytics(); a.scale.setScalar(1.7); const g = new THREE.Group(); a.position.y = -1.9; g.add(a); return g; },
  preview: () => model([at(cone(1.7, 2.3, 4), C.pink, [0, -0.4, 0], [0, PI / 4, 0]), at(cone(0.62, 1.4, 3), C.ink, [0, -0.86, 0.75], [-0.42, 0, 0]), at(cyl(0.04, 0.04, 1.2, 6), C.ink, [0, 1.1, 0]), at(box(0.8, 0.45, 0.05), C.yellow, [0.42, 1.45, 0])]),
  rollback: () => { const arc = new THREE.TorusGeometry(1.3, 0.34, 14, 40, PI * 1.55); return model([at(arc, C.yellow, [0, 0, 0], [0, 0, -PI * 0.6]), at(cone(0.85, 1.1, 24), C.yellow, [-1.33, -0.15, 0], [0, 0, 2.98])], { gloss: true }); },
  task: () => { const g = new THREE.Group(); g.add(model([at(cyl(1.5, 1.5, 0.5, 40), C.white, [0, 0, 0], [PI / 2, 0, 0]), at(ring(1.5, 0.24, 44), C.red, [0, 0, 0.1]), at(ball(0.55, 18, 12), C.yellow, [-1.0, 1.55, 0]), at(ball(0.55, 18, 12), C.yellow, [1.0, 1.55, 0]), at(box(0.16, 0.9, 0.08), C.ink, [0, 0.38, 0.32]), at(box(0.8, 0.16, 0.08), C.ink, [0.34, 0, 0.32]), at(box(0.2, 0.6, 0.2), C.ink, [-0.9, -1.6, 0], [0, 0, -0.5]), at(box(0.2, 0.6, 0.2), C.ink, [0.9, -1.6, 0], [0, 0, 0.5])])); return g; },
  vault: () => model([at(box(2.8, 2.7, 1.8), 0x6a27a8), at(box(2.35, 2.25, 0.14), 0xa04de0, [0, 0, 0.92]), at(ring(0.6, 0.13, 30), C.yellow, [0, 0, 1.1]), at(box(1.5, 0.15, 0.12), C.yellow, [0, 0, 1.1]), at(box(0.15, 1.5, 0.12), C.yellow, [0, 0, 1.1]), at(cyl(0.24, 0.3, 0.3, 12), C.ink, [-0.95, -1.45, 0]), at(cyl(0.24, 0.3, 0.3, 12), C.ink, [0.95, -1.45, 0])]),
  diagnose: () => { const g = new THREE.Group(); g.add(model([at(ring(1.15, 0.22, 44), C.red, [0.2, 0.5, 0]), at(cyl(0.24, 0.3, 1.9, 14), C.ink, [-1.25, -1.1, 0], [0, 0, -0.75])], { gloss: true })); const l = new THREE.Mesh(new THREE.SphereGeometry(1, 30, 16), clear(`float f = 1. - abs(dot(normalize(vN), normalize(vV))); float s = smoothstep(.05, .0, abs(vP.x * .8 + vP.y - .35)) + smoothstep(.02, .0, abs(vP.x * .8 + vP.y - .15)); oCol = vec4(mix(uTint, vec3(1.), s), .3 + s * .5);`, { uTint: { value: new THREE.Color(0x9ff4ff) } })); l.scale.set(1.12, 1.12, 0.2); l.position.set(0.2, 0.5, 0); g.add(l); return g; },
};

export const seaMaterial = (isl) =>
  new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3,
    uniforms: {
      ...shared,
      uIsl: { value: isl }, // x, z, radius, seed
      uMon: { value: new THREE.Vector3(0, 0, 0) }, // x, z, waterline radius
      uSea: { value: new THREE.Color(0x0f5fae) },
      uFoam: { value: new THREE.Color(0xffffff) },
      uFar: { value: new THREE.Color(0x36c5d8) },
    },
    vertexShader: `out vec3 vW; out float vZ; void main() { vec4 w = modelMatrix * vec4(position, 1.); vW = w.xyz; vec4 m = viewMatrix * w; vZ = -m.z; gl_Position = projectionMatrix * m; }`,
    fragmentShader: /* glsl */ `
      layout(location = 0) out highp vec4 oCol; layout(location = 1) out highp vec4 gInk;
      in vec3 vW; in float vZ;
      uniform float uTime, uCell; uniform vec4 uIsl[${isl.length}]; uniform vec3 uMon, uSea, uFoam, uFar;
      float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
      float foam(float d, float a, float seed) {
        float n = noise(vec2(a * 5., uTime * .5 + seed)) * .35;
        float f = smoothstep(.42 + n, .36 + n, d) * step(-1.5, d);
        for (int i = 0; i < 2; i++) {
          float r = mod(uTime * .28 + float(i) * .5, 1.);
          float br = step(.38 + r * .3, noise(vec2(a * 7. + float(i) * 9., seed + floor(uTime * .28 + float(i) * .5))));
          f = max(f, smoothstep(.09, .05, abs(d - .6 - r * 2.2)) * br * step(r, .92));
        }
        return f;
      }
      void main() {
        vec2 p = vW.xz;
        vec2 c = mat2(.7071, -.7071, .7071, .7071) * gl_FragCoord.xy / uCell;
        float dist = length(p - cameraPosition.xz);
        float far = smoothstep(35., 150., dist);
        float dotp = smoothstep(far * .8 + .08, far * .8 - .08, length(fract(c) - .5)) * step(.01, far);
        vec3 col = mix(uSea, uFar, dotp);
        // brush-stroke swells
        vec2 q = p * vec2(.16, .62) + vec2(uTime * .12, sin(p.x * .25 + uTime * .5) * .35);
        float swell = noise(q) * .65 + noise(q * 2.1 + 7.) * .35;
        float fade = smoothstep(110., 30., dist);
        col = mix(col, uFar, smoothstep(.66, .67, swell) * fade);
        col = mix(col, uFoam, smoothstep(.74, .75, swell) * smoothstep(70., 25., dist) * .95);
        float f = 0.;
        for (int i = 0; i < ${isl.length}; i++) {
          vec4 s = uIsl[i];
          vec2 d = p - s.xy; float a = atan(d.y, d.x);
          float r = s.z * (1. + .07 * sin(3. * a + s.w) + .05 * sin(5. * a + 2. * s.w));
          float e = length(d) - r;
          if (e < 3.5 && s.z > .1) f = max(f, foam(e, a, s.w * 7.));
        }
        vec2 m = p - uMon.xy;
        if (uMon.z > .1) f = max(f, foam(length(m) - uMon.z, atan(m.y, m.x), 3.));
        col = mix(col, uFoam, f);
        oCol = vec4(col, 1.);
        gInk = vec4(.5, .9, .9, 1. / vZ);
      }`,
  });

export const fenceMaterial = () =>
  clear(
    /* glsl */ `
    float a = vUv.x * 60.;
    float bars = step(.86, fract(a)) * .55;
    float bands = smoothstep(.1, .05, abs(fract(vUv.y * 4. - uTime * .5) - .5)) * .85;
    float top = smoothstep(.955, .965, vUv.y) + smoothstep(.02, .012, vUv.y);
    float al = max(max(bars, bands), max(top, .16)) * uShow;
    oCol = vec4(mix(uTint, vec3(1.), clamp(top + bands * .3, 0., 1.)), al);`,
    { uTint: { value: new THREE.Color(0xff3b2f) }, uShow: { value: 1 } },
    { side: THREE.DoubleSide }
  );
