// Same people, same phones, same buildings, two versions of the app.
// node sim/compare.js <variant> [trials] [key=value ...]
// variants live in sim/variants.js
'use strict';
const { trial } = require('./world');
const VARIANTS = require('./variants');
const args = process.argv.slice(2);
const name = args[0];
const N = +(args.find(a => /^\d+$/.test(a)) || 200);
const opts = {};
for (const a of args.slice(1)) { const m = a.match(/^(\w+)=(.*)$/); if (m) opts[m[1]] = m[2] === 'true' ? true : m[2] === 'false' ? false : (m[2].includes(':') ? m[2].split(':').map(Number) : isNaN(+m[2]) ? m[2] : +m[2]) }
const modes = (opts.modes || 'base,dist,pair,wall').split(','); delete opts.modes;
const q = (xs, p) => { const s = [...xs].sort((a, b) => a - b); return s[Math.min(s.length - 1, Math.floor(p * s.length))] };
const pct = x => ((100 * x).toFixed(2) + '%').padStart(8);

(async () => {
  const v = VARIANTS[name];
  if (!v) { console.log('variants:', Object.keys(VARIANTS).join(', ')); return }
  console.log(`${name}: ${v.about}\n${N} trials per mode ${JSON.stringify(opts)}`);
  console.log('mode    median now → new     90% now → new     within 5% now → new   ± covers now → new   new better / worse');
  for (const mode of modes) {
    const A = [], B = [];
    for (let i = 0; i < N; i++) {
      const a = await trial(9000 + i, mode, { ...opts, ...(v.before || {}) });
      const b = await trial(9000 + i, mode, { ...opts, ...v.opts, patch: v.patch });
      if (a.fail || b.fail) continue;
      A.push(a); B.push(b);
    }
    const ae = R => R.map(r => Math.abs(r.rel));
    const w5 = R => ae(R).filter(x => x < 0.05).length / R.length;
    const cov = R => R.filter(r => Math.abs(r.H - r.truth) <= r.err).length / R.length;
    let better = 0, worse = 0;
    for (let i = 0; i < A.length; i++) { const d = Math.abs(B[i].rel) - Math.abs(A[i].rel); if (d < -0.002) better++; else if (d > 0.002) worse++ }
    console.log(`${mode.padEnd(5)} ${pct(q(ae(A), .5))} →${pct(q(ae(B), .5))}  ${pct(q(ae(A), .9))} →${pct(q(ae(B), .9))}  ${pct(w5(A))} →${pct(w5(B))}   ${pct(cov(A))} →${pct(cov(B))}    ${better} / ${worse} of ${A.length}`);
  }
})();
