import {analyse} from './analysis.js';

self.onmessage = ({data: {payload, reqId}}) => {
  try{ self.postMessage({reqId, result: analyse(payload)}); }
  catch(error){ self.postMessage({reqId, error: String(error)}); }
};
