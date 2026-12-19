// Eager synchronous entry for CLI and full-library hosts.
import {operations} from './operations.js';
import {editLabel} from '../map/edit-targets.js';
import {tools} from './notation.js';
import {engine} from './engine.js';
import why,{flatten} from './figures/why.js';
import map from './figures/map.js';
import paths from './figures/paths.js';
import roadmap from './figures/roadmap.js';
import {instruments} from './instruments.js';
import {applyWorld} from '../roadmap/parse.js';
import {ripple} from './ripple.js';

export * from './notation.js';
const adapters={why,map,paths,roadmap,...instruments};
const registry=new Map(tools.map(tool=>[tool,engine(tool,adapters[tool])]));
export const settings=Object.fromEntries(tools.map(tool=>[tool,adapters[tool].settings]));
export const comparable=tools.filter(tool=>adapters[tool].diff);
export function forTool(tool){
 const api=registry.get(tool);
 if(!api)throw Error('Unknown tool “'+tool+'”.');
 return api;
}
export const {inspect,renderFigure,setting,setView,trial,compare,nativeFigure,nativeEdit,choices,adopt}=
 operations(forTool,{why:{flatten},map:{editLabel},paths:{ripple},roadmap:{applyWorld}});
