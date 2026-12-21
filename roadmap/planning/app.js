import {encodeHash,decodeHash} from '../../assets/series.js';
import {faces, typeKeys} from '../../assets/typography.js';
import {mountTypefaces} from '../../assets/appearance-menu.js';
import {stripEmbeddedFonts} from '../../assets/chapter-fonts.js';
import {download} from '../../assets/app-common.js';
import {begin,resume,packetFor} from './session.js';
import {cleanPlan,identify,historyKeys,audienceModel,authoredSource,reconnect,parse,revise,itemBy,stamp,read,frozen} from './model.js';
import {scenario,planning} from './plan.js';
import {btn,ib,esc,icon} from './ui.js';
import {formFor,dialog} from './dialogs.js';
import {proposalsPage,historyPage,insights,present,report} from './review.js';
import {reconcile,validateProposal} from './proposals.js';
import {mountSource} from './source.js';
import {loadDraft,lastLocalDraft,saveDraft,library,copies,storeCopy,loadCopy,removeCopy,backup,restore} from './library.js';
import {selectedNeeds} from './forms.js';
import {wireChapterDrag} from './chapter-drag.js';
import {coast} from './coast.js';
import {chapter,observeChapter,comparison} from './views.js';
import {values,configure,axisSpec,reframe,sameRevision,audienceViews,layouts,editItem} from './settings.js';
import {ensureHorizonHeader} from '../edit-targets.js';
import {schemeColors} from '../../assets/chapter-schemes.js';
import {onThemeChange,isDark} from '../../assets/app-common.js';
import {roadmapToMarkdown} from '../markdown.js';

const panel=document.getElementById('planning');
const scope=panel.firstElementChild.attachShadow({mode:'open'});
scope.innerHTML=`<div class="studio">
  <dialog id="screen" aria-label="Present roadmap"></dialog>
  <div id="main"></div>
  <dialog id="modal" aria-labelledby="modal-title"></dialog>
  <div role="status" id="notice"></div>
</div>`;
const $=id=>scope.getElementById(id),modal=$('modal'),screen=$('screen');
const undo=[],redo=[];
let bridge,s,m,r,timer,fromLink=false,images=[],page=0,css;
function state(data){
  const items=read(data.p.text).items;
  const first=items.find(i=>!frozen(i,data.p.pins))||items[0];
  return {planner:true,lens:'',views:[],cover:'none',titles:false,lensWorld:{},...data,
    order:items.map(i=>i.key),tab:'Plan',mode:'inspect',key:first.key,h:first.h,choice:-1,base:false,goals:[items.at(-1).key],
    baseline:Math.max(0,data.history.length-2),present:false,slide:0,world:{},slip:0};
}
const persistent=(data=s)=>({p:data.p,history:data.history,proposals:data.proposals,rebased:data.rebased,
  planner:data.planner,views:data.views,cover:data.cover,image:data.image,titles:data.titles});
let storageIssue='';
const flash=t=>{clearTimeout(timer);if(storageIssue){$('notice').textContent=storageIssue;return;}$('notice').textContent=t;timer=setTimeout(()=>$('notice').textContent='',3800);};
const item=()=>itemBy(m,s.key);


function loadStyle(){
  return css ||= new Promise((resolve,reject)=>{
    const link=document.createElement('link');
    link.rel='stylesheet';
    link.href=new URL('./style.css',import.meta.url);
    link.onload=resolve;
    link.onerror=()=>{link.remove();css=null;reject(Error('Planner styles could not load. Try again.'));};
    scope.prepend(link);
  });
}
function syncTheme(){
  scope.host.dataset.theme=isDark()?'dark':'light';
  if(s&&!invalid)render();
}
onThemeChange(syncTheme);
function leave(){
  if(modal.open)modal.close();
  s.lens='';s.planner=false;s.tab='Plan';s.present=false;s.mode='inspect';
  render();
}
screen.addEventListener('cancel',e=>{e.preventDefault();action({dataset:{do:'exit'}});});

// The editor owns the document. Only keep a private revision while it
// matches that document. Never replay planning Undo across native edits.
let synced,invalid,protectedSource;
const recent=new Map();
function rememberRevision(data=s){
  recent.set(synced,structuredClone(persistent(data)));
  if(recent.size>12)recent.delete(recent.keys().next().value);
}
function syncSource(text){
  if(fromLink)return;
  if(text===synced){
    if(invalid){invalid=null;bridge.status('');render();}
    return;
  }
  try{
    const current=persistent();
    const restored=recent.get(text);
    const data=restored?structuredClone(restored):resume(text,current,{editing:true});
    let next;
    // Palette, typeface and layout edits leave a pending scenario in place.
    const appearanceOnly=sameRevision(data.p,current.p);
    if(appearanceOnly)next={...s,p:data.p};
    else{
      if(!restored&&data.history.length>2&&data.history.at(-2).reason==='Edited in Roadmap')
        data.history.splice(-2,1);
      next=state(data);
      if(next.order.includes(s.key))next.key=s.key;
      next.planner=s.planner;next.lens=s.lens;next.tab=s.tab;
    }
    rememberRevision();
    if(modal.open)modal.close();
    undo.length=redo.length=0;
    s=next;synced=text;invalid=null;
    bridge.status('');
    render();
    if(restored||data.history.length>1||appearanceOnly)savePrivate(text);
  }catch(error){
    // Intermediate source (including an empty editor) is always editable.
    invalid=error;
    // Clear old action targets while the draft cannot be projected.
    $('main').replaceChildren();
    bridge.status(error.message);
    bridge.display({tab:'Plan',view:parse(text).style||'grid'});
  }
}
function run(op,line){
  syncSource(bridge.source());
  if(invalid){
    return bridge.status(invalid.message);
  }
  if(op==='item'){
    const i=m.items.find(i=>i.srcLine===line);
    if(i)showScenario('inspect',i.key);
    return;
  }
  if(op!=='shared')return action({dataset:{do:op}}).catch(failure);
}

