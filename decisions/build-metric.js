import {metric,decimal,calculate,claimedID} from '../volvelle/metrics.js';
import {scanFences} from '../assets/figure-fence.js';
import {calculationInfo} from '../volvelle/metric-info.js';
import {markdownBlock} from '../assets/markdown-block.js';

function cleanText(value){
 const text=String(value??'').trim();
 if(!text||/[\r\n`]/.test(text))throw Error('Use a short name on one line.');
 return text;
}

function literal(value,unit){
 const n=cleanText(value),measure=String(unit??'').trim();
 if(!/^-?(?:\d+(?:\.\d*)?|\.\d+)$/.test(n)||!Number.isFinite(+n))throw Error('Enter a number for each amount.');
 if(/[\s\[\]]/.test(measure))throw Error('Use a unit such as hours or £/hour.');
 return decimal(+n)+(measure&&measure!=='1'?' '+measure:'');
}

// Use the reader grammar for labels, arithmetic, units and references.
export function metricSource({id,title,first,value,unit,op,second,other,measure,from}){
 const name=cleanText(first);
 const head=['id: '+cleanText(id),'title: '+cleanText(title)];
 if(op){
  if(!['+','-','*','/'].includes(op))throw Error('Choose a calculation.');
  second=cleanText(second);
  if(name===second)throw Error('Give each input a different name.');
  let root='Result';
  while([name,second].includes(root))root+=' value';
  head.push(root+' = '+name+' '+op+' '+second);
 }
 if(from&&!/^[a-zA-Z][\w-]*$/.test(from))throw Error('Choose a named estimate.');
 head.push(name+' = '+literal(value,unit)+(from?' live [[#'+from+']]':''));
 if(op)head.push(second+' = '+literal(other,measure));
 const source=head.join('\n');
 metric(source);
 if(!from){
  const [result]=calculate(new Map([['',[source]]]));
  if(result.error||result.result?.issue)throw Error(result.error||result.result.issue);
 }
 return source;
}

// Avoid activating a broken link elsewhere merely by creating a new ID.
export function nextID(entries,path,title){
 const reserved=new Set();
 for(const e of entries){
  if(e.path===path&&e.tool==='metrics')reserved.add(claimedID(e));
  for(const r of e.refs??e.model?.rows.values()??[])
   if(r.mode&&(r.note||e.path)===path)reserved.add(r.id);
 }
 const slug=title.toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^[^a-z]+/,'').slice(0,50).replace(/-$/,'')||'input';
 let id=slug;
 for(let n=2;reserved.has(id);n++)id=slug+'-'+n;
 return id;
}

export const metricBlock=fields=>markdownBlock('volvelle-metrics',metricSource(fields));

const workspaceInfo=info=>info.trim()==='volvelle-boundary'?{tool:'boundary'}:calculationInfo(info);
export function appendCalculation(markdown,block){
 const {blocks}=scanFences(markdown,workspaceInfo);
 if(blocks.length>=32)throw Error('Use up to 32 calculations in one note.');
 const newline=markdown.match(/\r\n?|\n/)?.[0]||'\n';
 const next=markdown+(markdown?newline.repeat(/[\r\n]$/.test(markdown)?1:2):'')+block.replaceAll('\n',newline)+newline;
 if(scanFences(next,workspaceInfo).blocks.length!==blocks.length+1)
  throw Error('Close the unfinished Markdown block before adding a figure.');
 return next;
}

// A raw ratio isn't necessarily a probability. The author must name the
// event and choose to use this estimate as its chance in the new comparison.
export function estimateUse(entry){
 if(!entry?.model?.id||entry.error||!entry.result||entry.result.issue)return '';
 const {unit,value}=entry.result;
 if(/^(?:[£$€]|\p{L}{1,24})$/u.test(unit))return 'amount';
 return unit==='1'&&value>=0&&value<=1?'chance':'';
}

export function comparisonBlock(entry,fields){
 const kind=estimateUse(entry);
 if(!kind)throw Error('Link an amount with a unit or a chance between 0 and 1.');
 const question=cleanText(fields.question),option=cleanText(fields.option),alternative=cleanText(fields.alternative);
 const {value,unit}=entry.result;
 const currency=kind==='amount'?unit:fields.currency;
 const moneyUnit=/^[£$€]$/.test(currency);
 if(!moneyUnit&&!/^\p{L}{1,24}$/u.test(currency||''))throw Error('Choose a unit.');
 const objective=fields.goal==='min'?'min':moneyUnit?'currency':'max';
 if(option===alternative)throw Error('Give the options different names.');
 if([option,alternative].some(x=>/\[|\]|:|\(p=|^\/\//i.test(x)))throw Error('Name each option without payoff or probability settings.');
 const money=x=>{
  if(!/^-?\d+(?:\.\d{1,2})?$/.test(String(x))||Math.abs(Number(x))>Number.MAX_SAFE_INTEGER/100)throw Error('Enter a net amount with up to two decimal places.');
  return decimal(Number(x));
 };
 const link=decimal(value)+(fields.mode==='pinned'?' pinned':' live')+' [[#'+entry.model.id+']]';
 const rows=['title: '+question,objective+': '+currency,'Choose'];
 if(kind==='chance')rows.push('  '+option,'    Outcome','      Success (p='+link+'): '+money(fields.win),'      Otherwise (p=rest): '+money(fields.loss));
 else rows.push('  '+option+': '+link);
 rows.push('  '+alternative+': '+money(fields.fixed));
 return markdownBlock('volvelle-decision',rows.join('\n'));
}
