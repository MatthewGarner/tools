// Versioned, renderer-free entry point. Literal imports also work from a
// static server. Loading the same family twice reuses its module and engine.
import {tools} from './notation.js';
import {engine} from './engine.js';
export {format,tools,blocks,fence,markdown,parseFence,readBrief,readSource,toolState} from './notation.js';
export const apiVersion=1;
const modules={
 why:()=>import('./figures/why.js'),
 map:()=>import('./figures/map.js'),
 paths:()=>import('./figures/paths.js'),
 roadmap:()=>import('./figures/roadmap.js'),
 timeline:()=>import('./figures/timeline.js'),
 tree:()=>import('./figures/tree.js'),
 wardley:()=>import('./figures/wardley.js'),
 bets:()=>import('./figures/bets.js'),
 case:()=>import('./figures/case.js')
};
const cache=new Map();
export async function load(tool){
 if(!tools.includes(tool))throw Error('Unknown diagram type “'+String(tool)+'”.');
 if(!cache.has(tool)){
  cache.set(tool,modules[tool]().then(({default:adapter})=>{
   const {describe,check,render,change}=engine(tool,adapter);
   return Object.freeze({tool,describe,check,render,change});
  }).catch(error=>{cache.delete(tool);throw error}));
 }
 return cache.get(tool);
}
