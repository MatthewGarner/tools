// Only the tools in this document need an engine. A reading session needs
// no CodeMirror languages. Keep these two caches independent so opening an
// editor after reading can reuse the drawing and add only its authoring code.
import {modules} from './families.js';

// Begin fetching deep drawing dependencies alongside their adapter. These
// are already static imports of that family, including in read-only mode.
// Keep side effects, language support and other families out of this list.
const article=()=>import('./article-drawing.js');
const drawings={
 why:()=>[import('/why/causal-field.js'),article()],
 map:()=>[import('/map/zone-atlas.js')],
 paths:()=>[import('/paths/render-tree.js')],
 roadmap:()=>[import('/roadmap/chapter-svg.js'),article()],
 timeline:()=>[import('./instruments-forecast.js'),import('./timeline-article.js')],
 tree:()=>[import('/tree/render-density.js'),article()],
 wardley:()=>[import('/wardley/render-field.js'),article()],
 bets:()=>[import('/bets/render.js'),article()],
 case:()=>[import('./case-article.js'),import('/case/planning-context.js')]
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
  const [{engine},{default:adapter,...fields},...extras]=await Promise.all([import('./engine.js'),modules[tool](),...features[tool]?.()||[]]);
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
