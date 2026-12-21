import {paintCalculation as paint} from '../../volvelle/metric-decision-view.js';
import {acquireFonts,releaseFonts} from './fonts.js';

// Keep the embedded fonts out of the package's initial module graph.
export function paintCalculation(host,figure){
 const dispose=paint(host,figure),doc=host.ownerDocument;
 acquireFonts(doc);
 return ()=>{dispose();releaseFonts(doc)};
}