export async function openPlanning(host,op,line){
  await loadStyle();
  const text=host.source();
  let next;
  if(host.link){
    const packet=packetFor(host.link);
    if(authoredSource(packet.p)!==text)throw Error('This planner link does not match its roadmap.');
    next=state({...begin(packet.p,'Opened shared plan'),planner:packet.planner,titles:packet.titles,start:host.link.start});
    if(packet.request){next.proposals.push(packet.request);next.tab='Proposals';}
  }else{
    let saved,prior;
    // A newly opened source-only URL must not pick up notes from an
    // identical local draft. Reloading this tab may resume the local draft.
    let localReload=false;
    try{
      localReload=performance.getEntriesByType('navigation')[0]?.type==='reload'&&localStorage.getItem('roadmap-src')===text;
    }catch{} // The editor still works without local storage.
    if(host.linked&&!localReload){
      // The rolling draft store is indexed by source. Saving a pin on
      // an identical incoming URL must not overwrite private local work.
      try{if(await loadDraft(text))protectedSource=text;}
      catch{protectedSource=text;}
    }else{
      try{
        saved=await loadDraft(text);
        if(!saved)prior=await lastLocalDraft(text);
      }catch{storageIssue='Private planning storage unavailable. Download a backup to keep notes.';}
    }
    next=state(saved||resume(text,prior));
    next.planner=false;
  }
  if(host.source()!==text)throw Error('The roadmap changed. Reopen Planner.');
  bridge=host;s=next;synced=text;fromLink=!!host.link;
  syncTheme();
  flash(fromLink?'Independent copy. Share or archive your changes to keep them.':'');
  await run(op,line);
  return {run,syncSource};
}

