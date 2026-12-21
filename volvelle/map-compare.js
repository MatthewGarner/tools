import {parse} from '../map/parse.js';
import {comparisonSafety,mapDiff,mapDiffView} from '../map/diff.js';
import {toMarkdown} from '../map/readout.js';
import {snapStore} from '../assets/snapshots.js';
import {workToken} from '../assets/work-reference.js';
import {esc} from '../assets/svg.js';

const store=snapStore('map-snaps');
function snapshots(){
 const list=store.load();
 return Array.isArray(list)?list.filter(v=>typeof v?.label==='string'&&typeof v.src==='string'):[];
}
export function comparison(current,baseline){
 const model=parse(baseline.src);
 const safety=comparisonSafety(model,current);
 if(!safety.safe)return {warning:safety.warning};
 const diff=mapDiff(model,current);
 const {ghosts}=mapDiffView(diff,baseline.label);
 const facts=[];
 for(const {from,to,item} of diff.moved.values())facts.push(item.label+' · '+(from||'Unplaced')+' → '+(to||'Unplaced'));
 for(const item of diff.added)facts.push('Added · '+item.label);
 for(const item of diff.dropped)facts.push('Removed · '+item.label);
 return {model,label:baseline.label,ghosts,facts};
}

// Reuse the native baselines, addressed by content so another tab cannot
// silently change which map is being compared when it edits the local list.
export function baselineView(r,api,source){
 const {state}=api,list=snapshots();
 const selected=list.find(row=>workToken(row)===state.baseline);
 const diff=selected&&comparison(r.model,selected);
 const choices=list.map(row=>`<option value="${workToken(row)}" ${row===selected?'selected':''}>${esc(row.label)}</option>`);
 const report=diff?.warning?`<p class="mp-alert">${esc(diff.warning)}</p>`:diff?
  `<div>${diff.facts.map(text=>`<p>${esc(text)}</p>`).join('')||'<p>No position or item changes.</p>'}</div>
  <button type="button" name="copy">Copy comparison as Markdown</button>`:'';
 const html=`<details class="mp-compare" ${state.compareOpen?'open':''}>
  <summary>Compare positions${selected?' · '+esc(selected.label):''}</summary>
  <p>Baselines stay in this browser and are shared with Assumption map. Compare by item name, with coordinates rounded to one decimal place.</p>
  <div class="mp-row">
   <select aria-label="Compare with baseline"><option value="">No baseline</option>${choices.join('')}</select>
   <button type="button" name="save" ${r.records.length?'':'disabled'}>Save baseline</button>
   ${selected?'<button type="button" name="discard">Delete baseline</button>':''}
  </div>${report}</details>`;
 function wire(ui,draw){
  const panel=ui.querySelector('.mp-compare');
  const select=panel.querySelector('select');
  panel.ontoggle=()=>{if(panel.isConnected)state.compareOpen=panel.open};
  const choose=value=>{state.baseline=value;state.compareOpen=true;draw()};
  select.onchange=()=>choose(select.value);
  panel.querySelector('[name=save]').onclick=()=>{
   const current=snapshots();
   if(current.length>=20)return api.message('Assumption map stores 20 baselines. Delete a baseline to make space.');
   const label=new Date().toISOString().slice(0,19).replace('T',' ')+' UTC · '+(r.model.title||'Assumption map').slice(0,48);
   const row={label,src:source};
   const token=workToken(row);
   if(current.some(v=>workToken(v)===token))return choose(token);
   store.save([...current,row]);
   if(!snapshots().some(v=>workToken(v)===token))return api.message('This browser could not save the baseline.');
   choose(token);
  };
  const discard=panel.querySelector('[name=discard]');
  if(discard)discard.onclick=()=>{
   if(!discard.dataset.confirm){discard.textContent='Confirm deletion';discard.dataset.confirm='true';return}
   const current=snapshots(),index=current.findIndex(v=>workToken(v)===state.baseline);
   if(index>=0){current.splice(index,1);store.save(current)}
   if(snapshots().some(v=>workToken(v)===state.baseline))return api.message('Could not delete the baseline.');
   choose('');
  };
  const copy=panel.querySelector('[name=copy]');
  if(copy)copy.onclick=async()=>{
   const text=toMarkdown(r.ro,r.model,{comparison:diff});
   try{await navigator.clipboard.writeText(text);api.message('Comparison copied.')}
   catch{api.dialog('Copy comparison',`<textarea readonly rows="14">${esc(text)}</textarea>`).querySelector('textarea').select()}
  };
 }
 return {html,wire,ghosts:diff?.ghosts||[]};
}
