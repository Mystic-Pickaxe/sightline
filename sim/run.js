// node sim/run.js [trials] [key=value ...]
// e.g. node sim/run.js 400 calibrate=false sensorBias=0
'use strict';
const { trial } = require('./world');

const args = process.argv.slice(2);
const N = +(args.find(a => /^\d+$/.test(a)) || 300);
const opts = {};
for (const a of args) { const m = a.match(/^(\w+)=(.*)$/); if (m) opts[m[1]] = m[2] === 'true' ? true : m[2] === 'false' ? false : (m[2].includes(':') ? m[2].split(':').map(Number) : isNaN(+m[2]) ? m[2] : +m[2]) }
const modes = (opts.modes ? String(opts.modes) : 'base,dist,pair,wall').split(',');
delete opts.modes;

const q = (xs, p) => { const s = [...xs].sort((a, b) => a - b); return s[Math.min(s.length - 1, Math.floor(p * s.length))] };

(async () => {
  console.log(`trials per mode: ${N}  options: ${JSON.stringify(opts)}`);
  console.log('mode   ok   median|err|  90%|err|  within 2%  within 5%  ± covers truth  mean err (bias)');
  for (const mode of modes) {
    const res = [], fails = {};
    for (let i = 0; i < N; i++) {
      const r = await trial(1000 + i, mode, opts);
      if (r.fail) { fails[r.fail] = (fails[r.fail] || 0) + 1; continue }
      res.push(r);
    }
    const ae = res.map(r => Math.abs(r.rel));
    const pct = x => (100 * x).toFixed(1).padStart(5) + '%';
    const cover = res.filter(r => Math.abs(r.H - r.truth) <= r.err).length / res.length;
    const bias = res.reduce((s, r) => s + r.rel, 0) / res.length;
    console.log(`${mode.padEnd(5)} ${String(res.length).padStart(4)}   ${pct(q(ae, .5))}      ${pct(q(ae, .9))}   ${pct(ae.filter(x => x < .02).length / ae.length)}     ${pct(ae.filter(x => x < .05).length / ae.length)}       ${pct(cover)}        ${(bias >= 0 ? '+' : '') + (100 * bias).toFixed(2)}%`);
    if (Object.keys(fails).length) console.log('       failed:', JSON.stringify(fails));
  }
})();
