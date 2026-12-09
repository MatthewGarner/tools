/* Spotlight on a phone: a group's rule that turns live is drawn top to bottom (Web Animations on the real line) over a dashed copy,
   so it is never absent. DOM only; when the draw ends, is cancelled or times out, the DOM is the painted SVG again. */
import {motionStill} from '../assets/motion.js';
import {ZONE_DASH} from './cond-parts.js';

const DRAW_MS = 240, SAFETY_MS = 700;
const EASE = 'cubic-bezier(.4,.1,.2,1)';   // the same curve and duration as .mo-draw in assets/motion.css
const keyOf = rule => rule.dataset.zone + '#' + rule.dataset.zoneH;

/* read before a paint: did the old picture have zone rules, and which of them were live */
export function zoneSnapshot(container){
  const rules = [...container.querySelectorAll('[data-zone-rule]')];
  return {had: rules.length > 0, live: new Set(rules.filter(r => r.dataset.zoneRule === 'live').map(keyOf))};
}

/* after the paint: draws rules live now, not before, and on screen now; only if the old picture also had zone rules (no draw on
   load, view switch, theme or resize). Any other rule stays as painted. */
export function drawLiveRules(container, before){
  if(motionStill() || !before || !before.had) return;
  const fresh = [...container.querySelectorAll('[data-zone-rule="live"]')].filter(r => !before.live.has(keyOf(r)));
  for(const rule of fresh){
    const box = rule.getBoundingClientRect();
    if(box.bottom > 0 && box.top < innerHeight) prepare(rule)?.play();
  }
}

function prepare(rule){
  const len = rule.getTotalLength ? rule.getTotalLength() : 0;
  if(!len) return null;
  const under = rule.cloneNode(false);
  for(const attr of [...under.attributes]) if(attr.name === 'id' || attr.name.startsWith('data-')) under.removeAttribute(attr.name);
  const x = +rule.getAttribute('x1') + ZONE_DASH.dx;   // exactly the open rule's geometry
  under.setAttribute('x1', x); under.setAttribute('x2', x);
  under.setAttribute('stroke-width', ZONE_DASH.width); under.setAttribute('stroke-dasharray', ZONE_DASH.dash);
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
  return {play(){ if(done) return; anim.play(); timer = setTimeout(clean, SAFETY_MS); }};
}
