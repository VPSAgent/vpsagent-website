// The live set: camera rig, story beats and effects. `main.js` owns the page and
// tells the world what the visitor did; the world never touches copy.
import * as THREE from "../vendor/three.js";
import { Printer, shared, flat, model, at, ball, box, damp, clamp, smooth } from "./ink.js";
import { loadMonster } from "./monster.js";
import { C, mainIsland, sisterIsland, specimen, helicopter, cloud, seaMaterial, fenceMaterial, PROPS } from "./island.js";

THREE.ColorManagement.enabled = false; // poster inks: colours go to screen exactly as written
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const UP = V(0, 1, 0);
const FAR = V(70, 0, 0); // the specimen islet lives off to the side

// at: what the camera looks at. yaw/pitch: from where. w/h: how much world must fit in the
// free part of the screen (free: [x0,x1,y0,y1] wide, then phone). mon: x,y,z,yaw,scale.
const SHOTS = {
  hero: { at: [-1.6, 6.6, -7], yaw: 1.8, pitch: -0.1, w: 13, h: 14.5, free: [[0.5, 1, 0.04, 1], [0, 1, 0.37, 0.8]], mon: [-9.6, -3, -8.6, 1.5, 1.5], sun: [0.1, -0.16, 0.8] },
  button: { at: [1.2, 6, -2], yaw: 0.12, pitch: 0.14, w: 15, h: 17, free: [[0, 0.56, 0.06, 1], [0, 1, 0.06, 0.46]], mon: [1.0, 1, -3.4, 0.12, 1], sun: [0, -0.12, 0.7] },
  containment: { at: [1.0, 4.4, -2], yaw: -0.25, pitch: 0.3, w: 19, h: 17, free: [[0.42, 1, 0.05, 1], [0, 1, 0.06, 0.44]], mon: [1.0, 1, -2.6, -0.15, 0.85], sun: [0.2, -0.25, 0.5] },
  domes: { at: [70.3, 3.9, 0.5], yaw: 0.16, pitch: 0.3, w: 15.5, h: 14, free: [[0, 0.56, 0.05, 1], [0, 1, 0.06, 0.44]], mon: [71.5, -2.4, -11, 0.05, 1.25], sun: [0.1, -0.3, 0.55] },
  archipelago: { at: [0.4, 1, -11], yaw: 0, pitch: 0.62, w: 57, h: 40, free: [[0.4, 1, 0.04, 1], [0, 1, 0.05, 0.46]], mon: [0.6, -1.2, -13.5, 0, 1.05], sun: [0, -0.7, 0.4] },
  orders: { at: [-1.2, 5.6, -1], yaw: 0.05, pitch: 0.1, w: 17, h: 15, free: [[0, 0.55, 0.05, 1], [0, 1, 0.06, 0.42]], mon: [1.6, 1, -3.4, -0.3, 1], sun: [0.1, -0.1, 0.62] },
  monsters: { at: [2.0, 7.2, -4], yaw: 0, pitch: 0.02, w: 12.5, h: 12, free: [[0.46, 1, 0.06, 1], [0, 1, 0.06, 0.42]], mon: [2.0, 1, -4, -0.1, 1.05], sun: [0, -0.08, 0.72] },
  install: { at: [0.5, 5.5, -2], yaw: -0.5, pitch: 0.24, w: 25, h: 19, free: [[0, 0.5, 0.05, 1], [0, 1, 0.06, 0.4]], mon: [1.6, 1, -3, -0.7, 0.95], sun: [-0.1, -0.35, 0.3] },
  end: { at: [-80, 1.6, 0], yaw: 0, pitch: 0.02, w: 15, h: 11, free: [[0, 1, 0.24, 0.86], [0, 1, 0.24, 0.52]], mon: [-80, -9.7, 0, 0, 1.45], sun: [0, -0.05, 0.95] },
};

// Sky top, sky horizon, sun, sea, sea highlight, shadow ink
const MOODS = {
  hero: ["#12b8b4", "#ffe680", "#ffd21f", "#0b5aa8", "#25b7d3", "#5a2a8a"],
  button: ["#ff3b2f", "#ffb03a", "#ffe04a", "#7a1450", "#ff6a3c", "#6a1f6e"],
  containment: ["#ffc21a", "#fff0a8", "#ff5a36", "#0f7f9c", "#3fd0c8", "#7a3090"],
  domes: ["#8b6cff", "#ffc3e6", "#fff2a8", "#3b2fb0", "#8f86ff", "#5a2a9a"],
  archipelago: ["#0fa7c4", "#7fe6e0", "#ffe04a", "#0a63b8", "#1fa9dc", "#4a2f94"],
  orders: ["#ff6fa5", "#ffd9a0", "#ffef9a", "#5a2bb5", "#c86be0", "#6a2590"],
  monsters: ["#ffd21f", "#ff8a3c", "#ff3b2f", "#0c6f8f", "#2fc0c0", "#6a2590"],
  install: ["#1a1160", "#6a3fd0", "#fff6c9", "#120a4a", "#3f35b0", "#4a3fc0"],
  end: ["#ff4a4a", "#ffc23a", "#ffe680", "#4a1070", "#ff7a4a", "#6a1f7e"],
};
const NIGHT = ["#1a1160", "#6a3fd0", "#fff6c9", "#120a4a", "#3f35b0", "#4a3fc0"];

