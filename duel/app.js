import {visualType} from '../assets/tool-visual-type.js';
visualType();
import {mountRecentSave} from '../assets/recent-work.js';
/* DOM shell: setup → duel loop → live readout. Engine + renderers are pure;
   this file owns the DOM, the duel log, hash state, tag/re-duel edits, keyboard. */
import {readLinkState, nextPair, minDuels, budget, active, impliedOrder, settledness, loops, loopCycle, verdictParts} from './engine.js';
import {renderDuel, renderOrder, renderLoops, markdown} from './render.js';
import {readHashState, writeHashState} from '../assets/series.js';
import {handoffHref,handoffMeta} from '../assets/handoff.js';
import {unreadableLink} from '../assets/link-note.js';
import {debounced} from '../assets/schedule.js';
import {paintVerdict, wireCopyVerdict} from '../assets/verdict.js';
import {captureOrder, followOrder} from './follow.js';

const $ = id => document.getElementById(id);
const EXAMPLE = {q: 'Which should we build first?',
  items: ['Resume position', 'Curated shelves', 'Reading reminders', 'Book clubs', 'Progress cards']};

/* What five options look like once every pair is judged: shown beside the form until a ranking starts, and never saved. */
const FINISHED = {...EXAMPLE, finished: true, duels: [[0,1],[0,2],[0,3],[0,4],[2,1],[2,3],[2,4],[1,3],[4,1],[4,3]].map(([w, l]) => ({a: w, b: l, w}))};

let state = {q: '', items: [], duels: [], finished: false};
let curPair = null;
const writeHash = debounced(() => writeHashState(state), 300);

function n(){ return state.items.length; }

function render(){
  const started = n() >= 3;
  $('setupcard').hidden = started;
  $('duelcard').hidden = !started;
  $('main').classList.toggle('sample', !started);
  $('sampleof').hidden = started;
  $('readoutactions').hidden = !started;
  $('main').classList.toggle('started', started);
  if(!started) $('main').classList.remove('done');
  if(!started){ curPair = null; paintReadout(FINISHED); return; }

  curPair = state.finished ? null : nextPair(n(), state.duels);
  $('main').classList.toggle('done', !curPair);   // no pair left to judge: the order leads
  if(curPair){
    $('duelwrap').innerHTML = renderDuel(state, curPair);
  } else {
    $('duelwrap').innerHTML = '<p class="framing">' + (loops(n(), state.duels).length
      ? 'No more pairs. Resolve the loops before you use the order.'
      : 'No more pairs. Check the order.') + '</p>' +
      '<p class="progress">' + active(state.duels).length + ' comparisons done.</p>';
  }
  // finish/keep visibility
  const canFinish = !state.finished && active(state.duels).length >= minDuels(n());
  $('finish').hidden = !canFinish;
  $('keep').hidden = !(state.finished || (!curPair && active(state.duels).length < budget(n()) * 3));
  $('duelbrief').disabled = $('undo').disabled = active(state.duels).length === 0;

  paintReadout(state);
  writeHash();
}
function paintReadout(shown){
  const size = shown.items.length, order = impliedOrder(size, shown.duels);
  const ls = loops(size, shown.duels);
  const settled = settledness(size, shown.duels);
  const remaining = Math.max(0, minDuels(size) - active(shown.duels).length);
  const v = verdictParts(order, settled, ls, remaining, shown.items);
  paintVerdict($('verdict'), v.line, v.fig);
  $('orderwrap').innerHTML = renderOrder(shown);
  $('loopcol').hidden = ls.length === 0;
  $('orderwrap').closest('.readcols').classList.toggle('solo', ls.length === 0);
  $('loopwrap').innerHTML = renderLoops(shown);
}

/* ---------- setup ---------- */
function parseItems(text){
  const seen = new Set(), out = [];
  for(const raw of text.split('\n')){
    const t = raw.trim();
    if(!t) continue;
    const k = t.toLowerCase();
    if(seen.has(k)) continue;
    seen.add(k); out.push(t);
  }
  return out;
}
$('start').addEventListener('click', () => {
  const items = parseItems($('items').value);
  const warn = $('setupwarn');
  if(items.length < 3){ warn.textContent = 'Enter at least 3 options, one on each line.'; warn.hidden = false; return; }
  let capped = items;
  if(items.length > 20){ warn.textContent = 'The limit is 20 options, so only the first 20 are used.'; warn.hidden = false; capped = items.slice(0, 20); }
  else warn.hidden = true;
  state = {q: $('question').value.trim(), items: capped, duels: [], finished: false};
  render();
});
$('restart').addEventListener('click', () => {
  $('question').value = state.q;
  $('items').value = state.items.join('\n');
  state = {q: '', items: [], duels: [], finished: false};
  writeHashState(state);
  render();
});

/* ---------- duelling ---------- */
$('duelwrap').addEventListener('click', e => {
  const btn = e.target.closest('[data-pick]');
  if(!btn || !curPair) return;
  const w = +btn.dataset.pick;
  const position = [...$('duelwrap').querySelectorAll('.pickcard')].indexOf(btn);
  pick(w, position);
});
$('undo').addEventListener('click', () => {
  for(let i = state.duels.length - 1; i >= 0; i--){ if(!state.duels[i].sup){ state.duels.splice(i, 1); break; } }
  renderFollowing();
});
$('finish').addEventListener('click', () => { state.finished = true; render(); });
$('keep').addEventListener('click', () => { state.finished = false; render(); });

/* keyboard: ← / → only pick from the contender that owns focus.  Utility
   controls share this card, so a document-wide shortcut would turn a casual
   arrow on Undo/Copy into a silent vote. */
