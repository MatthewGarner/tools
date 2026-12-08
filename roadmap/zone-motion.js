/* Spotlight on a phone: the one moment of motion. A group's rule that turns live is drawn from top to bottom (Web Animations on the
   real line), over a dashed copy of itself so the rule is never absent. DOM only: the SVG string is never touched, and once the draw
   ends (or is cancelled, or the safety timer runs) the DOM is exactly the painted SVG again. */
import {motionStill} from '../assets/motion.js';

const DRAW_MS = 240, SAFETY_MS = 700;
const EASE = 'cubic-bezier(.4,.1,.2,1)';   // the same curve and duration as .mo-draw in assets/motion.css
const keyOf = rule => rule.dataset.zone + '#' + rule.dataset.zoneH;
let watcher = null;

/* read before a paint: did the old picture have zone rules, and which of them were live */
export function zoneSnapshot(container){
  const rules = [...container.querySelectorAll('[data-zone-rule]')];
  return {had: rules.length > 0, live: new Set(rules.filter(r => r.dataset.zoneRule === 'live').map(keyOf))};
}

/* call after the paint. Draws only the rules that are live now and were not before, and only when the old picture was also
   phone Spotlight with groups (no draw on first load, a view switch, a theme change or a resize). */
export function drawLiveRules(container, before){
  if(watcher){ watcher.disconnect(); watcher = null; }
  if(motionStill() || !before || !before.had) return;
  const fresh = [...container.querySelectorAll('[data-zone-rule="live"]')].filter(r => !before.live.has(keyOf(r)));
  const runs = fresh.map(prepare).filter(Boolean);
  if(!runs.length) return;
  /* a rule already on screen draws at once, in the frame the new picture appears; the observer is only for the ones below the fold */
  const edge = innerHeight * .88, waiting = [];
  for(const run of runs){
    const box = run.rule.getBoundingClientRect();
    if(box.bottom > 0 && box.top < edge) run.play(); else waiting.push(run);
  }
  if(!waiting.length) return;
  watcher = new IntersectionObserver(entries => {
    for(const entry of entries) if(entry.isIntersecting){
      watcher && watcher.unobserve(entry.target);
      const run = waiting.find(r => r.rule === entry.target);
      if(run) run.play();
    }
  }, {rootMargin: '0px 0px -12% 0px', threshold: 0});
  for(const run of waiting) watcher.observe(run.rule);
}

function prepare(rule){
  const len = rule.getTotalLength ? rule.getTotalLength() : 0;
  if(!len) return null;
  const under = rule.cloneNode(false);
  for(const attr of [...under.attributes]) if(attr.name === 'id' || attr.name.startsWith('data-')) under.removeAttribute(attr.name);
  const x = Math.floor(+rule.getAttribute('x1')) + .5;   // the x a one-pixel line sits on
  under.setAttribute('x1', x); under.setAttribute('x2', x);
  under.setAttribute('stroke-width', '1'); under.setAttribute('stroke-dasharray', '5 5');
  under.setAttribute('aria-hidden', 'true'); under.setAttribute('class', 'zone-under');
  rule.before(under);
  rule.style.strokeDasharray = String(len);
  const anim = rule.animate([{strokeDashoffset: len}, {strokeDashoffset: 0}], {duration: DRAW_MS, easing: EASE, fill: 'backwards'});
  anim.pause();
  let timer = 0, done = false;
  const clean = () => {
    if(done) return; done = true;
    clearTimeout(timer);
    under.remove(); rule.style.removeProperty('stroke-dasharray');
    if(!rule.getAttribute('style')) rule.removeAttribute('style');
    anim.cancel();
  };
  anim.onfinish = clean; anim.oncancel = clean;
  return {rule, play(){ if(done) return; anim.play(); timer = setTimeout(clean, SAFETY_MS); }};
}
