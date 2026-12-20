import {parseFence,load} from '../../volvelle/v1.js';
import {createReader} from '../volvelle-markdown/reader.js';

export const {mount,mountFigure}=createReader(parseFence,async tool=>{
 const [engine,{paint},interaction]=await Promise.all([
  load(tool),
  import('../volvelle-markdown/paint.js'),
  tool==='roadmap'?import('../volvelle-markdown/roadmap.js'):
   tool==='timeline'?import('../volvelle-markdown/timeline.js'):
   tool==='why'?import('../volvelle-markdown/why.js'):
   tool==='wardley'?import('../volvelle-markdown/wardley.js'):
   tool==='paths'?import('../volvelle-markdown/paths.js'):
   tool==='map'?import('../volvelle-markdown/map.js'):
   tool==='bets'?import('../volvelle-markdown/bets.js'):
   tool==='case'?import('../volvelle-markdown/case.js'):
   tool==='tree'?import('../volvelle-markdown/tree.js'):null
 ]);
 return (host,figure,fail)=>paint(host,figure,engine.render,interaction,fail,null,engine);
});

// Use the complete opening info string when available. Highlighters often
// keep only a language class, so volvelle-TOOL also works as a single word.
export function enhance(root=document){
 const undo=[];
 for(const code of root.querySelectorAll('pre > code:only-child')){
  const pre=code.parentElement;
  const alias=[...code.classList].find(c=>/^language-volvelle-/.test(c));
  const info=(code.dataset.info??pre.dataset.info??alias?.slice('language-'.length)??'').trim();
  if(!/^(?:volvelle(?:-|\s)|dsl\s+tool=)/.test(info))continue;
  const host=code.ownerDocument.createElement('div');
  if(pre.id)host.id=pre.id;
  pre.replaceWith(host);
  const dispose=mount(host,info,code.textContent);
  // Restore the original highlighted DOM and any listeners on disposal.
  undo.push(()=>{dispose();host.replaceWith(pre)});
 }
 return ()=>{for(const restore of undo.splice(0))restore()};
}
