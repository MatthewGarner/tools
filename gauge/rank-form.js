/* Participant ranking control: tap options in order. DOM wiring only — the answer
   itself lives in one hidden field per option (value = the place, or '') so drafts and
   collectValues treat it like every other control. Placed options rise to the top in
   order; tapping a placed option releases it and the later ones close up; Move up swaps a
   placed option with the one above it; the last option left takes the last place on its
   own. No drag. */
import {ordinal} from './engine.js';

const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

function state(qEl){
  const fields = [...qEl.querySelectorAll('input[data-part="rank"]')];
  return fields.map(f => +f.value || 0);   // place per option; 0 = not placed yet
}
function write(qEl, places){
  qEl.querySelectorAll('input[data-part="rank"]').forEach((f, j) => { f.value = places[j] ? String(places[j]) : ''; });
}

/* repaint from the hidden fields: order, numbers, labels, hint, announcement */
export function paintRank(qEl, {announce = ''} = {}){
  const list = qEl.querySelector('.ranklist');
  if(!list) return;
  const places = state(qEl), k = places.length;
  const rows = [...list.querySelectorAll('.rankrow')];
  const first = new Map(rows.map(r => [r, r.getBoundingClientRect().top]));
  const placed = places.filter(Boolean).length;
  const rowOf = j => rows.find(r => +r.dataset.opt === j);
  const ordered = [...places.keys()].filter(j => places[j]).sort((a, b) => places[a] - places[b])
    .concat([...places.keys()].filter(j => !places[j]));
  const had = document.activeElement;
  ordered.forEach(j => list.appendChild(rowOf(j)));
  const nameOf = j => rowOf(j).querySelector('.ranklab').textContent;
  ordered.forEach(j => {
    const b = rowOf(j).querySelector('.rankopt'), up = rowOf(j).querySelector('.rankup'), label = nameOf(j);
    b.classList.toggle('placed', !!places[j]);
    rowOf(j).classList.toggle('placed', !!places[j]);
    b.querySelector('.rankno').textContent = places[j] ? String(places[j]) : '';
    b.setAttribute('aria-label', places[j]
      ? 'Remove ' + label + ' from ' + ordinal(places[j]) + ' place'
      : 'Put ' + label + ' ' + ordinal(placed + 1));
    b.setAttribute('aria-pressed', places[j] ? 'true' : 'false');
    up.hidden = !(places[j] > 1);
    up.setAttribute('aria-label', 'Move ' + label + ' up' + (places[j] > 1 ? ' to ' + ordinal(places[j] - 1) : ''));
  });
  /* appending moved the focused button out of and back into the DOM: put focus back, on
     the same control, or on the row's option when its Move up has just gone */
  if(had && had.classList && (had.classList.contains('rankopt') || had.classList.contains('rankup'))){
    const target = had.hidden ? had.closest('.rankrow').querySelector('.rankopt') : had;
    target.focus({preventScroll: true});
  }
  qEl.querySelector('.rankreset').hidden = placed === 0;
  const live = qEl.querySelector('.rankstate');
  if(announce !== null){
    const text = ordered.filter(j => places[j]).map(j => ordinal(places[j]) + ' ' + nameOf(j)).join(', ');
    live.textContent = announce || (placed === 0 ? 'Order cleared.'
      : (placed === k ? 'Order complete: ' : 'Order so far: ') + text + (placed < k ? '. ' + (k - placed) + ' left.' : '.'));
  }
  /* FLIP: slide each button from where it was to where it is */
  if(!reduced()) rows.forEach(b => {
    const dy = first.get(b) - b.getBoundingClientRect().top;
    if(dy && b.animate) b.animate([{transform: 'translateY(' + dy + 'px)'}, {transform: 'none'}],
      {duration: 180, easing: 'cubic-bezier(.2,.7,.2,1)'});
  });
}

export function wireRankPicks(root){
  root.addEventListener('click', e => {
    const reset = e.target.closest('.rankreset');
    const btn = e.target.closest('.rankopt'), up = e.target.closest('.rankup');
    const qEl = (reset || btn || up) && (reset || btn || up).closest('.q[data-type="rank"]');
    if(!qEl) return;
    const places = state(qEl), k = places.length;
    if(reset){
      write(qEl, places.map(() => 0));
      paintRank(qEl);
      qEl.querySelector('.rankopt').focus({preventScroll: true});
    } else if(up){
      const j = +up.dataset.opt, p = places[j];
      if(p > 1){
        const above = places.indexOf(p - 1);
        places[j] = p - 1;
        places[above] = p;
      }
      write(qEl, places);
      paintRank(qEl, {announce: ''});
    } else {
      const j = +btn.dataset.opt;
      if(places[j]){
        const p = places[j];
        places[j] = 0;
        for(let i = 0; i < k; i++) if(places[i] > p) places[i]--;
      } else {
        places[j] = places.filter(Boolean).length + 1;
        const left = places.map((p, i) => p ? -1 : i).filter(i => i >= 0);
        if(left.length === 1) places[left[0]] = k;           // the last one left takes the last place
      }
      write(qEl, places);
      paintRank(qEl);
    }
    qEl.querySelector('input[data-part="rank"]').dispatchEvent(new Event('input', {bubbles: true}));
  });
  /* a restored draft sets the hidden fields and fires `input` on each */
  root.addEventListener('input', e => {
    if(e.target.dataset && e.target.dataset.part === 'rank'){
      const qEl = e.target.closest('.q');
      if(!qEl.__rankRaf) qEl.__rankRaf = requestAnimationFrame(() => { qEl.__rankRaf = 0; paintRank(qEl, {announce: null}); });
    }
  });
}
