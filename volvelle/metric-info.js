import {calculated} from '../assets/figure-fence.js';

// A Markdown reader can recognise a calculation before fetching its engine.
export const calculationTypes=['metrics','decision'];
export function calculationInfo(info,body=''){
 const head=info.trim();
 if(head==='volvelle-metrics')return {tool:'metrics'};
 if(head==='volvelle-decision')throw Error('This block has a new name. Change “volvelle-decision” to “volvelle tree”.');
 return /^(?:volvelle[ -]|dsl tool=)tree(?:\s|$)/.test(head)&&calculated(body)?{tool:'decision'}:null;
}
