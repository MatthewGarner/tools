import {fmt} from './series.js';
/* Numbers the Energy text pages (Risk, Cycles) do not read whole. One decision, applied by both
   parsers: scientific notation is NOT accepted (1e3, 9e1, 1e999), nor is a thousands comma (5,000),
   a decimal comma (1,5), a doubled sign (--5), a doubled percent (50%%), a k on a figure (5k) or a number with more than
   15 digits. A line carrying any of them is not used, and the warning says what was written and the
   form that is read. Half-reading them ("1e3" as 1, "5,000" as 5) drew a plan the author never
   wrote. No DOM. */
/* a figure starts here: not inside a word, and not after a single "." (the dot of 30.5), but after ".." is fine */
const B = '(?<!\\w|[^.]\\.)';
const SCI = new RegExp(B + '(\\d+(?:\\.\\d+)?[eE][+-]?\\d+)(?!\\d|\\.\\d)');
const DECIMAL_COMMA = new RegExp(B + '(\\d+,\\d{1,2})(?!\\d|\\.\\d)');
const COMMA = new RegExp(B + '(\\d{1,3}(?:,\\d{3})+(?:\\.\\d+)?)(?!\\d|\\.\\d)');
const DOUBLE_SIGN = /(?<!\d)([-–]{2,}\d+(?:\.\d+)?)/;
const DOUBLE_PCT = /(\d+(?:\.\d+)?%{2,})/;
const K_FIGURE = new RegExp(B + '(\\d+(?:\\.\\d+)?[kK])(?![\\w])');
const LONG = new RegExp(B + '(\\d{16,}(?:\\.\\d+)?)(?!\\d|\\.\\d)');

const plain = n => n.toLocaleString('en-GB', {useGrouping: false, maximumFractionDigits: 12});
export function oddNumber(text, {allowK = false} = {}){
  const s = String(text);
  let m;
  if((m = s.match(SCI))){
    const n = Number(m[1]);
    return {token: m[1], say: Number.isFinite(n) && Math.abs(n) < 1e15 ? plain(n) : 'the number out in full, under 15 digits'};
  }
  if((m = s.match(COMMA))) return {token: m[1], say: m[1].replace(/,/g, '')};
  if((m = s.match(DECIMAL_COMMA))) return {token: m[1], say: m[1].replace(',', '.')};
  if((m = s.match(DOUBLE_SIGN))) return {token: m[1], say: m[1].replace(/^[-–]+/, '-') + ' (one minus sign)'};
  if((m = s.match(DOUBLE_PCT))) return {token: m[1], say: m[1].replace(/%+$/, '%')};
  if(!allowK && (m = s.match(K_FIGURE))) return {token: m[1], say: plain(parseFloat(m[1]) * 1000) + ' (the figure in full, no k)'};
  if((m = s.match(LONG))) return {token: m[1], say: 'a figure under 15 digits'};
  return null;
}
/* the warning's tail: what was written, what is read */
export const notReadSaid = odd => odd.token + ' is not a number that the tool reads. Write ' + odd.say;

/* A number as a warning or label prints it: never Infinity, NaN or an exponent. Ordinary figures keep
   four significant digits; the very large and the very small are said in words. */
export function say(n, digits = 4){
  const v = Number(n);
  if(Number.isNaN(v)) return 'a number that cannot be shown';
  if(v === 0) return '0';
  const sign = v < 0 ? '-' : '', a = Math.abs(v);
  if(a >= 1e15) return sign + 'over 1,000,000,000,000,000';
  if(a < 1e-6) return sign + 'under 0.000001';
  return String(Number(v.toPrecision(digits)));
}

/* assets/series.js fmt(), without the two places it prints an exponent: below 0.001 (1.4e-4) and above
   a quadrillion. Tiny figures show as 4 decimal places (or 0), huge ones as "over 1,000T". */
export function fmtShown(v){
  if(!Number.isFinite(v)) return fmt(v);
  const a = Math.abs(v);
  if(a >= 1e15) return (v < 0 ? '−' : '') + 'over 1,000T';
  if(a > 0 && a < 0.001) return a < 0.00005 ? '0' : (v < 0 ? '−' : '') + String(Number(a.toFixed(4)));
  return fmt(v);
}

/* A number for a label: four significant digits, never an exponent. A tiny figure is written out in
   decimals (0.0000000001), a huge one is said in words (say()). */
export function plainNum(v, digits = 4){
  const n = Number(v);
  if(!Number.isFinite(n)) return say(n);
  const s = String(Number(n.toPrecision(digits)));
  if(!/e/i.test(s)) return s;
  const a = Math.abs(n);
  if(a < 1) return Number(n.toPrecision(digits)).toFixed(Math.min(20, Math.ceil(-Math.log10(a)) + digits)).replace(/0+$/, '').replace(/\.$/, '');
  return say(n);
}
