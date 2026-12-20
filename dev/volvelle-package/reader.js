import {fences} from '../../volvelle/diagrams/fences.js';
import {parseFence,load} from '../../volvelle/v1.js';
import {createReader} from '../volvelle-markdown/reader.js';

export const {mount,mountFigure,enhance}=createReader(parseFence,async tool=>{
 if(fences.includes(tool))return (await import('../volvelle-markdown/diagram.js')).paintDiagram;
 if(tool==='calculation')return (await import('../../volvelle/metric-decision-view.js')).paintCalculation;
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
