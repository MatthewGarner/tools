import {Notice} from 'obsidian';
import {scanFences} from '../../assets/figure-fence.js';
import {calculationInfo} from '../../volvelle/metric-info.js';
import {connections} from '../../volvelle/local-notes.js';
import {lf} from './draft.js';

// Keep locations alongside the resolved entries. Neither a title nor a
// literal identifies a block. Discard the scan and surrounding prose.
export function readBlocks(text,file,places){
 return scanFences(text,calculationInfo).blocks.map(({figure,start},index)=>{
  places.push({file,start,index});
  return figure;
 });
}

// Never openLinkText. It can create missing files or choose another file
// with the same name. Check the saved calculation set again only on click.
async function jump(app,place,entry,ref,row,documents,current){
 const {file,start,index}=place,path=entry.path+'.md';
 const exact=()=>file.path===path&&app.vault.getFileByPath(path)===file;
 if(!exact())return false;
 const text=await app.vault.cachedRead(file);
 if(!current()||!exact())return false;
 const blocks=scanFences(text,calculationInfo).blocks,expected=documents.get(entry.path);
 if(blocks.length!==expected.length||blocks[index]?.start!==start||
  blocks.some(({figure},i)=>figure.source!==expected[i].source||figure.tool!==expected[i].tool))return false;
 const {prefix,code}=blocks[index].body[row];
 // A branch can link both its probability and its payoff. Preserve the
 // fence's indentation, and point to the correct reference on that line.
 const ch=ref?(ref.end??code.trimEnd().length)-('[['+ref.note+'#'+ref.id+']]').length:code.search(/\S/);
 const pos={line:start+1+row,ch:prefix.length+ch};
 const leaf=app.workspace.getLeaf('tab');
 await leaf.openFile(file,{active:true,state:{mode:'source'}});
 const {view}=leaf,editor=view.editor;
 if(app.workspace.activeLeaf!==leaf||!exact()||view.file!==file||view.getMode?.()!=='source'||
  !editor||lf(editor.getValue())!==lf(text))return false;
 editor.setCursor(pos);
 editor.scrollIntoView({from:pos,to:pos},true);
 editor.focus();
 return true;
}

function status(ref){
 const unavailable=ref.issue||ref.result?.issue||ref.unverified;
 if(ref.mode==='pinned')return unavailable?'Pinned · source unverified':
  ref.latest!==(ref.value??ref.saved)?'Pinned · source changed':'Pinned';
 return unavailable?ref.retained?'Unverified · last known':'Unverified · saved':'Live';
}

const add=(parent,tag,cls='')=>{
 const el=parent.ownerDocument.createElement(tag);
 el.className=cls;parent.append(el);return el;
};
const label=(el,text)=>{if(el.textContent!==text)el.textContent=text};

// Update the destinations on every saved revision, even if prose merely
// moved a line. Keep the mounted figure and its focused controls intact.
export function noteTrace(app,results,places,documents,current){
 const where=new Map(results.map((e,i)=>[e,places[i]]));
 const {source,users}=connections(results);
 function link(parent,entry,ref){
  const place=where.get(entry),{index,start}=place;
  const row=ref?.i??entry.model.rows.get(entry.model.root).i;
  const location=' · block '+(index+1)+' · line '+(start+row+2);
  const path=entry.path+'.md';
  let button=parent.querySelector('.jump');
  if(!app.workspace?.getLeaf){label(button??add(parent,'p','jump'),path+location);return}
  if(!button){
   button=add(parent,'button','jump');
   button.type='button';button.style.cssText='display:block;text-align:start';
  }
  label(button,'Open '+(ref?path:'source')+location);
  const name=button.textContent+' · '+(ref?ref.name:path)+' (new tab)';
  if(button.getAttribute('aria-label')!==name)button.setAttribute('aria-label',name);
  button.onclick=async()=>{
   if(button.hasAttribute('aria-busy'))return;
   button.setAttribute('aria-busy','true');
   try{
    if(!await jump(app,place,entry,ref,row,documents,()=>current()&&button.isConnected))
     new Notice('The calculation moved or changed. Review the current note before jumping.');
   }catch{new Notice('Could not open that line. Check the note path and try again.')}
   finally{button.removeAttribute('aria-busy')}
  };
 }
 function downstream(panel,rows){
  let summary=panel.querySelector('summary');
  if(!summary){
   summary=add(panel,'summary');
   summary.style.cssText='cursor:pointer;min-height:44px;box-sizing:border-box;padding:12px 0;font-weight:650';
  }
  label(summary,'Used by '+rows.length+' input'+(rows.length===1?'':'s'));
  const list=panel.querySelector('div')??add(panel,'div');
  const show=()=>{
   if(!panel.open){list.replaceChildren();return}
   if(!list.firstChild)add(list,'p').textContent='Open calculations and their linked notes only. Pinned values stay fixed.';
   rows.forEach(({entry,ref},i)=>{
    const group=list.children[i+1]??add(list,'div');
    if(!group.firstChild)group.style.cssText='border-top:1px solid var(--rule);padding-top:10px;margin-top:8px';
    label(group.querySelector('.tag')??add(group,'span','tag'),entry.error?'Unverified':status(ref));
    const name=entry.title||entry.model.title||entry.model.root;
    label(group.querySelector('strong')??add(group,'strong'),name===ref.name?name:name+' › '+ref.name);
    link(group,entry,ref);
   });
   while(list.childElementCount>rows.length+1)list.lastChild.remove();
  };
  panel.ontoggle=show;
  if(panel.open)show();
 }
 return (item,entry)=>{
  if(!where.has(entry)){item.used=null;return}
  for(const {el,ref,problem} of item.inputs){
   const target=source(entry,ref);
   if(!problem){if(target)link(el,target);continue}
   const hint=target===null?'More than one metric has this ID in the note.':
    !target?'No matching metric could be read at this path and ID.':'';
   if(hint||el.querySelector('.hint'))label(el.querySelector('.hint')??add(el,'p','hint'),hint);
  }
  const rows=users.get(entry),footer=item.host.shadowRoot.querySelector('footer');
  if(!rows||!footer){item.used?.remove();item.used=null;return}
  const panel=item.used??=footer.ownerDocument.createElement('details');
  if(panel.parentElement!==footer)footer.prepend(panel);
  downstream(panel,rows);
 };
}
