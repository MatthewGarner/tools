// Preview a draft profile against the real figure. The editor receives just
// one source change on Apply, never the intermediate colour-picker values.
import {SCHEMES,schemeRoles,guard} from '../assets/schemes.js';
import {download} from '../assets/app-common.js';
import {brandKeys,validateBrand} from './brand.js';
import {faces} from './typography.js';
import {icon} from './art.js';
import {esc,modal} from './gallery.js';

let css;
export function prepareStyle(){
 if(!css)css=new Promise((resolve,reject)=>{
  const link=document.createElement('link');
  link.rel='stylesheet';link.href=new URL('./brand-panel.css',import.meta.url);
  link.onload=resolve;
  link.onerror=()=>{link.remove();css=null;reject(Error('Could not load the style panel. Try again.'))};
  document.head.append(link);
 });
 return css;
}

const sets={
 Journal:{palette:'sage','display-font':'Instrument Serif','body-font':'DM Sans'},
 Studio:{palette:'ocean','display-font':'DM Sans','body-font':'DM Sans'},
 Press:{palette:'ember','display-font':'Georgia','body-font':'Arial'},
 Ledger:{palette:'slate','display-font':'monospace','body-font':'DM Sans'}
};
const names=['Instrument Serif','DM Sans','Arial','Avenir Next','Georgia','Helvetica Neue','Verdana','system-ui','serif','monospace'];
const pigments=['accent','paper','ink'];
const cap=name=>name[0].toUpperCase()+name.slice(1);
const command=(action,name,cls='')=>`<button type="button" class="${cls}" data-style="${action}">${name}</button>`;
const font=(key,label)=>`<label>${label}<input aria-label="${label} font" autocomplete="off" data-type="${key}" list="local-faces" placeholder="Default" maxlength="64"></label>`;
const pigment=key=>`<label>${cap(key)}
 <span class="colour-value"><input type="color" aria-label="Pick ${key}" data-pick="${key}">
 <input type="text" aria-label="${cap(key)} hex" data-hex="${key}" autocomplete="off" spellcheck="false" maxlength="7"></span></label>`;

