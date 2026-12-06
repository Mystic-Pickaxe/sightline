// The simulated world: a person, their phone and a building, with every
// error a real measurement has. All angles in degrees, lengths in metres.
'use strict';
const { load } = require('./harness');
const D2R = Math.PI / 180, R2D = 180 / Math.PI;

function rng(seed) {
  let a = seed >>> 0;
  const u = () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296 };
  const n = (m = 0, s = 1) => m + s * Math.sqrt(-2 * Math.log(u() + 1e-12)) * Math.cos(2 * Math.PI * u());
  return { u, n, range: (a, b) => a + (b - a) * u(), pick: xs => xs[Math.floor(u() * xs.length)] };
}

// default error sizes, picked from typical phone sensors and how people hold phones.
// every one of these can be changed per run to see what it does
const DEFAULTS = {
  sensorBias: 1.0,     // sd of the tilt sensor's own offset (deg)
  camAxis: 0.3,        // sd of how far the camera points off the back of the phone (deg)
  bumpShare: 0.5,      // share of phones used with no case, so they rock on the camera bump
  bump: [0.5, 1.5],    // tilt from the camera bump when the back is pressed on a wall (deg)
  wallLean: 0.5,       // sd of how far a wall leans (deg)
  noise: 0.03,         // sensor noise per reading (deg)
  tremor: 0.25, tremorTau: 250,   // fast hand shake: sd (deg), time scale (ms)
  sway: 0.12, swayTau: 1500,      // slow drift
  jolt: 0.8,           // the tap shakes the phone this much (deg), dies out in ~0.2 s
  aim: 0.08,           // how well you can put the dot on the target (deg)
  hErr: 0.05, hBias: -0.02,       // phone height vs the height typed in (m)
  pivot: [0.03, 0.15], // distance from the camera to what the phone turns around (m)
  reach: [0.25, 0.4],  // camera is this far in front of your feet (m)
  tapeErr: 0.01,       // relative error of a measuring tape
  tapeFrom: 'feet',    // where people tape a distance from: 'feet' or 'phone' (held out)
  paceErr: 0.05,       // relative error when the walked-back distance is paced
  calibrate: true,
  target: 'building',  // 'building' (6–40 m tall) or 'person' (1.45–1.9 m, 2–6 m away)
};

function makeTrial(seed, mode, o) {
  const r = rng(seed);
  const dev = {
    b: r.n(0, o.sensorBias), delta: r.n(0, o.camAxis),
    bump: r.u() < o.bumpShare ? r.range(...o.bump) : 0,
  };
  const eye = r.n(1.5, 0.08);
  const person = {
    camH: eye, hTyped: +(eye - o.hBias + r.n(0, o.hErr)).toFixed(2),
    pivot: r.range(...o.pivot), pivotDir: r.range(20, 70), // direction from the wrists up and forward to the camera
    reach: r.range(...o.reach),
  };
  let sc;
  if (mode === 'wall') {
    const low = r.range(0.8, 2.0), size = r.range(0.3, 1.2);
    sc = { mode, D: r.range(1.5, 5), low, H: size, knownD: r.u() < 0.5 };
  } else if (o.target === 'person') {
    sc = { mode, H: r.range(1.45, 1.9), D: r.range(2, 6), s: mode === 'pair' ? r.range(1, 3) : 0, taped: r.u() < 0.5 };
  } else {
    const H = r.range(6, 40);
    sc = { mode, H, D: H * r.range(0.6, 3), s: mode === 'pair' ? Math.round(H * r.range(0.5, 1.5)) : 0, taped: r.u() < 0.5 };
  }
  return { r, dev, person, sc, o };
}

// camera position and the phone tilt that puts the camera's centre on the target
function aimAt(t, xFeet, X, Z) {
  const { person: p, dev } = t;
  const pv = p.pivot, pd = p.pivotDir * D2R;
  // pivot sits fixed relative to the person; the camera swings around it
  const px = xFeet + p.reach - pv * Math.cos(pd), pz = p.camH - pv * Math.sin(pd);
  let phi = 0, cx = 0, cz = 0;
  for (let i = 0; i < 6; i++) {
    const a = phi * D2R;
    cx = px + pv * Math.cos(pd + a); cz = pz + pv * Math.sin(pd + a);
    phi = Math.atan2(Z - cz, X - cx) * R2D - dev.delta;
  }
  return { phi, cx, cz };
}

// an Ornstein-Uhlenbeck wobble sampled on the sensor's own clock
function wobble(r, sd, tau) {
  let x = r.n(0, sd), last = null;
  return t => {
    if (last != null) { const dt = t - last, k = Math.exp(-dt / tau); x = x * k + r.n(0, sd * Math.sqrt(1 - k * k)) }
    last = t; return x;
  };
}

