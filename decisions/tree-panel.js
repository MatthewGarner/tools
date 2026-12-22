// What a decision's own document adds under its picture: the estimates behind
// it, a trial that leaves the text alone, and the record of what was chosen.
// The editor keeps the text and its undo history. Loaded for a document only.
import * as local from './local-note-panel.js';
import * as model from '../volvelle/metric-decision.js';
import * as view from '../volvelle/metric-decision-view.js';
import {decimal} from '../volvelle/metrics.js';
import {mountComparison} from './linked/comparison.js';
import {mountStructure} from './structure.js';
import {analysisControls} from './analysis-controls.js';
import {calculationFigures,overview} from './calculations.js';
import {combineNotes} from './tree-document.js';
import {examples,coverNote,coverRanges} from './linked/examples.js';
import {download,slugify} from '../assets/app-common.js';

const engine={...model,...view};
const worked=Object.values(examples).map(item=>({...item,title:item.note.match(/^title: (.+)$/m)[1]}));

let css;
export const styles=()=>css??=new Promise((resolve,reject)=>{
 const link=document.createElement('link');
 link.rel='stylesheet';link.href=new URL('./tree-panel.css',import.meta.url).href;
 link.onload=resolve;
 link.onerror=()=>{css=null;link.remove();reject(Error('The estimates could not load. Your source is still here.'))};
 document.head.append(link);
});

