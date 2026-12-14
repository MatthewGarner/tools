import {createSimSequencer} from '../assets/sim-sequencer.js';
import {wipSweep, kneeWip, leverTriage} from './engine.js';

/* A sweep tests every limit, so changing the selected WIP only affects
   triage. A null backlog means the triage panel isn't being requested. */
export function analyse({p, backlog, sweep = wipSweep(p)}){
  const knee = kneeWip(sweep);
  const triage = backlog === null ? null : leverTriage(p, {initialBacklog: backlog, knee});
  return {sweep, knee, triage};
}

export function createAnalysis({spawn, refresh}){
  let previous, wantedSweep, requestedSweep, failed;
  const sequencer = createSimSequencer({
    spawn, runSync: analyse,
    onResult(key, result){
      // A move within the same sweep can still use its curve. Only an exact
      // match for the full key below can ever return the triage figures.
      if(requestedSweep === wantedSweep) previous = {key, sweepKey: requestedSweep, result};
      refresh();
    },
    onError(key){ failed = key; refresh(); },
  });

  return function read(p, backlog, inline = false){
    const sweepKey = JSON.stringify({...p, wipLimit: 0});
    const key = JSON.stringify([p, backlog]);
    wantedSweep = sweepKey;
    if(key !== failed) failed = null;
    const known = previous?.result;
    if(previous?.key === key) return known;
    const sweep = previous?.sweepKey === sweepKey ? known.sweep : undefined;
    if(sweep && backlog === null) return {sweep, knee: known.knee};

    const payload = {p, backlog, sweep};
    if(inline){
      sequencer.cancel();
      failed = null;
      previous = {key, sweepKey, result: analyse(payload)};
      refresh();
      return previous.result;
    }
    // Coalesce dragging to the latest inputs behind a single running job.
    // Replacing the worker at slider frequency can starve it of CPU entirely.
    if(!failed && !sequencer.inFlight()){
      requestedSweep = sweepKey;
      sequencer.request(key, payload);
    }
    if(previous?.key === key) return previous.result; // synchronous fallback
    return {sweep, knee: sweep && known.knee, failed: !!failed};
  };
}