function shell(){
  bridge.display({tab:s.tab,view:s.planner?'plan':m.style||'grid',preview:!!s.lens||fromLink,
    shared:fromLink,count:s.proposals.length,undo:undo.length,redo:redo.length});
  const title=m.title||'Untitled roadmap';
  const art=s.cover==='coast'?coast:s.cover==='image'&&s.image?`<img alt="" src="${esc(s.image)}">`:'';
  if(s.tab==='Plan'&&!s.planner)return '';
  const bets=Object.keys(m.bets).filter(k=>!m.bets[k].outcome).length;
  const stats=[[m.items.length,'initiative'],[new Set(m.items.map(i=>i.lane).filter(Boolean)).size,'workstream'],[bets,'open bet']];
  return `<div class="banner ${art?'illustrated':'plainBanner'}">
    ${art?`<div class="art" aria-hidden="true">${art}</div>`:''}
    <div class="hero"><div class="titleBlock"><h1>${esc(title)}</h1>${m.headline?`<p>${esc(m.headline)}</p>`:''}</div>
    ${art?'':`<div class="metrics">${stats.filter(([n])=>n).map(([n,label])=>`<div><b>${n}</b>${label}${n===1?'':'s'}</div>`).join('')}</div>`}</div></div>`;
}
function render(){
  const old=scope.activeElement, id=old?.id, action=old?.dataset?.do;
  const top=$('main');
  const oldBars=new Map([...top.querySelectorAll('[data-drag]')].map(b=>[b.dataset.drag,b.getBoundingClientRect().left]));
  m=parse(s.p.text);
  if(!item())s.key=m.items[0].key;
  if(s.mode==='bundle'&&Object.keys(s.targets).some(k=>!itemBy(m,k)))s.mode='inspect';
  if(s.present&&!itemBy(m,s.presentKey))s.presentKey=s.key;
  s.goals=s.goals.filter(k=>!!itemBy(m,k));
  if(!s.goals.length&&s.mode!=='minimum')s.goals=[m.items.at(-1).key];
  s.h=Math.min(s.h,m.horizons.length-1);
  s.baseline=Math.min(s.baseline,s.history.length-1);
  const banner=shell();
  const native=s.tab==='Plan'&&!s.planner&&!s.lens&&!fromLink;
  r=!native&&s.tab==='Plan'&&!s.present?scenario(s,m):null;
  if(s.present&&!screen.open){
    screen.append(top);screen.showModal();
  }else if(!s.present&&screen.open){
    screen.close();screen.after(top);
  }
  const colors=schemeColors(m,{dark:isDark()});
  top.style.setProperty('--chosen',colors.accent);
  top.style.setProperty('--chosen-bg',colors.bg);
  const type=faces(m.type,m);
  top.dataset.type=type.plain?'DM Sans':'Chapter';
  top.style.setProperty('--ui',type.sans);
  top.style.setProperty('--serif',type.serif);
  top.style.setProperty('--numbers',type.number);
  let body;
  if(s.present)body=present(s,m);
  else if(native)body='';
  else{
    const context=fromLink?`<div class="context">Independent copy ${btn('library','Save a copy','outline')}</div>`
      :s.lens&&s.tab==='Plan'?`<div class="context">${esc(s.lens)} ${btn('leave','Done','outline')}</div>`:'';
    body=context+banner+({Plan:()=>s.planner?planning(s,m,r):chapter(s,m),Proposals:()=>proposalsPage(s,m),History:()=>historyPage(s,m,fromLink?[]:bridge.baselines()),Review:()=>insights(s,m)})[s.tab]();
  }
  top.innerHTML=body;
  observeChapter(scope,s,m,r);
  if(oldBars.size&&!matchMedia('(prefers-reduced-motion: reduce)').matches){
    for(const bar of top.querySelectorAll('[data-drag]')){
      const distance=oldBars.get(bar.dataset.drag)-bar.getBoundingClientRect().left;
      if(distance&&Math.abs(distance)<bar.parentElement.clientWidth)
        bar.animate([{translate:distance+'px'},{translate:'0px'}],{duration:310,easing:'ease-out'});
    }
  }
  if(id&&old!==top&&$(id))$(id).focus({preventScroll:true});
  else if(action)scope.querySelector(`[data-do="${CSS.escape(action)}"]`)?.focus({preventScroll:true});
}
function persist(){
  if(fromLink)return;
  const text=authoredSource(s.p);
  if(synced!==text){
    // CodeMirror may undo this source commit independently of planning Undo.
    const previous=undo.at(-1);
    if(previous&&authoredSource(previous.p)===synced){
      rememberRevision(previous);
    }
  }
  synced=text;
  bridge.change(text);
  return savePrivate(text);
}
function savePrivate(text){
  if(text===protectedSource){
    flash('This copy matches a local draft. Save planning changes in File → Planning archives.');
    return;
  }
  // Never block the ordinary source save on a private archive write.
  const data=persistent();
  return saveDraft(text,data).then(()=>{
    if(storageIssue){storageIssue='';$('notice').textContent='';}
  },()=>{
    storageIssue='Planning data could not be saved. Download a backup from Plan options.';
    flash(storageIssue);
  });
}
function checkpoint(){
  undo.push(structuredClone(s));if(undo.length>30)undo.shift();redo.length=0;
}
async function step(back){
  const stack=back?undo:redo;
  if(!stack.length){flash('No more changes.');return;}
  (back?redo:undo).push(s);
  modal.close();s=stack.pop();await persist();render();flash(back?'Change undone.':'Change restored.');
}
function record(reason){
  s.history.push({text:s.p.text,reason,at:stamp()});
  if(s.history.length>50){
    // Keep an active comparison on its chosen revision while the log rolls over.
    if(s.compare&&s.baseline===0)s.history.splice(1,1);
    else{s.history.shift();if(s.compare)s.baseline--;}
  }
  if(!s.compare)s.baseline=Math.max(0,s.history.length-2);
}
function commit(plan,reason,keepScenario=false,updates={}){
  const next=cleanPlan(plan),future=parse(next.text);
  checkpoint();
  const changedAxis=future.horizons.join()!==m.horizons.join();
  const oldCount=s.proposals.length;
  if(next.text!==s.p.text||JSON.stringify(next.pins)!==JSON.stringify(s.p.pins)){
    s.proposals=s.proposals.filter(p=>!changedAxis&&!validateProposal(future,p));
    s.rebased=!!s.proposals.length;
  }
  const existing=new Set(future.items.map(i=>i.key));
  s.order=s.order.filter(k=>existing.has(k));
  const retained=new Set(s.order);
  for(const k of existing)if(!retained.has(k))s.order.push(k);
  s.p=next;Object.assign(s,updates);record(reason);
  // Changing protections is part of the negotiation. Re-solve the same request in place.
  if(!keepScenario){s.mode='inspect';s.last=null;}
  if(changedAxis)s.start=undefined;
  s.lensWorld={};
  s.world={};s.choice=-1;s.base=false;
  return finish(oldCount!==s.proposals.length?'Plan updated. Incompatible proposals removed. Undo to restore.':'Plan updated · Snapshot saved');
}
async function finish(msg){
  // Do not report a committed revision until its private transaction has
  // completed. An immediate reload can abort even a successful put request.
  await persist();
  modal.close();render();
  if(s.tab==='Plan'&&s.mode==='inspect'&&!s.present&&matchMedia('(max-width:980px)').matches)
    scope.querySelector('.calendar')?.scrollIntoView({block:'start'});
  if(msg)flash(msg);
}
let sourceEditor;
function clearEditor(){sourceEditor?.destroy();sourceEditor=null;}
modal.addEventListener('close',()=>{if(!modal.open)clearEditor();});
function open(html){
  clearEditor();modal.classList.remove('showDraft');
  modal.innerHTML=html;
  const typePanel=modal.querySelector('[data-planner-type]');
  if(typePanel){
    // Customise stages every field until Apply. Discarding the dialog
    // leaves both the plan and the selected audience view untouched.
    const model=parse(s.p.text);
    let type={...model.type};
    if(model.font==='DM Sans')type['display-font']||='DM Sans';
    typePanel.append(mountTypefaces({styleRoot:scope,getType:()=>type,setType:next=>{type=next;}}).node);
  }
  for(const [name,stack] of [['undo',undo],['redo',redo]]){
    const button=modal.querySelector('[data-do='+name+']');
    if(button)button.disabled=!stack.length;
  }
  if(!modal.open)modal.showModal();
  modal.scrollTop=0;
  if(modal.querySelector('.sourceStage'))sourceEditor=mountSource(modal,modal.querySelector('[data-form=source]')?s.p:{});
}
function failure(error){
  const msg=error.message||'Could not complete that action.';
  if(modal.open)modal.querySelector('.error').textContent=msg;
  else flash(msg);
}
function showScenario(mode,key=s.key,h){
  if(modal.open)modal.close();
  s.present=false;s.tab='Plan';s.planner=true;s.lens='';s.mode=mode;s.key=key;s.choice=-1;s.base=false;
  if(h!=null)s.h=h;
  else if(mode==='back')s.h=Math.max(0,item().h+item().span-2);
  else if(mode==='move')s.h=item().h?item().h-1:1;
  render();
  const inspector=$('inspector');
  if(inspector.offsetTop>scope.querySelector('.calendar').offsetTop+100)
    inspector.scrollIntoView({block:'start'});
}
const origin=()=>location.origin+location.pathname;
export async function unpack(url){
  if(url.length>32000)throw Error('This link is too long.');
  const data=await decodeHash(new URL(url,location.href).hash.slice(1));
  if(data?.planning)return packetFor(data.planning);
  // Accept the existing Roadmap share format as an independent local copy.
  if(typeof data?.t==='string')return {p:cleanPlan(identify({text:data.t})),planner:false,start:data.b};
  return packetFor(data);
}
async function share(n,includeNotes=false){
  const request=n!=null?s.proposals[n]:null;
  const p=includeNotes?s.p:{...s.p,facts:{}};
  const link=origin()+'#'+await encodeHash({t:authoredSource(p),planning:{v:1,p,request,planner:s.planner&&!s.present,titles:s.titles}});
  if(link.length>27000)throw Error('The link is too long. Shorten the source or evidence.');
  open(dialog(request?'Share proposal':'Share current plan',`<p>${request?'Paste this link into Import link in the original plan.':'Open the link to make an independent proposal. Return it using Copy link in Proposals.'}</p>
    <p class="muted">Includes current source, protections${request?' and this proposal':''}. Includes source comments and item notes. Excludes history, local artwork and unsaved scenarios.</p>
    <label class="tick"><input type="checkbox" name="includeNotes" data-index="${n??''}" ${includeNotes?'checked':''}> Include planning notes, evidence and decision deadlines</label>
    <textarea id="link" rows="3" readonly aria-label="Share link">${esc(link)}</textarea>
    <div class="flow">${btn('copy',icon('copy')+' Copy link','solid')}${btn('proposal','New proposal','outline')}</div>`));
}
function storeRequest(req,index){
  const why=validateProposal(m,req);if(why)throw Error(why);
  const list=s.proposals.slice();
  const existing=list.findIndex(p=>p.author.trim().normalize().toLowerCase()===req.author.trim().normalize().toLowerCase());
  if(existing>=0&&String(existing)!==index)throw Error('This name already has a proposal. Edit it or use another name.');
  if(index)list[Number(index)]=req;else list.push(req);
  if(list.length>6)throw Error('Compare up to six proposals at a time.');
  checkpoint();s.proposals=list;s.tab='Proposals';return finish('Proposal saved.');
}

