/* The Facts / Assumptions / Beliefs board — Cutler's second front door onto the
   same doc. Facts are certainties (no promote); assumptions and beliefs carry a
   confidence range and a "promote to risk" button that flips the question from
   "how sure are we this holds?" to "how likely is it to break, and what does it
   cost?" — the promoted entry lands kind:'risk' in the register. Every user
   string through esc(); risks are NOT shown here (they live in the register). */
import {esc} from '../assets/svg.js';
import {markFigure} from '../assets/verdict-core.js';
import {isCompleteRange, modeOf} from './register.js';

const COLS = [
  ['fact', 'Facts', 'What we actually know — verified, not hoped'],
  ['assumption', 'Assumptions', 'Taken as true to move — but unverified'],
  ['belief', 'Beliefs', 'What we think will happen — our hypotheses'],
];
const article = w => /^[aeiou]/i.test(w) ? 'an' : 'a';

/* promotingId (optional) opens the inline promote form on one card. */
export function renderBoard(doc, now = new Date(), promotingId = null){
  const entries = doc.entries || [];
  const cols = COLS.map(([kind, label, hint]) => {
    const cards = entries.filter(e => e.kind === kind)
      .map(e => card(e, kind, e.id === promotingId, modeOf(doc) === 'success')).join('');
    return '<section class="bcol" data-col="' + kind + '">' +
      '<h3 class="bcolh">' + label + '</h3>' +
      '<p class="bcolhint">' + hint + '</p>' +
      '<div class="bcards">' + cards + '</div>' +
      '<input class="badd" type="text" data-add-kind="' + kind + '" ' +
        'placeholder="Add ' + article(kind) + ' ' + kind + ' — press Enter" aria-label="Add ' + article(kind) + ' ' + kind + '">' +
      '</section>';
  }).join('');
  const bv = boardVerdict(entries, modeOf(doc));
  /* the Copy chip is a SIBLING of the block (same rule as wireCopyVerdict:
     never inside the aria-live region); delegated listener in app.js */
  return '<div class="board">' + cols + '</div>' + verdictBlock(bv) +
    (bv.line ? '<button class="vcopy" type="button" aria-label="Copy the verdict">Copy</button>' : '');
}

/* The Swiss 6b verdict anatomy, emitted by the string builder rather than painted
   by the app: the board is one innerHTML swap, so keeping the verdict inside it
   keeps the surface a single write. Same markup shape assets/verdict.js's
   paintVerdict produces, and the same markFigure split, so the two can't drift. */
function verdictBlock({line, fig}){
  if(!line) return '';
  const runs = markFigure(line, fig).map(r =>
    r.fig ? '<span class="fig">' + esc(r.t) + '</span>' : esc(r.t)).join('');
  return '<div class="verdict-block" role="group" aria-label="Verdict">' +
    '<p class="vline">' + runs + '</p></div>';
}

function card(e, kind, promoting, success){
  const promotable = kind !== 'fact';
  const conf = Array.isArray(e.p) ? e.p : null;
  const completeConf = isCompleteRange(conf, 0, 100);
  const head = '<div class="bchead"><span class="bctext" data-id="' + e.id + '">' + esc(e.text) + '</span>' +
    '<button class="bcdel" data-boarddel="' + e.id + '" aria-label="Delete">×</button></div>';
  if(!promotable)
    return '<div class="bcard fact" data-id="' + e.id + '">' + head + '</div>';
  if(promoting){
    if(success) return '<div class="bcard promoting" data-id="' + e.id + '">' + head +
      '<div class="promoteform"><p class="pfhint">What condition will we deliberately make true because this matters?</p>' +
      '<div class="pfbtns"><button class="btn primary" data-promoteok="' + e.id + '">Add to success register</button><button class="btn" data-promotecancel="' + e.id + '">Cancel</button></div></div></div>';
    // p flips meaning: likelihood it BREAKS. Pre-fill from the inverse of the
    // confidence-it-holds range when it is complete and valid. Legacy partial
    // values are left blank rather than turned into invented likelihood bounds.
    const pf = completeConf ? [100 - conf[1], 100 - conf[0]].sort((a, b) => a - b) : [null, null];
    return '<div class="bcard promoting" data-id="' + e.id + '">' + head +
      '<div class="promoteform">' +
      '<p class="pfhint" aria-live="polite">If this is wrong: how likely, and what does it cost?</p>' +
      '<span class="scin"><label>likelihood wrong</label>' +
      '<input type="number" min="0" max="100" data-promotep="lo" data-id="' + e.id + '" value="' + (pf[0] ?? '') + '" aria-label="Likelihood wrong low for ' + esc(e.text) + '">–' +
      '<input type="number" min="0" max="100" data-promotep="hi" data-id="' + e.id + '" value="' + (pf[1] ?? '') + '" aria-label="Likelihood wrong high for ' + esc(e.text) + '">%</span>' +
      '<span class="scin"><label>impact</label>' +
      '<input type="number" min="0" data-promoteimpact="lo" data-id="' + e.id + '" value="" aria-label="Impact low for ' + esc(e.text) + '">–' +
      '<input type="number" min="0" data-promoteimpact="hi" data-id="' + e.id + '" value="" aria-label="Impact high for ' + esc(e.text) + '"></span>' +
      '<div class="pfbtns"><button class="btn primary" data-promoteok="' + e.id + '">Add to register</button>' +
      '<button class="btn" data-promotecancel="' + e.id + '">Cancel</button></div>' +
      '</div></div>';
  }
  return '<div class="bcard" data-id="' + e.id + '">' + head +
    '<span class="bconf"><label>confidence it holds</label>' +
    '<input type="number" min="0" max="100" data-conf="lo" data-id="' + e.id + '" value="' + (conf?.[0] ?? '') + '" aria-label="Confidence low for ' + esc(e.text) + '">–' +
    '<input type="number" min="0" max="100" data-conf="hi" data-id="' + e.id + '" value="' + (conf?.[1] ?? '') + '" aria-label="Confidence high for ' + esc(e.text) + '">%</span>' +
    '<button class="btn bcpromote" data-promote="' + e.id + '">' + (success ? 'Add to success register →' : 'Promote to risk →') + '</button>' +
    '</div>';
}

/* The board's one quotable line + the load-bearing run inside it (which always
   appears verbatim in `line`). Plain text — the caller escapes. */
export function boardVerdict(entries, mode = 'risk'){
  const list = entries || [];
  const success = mode === 'success';
  const shaky = list.filter(e => e.kind === 'assumption' || e.kind === 'belief').length;
  const facts = list.filter(e => e.kind === 'fact').length;
  if(!shaky && !facts) return {
    line: 'Empty board. Capture what you know, what you\'re assuming, and what you merely believe — then ' + (success ? 'add the conditions worth deliberately making true.' : 'promote the shaky ones that would hurt if wrong.'),
    fig: ''};   // no number, no red — a phrase is never the brand figure
  if(!shaky) return {
    line: facts + ' fact' + (facts === 1 ? '' : 's') +
      ' and nothing taken on faith — either this plan is unusually certain, or the assumptions are still hiding.',
    fig: String(facts)};
  return {
    line: shaky + ' assumption' + (shaky === 1 ? '' : 's') + ' & belief' + (shaky === 1 ? '' : 's') +
      ' on the board — ' + (success ? 'the ones worth deliberately making true belong in the success register. Add them.' : 'the ones that would hurt if wrong belong in the register. Promote them.'),
    fig: String(shaky)};
}
