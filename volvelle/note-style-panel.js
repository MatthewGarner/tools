import {isDark} from '../assets/app-common.js';
import {prepareStyle,showStyle} from './brand-panel.js';
import {blockStyle,withBlockStyle} from './block-style.js';
import {icon} from './art.js';
import {esc} from './text.js';

const engine={
 readBrand:f=>blockStyle(f.source,f.tool),
 withBrand:(f,profile)=>({...f,source:withBlockStyle(f.source,profile,f.tool),profile})
};

export async function stylePanel({figures,index=0,drawProof,current,commit,adapter,plural,all=false}){
 await prepareStyle();
 if(!current()||document.querySelector('dialog.note-style'))return;
 const modal=document.createElement('dialog');
 function openDialog(name,content,style){
  modal.className='note-style '+style;
  modal.setAttribute('aria-label',name);
  modal.innerHTML=`<div class="spread"><h2>${esc(name)}</h2>
   <button class="square" type="button" data-style="cancel" aria-label="Close style panel">${icon('close',21)}</button></div>
   ${content}<p id="issue" role="alert"></p>`;
  document.body.append(modal);
  modal.addEventListener('close',()=>modal.remove(),{once:true});
  modal.showModal();
 }
 showStyle({
  modal,all,figure:figures[index],figures,plural:plural||'calculations',forTool:tool=>adapter?.(tool)??engine,
  context:()=>({dark:isDark()}),openDialog,drawProof,
  apply(profile,all,selection){
   if(!current())throw Error('The draft changed. Close the panel and review the latest source.');
   commit(profile,all,selection);
   modal.close();
  }
 });
}
