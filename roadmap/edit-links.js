/* Writing [needs: …] and [fixed: …] tags — loaded only when one of those editors is used. */
import {parseFixedDate, keyOk, ownerOk} from './parse.js';
import {headCut, replaceLineAt} from './edit-targets.js';

const LINK_DELIMITER = /\s->\s/;
/* a title is safe to write inside a bracket tag */
export const needTitleOk = t => !/[\n[\]]/.test(t) && !t.includes(' -- ') && !LINK_DELIMITER.test(t);
/* empty removes the date; anything else has to read as one */
export const validateFixed = v => !String(v ?? '').trim() || !!parseFixedDate(v);

/* ---- dependency tags: [needs: Title of another item] ----
   One edit writes, replaces or removes ALL of a line's needs tags (the field shows
   them together). Only the HEAD is touched, so a note that holds bracket-shaped text
   is never rewritten. A fresh tag lands after the [status]/[bet]/[if] run and before xN
   — "Lane: Title [status] [bet…] [if…] [needs…] xN -- note -> url". A title that
   matches no item is written all the same: parse warns, and the warning explains it. */
export function setNeeds(text, srcLine, titles){
  const refs = (titles || []).map(t => String(t).trim()).filter(Boolean);
  if(!refs.every(t => needTitleOk(t))) return text;
  const lines = text.split(/\r?\n/);
  if(srcLine < 0 || srcLine >= lines.length) return text;
  const [head, tail] = headCut(lines[srcLine]);
  const needsRe = /\s*\[\s*needs\s*:[^\]]*\]/gi;
  let stem = head.replace(needsRe, '').replace(/ {2,}/g, ' ').trimEnd();
  if(!refs.length) return head === stem ? text : replaceLineAt(lines, srcLine, stem + tail);
  const xm = stem.match(/\s+x\d+\s*$/i);
  const xtok = xm ? stem.slice(xm.index) : '';
  if(xm) stem = stem.slice(0, xm.index);
  return replaceLineAt(lines, srcLine, stem.trimEnd() + refs.map(t => ' [needs: ' + t + ']').join('') + xtok + tail);
}

/* ---- fixed date: [fixed: 2027-11-30] ----
   Always written as ISO, whatever the user typed. An existing tag is rewritten in place,
   a new one lands after the bracket run and before xN (beside [needs: …]); an empty
   value removes it; a value that does not read as a date changes nothing. */
export function setFixed(text, srcLine, value){
  const raw = String(value ?? '').trim();
  const when = raw ? parseFixedDate(raw) : null;
  if(raw && !when) return text;
  const lines = text.split(/\r?\n/);
  if(srcLine < 0 || srcLine >= lines.length) return text;
  const [head, tail] = headCut(lines[srcLine]);
  const fixedRe = /\s*\[\s*fixed\s*:[^\]]*\]/gi;
  const hadTag = /\[\s*fixed\s*:/i.test(head);
  if(hadTag && when){
    let done = false;
    const swapped = head.replace(fixedRe, m => done ? '' : (done = true, (/^\s/.test(m) ? ' ' : '') + '[fixed: ' + when.iso + ']'));
    return replaceLineAt(lines, srcLine, swapped.replace(/ {2,}/g, ' ').trimEnd() + tail);
  }
  let stem = head.replace(fixedRe, '').replace(/ {2,}/g, ' ').trimEnd();
  if(!when) return hadTag ? replaceLineAt(lines, srcLine, stem + tail) : text;
  const xm = stem.match(/\s+x\d+\s*$/i);
  const xtok = xm ? stem.slice(xm.index) : '';
  if(xm) stem = stem.slice(0, xm.index);
  return replaceLineAt(lines, srcLine, stem.trimEnd() + ' [fixed: ' + when.iso + ']' + xtok + tail);
}


/* ---- tracker key and owner: [key: LAN-101] [owner: Priya] ----
   One setter for both. An existing tag is rewritten where it stands, a fresh one lands after the bracket run and
   before xN, an empty value removes it, and a value the line could not hold (a space in a key, a bracket or a
   note/link marker in an owner) changes nothing. Only the head is touched. */
function setTag(text, srcLine, name, value, ok){
  const v = String(value ?? '').trim();
  if(v && !(ok(v) && !/[\r\n[\]]/.test(v))) return text;
  const lines = text.split(/\r?\n/);
  if(srcLine < 0 || srcLine >= lines.length) return text;
  const [head, tail] = headCut(lines[srcLine]);
  const re = new RegExp('\\s*\\[\\s*' + name + '\\s*:[^\\]]*\\]', 'gi');
  const had = new RegExp('\\[\\s*' + name + '\\s*:', 'i').test(head);
  if(had && v){
    let done = false;
    const swapped = head.replace(re, m => done ? '' : (done = true, (/^\s/.test(m) ? ' ' : '') + '[' + name + ': ' + v + ']'));
    return replaceLineAt(lines, srcLine, swapped.replace(/ {2,}/g, ' ').trimEnd() + tail);
  }
  let stem = head.replace(re, '').replace(/ {2,}/g, ' ').trimEnd();
  if(!v) return had ? replaceLineAt(lines, srcLine, stem + tail) : text;
  const xm = stem.match(/\s+x\d+\s*$/i);
  const xtok = xm ? stem.slice(xm.index) : '';
  if(xm) stem = stem.slice(0, xm.index);
  return replaceLineAt(lines, srcLine, stem.trimEnd() + ' [' + name + ': ' + v + ']' + xtok + tail);
}
export const setOwner = (text, srcLine, value) => setTag(text, srcLine, 'owner', value, ownerOk);
export const setKey = (text, srcLine, value) => setTag(text, srcLine, 'key', value, keyOk);
export const validateKey = v => !String(v ?? '').trim() || keyOk(String(v).trim());
export const validateOwner = v => !String(v ?? '').trim() || (ownerOk(String(v).trim()) && !/[[\]]/.test(v));
