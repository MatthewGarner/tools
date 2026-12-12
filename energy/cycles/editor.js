/* /cycles DSL language on the shared editor core. */
import {makeEditor, StreamLanguage, tags as t} from '../../assets/editor-common.js';
export {insertAndSelect} from '../../assets/editor-common.js';

const lang = StreamLanguage.define({
  token(stream){
    if(stream.sol()){
      if(stream.string.trim().startsWith('//')){ stream.skipToEnd(); return 'comment'; }
      if(stream.match(/^\s*(title|accent|palette|paper|ink|verdict|battery|spread|charge|second|drift|rte|fade|calendar|cycles|warranty|augment|discount)\s*:/i)) return 'keyword';
    }
    if(stream.match(/^\/\/.*$/)) return 'comment';
    /* a title or verdict is the author's prose: its words are not units */
    if(/^\s*(title|verdict)\s*:/i.test(stream.string)){ stream.skipToEnd(); return null; }
    /* every unit word the parser reads (energy/tests/editor-keys.test.mjs binds this list to it) */
    if(stream.match(/^(over|at|per|day|cycles?|years?|yrs?|MWh|GWh|MW|GW|£\/kWh|£\/MWh|%\/cycle|%\/yr)\b/i)) return 'atom';
    if(stream.match(/^-?\d+(\.\d+)?%?/)) return 'number';
    if(stream.match(/^\.\./)) return 'meta';
    stream.next();
    return null;
  },
  languageData: {commentTokens: {line: '//'}},
});

export const createEditor = makeEditor({lang,
  highlights: [
    {tag: t.atom, color: 'var(--muted)', fontWeight: '600'},
    {tag: t.number, color: 'var(--st-done)', fontWeight: '600'},
    {tag: t.meta, color: 'var(--muted)'},
  ]});