async function shoot(env, t, bodyEl) {
  const { r, o, dev } = t, t0 = env.now;
  const shake = wobble(r, o.tremor, o.tremorTau), drift = wobble(r, o.sway, o.swayTau);
  const aimOff = r.n(0, o.aim), J = r.n(0, o.jolt), roll = r.n(0, 4);
  env.setReading(tt => ({ el: bodyEl + aimOff + shake(tt) + drift(tt) + J * Math.exp(-(tt - t0) / 120) + dev.b + r.n(0, o.noise), roll }));
  await env.run(env.$('#shoot').onclick());
}

async function calibrate(env, t) {
  const { r, o, dev } = t, w = r.n(0, o.wallLean);
  // older app: back on the wall, then screen on the wall. newer: back, back upside down, screen
  const recs = (env.src.includes('calRecord(2)') || env.src.includes('cal={e,v:3}')) ? [w + dev.bump, w - dev.bump, -w] : [w + dev.bump, -w];
  for (let i = 0; i < recs.length; i++) {
    const el = recs[i];
    const t0 = env.now, settle = i > 0 ? 2600 : 300;
    const shake = wobble(r, 0.03, 200);
    env.setReading(tt => (tt - t0 < settle ? { el: r.n(0, 20), roll: 0 } : { el: el + dev.b + shake(tt) + r.n(0, o.noise), roll: r.n(0, 0.5) }));
    await env.run(env.app.calRecord(i));
  }
  return !!env.app.cal;
}

// which angles a mode locks, read from the app being tested (old and new apps differ)
const MODE_KEYS = (env, mode) => { env.app.setMode(mode); return env.app.steps().map(s => s.k) };

async function trial(seed, mode, opts = {}) {
  const o = { ...DEFAULTS, ...opts };
  const t = makeTrial(seed, mode, o);
  const env = load({ patch: o.patch, html: o.html });
  const { app } = env, { sc, person } = t;
  env.setReading(() => ({ el: 0, roll: 0 }));
  await env.run(app.ensureSensors());
  let calOk = false;
  if (o.calibrate) calOk = await calibrate(env, t);
  app.setMode(mode);
  // The simulator starts inside an already-open camera session.
  if ('ready' in app.cam) app.cam.ready = true;
  const params = { h0: person.hTyped, d: NaN, s: NaN };
  const taped = () => (o.tapeFrom === 'phone' ? sc.D - person.reach : sc.D) * (1 + t.r.n(0, o.tapeErr));
  if (mode === 'dist' || (mode === 'wall' && sc.knownD)) params.d = taped();
  let sWalked = 0;
  if (mode === 'pair') { params.s = sc.s; sWalked = sc.s * (1 + t.r.n(0, sc.taped ? o.tapeErr : o.paceErr)) }
  // 'guided': the student stands where the app's own best-spot search says (paced, so ±10%)
  if (o.stand === 'guided' && mode !== 'pair') {
    const keys = mode === 'wall' ? (sc.knownD ? ['b1', 't1'] : ['dep', 'b1', 't1']) : MODE_KEYS(env, mode);
    const sig = Object.fromEntries(keys.map(k => [k, 0.3]));
    const b = app.bestDistance({ mode, h0: person.hTyped, H: sc.H, low: sc.low, d: sc.D, keys }, sig);
    if (b) {
      const D = b.d * (1 + t.r.n(0, 0.1)) + person.reach;
      sc.D = D;
      if (params.d > 0) params.d = taped();
    }
  }
  // newer app: the typed distance is from the toes, and the app takes off the arm's reach itself
  if (app.fromToes && o.tapeFrom === 'feet') app.fromToes(params);
  app.cam.params = params; app.cam.step = 0; app.cam.cap = {}; app.cam.runs = [];
  env.$('#sheet').hidden = true; env.$('#vf').hidden = false;

  const targets = { dep: [sc.D, 0], top: [sc.D, sc.H], a1: [sc.D, sc.H], a2: [sc.D, sc.H], b1: [sc.D, sc.low], t1: [sc.D, sc.low + sc.H] };
  const steps = app.steps();
  let tries = 0;
  for (let i = 0; i < steps.length; i++) {
    const k = steps[i].k;
    const xFeet = k === 'a2' ? -sWalked : 0;
    const [X, Z] = targets[k];
    // the building is D from the feet at the first spot
    const { phi } = aimAt(t, xFeet, X, Z);
    const before = app.cam.step;
    for (let attempt = 0; attempt < 4 && app.cam.step === before; attempt++) {
      tries++;
      env.advance(800 + t.r.u() * 1500);
      await shoot(env, t, phi);
    }
    if (app.cam.step === before) return { fail: 'lock', seed };
  }
  const sol = app.lastSol;
  if (!sol || !sol.ok) return { fail: sol ? sol.msg : 'nosol', seed };
  return { seed, mode, H: sol.H, err: sol.err, truth: sc.H, rel: (sol.H - sc.H) / sc.H, tries, calOk, sc, t, app, env };
}

module.exports = { trial, DEFAULTS, rng, aimAt };
