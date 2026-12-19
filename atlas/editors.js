import {createEditor as timeline} from '/timeline/editor.js';
import {createEditor as tree} from '/tree/editor.js';
import {createEditor as wardley} from '/wardley/editor.js';
import {createEditor as bets} from '/bets/editor.js';
import {createEditor as caseEditor} from '/case/editor.js';
import {createEditor as why} from '/why/editor.js';
import {createEditor as paths} from '/paths/editor.js';
import {createEditor as roadmap} from '/roadmap/editor.js';
import {createEditor as map} from '/map/editor.js';

export const editors={why,map,paths,roadmap,tree,wardley,timeline,bets,case:caseEditor};