const PASS = {
  read: { r: 3.3, h: 3.2, c: C.red, s: 0.62, pose: "look" },
  ask: { r: 4.3, h: 3.6, c: C.orange, s: 0.8, pose: "ask" },
  free: { r: 6.2, h: 2.8, c: C.blue, s: 0.92, pose: "idle" },
  trusted: { r: 9.4, h: 1.9, c: 0x12a58c, s: 1.05, pose: "flex" },
  admin: { r: 13, h: 0.1, c: C.white, s: 1.22, pose: "roar" },
};
const SISTERS = { london: [21, -9, 6, 2.2], frankfurt: [-20, -12, 6.6, 4.1], tokyo: [4.5, -30, 5.8, 5.3] };

export async function createWorld({ canvas, sky, sections, calm, onSfx, onSound }) {
  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: false, powerPreference: "high-performance" });
  renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
  renderer.setClearColor(0, 0);
  renderer.autoClear = false;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  const printer = new Printer(renderer);
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(32, 1, 0.5, 600);

  const light = new THREE.DirectionalLight(0xffffff, Math.PI);
  light.castShadow = true;
  light.shadow.mapSize.set(2048, 2048);
  Object.assign(light.shadow.camera, { left: -17, right: 17, top: 17, bottom: -17, near: 1, far: 90 });
  light.shadow.bias = -0.0008;
  light.shadow.normalBias = 0.06;
  light.shadow.radius = 1.5;
  scene.add(light, light.target);

  const mon = await loadMonster(new URL("./monster.bin", import.meta.url));
  scene.add(mon.root, mon.beam);

  // ---- set dressing ----
  const isl = [new THREE.Vector4(0, 0, 10.3, 1), new THREE.Vector4(FAR.x, FAR.z, 8.9, 2.4)];
  for (const [x, z, r, s] of Object.values(SISTERS)) isl.push(new THREE.Vector4(x, z, r + 0.3, s));
  const seaMat = seaMaterial(isl);
  const sea = new THREE.Mesh(new THREE.PlaneGeometry(900, 900), seaMat);
  sea.rotation.x = -Math.PI / 2;
  scene.add(sea);

  const island = mainIsland();
  scene.add(island);
  const { lots, volcano } = island.userData;
  const spec = specimen();
  spec.position.copy(FAR);
  scene.add(spec);
  const sisters = {};
  for (const [k, [x, z, r, s]] of Object.entries(SISTERS)) {
    sisters[k] = sisterIsland(k, r, s);
    sisters[k].position.set(x, 0, z);
    scene.add(sisters[k]);
  }

  // The parcel the agent wants to deploy
  const parcel = new THREE.Group();
  parcel.add(PROPS.deploy().children[0]);
  parcel.children[0].position.y = 0;
  parcel.children[0].scale.setScalar(1);
  scene.add(parcel);

  const fence = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 72, 1, true).translate(0, 0.5, 0), fenceMaterial());
  fence.renderOrder = 6;
  scene.add(fence);

  const heli = helicopter();
  heli.scale.setScalar(0.8);
  scene.add(heli);

  const clouds = [], sky3d = new THREE.Group();
  scene.add(sky3d);
  [[-122, 5, -88, 1.9], [-128, 17, -96, 2.2], [33, 27, -84, 2.2], [14, 5, -92, 1.6], [47, 11, -80, 2.2], [-104, 9, -90, 2.4], [70, 22, -90, 2.4], [58, 4, -99, 1.7]].forEach(([x, y, z, s], i) => {
    const c = cloud(i + 1);
    c.position.set(x, y, z);
    c.scale.setScalar(s);
    c.userData = { x, s, v: 0.05 + (i % 3) * 0.02, pop: 0 };
    clouds.push(c);
    sky3d.add(c);
  });

  const storm = new THREE.Group();
  const stormCloud = cloud(4, 0x5b4a86);
  const bolt = new THREE.Shape();
  [[0, 0], [0.7, 0], [0.3, -1.1], [0.8, -1.1], [-0.35, -3], [0, -1.6], [-0.5, -1.6]].forEach(([x, y], i) => (i ? bolt.lineTo(x, y) : bolt.moveTo(x, y)));
  const boltMesh = new THREE.Mesh(new THREE.ExtrudeGeometry(bolt, { depth: 0.2, bevelEnabled: false }), flat(C.yellow));
  boltMesh.position.y = -0.6;
  boltMesh.scale.setScalar(1.3);
  storm.add(stormCloud, boltMesh);
  storm.position.set(SISTERS.london[0], 10.5, SISTERS.london[1]);
  storm.scale.setScalar(0);
  scene.add(storm);

  // Messages hopping from added servers to the main one
  const packets = new THREE.InstancedMesh(ball(0.32, 10, 8), flat(C.yellow), 30);
  packets.frustumCulled = false;
  scene.add(packets);

  // Dust puffs, reused for every impact
  const puffs = new THREE.InstancedMesh(ball(1, 12, 9), flat(0xfff6e0), 18);
  puffs.frustumCulled = false;
  const puff = { t: 9, p: V(0, 0, 0), s: 1 };
  scene.add(puffs);
  const smoke = new THREE.InstancedMesh(ball(1, 10, 8), flat(0xffffff), 6);
  smoke.frustumCulled = false;
  scene.add(smoke);

  const props = {};
  for (const [k, f] of Object.entries(PROPS)) {
    props[k] = f();
    props[k].position.set(-6.4, 6.4, 0.4);
    props[k].scale.setScalar(0);
    scene.add(props[k]);
  }

  const spinners = [];
  scene.traverse((o) => o.userData.spin && spinners.push(o));

  // ---- state ----
  const S = { demo: "pending", pass: "ask", fact: null, scene: "add", joined: false, order: null };
  const pointer = new THREE.Vector2(0.2, 0.1);
  let W = 1, H = 1, dpr = 1, phone = false;
  let section = "hero", mix = null, time = 0, shake = 0, flash = 0, acted = 0, burst = 0, held = false, needSnap = true, lidV = 0, sfxAt = 0;
  const cur = { pos: V(0, 0, 0), yaw: 0, scale: 1 };
  const fenceV = { r: 4, h: 0, show: 0 };
  const parcelV = { t: 0, from: V(0, 0, 0), s: 0 };
  let landed = 0, tokyoY = -14, spinT = 0;
  const m4 = new THREE.Matrix4(), q0 = new THREE.Quaternion(), tmp = V(0, 0, 0), tmp2 = V(0, 0, 0);
  const ray = new THREE.Raycaster();
  const cA = new THREE.Color(), cB = new THREE.Color();

  function resize() {
    W = innerWidth;
    H = canvas.clientHeight || innerHeight;
    phone = W < 860;
    renderer.setPixelRatio(1);
    quality = best() * drop;
    apply();
  }
  // Sharp screens get as many pixels as memory sensibly allows (the buffers are multisampled).
  const best = () => Math.min(devicePixelRatio || 1, 2, Math.sqrt(3.2e6 / (innerWidth * innerHeight)));
  let quality = best(), drop = 1;
  function apply() {
    dpr = quality;
    renderer.setSize(Math.round(W * dpr), Math.round(H * dpr), false);
    printer.resize(W, H, dpr);
  }

  // Where is the reader? Hold on each section, travel in the gaps between them.
  function locate() {
    const mid = H * 0.5;
    const r = sections.map((el) => el.getBoundingClientRect());
    const hold = H * 0.34;
    let i = 0;
    while (i < r.length - 1 && r[i + 1].top + hold < mid) i++;
    // between i and i+1?
    if (i < r.length - 1) {
      const a = Math.max(r[i].top + hold, r[i].bottom - hold), b = r[i + 1].top + hold;
      const t = smooth(0, 1, (mid - a) / Math.max(1, b - a));
      return { a: sections[i].dataset.shot, b: sections[i + 1].dataset.shot, t };
    }
    return { a: sections[i].dataset.shot, b: sections[i].dataset.shot, t: 0 };
  }

  const solve = (id) => {
    const s = SHOTS[id];
    const f = s.free[phone ? 1 : 0];
    const fw = f[1] - f[0], fh = f[3] - f[2];
    const tan = Math.tan((camera.fov * Math.PI) / 360), asp = W / H;
    const d = Math.max(s.h / (2 * tan * fh), s.w / (2 * tan * asp * fw));
    const c = V(Math.sin(s.yaw) * Math.cos(s.pitch), Math.sin(s.pitch), Math.cos(s.yaw) * Math.cos(s.pitch)).multiplyScalar(d);
    return { target: V(...s.at), pos: V(...s.at).add(c), ox: (f[0] + f[1]) / 2 - 0.5, oy: (f[2] + f[3]) / 2 - 0.5, fw, fh };
  };

  function monGoal(id) {
    const g = [...SHOTS[id].mon];
    if (id === "containment") g[4] = PASS[S.pass].s;
    if (id === "hero" && phone) { g[0] = -9.2; g[2] = -6.2; }
    if (id === "archipelago") {
      const spot = { add: [0.6, -1.2, -13.5, 0], room: [-13.0, -1.2, -7.5, -0.9], name: [15.0, -1.2, -4.5, 0.9], down: [9.5, -1.2, -13.5, 1.1] }[S.scene];
      if (S.scene === "add" && S.joined) spot[2] = -20.5;
      g.splice(0, 4, ...spot);
    }
    return g;
  }

  function impact(p, s = 1, word) {
    puff.t = 0; puff.p.copy(p); puff.s = s;
    if (!calm) { shake = Math.max(shake, 0.55 * s); }
    onSound?.("stomp");
    if (word) say(word, p);
  }
  function say(word, p) {
    tmp.copy(p).project(camera);
    onSfx?.(word, (tmp.x * 0.5 + 0.5) * W, (-tmp.y * 0.5 + 0.5) * H);
  }

  function choosePose() {
    mon.mood = 0;
    if (held || burst > 0) { mon.mood = 1; return "roar"; }
    switch (section) {
      case "hero": return "idle";
      case "button":
        if (S.demo === "pending") return "hold";
        if (S.demo === "approved") { if (acted < 0.55) return "slam"; return acted < 4 ? "dance" : "idle"; }
        mon.mood = -1;
        return acted < 0.4 ? "slam" : "sulk";
      case "containment": mon.mood = S.pass === "admin" ? 1 : S.pass === "read" ? -0.6 : 0; return PASS[S.pass].pose;
      case "domes": return S.fact ? "look" : "idle";
      case "archipelago": return { add: S.joined ? "dance" : "wave", room: "point", name: "slam", down: "look" }[S.scene] === "slam" ? "point" : { add: S.joined ? "dance" : "wave", room: "point", down: "look" }[S.scene];
      case "orders": return { deploy: "flex", preview: "wave", rollback: "dance", task: "sleep", vault: "hold", diagnose: "look" }[S.order] || "wave";
      case "monsters": return acted < 1.6 ? "flex" : "idle";
      case "install": return "sleep";
      case "end": return "wave";
    }
    return "idle";
  }

  function frame(dt, draw = true) {
    time += dt;
    acted += dt;
    shared.uTime.value = calm ? time * 0.3 : time;
    const loc = locate();
    const now = loc.t > 0.5 ? loc.b : loc.a;
    if (now !== section) { section = now; acted = 0; api.onSection?.(now); }

    // Mood
    let ma = MOODS[loc.a], mb = MOODS[loc.b];
    if (S.order === "task") { if (loc.a === "orders") ma = NIGHT; if (loc.b === "orders") mb = NIGHT; }
    mix ||= ma.map((c) => new THREE.Color(c));
    const mk = needSnap ? 1 : 1 - Math.exp(-6 * dt);
    ma.forEach((c, i) => mix[i].lerp(cA.set(c).lerp(cB.set(mb[i]), loc.t), mk));
    const css = (c) => `rgb(${(c.r * 255) | 0} ${(c.g * 255) | 0} ${(c.b * 255) | 0})`;
    sky.style.setProperty("--top", css(mix[0]));
    sky.style.setProperty("--low", css(mix[1]));
    sky.style.setProperty("--sun", css(mix[2]));
    sky.style.setProperty("--stars", clamp(1 - (mix[0].r + mix[0].g) * 2.4).toFixed(2));
    seaMat.uniforms.uSea.value.copy(mix[3]);
    seaMat.uniforms.uFar.value.copy(mix[4]);
    shared.uShade.value.copy(mix[5]);

    // Camera
    const A = solve(loc.a), B = solve(loc.b), t = loc.t;
    const target = A.target.lerp(B.target, t), pos = A.pos.lerp(B.pos, t);
    pos.y += Math.sin(t * Math.PI) * 5;
    pos.x += pointer.x * 0.5 * (calm ? 0 : 1);
    pos.y += pointer.y * 0.25 * (calm ? 0 : 1);
    pos.y = Math.max(1.1, pos.y);
    const k = needSnap ? 1 : 1 - Math.exp(-9 * dt);
    camPos.lerp(pos, k);
    camAt.lerp(target, k);
    shake = Math.max(0, shake - dt * 1.6);
    const sh = shake * shake;
    camera.position.copy(camPos).add(tmp.set(Math.sin(time * 71) * sh, Math.sin(time * 83) * sh, 0));
    camera.lookAt(camAt);
    const ox = A.ox + (B.ox - A.ox) * t, oy = A.oy + (B.oy - A.oy) * t;
    camera.aspect = W / H;
    camera.setViewOffset(W, H, -ox * W, -oy * H, W, H);

    // Sun: a flat disc in the sky layer, placed relative to the subject
    const sa = SHOTS[loc.a].sun, sb = SHOTS[loc.b].sun;
    const L = (i) => sa[i] + (sb[i] - sa[i]) * t;
    const fh = A.fh + (B.fh - A.fh) * t, fw = A.fw + (B.fw - A.fw) * t;
    const unit = Math.min(fh * H, fw * W * 1.15);
    const size = L(2) * unit * 1.15;
    sky.firstElementChild.style.transform = `translate3d(${((0.5 + ox) * W + L(0) * unit - size / 2).toFixed(1)}px, ${((0.5 + oy) * H + L(1) * unit - size / 2).toFixed(1)}px, 0) scale(${(size / 1000).toFixed(4)})`;

    // Monster placement
    const camYaw = SHOTS[loc.a].yaw + (SHOTS[loc.b].yaw - SHOTS[loc.a].yaw) * t;
    const ga = monGoal(loc.a), gb = monGoal(loc.b);
    const g = ga.map((v, i) => v + (gb[i] - v) * t);
    tmp.set(g[0], g[1], g[2]);
    if (loc.a !== loc.b) tmp.y -= Math.sin(t * Math.PI) * (Math.abs(ga[0] - gb[0]) > 30 ? 9 : 0);
    const far = cur.pos.distanceTo(tmp);
    const mk2 = needSnap ? 1 : 1 - Math.exp(-(far > 25 ? 9 : 3.2) * dt);
    tmp2.copy(cur.pos);
    cur.pos.lerp(tmp, mk2);
    const speed = tmp2.distanceTo(cur.pos) / Math.max(dt, 1e-3);
    mon.walk = damp(mon.walk, calm ? 0 : clamp(speed / 5) * (far > 0.15 ? 1 : 0), 8, dt);
    const flip = S.order === "rollback" && section === "orders" ? smooth(0, 1.1, acted) * Math.PI * 2 : 0;
    cur.yaw = needSnap ? g[3] : damp(cur.yaw, g[3], 4, dt);
    cur.scale = needSnap ? g[4] : damp(cur.scale, g[4], 5, dt);
    mon.root.position.copy(cur.pos);
    if (section === "end") mon.root.position.y += Math.sin(time * 0.9) * 0.25;
    mon.root.rotation.y = cur.yaw - flip;
    mon.root.scale.setScalar(cur.scale);
    const depth = Math.max(0, -cur.pos.y) / cur.scale;
    seaMat.uniforms.uMon.value.set(cur.pos.x, cur.pos.z, depth > 0.4 ? (depth > 4.6 ? 1.35 : 2.05) * cur.scale : 0);

    // Gaze: follow the pointer, or whatever matters right now
    mon.pose = choosePose();
    let gx = pointer.x, gy = -pointer.y * 0.7;
    if (section === "button") { if (S.demo === "approved" && acted < 4) { gx = 0; gy = 0.9; } else if (S.demo === "pending") { gx = 0.5 + pointer.x * 0.3; gy = 0.1; } }
    if (section === "domes") { gx = -0.1 + pointer.x * 0.3; gy = 0.95; }
    if (section === "orders" && S.order && S.order !== "task") { gx = -0.8; gy = 0.0; }
    if (section === "containment" && S.pass === "read") { gx = 0.2 + pointer.x * 0.4; gy = -0.1; }
    if (calm) { gx *= 0.4; gy *= 0.4; }
    mon.lookT.set(clamp(gx - (cur.yaw - camYaw) * 0.6, -1.2, 1.2), clamp(gy, -0.8, 1));
    burst = Math.max(0, burst - dt);
    const firing = held || burst > 0;
    const adminHot = section === "containment" && S.pass === "admin";
    mon.chargeT = firing || adminHot ? 1 : 0;
    mon.update(dt, time, calm);
    mon.root.updateMatrixWorld(true);

    // Plasma
    const hot = firing && mon.charge > 0.8;
    mon.beam.visible = hot;
    if (hot) {
      mon.mouth(tmp);
      ray.setFromCamera(held ? pointer : tmp3.set(phone ? -1.5 : -1.2, 1.25), camera);
      tmp2.copy(ray.ray.origin).addScaledVector(ray.ray.direction, 95);
      const o = tmp.clone();
      mon.fire(o, tmp2.clone(), time, 1);
      if (!calm) shake = Math.max(shake, 0.28);
      for (const c of clouds) {
        const toC = c.getWorldPosition(V(0, 0, 0)).sub(ray.ray.origin);
        const along = toC.dot(ray.ray.direction);
        if (c.userData.pop <= 0 && along > 0 && toC.addScaledVector(ray.ray.direction, -along).length() < 5.5) {
          c.userData.pop = 5;
          say("POP!", c.getWorldPosition(V(0, 0, 0)));
          onSound?.("pop");
        }
      }
    }

    // Parcel: held overhead, then flung to its lot or into the sea
    const lot = lots.analytics;
    const inButton = section === "button";
    lot.getWorldPosition(tmp2);
    tmp2.y += 0.28;
    if (S.demo === "pending") {
      parcelV.s = damp(parcelV.s, inButton && acted > 0.15 ? 1.8 : 0, 8, dt);
      mon.hands(tmp);
      tmp.y += 0.55;
      tmp.z += 0.5;
      parcel.position.copy(tmp);
      parcel.rotation.set(0, cur.yaw, Math.sin(time * 2) * 0.05);
      parcelV.from.copy(tmp);
      parcelV.t = 0;
      landed = 0;
    } else {
      const ok = S.demo === "approved";
      parcelV.t += dt;
      const f = clamp((parcelV.t - 0.12) / 0.42);
      const to = ok ? tmp2 : tmp.set(-17, -4, 7);
      parcel.position.lerpVectors(parcelV.from, to, f);
      parcel.position.y += Math.sin(f * Math.PI) * (ok ? 1.5 : 6);
      parcel.rotation.set(0, ok ? cur.yaw * (1 - f) : f * 5, ok ? 0 : f * 7);
      if (f >= 1 && !landed) {
        landed = 1e-3;
        if (ok) impact(tmp2, 1, "KRA-THOOM!");
        else { onSound?.("splash"); say("SPLOSH", tmp.set(-13, 1, 7)); }
      }
      if (landed) landed += dt;
      const sq = landed && ok ? 1 - Math.exp(-landed * 7) * Math.cos(landed * 22) * 0.45 : 1;
      parcelV.s = ok ? damp(parcelV.s, 1.0, 6, dt) : f >= 1 ? 0 : 1.8;
      parcel.scale.set(parcelV.s * (2 - sq), parcelV.s * sq, parcelV.s * (2 - sq));
    }
    if (S.demo === "pending") parcel.scale.setScalar(parcelV.s);
    parcel.visible = parcelV.s > 0.01;
    const dg = S.demo === "approved" ? smooth(0.35, 0.9, landed) : 0;
    lot.userData.dome.scale.set(1.5 * Math.max(dg, 0.001), 2.55 * Math.max(dg, 0.001), 1.5 * Math.max(dg, 0.001));
    lot.userData.dome.visible = dg > 0.01;

    // Fence and volcano
    const P = PASS[S.pass], inC = section === "containment";
    fenceV.r = damp(fenceV.r, P.r, 6, dt);
    fenceV.h = damp(fenceV.h, inC ? P.h : 0, 6, dt);
    fenceV.show = damp(fenceV.show, inC && S.pass !== "admin" ? 1 : 0, 7, dt);
    fence.visible = fenceV.show > 0.02;
    fence.position.set(cur.pos.x, 0.45, cur.pos.z);
    fence.scale.set(fenceV.r, Math.max(0.01, fenceV.h), fenceV.r);
    fence.material.uniforms.uShow.value = fenceV.show;
    fence.material.uniforms.uTint.value.lerp(cA.set(P.c), 1 - Math.exp(-7 * dt));
    lidV = damp(lidV, adminHot ? 1 : 0, 5, dt);
    volcano.userData.lid.position.set(lidV * 1.7, 4.5 + Math.sin(lidV * Math.PI) * 1.2 - lidV * 0.5, lidV * 0.4);
    volcano.userData.lid.rotation.z = -lidV * 1.25;

    // Clouds
    for (const c of clouds) {
      const u = c.userData;
      u.pop = Math.max(0, u.pop - dt);
      c.position.x = u.x + Math.sin(time * u.v + u.x) * 4;
      const gone = u.pop > 0 || section === "end"; // clear the sky for the closing title
      c.scale.setScalar(damp(c.scale.x, gone ? 0.001 : u.s, u.pop > 0 ? 18 : 2, dt));
    }

    // Helicopter ("you")
    const ha = time * 0.5;
    const around = section === "domes" ? FAR : section === "archipelago" ? cur.pos : cur.pos;
    const hp = section === "hero" ? tmp.set(cur.pos.x + 6.5, 10.6 + Math.sin(ha * 1.7) * 0.4, cur.pos.z + 5.4 + Math.sin(ha) * 0.8) : tmp.set(around.x + Math.cos(ha) * 7.4, 11.2 + Math.sin(ha * 1.3) * 0.6, around.z - 6 + Math.sin(ha) * 2.5);
    heli.position.lerp(hp, needSnap ? 1 : 1 - Math.exp(-2 * dt));
    const hy = section === "hero" ? 3.0 : -ha + Math.PI;
    heli.rotation.set(0.12, hy, Math.sin(ha * 2) * 0.08);

    // Sister islands
    const inA = section === "archipelago";
    const near = (loc.a === "archipelago" ? 1 - t : 0) + (loc.b === "archipelago" ? t : 0);
    const surf = smooth(0.05, 0.9, near);
    const wantTokyo = S.joined ? 0 : -14;
    const before = tokyoY;
    tokyoY = damp(tokyoY, wantTokyo, 2.6, dt);
    if (before < -0.6 && tokyoY >= -0.6 && inA) impact(tmp.set(SISTERS.tokyo[0], 1, SISTERS.tokyo[1]), 1.6, "HELLO!");
    sisters.tokyo.position.y = Math.min(tokyoY, (surf - 1) * 12);
    isl[4].z = sisters.tokyo.position.y > -1.4 ? 6.1 : 0;
    sisters.frankfurt.position.y = (surf - 1) * 12;
    isl[2].z = isl[3].z = 0;
    if (surf > 0.88) { isl[2].z = 6.3; isl[3].z = 6.9; }
    for (const s of Object.values(sisters)) s.visible = surf > 0.01;
    const down = S.scene === "down" && inA;
    storm.scale.setScalar(damp(storm.scale.x, down ? 1.5 : 0, 5, dt));
    storm.visible = storm.scale.x > 0.02;
    storm.position.x = SISTERS.london[0] + Math.sin(time * 0.8) * 0.5;
    boltMesh.visible = calm || Math.sin(time * 9) + Math.sin(time * 5.3) > 0.2;
    sisters.london.position.y = (surf - 1) * 12;
    let n = 0;
    for (const [k2, [x, z]] of Object.entries(SISTERS)) {
      const live = inA && !(k2 === "london" && down) && !(k2 === "tokyo" && !S.joined);
      for (let i = 0; i < 10; i++, n++) {
        const f = (i / 10 + time * 0.09) % 1;
        const sc = live ? Math.min(1, Math.sin(f * Math.PI) * 3) * 1.15 : 0;
        m4.compose(tmp.set(x * (1 - f), 1 + Math.sin(f * Math.PI) * 7.5, z * (1 - f)), q0, tmp2.setScalar(sc));
        packets.setMatrixAt(n, m4);
      }
    }
    packets.visible = inA;
    packets.instanceMatrix.needsUpdate = true;

    // Dust
    puff.t += dt;
    puffs.visible = puff.t < 0.9;
    if (puffs.visible) {
      for (let i = 0; i < 18; i++) {
        const a = (i / 18) * Math.PI * 2, e = 1 - Math.exp(-puff.t * 5), r = (1.2 + e * (2.6 + (i % 3) * 0.7)) * puff.s;
        m4.compose(tmp.set(puff.p.x + Math.cos(a) * r, puff.p.y + 0.2 + e * (0.3 + (i % 4) * 0.25), puff.p.z + Math.sin(a) * r), q0, tmp2.setScalar(0.55 * puff.s * (1 - puff.t / 0.9) * (0.7 + (i % 3) * 0.3)));
        puffs.setMatrixAt(i, m4);
      }
      puffs.instanceMatrix.needsUpdate = true;
    }
    for (let i = 0; i < 6; i++) {
      const f = (i / 6 + time * (0.12 + lidV * 0.2)) % 1;
      m4.compose(tmp.set(-5.0 + f * 1.6 + Math.sin(f * 9 + i) * 0.2, 5.2 + f * 4.5, -3.4), q0, tmp2.setScalar(lidV * (0.35 + f * 0.8) * Math.sin(Math.min(1, f * 1.1) * Math.PI)));
      smoke.setMatrixAt(i, m4);
    }
    smoke.visible = lidV > 0.05;
    smoke.instanceMatrix.needsUpdate = true;

    // Specimen
    const { parts, arrow, needle } = spec.userData;
    for (const [k2, p] of Object.entries(parts)) {
      const on = S.fact === k2;
      p.userData.pop = damp(p.userData.pop, on ? 1 : 0, 9, dt);
      const s = 1 + p.userData.pop * (k2 === "network" ? 0.0 : 0.28 + (calm ? 0 : Math.sin(time * 6) * 0.05));
      p.scale.setScalar(s);
      if (on) arrow.position.copy(p.position).add(tmp.fromArray(p.userData.lift).multiplyScalar(s)).y += 0.7 + (calm ? 0 : Math.abs(Math.sin(time * 4)) * 0.5);
    }
    arrow.visible = !!S.fact;
    needle.rotation.z = 0.55 + Math.sin(time * 1.3) * 0.18 - parts.limits.userData.pop * 1.15;

    // Order props
    for (const [k2, p] of Object.entries(props)) {
      const on = section === "orders" && S.order === k2;
      p.scale.setScalar(damp(p.scale.x, on ? 1.12 : 0, on ? 9 : 14, dt));
      p.visible = p.scale.x > 0.02;
      p.position.y = 6.2 + Math.sin(time * 1.6) * 0.25;
      p.rotation.y = 0.25 + Math.sin(time * 1.1) * 0.35 + (on ? (1 - smooth(0, 0.7, acted)) * 5 : 0);
    }

    for (const o of spinners) o.rotation[o.userData.spin[0]] += o.userData.spin[1] * dt * (calm ? 0.1 : 1);

    // Clouds and key light turn with the camera, so every shot is lit and framed alike
    sky3d.position.set(camAt.x, 0, camAt.z);
    sky3d.rotation.y = camYaw;
    light.target.position.copy(section === "domes" ? tmp.set(FAR.x, 0, -3) : section === "archipelago" ? tmp.set(cur.pos.x, 0, cur.pos.z) : tmp.set(0.5, 0, -1.5));
    light.position.copy(light.target.position).add(tmp.set(-14, 30, 20).applyAxisAngle(UP, camYaw));

    flash = Math.max(0, flash - dt * 5);
    printer.mat.uniforms.uFlash.value = calm ? 0 : flash * 0.8;
    if (draw) printer.render(scene, camera);
    else camera.updateMatrixWorld(true);

    for (const l of api.labels) {
      const show = l.on(section, S);
      if (show) {
        l.at(tmp);
        tmp.project(camera);
        l.el.style.transform = `translate(${((tmp.x * 0.5 + 0.5) * W).toFixed(1)}px, ${((-tmp.y * 0.5 + 0.5) * H).toFixed(1)}px) translate(-50%, -100%)`;
      }
      l.el.classList.toggle("on", show && loc.t < 0.25 || show && loc.t > 0.75);
    }
    needSnap = false;
  }
  const camPos = V(0, 5, 40), camAt = V(0, 4, 0), tmp3 = new THREE.Vector2();

  const api = {
    labels: [],
    onSection: null,
    set(patch) {
      Object.assign(S, patch);
      acted = 0;
      if (patch.look) { mon.setLook(patch.look); flash = 1; if (section === "monsters") impact(tmp.set(cur.pos.x, 1, cur.pos.z).clone(), 1.1); }
      if (patch.pass === "admin" && section === "containment") { onSound?.("roar"); shake = calm ? 0 : 0.5; }
    },
    roar(sec = 2.2) {
      if (burst > 0) return;
      burst = sec;
      onSound?.("roar");
      mon.mouth(tmp);
      say("RAAAR!", tmp.clone());
    },
    hold(on) {
      if (on && !held) onSound?.("roar");
      held = on;
    },
    hits(x, y) { // is the pointer on the monster?
      ray.setFromCamera(tmp3.set((x / W) * 2 - 1, -(y / H) * 2 + 1), camera);
      const c = cur.pos.clone().add(tmp.set(0, 5 * cur.scale, 0));
      const h = Math.max(-1, Math.min(1, 0));
      return ray.ray.distanceSqToPoint(c) < (3.4 * cur.scale) ** 2 || ray.ray.distanceSqToPoint(c.add(tmp.set(0, (3 + h) * cur.scale, 0))) < (2 * cur.scale) ** 2;
    },
    point(x, y) { pointer.set((x / W) * 2 - 1, -(y / H) * 2 + 1); },
    places: {
      heli: (v) => v.copy(heli.position).setY(heli.position.y + 1.4),
      main: (v) => v.set(3.6, 4.6, 1),
      london: (v) => v.set(SISTERS.london[0], 9.4, SISTERS.london[1]),
      frankfurt: (v) => v.set(SISTERS.frankfurt[0], 10.2, SISTERS.frankfurt[1]),
      tokyo: (v) => v.set(SISTERS.tokyo[0], 8.6, SISTERS.tokyo[1]),
      root: (v) => v.set(-5.0, 7.0, -3.4),
    },
    snap() { needSnap = true; },
    // Used by the test harness and for stills.
    step(sec, fps = 30, draw = true) { for (let n = Math.max(1, Math.round(sec * fps)); n--; ) frame(1 / fps, draw && n === 0); },
    S,
  };

  addEventListener("resize", resize);
  resize();

  // Render loop with a simple quality governor: sharp when it can be, smooth always.
  let last = 0, slow = 0, fast = 0;
  function tick(ts) {
    if (api.paused) return;
    requestAnimationFrame(tick);
    const raw = (ts - last) / 1000;
    last = ts;
    if (raw > 0.4 || raw <= 0) return void (raw > 0.4 && frame(1 / 60));
    frame(Math.min(raw, 0.05));
    if (raw > 0.026) slow++; else fast++;
    if (slow + fast > 50) {
      if (slow > 28 && quality > 0.75) { drop *= 0.8; quality = Math.max(0.75, best() * drop); apply(); }
      slow = fast = 0;
    }
  }
  api.start = () => { last = performance.now(); requestAnimationFrame(tick); };
  return api;
}
