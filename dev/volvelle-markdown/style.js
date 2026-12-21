import {SCHEMES,schemeRoles,guard,hex} from '../../assets/schemes.js';
import {styleSets,writeStyle,readStyle,brandKeys} from '../../volvelle/brand.js';
import {faces} from '../../volvelle/typography.js';

// Optional controls, built only on first use. The Markdown source is still
// authoritative. A palette never silently removes a custom colour or font.
export function styleEditor(host,{el,action,read,commit,pending}){
 const panel=el(host,'details');
 const summary=el(panel,'summary','Style');
 let grid,fields,issue,apply,locked=false;
 const values=()=>Object.fromEntries(Object.entries(fields).map(([k,v])=>[k,v.value.trim()]).filter(([,v])=>v));
 const dirty=()=>!!grid&&Object.values(fields).some(v=>v.value!==v.dataset.was);
 function reset(profile){
  if(!grid)return;
  for(const [k,field] of Object.entries(fields))field.dataset.was=field.value=profile[k]||'';
  issue.textContent='';apply.disabled=true;
 }
 function build(){
  const form=el(panel,'fieldset');
  el(form,'legend','Figure style');
  form.disabled=locked;
  const presets=el(form,'div');presets.className='looks';
  const buttons=[];
  function choose(style){
   for(const [key,field] of Object.entries(fields))field.value=style[key]||'';
   form.oninput();
  }
  for(const [name,profile] of Object.entries(styleSets)){
   const button=action(presets,name,()=>choose(profile));
   const mark=el(button,'span','Aa');
   mark.setAttribute('aria-hidden','true');
   mark.style.fontFamily=faces(profile).serif;
   buttons.push({profile,button,mark});
  }
  grid=el(form,'div');grid.className='style-grid';
  const label=el(grid,'label','Palette');
  const palette=el(label,'select');fields={palette};
  el(palette,'option','Automatic').value='';
  for(const key of Object.keys(SCHEMES))el(palette,'option',key[0].toUpperCase()+key.slice(1)).value=key;
  const sample=el(grid,'div');
  sample.setAttribute('role','img');
  sample.setAttribute('aria-label','Light and dark colours');
  for(const mode of ['Light','Dark']){
   const strip=el(sample,'div');
   const title=el(strip,'span','A');
   el(title,'span','2');
   el(strip,'span',mode);
  }
  const swatch=()=>{
   const model={palette:palette.value||'house'};
   for(const key of ['paper','ink','accent']){
    const color=fields[key].value.trim();
    if(hex(color))model[key]=color;
   }
   const settings=values(),{sans,serif,number}=faces(settings);
   for(const {button,profile,mark} of buttons){
    const dark=host.getRootNode().host?.style.colorScheme==='dark';
    const {paper,accent}=schemeRoles(profile,dark);
    mark.style.backgroundColor=paper;mark.style.color=guard(accent,[paper]);
    button.setAttribute('aria-pressed',brandKeys.every(k=>settings[k]===profile[k]));
   }
   for(const [i,row] of [...sample.children].entries()){
    const {paper,ink,accent}=schemeRoles(model,!!i);
    Object.assign(row.style,{backgroundColor:paper,color:guard(ink,[paper]),fontFamily:sans});
    Object.assign(row.firstChild.style,{color:guard(accent,[paper]),fontFamily:serif});
    row.firstChild.firstElementChild.style.fontFamily=number;
   }
  };
  function field(key,title,placeholder){
   const input=el(el(grid,'label',title),'input');fields[key]=input;
   input.type='text';input.autocomplete='off';input.spellcheck=false;input.placeholder=placeholder;
  }
  field('accent','Accent','Auto');
  field('ink','Ink','Auto');
  field('paper','Paper','Auto');
  field('display-font','Display font','Instrument Serif');
  field('body-font','Body font','DM Sans');
  field('number-font','Number font','Use body font');
  el(form,'p','Leave colours blank or enter hex codes like #216454. The preview adjusts contrast. Type the name of a local font.').className='sub';
  issue=el(form,'div');issue.setAttribute('role','alert');
  const actions=el(form,'div');actions.className='look-actions';
  apply=action(actions,'Apply style',()=>{
   try{
    commit(values());panel.open=false;summary.focus({preventScroll:true});
   }catch(e){issue.textContent=e.message}
  });
  action(actions,'Cancel',()=>{reset(read());swatch();pending();panel.open=false;summary.focus({preventScroll:true})});
  action(actions,'Defaults',()=>choose({}));
  const transfer=el(form,'div');transfer.className='look-actions';
  const file=el(transfer,'input');
  file.type='file';file.hidden=true;file.accept='.json,application/json';
  file.onchange=async()=>{
   const chosen=file.files[0];file.value='';
   if(!chosen)return;
   try{
    if(chosen.size>4096)throw Error('Choose a saved Volvelle style.');
    const profile=readStyle(await chosen.text());
    if(form.isConnected&&!form.disabled&&panel.open)choose(profile);
   }catch(err){issue.textContent=err.message}
  };
  action(transfer,'Load style',()=>file.click());
  action(transfer,'Save style',()=>{
   try{
    const win=host.ownerDocument.defaultView;
    const url=win.URL.createObjectURL(new win.Blob([writeStyle(values())+'\n'],{type:'application/json'}));
    const link=el(form,'a');link.href=url;link.download='volvelle-style.json';link.click();link.remove();
    win.setTimeout(()=>win.URL.revokeObjectURL(url),30000);
    issue.textContent='';
   }catch(err){issue.textContent=err.message}
  });
  form.oninput=event=>{if(event?.target===file)return;issue.textContent='';apply.disabled=!dirty();swatch();pending()};
  return swatch;
 }
 let swatch;
 panel.ontoggle=()=>{
  if(!panel.open)return;
  swatch??=build();
  if(!dirty())reset(read());
  swatch();pending();
 };
 return {dirty,lock(disabled){locked=disabled;if(grid)grid.parentElement.disabled=disabled},
  refresh(){if(grid){reset(read());swatch()}}};
}