document.addEventListener('keydown', e => {
  if(e.target.closest?.('input, textarea, select, [contenteditable="true"]')) return;
  const card = e.target.closest?.('.pickcard[data-pick]');
  if(!card || !curPair) return;
  const position = [...$('duelwrap').querySelectorAll('.pickcard')].indexOf(card);
  if(e.key === 'ArrowLeft'){ e.preventDefault(); pick(curPair[0], position); }
  else if(e.key === 'ArrowRight'){ e.preventDefault(); pick(curPair[1], position); }
});
/* a choice, or taking one back, moves the rows; every other render lands in place */
function renderFollowing(chosen = null){
  const fill = () => $('duelwrap').querySelector('.pfill'), was = captureOrder($('orderwrap'), fill());
  render();
  followOrder($('orderwrap'), fill(), was, chosen);
}
function pick(w, position = null){
  const loser = curPair[0] === w ? curPair[1] : curPair[0];
  const receipt = state.items[w] + ' over ' + state.items[loser] + '. The next pair is ready.';
  state.duels.push({a: curPair[0], b: curPair[1], w});
  state.finished = false;
  renderFollowing(state.items[w]);
  $('duelstatus').textContent = receipt;
  if(position === null) return;
  requestAnimationFrame(() => {
    const cards = $('duelwrap').querySelectorAll('.pickcard');
    (cards[position] || cards[0])?.focus();
  });
}

/* ---------- tag + re-duel (delegated on the loop column) ---------- */
$('loopwrap').addEventListener('click', e => {
  const tagBtn = e.target.closest('.tagbtn');
  if(tagBtn){ openTagEdit(tagBtn); return; }
  const re = e.target.closest('.reduel');
  if(re){ reduelLoop(+re.dataset.loop); return; }
});
function openTagEdit(btn){
  const w = +btn.dataset.w, l = +btn.dataset.l;
  const wrap = document.createElement('span');
  wrap.className = 'tagedit';
  wrap.innerHTML = '<input type="text" maxlength="24" placeholder="Criterion" aria-label="Criterion">';
  btn.replaceWith(wrap);
  const input = wrap.querySelector('input');
  input.focus();
  const commit = () => {
    const tag = input.value.trim();
    if(tag){
      const dl = active(state.duels).find(x => x.w === w && (x.w === x.a ? x.b : x.a) === l);
      if(dl) dl.tag = tag;
    }
    render();
  };
  input.addEventListener('keydown', ev => {
    if(ev.key !== 'Enter' && ev.key !== 'Escape') return;
    // Replacing the focused input can fire blur synchronously. An explicit
    // commit or cancel must never re-enter render or save a cancelled tag.
    input.removeEventListener('blur',commit);
    ev.preventDefault();
    if(ev.key === 'Enter') commit();
    else{
      render();
      requestAnimationFrame(() =>
        $('loopwrap').querySelector('.tagbtn[data-w="' + w + '"][data-l="' + l + '"]')?.focus());
    }
  });
  input.addEventListener('blur', commit);
}
function reduelLoop(li){
  const ls = loops(n(), state.duels);
  const loop = ls[li];
  if(!loop) return;
  const tri = loop.triangles[0] || loopCycle(loop.members, state.duels);
  const edges = new Set(tri.map((winner, index) => winner + '>' + tri[(index + 1) % tri.length]));
  for(const x of state.duels){
    if(x.sup) continue;
    const key = x.w + '>' + (x.w === x.a ? x.b : x.a);
    if(edges.has(key)) x.sup = true;
  }
  state.finished = false;
  render();
}

/* ---------- exports ---------- */
$('duelbrief').onclick=async()=>{
  const [{reviewBrief},{rankingBrief}]=await Promise.all([import('../assets/workshop-review.js'),import('./brief.js')]);
  reviewBrief(rankingBrief(state),t=>handoffHref('/case/',{t,e:0},handoffMeta('duel','workshop-judgement','','/duel/')));
};
$('copydoc').addEventListener('click', async () => {
  await writeHashState(state);           // exports must never race the debounced persistence path
  const md = markdown(state, location.href);
  try{ await navigator.clipboard.writeText(md); flash('copydoc', 'Copied'); }
  catch(e){ prompt('Copy this text:', md); }
});
function flash(id, msg){ const b = $(id), was = b.textContent; b.textContent = msg; setTimeout(() => { b.textContent = was; }, 1500); }

/* ---------- examples ---------- */
const ex = document.createElement('button');
ex.className = 'chip';
ex.textContent = 'Reading app features';
ex.addEventListener('click', () => { $('question').value = EXAMPLE.q; $('items').value = EXAMPLE.items.join('\n'); $('setupwarn').hidden = true; });
$('examples').appendChild(ex);

/* ---------- boot ---------- */
wireCopyVerdict($('verdict'));
(async function boot(){
  const h = await readHashState();
  const link = readLinkState(h);
  if(link){
    state = link;
    render();
  } else if(h?.draft && typeof h.draft.q === 'string' && typeof h.draft.items === 'string'){
    $('question').value=h.draft.q.slice(0,10000);$('items').value=h.draft.items.slice(0,50000);render();
  } else {
    unreadableLink(false);   // a fragment that names no duel this page can run: say so, and show the example
    // open alive: prefill the setup form with the example (not auto-started)
    $('question').value = EXAMPLE.q;
    $('items').value = EXAMPLE.items.join('\n');
    render();
  }
})().finally(() => document.querySelector('main').removeAttribute('data-boot'));

mountRecentSave({getState:()=>n()>=3?state:{q:$('question').value,draft:{q:$('question').value,items:$('items').value}}});