// A lens changes how a plan reads, never its commitments or decision log.
async function compose(settings,updates={}){
  const text=configure(s.p.text,settings);
  read(text);
  checkpoint();
  s.p={...s.p,text};
  Object.assign(s,updates);
  await persist();
  if(modal.open)modal.close();
  render();
}
function chooseView(view){
  const planner=view==='plan';
  const lens=planner?'':s.mode!=='inspect'?'Scenario preview':s.lens;
  const updates={planner,lens,tab:'Plan',base:!planner&&(s.planner||s.base),start:undefined,scale:'fit',lensWorld:{}};
  if(planner||view===(m.style||'grid')){
    Object.assign(s,updates);render();return;
  }
  return compose({style:view},updates);
}
function readImage(file){
  if(file.size>2*1024*1024||!['image/png','image/jpeg','image/webp'].includes(file.type))
    throw Error('Choose a PNG, JPEG or WebP file under 2 MB.');
  return new Promise((resolve,reject)=>{
    const reader=new FileReader();
    reader.onerror=()=>reject(Error('Could not read image.'));
    reader.onload=async()=>{
      const img=new Image();img.src=reader.result;
      try{await img.decode();resolve(reader.result);}catch{reject(Error('Could not decode image.'));}
    };
    reader.readAsDataURL(file);
  });
}

