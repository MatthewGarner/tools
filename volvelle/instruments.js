import {catalog} from './catalog.js';
import tree from './figures/tree.js';
import wardley from './figures/wardley.js';
import bets from './figures/bets.js';
import caseFile from './figures/case.js';
import timeline from './figures/timeline.js';

const adapters={timeline,tree,wardley,bets,case:caseFile};
export const instruments=Object.fromEntries(Object.entries(adapters).map(([tool,adapter])=>[tool,{...catalog[tool],...adapter}]));
