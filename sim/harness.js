// Loads the real <script> from index.html into Node with a fake browser,
// a virtual clock and a simulated tilt sensor, so whole measurements can be
// run thousands of times without a phone.
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const scriptOf = file => [...fs.readFileSync(file, 'utf8').matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]).join('\n');
const cache = {};
const MAIN = path.join(__dirname, '..', 'index.html');

function makeEl() {
  const el = {
    value: '', textContent: '', innerHTML: '', hidden: false, disabled: false,
    style: { setProperty() {} }, dataset: {},
    classList: { add() {}, remove() {}, toggle() {}, contains() { return false } },
    setAttribute() {}, removeAttribute() {}, addEventListener() {},
    insertAdjacentHTML() {}, remove() {}, focus() {}, appendChild() {}, closest() { return null }, getBoundingClientRect() { return { left: 0, top: 0, width: 0, height: 0 } }, play() { return Promise.resolve() },
  };
  el.querySelector = () => makeEl();
  return el;
}

// a fresh copy of the app, with its own clock and sensor
function load(opts = {}) {
  let now = 0;
  const timers = [];
  let seq = 0;
  const listeners = {};
  const els = {};
  const ls = {};
  const ctx = {
    console, Math, JSON, Promise, Date, Object, Array, Number, String, Set, Map, Infinity, NaN, isFinite, parseFloat,
    setTimeout: (fn, ms) => { timers.push({ t: now + (ms || 0), fn, id: ++seq }); return seq },
    clearTimeout: id => { const i = timers.findIndex(x => x.id === id); if (i >= 0) timers.splice(i, 1) },
    requestAnimationFrame: () => 0, cancelAnimationFrame() {}, setInterval: () => 0, clearInterval() {},
    performance: { now: () => now },
    sessionStorage: { getItem: () => null, setItem() {} },
    localStorage: { getItem: k => (k in ls ? ls[k] : null), setItem: (k, v) => { ls[k] = String(v) } },
    navigator: { userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) Safari', platform: 'iPhone', maxTouchPoints: 5, vibrate() {} },
    location: { href: 'https://example.test/', hash: '' },
    history: { replaceState() {} },
    matchMedia: () => ({ matches: false, addEventListener() {} }),
    isSecureContext: true,
    ondeviceorientation: null,
    addEventListener: (ev, fn) => { (listeners[ev] = listeners[ev] || []).push(fn) },
    removeEventListener: (ev, fn) => { listeners[ev] = (listeners[ev] || []).filter(f => f !== fn) },
    document: {
      querySelector: s => (els[s] = els[s] || makeEl()),
      querySelectorAll: () => [],
      addEventListener() {}, createElement: () => makeEl(),
      documentElement: makeEl(),
      body: makeEl(),
    },
    QRCode: function () {},
    scrollTo() {},
  };
  ctx.window = ctx;
  vm.createContext(ctx);
  // opts.patch: [[find, replace], ...] to try a change to the app without editing it
  // opts.html: run another copy of the app (e.g. the version before a change)
  const file = opts.html || MAIN;
  let src = cache[file] = cache[file] || scriptOf(file);
  for (const [a, b] of opts.patch || []) { if (!src.includes(a)) throw new Error('patch not found: ' + a); src = src.replace(a, b) }
  vm.runInContext(src + `
;globalThis.__app={solve,S,cam,liveGuide,bestSpot,keptRuns,runStats,trimmedMean,onOri,steps,setMode,ensureSensors,calRecord,finish,bestDistance,fit,camSolve,fromToes:typeof fromToes==="function"?fromToes:undefined,
  get lastSol(){return lastSol},get cal(){return cal},set cal(v){cal=v},get attached(){return attached}};`, ctx);
  const app = ctx.__app;

  // the simulated phone: a function of time that gives the angle the sensor reads
  let reading = () => null;
  let lastEmit = 0;
  const HZ = opts.hz || 60;
  function emitUntil(t) {
    while (lastEmit + 1000 / HZ <= t) {
      lastEmit += 1000 / HZ;
      now = lastEmit;
      const r = reading(now);
      if (r == null) continue;
      // turn "camera elevation + roll" into the beta/gamma a real phone sends
      const g = r.roll * Math.PI / 180, el = r.el * Math.PI / 180;
      const b = Math.acos(Math.max(-1, Math.min(1, -Math.sin(el) / Math.cos(g)))) * 180 / Math.PI;
      for (const fn of listeners.deviceorientation || []) fn({ beta: b, gamma: r.roll });
    }
    now = t;
  }
  // run the virtual clock until a promise settles
  async function run(p) {
    let done = false, val, err;
    p.then(v => { done = true; val = v }, e => { done = true; err = e });
    for (let guard = 0; guard < 1e6; guard++) {
      await new Promise(r => setImmediate(r));
      if (done) break;
      if (!timers.length) { await new Promise(r => setImmediate(r)); if (done) break; throw new Error('stuck: no timers') }
      timers.sort((a, b) => a.t - b.t || a.id - b.id);
      const tm = timers.shift();
      emitUntil(tm.t);
      tm.fn();
    }
    if (err) throw err;
    return val;
  }
  return {
    app, ctx, els, src,
    $: s => ctx.document.querySelector(s),
    get now() { return now },
    setReading(fn) { reading = fn },
    run,
    advance: ms => emitUntil(now + ms),
  };
}

module.exports = { load };
