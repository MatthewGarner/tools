import {evaluate} from './engine.js';
import {summary} from './scenario.js';

self.onmessage=({data:model})=>{
  try{ self.postMessage(summary(model,evaluate(model))); }
  catch(e){ self.postMessage({error:e.message}); }
};
