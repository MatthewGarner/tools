// The observation window ends on the date written in the source. A saved
// forecast must keep the same meaning when a reader reopens it next year.
const months='Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ');
export function day(iso){
 const [year,month,date]=iso.split('-');
 return Number(date)+' '+months[month-1]+' '+year;
}
function check(test,message,n){
 if(!test)throw Error((n?'Line '+n+' · ':'')+message);
}
export function date(iso,n){
 const value=Date.parse(iso+'T00:00:00Z');
 check(/^[1-9]\d{3}-\d\d-\d\d$/.test(iso)&&Number.isFinite(value)&&
  new Date(value).toISOString().slice(0,10)===iso,'Use a real date in YYYY-MM-DD, such as 2027-03-06.',n);
 return iso;
}
const precision=new Intl.NumberFormat('en-GB',{maximumSignificantDigits:5});
export const scoreText=value=>value>0&&value<.00001?value.toExponential(3):precision.format(value);
export const statusLabel=row=>row.status[0].toUpperCase()+row.status.slice(1);
export function forecast(lines){
 const byTarget=new Map(),results=new Map();
 let asOf,yes;
 for(const {text,n} of lines){
  if(text.startsWith('as-of:')){
   check(!asOf,'Keep one as-of date.',n);
   asOf=date(text.slice(6).trim(),n);
  }else if(text.startsWith('yes:')){
   check(!yes,'Use one shared definition of yes per record.',n);
   yes=text.slice(4).trim();
   check(yes,'Define what counts as yes on the target date.',n);
  }else if(text.startsWith('result ')){
   const fields=/^result\s+(\S+)\s+(yes|no|void)\s+on\s+(\S+)\s*\|\s*(.+)$/.exec(text);
   check(fields,'Include the target, outcome, record date and evidence. Try result 2027-03-06 yes on 2027-03-08 | 524 rides.',n);
   const [,key,status,recorded,evidence]=fields;
   const target=date(key,n);
   check(!results.has(target),'Keep one result per target date.',n);
   check(date(recorded,n)>=target,'Record a result on or after the target date.',n);
   results.set(target,{status,recorded,evidence,n});
  }else{
   const fields=/^forecast\s+(\S+)\s+(\d{1,3}(?:\.\d{1,2})?)%\s+for\s+(\S+)$/.exec(text);
   check(fields,'Give the date, chance of yes and target date. Try forecast 2027-03-01 80% for 2027-03-06.',n);
   const [,made,raw,key]=fields,target=date(key,n),percent=Number(raw);
   check(percent<=100,'Use 0% to 100% with at most two decimal places.',n);
   check(date(made,n)<target,'Make the forecast before its target date.',n);
   check(!byTarget.has(target),'Keep the original forecast for each target date.',n);
   byTarget.set(target,{made,target,percent,n});
  }
 }
 check(asOf,'Set the review date with as-of: YYYY-MM-DD.');
 check(yes,'Add a yes: line defining the event and how to verify it.');
 check(byTarget.size>0&&byTarget.size<=32,'Use 1 to 32 forecasts.');
 for(const [target,result] of results){
  check(byTarget.has(target),'Add the forecast for '+target+' before scoring it.',result.n);
  check(result.recorded<=asOf,'The result date is after the as-of date.',result.n);
 }
 const rows=Array.from(byTarget.values()).sort((a,b)=>a.target<b.target?-1:1);
 let total=0,scored=0;
 const horizons=new Set();
 for(const row of rows){
  const {made,target,percent,n}=row;
  check(made<=asOf,'The forecast date is after the as-of date.',n);
  const result=results.get(target);
  if(!result){
   row.status=target<asOf?'overdue':target===asOf?'due':'open';
   continue;
  }
  row.status=result.status;
  row.recorded=result.recorded;
  row.evidence=result.evidence;
  if(row.status==='void')continue;
  // Squaring integer basis points keeps a perfect zero distinct from a
  // near miss, and leaves the mean independent of source order.
  const gap=Math.round(percent*100)-(row.status==='yes'?10000:0);
  total+=gap*gap;
  scored++;
  row.loss=gap*gap/1e8;
  horizons.add(Date.parse(target)-Date.parse(made));
 }
 return {asOf,yes,rows,scored,brier:scored?total/(1e8*scored):null,mixedLead:horizons.size>1};
}
export function scoreNote(m){
 const how='Brier score = mean of (chance − outcome)². Use 0.8 for 80%. Only yes (1) and no (0) count.';
 return how+(m.scored?' Always predicting 50% scores 0.25.':'')+(m.mixedLead?' Lead times differ.':'')+' A few results cannot establish calibration.';
}
export function forecastCaption(m){
 const parts=['As of '+day(m.asOf),'Yes = '+m.yes,
  (m.scored?'Brier score '+scoreText(m.brier)+' (lower is better)':'No score yet')+', '+m.scored+' of '+m.rows.length+' scored'];
 for(const r of m.rows){
  parts.push(day(r.made)+', '+r.percent+'% for '+day(r.target)+'. '+statusLabel(r)+
   (r.recorded?' on '+day(r.recorded)+' · '+r.evidence:'')+(r.loss!=null?', squared error '+scoreText(r.loss):''));
 }
 return [...parts,scoreNote(m)].join('. ').replace(/([.?!])\. /g,'$1 ');
}
