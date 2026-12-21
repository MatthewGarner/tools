import {scanFences} from '../assets/figure-fence.js';

// Keep the author's words in ordinary Markdown, including checkboxes edited
// in a note app. Checking means reviewed. It never sets a probability.
export function checklist(text){
 let scan;
 try{scan=scanFences(text,()=>({}))}catch{return []}
 const {blocks,lines}=scan;
 const items=[];
 for(let i=0;i<lines.length;i++){
  if(lines[i].text!=='## Assumptions to check'||!/^From .+ · Judgements copied from the map\.$/.test(lines[i+2]?.text))continue;
  if(blocks.some(b=>i>=b.start&&i<=b.end))continue;
  const decode=s=>s.replace(/\\(.)|&(lt|gt);/g,(_,char,entity)=>char||(entity==='lt'?'<':'>'));
  const source=decode(lines[i+2].text.slice(5,-' · Judgements copied from the map.'.length));
  for(let j=i+4;j<lines.length;j++){
   const found=/^- (?:\[([xX ])\] )?(.+)$/.exec(lines[j].text);
   if(!found)break;
   const [,mark,name]=found,at=lines[j].index+2;
   const checked=!!mark&&mark!==' ';
   items.push({source,name:decode(name),checked,change(){
    return text.slice(0,at)+(checked?'[ ] ':'[x] ')+text.slice(at+(mark?4:0));
   }});
  }
 }
 return items;
}
export function mapReview(host,text,apply,active,measure){
 const items=checklist(text);
 if(!items.length)return;
 const box=document.createElement('details');
 box.className='context';
 const head=document.createElement('summary');
 head.textContent='Assumptions to check · '+items.filter(r=>r.checked).length+' of '+items.length+' reviewed';
 box.append(head);
 const hint=document.createElement('p');
 hint.textContent='Mark what you’ve reviewed. Only edits to the calculation change the result.';
 box.append(hint);
 let previous;
 items.forEach(({source,name,checked,change},i)=>{
  if(source!==previous){
   const from=document.createElement('strong');
   from.textContent='Copied from '+source;box.append(from);
   previous=source;
  }
  const row=document.createElement('label'),tick=document.createElement('input');
  tick.type='checkbox';tick.checked=checked;
  tick.onchange=()=>apply(change(),i);
  row.append(tick,name);
  const group=document.createElement('div'),estimate=document.createElement('button');
  group.className='assumption-row';
  estimate.type='button';estimate.textContent='Estimate';
  estimate.setAttribute('aria-label','Estimate · '+name);
  estimate.onclick=()=>measure(name);
  group.append(row,estimate);box.append(group);
 });
 // Only collapse a completed list when entering the note. During an
 // edit the lazy import can resolve after a frame. Restore focus here.
 box.open=active!==undefined||items.some(row=>!row.checked);
 host.append(box);
 if(active!==undefined)box.querySelectorAll('input')[active]?.focus({preventScroll:true});
}
