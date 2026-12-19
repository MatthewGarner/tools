/* Timeline DSL language on the shared editor core. */
import {makeEditor, StreamLanguage, tags as t} from '../assets/editor-common.js';
export {insertAndSelect} from '../assets/editor-common.js';
import {STATUSES, parseLead, parseStarted} from './parse.js';
import {parseBefore, parseTakes} from './derive.js';

// A name may resolve on a later line. Colour the local syntax here, and
// leave missing references and cycles to the full model diagnostics.
function knownTag(tag){
  if(STATUSES.includes(tag)) return true;
  const [,key,value] = tag.match(/^([a-z]+)\s*:\s*(.*)$/) || [];
  switch(key){
    case 'lead': return parseLead(value) !== null;
    case 'started': return parseStarted(value) !== null;
    case 'after': return !!value;
    case 'before': return parseBefore(value).ok;
    case 'takes': return parseTakes(value).ok;
    default: return false;
  }
}

const lang = StreamLanguage.define({
  token(stream){
    if(stream.sol()){
      const line = stream.string.trim();
      if(line.startsWith('//')){ stream.skipToEnd(); return 'comment'; }
      if(/^(title|palette|accent|paper|ink|font|style|today|verdict)\s*:/i.test(line)){
        stream.match(/^\s*[a-z]+\s*:/i); return 'keyword';
      }
      const lane = stream.match(/^\s*[^:\[\d][^:\[]*?:\s/, true);
      if(lane) return 'labelName';
    }
    if(stream.match(/^\d{4}-\d{2}(-\d{2})?/)) return 'number';
    if(stream.match(/^\.\./)) return 'meta';
    if(stream.match(/^\[[^\]]+\]/)){
      const tag = stream.current().slice(1, -1).trim().toLowerCase();
      return knownTag(tag) ? 'atom' : 'invalid';
    }
    if(stream.match(/^\/\/.*$/)) return 'comment';
    stream.next();
    return null;
  },
  languageData: {commentTokens: {line: '//'}},
});

export const createEditor = makeEditor({lang,
  highlights: [
    {tag: t.labelName, color: 'var(--muted)', fontWeight: '600'},
    {tag: t.number, color: 'var(--st-done)', fontWeight: '600'},
    {tag: t.atom, color: 'var(--accent-ink)', fontWeight: '600'},
    {tag: t.invalid, color: 'var(--err)'},
    {tag: t.meta, color: 'var(--muted)'},
  ]});
