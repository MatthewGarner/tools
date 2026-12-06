/* Off-main-thread planning for Rank in pounds and weeks: a thin shell round the untouched, seeded planUnits, so the answer is the
   one the page computes inline when there is no worker. A table the engine cannot plan answers {error, reqId} instead of throwing:
   a model error is not a worker failure and must not disable the worker. */
import {planUnits} from './units.js';
self.onmessage = ({data: {payload, reqId}}) => {
  try{ self.postMessage({result: planUnits(payload), reqId}); }
  catch(e){ self.postMessage({error: String((e && e.message) || e), reqId}); }
};
