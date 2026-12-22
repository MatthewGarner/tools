import {readFileSync} from 'node:fs';

// The published reference is the example set for both calculation types.
const reference=readFileSync(new URL('../../volvelle/REFERENCE.md',import.meta.url),'utf8');
export const calculationExamples=[...reference.matchAll(/^```volvelle-(metrics|decision)\n([\s\S]*?)\n```/gm)]
 .map(([,tool,source])=>({tool,source}));
