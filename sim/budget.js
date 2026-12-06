// Error budget: turn every error off, then switch each one back on alone.
// node sim/budget.js [trials] [key=value ...]
'use strict';
const { trial, DEFAULTS } = require('./world');
const args = process.argv.slice(2);
const N = +(args.find(a => /^\d+$/.test(a)) || 200);
const base = {};
for (const a of args) { const m = a.match(/^(\w+)=(.*)$/); if (m) base[m[1]] = (m[2].includes(':') ? m[2].split(':').map(Number) : isNaN(+m[2]) ? m[2] : +m[2]) }
const modes = (base.modes || 'base,dist,pair,wall').split(','); delete base.modes;
if (base.v) { base.patch = require('./variants')[base.v].patch; delete base.v }

const OFF = { sensorBias: 0, camAxis: 0, bumpShare: 0, wallLean: 0, noise: 0, tremor: 0, sway: 0, jolt: 0, aim: 0, hErr: 0, hBias: 0, pivot: [0, 0], reach: [0.3, 0.3], tapeErr: 0, paceErr: 0 };
const GROUPS = {
  'sensor offset (after calibration)': ['sensorBias', 'wallLean'],
  'camera bump on calibration': ['bumpShare', 'sensorBias'],
  'camera axis': ['camAxis'],
  'hand shake + tap jolt': ['tremor', 'sway', 'jolt', 'noise'],
  'aiming the dot': ['aim'],
  'phone height typed in': ['hErr', 'hBias'],
  'phone turns around wrist': ['pivot'],
  'camera in front of feet': ['reach'],
  'tape / pacing': ['tapeErr', 'paceErr'],
};
const q = (xs, p) => { const s = [...xs].sort((a, b) => a - b); return s[Math.min(s.length - 1, Math.floor(p * s.length))] };

(async () => {
  console.log(`median |error| with only that error switched on (${N} trials each)  ${JSON.stringify(base)}`);
  console.log('error source'.padEnd(36) + modes.map(m => m.padStart(9)).join(''));
  const rows = [['nothing (exact)', []], ...Object.entries(GROUPS), ['everything', Object.keys(OFF)]];
  for (const [name, keys] of rows) {
    const o = { ...base, ...OFF };
    for (const k of keys) o[k] = base[k] ?? DEFAULTS[k];
    let line = name.padEnd(36);
    for (const mode of modes) {
      const ae = [];
      for (let i = 0; i < N; i++) { const r = await trial(5000 + i, mode, o); if (!r.fail) ae.push(Math.abs(r.rel)) }
      line += ((100 * q(ae, 0.5)).toFixed(2) + '%').padStart(9);
    }
    console.log(line);
  }
})();
