import {mount} from '../../volvelle/map-reader.js';
import {changePosition} from '../../volvelle/map-edits.js';
import map from '../../volvelle/figures/map.js';
import {draftPanel} from './editor.js';
import mapCSS from '../../volvelle/map.css';
import draftCSS from './tree.css';

export const css=mapCSS+draftCSS;

function validate(source,original){
 const next=map.inspect({source});
 if(!next.m.items.length)throw Error('Include at least one map item.');
 const prior=map.inspect({source:original}).warnings;
 const warning=next.warnings.find(w=>!prior.includes(w));
 if(warning)throw Error(warning);
}

export function start(host,panel,figure,review,redraw,day,close,engine){
 const editor=draftPanel(host,panel,figure,review,{engine,name:'Map',validate,redraw});
 const state={edit:false,audit:false};
 // Keep a baseline for the trails. A move back to the original position
 // restores the author's exact line, including whitespace and comments.
 function onPositions(moves,line){
  const current=editor.read(),base=current.base??current.source;
  try{
   let source=base;
   if(line!==undefined){
    const point=moves.get(line);
    if(point)source=changePosition(current.source,line,point.x,point.y);
    else{
     const lines=current.source.split('\n');
     lines[line]=base.split('\n')[line];
     source=lines.join('\n');
    }
   }
   editor.commit({source,base,moves},false);
  }catch(error){
   panel.querySelector('.mp-note').textContent=error.message;
   return false;
  }
 }
 return {read:()=>editor.read().source,draw(ctx){
  const {source,base,moves}=editor.read();
  state.source=base??source;
  state.moves=moves??new Map();
  mount(panel,state.source,state,{...ctx,onPositions});
  const style=panel.firstElementChild.style;
  return ['bg','ink','accent'].map(key=>style.getPropertyValue('--mp-'+key));
 }};
}
