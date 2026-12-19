import {makeEditor, StreamLanguage, tags as t} from '../assets/editor-common.js';
export {applyLineOps} from '../assets/editor-common.js';

const lang = StreamLanguage.define({
  token(stream){
    if(stream.sol()){
      const line = stream.string.trim();
      if(line.startsWith('//')){ stream.skipToEnd(); return 'comment'; }
      if(/^(title|date|today|style|verdict|palette|accent|paper|ink)\s*:/i.test(line)){
        stream.match(/^\s*[a-z]+\s*:/i); return 'keyword';
      }
      if(/^decision\s+[a-z0-9-]+\s*:/i.test(line)){
        stream.match(/^\s*decision\s+[a-z0-9-]+\s*:/i); return 'heading';
      }
      if(/^\s+(close-out|review|retirement)\s*:/i.test(stream.string)){
        stream.match(/^\s*(close-out|review|retirement)\s*:/i); return 'heading';
      }
      if(/^\s{2}(question|signal|reading|learn|enough|owner|answer-by|when|assume|answer)\s*:/i.test(stream.string)){
        stream.match(/^\s*(question|signal|reading|learn|enough|owner|answer-by|when|assume|answer)\s*:/i);
        return 'meta';
      }
      if(/^\s{4,}(basis-kind|carry-forward|decision-use|claim|scope|review-by|reconsider-if|next-check|prior-claim|prior-scope|new-observation|new-scope|relation|reviewed-on|reason|retired-on)\s*:/i.test(stream.string)){
        stream.match(/^\s*(basis-kind|carry-forward|decision-use|claim|scope|review-by|reconsider-if|next-check|prior-claim|prior-scope|new-observation|new-scope|relation|reviewed-on|reason|retired-on)\s*:/i);
        return 'meta';
      }
    }
    if(stream.match(/^\[(?:done|doing|risk|blocked)\]/i)) return 'atom';
    if(stream.match(/^\[(?:if|unless)\s+[^\]]+\]/i)) return 'meta';
    if(stream.match(/^\/\/.*$/)) return 'comment';
    stream.next();
    return null;
  },
  languageData: {commentTokens: {line: '//'}},
});
export const createEditor = makeEditor({lang, indentBar:true, highlights:[
  {tag:t.heading, color:'var(--accent-ink)', fontWeight:'700'},
  {tag:t.atom, color:'var(--st-doing)', fontWeight:'600'},
  {tag:t.meta, color:'var(--muted)', fontWeight:'600'},
]});
