// Form edits use the same native writers as programmatic changes.
import {forTool} from './library.js';
export {flatten} from './figures/why.js';
export {questions} from './figures/paths.js';

export const reviseItem=(f,i,field,value)=>forTool(f.tool).reviseItem(f,i,field,value);
