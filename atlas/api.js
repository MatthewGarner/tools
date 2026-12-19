// Synchronous API for hosts that want every figure immediately available.
import {forTool,tools,format,readBrief,blocks,readSource} from './library.js';
import {decodeHash} from '../assets/series.js';
import {cleanDraft} from './connections.js';
export {format,fence,blocks,markdown,readBrief,readSource,parseFence,toolState,inspect,tools,setView} from './library.js';
export {specimen} from './catalog.js';
export {estimate,scopeSvg} from './engine.js';

export const describe=tool=>forTool(tool).describe();
export const check=(f,options)=>forTool(f.tool).check(f,options);
export const render=(f,options)=>forTool(f.tool).render(f,options);
export const change=(f,key,value)=>forTool(f.tool).change(f,key,value);

export {cleanDraft};
export {links,connect,disconnect,adopt,choices} from './connections.js';

// URLs contribute only their fragment. Importing a shared link never requests
// the linked page or persists any of its contents.
export async function readDocument(raw,tool){
 const text=raw.trim();
 if(text.startsWith('{'))return cleanDraft(JSON.parse(text));
 const link=/^(?:https?:\/\/[^/]+)?\/atlas\/?#open\/(\S+)$/i.exec(text);
 if(link)return cleanDraft(await decodeHash(link[1]));
 const brief=readBrief(raw);
 if(brief)return cleanDraft({format,...brief.meta,figures:brief.figures});
 const figures=blocks(raw);
 if(!figures.length){
  const f=await readSource(raw,tool);
  if(!tools.includes(f.tool))throw Error('Supply a tool name for plain DSL.');
  figures.push(f);
 }
 return cleanDraft({format,brief:figures.length>1,figures});
}
