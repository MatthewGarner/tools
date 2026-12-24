/* The one reader for typed numbers and ranges. Tree, Bets, Rank, Fermi and the Volvelle figures all use it, so the
   same text means the same amount in each. A tool decides what it allows (a negative stake, a reversed range), never
   how a number is spelled.
   Digits may be grouped by commas (1,500 or 1,50,000), by spaces (1 500) or by underscores. A comma is never a
   decimal point: "1,5" could be 1.5 or 15, so it isn't read. */
export const SCALE = {k: 1e3, m: 1e6, b: 1e9, t: 1e12};
const GROUPED = /^(?:\d+(?:_\d+)*|\d{1,3}(?:,\d{3})+|\d{1,2}(?:,\d{2})+,\d{3}|\d{1,3}(?:[ \u00a0\u202f]\d{3})+)?(?:\.(?:\d+(?:_\d+)*)?)?$/;
const AMOUNT = /^(-?)\s*([£$€]?)\s*(-?)\s*([\d.][\d.,_ \u00a0\u202f]*)(?:e([-+]?\d+))?\s*([kmbt]|%)?\s*([£$€]?)$/i;
const hyphens = text => String(text ?? '').replace(/[−–—]/g, '-').trim();

/* digits only, no sign, currency or letter → number, or NaN */
export function readDigits(text){
  return /\d/.test(text) && GROUPED.test(text) ? parseFloat(text.replace(/[,_\s]/g, '')) : NaN;
}

/* → {n, text, suffix, percent, symbol, value} or null. `n` is the number typed, `text` its digits as
   written, and `value` includes its letter. A % is
   reported, not applied. T is read only with {trillions: true}, because "5t" elsewhere is as likely to be tonnes. */
export function readAmount(typed, {trillions = false} = {}){
  const m = hyphens(typed).match(AMOUNT);
  if(!m || m[1] && m[3] || m[2] && m[7]) return null;
  const digits = readDigits(m[4].trim()), percent = m[6] === '%', suffix = percent ? '' : (m[6] || '').toLowerCase();
  const symbol = m[2] || m[7];
  if(!Number.isFinite(digits) || percent && symbol || suffix === 't' && !trillions) return null;
  const minus = m[1] || m[3], text = minus + m[4].trim() + (m[5] ? 'e' + m[5] : '');
  const n = (minus ? -1 : 1) * (m[5] ? parseFloat(digits + 'e' + m[5]) : digits), value = n * (SCALE[suffix] || 1);
  return Number.isFinite(value) ? {n, text, suffix, percent, symbol, value} : null;
}

/* Two ends → [low, high] as written, or null. A letter or % on the second alone covers both while that still reads low
   to high: "800-900k" is 800k to 900k, and "500-2k" is 500 to 2,000. */
export function readEnds(first, second, options){
  const a = readAmount(first, options), b = readAmount(second, options);
  if(!a || !b) return null;
  if(!a.suffix && !a.percent && a.n <= b.n){
    if(b.suffix){ a.suffix = b.suffix; a.value = a.n * SCALE[b.suffix]; }
    a.percent = b.percent;
  }
  return [a, b];
}

/* "5k", "5k-10k", "5k – 10k" or "5k to 10k" → [amount] or [first, second], in the order written; null if unread */
export function readAmounts(text, options){
  const s = hyphens(text), one = readAmount(s, options);
  if(one) return [one];
  const words = s.split(/\s+to\s+/i);
  if(words.length > 1) return words.length === 2 ? readEnds(words[0], words[1], options) : null;
  for(let i = s.indexOf('-', 1); i > 0; i = s.indexOf('-', i + 1)){
    const ends = readEnds(s.slice(0, i), s.slice(i + 1), options);
    if(ends) return ends;
  }
  return null;
}
