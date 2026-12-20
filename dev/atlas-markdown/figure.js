import {parseFence,render} from '../../atlas/api.js';
import {createReader} from './reader.js';
import {paint} from './paint.js';
import * as map from './map.js';
import * as paths from './paths.js';
import * as tree from './tree.js';

// Obsidian and the offline browser download are self-contained files.
const interactions={map,paths,tree};
export const {mount,mountFigure}=createReader(parseFence,tool=>
 (host,figure,fail,review)=>paint(host,figure,render,interactions[tool],fail,review));
