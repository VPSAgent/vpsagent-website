// The "printed poster" look: every solid surface is lit once, then broken into
// flat colour + halftone dots. A second render target carries normals, a colour id
// and depth, which the final pass turns into ink outlines.
import * as THREE from "../vendor/three.js";

export const shared = {
  uShade: { value: new THREE.Color(0x5a2a8a) }, // multiplied into shadows
  uCell: { value: 7 },
  uTime: { value: 0 },
  uInk: { value: new THREE.Color(0x1d0b2e) },
};

const HEAD = /* glsl */ `
layout(location = 1) out highp vec4 gInk;
uniform vec3 uShade; uniform float uCell, uTime, uId, uGlow, uGloss, uHatch;
`;

const TONE = /* glsl */ `
float L = reflectedLight.directDiffuse.r;
vec2 cellUv = mat2(.7071, -.7071, .7071, .7071) * gl_FragCoord.xy / uCell;
float dotR = smoothstep(.62, .1, L) * .8 * uHatch;
float inkDot = smoothstep(dotR + .09, dotR - .09, length(fract(cellUv) - .5));
vec3 flatCol = diffuseColor.rgb;
vec3 printed = mix(flatCol, flatCol * uShade, inkDot * step(.001, dotR));
#if NUM_DIR_LIGHTS > 0
vec3 halfV = normalize(directionalLights[0].direction + normalize(vViewPosition));
printed = mix(printed, vec3(1.), uGloss * smoothstep(.972, .978, dot(normal, halfV)) * step(.3, L));
#endif
vec3 outgoingInk = mix(printed, flatCol, clamp(glowAmt, 0., 1.));
gl_FragColor = vec4(outgoingInk, 1.);
gInk = vec4(normal.xy * .5 + .5, uId + dot(diffuseColor.rgb, vec3(.9, 1.7, .6)), 1. / vViewPosition.z);
`;

let nextId = 0.07;

/** Solid printed material. `extra` can add GLSL: {pars, color, vertPars, vert, uniforms, key}. */
export function ink(opts = {}, extra = {}) {
  const { glow = 0, gloss = 0, hatch = 1, ...rest } = opts;
  const m = new THREE.MeshLambertMaterial(rest);
  nextId = (nextId + 0.381) % 1;
  m.userData.u = {
    uId: { value: nextId },
    uGlow: { value: glow },
    uGloss: { value: gloss },
    uHatch: { value: hatch },
    ...extra.uniforms,
  };
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, shared, m.userData.u);
    s.fragmentShader =
      HEAD +
      (extra.pars || "") +
      s.fragmentShader
        .replace("#include <color_fragment>", `#include <color_fragment>\nfloat glowAmt = uGlow;\n${extra.color || ""}`)
        .replace("#include <lights_lambert_fragment>", "#include <lights_lambert_fragment>\nmaterial.diffuseColor = vec3(1.);")
        .replace("#include <opaque_fragment>", TONE);
    if (extra.vertPars) s.vertexShader = extra.vertPars + s.vertexShader;
    if (extra.vert) s.vertexShader = s.vertexShader.replace("#include <begin_vertex>", `#include <begin_vertex>\n${extra.vert}`);
  };
  m.customProgramCacheKey = () => "ink" + (extra.key || "");
  return m;
}

export const flat = (color, extra) => ink({ color, glow: 1 }, extra);

