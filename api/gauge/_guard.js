/* First check on every relay request. It runs in this server instance's memory, so a
   refused request never reaches the database or counts against its allowance. Each
   instance counts separately: this blunts a flood from one address, and the stored
   per-minute cap in _lib.js still governs writes across instances.
   Limits are per address, and a whole office can share one. A console polls about 15
   times a minute, and each participant reads a few times. */
import {clientIp} from './_lib.js';
import {sendJson} from './_response.js';

export const LIMITS = {read: 300, write: 60, control: 30};
const WINDOW_MS = 60000, MAX_KEYS = 20000;

export function createGuard(now = Date.now){
  let windowStart = now(), counts = new Map();
  return (kind, ip) => {
    const t = now();
    if(t - windowStart >= WINDOW_MS || counts.size >= MAX_KEYS){ windowStart = t; counts = new Map(); }
    const key = kind + ':' + ip, n = (counts.get(key) || 0) + 1;
    counts.set(key, n);
    return n > LIMITS[kind];
  };
}

const over = createGuard();
/* Sends the refusal itself; the handler only has to stop. */
export function refused(req, res, kind){
  if(!over(kind, clientIp(req))) return false;
  res.setHeader('Retry-After', '60');
  sendJson(res, 429, {error: 'rate limited — try again shortly'});
  return true;
}
