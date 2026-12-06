/* Pure calendar-day arithmetic for /paths sources. No clock: callers pass the day. */

const DAY = 86400000;
const ISO = /^(\d{4})-(\d{2})-(\d{2})$/;

const utc = date => {
  const m = ISO.exec(date);
  return m ? Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : NaN;
};

export function addDays(date, days){
  const at = utc(date);
  return Number.isNaN(at) ? date : new Date(at + days * DAY).toISOString().slice(0, 10);
}

export function daysBetween(from, to){
  return Math.round((utc(to) - utc(from)) / DAY);
}

/* Move every YYYY-MM-DD in a source by the whole days between two dates, so an example written to
   show a state on its authoring day shows the same state on any day. */
export function shiftDates(source, authoredOn, today){
  const days = daysBetween(authoredOn, today);
  if(!Number.isFinite(days)) return source;
  return String(source).replace(/\b\d{4}-\d{2}-\d{2}\b/g, date => addDays(date, days));
}

/* Is `text` the `example` as made on some other day? Every date in it moved by the same whole days (shiftDates), and
   nothing else differs. One date moved alone, or one character typed, is an edit and is not. */
const DATE = /\b\d{4}-\d{2}-\d{2}\b/;
export function isExampleOfAnotherDay(text, example){
  text = String(text); example = String(example);
  if(text === example) return true;
  const from = DATE.exec(example)?.[0], to = DATE.exec(text)?.[0];
  return !!from && !!to && shiftDates(example, from, to) === text;
}
