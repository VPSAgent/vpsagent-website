import * as THREE from "../vendor/three.js";
import { ink, flat, at, merge, model, ball, cone, box, ring, cyl, damp, clamp, smooth, shared } from "./ink.js";

// One creature, six costumes: the one you pick follows you down the page.
export const LOOKS = {
  claude: { body: 0xf0562f, belly: 0xffd9a0, spot: 0xb42a3c, plate: 0xffe04a, crest: "burst" },
  codex: { body: 0xf4f1fa, belly: 0xc9c2e6, spot: 0x8d83bb, plate: 0x2b2140, crest: "ram" },
  cursor: { body: 0x3f4f86, belly: 0xb8c8f5, spot: 0x27315e, plate: 0xff7a3c, crest: "cube" },
  antigravity: { body: 0x2f7bff, belly: 0xffffff, spot: 0x1b46b8, plate: 0xff5a5a, crest: "halo" },
  opencode: { body: 0x4a3b5c, belly: 0xf1e3c8, spot: 0x2c2140, plate: 0x46e0d0, crest: "blocks" },
  any: { body: 0xa04de0, belly: 0xffc6e6, spot: 0x6a27a8, plate: 0x3fe0ff, crest: "antenna" },
};

const PI = Math.PI;
// Bone rotations per pose. Anything left out returns to rest.
const POSES = {
  idle: { armL: [0.15, 0, 0.1], armR: [0.15, 0, -0.1] },
  hold: { armL: [-0.1, 0, 2.5], armR: [-0.1, 0, -2.5], foreL: [0.75, 0, 0.25], foreR: [0.75, 0, -0.25], neck: [0.12, 0, 0], head: [0.05, 0, 0], jaw: [0.22, 0, 0] },
  slam: { armL: [0.5, -0.4, 0.2], armR: [0.5, 0.4, -0.2], spine: [0.42, 0, 0], chest: [0.3, 0, 0], head: [-0.2, 0, 0], jaw: [0.5, 0, 0] },
  sulk: { armL: [0.5, -0.25, -0.25], armR: [0.5, 0.25, 0.25], spine: [0.18, 0, 0], neck: [0.35, 0, 0], head: [0.4, 0, 0] },
  roar: { armL: [-0.3, 0.2, 1.0], armR: [-0.3, -0.2, -1.0], spine: [-0.18, 0, 0], neck: [-0.2, 0, 0], head: [-0.12, 0, 0], jaw: [0.62, 0, 0] },
  wave: { armL: [-0.3, 0.2, 2.3], foreL: [-0.8, 0, 0], armR: [0.2, 0, -0.1], jaw: [0.25, 0, 0] },
  look: { armR: [-0.9, 0.5, -0.9], foreR: [-1.5, 0.2, 1.0], armL: [0.2, 0, 0.1], neck: [0.15, 0, 0] },
  ask: { armR: [-0.4, 0, -2.4], foreR: [-1.2, 0, 0.2], armL: [0.2, 0, 0.1], jaw: [0.2, 0, 0] },
  flex: { armL: [0, 0, 0.8], armR: [0, 0, -0.8], foreL: [-1.35, 0, 1.3], foreR: [-1.35, 0, -1.3], chest: [-0.12, 0, 0], jaw: [0.35, 0, 0] },
  sleep: { armL: [0.5, 0, -0.2], armR: [0.5, 0, 0.2], neck: [0.3, 0, 0.12], head: [0.3, 0, 0.2] },
  point: { armL: [-1.25, 0.35, 0.75], foreL: [-0.15, 0, 0], armR: [0.2, 0, -0.1], jaw: [0.2, 0, 0] },
  dance: { armL: [-0.4, 0.3, 1.8], armR: [-0.4, -0.3, -1.8], jaw: [0.4, 0, 0] },
};