// Compare against two different system fallbacks. FontFaceSet.check also
// returns true for an unknown local face that needs no network download.
function missing(name){
 if(!name||names.includes(name)&&!['Arial','Avenir Next','Georgia','Helvetica Neue','Verdana'].includes(name))return false;
 const ctx=document.createElement('canvas').getContext('2d');
 const width=family=>{ctx.font='32px '+family;return ctx.measureText('Volvelle MWi 314').width};
 return ['serif','monospace'].every(base=>width("'"+name+"',"+base)===width(base));
}
export function showStyle({figure,figures,forTool,toolNames,context,openDialog,apply}){
 const options=context(660);
 const many=figures.length>1;
 let sample=figure,profile=forTool(figure.tool).readBrand(figure),night=options.dark,pending=null;
 const selector=many?`<select aria-label="Preview figure" hidden>${figures.map((f,i)=>
  `<option value="${i}" ${f===figure?'selected':''}>${i+1}. ${esc(toolNames[f.tool])}</option>`).join('')}</select>`:'';
 const scope=many?`<select aria-label="Apply style to"><option value="one">This figure</option>
  <option value="all">All ${figures.length} figures</option></select>`:'';
 openDialog('Figure style',`<div class="style-body">
  <div class="style-paper">
   <div class="style-proof-bar">${command('expand',icon('expand',16)+'<span>Expand preview</span>','link')+selector+command('theme',icon('theme',16)+'<span></span>','link')}</div>
   <div class="style-proof" tabindex="0" role="region" aria-label="Figure preview"></div>
  </div>
  <div class="style-options">
   <div class="style-line"><h4>Starting points</h4>${command('reset','Reset','link')}</div>
   <div class="style-presets">${Object.entries(sets).map(([name,p])=>
    command('set:'+name,`<span style="font-family:${faces(p).serif}" aria-hidden="true">Aa<i></i></span>${name}`)
   ).join('')}</div>
   <h4>Typography</h4>
   <div class="style-fonts">${font('display-font','Display')+font('body-font','Body')}</div>
   <datalist id="local-faces">${names.map(name=>`<option value="${name}"></option>`).join('')}</datalist>
   <div class="style-advice" role="status"></div>
   <h4>Palette</h4>
   <div class="palettes">${Object.keys(SCHEMES).map(key=>command('palette:'+key,`<span><i></i><i></i></span>${cap(key)}`)).join('')}</div>
   <div class="style-line"><h4>Custom colours</h4>${command('clear','Use palette','link')}</div>
   <div class="style-colours">${pigments.map(pigment).join('')}</div>
   <div class="style-contrast" role="status"></div>
   <div class="style-files">${command('import',icon('upload',15)+' Load style','link')+command('export',icon('download',15)+' Save style','link')}
   <input type="file" accept=".json,application/json" hidden></div>
  </div>
 </div>
 <div class="style-footer">${command('cancel','Cancel','link')+scope+command('apply','Apply style','primary')}</div>`,'style-panel');
 const find=selector=>modal.querySelector(selector);
 const body=find('.style-body'),proof=find('.style-proof'),issue=find('#issue');
 const button=name=>find('[data-style="'+name+'"]');
 const field=key=>find('[data-type="'+key+'"],[data-hex="'+key+'"]');
 const resetFields=()=>{for(const key of brandKeys)if(field(key))field(key).value=profile[key]||''};
 function error(message=''){
  issue.textContent=message;
  button('apply').disabled=button('export').disabled=!!message;
 }
 function preview(){
  pending=null;
  if(!body.isConnected||!modal.open)return;
  try{
   const engine=forTool(sample.tool),next=engine.withBrand(sample,profile);
   const width=Math.max(260,proof.clientWidth);
   const {svg}=engine.render(next,{...options,colors:night===options.dark?options.colors:undefined,
    article:true,prefix:'brand',width,dark:night});
   proof.innerHTML=svg;
   const art=proof.firstElementChild;
   edge();
   const inline=art.dataset.volvelleLayout==='article'||art.dataset.mapLayout==='article'||sample.view==='ripple';
   const fallback=[profile['display-font'],profile['body-font']].filter(missing);
   find('.style-advice').textContent=!inline?'This view uses its native typography. Font choices apply to reading layouts.':
    fallback.length?'Using a fallback here for '+[...new Set(fallback)].join(', ')+'.':'Type a local font name. Other devices can use the bundled fonts.';
   const roles=schemeRoles(profile,night);
   const printed={paper:art.firstElementChild?.getAttribute('fill'),ink:art.dataset.ink,accent:art.dataset.accent};
   for(const key of pigments){
    if(!profile[key]&&/^#[0-9a-f]{6}$/i.test(printed[key]))roles[key]=printed[key];
    field(key).placeholder=roles[key];
    find('[data-pick="'+key+'"]').value=roles[key];
   }
   const changes=['ink','accent'].filter(key=>profile[key]&&guard(roles[key],[roles.paper])!==roles[key]);
   find('.style-contrast').textContent=changes.length?
    'Adjusted '+changes.join(' and ')+' for legibility on this paper. Source values stay unchanged.':
    profile.paper?'Custom paper stays fixed in both themes.':'Leave blank to follow the palette.';
   button('clear').disabled=!pigments.some(key=>profile[key]);
   button('theme').querySelector('span').textContent=night?'Try light':'Try dark';
   for(const [key,variants] of Object.entries(SCHEMES)){
    const node=button('palette:'+key),[paper,ink,accent]=variants[+night];
    node.setAttribute('aria-pressed',profile.palette===key);
    node.firstElementChild.style.background=paper;
    node.querySelector('i').style.background=accent;
    node.querySelector('i+i').style.background=ink;
   }
   for(const [name,p] of Object.entries(sets)){
    const node=button('set:'+name);
    node.setAttribute('aria-pressed',brandKeys.every(k=>profile[k]===p[k]));
    const {paper,ink,accent}=schemeRoles(p,night);
    node.firstElementChild.style.background=paper;
    node.firstElementChild.style.color=ink;
    node.querySelector('i').style.background=accent;
   }
   error();
  }catch(err){error(err.message)}
 }
 function queue(){
  if(pending===null)pending=requestAnimationFrame(preview);
 }
 function handleInput({target:el}){
  const {type,hex,pick}=el.dataset,key=type||hex||pick;
  if(!key)return;
  let value=el.value.trim();
  if(hex&&/^[0-9a-f]{6}$/i.test(value))value='#'+value;
  if(pick)field(key).value=value;
  if(value)profile[key]=value;
  else delete profile[key];
  queue();
 }
 async function loadFile({target:input}){
  if(!input.files[0])return;
  const file=input.files[0];
  input.value='';
  try{
   if(file.size>4096)throw Error('Choose a saved Volvelle style file.');
   const saved=JSON.parse(await file.text());
   if(!body.isConnected||!modal.open)return;
   if(saved.format!=='volvelle-style/1')throw Error('Choose a saved Volvelle style file.');
   profile=validateBrand(saved.brand);resetFields();queue();
  }catch(err){issue.textContent=err instanceof SyntaxError?'Choose a saved Volvelle style file.':err.message}
 }
 function act(event){
  const node=event.target.closest('[data-style]');
  if(!node)return;
  const [action,value]=node.dataset.style.split(':');
  try{
   if(action==='cancel')return modal.close();
   if(action==='expand'){
    const expanded=body.classList.toggle('is-expanded');
    node.setAttribute('aria-expanded',expanded);
    node.querySelector('span').textContent=expanded?'Back to style':'Expand preview';
    return;
   }
   if(action==='import')return find('input[type=file]').click();
   if(action==='export'){
    const data={format:'volvelle-style/1',brand:validateBrand(profile)};
    return download('volvelle-style.json',new Blob([JSON.stringify(data,null,2)+'\n'],{type:'application/json'}));
   }
   if(action==='apply')return apply(profile,scopePicker?.value==='all');
   if(action==='set')profile={...sets[value]};
   if(action==='palette')profile.palette=value;
   if(action==='clear')for(const key of pigments)delete profile[key];
   if(action==='theme')night=!night;
   if(action==='reset')profile={};
   resetFields();queue();
  }catch(err){error(err.message)}
 }
 // Hint at the next row on short screens without obscuring the last one.
 function edge(){
  proof.classList.toggle('more-below',proof.scrollHeight-proof.scrollTop>proof.clientHeight+1);
 }
 proof.addEventListener('scroll',edge,{passive:true});
 let width=proof.clientWidth;
 const resize=new ResizeObserver(()=>{
  if(width!==proof.clientWidth){width=proof.clientWidth;queue()}
  edge();
 });
 const scopePicker=find('.style-footer select'),previewPicker=find('.style-proof-bar select');
 if(many){
  scopePicker.onchange=()=>{
   const all=scopePicker.value==='all';
   previewPicker.hidden=!all;
   button('apply').textContent=all?'Apply to all':'Apply style';
   previewPicker.value=String(figures.indexOf(figure));
   previewPicker.onchange();
  };
  previewPicker.onchange=()=>{
   sample=figures[Number(previewPicker.value)];
   proof.scrollTop=0;queue();
  };
 }
 resize.observe(proof);
 modal.addEventListener('input',handleInput);
 modal.addEventListener('click',act);
 find('input[type=file]').addEventListener('change',loadFile);
 modal.addEventListener('close',()=>{
  resize.disconnect();if(pending!==null)cancelAnimationFrame(pending);
  modal.removeEventListener('input',handleInput);modal.removeEventListener('click',act);
 },{once:true});
 resetFields();
 preview();
}
