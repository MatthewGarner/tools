import {engine} from '../../volvelle/engine.js';
import {names} from '../../volvelle/diagrams/fences.js';
import {parse,readSource,markdown} from '../../volvelle/diagrams/model.js';
import {surface} from '../../volvelle/diagrams/mount.js';
import {draftPanel} from './editor.js';
import {el} from './review.js';
import draftCSS from './tree.css';

// These grammars have one view and no implicit connections. They share
// the same guarded edit, history and style files as the nine core readers.
export function paintDiagram(host,figure,fail,review){
 const {tool,source}=figure;
 const name=names[tool.slice('volvelle-'.length)];
 const doc=host.ownerDocument;
 const frame=doc.createElement('div'),root=frame.attachShadow({mode:'open'});
 host.replaceChildren(frame);
 el(root,'style',draftCSS+`
 :host{display:block;max-width:100%;min-width:0}
 summary{cursor:pointer;line-height:44px;font-size:16px}
 details[open]>summary{font-weight:600}
 :focus-visible{outline:2px solid currentColor}
 @media print{.draft,summary{display:none}}
 `);
 const panel=el(root,'div'),issue=el(root,'div');
 issue.setAttribute('role','alert');
 const slot=surface(panel);
 const edit=el(root,'details');
 el(edit,'summary','Edit '+(name.startsWith('Fermi')?name:name.toLowerCase()));
 const validate=text=>parse(tool,text);
 const style=engine(tool,{
  settings:['palette','ink','paper','accent'],
  inspect({source}){
   let m={};
   try{m=validate(source).brand}catch{/* Let the source editor recover a broken figure. */}
   return {m,warnings:[]};
  }
 });
 let draft;
 const redraw=()=>{
  try{slot.set(validate(draft?.read().source??source));issue.textContent=''}
  catch(e){slot.set(null);issue.textContent=e.message;edit.open=true}
 };
 edit.ontoggle=()=>{
  if(!edit.open||draft)return;
  draft=draftPanel(edit,panel,figure,review?.(tool),{
   name,engine:style,validate,redraw,readSource:text=>readSource(tool,text),
   portable:text=>markdown(tool,text)
  });
  edit.querySelector('.draft details').open=true;
 };
 redraw();
 return ()=>{edit.ontoggle=null;slot.dispose();frame.remove()};
}
