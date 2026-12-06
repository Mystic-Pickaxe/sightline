// Changes to try against the current app. `patch` edits the app's script
// text before it runs; `opts` changes the simulated world for the new version.
'use strict';
const SPOT_OLD = `    const r=solve(sol.mode,{h0:h,d:sol.mode==='base'||(sol.mode==='wall'&&sol.keys[0]==='dep')?NaN:d,ang,sig:sg});
    return r.ok?r.err:Infinity;`;
const spotNew = sp => `    const r=solve(sol.mode,{h0:h,d:sol.mode==='base'||(sol.mode==='wall'&&sol.keys[0]==='dep')?NaN:d,ang,sig:sg});
    return r.ok?Math.hypot(r.err,${sp}*Math.hypot(1,sol.H/d)):Infinity;`;
// the app before this round of changes (set SIM_BASELINE to its path)
const BASELINE = process.env.SIM_BASELINE;
module.exports = {
  release: { about: 'new app (and people tape from the phone, as the new label asks) vs old app (people tape from their feet)', before: { html: BASELINE, tapeFrom: 'feet' }, opts: { tapeFrom: 'phone' } },
  releaseSameTape: { about: 'new app vs old app, people tape from their feet both times (code changes only)', before: { html: BASELINE }, opts: {} },
  spot2: { about: 'best-spot search counts the phone moving ~2 cm as you tilt it', patch: [[SPOT_OLD, spotNew(0.02)]], opts: {} },
  spot3: { about: 'best-spot search counts the phone moving ~3 cm as you tilt it', patch: [[SPOT_OLD, spotNew(0.03)]], opts: {} },
  lock1600: { about: 'average the steadiest 1.6 s instead of 1.2 s', patch: [['const LOCK_MS=1200', 'const LOCK_MS=1600']] },
  lock2000: { about: 'average the steadiest 2 s instead of 1.2 s', patch: [['const LOCK_MS=1200', 'const LOCK_MS=2000'], ['performance.now()-t0<5000', 'performance.now()-t0<6000']] },
};
