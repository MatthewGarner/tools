import {icon} from './art.js';
import {catalog} from './catalog.js';
import {links} from './connections.js';
import {esc} from './ripple.js';

const number=i=>String(i+1).padStart(2,'0');
const title=f=>f.source.match(/^title[ \t]*:[ \t]*(.+)$/im)?.[1]?.split(' //')[0]||catalog[f.tool].name;
const field=(name,label,placeholder)=>`<textarea name="${name}" aria-label="${label}" placeholder="${placeholder}" rows="1"></textarea>`;
const moves=['up','down'].map(dir=>`<button type="button" class="square" data-move="${dir}">${icon(dir,20)}</button>`).join('');

function section(f,i,count){
 return `<li data-index="${i}">
  <div class="compose-id" tabindex="-1">
   <small class="${f.tool}"><span></span> · ${catalog[f.tool].toolName}</small>
   <div>${esc(title(f))}</div>
  </div>
  ${count>1?`<div class="compose-moves">${moves}</div>`:''}
  <div class="compose-copy">
   ${field('heading','Section heading','What does this figure show?')}
   ${field('caption','Takeaway','Add a takeaway…')}
   <details><summary>Argument</summary>${field('body','Argument','Write the argument around this figure…')}</details>
  </div>
  <div class="compose-links"></div>
 </li>`;
}

function bookend(name,label,fields){
 return `<details class="compose-end"><summary>${label}<span data-excerpt="${name}"></span></summary>${fields}</details>`;
}

// Rows keep their original index as they move. Only display numbers change.
// The figure IDs and review markers never depend on presentation order.
function renumber(rows,figures,edges){
 const positions=new Map(rows.map((row,p)=>[+row.dataset.index,p]));
 function jump(i,label,status){
  if(i==null)return `<span class="bad">${esc(label)}</span>`;
  const text=label+' '+number(positions.get(i))+(status==='review'?' · Review':'');
  return `<button type="button" data-jump="${i}" title="${esc(title(figures[i]))}">${text}</button>`;
 }
 rows.forEach((row,p)=>{
  const i=+row.dataset.index;
  row.querySelector('small span').textContent=number(p);
  for(const button of row.querySelectorAll('[data-move]')){
   const up=button.dataset.move==='up';
   button.setAttribute('aria-disabled',String(up?p===0:p===rows.length-1));
   button.setAttribute('aria-label','Move section '+number(p)+(up?' earlier':' later'));
   button.title=button.getAttribute('aria-label');
  }
  row.querySelector('.compose-links').innerHTML=edges.filter(e=>e.to===i||e.from===i).map(e=>
   e.to===i?jump(e.from,e.status==='missing'?'Missing · '+e.id:'Builds on',e.status):jump(e.to,'Informs')
  ).join('');
 });
}

export function compose(doc,{modal,openDialog,apply}){
 const {figures}=doc,edges=links(figures);
 openDialog('Shape the brief',`<form>
  <div class="compose-scroll">
   ${bookend('title','Opening',field('subtitle','Subtitle','Organisation / Period')+
      field('title','Strategy title','Strategy title')+field('lead','Introduction','What decision do you want to make?'))}
   <ol>${figures.map((f,i)=>section(f,i,figures.length)).join('')}</ol>
   ${bookend('closing','Closing',field('closing','Closing','Decision, owner and next review…'))}
  </div>
  <div class="compose-actions"><span role="status"></span>
   <button type="button" data-do="close">Cancel</button><button class="primary">Apply changes</button>
  </div>
 </form>`,'compose');
 const form=modal.querySelector('form'),list=form.querySelector('ol');
 const rows=[...list.children];
 const update=()=>renumber([...list.children],figures,edges);
 const excerpt=el=>{
  const preview=form.querySelector('[data-excerpt="'+el.name+'"]');
  if(preview)preview.textContent=el.value;
 };
 for(const el of form.querySelectorAll('textarea')){
  const row=el.closest('li');
  el.defaultValue=(row?figures[row.dataset.index]:doc)[el.name]??'';
  excerpt(el);
 }
 update();
 form.oninput=e=>excerpt(e.target);
 form.onclick=e=>{
  const btn=e.target.closest('button');
  if(!btn)return;
  if(btn.hasAttribute('data-jump')){
   const target=rows[btn.dataset.jump];
   target.querySelector('.compose-id').focus({preventScroll:true});
   target.scrollIntoView({block:'center'});
  }
  if(!btn.dataset.move||btn.getAttribute('aria-disabled')==='true')return;
  const row=btn.closest('li');
  if(btn.dataset.move==='up')row.previousElementSibling.before(row);
  else row.nextElementSibling.after(row);
  update();
  btn.focus({preventScroll:true});
  row.scrollIntoView({block:'nearest'});
  const position=[...list.children].indexOf(row)+1;
  form.querySelector('[role=status]').textContent=title(figures[row.dataset.index])+' moved to '+position+' of '+rows.length;
 };
 form.onsubmit=e=>{
  e.preventDefault();
  const values=(scope,selector)=>Object.fromEntries([...scope.querySelectorAll(selector)].map(el=>[el.name,el.value]));
  const sections=[...list.children].map(row=>({index:+row.dataset.index,...values(row,'textarea')}));
  apply({...values(form,'.compose-end textarea'),sections});
 };
}
