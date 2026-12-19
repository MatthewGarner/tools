import {parse,outcomeKey as loose,MAX_FAILURE_THEORIES,MAX_FIELD_CHARS} from './parse.js';

export const theoryKeys={mechanism:'mechanism',harmedOutcome:'harmed-outcome',guardrail:'guardrail',basis:'basis',support:'support',weakenWith:'weaken-with'};
export const mainKeys={title:'title',date:'date',action:'action',proxy:'proxy',mode:'mode',optimisationPressure:'optimisation-pressure',tradeOff:'trade-off',decisionRule:'decision-rule'};
const clean=v=>typeof v==='string'&&v.length<=MAX_FIELD_CHARS&&!/[\r\n]/.test(v);


const patternKeys={proxyReading:'proxy-reading',outcomeReading:'outcome-reading',outcome:'outcome',population:'population',horizon:'horizon',comparator:'comparator',source:'source'};
const comment=line=>line.match(/\s+\/\/.*$/)?.[0]||'';
function replaceValue(lines,line,value){
  const colon=lines[line].indexOf(':');
  if(colon<0)throw Error('Repair this line in the source.');
  lines[line]=lines[line].slice(0,colon+1)+(value?' '+value:'')+comment(lines[line]);
}

// Update references by the parser's resolved identity. Similar spelling in a
// mechanism or an observation is prose and must never be replaced.
function reviseOutcomes(source,before,fields){
  const lines=source.split('\n'),extra=fields.extra.trim();
  const desired=fields.outcome.trim();
  const names=before.protectedOutcomes.map((item,i)=>fields['name'+i].trim());
  if(!desired||names.some(n=>!n)||![desired,...names,extra].every(clean))
    throw Error('Give each outcome a name. Use the source editor to remove an outcome.');
  const renames=new Map([[before.outcome,desired]]);
  before.protectedOutcomes.forEach(({srcLine,name},i)=>{
    renames.set(name,names[i]);
    if(name!==names[i])lines[srcLine]=lines[srcLine].match(/^\s*[-*]\s*/)[0]+names[i]+comment(lines[srcLine]);
  });
  const update=(ref,line)=>{
    if(ref&&renames.get(ref.name)!==ref.name&&line!=null)replaceValue(lines,line,renames.get(ref.name));
  };
  for(const th of before.failureTheories)update(th.harmedOutcomeRef,th.srcLines.harmedOutcome);
  const p=before.reportedPattern;
  if(p?.outcomeRef?.explicit)update(p.outcomeRef,p.srcLines.outcome);
  if(extra){
    names.push(extra);
    lines.push('','protects:', '  - '+extra);
    if(p?.outcomeRef&&!p.outcomeRef.explicit)
      lines.splice(p.srcLine+1,0,'  outcome: '+renames.get(p.outcomeRef.name));
  }
  if(before.srcLines.outcome==null)lines.unshift('outcome: '+desired);
  else if(desired!==before.outcome)replaceValue(lines,before.srcLines.outcome,desired);
  const text=lines.join('\n'),after=parse(text);
  if(after.rejected||after.outcome!==desired||after.protectedOutcomes.length!==names.length||
    names.some((name,i)=>after.protectedOutcomes[i].name!==name||loose(name)===loose(desired)))
    throw Error('Use distinct, single-line outcome names. Check for duplicate declarations in the source.');
  return text;
}

// Change only the fields in this form. Keep the author's comments, other
// theories, custom properties and optional observations in their original order.
export function reviseHunt(source,kind,index,fields){
  const before=parse(source);
  if(before.rejected)throw Error('Shorten the source first.');
  const lines=source.split('\n');
  if(kind==='outcomes')return reviseOutcomes(source,before,fields);
  const pattern=kind==='pattern';
  const creating=kind==='add',top=kind==='target',intended=kind==='intent';
  const keys=pattern?patternKeys:top?mainKeys:intended?{mechanism:'mechanism'}:theoryKeys;
  const block=pattern?before.reportedPattern:top?before:intended?before.intendedTheory:before.failureTheories[index];
  const insert=[];
  for(const [field,token] of Object.entries(keys)){
    if(!Object.hasOwn(fields,field))continue;
    const value=fields[field].trim();
    if(!clean(value))throw Error('Use one line per field, up to 1,000 characters.');
    const line=creating?undefined:block?.srcLines[field];
    if(!creating&&value===(block?.[field]||''))continue;
    if(line==null){
      if(value)insert.push(`${top?'':'  '}${token}: ${value}`);
    }else{
      replaceValue(lines,line,value);
    }
  }
  if(creating){
    const id=fields.id.trim();
    if(!/^[a-z][a-z0-9-]{0,119}$/i.test(id))throw Error('Use a short name with letters, numbers or hyphens. Start with a letter.');
    if(before.failureTheories.length>=MAX_FAILURE_THEORIES)throw Error('This hunt already has three failure theories.');
    lines.push('',`failure-theory ${id}:`,...insert);
  }else if(pattern&&!block)lines.push('','reported-pattern:',...insert);
  else if(intended&&!block)lines.push('','intended-theory:',...insert);
  else if(insert.length)lines.splice(top?0:block.srcLine+1,0,...insert);
  const text=lines.join('\n'),after=parse(text);
  if(after.rejected||after.failureTheories.length!==before.failureTheories.length+Number(creating))
    throw Error('Choose a unique theory name and stay within the source limit.');
  const out=pattern?after.reportedPattern:top?after:intended?after.intendedTheory:after.failureTheories[creating?before.failureTheories.length:index];
  for(const field of Object.keys(keys)){
    if(Object.hasOwn(fields,field)&&(out?.[field]||'')!==fields[field].trim())
      throw Error('This field could not be read back. Check its spelling or edit the source.');
  }
  return text;
}