async function switchPlan(next,message){
  if(!fromLink){
    await storeCopy(persistent(),m.title||'Untitled roadmap','Previous draft');
    checkpoint();
  }else{
    undo.length=redo.length=0;
    fromLink=false;
    bridge.leave();
  }
  recent.clear();protectedSource=undefined;s=state(next);
  if(!s.planner)s.lens='Current view';
  return finish(message);
}
async function submit(form){
  const [kind,key]=form.dataset.form.split(':'),d=new FormData(form),get=k=>String(d.get(k)||'').trim();
  const text=s.p.text;
  if(kind==='duplicate'||kind==='template'){
    await storeCopy(persistent(),get('name'),kind==='template'?'Template':'Copy');
    return open(library(await copies(),fromLink));
  }
  if(kind==='removeCopy'){
    await removeCopy(key);return open(library(await copies(),fromLink));
  }
  if(kind==='restore'){
    const next=restore(await d.get('backup').text());
    return switchPlan(next,'Backup restored.');
  }
  if(kind==='dropSnapshot'){
    if(s.history.length<2)throw Error('Keep at least one snapshot.');
    checkpoint();s.history.splice(Number(key),1);s.compare=false;s.baseline=Math.max(0,s.history.length-2);
    return finish('Snapshot deleted. Undo to restore.');
  }
  if(kind==='newPlan'){
    const p=cleanPlan(identify({text:get('text')}));
    return switchPlan({p,history:[{at:stamp(),text:p.text,reason:'Started the plan'}],proposals:[],rebased:false,planner:false},'New roadmap · Undo to restore your previous plan.');
  }
  if(kind==='source'){
    const source=String(d.get('text'));
    if(source===authoredSource(s.p))return modal.close();
    const updated=reconnect(source,s.p,historyKeys(s.history));
    const changedStyle=parse(updated.text).style!==m.style;
    await commit(updated,'Edited the roadmap source');
    if(changedStyle){s.planner=false;await persist();render();}
    return;
  }
  if(kind==='packs'){
    const choices=audienceViews(m,s);
    const decks=d.getAll('pack').map(n=>{
      const v=choices[Number(n)];
      return {...v,model:audienceModel(read(configure(text,v.settings)),s.p)};
    });
    if(!decks.length)throw Error('Select at least one audience.');
    const submit=form.querySelector('button[type=submit]');
    submit.disabled=true;
    try{
      await (await import('./export.js')).audienceZip(decks,name=>{submit.textContent='Preparing '+name+'…';});
      if(form.isConnected){modal.close();flash('Downloaded '+decks.length+' slide sets.');}
    }finally{submit.disabled=false;submit.textContent='Download decks';}
    return;
  }
  if(kind==='audience'){
    const name=get('name');
    if(!name||audienceViews(m,s).some(v=>v.name.toLowerCase()===name.toLowerCase()))throw Error('Enter a new name for this view.');
    checkpoint();s.views.push({name,settings:values(m),titles:s.titles});return finish(fromLink?'View saved for this session.':'View saved in this browser.');
  }
  if(kind==='custom'){
    const image=get('cover')==='image'?(d.get('art').size?await readImage(d.get('art')):s.image):null;
    if(get('cover')==='image'&&!image)throw Error('Select a header image first.');
    const settings=Object.fromEntries(['title','headline','date','story','verdict','palette',...typeKeys,'accent','ink','paper','wip'].map(k=>[k,get(k)]));
    if(settings['display-font']==='DM Sans'&&!m.type?.['display-font']){
      settings.font='DM Sans';
      settings['display-font']='';
    }else if(!settings['display-font'])settings.font='Chapter';
    const axisChanged=axisSpec(text,m)!==get('horizons');
    let next=configure(text,settings);
    if(axisChanged)next=reframe(next,parse(next),get('horizons'));
    const nextModel=read(next);
    if(m.wip!==nextModel.wip||axisChanged){
      await commit({...s.p,text:next},'Changed horizons or work limit',false,{image,cover:get('cover')});
    }else await compose(settings,{image,cover:get('cover')});
    return;
  }
  if(kind==='snapshot'){
    if(!get('reason'))throw Error('Describe this snapshot.');
    checkpoint();record(get('reason'));return finish('Snapshot saved.');
  }
  if(kind==='protect')return commit({...s.p,pins:d.getAll('pin')},'Updated protections',true);
  if(kind==='accept'&&r?.valid){
    if(!get('reason'))throw Error('Describe the decision.');
    return commit({...s.p,text:revise(text,r)},get('reason'));
  }
  if(kind==='add'||kind==='facts'){
    const owner=get('owner');
    if(/[\[\]\n]| -- | -> /.test(owner))throw Error('Use a plain owner name.');
    if(kind==='facts'){
      const i=itemBy(m,key);
      const updated=editItem(text,m,i,get,selectedNeeds(m,i,s.p,d));
      const f={why:get('why'),evidence:get('evidence'),lead:Number(get('lead')),review:get('review')};
      return commit({...s.p,text:updated,facts:{...s.p.facts,[key]:f}},'Updated details for '+i.title);
    }
    if(/[\s\[\]]/.test(get('key')))throw Error('Use a tracker key without spaces or brackets.');
    if(!get('title')||/[\[\]:]| -- | -> /.test(get('title')+get('lane')))throw Error('Use a plain initiative and workstream name.');
    const h=m.horizons[Number(get('start'))];
    const lines=ensureHorizonHeader(text,m,Number(get('start'))).split(/\r?\n/);
    const line=lines.findIndex(l=>l.trim().replace(/:$/,'').toLowerCase()===h.toLowerCase());
    lines.splice(line+1,0,(get('lane')?get('lane')+': ':'')+get('title')+(get('key')?' [key: '+get('key')+']':'')+(owner?' [owner: '+owner+']':''));
    const extended=identify({...s.p,text:lines.join('\n')},[...s.order,...historyKeys(s.history)]);
    if(read(extended.text).items.length!==m.items.length+1)throw Error('Choose a distinct title and workstream that do not match the column names.');
    return commit(extended,'Added '+get('title'));
  }
  if(kind==='proposal'){
    const targets=Object.fromEntries(m.items.filter(i=>get('t_'+i.key)!=='').map(i=>[i.key,Number(get('t_'+i.key))]));
    return storeRequest({author:get('author'),note:get('note'),targets},key);
  }
  if(kind==='openPlan'){
    const url=get('url');
    const packet=await unpack(url);
    const fragment='#'+await encodeHash({t:authoredSource(packet.p),planning:{v:1,...packet}});
    if(fragment===location.hash)throw Error('This plan is already open.');
    window.history.pushState(null,'',fragment);location.reload();return;
  }
  if(kind==='import'){
    const {p,request}=await unpack(get('url'));
    if(!request)throw Error('Use Copy link on a proposal.');
    if(!sameRevision(p,s.p))throw Error('Different plan revision. Ask for a proposal against the current plan.');
    return storeRequest(request);
  }
}
let request=0;
const exportOptions=()=>({titlesOnly:s.titles,diff:comparison(s,m)});
function fullFormats(){
  return `<div class="flow fullExports"><strong>Full roadmap</strong>${btn('fullCopy','Copy PNG','outline')}${btn('image:png','PNG','outline')}${btn('image:svg','SVG','outline')}${btn('markdown','Copy Markdown','outline')}</div>`;
}
async function exportDeck(){
  const n=++request;
  open(dialog('Export current plan','<p>Composing slides…</p>'));
  let result;
  try{result=await (await import('./export.js')).pages(audienceModel(m,s.p),exportOptions());}
  catch(e){
    if(n===request&&modal.open&&$('modal-title').textContent==='Export current plan')
      open(dialog('Export current plan',`<p class="callout bad">${esc(e.message)}</p>${btn('detail:titles','Try titles only','outline')}${fullFormats()}`));
    return;
  }
  if(n===request&&modal.open&&$('modal-title').textContent==='Export current plan'){
    images=result;page=0;preview();
  }
}
let recordIncluded=false;
function preview(){
  open(dialog('Export current plan',`<div class="split">
    <strong>${layouts[m.style||'grid']} · 16:9 slides</strong>
    <div class="toggle">${btn('detail:full','Full detail','',`aria-pressed="${!s.titles}"`)}${btn('detail:titles','Titles only','',`aria-pressed="${s.titles}"`)}</div></div>
    <div class="preview">${stripEmbeddedFonts(images[page])}</div>
    <div class="split flow">${ib('page:-1','back','Previous slide','outline',page?'':'disabled')} ${page+1} / ${images.length} ${ib('page:1','arrow','Next slide','outline',page===images.length-1?'disabled':'')}
    ${btn('magnify','Zoom','outline','aria-pressed="false"')}${btn('img','Copy slide PNG','outline')}${btn('zip','Download ZIP','solid')}</div>
    <label class="tick"><input name="record" type="checkbox" ${recordIncluded?'checked':''}> Include decision history and source in the ZIP</label>
    ${fullFormats()}
    <small>Exports use the saved plan. Open scenarios and hypothetical bet outcomes are excluded.</small>`));
}

