import {faces,typography} from './typography.js';
import {schemeRoles,guard,contrast,luminance,chosen} from '../assets/schemes.js';
import {mix} from '../assets/series.js';

export function calculationColours(profile,night){
 const raw=schemeRoles(profile,night);
 const paper=raw.paper,ink=guard(raw.ink,[paper]),accent=guard(raw.accent,[paper]);
 // A mid-tone custom paper can have almost no contrast to spare.
 // Omit the tint rather than compromising labels in a reference or sum.
 const tint=mix(paper,accent,.09);
 return {paper,ink,accent,tint:contrast(ink,tint)>=4.5?tint:paper};
}

export function dressCalculation(box,entry){
 const model=entry.now?.model??entry.model;
 if(!model)return;
 const type=typography(entry.source);
 const {serif,sans}=faces(type);
 if(type['body-font'])box.style.setProperty('--calculation-body',sans);
 if(type['display-font'])box.style.setProperty('--calculation-display',serif);
 if(!chosen(model))return;
 const day=calculationColours(model,false),night=calculationColours(model,true);
 // Follow the host's colour scheme, including changes after mount. No
 // observer or global stylesheet per figure, and no remote font request.
 for(const key of ['paper','ink','accent','tint']){
  const value=day[key]===night[key]?day[key]:'light-dark('+day[key]+', '+night[key]+')';
  box.style.setProperty('--'+key,value);
 }
 if(model.paper)box.style.colorScheme=luminance(day.paper)<.18?'dark':'light';
 box.style.setProperty('--text-normal','var(--ink)');
 box.style.color='var(--ink)';
 box.style.background='var(--paper)';
 box.style.setProperty('--background-primary','var(--paper)');
}
