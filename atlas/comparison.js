import {forTool} from './library.js';
export {comparable} from './library.js';
export const comparison=(f,current,baseline,day)=>forTool(f.tool).compare(f,current,baseline,day);
