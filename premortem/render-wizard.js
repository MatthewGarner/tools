/* Per-phase HTML for the premortem wizard. Every user string through esc().
   The interactive hooks (data-* attributes) are the contract app.js binds to. */
import {esc} from '../assets/svg.js';
import {exposure, isRisk, isOpportunity, isScoreable, isCompleteRange, modeOf} from './register.js';
import {votePool} from './wizard.js';
import {renderRegister} from './render-register.js';

const risksOf = doc => (doc.entries || []).filter(isRisk);
const entriesOf = doc => (doc.entries || []).filter(modeOf(doc) === 'success' ? isOpportunity : isRisk);
const success = doc => modeOf(doc) === 'success';
const TAGS = ['tiger', 'paper-tiger', 'elephant'];

export function renderPhase(doc, now = new Date()){
  switch(doc.phase){
    case 'FRAME': return frame(doc);
    case 'WRITE': return write(doc);
    case 'COLLECT': return collect(doc);
    case 'CLUSTER': return cluster(doc);
    case 'SCORE': return score(doc);
    case 'ACTIONS': return actions(doc);
    case 'VOTE': return vote(doc);
    case 'REGISTER': return renderRegister(doc, exposure(risksOf(doc)), now);
    default: return '';
  }
}

function frame(doc){
  if(success(doc)) return '<div class="phase" data-phase="FRAME"><h2>Success question</h2>' +
    '<p class="phint">Assume the effort has succeeded. Name the effort. Ask what the team deliberately did to make it succeed.</p>' +
    '<label class="fl">Effort<input type="text" data-field="title" value="' + esc(doc.title || '') + '" placeholder="Lantern 2.0 launch"></label>' +
    '<label class="fl">Pre-parade question<input type="text" data-field="question" value="' + esc(doc.question || '') + '" placeholder="Launch plus 90 days: the launch succeeded. What did we do?"></label></div>';
  return '<div class="phase" data-phase="FRAME"><h2>Failure question</h2>' +
    '<p class="phint">Assume the project has failed. Name the effort and write the question for the group.</p>' +
    '<label class="fl">Effort<input type="text" data-field="title" value="' + esc(doc.title || '') + '" placeholder="Lantern 2.0 launch"></label>' +
    '<label class="fl">Premortem question<input type="text" data-field="question" value="' + esc(doc.question || '') + '" placeholder="Launch plus 90 days: the launch failed. Why?"></label></div>';
}
function write(doc){
  if(success(doc)) return '<div class="phase" data-phase="WRITE"><h2>Writing time</h2>' +
    '<p class="countdown" data-ends="' + (doc.endsAt || 0) + '">—</p>' +
    '<p class="phint">Each person writes their own success conditions in silence, before any discussion. Write what the team did, not why you feel confident. Enter them in the next step, one on each line.</p>' +
    '<button class="btn" data-act="skiptimer">Skip timer</button></div>';
  return '<div class="phase" data-phase="WRITE"><h2>Writing time</h2>' +
    '<p class="countdown" data-ends="' + (doc.endsAt || 0) + '">—</p>' +
    '<p class="phint">Each person writes their own failure modes in silence, before any discussion. This stops the first speaker from anchoring the group. Enter them in the next step, one on each line.</p>' +
    '<button class="btn" data-act="skiptimer">Skip timer</button></div>';
}
function collect(doc){
  const opportunity = success(doc);
  const list = entriesOf(doc).map(e =>
    '<li class="centry" data-id="' + e.id + '"><span class="ctext">' + esc(e.text) + '</span>' +
    (opportunity ? '' : '<span class="lexicon">' + TAGS.map(t => '<button class="lexbtn' + (e.tag === t ? ' on' : '') +
      '" data-tag="' + t + '" data-id="' + e.id + '">' + t.replace('-', ' ') + '</button>').join('') + '</span>') +
    '<button class="cdel" data-del="' + e.id + '" aria-label="Delete this ' + (opportunity ? 'condition' : 'risk') + '">×</button></li>').join('');
  if(opportunity) return '<div class="phase" data-phase="COLLECT"><h2>Success conditions</h2>' +
    '<input type="text" data-add="entry" placeholder="A condition we made true. Press Enter." aria-label="Add a success condition">' +
    '<ul class="clist">' + list + '</ul>' +
    '<p class="phint">Write a concrete condition that the team can choose, build, test or keep. Do not write a prediction.</p></div>';
  return '<div class="phase" data-phase="COLLECT"><h2>Failure modes</h2>' +
    '<input type="text" data-add="entry" placeholder="A way it failed. Press Enter." aria-label="Add a risk">' +
    '<ul class="clist">' + list + '</ul>' +
    '<p class="phint">Tag the large risks: <b>tiger</b> (real and urgent), <b>paper tiger</b> (loud but harmless), <b>elephant</b> (everyone sees it and nobody mentions it).</p></div>';
}
function cluster(doc){
  const es = entriesOf(doc);
  const clusters = [...new Set(es.map(e => e.cluster).filter(Boolean))];
  const rows = es.map(e =>
    '<li class="clrow" data-id="' + e.id + '"><span class="ctext">' + esc(e.text) + '</span>' +
    '<select data-cluster="' + e.id + '" aria-label="Cluster for: ' + esc(e.text) + '"><option value="">Cluster</option>' +
    clusters.map(c => '<option' + (e.cluster === c ? ' selected=""' : '') + '>' + esc(c) + '</option>').join('') +
    '<option value="__new">New cluster</option></select>' +
    '<select data-merge="' + e.id + '" aria-label="Merge into"><option value="">Merge into</option>' +
    es.filter(o => o.id !== e.id).map(o => '<option value="' + o.id + '">' + esc(o.text.slice(0, 32)) + '</option>').join('') +
    '</select></li>').join('');
  return '<div class="phase" data-phase="CLUSTER"><h2>Clusters</h2><ul class="cllist">' + rows + '</ul>' +
    '<p class="phint">' + (success(doc) ? 'Put conditions that say the same thing in one cluster. Merge exact duplicates.' : 'Put risks that say the same thing in one cluster. Merge exact duplicates so no risk counts twice.') + '</p></div>';
}
/* a range is "touched but incomplete" (reversed or half-filled) when it's a
   real array (the user has entered something) that still fails the complete-
   range test — untouched (null) ranges get no hint, they're just unstarted. */
