import {parse,readRange} from '../../bets/parse.js';
import {validators} from '../../bets/edit-targets.js';
import {CONDITIONS,lossText,warningText} from '../../bets/format.js';
import bets from '../../volvelle/figures/bets.js';

export function portfolio(source){
 const {groups,unit,warnings}=parse(source);
 const items=groups.flatMap(group=>group.bets.map(bet=>({
  key:bet.srcLine,title:bet.srcLine+' · '+group.name+' › '+bet.name,unit,bet
 })));
 return {items,warnings:warnings.map(warningText)};
}

const amounts=['stake','odds','payoff'];
const valueOf=(values,key,original)=>values[key]?.trim()??original;
const split=line=>{
 const at=line.search(/\s+\/\/|\s*$/);
 return [line.slice(0,at),line.slice(at)];
};

// Bets uses one-based line numbers. Change only the selected value spans.
// A note may carry grouped figures, significant trailing zeroes and comments.
export function changeBet(source,key,values){
 const {bet,unit}=portfolio(source).items.find(row=>row.key===key)??{};
 if(!bet)throw Error('Select a bet first.');
 if(Object.values(values).some(v=>/[\r\n]/.test(v)))throw Error('Keep each field on one line.');
 const lines=source.split('\n');
 const [line,comment]=split(lines[key-1]);
 const name=valueOf(values,'name',bet.name);
 if(name!==bet.name&&!validators.name(name))throw Error('Use a plain bet name without a colon or comment.');
 let code=name===bet.name?line:line.replace(/^(\s*)[^:]*?(\s*:)/,(_,pad,end)=>pad+name+end);
 const expected={};
 for(const field of amounts){
  const value=valueOf(values,field,bet.authored[field]??'');
  if(value===(bet.authored[field]??''))continue;
  const range=readRange(value,unit),odds=field==='odds';
  if(!range||range.lo<0||range.hi<range.lo||(odds?range.hi>100:range.percent))
   throw Error(odds?'Use odds from 0 to 100%, low to high.':'Use a non-negative '+field+' or an increasing range of amounts.');
  const pattern=new RegExp('([:,]\\s*'+field+'\\s+)(?:[^,]|(?<=\\d),(?=\\d))+?(?=\\s*(?:,(?!\\d)|$))','i');
  const next=value+(!range.percent&&odds?'%':'');
  code=code.replace(pattern,(_,prefix)=>prefix+next);
  expected[field]=range.text;
 }
 lines[key-1]=code+comment;
 const kill=valueOf(values,'kill',bet.kill?.text??''),by=valueOf(values,'by',bet.kill?.by??'');
 if(kill!==(bet.kill?.text??'')||by!==(bet.kill?.by??'')){
  if(by&&!kill)throw Error('A stop date needs a condition.');
  if(by&&!/^\d{4}-\d{2}-\d{2}$/.test(by))throw Error('Use YYYY-MM-DD for the stop date.');
  const criterion=kill+(by?' by '+by:'');
  if(bet.kill){
   const i=bet.kill.srcLine-1,[child,tail]=split(lines[i]);
   const prefix=child.match(/^\s*kill:\s*/i)[0];
   if(criterion)lines[i]=prefix+criterion+tail;
   else if(tail.trim())lines[i]=child.match(/^\s*/)[0]+tail.trimStart();
   else lines.splice(i,1);
  }else lines.splice(key,0,'    kill: '+criterion);
 }
 const result=lines.join('\n');
 const after=portfolio(result),next=after.items.find(row=>row.key===key)?.bet;
 // With duplicate attributes the parser retains the first spelling for
 // diagnostics but deliberately excludes that bet from the simulation.
 if(!next||next.name!==name||amounts.some(k=>k in expected?
    !next[k]||next.authored[k]!==expected[k]:next.authored[k]!==bet.authored[k])||
   (next.kill?.text??'')!==kill||(next.kill?.by??'')!==by)
  throw Error('Check this bet in Edit source. A field is missing, repeated or would change meaning.');
 return {source:result,key};
}

export function reviewPortfolio(before,after){
 const [a,b]=[before,after].map(source=>bets.inspect({source}).p);
 const risk=(sim,key)=>lossText(sim.scenarios[key])??'unavailable';
 const change=key=>risk(a,key)+' → '+risk(b,key);
 const excluded=b.bets.size-b.scoreableCount;
 return 'Portfolio loss chance. '+CONDITIONS.independent.label+' · '+change('independent')+
  '. '+CONDITIONS.shared.label+' · '+change('shared')+'.'+(excluded?' Excluded from runs · '+excluded+'.':'');
}
