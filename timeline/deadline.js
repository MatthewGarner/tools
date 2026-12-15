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

export const chanceText = it => it.deadline && it.deadline.p != null && !it.deadline.passed && !it.deadline.dueToday ? approx(pc(it.deadline.p)) : '';
/* the chance before today's condition, only where it reads differently */
export const writtenText = it => {
  const d = it.deadline;
  return d && d.written != null && !d.passed && !d.dueToday && !it.startBy && approx(pc(d.written)) !== chanceText(it) ? 'As written ' + approx(pc(d.written)) + ', including days already past' : '';
};

/* a start-by date that is already behind today (strictly: on the day itself there is still the day) */
export const startGone = (it, today) => !!it.startBy && today != null && it.startBy.p90Day < today;
const oddsGone = (it, today) => !it.startBy.single && it.startBy.p50Day < today;

/* The lines every surface prints under a milestone: short, each one whole, so none breaks mid-phrase. Line 1 is the
   figure; the last line may be as long as a milestone name. `today` is the page's own effective today. */
export function dueLines(it, today){
  const d = it.deadline;
  if(!d) return [];
  if(d.passed) return ['Deadline ' + fmtDay(d.day) + ' has passed', gapPhrase(d)];
  if(d.dueToday) return ['Due today, ' + fmtDay(d.day), gapPhrase(d)];
  if(startGone(it, today)) return ['Start by ' + fmtDay(it.startBy.p90Day) + ' has passed', 'to ' + finishPhrase(d), ...(it.startBy.single ? [] : [oddsGone(it, today)
    ? 'even-odds date ' + short(it.startBy.p50Day, it.startBy.p90Day) + ' has passed too' : short(it.startBy.p50Day, it.startBy.p90Day) + ' still gives even odds'])];
  if(it.startBy) return ['Start by ' + fmtDay(it.startBy.p90Day), 'to ' + finishPhrase(d), ...(it.startBy.single ? [] : [short(it.startBy.p50Day, it.startBy.p90Day) + ' gives even odds'])];
  return [chanceText(it) + ' to finish by ' + fmtDay(d.day), ...(writtenText(it) ? [writtenText(it)] : []), gapPhrase(d)];
}

/* one sentence for the Deadlines list (and the verdict), worst first */
export function deadlineSentence(it, today){
  const d = it.deadline;
  if(d.passed) return it.label + ': deadline ' + fmtDay(d.day) + ' has passed (' + gapPhrase(d) + ').';
  if(d.dueToday) return it.label + ': due today, ' + fmtDay(d.day) + ' (' + gapPhrase(d) + ').';
  if(startGone(it, today)){
    const odds = it.startBy.single ? '' : '; ' + (oddsGone(it, today) ? 'the even-odds date, ' + short(it.startBy.p50Day, it.startBy.p90Day) + ', has passed too' : short(it.startBy.p50Day, it.startBy.p90Day) + ' still gives even odds');
    return it.label + ': start by ' + fmtDay(it.startBy.p90Day) + ' has passed (to ' + finishPhrase(d) + odds + ').';
  }
  if(it.startBy) return it.label + ': start by ' + fmtDay(it.startBy.p90Day) + ' to ' + finishPhrase(d) + (it.startBy.single ? '' : ' (' + short(it.startBy.p50Day, it.startBy.p90Day) + ' gives even odds)') + '.';
  return it.label + ': ' + chanceText(it) + ' to finish by ' + fmtDay(d.day) + ' (' + gapPhrase(d) + (writtenText(it) ? '; ' + writtenText(it).replace(/^A/, 'a') : '') + ').';
}
export const deadlineItems = model => model.items.filter(it => it.deadline);
/* Worst first, one ranking for the list and the verdict: what has gone (a deadline or a start-by behind today) in source
   order, then the lowest chance, then the start-by dates still ahead, soonest first. */
function rankedDeadlines(model, today){
  const list = deadlineItems(model);
  const byLine = (a, b) => a.srcLine - b.srcLine;
  const isGone = it => it.deadline.passed || startGone(it, today);
  return {list,
    gone: list.filter(isGone).sort(byLine),
    chance: list.filter(it => !it.startBy && !isGone(it)).sort((a, b) => a.deadline.p - b.deadline.p || byLine(a, b)),
    ahead: list.filter(it => it.startBy && !isGone(it)).sort((a, b) => a.startBy.p90Day - b.startBy.p90Day || byLine(a, b))};
}
export function deadlineSentences(model, today){
  const r = rankedDeadlines(model, today);
  return [...r.gone, ...r.chance, ...r.ahead].map(it => deadlineSentence(it, today));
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

/* Where the [before:] commitments stand today, worst first. Gone = the deadline, or the start-by date, is already behind
   us; then the lowest chance; then the earliest start-by still ahead (it has no chance to rank by). */
export function deadlineStanding(model, today){
  const {list, gone, chance, ahead} = rankedDeadlines(model, today);
  if(!list.length) return null;
  const worst = gone[0] || chance[0] || ahead[0];
  const kind = gone[0] ? (worst.deadline.passed ? 'passed' : 'startPassed') : chance[0] ? 'chance' : 'startBy';
  return {count: list.length, gone: gone.length, worst, kind, tightest: chance[0] ? (chance[0].deadline.dueToday ? 'due today' : pc(chance[0].deadline.p)) : '', tightestP: chance[0] ? chance[0].deadline.p : null, startBy: ahead[0] ? fmtDay(ahead[0].startBy.p90Day) : ''};
}

/* the sentence and the one figure the verdict quotes for the worst commitment (the Deadlines list's own words) */
export function worstDeadlineLine(st, today){
  const it = st.worst, d = it.deadline;
  return {line: deadlineSentence(it, today), fig: st.kind === 'passed' ? fmtDay(d.day) : st.kind === 'chance' ? (d.dueToday ? 'Due today' : pc(d.p)) : fmtDay(it.startBy.p90Day)};
}

/* "3 deadlines, tightest 75%": the short form of where the commitments stand */
export function deadlineCount(st, {approxFig = false} = {}){
  if(!st) return '';
  const bits = [st.count + (st.count === 1 ? ' deadline' : ' deadlines')];
  if(st.gone) bits.push(st.gone + ' passed');
  if(st.tightest) bits.push('tightest ' + (approxFig ? approx(st.tightest) : st.tightest));
  else if(!st.gone && st.startBy) bits.push('start by ' + st.startBy);
  return bits.join(', ');
}
export function deadlineSummary(model, today){
  const st = deadlineStanding(model, today);
  return st ? 'Forecast analysis: ' + deadlineCount(st) : 'Forecast analysis';
}
