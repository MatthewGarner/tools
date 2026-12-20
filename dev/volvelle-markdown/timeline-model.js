import {parse,parseDate,dayToISO,parseLead,isPointDate,fmtItemDay} from '../../timeline/parse.js';
import {editDates,editTakes,editStarted,setLead,renameMilestone,validators} from '../../timeline/edit-targets.js';
import {localDay} from '../../timeline/clock.js';
import {parseTakes} from '../../timeline/derive.js';
import {decisionLead} from '../../timeline/lrm.js';

export const iso=(item,end)=>dayToISO(item[end]).slice(0,item.month[end]?7:10);
export function milestoneRows(model){
 const titles=new Map(model.items.map(it=>[it.srcLine,it.label]));
 const users=new Map();
 for(const link of [...model.refLinks??[],...model.beforeLinks??[]]){
  if(!users.has(link.targetLine))users.set(link.targetLine,new Set());
  if(titles.has(link.srcLine))users.get(link.targetLine).add(titles.get(link.srcLine));
 }
 return model.items.map(item=>({key:item.srcLine,item,title:(item.srcLine+1)+' · '+item.label,
  users:[...users.get(item.srcLine)??[]]}));
}

const topology=model=>JSON.stringify([model.refLinks,model.beforeLinks].map(links=>
 (links??[]).map(l=>[l.srcLine,l.targetLine])));

export function changeMilestone(source,key,values){
 const model=parse(source),item=model.items.find(it=>it.srcLine===key);
 if(!item)throw Error('Select a milestone first.');
 if(Object.values(values).some(v=>/[\r\n]/.test(v)))throw Error('Use a single line in each field.');
 const label=values.label?.trim()??item.label;
 if(label!==item.label){
  if(!validators.label(label))throw Error('Enter a name without a date or tag.');
  source=renameMilestone(source,key,item.label,label);
 }
 const lines=source.split('\n');
 let line=lines[key];
 const start=values.started?.trim()??(item.started===null?'':dayToISO(item.started));
 if(!validators.started(start))throw Error('Use YYYY-MM-DD for an observed start.');
 if(item.status==='fixed'&&start)throw Error('A fixed event cannot have a work start.');
 if((start?parseDate(start):null)!==item.started){
  if(start&&parseDate(start)>(model.today??localDay()))throw Error('An actual start must be on or before today.');
  line=editStarted(line,start);
 }
 if(item.derived){
  const takes=values.takes?.trim()??item.rawDates;
  if(!validators.takes(takes))throw Error('Use a duration such as 3d..5d or 2w..4w.');
  // The parser can repair reversed bounds. Never silently swap what someone entered.
  if(takes!==item.rawDates&&parseTakes(takes).swapped)throw Error('P90 must be later than P50.');
  if(item.rawDates!==takes)line=editTakes(line,item.rawDates,takes);
 }else{
  const p50=values.p50?.trim()??iso(item,'p50');
  const p90=values.p90?.trim()??(item.single?'':iso(item,'p90'));
  if(parseDate(p50)===null||p90&&parseDate(p90)===null)throw Error('Use a calendar date in YYYY-MM or YYYY-MM-DD form.');
  if(isPointDate(item)&&p90)throw Error('A fixed or completed event has one date.');
  if(p90&&parseDate(p90)<=parseDate(p50))throw Error('P90 must be later than P50.');
  if(!item.single&&!p90)throw Error('Keep both ends of this forecast range.');
  if(p50!==iso(item,'p50')||p90!==(item.single?'':iso(item,'p90')))
   line=editDates(line,item.rawDates,p50+(p90?' .. '+p90:''));
  if(item.status==='fixed'&&values.lead!==undefined){
   const lead=values.lead.trim();
   if(lead&&parseLead(lead)===null)throw Error('Use a decision lead such as 3d or 2w.');
   if((lead?parseLead(lead):null)!==item.leadDays)line=setLead(line,lead);
  }
 }
 lines[key]=line;
 const next=lines.join('\n'),after=parse(next),it=after.items.find(it=>it.srcLine===key);
 if(topology(model)!==topology(after))throw Error('This would change a dependency. Check the linked milestones in source.');
 if(!it||it.label!==label||['lane','derived','status','note'].some(k=>it[k]!==item[k])||
    (values.lead!=null&&it.leadDays!==(values.lead.trim()?parseLead(values.lead.trim()):null))||
    it.started!==(start?parseDate(start):null)||
    (item.derived?values.takes!=null&&it.rawDates!==values.takes.trim():
     ['p50','p90'].some(k=>values[k]?.trim()&&iso(it,k)!==values[k].trim())))
  throw Error('Check this milestone in Edit source. Its dates or structure would change.');
 return {source:next,key};
}

export const startRange=it=>dayToISO(it.startBy.p90Day)+' – '+dayToISO(it.startBy.p50Day);

export function reviewDates(before,after){
 const prior=new Map(parse(before).items.map(it=>[it.srcLine,it]));
 const results=[];
 for(const it of parse(after).items){
  const old=prior.get(it.srcLine);
  if(!old)continue;
  const lead=decisionLead(it);
  if(lead?.day!==decisionLead(old)?.day)
   results.push(it.label+' · '+(lead?'decide by '+dayToISO(lead.day):'decision lead removed'));
  if(it.startBy){
   if(!old.startBy||startRange(it)!==startRange(old))results.push(it.label+' · start by '+startRange(it));
  }else if(it.derived&&[it.p50,it.p90].every(Number.isFinite)&&(it.p50!==old.p50||it.p90!==old.p90))
   results.push(it.label+' · revised estimate '+fmtItemDay(it)+' – '+fmtItemDay(it,'p90'));
 }
 return results.join('. ');
}