/** See-through material (domes, fences). Leaves the ink buffer alone. */
export function clear(fragment, uniforms = {}, opts = {}) {
  return new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3,
    transparent: true,
    depthWrite: false,
    side: opts.side ?? THREE.FrontSide,
    uniforms: { ...shared, ...uniforms },
    vertexShader: /* glsl */ `
      out vec3 vN; out vec3 vV; out vec3 vP; out vec2 vUv;
      void main() {
        vec4 mv = modelViewMatrix * vec4(position, 1.);
        vN = normalMatrix * normal; vV = -mv.xyz; vP = position; vUv = uv;
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */ `
      layout(location = 0) out highp vec4 oCol;
      layout(location = 1) out highp vec4 gInk;
      in vec3 vN; in vec3 vV; in vec3 vP; in vec2 vUv;
      uniform float uTime, uCell; uniform vec3 uInk;
      ${Object.entries(uniforms)
        .map(([k, u]) => `uniform ${u.value?.isColor ? "vec3" : "float"} ${k};`)
        .join("\n")}
      void main() { gInk = vec4(0.); ${fragment} }`,
  });
}

export class Printer {
  constructor(renderer) {
    this.renderer = renderer;
    this.rt = new THREE.WebGLRenderTarget(4, 4, { count: 2, samples: devicePixelRatio >= 1.5 ? 2 : 4, type: THREE.UnsignedByteType });
    this.rt.textures[1].type = THREE.HalfFloatType;
    this.rt.textures[1].minFilter = this.rt.textures[1].magFilter = THREE.LinearFilter;
    this.mat = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3,
      depthTest: false,
      depthWrite: false,
      transparent: true,
      blending: THREE.NoBlending,
      uniforms: {
        tCol: { value: this.rt.textures[0] },
        tInk: { value: this.rt.textures[1] },
        uPx: { value: new THREE.Vector2() },
        uW: { value: 1 },
        uInk: shared.uInk,
        uFlash: { value: 0 },
      },
      vertexShader: `out vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }`,
      fragmentShader: /* glsl */ `
        out highp vec4 oCol; in vec2 vUv;
        uniform sampler2D tCol, tInk; uniform vec2 uPx; uniform float uW, uFlash; uniform vec3 uInk;
        float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
        float edge(vec2 uv, float w) {
          vec4 c = texture(tInk, uv);
          vec4 l = texture(tInk, uv - vec2(w, 0.) * uPx), r = texture(tInk, uv + vec2(w, 0.) * uPx);
          vec4 d = texture(tInk, uv - vec2(0., w) * uPx), u = texture(tInk, uv + vec2(0., w) * uPx);
          float z = max(c.a, max(max(l.a, r.a), max(d.a, u.a)));
          float dz = (abs(l.a + r.a - 2. * c.a) + abs(d.a + u.a - 2. * c.a)) / max(z, 1e-4);
          float dn = length(l.xy - r.xy) + length(d.xy - u.xy);
          float di = smoothstep(.02, .07, abs(l.z - r.z)) + smoothstep(.02, .07, abs(d.z - u.z));
          return clamp(smoothstep(.05, .1, dz) + smoothstep(.5, .75, dn * mix(.45, 1., smoothstep(.008, .03, z))) + di, 0., 1.);
        }
        void main() {
          // Lines get finer with distance, like a pen on a poster.
          float near = texture(tInk, vUv).a;
          float w = uW * mix(.55, 1.15, smoothstep(.01, .05, near));
          float e = (edge(vUv, w) * 2. + edge(vUv + uPx * vec2(.5, .5), w) + edge(vUv - uPx * vec2(.5, .5), w)) / 4.;
          vec4 c = texture(tCol, vUv);
          c.r = mix(c.r, texture(tCol, vUv + uPx * vec2(1.4, .7)).r, .7 * c.a); // plates slightly out of register
          float a = max(c.a, e);
          vec3 col = mix(c.rgb, uInk, e);
          col += (hash(floor(gl_FragCoord.xy / 1.5)) - .5) * .05 * a;
          col = mix(col, vec3(1.) * a, uFlash * a);
          oCol = vec4(clamp(col, 0., 1.) , a);
        }`,
    });
    this.scene = new THREE.Scene();
    const tri = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.mat);
    tri.frustumCulled = false;
    this.scene.add(tri);
    this.cam = new THREE.Camera();
  }
  resize(w, h, dpr) {
    const W = Math.round(w * dpr), H = Math.round(h * dpr);
    this.rt.setSize(W, H);
    this.mat.uniforms.uPx.value.set(1 / W, 1 / H);
    this.mat.uniforms.uW.value = Math.max(1, 1.15 * dpr);
    shared.uCell.value = Math.max(4.5, Math.min(7, w / 190)) * dpr;
  }
  render(scene, camera) {
    this.renderer.setRenderTarget(this.rt);
    this.renderer.clear();
    this.renderer.render(scene, camera);
    this.renderer.setRenderTarget(null);
    this.renderer.render(this.scene, this.cam);
  }
}

// ---- small modelling kit: merge coloured primitives into one geometry ----
const tmpM = new THREE.Matrix4(), tmpQ = new THREE.Quaternion(), tmpE = new THREE.Euler();

/** at(geo, color, [x,y,z], [rx,ry,rz], scale) -> a part for merge() */
export function at(geo, color, p = [0, 0, 0], r = [0, 0, 0], s = 1) {
  const g = geo.index ? geo.toNonIndexed() : geo.clone();
  const sc = Array.isArray(s) ? s : [s, s, s];
  tmpM.compose(new THREE.Vector3(...p), tmpQ.setFromEuler(tmpE.set(...r)), new THREE.Vector3(...sc));
  g.applyMatrix4(tmpM);
  const c = new THREE.Color(color);
  const n = g.attributes.position.count;
  const col = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) col.set([c.r, c.g, c.b], i * 3);
  g.setAttribute("color", new THREE.BufferAttribute(col, 3));
  return g;
}

export function merge(parts) {
  const out = new THREE.BufferGeometry();
  for (const [name, size] of [["position", 3], ["normal", 3], ["color", 3]]) {
    const total = parts.reduce((n, g) => n + g.attributes[name].array.length, 0);
    const arr = new Float32Array(total);
    let o = 0;
    for (const g of parts) {
      arr.set(g.attributes[name].array, o);
      o += g.attributes[name].array.length;
    }
    out.setAttribute(name, new THREE.BufferAttribute(arr, size));
  }
  return out;
}

const paint = ink({ vertexColors: true });
const paintGloss = ink({ vertexColors: true, gloss: 1 });
export function model(parts, { gloss = false, shadow = true } = {}) {
  const m = new THREE.Mesh(merge(parts), gloss ? paintGloss : paint);
  m.castShadow = m.receiveShadow = shadow;
  return m;
}

export const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
export const cyl = (a, b, h, n = 20, open = false) => new THREE.CylinderGeometry(a, b, h, n, 1, open);
export const ball = (r, w = 20, h = 14) => new THREE.SphereGeometry(r, w, h);
export const cone = (r, h, n = 12) => new THREE.ConeGeometry(r, h, n);
export const ring = (r, t, a = 40, b = 8) => new THREE.TorusGeometry(r, t, b, a);

export const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const smooth = (a, b, x) => {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
