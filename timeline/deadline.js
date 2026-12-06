/* [before: Label] in words. Pure; every surface (row, readout, inspector, Markdown) reads its sentence from here, so the
   wording cannot drift between them. A deadline is a fixed date minus an optional gap; with a forecast it carries the
   chance of finishing by it (item.deadline.p), without one it carries a start-by date (item.startBy). */
import {fmtDay} from './parse.js';
import {duration} from './duration.js';

/* A probability model never prints a bare 0% or 100%: the same caps the readout uses everywhere. */
export const pc = p => {
  const r = Math.round(p * 100);
  if(r >= 100) return '>99%';
  if(r <= 0) return '<1%';
  return r + '%';
};
export const approx = s => /^[<>]/.test(s) ? s : '≈ ' + s;     // never "≈ <1%"

const days = n => Math.abs(n) + (Math.abs(n) === 1 ? ' day' : ' days');
/* "2 weeks before Publisher conference", or "the day of Publisher conference" when there is no gap */
export const gapPhrase = d => d.gapDays ? duration(d.gapDays) + ' before ' + d.targetLabel : 'the day of ' + d.targetLabel;
const finishPhrase = d => d.gapDays ? 'finish ' + duration(d.gapDays) + ' before ' + d.targetLabel : 'finish by ' + d.targetLabel;
/* the same day without its year when it is in the same year as the other one, so "12 Jun 2027; 19 Jun gives even odds" */
const short = (day, ref) => fmtDay(day).replace(/ \d{4}$/, '') + (new Date(day * 86400000).getUTCFullYear() === new Date(ref * 86400000).getUTCFullYear() ? '' : fmtDay(day).slice(-5));

export const chanceText = it => it.deadline && it.deadline.p != null && !it.deadline.passed ? approx(pc(it.deadline.p)) : '';

/* The lines every surface prints under a milestone: short, each one whole, so none breaks mid-phrase. Line 1 is the
   figure; the last line may be as long as a milestone name. */
export function dueLines(it){
  const d = it.deadline;
  if(!d) return [];
  if(d.passed) return ['Deadline ' + fmtDay(d.day) + ' has passed', gapPhrase(d)];
  if(it.startBy) return ['Start by ' + fmtDay(it.startBy.p90Day), 'to ' + finishPhrase(d), ...(it.startBy.single ? [] : [short(it.startBy.p50Day, it.startBy.p90Day) + ' gives even odds'])];
  return [chanceText(it) + ' to finish by ' + fmtDay(d.day), gapPhrase(d)];
}

/* one sentence for the Deadlines list, worst first */
export function deadlineSentence(it){
  const d = it.deadline;
  if(d.passed) return it.label + ': deadline ' + fmtDay(d.day) + ' has passed (' + gapPhrase(d) + ').';
  if(it.startBy) return it.label + ': start by ' + fmtDay(it.startBy.p90Day) + ' to ' + finishPhrase(d) + (it.startBy.single ? '' : ' (' + short(it.startBy.p50Day, it.startBy.p90Day) + ' gives even odds)') + '.';
  return it.label + ': ' + chanceText(it) + ' to finish by ' + fmtDay(d.day) + ' (' + gapPhrase(d) + ').';
}
export const deadlineItems = model => model.items.filter(it => it.deadline);
export function deadlineSentences(model){
  const list = deadlineItems(model);
  const rank = it => it.deadline.passed ? -1 : it.deadline.p;
  const forecast = list.filter(it => !it.startBy).sort((a, b) => rank(a) - rank(b) || a.srcLine - b.srcLine);
  return [...forecast, ...list.filter(it => it.startBy)].map(deadlineSentence);
}

/* where the P50 and P90 sit against the deadline, in days */
export function againstDeadline(it){
  const d = it.deadline;
  if(!d || it.startBy || d.passed) return '';
  const side = (name, day) => {
    const gap = d.day - day;
    return name + ' is ' + (gap === 0 ? 'on it' : days(gap) + (gap > 0 ? ' inside it' : ' past it'));
  };
  return it.single ? side('The finish', it.p50) : side('P50', it.p50) + '; ' + side('P90', it.p90);
}
