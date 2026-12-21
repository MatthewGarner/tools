// This preference lives only for the life of this illustration. Source-based
// drawings use their own parser and layout with a temporary copy of the text.
import {paintReadout} from '../../assets/readout-faces.js';
import {mountTypefaces} from '../../assets/appearance-menu.js';
import {faces, setTypeface, typeKeys} from '../../assets/typography.js';

export function previewType(details, redraw){
  let type={};
  const {node}=mountTypefaces({getType:()=>type,setType:next=>{type=next;redraw();}});
  const note=document.createElement('p');
  note.className='embed-note';
  note.textContent='Preview on this page only. The original example and full-tool link stay unchanged.';
  details.append(note,node);
  return {
    styled(state){
      let t=state.t;
      for(const key of typeKeys)if(type[key])t=setTypeface(t,key,type[key]);
      return t===state.t?state:{...state,t};
    },
    context(){return Object.keys(type).length?{type}:{};},
    apply(fragment){
      if(!Object.keys(type).length)return;
      paintReadout(fragment, faces(type));
    }
  };
}
