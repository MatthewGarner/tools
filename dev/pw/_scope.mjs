import {readFileSync} from 'node:fs';
import {FILTER_TOOLS, toolId} from '../test-plan.mjs';
import {report} from './_harness.mjs';

// A full run keeps its original assertion floor. A run limited to some tools must
// also reach each requested tool's own floor (dev/pw/tool-floors.json). Unscoped
// metadata checks cannot supply that evidence.
//
// CI splits a long suite into parts, each with its own tools. Exactly one part
// passes `shared`, so the checks that belong to no tool still run once.
export function createScope(supported, requested = null, {shared = false, floors = {}} = {}){
  const expected = requested ? requested.filter(t => supported.includes(t)) : supported;
  if(requested && !expected.length) throw new Error('Selection has no supported browser tools');
  let active = [], since = process.uptime(), sharedChecks = 0;
  const counts = Object.fromEntries(expected.map(t => [t, 0]));
  const seconds = {shared: 0};
  // Charge the time since the last switch to whichever tools were being driven.
  const charge = () => {
    const now = process.uptime(), owners = active.length ? active : ['shared'];
    for(const id of owners) seconds[id] = (seconds[id] ?? 0) + (now - since) / owners.length;
    since = now;
  };
  return {
    focused: requested !== null && !shared,
    wants(...names){
      const ids = names.map(toolId);
      for(const id of ids) if(!supported.includes(id)) throw new Error('Scope lacks ownership: ' + id);
      charge();
      active = ids.filter(id => !requested || requested.includes(id));
      return active.length > 0;
    },
    unscoped(){ charge(); active = []; },
    checked(){ if(!active.length) sharedChecks++; for(const id of active) counts[id]++; },
    counts,
    validate(){
      const missing = expected.filter(t => !counts[t]);
      if(missing.length) throw new Error('No browser assertions exercised: ' + missing.join(', '));
      const short = expected.filter(t => counts[t] < (floors[t] ?? 0));
      if(shared && sharedChecks < (floors.shared ?? 0)) throw new Error('Too few browser assertions: shared ran ' + sharedChecks + ', floor ' + floors.shared);
      if(short.length) throw new Error('Too few browser assertions: ' +
        short.map(t => `${t} ran ${counts[t]}, floor ${floors[t]}`).join('; '));
    },
    report(name, results){
      charge();
      this.validate();
      console.log('Tool assertion counts: ' + JSON.stringify({...counts, shared: sharedChecks}));
      console.log('Tool seconds: ' + JSON.stringify(Object.fromEntries(
        Object.entries(seconds).map(([t, s]) => [t, Math.round(s * 10) / 10]))));
      report(name, {...results, min: requested ? expected.length : results.min});
    },
  };
}
const FLOORS = JSON.parse(readFileSync(new URL('./tool-floors.json', import.meta.url), 'utf8'));
export function scopeFor(suite){
  const requested = process.env.TEST_TOOLS ? JSON.parse(process.env.TEST_TOOLS).map(toolId) : null;
  return createScope(FILTER_TOOLS[suite], requested,
    {shared: process.env.TEST_SHARED === '1', floors: FLOORS[suite]});
}
