/* Why DSL language on the shared editor core. */
import {makeEditor, StreamLanguage, tags as t} from '../assets/editor-common.js';
import {findStatusTag} from './parse.js';

const lang = StreamLanguage.define({
  token(stream){
    if(stream.sol()){
      const line = stream.string.trim();
      if(line.startsWith('//')){ stream.skipToEnd(); return 'comment'; }
      if(/^(title|palette|accent|paper|ink|verdict)\s*:/i.test(line)){
        stream.match(/^\s*[a-z]+\s*:/i); return 'keyword';
      }
      if(/^outcome\s*:/i.test(line)){ stream.match(/^\s*outcome\s*:/i); return 'heading'; }
      if(stream.match(/^\s*\?/)) return 'meta';
    }
    /* only the bracket the parser takes as the status is coloured; any other is label text */
    if(stream.peek() === '['){
      const tag = findStatusTag(stream.string);
      if(tag && tag.index === stream.pos){ stream.match(/^\[[^\]]+\]/); return tag.raw.toLowerCase() === 'broken' ? 'invalid' : 'atom'; }
    }
    stream.next();
    return null;
  },
  languageData: {commentTokens: {line: '//'}},
});

export const createEditor = makeEditor({lang, indentBar: true,
  highlights: [
      {tag: t.heading, color: 'var(--accent-ink)', fontWeight: '700'},
      {tag: t.atom, color: 'var(--st-done)', fontWeight: '600'},
      {tag: t.invalid, color: 'var(--err)', fontWeight: '600'},
      {tag: t.meta, color: 'var(--muted)'},
    ]});
