// Only the tools in this document need an engine. A reading session needs
// no CodeMirror languages. Keep these two caches independent so opening an
// editor after reading can reuse the drawing and add only its authoring code.
import {modules} from './families.js';

// Begin fetching deep drawing dependencies alongside their adapter. These
// are already static imports of that family, including in read-only mode.
// Keep side effects, language support and other families out of this list.
const article=()=>import('./article-drawing.js');
const face=()=>import('/assets/face.js');
const drawings={
 why:()=>[article(),face(),import('/why/causal-shared.js'),import('/why/causal-field.js'),
  import('/why/render-causal-field.js'),import('/why/render-delivery-lens.js')],
 map:()=>[face(),import('/map/zone-map.js'),import('/map/readout.js'),import('./map-article.js'),import('./map-reader.js')],
 paths:()=>[face(),import('/assets/verdict-svg.js'),import('/paths/render-tree.js'),
  import('/paths/parse.js'),import('/paths/project.js'),import('/paths/explore.js')],
 roadmap:()=>[article(),import('/roadmap/edit-targets.js'),import('/roadmap/chapter-layout.js'),
  import('/roadmap/chapter-paint.js'),import('/roadmap/chapter-svg.js')],
 timeline:()=>[article(),import('/timeline/observatory.js'),import('/timeline/render.js'),
  import('/timeline/forecast/forecast.js'),import('/timeline/forecast/chart.js')],
 tree:()=>[article(),face(),import('/tree/layout.js'),import('/tree/render.js'),import('/tree/render-density.js')],
 wardley:()=>[article(),face(),import('/wardley/render-field.js')],
 bets:()=>[article(),face(),import('/bets/format.js'),import('/bets/paint.js'),import('/bets/sim-memo.js'),import('/bets/render.js')],
 case:()=>[article(),import('/case/planning-context.js'),import('/case/render.js')]
};

const languages={
 why:()=>import('/why/editor.js'),
 map:()=>import('/map/editor.js'),
 paths:()=>import('/paths/editor.js'),
 roadmap:()=>import('/roadmap/editor.js'),
 timeline:()=>import('/timeline/editor.js'),
 tree:()=>import('/tree/editor.js'),
 wardley:()=>import('/wardley/editor.js'),
 bets:()=>import('/bets/editor.js'),
 case:()=>import('/case/editor.js')
};
const features={
 why:()=>[import('/why/face-house.js'),import('/why/edit-targets.js'),import('/why/parse.js')],
 map:()=>[import('/map/face-house.js'),import('./map-studio.js'),import('/map/edit-targets.js'),import('/map/zones.js')],
 paths:()=>[import('/paths/face-house.js'),import('./ripple.js'),import('./path-reader.js')],
 roadmap:()=>[import('/roadmap/parse.js')],
 tree:()=>[import('/tree/face-house.js')],
 wardley:()=>[import('/wardley/face-house.js')],
 bets:()=>[import('/bets/face-house.js')]
};
const models=new Map(),authors=new Map(),engines=new Map();
export const helpers=Object.create(null),editors=Object.create(null),comparable=new Set();
export const forTool=tool=>engines.get(tool);
export const ready=(tool,editing)=>engines.has(tool)&&(!editing||!!editors[tool]);
export const check=(f,c)=>forTool(f.tool).check(f,c);
export const render=(f,c)=>forTool(f.tool).render(f,c);
export const reviseItem=(f,i,field,value)=>forTool(f.tool).reviseItem(f,i,field,value);

function once(cache,tool,start){
 if(!cache.has(tool))cache.set(tool,start().catch(error=>{cache.delete(tool);throw error}));
 return cache.get(tool);
}
export function prepare(tool,editing=false){
 if(!Object.hasOwn(modules,tool))throw Error('Unknown tool “'+tool+'”.');
 const api=helpers[tool]??={};
 const model=once(models,tool,async()=>{
  // The adapter itself reports an unavailable dependency.
  Promise.all(drawings[tool]?.()||[]).catch(()=>{});
  const shared=features[tool]?.()||[];
  const [{engine},{default:adapter,...fields},...extras]=await Promise.all([import('./engine.js'),modules[tool](),...shared]);
  engines.set(tool,engine(tool,adapter));
  if(adapter.diff)comparable.add(tool);
  Object.assign(api,fields,...extras);
 });
 if(!editing)return model;
 const author=once(authors,tool,async()=>{
  const [{createEditor},...extras]=await Promise.all([languages[tool](),...tool==='paths'?[import('./path-author.js'),import('/paths/starter.js')]:[]]);
  editors[tool]=createEditor;
  Object.assign(api,...extras);
 });
 return Promise.all([model,author]);
}
export function prepareDocument(figures,editing){
 return Promise.all([...new Set(figures.map(f=>f.tool))].map(tool=>prepare(tool,editing)));
}
