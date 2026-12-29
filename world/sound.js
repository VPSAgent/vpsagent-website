// Every noise is synthesised, so there is nothing to download. Off until the visitor turns it on.
let ctx, out, on = false;

export function setSound(v) {
  on = v;
  if (on && !ctx) {
    ctx = new AudioContext();
    const limit = ctx.createDynamicsCompressor();
    out = ctx.createGain();
    out.gain.value = 0.5;
    out.connect(limit).connect(ctx.destination);
  }
  if (ctx) on ? ctx.resume() : ctx.suspend();
}

function env(peak, attack, length) {
  const g = ctx.createGain(), t = ctx.currentTime;
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(peak, t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + length);
  g.connect(out);
  return g;
}
function osc(type, from, to, len, dest, curve = "exponentialRampToValueAtTime") {
  const o = ctx.createOscillator(), t = ctx.currentTime;
  o.type = type;
  o.frequency.setValueAtTime(from, t);
  o.frequency[curve](to, t + len);
  o.connect(dest);
  o.start(t);
  o.stop(t + len);
  return o;
}
function noise(len, dest) {
  const b = ctx.createBuffer(1, ctx.sampleRate * len, ctx.sampleRate), d = b.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  const s = ctx.createBufferSource();
  s.buffer = b;
  s.connect(dest);
  s.start();
}
function filter(type, from, to, len, dest) {
  const f = ctx.createBiquadFilter(), t = ctx.currentTime;
  f.type = type;
  f.Q.value = 2;
  f.frequency.setValueAtTime(from, t);
  f.frequency.exponentialRampToValueAtTime(to, t + len);
  f.connect(dest);
  return f;
}

const SOUNDS = {
  stomp() {
    osc("sine", 120, 28, 0.6, env(1, 0.005, 0.65));
    noise(0.35, filter("lowpass", 900, 90, 0.35, env(0.5, 0.004, 0.35)));
  },
  roar() {
    const g = env(0.6, 0.12, 2), f = filter("lowpass", 500, 1500, 0.7, g);
    const lfo = ctx.createOscillator(), depth = ctx.createGain();
    lfo.frequency.value = 31;
    depth.gain.value = 24;
    lfo.connect(depth);
    for (const d of [1, 1.51, 2.02]) {
      const o = osc("sawtooth", 95 * d, 52 * d, 2, f);
      depth.connect(o.frequency);
    }
    lfo.start();
    lfo.stop(ctx.currentTime + 2);
    noise(1.6, filter("bandpass", 1400, 400, 1.6, env(0.35, 0.15, 1.6)));
  },
  pop() { osc("sine", 300, 900, 0.09, env(0.5, 0.005, 0.12)); },
  splash() { noise(0.8, filter("bandpass", 2600, 500, 0.8, env(0.5, 0.02, 0.8))); },
  click() { osc("square", 180, 70, 0.05, env(0.25, 0.002, 0.07)); },
};
export const play = (name) => on && ctx && SOUNDS[name]();