/* host: an empty section. commit(text) writes one undoable change and redraws. select(from,to) shows source lines. */
export function mountTreePanel({host,commit,select,choose}){
 host.className='tree-notes';
 host.setAttribute('aria-label','Estimates and comparisons');
 host.innerHTML='<div class="note-tools"><select aria-label="Decision to draw" hidden></select>'+
  '<button type="button" data-do="fold" aria-controls="figures" hidden></button><button type="button" data-do="estimate">Add estimate</button><button type="button" data-do="add">Add notes</button>'+
  '<button type="button" data-do="trace">Trace connections</button><button type="button" data-do="save">Download .md</button></div>'+
  '<p role="status"></p><p role="alert"></p><div class="review"></div><div class="figures" id="figures"></div>';
 const $=s=>host.querySelector(s),chart=$('.figures'),tools=$('.note-tools'),picker=$('select');
 const status=$('[role=status]'),alert=$('[role=alert]');
 const foldButton=$('[data-do=fold]');
 let folded,doc,notes=new Map(),review,start='',festival,waiting;
 const say=text=>{status.textContent=text};
 const warn=text=>{alert.textContent=text};
 function save(text,{focus,review:row}={}){
  review=row;
  commit(text);
  if(focus!==undefined)jump(focus);
 }
 // A long list of estimates waits behind one button. Following a link opens it.
 function fold(on){
  folded=on;
  const n=chart.children.length-chart.querySelectorAll('.primary-choice').length;
  foldButton.hidden=!n||n===chart.children.length;
  chart.classList.toggle('folded',on&&!foldButton.hidden);
  foldButton.textContent=(on?'Show ':'Hide ')+(n===1?'the estimate':n+' estimates');
  foldButton.setAttribute('aria-expanded',String(!on));
 }
 foldButton.onclick=()=>fold(!folded);
 function jump(i){
  if(chart.children[i]&&!chart.children[i].classList.contains('primary-choice')&&folded)fold(false);
  if(figures.jump(i))return;
  // A boundary's controls load on first use and then draw again.
  waiting=i;
 }
 const figures=calculationFigures({
  chart,notes:()=>notes,path:()=>'',local:()=>local,engine:()=>engine,save,say,warn,reviewHost:$('.review'),
  apply:(next,_,{focus}={})=>save(next.get(''),{focus}),
  open:(_,index)=>{if(index!==undefined)jump(index)},
  select:(from,to)=>select(from,to),
  addNotes,redraw:()=>draw(doc),
  trial(){
   const cover=doc.text.trim()===coverNote.trim();
   const venue=doc.text.trim()===festival?.festivalNote.trim()&&festival.festivalTests;
   return {...analysisControls(venue||cover,start==='map'?'':start),examples:cover?coverRanges:null};
  },
  decorate
 });

 function decorate({host:figure,box,row,entry,index,documents,current,dispose,trace,all}){
  if(entry.tool!=='decision'||!entry.now||entry.unverified)return;
  const target=document.createElement('div');
  target.className='structure';
  target.style.cssText='display:flex;flex-wrap:wrap;gap:0 16px';
  const table=box.querySelector('table');
  table.after(target);
  const write=next=>{
   if(!current())return false;
   save(next,{focus:index});
   return true;
  };
  mountStructure(target,{table,entry,entries:all,notes,path:'',trace,commit:write,
   showSource:line=>{if(current())select(line,line)}});
  const openMap=start==='map';
  if(openMap)start='';
  figure.classList.add('primary-choice');
  // The settings of the picture have one home, the Appearance menu above it.
  row.querySelector('[data-style]')?.remove();
  try{
   const end=mountComparison({host:figure,entry,entries:all,notes,documents,current,openMap,
    example:worked.find(item=>item.title===entry.title&&doc.text.includes(item.note.split('\n\n')[0]))??null,
    apply(copies){
     if(!current())throw Error('The notes changed. Review the trial again.');
     save(copies.get(''),{focus:index});
    },
    commit:write,go(input){
     const at=all.findIndex(e=>e.model?.id===input.id);
     if(current()&&at>=0)jump(at);
    }});
   if(end)dispose.push(end);
   if(figure===chart.querySelector('.primary-choice')){tools.slot='note-actions';figure.append(tools)}
  }catch(error){row.append('The trial could not open. '+error.message)}
  const history=document.createElement('button');
  history.type='button';history.textContent='Decision record';
  history.onclick=async()=>{
   try{
    const {showRecord}=await import('./decision-journal.js');
    if(!current())return;
    showRecord({notes,path:'',entry,current,commit(draft){
     save(draft);
     const last=draft.trimEnd().split('\n').length-1;
     select(last,last);
     say('Added to this document. Undo restores the previous text.');
    }});
   }catch(e){say(e.message)}
  };
  row.prepend(history);
 }

 function draw(next){
  doc=next;
  if(notes.get('')!==doc.text)notes=new Map([['',doc.text]]);
  tools.removeAttribute('slot');host.prepend(tools);
  picker.hidden=doc.trees.length<2;
  picker.replaceChildren(...doc.trees.map((name,i)=>new Option(name,i)));
  picker.value=String(Math.min(doc.choice??0,doc.trees.length-1));
  $('.review').replaceChildren();
  say('');warn('');
  try{
   const drawn=figures.draw({documents:doc.documents,resolved:doc.entries,review});
   review=undefined;
   if(!drawn)return;
   fold(folded??drawn.entries.length+drawn.extras.length>3);
   if(drawn.entries.length||drawn.extras.length)warn(overview(drawn).issue);
   if(start&&start!=='map'){
    const open=chart.querySelector('.primary-choice')?.shadowRoot.querySelector('.compare-inputs');
    if(open){start='';open.click();open.getRootNode().host.scrollIntoView({block:'start'})}
   }
   if(waiting!==undefined){const i=waiting;waiting=undefined;jump(i)}
  }catch(error){warn(error.message)}
 }

 function addNotes(){
  const text=doc.text;
  local.openNotes({notes:new Map([['Decision',text]]),path:'Decision',apply(updated){
   if(doc.text!==text)throw Error('The document changed. Add the notes again.');
   const {markdown}=combineNotes(updated,'Decision',{all:true});
   save(markdown);
   say('Added the calculations from '+(updated.size-1)+' note'+(updated.size===2?'':'s')+'. Undo removes them.');
  }});
 }
 // A linked number in the picture: where it comes from, and the ways to change that.
 function inspect(key){
  const ref=doc.links.get(key),line=Number(key.split(':')[1]),text=doc.text;
  if(!ref)return;
  const target=doc.entries.findIndex(e=>e.model?.id===ref.id&&!ref.note);
  const show=n=>ref.prob?Number((n*100).toPrecision(7))+'%':view.moneyFor(doc.entry)(n);
  const plain=()=>{
   const was=doc.entry.source.split('\n')[ref.i].slice(ref.start,ref.end).split(/\s+(?:live|pinned)\b/)[0];
   if(ref.current===ref.saved)return was;
   return was.includes('%')?Number((ref.current*100).toPrecision(15))+'%':decimal(ref.current);
  };
  const {el,get,warn:refuse,cancel}=local.dialog('Linked number','<p class="selected"></p><p class="reading"></p><div class="bar choices"></div>');
  get('.selected').textContent=ref.name+' · '+show(ref.current);
  get('.reading').textContent=(ref.mode==='live'?'Live. It follows ':'Pinned. It keeps '+show(ref.saved)+' from ')+
   (doc.entries[target]?.model?.title||(ref.note?ref.note+'#':'')+ref.id)+'.'+(ref.issue?' '+ref.issue:'');
  const bar=get('.choices'),add=(label,fn)=>{
   const b=document.createElement('button');
   b.type='button';b.textContent=label;
   b.onclick=()=>{if(doc.text!==text)return refuse('The document changed. Close this and try again.');fn()};
   bar.append(b);
  };
  const current=()=>doc.text===text;
  if(target>=0)add('Go to the estimate',()=>{cancel();jump(target)});
  if(!ref.issue)local.modeButton(bar,ref,{notes,entries:doc.entries,current,commit(_,draft){cancel();save(draft.markdown)}});
  add('Change source',()=>{cancel();figures.trace(doc.entry)});
  add('Unlink and keep '+show(ref.current),()=>{
   const rows=text.split('\n'),at=doc.first+ref.i,shift=rows[at].length-rows[at].trimStart().length-(lineIndent(ref.i));
   rows[at]=rows[at].slice(0,ref.start+shift)+plain()+rows[at].slice(ref.end+shift);
   cancel();save(rows.join('\n'));
  });
  add('Show in source',()=>{cancel();select(line,line)});
  el.showModal();
 }
 // The reader strips the indent of the fence itself, so its columns can start later in the document.
 const lineIndent=i=>{
  const code=doc.entry.source.split('\n')[i];
  return code.length-code.trimStart().length;
 };

 picker.onchange=()=>choose(Number(picker.value));
 $('[data-do=estimate]').onclick=()=>figures.addEstimate();
 $('[data-do=add]').onclick=addNotes;
 $('[data-do=trace]').onclick=()=>figures.trace();
 $('[data-do=save]').onclick=()=>download(slugify(doc.model.title,'decision')+'.md',new Blob([doc.text],{type:'text/markdown;charset=utf-8'}));
 return {inspect,
  // A new width or theme repaints the picture. An open comparison or a trial
  // here belongs to the same text, so it stays.
  draw(next){if(!doc||next.text!==doc.text||next.choice!==doc.choice)draw(next)},
  /* open the tool a link asked for: map, target, simulation or experiments */
  async open(what){
   start=what;
   if(what==='experiments'){
    festival=await import('./experiment-festival.js');
   }
   draw(doc);
  },
  compare(){
   const card=chart.querySelector('.primary-choice');
   if(!card)return false;
   return figures.jump([...chart.children].indexOf(card));
  }};
}
