// Bit-identity fingerprint for the Energy engines (Merit order's day, Frequency).
// Run against two checkouts and diff:  node dev/engine-audit/fingerprint.mjs <repo-root>
// Hashes full-precision JSON of every figure over a wide sweep.
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';

const root = resolve(process.argv[2] || '.');
const load = rel => import(pathToFileURL(resolve(root, rel)).href);
const sha = v => createHash('sha256').update(JSON.stringify(v)).digest('hex').slice(0, 16);
const out = {};

{ // Merit order: every starting day, and the grid's batteries swept 0..60 GW for each
  const {runDay, SCENES} = await load('energy/merit-order/day.js');
  const figs = [];
  for(const sc of SCENES) for(let fleet = 0; fleet <= 60; fleet += 5){
    const d = runDay({...sc.p, fleet});
    figs.push([sc.key, fleet, d.prices, d.charge, d.discharge, d.you.earn, d.you.buy, d.you.sell]);
  }
  out['merit-order figures'] = sha(figs);
}

{ // Frequency: full traces over a control grid
  const {simulate, verdict} = await load('energy/frequency/engine.js');
  const {paramsFromControls} = await load('energy/frequency/state.js');
  const figs = [], texts = [];
  for(const inertia of [40, 90, 150, 300]) for(const trip of [0.2, 0.9, 1.8]) for(const gfm of [0, 20, 40]) for(const dc of [0, 1.5, 4.5]){
    const p = paramsFromControls({inertia, trip, dr: 0.5, dm: 0.5, dc, gfm}), r = simulate(p);
    figs.push([inertia, trip, gfm, dc, r.f, r.t, r.nadir, r.rocof, r.settle, r.shedTotal, r.shed]);
    texts.push(verdict(r, p));
  }
  out['frequency figures'] = sha(figs);
  out['frequency verdict text'] = sha(texts);
}

for(const [k, v] of Object.entries(out)) console.log(v, k);
