import {baselineView} from './map-compare.js';
import {mount} from './map-reader.js';
import {axisValue,saveAxes,zoneSource,saveZones,inheritedZones,changePosition,removeItem,saveItem,saveVerdict} from './map-edits.js';
import {PRESETS,PRESET_NAMES} from '../map/zones.js';
import {gaugeHandoff,gaugeHandoffIssue} from '../map/handoff.js';
import {handoffHref,handoffMeta,handoffReturnHref} from '../assets/handoff.js';
import {esc} from '../assets/svg.js';

const input=(label,key,v='',attr='')=>`<label>${esc(label)}<input name="${key}" value="${esc(String(v??''))}" ${attr}></label>`;
const button=(name,label)=>`<button type="button" name="${name}">${esc(label)}</button>`;
const field=({key='',val=''}={},i=-1)=>`<div class="mp-fields" data-index="${i}">
 ${input('Field','key',key)}${input('Value','val',val)}<button type="button" name="remove" aria-label="Remove field">×</button></div>`;

function openForm(api,title,body,apply,extra=''){
 const modal=api.dialog(title,`<form class="mp-form">${body}
  <div class="mp-actions">${extra}<button class="primary" type="submit">Apply changes</button></div></form>`);
 const form=modal.querySelector('form');
 form.onsubmit=e=>{
  e.preventDefault();
  try{
   const text=apply(form);
   modal.close();api.write(text);
  }catch(err){modal.querySelector('#issue').textContent=err.message}
 };
 return form;
}
function verdict(api,source,{model,ro}){
 const mode=model.autoVerdict?'automatic':model.verdict!=null&&ro.verdict?'custom':'hidden';
 const form=openForm(api,'Map verdict',`<label>Show<select name="mode">
  <option value="hidden">No verdict</option><option value="custom">My own text</option>
  <option value="automatic">Automatic verdict</option></select></label>
  ${input('Your verdict','verdict',ro.verdict)}
  <p>Automatic text updates as points move. Your own text stays fixed, including when readers try other positions.</p>`,
  f=>saveVerdict(source,f.elements.mode.value,f.elements.verdict.value));
 form.elements.mode.value=mode;
 const update=()=>form.elements.verdict.closest('label').hidden=form.elements.mode.value!=='custom';
 form.elements.mode.onchange=update;update();
}
function axes(api,source,{model}){
 const form=openForm(api,'Axes & preset',`<label>Preset<select name="preset">
 <option value="">Custom</option>${PRESET_NAMES.map(k=>`<option value="${k}" ${model.preset===k?'selected':''}>${k[0].toUpperCase()+k.slice(1)}</option>`).join('')}</select></label>
 <p>Leave either axis empty to inherit the preset. Add endpoints in brackets, like Evidence (none → strong).</p>
 ${input('Horizontal axis · X','x',axisValue(model.axes.x))}${input('Vertical axis · Y','y',axisValue(model.axes.y))}
 <p>Custom axes and zone declarations stay in place when you switch presets.</p>`,
  f=>saveAxes(source,Object.fromEntries(new FormData(f))));
 const preview=()=>{
  const def=PRESETS[form.elements.preset.value];
  for(const k of ['x','y'])form.elements[k].placeholder=axisValue(def?.axes[k])||k.toUpperCase();
 };
 preview();form.elements.preset.onchange=preview;
}
function zones(api,source,{model,zones}){
 const inherited=inheritedZones(model.preset);
 const guide=inherited?`<details><summary>Preset zone definitions</summary><pre>${esc(inherited)}</pre>
 ${button('copyRules','Use these as a starting point')}</details>`:'';
 const form=openForm(api,'Zones',`<p>The first matching rule wins. Your first custom rule replaces all preset rules. A grid catches any remaining points.</p>
 <label>Zone declarations<textarea name="declarations" rows="7" spellcheck="false" placeholder="zone Try first: x &lt; 40 &amp; y &gt; 60
zones: grid 2x2
zone 2,2: Grow">${esc(zoneSource(source))}</textarea></label>
 <div class="mp-actions">${button('rule','+ Rule')+button('grid','+ Grid')+button('cell','+ Cell')}</div>
 <p>Rules accept x, y, x+y or x-y with &lt; or &gt;. Grids run from 1×1 to 6×6. Cell 1,1 is bottom left. Clear declarations to restore defaults.</p>
 ${guide}`,f=>saveZones(source,f.elements.declarations.value));
 const area=form.elements.declarations;
 const append=line=>{area.value+=(area.value.trim()?'\n':'')+line;area.focus();area.setSelectionRange(area.value.length-line.length,area.value.length)};
 form.elements.rule.onclick=()=>append('zone Priority: x > 60 & y > 60');
 form.elements.grid.onclick=()=>append('zones: grid 2x2');
 form.elements.cell.onclick=()=>append((zones.grid||/^\s*zones\s*:/mi.test(area.value)?'':'zones: grid 2x2\n')+'zone 1,1: Review');
 if(inherited)form.elements.copyRules.onclick=()=>append(inherited);
}
function inline(api,source,t,btn,index){
 const field=t.fields[index];
 const editor=document.createElement('input');
 editor.value=field?field.val:t.label;
 editor.setAttribute('aria-label',field?'Edit '+field.key:'Rename item');
 editor.onkeydown=e=>{
  // Removing a focused input fires blur synchronously in Chromium.
  if(e.key==='Escape'){e.preventDefault();editor.onblur=null;editor.replaceWith(btn);btn.focus()}
  if(e.key==='Enter'){e.preventDefault();editor.blur()}
 };
 editor.onblur=()=>{
  if(!editor.isConnected)return;
  editor.replaceWith(btn);
  if(editor.value===(field?field.val:t.label))return;
  const fields=t.fields.map((f,i)=>({...f,index:i,val:i===index?editor.value:f.val}));
  try{api.write(saveItem(source,t.srcLine,{...t,label:field?t.label:editor.value,fields}))}
  catch(err){api.message(err.message)}
 };
 btn.replaceWith(editor);
 editor.focus();editor.select();
}
function item(api,source,r,t){
 const suggested=r.zones.def?.fields.filter(k=>!t?.fields.some(f=>f.key===k))||[];
 const coord='type="number" inputmode="decimal" step="any" min="0" max="100"';
 const form=openForm(api,t?'Edit item':'Add item',`${input('Label','label',t?.label,'required')}
 <div class="mp-pair">${input('X · '+r.zones.x.label,'x',t?.x,coord)+input('Y · '+r.zones.y.label,'y',t?.y,coord)}</div>
 <div class="mp-actions"><span>Leave both empty to place later.</span>${button('clear','Unplace')}</div>
 <fieldset><legend>Fields</legend>${t?.fields.map(field).join('')||''}</fieldset>
 <div class="mp-actions">${suggested.map(k=>button('add-'+k,'+ '+k)).join('')+button('add-field','+ Field')}</div>`,
 f=>{
  const values=f.elements;
  const fields=Array.from(f.querySelectorAll('.mp-fields'),row=>({
   key:row.querySelector('[name=key]').value.trim(),val:row.querySelector('[name=val]').value.trim(),index:+row.dataset.index
  }));
  const text=saveItem(source,t?.srcLine,{label:values.label.value,x:values.x.value===''?null:values.x.valueAsNumber,
   y:values.y.value===''?null:values.y.valueAsNumber,fields});
  if(!t)api.state.index=r.model.items.length;
  return text;
 },t?button('deleteItem','Delete item'):'');
 form.elements.clear.onclick=()=>{form.elements.x.value='';form.elements.y.value=''};
 form.onclick=e=>{
  const btn=e.target.closest('button[type=button]');
  if(!btn)return;
  if(btn.name==='remove')btn.closest('.mp-fields').remove();
  if(btn.name.startsWith('add-')){
   const key=btn.name==='add-field'?'':btn.name.slice(4);
   const list=form.querySelector('fieldset');
   list.insertAdjacentHTML('beforeend',field({key}));
   list.lastElementChild.querySelector(key?'[name=val]':'input').focus();
  }
  if(btn.name==='deleteItem'){
   form.closest('dialog').close();api.state.index=0;
   api.write(removeItem(source,t.srcLine));
  }
 };
 form.elements.label.focus();
}
async function gauge(api,source,{model,ro}){
 const doc=gaugeHandoff(model,ro);
 if(!doc)return;
 const back=await handoffReturnHref('/map/',{t:source});
 const link=back&&await handoffHref('/gauge/',{t:doc},handoffMeta('map','question-set',model.title||'Assumption check',back));
 if(link)location.href=link;
 else api.message('This map is too large for Group estimates. Split it into smaller maps.');
}
function footer({model,ro}){
 if(model.preset!=='assumptions'||!ro.flagged.length)return '';
 const issue=gaugeHandoffIssue(model,ro);
 return `<div class="mp-row mp-gauge"><p>${esc(issue||'Ask for independent estimates on untested assumptions. These judgements still need a test.')}</p>
 ${issue?'':'<button type="button" data-map="gauge">Open in Group estimates →</button>'}</div>`;
}
export function mountMap(host,source,options){
 const state=options.state||{};
 const api={...options,state};
 mount(host,source,state,options.context||{},options.edit?{
  footer,
  baseline:r=>baselineView(r,api,source),
  move(t,x,y){
   try{api.write(changePosition(source,t.srcLine,x,y))}
   catch(err){api.message(err.message)}
  },
  action(cmd,r,t,btn){
   if(cmd==='rename'||cmd.startsWith('field-'))inline(api,source,t,btn,cmd==='rename'?-1:Number(cmd.slice(6)));
   if(cmd==='line')api.line(t.srcLine);
   if(cmd==='axes')axes(api,source,r);
   if(cmd==='verdict')verdict(api,source,r);
   if(cmd==='zones')zones(api,source,r);
   if(cmd==='add'||cmd==='item')item(api,source,r,cmd==='item'?t:null);
   if(cmd==='gauge')gauge(api,source,r).catch(()=>api.message('Group estimates could not open this map.'));
  }
 }:null);
}
