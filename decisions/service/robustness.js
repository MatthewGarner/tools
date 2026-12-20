import {analyse,fields,limit,validate} from '../../volvelle/buses-model.js';
import {inputLines,settings,readSettings,readValues} from '../../volvelle/buses-note.js';

export const estimatesLimit=3;
export const varied=['busy','quiet','east','chance'];
export const letter=i=>'ABC'[i];
const label=i=>'Estimate '+letter(i)+' (West busy, West quiet, East, busy %)';

function validateEstimates(v){
 const extras=v.estimates===undefined?[]:v.estimates;
 if(!Array.isArray(extras)||extras.length>estimatesLimit)throw Error('Use up to three additional demand estimates.');
 const seen=new Set();
 for(const e of extras){
  if(!e||Object.keys(e).length!==varied.length||!varied.every(k=>Object.hasOwn(e,k)))
   throw Error('Give West busy, West quiet, East and the busy chance for each estimate.');
  validate({...v,...e});
  const tuple=values(e);
  if(seen.has(tuple))throw Error('That extra estimate is already included.');
  seen.add(tuple);
 }
 return extras;
}

const values=e=>varied.map(k=>e[k]).join(', ');
function parseValues(raw){
 const parts=raw.split(',').map(x=>x.trim());
 if(parts.length!==varied.length||!parts.every(n=>/^\d+$/.test(n)))
  throw Error('Each estimate needs four whole numbers separated by commas.');
 return Object.fromEntries(varied.map((k,i)=>[k,Number(parts[i])]));
}
function combine(v,estimates){
 if(!estimates.length)return v;
 const input={...v,estimates};
 validateEstimates(input);
 return input;
}

export function serviceSettings(v){
 return [settings(v),...(v.estimates??[]).map((e,i)=>label(i)+' = '+values(e))].join('\n');
}
export function readServiceSettings(text){
 const {header,lines}=inputLines(text);
 const base=[header],extras=[];
 for(const line of lines){
  if(!line.trim().startsWith('Estimate ')){base.push(line);continue}
  const [key,raw,...more]=line.split('=').map(s=>s.trim());
  if(extras.length>=estimatesLimit||key!==label(extras.length)||more.length||!raw)
   throw Error('Keep the additional estimate labels in order, A to C.');
  extras.push(parseValues(raw));
 }
 return combine(readSettings(base.join('\n')),extras);
}
export function serviceParams({estimates=[],...base}){
 // Defaults infer the alternative last. The note lists it beside West.
 // Use the field order for both so reopening preserves a copied link.
 const params=new URLSearchParams();
 for(const key of Object.keys(fields))if(base[key]!==undefined)params.append(key,base[key]);
 for(const e of estimates)params.append('estimate',values(e).replaceAll(' ',''));
 return params;
}
export function readServiceParams(params){
 const base=[],extras=[];
 for(const [key,value] of params){
  if(key==='estimate'){
   if(extras.length>=estimatesLimit)throw Error('Use up to three additional demand estimates.');
   extras.push(parseValues(value));
  }else base.push([key,value]);
 }
 return combine(readValues(base),extras);
}

// Busy rides cannot be lower than quiet rides. When the required chance
// exceeds the probability of Busy, Quiet must also reach the target.
// The same integer target applies to both the mean and the hit rate.
export function supported(p,odds,chance){
 return Math.min(Math.floor(p.mean),odds>chance?p.quiet:p.busy);
}

const prefer=(a,b)=>a.total-b.total||a.regret-b.regret||b.mean-a.mean||b.service-a.service||a.west-b.west;
const highest=plans=>plans.toSorted((a,b)=>b.target-a.target||prefer(a,b))[0];

// No probability is assigned to an estimate. Join by actual timetable,
// then intersect the feasible sets. Choosing a different split in each
// estimate and reporting their largest fleet would allow hindsight.
export function checkDemand(base){
 const v=base.input,extras=validateEstimates(v);
 if(!extras.length)return;
 const cases=[base,...extras.map(e=>analyse({...v,...e}))];
 const options=base.all.map((p,i)=>{
  const results=cases.map((m,j)=>{
   const row=m.all[i];
   if(row.total!==p.total||row.west!==p.west)throw Error('Demand estimates must compare the same timetable.');
   const {chance}=m.input;
   return {name:j?'Estimate '+letter(j-1):'Base',chance,plan:row,target:supported(row,v.odds,chance)};
  });
  return {
   total:p.total,west:p.west,east:p.east,wait:p.wait,service:p.service,access:p.access,
   meets:results.every(r=>r.plan.meets),
   mean:Math.min(...results.map(r=>r.plan.mean)),
   regret:p.access?Math.max(...results.map(r=>r.plan.regret)):null,
   target:p.access?Math.min(...results.map(r=>r.target)):null,
   results
  };
 });
 const selected=options.find(p=>p.total===v.total&&p.west===v.west);
 const feasible=options.filter(p=>p.meets).sort(prefer);
 const minimum=feasible[0];
 const sameFleet=feasible.find(p=>p.total===v.total);
 const bound=highest(options.filter(p=>p.access&&(!minimum||p.total<minimum.total)));
 return {selected,minimum,sameFleet,bound,shown:minimum??bound,limit};
}