function parse(buf) {
  const len = new DataView(buf).getUint32(0, true);
  const head = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, len)));
  const base = 4 + len;
  const T = { position: Int16Array, normal: Int8Array, skinIndex: Uint8Array, skinWeight: Uint8Array, index: Uint16Array };
  const arr = {};
  for (const [k, [off, n]] of Object.entries(head.buffers)) arr[k] = new T[k](buf, base + off, n);
  return { head, arr };
}

export async function loadMonster(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`monster.bin: ${res.status}`);
  return new Monster(parse(await res.arrayBuffer()));
}

export class Monster {
  constructor({ head, arr }) {
    this.root = new THREE.Group(); // placed by the scene
    this.uBody = { value: new THREE.Color() };
    this.uBelly = { value: new THREE.Color() };
    this.uSpot = { value: new THREE.Color() };
    this.uCharge = { value: 0 };
    this.uPlate = { value: new THREE.Color() };

    const n = arr.position.length / 4;
    const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3);
    for (let i = 0; i < n; i++)
      for (let k = 0; k < 3; k++) {
        pos[i * 3 + k] = (arr.position[i * 4 + k] / 32767) * head.scale;
        nor[i * 3 + k] = arr.normal[i * 4 + k] / 127;
      }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    g.setAttribute("normal", new THREE.BufferAttribute(nor, 3));
    g.setAttribute("skinIndex", new THREE.BufferAttribute(arr.skinIndex, 4));
    g.setAttribute("skinWeight", new THREE.BufferAttribute(arr.skinWeight, 4, true));
    g.setIndex(new THREE.BufferAttribute(arr.index, 1));

    const skinMat = ink(
      { color: 0xffffff, gloss: 1 },
      {
        key: "skin",
        uniforms: { uBody: this.uBody, uBelly: this.uBelly, uSpot: this.uSpot },
        vertPars: "varying vec3 vRest; varying vec3 vRestN;\n",
        vert: "vRest = position; vRestN = normal;",
        pars: "varying vec3 vRest; varying vec3 vRestN; uniform vec3 uBody, uBelly, uSpot;\n",
        color: /* glsl */ `
          vec3 p = vRest;
          diffuseColor.rgb = uBody;
          // spots down the back and thighs
          vec2 sp = vec2(atan(p.x, -p.z - .2) * 2.1, p.y * 1.15 + p.z * .75);
          vec2 cell = floor(sp); vec2 f = fract(sp) - .5;
          float h = fract(sin(dot(cell, vec2(41.3, 289.1))) * 9871.3);
          float side = smoothstep(.35, .1, vRestN.z);
          if (h > .45 && side > .5 && p.y < 7.2 && length(f * vec2(1., 1.25)) < .16 + h * .2) diffuseColor.rgb = uSpot;
          // ribbed belly, throat and tail underside
          float w = mix(1.05, .62, smoothstep(3.4, 6.4, p.y)) * smoothstep(.7, 1.7, p.y);
          bool belly = p.z > .2 && abs(p.x) < w && p.y < 6.75 && vRestN.z > .05 && !(p.y > 6.2 && p.z > 1.15);
          bool under = p.z < -1.4 && vRestN.y < -.55;
          if (belly || under) {
            diffuseColor.rgb = uBelly;
            float rib = fract((belly ? p.y : p.z) * 1.7);
            if (rib < .1) diffuseColor.rgb = mix(uBelly, uSpot, .45);
          }
          if (p.y > 6.45 && p.y < 7.02 && p.z > 1.0 && vRestN.y > .5) diffuseColor.rgb = vec3(.62, .07, .2);
        `,
      }
    );
    this.mesh = new THREE.SkinnedMesh(g, skinMat);
    this.mesh.castShadow = this.mesh.receiveShadow = true;
    this.mesh.frustumCulled = false;

