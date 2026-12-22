import {scanFences} from '../../assets/figure-fence.js';
import {calculationInfo} from '../../volvelle/metric-info.js';
import {readFileSync} from 'node:fs';

// The published reference is the example set for both calculation types.
const reference=readFileSync(new URL('../../volvelle/REFERENCE.md',import.meta.url),'utf8');
export const calculationExamples=scanFences(reference,calculationInfo).blocks.map(b=>b.figure);
