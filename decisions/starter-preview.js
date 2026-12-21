import {previewDecision} from './starter.js';

// A partial entry must not borrow a number from the example or a previous answer.
export function preview(form){
 const sample=form.querySelector('#try-case'),map=!!form.querySelector('.context');
 const box=form.querySelector('.first-look'),rows=box.querySelector('.values');
 const currency=form.elements.currency;
 const time={question:'Would automating the rota save time?',option:'Automate',alternative:'Use a template',chance:'60',win:'12',loss:'-3',fixed:'4'};
 const trial={question:'Should we open in the evening?',option:'Extend hours',alternative:'Keep hours',chance:'60',win:'900',loss:'-100',fixed:'300'};
 let filled=false;
 function paint(){
  box.hidden=true;
  const moneyUnit=['£','$','€'].includes(currency.value);
  const goal=form.elements.goal;
  goal.querySelector('[value=shared]').hidden=moneyUnit;
  if(moneyUnit&&goal.value==='shared')goal.value='max';
  form.querySelector('.unit-guide').textContent=goal.value==='shared'?
   'Compare all options across the same two outcomes. The shared event has one chance you can vary.':
   (goal.value==='min'?'Compare costs or time spent. The lowest expected value leads.':
    moneyUnit?'Use net amounts after costs. Enter a negative amount for a loss.':'Compare '+currency.value+(currency.value==='people'?' reached':currency.value==='points'?' gained':' saved')+'. You can add different outcomes for each option.');
  const fields=Object.fromEntries([...new FormData(form)].map(([k,v])=>[k,v.trim()]));
  sample.hidden=map||(!filled&&Object.keys(trial).some(k=>fields[k]));
  sample.textContent=filled?'Clear example':moneyUnit?'Try an evening service':'Try an example';
  if(!Object.values(fields).every(Boolean))return;
  let choice;
  try{({choice}=previewDecision(fields))}catch{return}
  const money=value=>(value<0?'−':'')+(moneyUnit?fields.currency:'')+Math.abs(value).toLocaleString('en-GB',{maximumFractionDigits:2})+(moneyUnit?'':' '+currency.value);
  box.querySelector('h2').textContent=choice.choice;
  rows.replaceChildren();
  const values=choice.options.map(o=>o.value);
  const lo=Math.min(...values,0),span=Math.max(...values,0)-lo||1;
  for(const option of choice.options){
   const row=document.createElement('div'),label=document.createElement('span'),amount=document.createElement('b'),bar=document.createElement('i');
   label.textContent=option.label;
   amount.textContent=money(option.value);
   bar.style.setProperty('--zero',(-lo/span*100)+'%');
   bar.style.setProperty('--left',((Math.min(option.value,0)-lo)/span*100)+'%');
   bar.style.setProperty('--span',(Math.abs(option.value)/span*100)+'%');
   row.classList.toggle('best',option.best);
   row.append(label,amount,bar);rows.append(row);
  }
  box.hidden=false;
 }
 sample.onclick=()=>{
  filled=!filled;
  for(const [key,value] of Object.entries(['minutes','hours','days'].includes(currency.value)?time:trial))form.elements[key].value=filled?value:'';
  paint();form.dispatchEvent(new Event('input',{bubbles:true}));
 };
 form.oninput=e=>{if(e.target!==form)filled=false;paint()};
 paint();
}
