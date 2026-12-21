import {simulate,target} from './futures.js';
import {pendingSurface} from '../volvelle/diagrams/pending.js';
import {parse} from '../volvelle/diagrams/model.js';
import {standaloneButton} from '../volvelle/metric-view.js';

const css=`
.futures{container-type:inline-size}
.futures .driver{padding:12px 0;border-top:1px solid var(--rule)}
.futures .driver strong{display:block}
.futures .driver label{margin-top:6px}
.futures .actions{margin:12px 0}
.futures .pick{margin-top:12px}
.futures .outcome{scroll-margin-top:12px;border-top:2px solid currentColor;padding-top:12px}
.futures .outcome:empty{display:none}
.futures .headline{background:var(--tint);margin:12px 0;padding:14px}
.futures .headline strong{display:block;font-size:1.3em}
.futures .odds{display:flex;border:1px solid currentColor;height:12px;margin-top:8px}
.futures .odds span:first-child{background:var(--accent)}
.futures .odds span+span{background:repeating-linear-gradient(45deg,currentColor 0 1px,transparent 1px 4px)}
.futures .heading{font-size:17px}
.futures .results{display:grid;gap:12px;grid-template-columns:repeat(auto-fit,minmax(min(190px,100%),1fr));margin:12px 0}
.futures .results>div{min-width:0;border-top:1px solid var(--rule);padding-top:10px}
.futures .results .odds span{margin:0}
.futures .results span{display:block;font-size:14px;margin-top:6px}
.futures .results strong{font-size:1.05em}
.futures .results p{margin:0}
.futures summary{cursor:pointer;font-weight:650;padding:12px 0;min-height:44px}
.futures .caption{margin-top:12px}
.futures [hidden]{display:none}
@container(max-width:330px){.futures .cells{grid-template-columns:minmax(0,1fr)}}
`;
const percent=(n,total)=>Number((100*n/total).toFixed(2))+'%';
function read(input){
 const raw=input.value.trim();
 if(!/^(?:\d+(?:\.\d+)?|\.\d+)$/.test(raw))throw Error('Enter a non-negative number for '+input.parentNode.firstChild.textContent+'.');
 return Number(raw);
}
export function showFutures({form,settings,report,open,study,kind,ranges,option,add,make,money,value}){
 const panel=add(form,'section','','futures'),sampling=kind==='simulation';
 add(panel,'style',css);
 const top=add(panel,'h3',sampling?'How often does '+option+' lead?':'What would it take for '+option+' to lead?');
 top.tabIndex=-1;
 const {catalogue}=study;
 const axes=ranges.map(r=>catalogue.inputs.find(a=>a.note===r.note&&a.id===r.id&&a.row===r.row));
 const label=(a,i)=>a.row+(axes.some((b,j)=>i!==j&&b.row===a.row)?' · '+a.id+' ('+(i+1)+')':'');
 const names=axes.map(label);
 const countLike=i=>['days','people','person','rides','visits','members'].includes(axes[i].unit)&&
  [ranges[i].low,ranges[i].high,axes[i].value].every(Number.isSafeInteger);
 const select=(parent,title,choices)=>{
  const item=add(add(parent,'label',title),'select');
  for(const name of choices)add(item,'option',String(name));
  return item;
 };
 const number=(parent,title,initial)=>{
  const field=add(add(parent,'label',title),'input');
  field.inputMode='decimal';field.value=initial;return field;
 };
 let readOptions;
 if(sampling){
  add(panel,'p','Vary your assumptions together. Each draw compares all options by expected value. Actual outcomes can still differ.');
  const help=add(panel,'details');
  add(help,'summary','How to choose the settings');
  add(help,'p','Uniform gives every part of the range equal weight. Whole numbers gives each integer the same chance. Triangular puts the peak at the current value. Your low and high are hard limits.','help');
  if(axes.length>1)add(help,'p','Choose how inputs move with one common factor. Two inputs at +1 move in step. Opposite signs move against each other. Zero makes an input independent.','help');
  const fields=axes.map((a,i)=>{
   const row=add(panel,'div','','driver');
   add(row,'strong',names[i]+' · '+value(ranges[i].low,a.unit)+' to '+value(ranges[i].high,a.unit));
   add(row,'p',(a.note?a.note+' › ':'')+a.id+' · Now '+value(a.value,a.unit),'help');
   const cells=add(row,'div','',axes.length>1?'cells':'');
   const shape=select(cells,'Distribution',['Uniform','Whole numbers','Triangular']);
   if(countLike(i)&&ranges[i].high-ranges[i].low<1e7)shape.selectedIndex=1;
   let movement;
   if(axes.length>1){
    movement=select(cells,'Shared movement',['−1','−0.75','−0.5','−0.25','0','+0.25','+0.5','+0.75','+1']);
    movement.selectedIndex=4;
   }
   return ()=>({...ranges[i],shape:['uniform','integer','triangular'][shape.selectedIndex],loading:movement?(movement.selectedIndex-4)/4:0});
  });
  const cells=add(panel,'div','','cells');
  const size=select(cells,'Samples',[1000,2000,5000,10000]);size.value='2000';
  const seed=number(cells,'Seed',42);
  readOptions=()=>({option,draws:Number(size.value),seed:read(seed),ranges:fields.map(f=>f())});
 }else{
  add(panel,'p','Find the lowest tested level that gives '+option+' your required lead over every rival. At each level, test every low and high combination of the other inputs.');
  const lever=select(panel,'Input to adjust',names);
  const levels=add(panel,'p','','help');
  const cells=add(panel,'div','','cells');
  const amount=number(cells,'Minimum lead ('+catalogue.currency+')',0),steps=number(cells,'Equal intervals',20);
  function explain(){
   const i=lever.selectedIndex,r=ranges[i],n=Number(steps.value),unit=axes[i].unit;
   levels.textContent=value(r.low,unit)+' to '+value(r.high,unit)+(n>0&&n<=1000&&Number.isInteger(n)?
    ' · '+(n+1)+' levels, spaced by '+value((r.high-r.low)/n,unit):'');
  }
  lever.onchange=()=>{
   const i=lever.selectedIndex,width=ranges[i].high-ranges[i].low;
   steps.value=countLike(i)&&width<=1000?width:20;
   explain();
  };
  steps.oninput=explain;lever.onchange();
  add(panel,'p','Zero allows a tie. Use a positive lead for a strict advantage. Levels can be fractional. An interval or an interior combination may hide another result.','help');
  readOptions=()=>({option,lever:lever.selectedIndex,lead:read(amount),steps:read(steps),ranges});
 }
 const buttons=add(panel,'div','','actions');
 const run=make(buttons,sampling?'Run simulation':'Find the lowest level',start,'calculate');
 const leave=()=>{clear();form.removeEventListener('ranges-close',clear);panel.remove();settings.hidden=report.hidden=false;open.focus()};
 make(buttons,'Back to ranges',leave);
 const status=add(panel,'p');status.setAttribute('role','status');
 const out=add(panel,'div','','outcome');out.tabIndex=-1;
 let plot,sequence=0;
 function clear(){
  sequence++;run.disabled=false;status.textContent='';
  plot?.dispose();plot=null;out.replaceChildren();
 }
 panel.oninput=e=>{e.stopPropagation();clear()};
 panel.onkeydown=e=>{
  if(e.key==='Enter'&&e.target.tagName==='INPUT'){e.preventDefault();start()}
 };
 form.addEventListener('ranges-close',clear,{once:true});
 function start(){
  clear();
  const ticket=sequence;
  run.disabled=true;
  const error=e=>{clear();status.textContent=e.message};
  try{
   const request=readOptions(),iterator=(sampling?simulate:target)(study,request);
   status.textContent='Checking assumptions…';
   function advance(){
    if(!panel.isConnected||ticket!==sequence)return;
    try{
     const end=performance.now()+7;
     do{
      const step=iterator.next();
      if(step.done){
       status.textContent='';
       run.disabled=false;
       if(sampling)showDistribution(step.value);
       else showTarget(step.value);
       const reproduce=add(out,'details');
       add(reproduce,'summary','Repeat this analysis');
       add(reproduce,'p','Keep the same notes, input order and settings. This copy includes selected note paths and input names, limits and values. It leaves out the Markdown.','help');
       const recipe=()=>JSON.stringify({kind,note:catalogue.note,title:catalogue.title,...request},null,2);
       standaloneButton(reproduce,add,recipe,'Copy settings as JSON','Copied the settings. Supply the original notes separately.');
       add(reproduce,'p','Add your Markdown as a notes object, keyed by note name. In the Tools repository, run the local command with the completed JSON file.','help');
       add(reproduce,'code','node dev/decision-study.mjs < request.json');
       const footer=add(out,'div','','actions');
       make(footer,'Adjust assumptions ↑',()=>{top.focus();top.scrollIntoView({block:'start'})});
       make(footer,'Back to ranges',leave);
       out.focus({preventScroll:true});out.scrollIntoView({block:'start'});
       return;
      }
      if(performance.now()>=end){
       status.textContent='Checked '+step.value.done+' of '+step.value.total;
       setTimeout(advance,0);
       return;
      }
     }while(true);
    }catch(e){error(e)}
   }
   setTimeout(advance,0);
  }catch(e){error(e)}
 }
 function showTarget(data){
  const {first,best,lead,passing,total,steps,lever,segments,shortfall}=data;
  const test=first??best,headline=add(out,'div','','headline');
  add(headline,'strong',first?'Lowest passing level · '+value(first.level,axes[lever].unit):'No tested level meets the target');
  add(headline,'p',first?names[lever]+' gives '+option+' a minimum lead of '+money(first.gap)+'.':
   'The closest result falls short by '+money(shortfall)+'. '+names[lever]+' at '+value(best.level,axes[lever].unit)+' gives a minimum lead of '+money(best.gap)+'.');
  add(out,'strong','Limiting case against '+test.rivals.join(' / '));
  for(const [i,n] of test.values.entries())add(out,'p',names[i]+' · '+value(n,axes[i].unit));
  add(out,'p',passing+' of '+(steps+1)+' levels met the '+money(lead)+' target. '+total+' combinations tested.'+(segments>1?' Passing levels are separated by failures.':''));
  add(out,'p','Only the tested levels and endpoints are covered. The original inputs are unchanged.','help');
 }
 function showDistribution(data){
  const {draws,options,interval,mean,standardError,seed}=data;
  const headline=add(out,'div','','headline');
  const selected=options.find(o=>o.label===option);
  add(headline,'strong',option+' leads in '+percent(selected.wins,draws)+' of samples');
  add(headline,'p','Average lead over the best rival · '+money(mean)+'.');
  add(out,'p','Highest average expected value · '+data.leading.join(' / '),'heading');
  const results=add(out,'div','','results');
  for(const row of options){
   const card=add(results,'div');
   add(card,'p',row.label);
   add(card,'strong',money(row.mean)+' average');
   const bar=add(card,'div','','odds');
   bar.setAttribute('aria-hidden','true');
   for(const n of [row.wins,row.ties])add(bar,'span').style.width=percent(n,draws);
   add(card,'span',percent(row.wins,draws)+' lead · '+percent(row.ties,draws)+' tie');
   add(card,'span',money(row.meanRegret)+' average regret');
   add(card,'span',money(row.worstRegret)+' worst sampled regret');
  }
  add(out,'p','Regret is how far an option falls behind the best choice for that draw. The most frequent winner can have a lower average value.','help');
  add(out,'strong',option+' · lead over the strongest rival');
  add(out,'p','P10 '+money(interval[0])+' · Median '+money(interval[1])+' · P90 '+money(interval[2]));
  if(data.markdown){
   const paper=add(out,'div','','paper');
   plot=pendingSurface(paper);
   const histogram=data.markdown.startsWith('```volvelle-histogram');
   plot.set(parse(histogram?'volvelle-histogram':'volvelle-distribution',data.markdown.split('\n').slice(1,-1).join('\n')));
   add(out,'p',histogram?'Each band counts sampled leads. The median and average above use the original draws.':'All sampled leads were equal.','help');
   standaloneButton(out,add,()=>data.markdown,histogram?'Copy histogram':'Copy distribution','Copied a fixed chart with no source links.');
  }else add(out,'p','Chart unavailable. '+data.chartIssue);
  const methods=add(out,'details');
  add(methods,'summary','How this was calculated');
  add(methods,'p',draws+' samples · seed '+seed+'. Standard error of the average lead · '+money(standardError)+'. This measures sampling noise. It cannot tell you whether the ranges are right.');
  add(methods,'p','Each input combines a shared and a separate standard normal draw. Multiply two movement settings for their correlation before converting to the chosen distributions. Final correlations may differ. The seed repeats the sequence for the same ordered inputs.');
  add(methods,'p','Expected values include the probabilities inside the decision. One reading feeds all its live references. Pinned values stay fixed. The middle 80% of sampled leads lie between P10 and P90, allowing for ties.');
 }
 settings.hidden=report.hidden=true;
 top.focus({preventScroll:true});panel.scrollIntoView({block:'start'});
}
