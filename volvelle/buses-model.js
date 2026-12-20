// All choices face the same Saturday. Count each state once for the
// network and cap boardings before weighting, never after averaging.
export const limit=12;
export const fields={
 total:['Total departures',1,limit],west:['West departures',0,limit],
 other:['Alternative West departures',0,limit],
 chance:['Busy chance (%)',0,100],seats:['Seats per departure',1,200],
 busy:['West busy at 4 trips',0,2000],quiet:['West quiet at 4 trips',0,2000],
 east:['East at 4 trips',0,2000],westGain:['West gain per trip',0,100],
 eastGain:['East gain per trip',0,100],
 target:['Target rides',1,5000],odds:['Min target chance (%)',0,100],
 wait:['Max average wait (min)',10,120],coverage:['Check waits (1 on, 0 off)',0,1]
};
export const defaults=Object.freeze({
 total:4,west:2,chance:65,seats:50,busy:260,quiet:60,east:140,westGain:10,eastGain:0,
 target:170,odds:60,wait:120,coverage:1
});

export function validate(input){
 for(const [key,[name,min,max]] of Object.entries(fields)){
  const n=input[key];
  // Older links and the short worked example leave the alternative open.
  if(key==='other'&&n===undefined)continue;
  if(!Number.isInteger(n)||n<min||n>max)throw Error(name+' needs a whole number from '+min+' to '+max+'.');
 }
 if(input.west>input.total)throw Error('West departures cannot exceed the total.');
 if(input.other>input.total||input.other===input.west)throw Error('Choose a different alternative from zero to the total departures.');
 if(input.quiet>input.busy)throw Error('West demand on a quiet day cannot exceed demand on a busy day.');
 return input;
}

// A regular four-hour service with random arrivals. A route without
// service has no finite wait and cannot satisfy an access requirement.
export function waitFor(trips){return trips?120/trips:null}
function route(trips,seats,gain,busy,quiet){
 const capacity=trips*seats;
 const change=(trips-4)*gain;
 const demand=base=>Math.max(0,base+change);
 const day=base=>({demand:demand(base),rides:Math.min(capacity,demand(base))});
 return {trips,capacity,wait:waitFor(trips),busy:day(busy),quiet:day(quiet)};
}
function plan(v,total,west){
 const east=total-west;
 const loop=route(west,v.seats,v.westGain,v.busy,v.quiet);
 const line=route(east,v.seats,v.eastGain,v.east,v.east);
 const busy=loop.busy.rides+line.busy.rides,quiet=loop.quiet.rides+line.quiet.rides;
 const mean=(busy*v.chance+quiet*(100-v.chance))/100;
 const odds=(busy>=v.target?v.chance:0)+(quiet>=v.target?100-v.chance:0);
 const service=Math.min(west,east),wait=waitFor(service);
 const access=!v.coverage||(wait!==null&&wait<=v.wait);
 return {total,west,east,loop,line,busy,quiet,mean,odds,service,wait,access,
  meets:access&&mean>=v.target&&odds>=v.odds,regret:null};
}
const most=(rows,key)=>Math.max(...rows.map(row=>row[key]));
// Stable tie breaks prefer less regret, then better access, then fewer West trips.
export const average=(a,b)=>b.mean-a.mean||a.regret-b.regret||b.service-a.service||a.west-b.west;
export const cautious=(a,b)=>a.regret-b.regret||average(a,b);

function compare(v,total){
 const plans=Array.from({length:total+1},(_,west)=>plan(v,total,west));
 const allowed=plans.filter(p=>p.access);
 if(!allowed.length)return {plans,allowed};
 const busy=most(allowed,'busy'),quiet=most(allowed,'quiet');
 for(const p of allowed){
  // Only a possible Saturday can count against the plan. With no
  // alternative, zero regret just means the timetable was forced.
  p.regret=Math.max(v.chance?busy-p.busy:0,v.chance<100?quiet-p.quiet:0);
 }
 const best=allowed.toSorted(average)[0];
 const robust=allowed.toSorted(cautious)[0];
 return {plans,allowed,best,robust,busy,quiet};
}

// Explain the first binding constraint over the entire search, including
// non-monotone ties. No inference from a failed guess at the largest fleet.
function search(v,rows){
 if(!rows.length)return {reason:'one'};
 const served=rows.filter(p=>p.access);
 if(!served.length)return {reason:'wait',required:2*Math.ceil(120/v.wait)};
 const enough=served.filter(p=>p.mean>=v.target);
 if(!enough.length)return {reason:'rides',ceiling:most(served,'mean')};
 const meets=enough.filter(p=>p.meets);
 if(!meets.length)return {reason:'odds',ceiling:most(enough,'odds')};
 return {solution:meets.sort((a,b)=>a.total-b.total||average(a,b))[0]};
}
export function analyse(input){
 const v=validate({...input});
 const sets=Array.from({length:limit},(_,i)=>compare(v,i+1));
 const all=sets.flatMap(s=>s.plans);
 const result=search(v,all);
 const proof=result.solution?search(v,all.filter(p=>p.total<result.solution.total)):result;
 const current=sets[v.total-1];
 return {input:v,all,...current,selected:current.plans[v.west],minimum:result.solution,proof};
}

// An option can lead (including a tie) if the probabilities where it
// beats each rival have a common point. Whole ride counts let us compare
// the endpoints exactly, even for a tie over just one fraction of a day.
export function contenders(rows){
 return rows.filter(a=>{
  let lo=0,dlo=1,hi=1,dhi=1;
  for(const b of rows){
   const delta=b.quiet-a.quiet,slope=a.busy-b.busy+delta;
   if(!slope&&delta>0)return false;
   if(slope>0&&delta*dlo>lo*slope){lo=delta;dlo=slope}
   if(slope<0&&-delta*dhi<hi*-slope){hi=-delta;dhi=-slope}
   if(lo*dhi>hi*dlo)return false;
  }
  return true;
 });
}