async function action(b){
  const [a,id,extra]=b.dataset.do.split(':');
  switch(a){
    case 'leave':return leave();
    case 'previewView':
      modal.close();s.planner=false;s.lens='Current view';s.tab='Plan';s.base=true;break;
    case 'close':modal.close();return;
    case 'tab':s.tab=id;break;
    case 'library':return open(library(await copies(),fromLink));
    case 'duplicate':case 'template':{
      const template=a==='template';
      return open(dialog(template?'Save as template':'Save a copy',
        (template?'<p>Keep the source, layout and artwork. Start with fresh planning notes, proposals, protections and history.</p>':'')+
        `<label class="field"><span>Name</span><input name="name" value="${esc(m.title)}" maxlength="150" required></label>`,'Save',a));
    }
    case 'loadCopy':{
      const entry=await loadCopy(id);
      if(!entry)throw Error('That copy is no longer available.');
      return switchPlan(entry.data,'Opened '+entry.name+'.');
    }
    case 'removeCopy':return open(dialog('Delete saved copy?','<p>The active draft will stay open.</p>','Delete','removeCopy:'+id));
    case 'dropSnapshot':return open(dialog('Delete this snapshot?','<p>Remove revision '+(s.baseline+1)+' from the comparison history. The current plan stays unchanged.</p>','Delete','dropSnapshot:'+s.baseline));
    case 'backup':download('roadmap-backup.json',backup(persistent()));return;
    case 'restore':return open(dialog('Restore backup','<p>Select a private Roadmap JSON backup. The current local plan is kept in Planning archives.</p><input type="file" aria-label="Backup file" name="backup" accept=".json" required>','Restore','restore'));
    case 'convert':{
      const field=modal.querySelector('[name=text]');
      const {importRoadmap,formatImportReport}=await import('../import.js');
      const result=importRoadmap(field.value),summary=formatImportReport(result);
      $('conversion').textContent=[summary.summary,...summary.lines].join(' ');
      if(result.count){
        const keep=modal.querySelector('[data-form=source]')?s.p.text.split('\n').filter(l=>{
          const k=l.trim().match(/^(wip|fade|basis)\s*:/i)?.[1];
          return k&&!new RegExp('^'+k+'\\s*:','im').test(result.dsl);
        }):[];
        sourceEditor.set([...keep,result.dsl].join('\n'));
      }
      return;
    }
    case 'view':return chooseView(id);
    case 'packs':{
      const views=audienceViews(m,s);
      const body=views.map((v,j)=>`<label class="tick"><input type="checkbox" name="pack" value="${j}" ${j<4?'checked':''}>${esc(v.name)}<small>${layouts[v.settings.style]}</small></label>`).join('');
      return open(dialog('Export audience decks','<p>Build the selected slide sets from the same committed plan. The ZIP includes only PNG slides, without internal history, source or draft changes.</p>'+body,'Download decks','packs'));
    }
    case 'aud':{
      const v=audienceViews(m,s)[Number(id)];
      const settings={...v.settings};
      if(settings.focus&&!m.horizons.some(h=>h.toLowerCase()===settings.focus.toLowerCase()))settings.focus='';
      return compose(settings,{planner:false,lens:v.name,base:true,titles:v.titles,tab:'Plan',start:undefined,scale:'fit',lensWorld:{}});
    }
    case 'forget':checkpoint();s.views.splice(Number(id),1);persist();open(formFor('audience',null,s,m,r,fromLink));return;
    case 'range':s.start=Number(id);break;
    case 'clearWorld':s.lensWorld={};break;
    case 'theme':document.querySelector('.mg-appearance').click();return;
    case 'undo':case 'redo':return step(a==='undo');
    case 'base':case 'preview':s.base=a==='base';break;
    case 'choose':s.choice=Number(id);s.base=false;break;
    case 'mode':
      if(id==='back'&&s.tab==='Review'){
        const delivery=m.items.filter(i=>!frozen(i,s.p.pins)).sort((a,b)=>b.h-a.h)[0]||item();
        return showScenario(id,delivery.key,Math.max(0,delivery.h-2));
      }
      return showScenario(id);
    case 'try':return showScenario('move',id,Number(extra));
    case 'inspect':
      if(s.present){s.key=id;s.slip=Math.min(item().h+1,m.horizons.length-1);if(s.slide!==1)s.slide=0;break;}
      if(s.mode!=='inspect')s.last={mode:s.mode,key:s.key,h:s.h,choice:s.choice};
      return showScenario('inspect',id);
    case 'resume':
      if(s.last&&itemBy(m,s.last.key))Object.assign(s,s.last,{choice:-1});
      else return showScenario('move',m.items.find(i=>!frozen(i,s.p.pins))?.key||s.key);
      break;
    case 'pin':
      return commit({...s.p,pins:s.p.pins.includes(id)?s.p.pins.filter(k=>k!==id):[...s.p.pins,id]},'Changed protection for '+item().title,true);
    case 'bundle':{
      const group=reconcile(m,s.proposals,s.p.pins).bundles[Number(id)];
      s.targets=group.targets;s.authors=group.authors;
      showScenario('bundle',Object.keys(s.targets)[0]);
      return;
    }
    case 'delete':checkpoint();s.proposals.splice(Number(id),1);return finish('Proposal removed. Undo to restore.');
    case 'share':case 'send':return share(id);
    case 'returnLocal':window.history.replaceState(null,'',location.pathname);location.reload();return;
    case 'copy':
      $('link').select();
      try{await navigator.clipboard.writeText($('link').value);flash('Link copied.');b.textContent='Copied';}
      catch{throw Error('Link selected. Copy it manually.');}
      return;
    case 'saveSource':download('roadmap.txt',new Blob([authoredSource(s.p)],{type:'text/plain'}));return;
    case 'report':
      download('decisions.md',new Blob([report(s,m)],{type:'text/markdown'}));return;
    case 'present':
      modal.close();s.presentKey=s.key;s.present=true;s.slide=0;s.slip=Math.min(item().h+1,m.horizons.length-1);s.world={};screen.scrollTo(0,0);break;
    case 'slide':s.slide=Number(id);screen.scrollTo(0,0);break;
    case 'exit':s.present=false;s.key=s.presentKey;break;
    case 'meetingChange':{
      s.present=false;s.tab='Plan';s.key=s.presentKey;s.planner=true;
      if(s.mode==='inspect')return showScenario('move',s.key);
      break;
    }
    case 'compare':s.baseline=Number(id);break;
    case 'export':recordIncluded=false;return exportDeck();
    case 'magnify':{
      const on=modal.querySelector('.preview').classList.toggle('zoom');
      b.setAttribute('aria-pressed',String(on));b.textContent=on?'Fit':'Zoom';return;
    }
    case 'fullCopy':{
      const tools=await import('./export.js');
      await tools.copyImage(await tools.fullImage(audienceModel(m,s.p),exportOptions()));
      b.textContent='Copied';return;
    }
    case 'detail':s.titles=id==='titles';persist();render();return exportDeck();
    case 'image':{
      const {fullImage,png}=await import('./export.js');
      const svg=await fullImage(audienceModel(m,s.p),exportOptions());
      download('roadmap.'+id,id==='png'?await png(svg):new Blob([svg],{type:'image/svg+xml'}));return;
    }
    case 'markdown':{
      const model=s.titles?{...m,items:m.items.map(i=>({...i,note:''}))}:m;
      await navigator.clipboard.writeText(roadmapToMarkdown(audienceModel(model,s.p),{includeStory:s.compare}));
      b.textContent='Copied';return;
    }
    case 'page':page+=Number(id);return preview();
    case 'img':
      try{await (await import('./export.js')).copyImage(images[page]);b.textContent='Copied';}
      catch{throw Error('Could not copy this slide. Use Download ZIP.');}return;
    case 'zip':
      b.disabled=true;b.textContent='Preparing…';
      try{await (await import('./export.js')).zip(images,recordIncluded?report(s,m):'');}
      finally{b.disabled=false;b.textContent='Download ZIP';}return;
    default:{
      const html=formFor(a,id,s,m,r,fromLink);
      if(html)open(html);return;
    }
  }
  render();
}
scope.addEventListener('click',e=>{
  const button=e.target.closest('[data-do]');
  if(button){action(button).catch(failure);return;}
  if(!e.target.closest('#chapter')||e.target.closest('a'))return;
  const lens=e.target.closest('[data-lens]')?.dataset.lens;
  const bet=e.target.closest('[data-whatif]')?.dataset.whatif;
  const key=e.target.closest('[data-initiative]')?.dataset.initiative;
  if(lens)return compose({focus:lens,style:'focus'});
  if(bet&&!s.present){
    const value=s.lensWorld[bet];
    if(value==='lost')delete s.lensWorld[bet];else s.lensWorld[bet]=value?'lost':'won';
    render();return;
  }
  if(key){
    if(s.present){
      const i=itemBy(m,key),f=s.p.facts[key];
      open(dialog(i.title,`<p>${esc(i.owner||'Unassigned')} · ${esc(m.horizons[i.h])}</p><p>${esc(f.why||i.note)}</p><p>${esc(f.evidence)}</p>`));return;
    }
    open(formFor('facts',key,s,m,r,fromLink));return;
  }
  if(e.target.closest('[data-edit=headline]')&&!s.present)open(formFor('custom',null,s,m,r,fromLink));
});
modal.addEventListener('input',e=>{
  if(e.target.name==='filterNeeds'){
    const query=e.target.value.trim().toLowerCase();
    for(const row of modal.querySelectorAll('[data-search]'))row.hidden=!row.dataset.search.includes(query);
  }
});
modal.addEventListener('change',e=>{
  if(e.target.name==='includeNotes'){
    const box=e.target;
    const previous=$('link').value;
    box.disabled=true;
    $('link').value='';
    modal.querySelector('[data-do=copy]').disabled=true;
    share(box.dataset.index||undefined,box.checked).catch(e=>{
      if(!box.isConnected)return;
      $('link').value=previous;
      modal.querySelector('[data-do=copy]').disabled=false;
      box.checked=!box.checked;box.disabled=false;failure(e);
    });
  }
  if(e.target.name==='cover')$('upload').hidden=e.target.value!=='image';
  if(e.target.name==='record')recordIncluded=e.target.checked;
});
modal.addEventListener('submit',e=>{
  e.preventDefault();
  const form=e.target;
  if(form.ariaBusy==='true')return;
  form.ariaBusy='true';
  submit(form).catch(failure).finally(()=>{form.ariaBusy='false';});
});
$('main').addEventListener('change',e=>{
  const {name,value}=e.target;
  if(name==='savedBaseline'&&value!==''){
    leave();bridge.compare(value);return;
  }
  if(name==='view')return chooseView(value);
  if(name==='lens')return compose({focus:value});
  if(name==='group')return compose({group:value});
  if(name==='detail'){s.titles=value==='titles';persist();}
  if(name==='scale')s.scale=value;
  if(name==='comparison'){s.compare=value!=='';if(s.compare)s.baseline=Number(value);}
  if(name==='jump')s.start=Number(value);
  if(name==='mode')return showScenario(value);
  if(name==='target'||name==='pick'||name==='goal'){
    s.base=false;s.choice=-1;
    if(name==='target')s.h=Number(value);
    if(name==='pick')s.key=value;
    if(name==='goal')s.goals=[...scope.querySelectorAll('input[name=goal]:checked')].map(el=>el.value);
  }else if(name==='focus'){s.key=value;s.slip=Math.min(item().h+1,m.horizons.length-1);}
  else if(name==='slip')s.slip=Number(value);
  else if(name==='baseline')s.baseline=Number(value);
  else if(name.startsWith('world'))s.world[Object.keys(m.bets).filter(k=>!m.bets[k].outcome)[Number(name.slice(5))]]=value;
  render();
  if(name==='goal')scope.querySelector('input[name=goal][value="'+CSS.escape(value)+'"]')?.focus({preventScroll:true});
});
scope.addEventListener('keydown',e=>{
  e.stopPropagation();
  if(modal.open||e.target.closest('input,select,textarea'))return;
  if(e.target.closest('#chapter [role=button]')&&['Enter',' '].includes(e.key)){
    e.preventDefault();e.target.dispatchEvent(new MouseEvent('click',{bubbles:true}));return;
  }
  if(s.present){
    if(e.key==='Escape'){s.present=false;s.key=s.presentKey;}
    else if(e.key==='ArrowRight')s.slide=Math.min(4,s.slide+1);
    else if(e.key==='ArrowLeft')s.slide=Math.max(0,s.slide-1);
    else return;
    e.preventDefault();render();
  }else if((e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==='z'){e.preventDefault();step(!e.shiftKey);}
});
wireChapterDrag($('main'),()=>({s,m,showScenario,commit,fail:failure}));
let drag;
const grid=$('main');
grid.addEventListener('dragstart',e=>{
  drag=e.target.dataset.drag;
  if(!drag){e.preventDefault();return;}
  e.dataTransfer.setData('text/plain',drag);e.dataTransfer.effectAllowed='move';
});
function dragMonth(e){
  const area=scope.querySelector('.months')?.getBoundingClientRect();
  if(!area||e.clientX<area.left||e.clientX>=area.right)return -1;
  return Math.floor((e.clientX-area.left)/area.width*m.horizons.length);
}
grid.addEventListener('dragover',e=>{
  if(!drag)return;
  const h=dragMonth(e);if(h>=0)e.preventDefault();
  scope.querySelectorAll('.mo').forEach((el,j)=>el.classList.toggle('target',h===j));
});
grid.addEventListener('dragend',()=>{drag=null;scope.querySelector('.target')?.classList.remove('target');});
grid.addEventListener('drop',e=>{
  if(!drag)return;
  e.preventDefault();const h=dragMonth(e),k=drag;drag=null;if(h>=0)showScenario('move',k,h);
});
