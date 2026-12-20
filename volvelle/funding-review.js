import {scanFences} from '../assets/figure-fence.js';
import {markdownBlock} from '../assets/markdown-block.js';
import {parse,readNumber} from '../bets/parse.js';
import {candidates,chooseFunding,selectFunding} from '../bets/funding.js';
import {readFundingNote} from '../bets/funding-inputs.js';
import {decisionBlock,selectedSource,withUnit,stakeText,netText} from '../bets/funding-record.js';
import {markdown} from './diagrams/model.js';
import {withBlockStyle,blockStyle} from './block-style.js';

export const judgements=['Yes','No','Still unsure'];
const header='Funding outcomes · ';
const id=row=>(row.i+1)+'. '+JSON.stringify([row.group,row.bet.name])+' ';
const unitLine=unit=>'Unit = '+JSON.stringify(unit);
const validDate=date=>/^\d{4}-\d\d-\d\d$/.test(date)&&Number.isFinite(Date.parse(date))&&new Date(date).toISOString().slice(0,10)===date;
const literal=value=>String(value).trim().replace(/\s+/g,' ').replace(/([\\`*_{}[\]()<>#+!|~$^&=-])/g,'\\$1');
const plain=new Intl.NumberFormat('en-GB',{useGrouping:false,maximumFractionDigits:6});
const number=n=>plain.format(n);
const sum=(rows,key)=>rows.reduce((n,r)=>n+r[key],0);
const difference=(a,b)=>Math.abs(a-b)<=32*Number.EPSILON*Math.max(Math.abs(a),Math.abs(b))?0:a-b;
export const signed=(n,unit)=>withUnit(netText(n),unit);
export const amount=(n,unit)=>withUnit(stakeText(n),unit);

function terms(source){
 const board=parse(source);
 return JSON.stringify([board.unit,candidates(board).map(({group,bet:b})=>[group,b.name,b.stake,b.odds,b.payoff])]);
}

// A comparison is a proposal. The author must separately confirm that
// money actually went to this set. A changed example cannot prove that.
export function openReview(text){
 const {model,rules}=readFundingNote(text);
 const result=chooseFunding(candidates(model),rules);
 const unit=model.unit||'units';
 const {blocks}=scanFences(text,info=>['text','volvelle bets','volvelle-bets'].includes(info.trim())?{tool:info.trim()}:null);
 const records=blocks.filter(b=>b.figure.tool==='text'&&b.figure.source.startsWith('Funding decision'));
 let selection=selectFunding(result);
 if(records.length||/^## Recorded choice\s*$/m.test(text)){
  const data=records[0]?.figure.source;
  const ids=data?.split('\n')[1]?.match(/^Chosen = \[([0-9,]*)\]$/)?.[1];
  const mismatch='The recorded choice and the original inputs disagree. Use the saved note or recalculate a new trial.';
  if(records.length!==1||ids===undefined)throw Error(mismatch);
  const mask=ids?ids.split(',').reduce((v,i)=>v|(1<<(Number(i)-1)),0):0;
  try{selection=selectFunding(result,mask)}catch{throw Error(mismatch)}
  if(data!==decisionBlock(selection,unit))throw Error(mismatch);
 }
 const {choice:best,budget,rows}=selection;
 if(!best.size)throw Error('No bets were selected. There are no funded outcomes to compare.');
 const choices=blocks.filter(b=>b.figure.tool!=='text');
 const chosen=choices[0]?.figure.source;
 if(choices.length>1||chosen&&terms(chosen)!==terms(selectedSource(model,best)))
  throw Error('The funded figure and the recalculated set disagree. Check the original note before reviewing it.');
 const history=blocks.filter(b=>b.figure.tool==='text'&&b.figure.source.startsWith(header));
 let previous;
 for(const {figure} of history){
  const [title,u,...lines]=figure.source.split('\n'),date=title.slice(header.length);
  if(!validDate(date)||previous?.date>=date||u!==unitLine(unit)||lines.length!==best.size)
   throw Error('Check the dates, unit and number of bets in Funding outcomes.');
  const values=best.selected.map((r,i)=>{
   const line=lines[i],prefix=id(r);
   const fields=line.startsWith(prefix)&&/^(?:pending|spent ([\d.]+) received ([\d.]+))$/.exec(line.slice(prefix.length));
   if(!fields)throw Error('Check the bet order, names and amounts in Funding outcomes.');
   return {spent:fields[1]??number(r.stake),received:fields[2]??''};
  });
  assess({best},values);
  previous={date,values};
 }
 let profile={};
 if(chosen)try{profile=blockStyle(chosen,'bets')}catch{}
 return {text,unit,best,budget,recommended:result.best,gap:selection.gap,custom:selection.custom,title:model.title||'Funding choice',profile,previous,
  verified:!!chosen,unfunded:rows.filter(r=>!best.selected.includes(r)).map(r=>r.label)};
}

const money=(value,name)=>{
 const n=readNumber(value);
 if(n===null||n<0||!Number.isSafeInteger(Math.round(n*1e6))||String(value).split('.')[1]?.replace(/0+$/,'').length>6)
  throw Error('For '+name+', enter a non-negative amount with up to six decimal places. Use larger units for big amounts.');
 return n;
};

// Pending is not zero. Compare like with like by including exactly the
// same closed positions on both sides. Never impute a rejected alternative.
export function assess({best},values){
 if(!Array.isArray(values)||values.length!==best.size)throw Error('Keep one result per funded bet.');
 const rows=best.selected.map((r,i)=>{
  const {spent,received}=values[i];
  if(!String(received??'').trim())return {...r,closed:false};
  const cost=money(spent,r.label),income=money(received,r.label);
  const actual=difference(income,cost);
  return {...r,closed:true,cost,income,actual,gap:difference(actual,r.net)};
 });
 const closed=rows.filter(r=>r.closed);
 const spend=sum(closed,'cost'),income=sum(closed,'income');
 const gross=sum(closed,'gross'),stake=sum(closed,'stake');
 const actual=difference(income,spend),expected=difference(gross,stake);
 const costChange=difference(stake,spend),incomeChange=difference(income,gross);
 return {rows,count:closed.length,complete:closed.length===rows.length,actual,expected,spend,income,
  costChange,incomeChange,gap:difference(actual,expected)};
}

export function comparison(review,reading){
 if(!reading.count)return '';
 const {unit,profile}=review;
 const {complete,actual,expected,costChange}=reading;
 // Reconcile the visible precision of the two totals. The model may have
 // more than six decimal places after integrating the authored ranges.
 const [start,end,cost]=[expected,actual,costChange].map(n=>Math.round(n*1e6));
 const receipts=end-start-cost;
 if(![start,end,cost,receipts].every(Number.isSafeInteger))return '';
 const delta=n=>(n>0?'+':'')+number(n/1e6);
 const lines=['title: '+(complete?'Net return':'Resolved bets only'),
  'unit: '+unit,'Expected = '+number(start/1e6),'Receipts = '+delta(receipts),
  'Spending = '+delta(cost),'Actual = total'];
 // Plain Markdown still works for units or amounts outside chart limits.
 try{return markdown('volvelle-waterfall',withBlockStyle(lines.join('\n'),profile))}
 catch{return ''}
}

export function appendReview(review,{date,values,confirmed,evidence,judgement,next}){
 if(confirmed!==true)throw Error('Confirm the set you funded before recording the review.');
 if(!validDate(date)||review.previous?.date>=date)throw Error('Choose a valid review date later than any previous review.');
 const reading=assess(review,values);
 if(!reading.count)throw Error('Enter receipts for at least one resolved bet. Use 0 for no return.');
 if(!evidence?.trim()||!next?.trim()||!judgements.includes(judgement))
  throw Error('Add the evidence, your judgement and what you would do next.');
 const {unit,best,text}=review;
 const {rows,complete,count,actual,expected,costChange,incomeChange,gap}=reading;
 for(const [i,r] of rows.entries()){
  if(!r.closed&&readNumber(values[i].spent)!==r.stake)
   throw Error('Finish the receipts for '+r.label+' or leave the original spending while it is pending.');
 }
 const show=n=>literal(signed(n,unit));
 const lines=['## Funding review · '+date,
  (complete?count===1?'One bet resolved.':'All '+count+' resolved.':count+' of '+best.size+' resolved. Pending bets are excluded from both totals.')+
   ' Expected net '+show(expected)+'. Actual net '+show(actual)+'. Difference '+show(gap)+'.',
  'Change from receipts '+show(incomeChange)+'. Change from spending '+show(costChange)+'.',
  comparison(review,reading),
  'Evidence · '+literal(evidence),
  'Given what we knew then, would we fund the same set? **'+judgement+'**',
  'Next time · '+literal(next),
  'Amounts are cumulative. Receipts are gross. Net return is receipts less spending. Unfunded outcomes are unknown.',
  markdownBlock('text',[header+date,unitLine(unit),...rows.map(r=>id(r)+(r.closed?
   'spent '+number(r.cost)+' received '+number(r.income):'pending'))].join('\n'))
 ];
 const eol=text.includes('\r\n')?'\r\n':'\n';
 const section=(lines.filter(Boolean).join('\n\n')+'\n').replaceAll('\n',eol);
 const markdown=text+eol+eol+section;
 // A trailing open comment or unrelated fence could hide the appended record.
 const check=openReview(markdown);
 if(check.previous?.date!==date)throw Error('Close any unfinished comment or code block before adding a review.');
 return {markdown,section,reading};
}
