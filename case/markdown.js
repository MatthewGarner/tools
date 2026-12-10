/* Copy as Markdown: a write-up a reader outside the site can use. Plain words for every
   label (no source keys), absolute links, and the author's own classifications kept
   as the author's: a basis is how the author classified a reason, never an endorsement. */
import {classifyReference} from './parse.js';
import {project} from './review-model.js';

export const SUITE_ORIGIN = 'https://tools.matthewgarner.me';
export const BASIS_WORDS = {observation: 'observation', assumption: 'assumption', model: 'model output', judgement: 'judgement', '': 'not stated'};
const STATUS_WORDS = {open: 'Open', decided: 'Decided', parked: 'Parked'};

const text = value => String(value ?? '').replace(/\s*\r?\n\s*/g, ' ').replace(/[\\|*_`[\]<>]/g, '\\$&').trim();
const href = value => String(value).replace(/\\/g, '%5C').replace(/</g, '%3C').replace(/>/g, '%3E').replace(/\(/g, '%28').replace(/\)/g, '%29').replace(/\s/g, '%20');
const toolName = tool => tool ? tool[0].toUpperCase() + tool.slice(1).replace(/-/g, ' ') : '';
export const absoluteUrl = value => String(value).startsWith('/') ? SUITE_ORIGIN + value : String(value);
const shown = model => ({
  verdict: model.verdict && String(model.verdict).trim() && String(model.verdict).trim().toLowerCase() !== 'off' ? String(model.verdict).trim() : '',
});

function referenceLine(label, value, ref, role){
  if(!value) return null;
  if(!ref.safe) return '- ' + text(label) + ' (' + role + '): not linked, because the reference is not a usable link: ' + text(value);
  const where = ref.kind === 'tool' ? toolName(ref.tool) + ' model' : 'external reference';
  return '- [' + text(label) + ' (' + role + ', ' + where + ')](' + href(absoluteUrl(value)) + ')';
}

export function caseMarkdown(input, {href: liveHref = ''} = {}){
  const m = project(input), out = [], {verdict} = shown(m);
  const facts = [['Status', STATUS_WORDS[m.status] || m.status], ['Decision owner', m.owner], ['Decision date', m.date]].filter(([, v]) => v);
  out.push('# ' + text(m.title || 'Case'), '');
  out.push(facts.map(([k, v]) => '**' + k + ':** ' + text(v)).join(' · '), '');
  if(m.headline) out.push('_' + text(m.headline) + '_', '');
  if(verdict) out.push('**Verdict:** ' + text(verdict), '');
  if(m.question) out.push('**Question:** ' + text(m.question), '');
  if(m.decision) out.push('## Decision and its scope', '', text(m.decision), '');
  if(m.options.length){
    out.push('## Options', '');
    for(const o of m.options){
      out.push('### ' + text(o.label), '');
      for(const [label, key] of [['Expected value or outcome', 'value'], ['What it requires', 'requires'], ['Main downside', 'downside'], ['Conditions that change the choice', 'reconsider']])
        if(o[key]) out.push('- **' + label + ':** ' + text(o[key]));
      out.push('');
    }
  }
  if(m.claims.length){
    out.push('## Reasons and their basis', '');
    for(const c of m.claims){
      out.push('### ' + text(c.label), '', '**Basis, as the author classifies it:** ' + BASIS_WORDS[c.basis || ''], '');
      if(c.detail) out.push(text(c.detail), '');
      if(c.qualification) out.push('**Qualification:** ' + text(c.qualification), '');
      if(c.assumptions) out.push('**Still assumed:** ' + text(c.assumptions), '');
    }
  }
  if(m.unresolved) out.push('## Still unresolved', '', text(m.unresolved), '');
  if(m.reconsider) out.push('## Conditions that change the choice', '', text(m.reconsider), '');
  if(m.constraints) out.push('## Non-negotiable', '', text(m.constraints), '');
  if(m.reviews.length){
    out.push('## Dated reviews', '');
    for(const r of m.reviews){
      out.push('### ' + text(r.label) + (r.date ? ' (' + text(r.date) + ')' : ''), '');
      for(const [label, key] of [['What changed', 'change'], ['Implication', 'implication'], ['Decision recorded', 'decision']])
        if(r[key]) out.push('- **' + label + ':** ' + text(r[key]));
      out.push('');
    }
  }
  if(m.reviewBy) out.push('**Review by:** ' + text(m.reviewBy), '');
  const links = [];
  for(const c of m.claims) if(c.url) links.push(referenceLine(c.label, c.url, c.reference || classifyReference(c.url), 'reason'));
  for(const r of m.reviews){
    if(r.url) links.push(referenceLine(r.label, r.url, r.reference || classifyReference(r.url), 'reviewed reference'));
    if(r.previous) links.push(referenceLine(r.label, r.previous, r.previousReference || classifyReference(r.previous), 'previous reference'));
  }
  if(links.length) out.push('## Links', '', ...links, '');
  if(liveHref) out.push('_[Open this case in Case](' + href(liveHref) + ')_', '');
  return out.join('\n').replace(/\n{3,}/g, '\n\n').replace(/\s+$/, '') + '\n';
}