const partial = (range, min, max) => Array.isArray(range) && !isCompleteRange(range, min, max);
function score(doc){
  if(success(doc)){
    const rows = entriesOf(doc).map(e => '<div class="scrow" data-id="' + e.id + '"><span class="ctext">' + esc(e.text) + '</span>' +
      '<label class="essential"><input type="checkbox" data-essential="' + e.id + '"' + (e.essential ? ' checked=""' : '') + '> Must make true</label></div>').join('');
    return '<div class="phase" data-phase="SCORE"><h2>Commitments</h2>' +
      '<p class="phint">Mark each condition that needs deliberate follow-through. A mark is a commitment. It is not a probability or a score.</p>' + rows + '</div>';
  }
  const val = (range, i) => range?.[i] ?? '';
  const rows = risksOf(doc).map(e => {
    const bad = partial(e.p, 0, 100) || partial(e.impact, 0);
    return '<div class="scrow" data-id="' + e.id + '"><span class="ctext">' + esc(e.text) + '</span>' +
    '<span class="scin"><label>likelihood</label>' +
    '<input type="number" min="0" max="100" data-p="lo" data-id="' + e.id + '" value="' + val(e.p, 0) + '" aria-label="Likelihood low for ' + esc(e.text) + '">–' +
    '<input type="number" min="0" max="100" data-p="hi" data-id="' + e.id + '" value="' + val(e.p, 1) + '" aria-label="Likelihood high for ' + esc(e.text) + '">%</span>' +
    '<span class="scin"><label>impact</label>' +
    '<input type="number" min="0" data-impact="lo" data-id="' + e.id + '" value="' + val(e.impact, 0) + '" aria-label="Impact low for ' + esc(e.text) + '">–' +
    '<input type="number" min="0" data-impact="hi" data-id="' + e.id + '" value="' + val(e.impact, 1) + '" aria-label="Impact high for ' + esc(e.text) + '"></span>' +
    // same wording/idiom as the board's promote-form pfhint (render-board.js)
    (bad ? '<p class="pfhint" aria-live="polite">Enter a low and a high value. Likelihood is 0 to 100%. Impact is at least 0. Low must not be above high.</p>' : '') +
    '</div>';
  }).join('');
  return '<div class="phase" data-phase="SCORE"><h2>Ranges</h2>' +
    '<label class="fl inlinelabel">Impact unit <input type="text" data-field="unit" value="' + esc(doc.unit || '£k') + '"></label>' +
    '<p class="phint">Enter a 90% range, not a single value, for likelihood and for impact. Agree the ranges first. Discuss actions after.</p>' +
    rows + '</div>';
}
function actions(doc){
  const opportunity = success(doc);
  const rows = (opportunity ? entriesOf(doc).filter(e => e.essential) : (doc.entries || []).filter(isScoreable)).map(e =>
    '<div class="acrow" data-id="' + e.id + '"><p class="acrisk">' + esc(e.text) + '</p>' +
    e.actions.map((a, ai) => '<div class="acitem">' +
      '<input type="text" data-action="text" data-id="' + e.id + '" data-ai="' + ai + '" value="' + esc(a.text || '') + '" placeholder="' + (opportunity ? 'deliberate move' : 'mitigation') + '" aria-label="Action">' +
      '<input type="text" data-action="owner" data-id="' + e.id + '" data-ai="' + ai + '" value="' + esc(a.owner || '') + '" placeholder="owner" aria-label="Owner">' +
      '<button class="acdel" data-actdel="' + e.id + '" data-ai="' + ai + '" aria-label="Remove action">×</button></div>').join('') +
    '<button class="btn acadd" data-actadd="' + e.id + '">＋ Add action</button></div>').join('');
  return '<div class="phase" data-phase="ACTIONS"><h2>' + 'Actions' + '</h2>' + (rows ||
    '<p class="phint">' + (opportunity ? 'No condition is marked "Must make true". Go back and mark at least one.' : 'No risk has a score. Go back and score at least one.') + '</p>') +
    (rows ? '<p class="phint">Give each action one owner.</p>' : '') + '</div>';
}
function vote(doc){
  const pool = votePool(doc), people = doc.people || 5;
  const rs = entriesOf(doc);
  const used = rs.reduce((s, e) => s + e.actions.reduce((t, a) => t + (a.votes || 0), 0), 0);
  const acts = rs.flatMap(e => e.actions.map((a, ai) => ({...a, eid: e.id, ai})))
    .sort((x, y) => (y.votes || 0) - (x.votes || 0));
  const rows = acts.map((a, rank) =>
    '<div class="vrow' + (rank < 5 && a.votes ? ' topvote' : '') + '"><span class="vtext">' + esc(a.text || '(no name)') + '</span>' +
    '<button class="vstep" data-vote="-1" data-id="' + a.eid + '" data-ai="' + a.ai + '" aria-label="Fewer dots">−</button>' +
    '<span class="vcount">' + (a.votes || 0) + '</span>' +
    '<button class="vstep" data-vote="1" data-id="' + a.eid + '" data-ai="' + a.ai + '" aria-label="More dots">+</button></div>').join('');
  return '<div class="phase" data-phase="VOTE"><h2>Votes</h2>' +
    '<label class="fl inlinelabel">People in the group <input type="number" min="1" max="30" data-field="people" value="' + people + '"></label>' +
    '<p class="phint">Pool: <b class="votes">' + pool + '</b> dots (' + people + ' × 3) · <b class="votes">' + (pool - used) + '</b> left. Spend the dots on the actions to do first.</p>' +
    (rows || '<p class="phint">No actions to vote on. Add actions in the previous step.</p>') + '</div>';
}
