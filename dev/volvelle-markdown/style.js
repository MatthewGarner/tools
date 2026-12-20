import {SCHEMES,schemeRoles,guard,hex} from '../../assets/schemes.js';
import {faces} from '../../volvelle/typography.js';

// Optional controls, built only on first use. The Markdown source is still
// authoritative. A palette never silently removes a custom colour or font.
export function styleEditor(host,{el,action,read,commit,pending}){
 const panel=el(host,'details');
 const summary=el(panel,'summary','Style');
 let grid,fields,issue,apply;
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
   el(strip,'span','Aa');el(strip,'span',mode);
  }
  const swatch=()=>{
   const model={palette:palette.value||'ember'};
   for(const key of ['paper','ink','accent']){
    const color=fields[key].value.trim();
    if(hex(color))model[key]=color;
   }
   const {sans,serif}=faces(values());
   for(const [i,row] of [...sample.children].entries()){
    const {paper,ink,accent}=schemeRoles(model,!!i);
    Object.assign(row.style,{backgroundColor:paper,color:guard(ink,[paper]),fontFamily:sans});
    Object.assign(row.firstChild.style,{color:guard(accent,[paper]),fontFamily:serif});
   }
  };
  function field(key,title,placeholder){
   const input=el(el(grid,'label',title),'input');fields[key]=input;
   input.type='text';input.autocomplete='off';input.spellcheck=false;input.placeholder=placeholder;
  }
  field('accent','Accent','Auto');
  field('ink','Ink','Auto');
  field('paper','Paper','Auto');
  field('display-font','Title font','Instrument Serif');
  field('body-font','Body font','DM Sans');
  el(form,'p','Leave colours blank or enter hex codes like #216454. The preview adjusts contrast. Local fonts apply in reading view.').className='sub';
  issue=el(form,'div');issue.setAttribute('role','alert');
  apply=action(form,'Apply style',()=>{
   try{
    commit(values());panel.open=false;summary.focus({preventScroll:true});
   }catch(e){issue.textContent=e.message}
  });
  action(form,'Cancel',()=>{reset(read());swatch();pending();panel.open=false;summary.focus({preventScroll:true})});
  form.oninput=()=>{issue.textContent='';apply.disabled=!dirty();swatch();pending()};
  return swatch;
 }
 let swatch;
 panel.ontoggle=()=>{
  if(!panel.open)return;
  swatch??=build();
  if(!dirty())reset(read());
  swatch();pending();
 };
 return {dirty,lock(disabled){if(grid)grid.parentElement.disabled=disabled},
  refresh(){if(grid){reset(read());swatch()}}};
}
