import {markdownBlock} from '../assets/markdown-block.js';
import {outcome} from '../volvelle/metric-decision.js';
import {decimal} from '../volvelle/metrics.js';
import {styledProjection} from '../volvelle/block-style.js';

const display=new Intl.NumberFormat('en-GB',{maximumFractionDigits:2});
export const quantity=n=>n>0&&n<.01?'<0.01':display.format(n);
export const percent=p=>p<1&&p>.9999?'>99.99%':quantity(p*100)+'%';
export const action=(model,signal)=>signal.action||signal.winners?.join(' or ')||model.choice.option+' or '+model.choice.alternative;
export const experimentAmount=unit=>n=>{
 const value=quantity(Math.abs(n)),sign=n<0?'−':'';
 const label=Math.abs(n)===1&&/^(minutes|hours|days|rides)$/.test(unit)?unit.slice(0,-1):unit;
 return sign+(/^[£$€]$/.test(unit)?unit+value:value+' '+label);
};
export const days=n=>quantity(n)+(n===1?' day':' days');
const escape=s=>s.replace(/[\\*_<>\x60[\]#!|~]/g,'\\$&');

export const fee=(test,money)=>money(test.setup)+(test.n===null?' fixed fee':' setup + '+test.n+' × '+money(test.perUnit));
export const sample=test=>test.n===null?'Fixed quote':test.n+(test.n===1?' observation':' observations');

export function finding(model,money){
 const {action,leaders,tests,min}=model;
 if(action==='act'&&tests.length===1&&tests[0].responses)return 'Act now. Your plan loses '+money(-tests[0].net)+'.';
 if(action==='act')return min?'Act now. Every test increases the expected total.':'Act now. Every test costs more than it adds.';
 if(action==='tie')return 'Acting now ties with '+leaders.join(' and ')+'.';
 const best=Math.max(...tests.map(t=>t.net));
 if(min)return leaders.join(' and ')+(leaders.length===1?' saves ':' each save ')+money(best);
 return leaders.join(' and ')+(leaders.length===1?' adds ':' each add ')+money(best);
}

export function stopAt(test,money){
 if(test.responses&&test.breakEvenFee===null&&!test.delay)return 'These responses lose value even if the test is free.';
 if(test.breakEvenFee===null)return 'Waiting alone costs more than the information is worth.';
 return (test.days?'At '+days(test.days)+', the':'The')+' break-even cost is '+money(test.breakEvenFee)+'.'+
  (test.breakEvenDays===null?'':' With the quoted '+money(test.cost)+' fee, waiting breaks even after about '+days(test.breakEvenDays)+'.');
}

export function ranking(test,money){
 const r=test.winningRates;
 if(!r)return 'This test never leads or ties at any non-negative daily cost.';
 const when=r.to===null?r.from?'from about '+money(r.from)+' per day':'at any non-negative daily cost':
  r.from===r.to?'only near '+money(r.from)+' per day':'from about '+money(r.from)+' to '+money(r.to)+' per day';
 return 'This test leads or ties against the other choices '+when+'.';
}

export const signalName=(choice,test,index)=>test.reports?.[index]??(index?choice.second:choice.first);
export const chances=(choice,probabilities)=>choice.outcomes.map((o,i)=>o.name+' '+percent(probabilities[i])).join(' · ');
export const reportRates=(test,row)=>test.reports.map((name,j)=>name+' '+percent(row.probabilities[j])).join(' · ');
export function payoffs(choice,money){
 if(choice.outcomes)return choice.option+' · '+
  choice.outcomes.map(o=>money(o.payoff)+' for “'+o.name+'”').join(', ')+'. '+choice.alternative+' · '+money(choice.fallback)+' in every case.';
 return choice.options.map(({name,x,y})=>name+' · '+(x===y?money(x)+' either way':
  money(x)+' for “'+choice.first+'” or '+money(y)+' for “'+choice.second+'”')+'.').join(' ');
}
export const sharedEvent='The same event determines every uncertain option. The report updates them together.';
export function objective(model){
 return model.min?'Lower totals win. Add the test cost once to the expected total. Positive gains are savings.':
  'Higher totals win. Subtract the test cost once from the expected total.';
}

// Only the chosen study and fixed option values travel. No note paths,
// comments, plan details, draft settings or live links are inferred.
export function experimentBrief(model,test){
 const {title,choice:c,currency,now,evpi,cutoff,dayCost}=model;
 const money=experimentAmount(currency);
 const lines=['# Experiment brief · '+escape(title),'',escape(finding(model,money)),'',
  '## '+escape(test.name)+' · '+(test.net>0?'Worth testing against acting now':test.net<0?'Costs more than acting now':'Breaks even'),
  '',objective(model),...(c.shared?[sharedEvent]:[]),'',escape('Choose '+action(model,now)+' now for '+money(now.best)+' in expected value. With this test the expected value after costs is '+money(test.afterFee)+'.'),
  '',...(c.outcomes?[
   escape('Starting chances · '+chances(c,now.posterior)),escape(payoffs(c,money)),'',
   'Check the whole test’s report rates before starting.','',
   ...test.conditionals.map(row=>'- '+escape('If “'+row.outcome+'” · '+reportRates(test,row)))
  ]:[escape('The starting chance of “'+c.first+'” is '+percent(c.p)+'. '+payoffs(c,money)),
  '',escape((test.n===null?'The quoted test':'For a sample of '+test.n+', the whole test')+' reports correctly for “'+c.first+'” '+percent(test.accuracy)+' of the time and for “'+c.second+'” '+percent(test.secondAccuracy)+' of the time. Validate both estimates before starting.')]),
  '',fee(test,money)+' + '+days(test.days)+' at '+money(dayCost)+' per day = '+money(test.total)+'.',
  '', 'The information is worth '+money(test.evsi)+' before costs with the best responses. Perfect information is worth '+money(evpi)+'. '+stopAt(test,money)+' '+ranking(test,money),
  ...(test.responses?['','Your responses give up '+money(test.loss)+' on average.']:[]),
  '','## Response to the report',''];
 if(model.cutoffs?.length>1)lines.push(escape('The leading options tie near '+model.cutoffs.map(percent).join(' and ')+' chance of “'+c.first+'”.'),'');
 else if(cutoff!==null)lines.push(escape('The options tie near '+percent(cutoff)+' chance of “'+c.first+'”.'),'');
 test.signals.forEach((s,i)=>{
  const label=signalName(c,test,i);
  const updated=s.chance&&(c.outcomes?'Updated chances · '+chances(c,s.posterior)+'. '+c.option+' now averages '+money(s.expected):
   'Updated chance of “'+c.first+'” '+percent(s.posterior));
  const selected=s.selected?'Your response · '+s.selected+' for '+money(s.value)+' before costs. Best response · ':'';
  lines.push('- '+escape('Report of “'+label+'” · '+(s.chance?
   percent(s.chance)+' likely. '+updated+'. '+selected+(s.switches?'Switch to ':'Choose ')+action(model,s)+' for '+money(s.best)+' before costs. Perfect further information is worth at most '+money(s.remaining)+'.':
   'impossible under these assumptions.')));
 });
 lines.push('','Plan for one report. Follow the agreed stopping rule. The model holds payoffs fixed, assumes no effect from testing itself and gives no rule for peeking early or repeating the test. Amounts and percentages are rounded.');
 return lines.join('\n');
}

// A probability is neither confidence in the estimate nor its importance.
// Leave each assumption unplaced for a human judgement on both axes.
export function assumptionMap(model,test,source){
 const {title,choice:c,currency,dayCost}=model;
 const money=experimentAmount(currency);
 const rows=[
  ...(c.shared?['One event determines all uncertain options :: test: Check that the same outcome applies to each option']:[]),
  ...(c.outcomes?[
   'Starting chances · '+chances(c,model.now.posterior)+' :: test: Check comparable cases',
   ...test.conditionals.map(row=>'When “'+row.outcome+'” is true · '+reportRates(test,row)+' :: test: Validate the whole test’s report rates')
  ]:[
  'The chance of “'+c.first+'” is '+percent(c.p)+' :: test: Check comparable cases',
  'First outcome · When “'+c.first+'” is true, the report is correct '+percent(test.accuracy)+' of the time :: test: Validate first-outcome reports',
  'Second outcome · When “'+c.second+'” is true, the report is correct '+percent(test.secondAccuracy)+' of the time :: test: Validate second-outcome reports']),
  (test.n===null?'The quoted test':'A sample of '+test.n)+' costs '+money(test.cost)+' before delay :: test: Confirm the quote',
  'Waiting '+days(test.days)+' costs '+money(dayCost)+' per day :: test: Check the opportunity cost',
  'Testing leaves outcomes and payoffs unchanged :: test: Look for effects of running the test'
 ];
 const headline='Assumptions · '+title+' · '+test.name;
 const labels=c.outcomes?[...c.outcomes.map(o=>o.name),...test.reports]:[c.first,c.second];
 if([headline,...labels].some(s=>/::|\/\/|@|\[\[|\]\]/.test(s)))
  throw Error('Simplify the title, test or outcome names before copying a map.');
 return markdownBlock('volvelle map',styledProjection(source,['preset: assumptions','title: '+headline,'',...rows].join('\n')));
}

// Reports carry the mean of the action chosen afterwards. That keeps the
// fixed policy legible even if several studies are compared in one tree.
// Guard the projected choice against decimal or tree-grammar changes.
export function experimentTree(model,source,plan){
 const {title,currency,choice:c,now,tests,min}=model;
 const objective=min||!/^[£$€]$/.test(currency);
 const baseline='Now · '+action(model,now);
 // Try shorter human-readable literals first. A close choice or exact
 // tie can need the full round-trip decimal, even at ordinary payoffs.
 for(const number of [n=>decimal(Number(n.toPrecision(12))),decimal]){
  const comparison=plan||model;
  const lines=['title: '+title+(plan?' · when to stop':' · test first?'),(min?'min: ':objective?'max: ':'currency: ')+currency,
   '// Branches use the expected value of the response to each report.',
   plan?'// First fee and delay on the branch. Each report includes any follow-up gain net of further fees and delay.':
    '// Fees and waiting costs are paid once, before observing the report.',
   'Test first?','  '+baseline+': '+number(now.best)];
  for(const [k,t] of tests.entries()){
   lines.push('  Test · '+t.name+': '+number(min?t.total:-t.total));
   for(const [i,s] of t.signals.entries())if(s.chance){
    const next=plan?.rows[k].branches[i].next;
    const response=next?'Run '+next.name:s.selected??action(model,s);
    lines.push('    Report · '+signalName(c,t,i)+' → '+response+' (p='+number(s.chance)+'): '+number((s.value??s.best)+(min?-1:1)*(next?.net??0)));
   }
  }
  const body=styledProjection(source,lines.join('\n'));
  try{
   if(/\[\[|\]\]/.test(body))throw Error();
   const result=outcome(body,false);
   const expected=[{name:baseline,afterFee:now.best},...(plan?.rows||tests).map(t=>({name:'Test · '+t.name,afterFee:t.afterFee}))];
   const winners=[...(comparison.action==='test'?[]:[baseline]),...comparison.leaders.map(name=>'Test · '+name)];
   if(result.options.length!==expected.length||result.options.some(({label,value},i)=>
     label!==expected[i].name||Math.abs(value-expected[i].afterFee)>1e-10*Math.max(1,Math.abs(value)))||
     result.winners.length!==winners.length||result.winners.some(name=>!winners.includes(name)))throw Error();
   return markdownBlock(objective?'volvelle-decision':'volvelle tree',body);
  }catch{/* The next precision must pass the same comparison. */}
 }
 throw Error('A fixed tree would change a label, value or tie. Copy the experiment brief instead.');
}
