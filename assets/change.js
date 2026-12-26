/* One change, shown once, after a repaint. The new drawing is already in the page; a part starts it from where the old
   one stood and lets it go. Parts wait at the start until their own piece of the drawing is on screen, so a change
   further down the page is not over before the reader gets there. Works on the drawn DOM only: the source, exports and
   other hosts never see it, and every trace is cleared when a part ends. */
import {motionStill} from './motion.js';

const SEEN = .6, GLIMPSE = 600;   // a part only partly in view goes after a moment anyway: what is on screen must not stay out of date
const ease = k => k < .5 ? 4 * k ** 3 : 1 - (2 - 2 * k) ** 3 / 2;
/* how far along (0 to 1) a move is that begins at `from` and takes `ms` */
export const along = (t, from, ms) => ease(Math.min(1, Math.max(0, (t - from) / ms)));
export const mix = (a, b, k) => a + (b - a) * k;
export const blend = (a, b, k) => `color-mix(in srgb, ${b} ${(k * 100).toFixed(1)}%, ${a})`;
export const num = (el, name) => parseFloat(el.getAttribute(name));

/* the moves that make up one part; each remembers how to put the drawing back exactly as it was painted */
export function moves(){
  const steps = [], undo = [];
  const add = (step, back) => { steps.push(step); if(back) undo.push(back); };
  return {
    add,
    number(el, name, was, from, ms){
      const raw = el.getAttribute(name), now = parseFloat(raw);
      if(!Number.isFinite(was) || !Number.isFinite(now) || Math.abs(was - now) < .01) return;
      add(t => el.setAttribute(name, mix(was, now, along(t, from, ms))), () => el.setAttribute(name, raw));
    },
    colour(el, name, was, from, ms){
      const now = el.getAttribute(name);
      if(was && now && was !== now) add(t => el.style.setProperty(name, blend(was, now, along(t, from, ms))), () => el.style.removeProperty(name));
    },
    shift(el, dx, dy, from, ms){
      if(Math.abs(dx) < .5 && Math.abs(dy) < .5) return;
      const raw = el.getAttribute('transform');
      add(t => { const k = 1 - along(t, from, ms); el.setAttribute('transform', `translate(${dx * k} ${dy * k})` + (raw ? ' ' + raw : '')); },
        () => raw === null ? el.removeAttribute('transform') : el.setAttribute('transform', raw));
    },
    /* words that follow the move: `say(t)` gives them while it runs. Takes an element or a text node. */
    text(el, say){
      const now = el.textContent;
      add(t => { const words = say(t); if(el.textContent !== words) el.textContent = words; }, () => { el.textContent = now; });
    },
    /* `at`: the element that has to be on screen before it starts */
    part: (at, ms) => steps.length ? [{at, ms, frame: t => steps.forEach(step => step(t)), end: () => undo.forEach(back => back())}] : [],
  };
}

/* `host` is the pane the drawing sits in: a part scrolled out of it is not on screen either */
export function mountChange(host){
  let parts = [], raf = 0, stopWatching = null;
  /* how much of an element is on screen, against the most this pane could show of it */
  const seen = el => {
    const r = el.getBoundingClientRect(), pane = host.getBoundingClientRect();
    const tall = Math.min(r.bottom, pane.bottom, innerHeight) - Math.max(r.top, pane.top, 0);
    const wide = Math.min(r.right, pane.right, innerWidth) - Math.max(r.left, pane.left, 0);
    return tall <= 0 || wide <= 0 ? 0 : Math.min(tall / Math.min(r.height, pane.height, innerHeight), wide / Math.min(r.width, pane.width, innerWidth));
  };
  const next = () => { if(!raf) raf = requestAnimationFrame(tick); };
  function watch(){
    if(stopWatching) return;
    const off = new AbortController(), quiet = {signal: off.signal, passive: true, capture: true};
    addEventListener('scroll', next, quiet); addEventListener('resize', next, quiet);
    addEventListener('beforeprint', () => finish(), quiet);
    document.addEventListener('visibilitychange', () => { if(document.hidden) finish(); }, quiet);
    const box = new IntersectionObserver(next); box.observe(host);   // a pane behind a tab becomes visible without a scroll
    stopWatching = () => { off.abort(); box.disconnect(); stopWatching = null; };
  }
  function tick(now){
    raf = 0;
    parts = parts.filter(part => {
      if(!part.at.isConnected) return false;
      if(part.start === undefined){
        const share = seen(part.at);
        if(!share){ part.glimpsed = undefined; return true; }
        if(share < SEEN && now - (part.glimpsed ??= now) < GLIMPSE){ setTimeout(next, GLIMPSE); return true; }
        part.start = now;
      }
      const t = now - part.start;
      if(t >= part.ms){ part.end(); return false; }
      part.frame(t);
      return true;
    });
    if(parts.some(part => part.start !== undefined)) next();
    else if(!parts.length) stopWatching?.();
  }
  /* end now: all of it, or (settle) only what is already moving, so a finger that starts a scroll does not cost the reader the rest */
  function finish(only = () => true){
    parts = parts.filter(part => { if(!only(part)) return true; part.end(); return false; });
    if(!parts.length){ cancelAnimationFrame(raf); raf = 0; stopWatching?.(); }
  }
  return {
    finish: () => finish(),
    settle: () => finish(part => part.start !== undefined),
    /* parts of an earlier change are dropped, not ended: what they drew has been replaced, and the new parts carry on from it */
    play(list){
      cancelAnimationFrame(raf); raf = 0; parts = [];
      if(motionStill() || !list.length){ for(const part of list) part.end(); stopWatching?.(); return; }
      parts = list;
      for(const part of parts) part.frame(0);
      watch(); next();
    },
  };
}
