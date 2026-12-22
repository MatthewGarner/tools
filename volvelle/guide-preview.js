import {modules} from './families.js';
import {scanFences} from '../assets/figure-fence.js';
import {calculationInfo,calculationTypes} from './metric-info.js';

// A lesson loads its own grammar. Opening the metric example doesn't
// require a decision tree, and a standalone diagram never loads either.
export async function loadGuide(tool){
 if(Object.hasOwn(modules,tool)){
  const [{load}]=await Promise.all([import('./v1.js'),modules[tool]()]);
  return load(tool);
 }
 if(!calculationTypes.includes(tool)){
  const {parse,render}=await import('./diagrams/index.js');
  return {render:({source},{width,dark,measure})=>({
   svg:render(parse('volvelle-'+tool,source),width,dark?'dark':'light',measure)
  })};
 }
 if(tool==='metrics'){
  const [{calculate},{drawMetric}]=await Promise.all([import('./metrics.js'),import('./metric-view.js')]);
  return calculationReader(tool,calculate,drawMetric);
 }
 const [{resolveCalculations},{drawCalculation}]=await Promise.all([
  import('./metric-decision.js'),import('./metric-decision-view.js')
 ]);
 return calculationReader(tool,resolveCalculations,drawCalculation);
}

function calculationReader(tool,resolve,draw){
 return {
  calculations(source){
   const {blocks}=scanFences(source,calculationInfo);
   if(blocks.length>32)throw Error('Use up to 32 calculations per note.');
   if(tool==='metrics'&&blocks.some(({figure})=>figure.tool==='decision'))
    throw Error('Choose Linked decision to preview a note that includes decisions.');
   if(!blocks.some(({figure})=>figure.tool===tool))
    throw Error(tool==='metrics'?'Include a volvelle-metrics block in your Markdown.':'Include a volvelle tree with a link, a goal, a plan or a test.');
   const records=blocks.map(({figure})=>tool==='metrics'?figure.source:figure);
   return resolve(new Map([['',records]]));
  },
  draw
 };
}
