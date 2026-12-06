/* Pounds-and-weeks result rows, legend and Markdown: pure strings, shared by the page and the article embed. */
import {esc} from '../assets/svg.js';
import {pctStr} from './engine.js';
import {mdEscape, mdCell} from './md.js';
import {fmtMoney, fmtWeeks, N_TEXT, SETTLED_IN, SETTLED_OUT, isContested} from './units.js';

export const UNITS_RULE = 'The plan is the set of items worth the most a year that fits in the weeks, with each item’s needs included. Rows are ordered by value a year per week of effort.';
export const UNITS_HINT = 'Value in pounds a year and effort in weeks: one figure, or a low to high range you would give 90% odds. Needs: what has to be finished first.';
export const unitsFootnote = r => 'Ranges are 90% intervals · ' + N_TEXT + ' simulations · deterministic · one pool of effort; it does not schedule people in parallel' +
  (r?.plan?.cutShort ? ' · the search for the best plan was cut short in ' + r.plan.cutShort.toLocaleString('en-GB') + ' of ' + N_TEXT + ' runs; those use the best plan found' : '');
export const KNIFE_TITLE = 'In the plan in ' + SETTLED_OUT + '% to ' + SETTLED_IN + '% of runs';
/* the right-hand text: value per week, or for a zero-value prerequisite what it is for */
export function rateText(x, r, per = ' a week'){
  const nameOf = new Map(r.items.map(y => [y.i, y.name]));
  if(x.value === 0 && x.dependents.length) return 'enabler for ' + list(x.dependents.map(i => nameOf.get(i)));
  return fmtMoney(x.perWeek, r.symbol) + per + (x.withNeeds ? ' with its needs' : '');
}
const pc = n => Math.round(n * 1e4) / 100 + '%';
const list = names => names.length < 2 ? names.join('') : names.slice(0, -1).join(', ') + ' and ' + names[names.length - 1];

export function unitsResultRows(r){
  const axis = Math.max(r.cap, ...r.rows.map(x => x.end)), nameOf = new Map(r.items.map(x => [x.i, x.name]));
  return r.rows.map(x => {
    const knife = isContested(x.pIn), needs = x.needs.map(i => nameOf.get(i));
    const state = x.inPlan ? 'in the plan, weeks ' + fmtWeeks(x.start) + ' to ' + fmtWeeks(x.end) : 'left out, would take weeks ' + fmtWeeks(x.start) + ' to ' + fmtWeeks(x.end);
    return `<div class="urow${knife ? ' knife' : ''}${x.inPlan ? '' : ' out'}" data-item-idx="${x.i}"><div class="pos">${x.pos}</div>` +
      `<div class="unm"><div class="nm"><span class="nmtext" title="${esc(x.name)}">${esc(x.name)}</span><span class="knifepill" title="${KNIFE_TITLE}" aria-label="knife-edge: ${KNIFE_TITLE.toLowerCase()}">knife-edge</span></div>` +
      (needs.length ? `<div class="uneeds">needs ${esc(list(needs))}</div>` : '') + '</div>' +
      `<div class="ustrip" role="img" aria-label="${esc(x.name)}: ${esc(state)} of ${fmtWeeks(r.cap)}"><span class="useg${x.inPlan ? '' : ' out'}" style="left:${pc(x.start / axis)};width:${pc((x.end - x.start) / axis)}"></span><span class="ucap" style="left:${pc(r.cap / axis)}"></span></div>` +
      `<div class="uval">${esc(rateText(x, r))} · in ${esc(pctStr(x.pIn))}</div></div>`;
  }).join('');
}

/* d: {result, verdict: {headline, body}, items: the typed rows, link}. The table is in plan order, then what was left out. */
export function unitsMarkdown(d){
  const r = d.result, lines = [];
  lines.push('**Prioritisation in pounds and weeks: ' + fmtWeeks(r.cap) + ' weeks of capacity**', '');
  lines.push(mdEscape((d.verdict.headline + d.verdict.body).trim()), '');
  lines.push('| Initiative | Value a year | Weeks | Needs | Value per week | In plan |', '|---|---|---|---|---|---|');
  for(const x of r.rows){
    const t = d.items[x.i] || {};
    lines.push('| ' + mdCell(x.name) + ' | ' + mdCell(t.v) + ' | ' + mdCell(t.w) + ' | ' + mdCell(t.needs) + ' | ' + rateText(x, r, '') + ' | ' + (x.inPlan ? 'Yes' : 'No') + ' (in ' + pctStr(x.pIn) + ' of runs) |');
  }
  lines.push('', mdEscape(UNITS_RULE), '', '_' + mdEscape(unitsFootnote(r)) + (d.link ? ' · [live table](' + d.link + ')' : '') + '_');
  return lines.join('\n');
}
