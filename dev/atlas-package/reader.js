import {parseFence,load} from '../../atlas/v1.js';
import {createReader} from '../atlas-markdown/reader.js';

export const {mount,mountFigure}=createReader(parseFence,async tool=>{
 const [{render},{paint},interaction]=await Promise.all([
  load(tool),
  import('../atlas-markdown/paint.js'),
  tool==='roadmap'?import('../atlas-markdown/roadmap.js'):
   tool==='timeline'?import('../atlas-markdown/timeline.js'):
   tool==='why'?import('../atlas-markdown/why.js'):
   tool==='wardley'?import('../atlas-markdown/wardley.js'):
   tool==='paths'?import('../atlas-markdown/paths.js'):
   tool==='map'?import('../atlas-markdown/map.js'):
   tool==='bets'?import('../atlas-markdown/bets.js'):
   tool==='case'?import('../atlas-markdown/case.js'):
   tool==='tree'?import('../atlas-markdown/tree.js'):null
 ]);
 return (host,figure,fail)=>paint(host,figure,render,interaction,fail);
});

// Use the complete opening info string when available. Highlighters often
// keep only a language class, so atlas-TOOL also works as a single word.
export function enhance(root=document){
 const undo=[];
 for(const code of root.querySelectorAll('pre > code:only-child')){
  const pre=code.parentElement;
  const alias=[...code.classList].find(c=>/^language-(?:volvelle|atlas)-/.test(c));
  const info=(code.dataset.info??pre.dataset.info??alias?.slice('language-'.length)??'').trim();
  if(!/^(?:(?:volvelle|atlas)(?:-|\s)|dsl\s+tool=)/.test(info))continue;
  const host=code.ownerDocument.createElement('div');
  if(pre.id)host.id=pre.id;
  pre.replaceWith(host);
  const dispose=mount(host,info,code.textContent);
  // Restore the original highlighted DOM and any listeners on disposal.
  undo.push(()=>{dispose();host.replaceWith(pre)});
 }
 return ()=>{for(const restore of undo.splice(0))restore()};
}
