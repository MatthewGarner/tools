// Synchronous API for hosts that want every figure immediately available.
import {forTool} from './library.js';
import {styleFigures} from './brief-style.js';
export {readDocument} from './document.js';
export {format,fence,blocks,markdown,readBrief,readSource,parseFence,toolState,inspect,tools,setView} from './library.js';
export {specimen} from './catalog.js';
export {estimate,scopeSvg} from './engine.js';

export const describe=tool=>forTool(tool).describe();
export const check=(f,options)=>forTool(f.tool).check(f,options);
export const render=(f,options)=>forTool(f.tool).render(f,options);
export const change=(f,key,value)=>forTool(f.tool).change(f,key,value);
export const readBrand=f=>forTool(f.tool).readBrand(f);
export const withBrand=(f,profile)=>forTool(f.tool).withBrand(f,profile);
export const withBriefBrand=(figures,profile)=>styleFigures(figures,profile,forTool);

export {cleanDraft,links,connect,disconnect,adopt,choices} from './connections.js';
