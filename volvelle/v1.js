// Versioned, renderer-free entry point. Literal imports also work from a
// static server. Loading the same family twice reuses its module and engine.
import {modules} from './families.js';
import {tools} from './notation.js';
import {engine} from './engine.js';
export {format,tools,blocks,fence,markdown,parseFence,readBrief,readSource,toolState} from './notation.js';
export const apiVersion=1;

const cache=new Map();
export async function load(tool){
 if(!tools.includes(tool))throw Error('Unknown diagram type “'+String(tool)+'”.');
 if(!cache.has(tool)){
  cache.set(tool,modules[tool]().then(({default:adapter})=>{
   const {describe,check,render,change,readBrand,withBrand}=engine(tool,adapter);
   return Object.freeze({tool,describe,check,render,change,readBrand,withBrand});
  }).catch(error=>{cache.delete(tool);throw error}));
 }
 return cache.get(tool);
}