    this.b = {};
    const world = {}, bones = [];
    for (const [name, parent, p] of head.bones) {
      const bone = new THREE.Bone();
      const o = parent ? world[parent] : [0, 0, 0];
      bone.position.set(p[0] - o[0], p[1] - o[1], p[2] - o[2]);
      world[name] = p;
      (parent ? this.b[parent] : this.mesh).add(bone);
      this.b[name] = bone;
      bones.push(bone);
    }
    this.restW = world;
    this.mesh.updateMatrixWorld(true);
    this.mesh.bind(new THREE.Skeleton(bones));
    this.root.add(this.mesh);
    this.hipY = this.b.hips.position.y;

    this.dress();
    this.pose = "idle";
    this.rot = Object.fromEntries(head.bones.map(([nm]) => [nm, new THREE.Vector3()]));
    this.look = new THREE.Vector2();
    this.lookT = new THREE.Vector2();
    this.walk = 0;
    this.phase = 0;
    this.blink = 0;
    this.nextBlink = 2;
    this.charge = 0;
    this.chargeT = 0;
    this.mood = 0; // -1 sad, 1 angry
    this.moodV = 0;
    this.setLook("claude");
  }

  // Attach something to a bone using rest-pose world coordinates.
  pin(bone, obj, p) {
    const o = this.restW[bone];
    obj.position.set(p[0] - o[0], p[1] - o[1], p[2] - o[2]);
    this.b[bone].add(obj);
    return obj;
  }

  dress() {
    const WHITE = 0xfffbe8, INK = 0x1d0b2e;
    this.uLid = { value: new THREE.Color() };
    const lidMat = ink({ color: 0xffffff }, { key: "lid", pars: "uniform vec3 uBody;\n", uniforms: { uBody: this.uBody }, color: "diffuseColor.rgb = uBody;" });
    this.eyes = [1, -1].map((s) => {
      const eye = new THREE.Group();
      const white = new THREE.Mesh(ball(0.47, 24, 18), ink({ color: 0xfff6c9, gloss: 0 }));
      const pupil = new THREE.Group();
      const iris = new THREE.Mesh(new THREE.SphereGeometry(0.485, 24, 12, 0, PI * 2, 0, 0.6), flat(INK));
      const glint = new THREE.Mesh(new THREE.SphereGeometry(0.5, 12, 8, 0, PI * 2, 0, 0.2), flat(0xffffff));
      iris.rotation.x = PI / 2;
      glint.rotation.set(PI / 2 - 0.28, 0, 0.0);
      glint.rotation.z = -0.22;
      pupil.add(iris, glint);
      const lid = new THREE.Mesh(new THREE.SphereGeometry(0.52, 24, 12, 0, PI * 2, 0, PI / 2), lidMat);
      eye.add(white, pupil, lid);
      eye.userData = { pupil, lid, s };
      this.pin("head", eye, [0.64 * s, 7.92, 1.4]);
      return eye;
    });

    const tooth = (x, y, z, s, down) => at(cone(0.115, 0.36, 7), WHITE, [x, y, z], [down ? PI : 0, 0, 0], s);
    const upper = [], lower = [];
    for (const s of [1, -1]) {
      upper.push(tooth(0.62 * s, 6.92, 2.12, 1.5, true), tooth(0.34 * s, 6.92, 2.28, 1, true), tooth(0.72 * s, 6.94, 1.72, 1, true), tooth(0.74 * s, 6.94, 1.36, 0.9, true));
      lower.push(tooth(0.46 * s, 7.0, 2.1, 1.1, false), tooth(0.62 * s, 6.98, 1.7, 0.9, false), tooth(0.16 * s, 7.0, 2.2, 0.8, false));
    }
    this.pin("head", model(upper), [0, 0, 0]);
    this.pin("jaw", model(lower), [0, 0, 0]);

    const claw = (bone, list) => this.pin(bone, model(list.map(([p, r, s]) => at(cone(0.13, 0.5, 8), WHITE, p, r, s))), [0, 0, 0]);
    for (const s of [1, -1]) {
      const side = s > 0 ? "L" : "R";
      claw("fore" + side, [-0.26, 0, 0.26].map((dx) => [[(2.42 + dx) * s, 3.6, 2.08 - Math.abs(dx) * 0.4], [PI / 2 + 0.35, 0, 0], 1]));
      claw("leg" + side, [-0.5, 0, 0.5].map((dx) => [[(1.45 + dx) * s, 0.26, 2.02 - Math.abs(dx) * 0.4], [PI / 2 + 0.15, 0, 0], 1.05]));
    }

    // Back plates: they light up from tail to neck when it charges.
    const shape = new THREE.Shape();
    [[0, -0.35], [0.5, 0], [0.42, 0.42], [0.72, 0.78], [0.34, 0.86], [0.3, 1.32], [0, 1.72], [-0.3, 1.2], [-0.42, 0.8], [-0.62, 0.55], [-0.36, 0.3], [-0.5, 0]].forEach(([x, y], i) =>
      i ? shape.lineTo(x, y) : shape.moveTo(x, y)
    );
    const plateGeo = new THREE.ExtrudeGeometry(shape, { depth: 0.1, bevelEnabled: true, bevelSize: 0.06, bevelThickness: 0.07, bevelSegments: 1 });
    plateGeo.translate(0, 0, -0.05);
    this.plateMat = (t) =>
      ink(
        { color: 0xffffff },
        {
          key: "plate",
          pars: "uniform vec3 uPlate; uniform float uCharge, uAt;\n",
          uniforms: { uPlate: this.uPlate, uCharge: this.uCharge, uAt: { value: t } },
          color: `float hot = smoothstep(uAt, uAt + .12, uCharge); diffuseColor.rgb = mix(uPlate, vec3(1., .98, .85), hot * (.75 + .25 * sin(uTime * 40.))); glowAmt = hot;`,
        }
      );
    const back = [
      ["neck", 6.5, -0.85, 0.75, -0.5], ["chest", 5.55, -1.2, 1.05, -0.62], ["spine", 4.45, -1.45, 1.3, -0.75], ["hips", 3.2, -1.75, 1.2, -0.95],
      ["tail1", 2.35, -2.35, 0.9, -0.62], ["tail2", 1.95, -3.35, 0.7, -0.4], ["tail3", 1.6, -4.3, 0.55, -0.25], ["tail4", 1.3, -5.25, 0.42, -0.15], ["tail5", 1.05, -6.2, 0.3, 0],
    ];
    back.forEach(([bone, y, z, s, tilt], i) => {
      const mat = this.plateMat(0.9 - (i / back.length) * 0.85);
      const add = (x, sc, lean) => {
        const m = new THREE.Mesh(plateGeo, mat);
        m.castShadow = true;
        m.rotation.set(tilt, PI / 2, 0, "XYZ");
        m.rotation.order = "ZXY";
        m.rotation.set(tilt, PI / 2, lean);
        m.scale.setScalar(sc);
        this.pin(bone, m, [x, y, z + Math.abs(x) * 0.25]);
      };
      add(0, s, 0);
      if (i < 6) { add(0.62 * Math.min(1, s), s * 0.62, -0.42); add(-0.62 * Math.min(1, s), s * 0.62, 0.42); }
    });

    // Costumes
    const HORN = 0xfff0c4;
    const mk = {
      burst: () => {
        const parts = [];
        for (let i = 0; i < 11; i++) {
          const a = -0.25 + (i / 10) * (PI + 0.5);
          const l = i % 2 ? 1.05 : 1.6;
          parts.push(at(cone(0.24, l, 7), LOOKS.claude.plate, [Math.cos(a) * (0.95 + l / 2), 7.75 + Math.sin(a) * (0.7 + l / 2), -0.25], [-0.25, 0, a - PI / 2]));
        }
        return parts;
      },
      ram: () => [1, -1].flatMap((s) => {
        const pts = [];
        for (let i = 0; i <= 18; i++) { const t = i / 18, a = 0.9 - t * 5.0, r = 0.95 - t * 0.55; pts.push(new THREE.Vector3((1.0 + t * 0.85) * s, 7.75 + Math.sin(a) * r, -0.15 + Math.cos(a) * r - 0.35)); }
        const c = new THREE.CatmullRomCurve3(pts);
        return Array.from({ length: 17 }, (_, i) => { const p = c.getPoint(i / 16); return at(ball(0.36 - i * 0.016, 12, 9), i % 2 ? 0x2b2140 : 0x463a66, [p.x, p.y, p.z]); });
      }),
      cube: () => [[0, 9.35, 0, 0.85], [0.95, 8.95, -0.1, 0.5], [-0.95, 8.95, -0.1, 0.5]].map(([x, y, z, s], i) => at(new THREE.OctahedronGeometry(s, 0), i ? 0xffffff : 0xdfe7ff, [x, y, z], [0, 0.4, 0], [0.8, 1.25, 0.8])),
      halo: () => [at(ring(1.35, 0.17), 0xffc93c, [0, 9.35, 0], [PI / 2 + 0.25, 0, 0]), at(cone(0.24, 1, 8), HORN, [0.62, 8.85, 0], [0, 0, -0.3]), at(cone(0.24, 1, 8), HORN, [-0.62, 8.85, 0], [0, 0, 0.3])],
      blocks: () => [1, -1].flatMap((s) => [at(box(0.56, 0.7, 0.56), 0xf1e3c8, [0.82 * s, 8.75, 0.1]), at(box(0.5, 0.6, 0.5), 0x46e0d0, [1.12 * s, 9.3, 0.1]), at(box(0.38, 0.6, 0.38), 0xf1e3c8, [1.12 * s, 9.86, 0.1])]),
      antenna: () => [1, -1].flatMap((s) => [at(cyl(0.09, 0.15, 1.5, 8), 0xffc6e6, [0.72 * s, 9.1, 0.1], [0, 0, -0.35 * s]), at(ball(0.36), 0x3fe0ff, [1.02 * s, 9.95, 0.1])]),
    };
    this.crests = {};
    for (const [k, f] of Object.entries(mk)) {
      const m = model(f(), { gloss: true });
      m.visible = false;
      this.crests[k] = this.pin("head", m, [0, 0, 0]);
    }

    // Plasma breath
    this.beam = new THREE.Group();
    this.beamCore = new THREE.Mesh(cyl(1, 0.12, 1, 18).translate(0, 0.5, 0), flat(0xfffbd0));
    this.beamSkin = new THREE.Mesh(
      cyl(1, 0.12, 1, 26).translate(0, 0.5, 0),
      ink({ color: 0xffffff, side: THREE.BackSide, glow: 1 }, { key: "beam", pars: "uniform vec3 uPlate;\n", uniforms: { uPlate: this.uPlate }, color: "diffuseColor.rgb = uPlate;" })
    );
    this.beam.add(this.beamCore, this.beamSkin);
    this.beam.visible = false;
  }

  setLook(id) {
    const l = LOOKS[id];
    this.lookId = id;
    this.uBody.value.set(l.body);
    this.uBelly.value.set(l.belly);
    this.uSpot.value.set(l.spot);
    this.uPlate.value.set(l.plate);
    for (const [k, m] of Object.entries(this.crests)) m.visible = k === l.crest;
  }

  mouth(out) {
    return this.b.jaw.localToWorld(out.set(0, 0.05, 1.7));
  }
  hands(out) {
    const a = this.b.foreL.localToWorld(new THREE.Vector3(0.1, -0.7, 1.4));
    const b = this.b.foreR.localToWorld(new THREE.Vector3(-0.1, -0.7, 1.4));
    return out.addVectors(a, b).multiplyScalar(0.5);
  }

  update(dt, t, calm) {
    const P = POSES[this.pose] || POSES.idle;
    const k = this.pose === "slam" ? 16 : 7;
    const live = calm ? 0.25 : 1;
    this.phase += dt * 7.5 * this.walk;
    const st = Math.sin(this.phase), br = Math.sin(t * 1.7) * live;
    const dance = this.pose === "dance" ? Math.sin(t * 7) * live : 0;
    const add = {
      hips: [0, st * 0.06 * this.walk + dance * 0.15, dance * 0.12],
      spine: [br * 0.02, 0, -dance * 0.12],
      chest: [-br * 0.025, st * 0.08 * this.walk, 0],
      neck: [0, 0, 0],
      legL: [st * 0.55 * this.walk, 0, 0],
      legR: [-st * 0.55 * this.walk, 0, 0],
      armL: [-st * 0.25 * this.walk, 0, br * 0.04 + (this.pose === "wave" ? 0 : dance * 0.3)],
      armR: [st * 0.25 * this.walk, 0, -br * 0.04 + dance * 0.3],
      foreL: [0, 0, this.pose === "wave" ? Math.sin(t * 8) * 0.45 * live : 0],
    };
    for (let i = 1; i <= 6; i++) add["tail" + i] = [i < 3 ? 0.03 : -0.05, Math.sin(t * 1.5 - i * 0.65) * 0.1 * live + 0.24, 0];

    this.look.x = damp(this.look.x, this.lookT.x, 5, dt);
    this.look.y = damp(this.look.y, this.lookT.y, 5, dt);
    const lk = this.pose === "sulk" || this.pose === "sleep" ? 0.15 : 1;
    for (const [name, r] of Object.entries(this.rot)) {
      const p = P[name] || [0, 0, 0], a = add[name] || [0, 0, 0];
      r.set(damp(r.x, p[0], k, dt), damp(r.y, p[1], k, dt), damp(r.z, p[2], k, dt));
      let [x, y, z] = [r.x + a[0], r.y + a[1], r.z + a[2]];
      if (name === "neck") { y += this.look.x * 0.35 * lk; x += this.look.y * 0.2 * lk; }
      if (name === "head") { y += this.look.x * 0.45 * lk; x += this.look.y * 0.3 * lk; z += this.look.x * -0.06; }
      this.b[name].rotation.set(x, y, z);
    }
    this.b.hips.position.y = this.hipY + Math.abs(st) * 0.12 * this.walk + br * 0.02 + Math.abs(dance) * 0.25;

    // Eyes
    this.nextBlink -= dt;
    if (this.nextBlink < 0) { this.blink = 1; this.nextBlink = 1.8 + Math.random() * 3.5; }
    this.blink = Math.max(0, this.blink - dt * 6);
    this.moodV = damp(this.moodV, this.mood, 8, dt);
    const shut = this.pose === "sleep" ? 1 : Math.sin(clamp(this.blink) * PI);
    for (const e of this.eyes) {
      const { pupil, lid, s } = e.userData;
      pupil.rotation.set(this.look.y * 0.5, this.look.x * 0.55 + s * 0.14, 0);
      const open = -0.62 + this.moodV * 0.3;
      lid.rotation.set(open + shut * 1.45, 0, s * (0.12 + this.moodV * 0.4));
    }

    this.charge = damp(this.charge, this.chargeT, this.chargeT > this.charge ? 3.2 : 6, dt);
    this.uCharge.value = this.charge * 1.15;
    for (const c of Object.values(this.crests)) if (c.visible && c === this.crests.halo) c.rotation.z = Math.sin(t * 2) * 0.05;
  }

  fire(from, to, t, w = 1) {
    const len = from.distanceTo(to);
    this.beam.position.copy(from);
    this.beam.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), to.clone().sub(from).normalize());
    const f = 1 + Math.sin(t * 55) * 0.12;
    this.beamCore.scale.set(3.4 * f * w, len, 3.4 * f * w);
    this.beamSkin.scale.set((5.4 * w) / f, len, (5.4 * w) / f);
  }
}
