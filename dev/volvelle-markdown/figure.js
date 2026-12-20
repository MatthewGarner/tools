import {paintDiagram} from './diagram.js';
import {fences} from '../../volvelle/diagrams/fences.js';
import {parseFence,render,readBrand,withBrand} from '../../volvelle/api.js';
import {createReader} from './reader.js';
import {paintCalculation} from '../../volvelle/metric-decision-view.js';
import {paint} from './paint.js';
import * as roadmap from './roadmap.js';
import * as timeline from './timeline.js';
import * as why from './why.js';
import * as wardley from './wardley.js';
import * as map from './map.js';
import * as paths from './paths.js';
import * as tree from './tree.js';
import * as bets from './bets.js';
import * as brief from './case.js';

// Obsidian and the offline browser download are self-contained files.
const interactions={map,paths,tree,why,wardley,roadmap,timeline,bets,case:brief};
export const {mount,mountFigure,enhance}=createReader(parseFence,tool=>fences.includes(tool)?paintDiagram:tool==='calculation'?paintCalculation:
 (host,figure,fail,review)=>paint(host,figure,render,interactions[tool],fail,review,{readBrand,withBrand}));
