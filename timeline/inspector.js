import {fmtDay, fmtItemDay} from './parse.js';
import {duration, takesText} from './duration.js';
import {timingFacts} from './timing.js';
import {decisionLead, leadDuration} from './lrm.js';
import {gapPhrase, chanceText, writtenText, againstDeadline, startGone} from './deadline.js';
import {actionIcon} from '../assets/action-icons.js';
const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const date = day => fmtDay(day, {month:false});
const finishDate = (item, end = 0) => fmtItemDay(item, end ? 'p90' : 'p50');
const fact = (label, value) => `<div><dt>${esc(label)}</dt><dd>${esc(value)}</dd></div>`;
const days = n => n + (n === 1 ? ' day' : ' days');
/* Why a derived finish is not the plain sum of its parts. Only said where it is true: one thing it comes after, or an
   actual start. With several predecessors the maximum changes the picture and these two sentences would mislead. */
export function derivedMechanism(item){
  if(!item.derived || !item.takes) return [];
  const one = item.started != null || (item.after || []).length === 1;
  if(!one) return [];
  const out = [];
  if(item.started == null){
    const naive = item.after[0].p90 + Math.round(item.takes.p90);
    if(item.p90 <= naive - 3)
      out.push('Adding the two late cases gives ' + date(naive) + '. Both running late together is less likely, so the 90% date is ' + date(item.p90) + '.');
  }
  if(item.held && item.startP50 > item.after[0].p50)
    out.push(item.after[0].label + ' is still open, so its dates up to today are ruled out. That puts its middle finish at ' + date(item.startP50) + ', not ' + date(item.after[0].p50) + '.');
  const gap = item.p50 - (item.startP50 + Math.round(item.takes.p50));
  if(gap >= 1) out.push('The middle date is ' + days(gap) + ' later than adding the middles, because work can overrun by more than it can finish early.');
  return out;
}
const group = facts => `<div class="inspector-group"><dl class="inspector-facts">${facts}</dl></div>`;
export function inspectorHTML(item, today, editing = false){
  const timing = timingFacts(item,today), approximate = !!(item.month?.p50 || item.month?.p90), fixed = item.status === 'fixed', done = item.status === 'done';
  let html = `<div class="inspector-heading"><h2 id="inspecttitle">${esc(item.label)}</h2><button class="btn inspector-close" id="inspectclose" type="button" aria-label="Close milestone details">${actionIcon('close')}</button></div>`;
  if(editing) return html + `<form class="inspector-form" id="inspectform">
    <label>Name<input name="label" required value="${esc(item.label)}"></label>
    <label>${item.derived ? 'How long it takes, like 6w..8w' : 'Finish date or P50 .. P90'}<input name="dates" required value="${esc(item.rawDates)}"></label>
    <label>Actual start (optional)<input name="started" type="date" value="${esc(item.startedRaw || (Number.isInteger(item.started) ? new Date(item.started*86400000).toISOString().slice(0,10) : ''))}" ${fixed?'disabled':''}></label>
    <label>Status<select name="status"><option value="" ${!item.status?'selected':''}>Forecast</option>${['risk','done','fixed'].map(s=>`<option value="${s}" ${item.status===s?'selected':''}>${s === 'risk'?'At risk':s === 'done'?'Done':'Fixed event'}</option>`).join('')}</select></label>
    <label>Commentary<textarea name="note">${esc(item.note)}</textarea></label>
    <p id="inspecterror" class="inspector-error" role="alert" hidden></p>
    <div class="form-actions"><button class="btn primary" type="submit">Save changes</button><button class="btn" type="button" id="inspectcancel">Cancel</button></div>
  </form>`;
  const names = list => list.map(l => l.label).join(', ');
  if(item.derived && !item.startBy && !Number.isInteger(item.started)) html += group(fact('Starts after', names(item.after || [])));
  if(!fixed && Number.isInteger(timing.started)){
    html += group(fact('Started', date(timing.started)) + (timing.valid && Number.isInteger(timing.elapsedDays) ? fact(done ? 'Actual duration' : 'Elapsed', duration(timing.elapsedDays)) : ''));
  }
  if(item.derived) html += group(fact('Takes', takesText(item.takes)));
  if(item.startBy){
    const gone = startGone(item, today), oddsGone = !item.startBy.single && item.startBy.p50Day < today;
    html += group(fact('Start by', date(item.startBy.p90Day) + (gone ? ' has passed' : '')) + (item.startBy.single ? '' : fact('Even odds if started', date(item.startBy.p50Day) + (gone && oddsGone ? ' has passed too' : ''))));
  }
  else html += group(fixed ? fact('Fixed event',finishDate(item)) : done ? fact('Actual finish',finishDate(item)) : fact('P50 finish',fmtItemDay(item,'p50')) + fact(item.single ? 'Uncertainty' : 'P90 finish',item.single ? 'Not recorded' : fmtItemDay(item,'p90')));
  if(timing.valid && !done && Number.isInteger(timing.p50DurationDays)) html += group(fact('Total calendar duration',`${approximate?'Approximately ':''}${duration(timing.p50DurationDays)} at P50${item.single?'':` · ${duration(timing.p90DurationDays)} at P90`}`));
  if(!item.derived && item.after?.length) html += group(fact('Comes after', names(item.after)));
  if(item.waiting?.length) html += group(fact('Then', names(item.waiting)));
  for(const sentence of derivedMechanism(item)) html += `<p class="inspector-note">${esc(sentence)}</p>`;
  if(item.deadline){
    const d = item.deadline;
    html += group(fact('Deadline', date(d.day) + (d.passed ? ' (has passed)' : '')) + fact('Formed as', gapPhrase(d) + ' (' + date(d.targetDay) + ')') +
      (item.startBy ? fact('Finish forecast', 'None: there is nothing to start from. It must start by the date above.') : d.passed ? '' : fact('Chance of finishing by it', d.dueToday ? 'Due today and still open' : chanceText(item)) + (writtenText(item) ? fact('As written', writtenText(item).replace(/^As written /, '')) : '')));
    if(!item.startBy && !d.passed) html += `<p class="inspector-note">${esc(againstDeadline(item))}.</p>`;
  }
  const lead = decisionLead(item,today);
  if(lead) html += group(fact('Decide by',date(lead.day)) + fact('Preparation lead',leadDuration(lead.leadDays)) + fact('Decision window',lead.state === 'closed'?'Closed':lead.state === 'today'?'Due today':'Open'));
  if(timing.issue) html += `<p class="inspector-error">${esc(timing.issue)}</p>`;
  if(item.status === 'risk') html += '<p class="inspector-note">At risk</p>';
  if(item.note) html += `<p class="inspector-note">${esc(item.note)}</p>`;
  return html + `<button class="btn inspector-edit" id="inspectedit" type="button">${actionIcon('edit')}Edit milestone</button>`;
}
