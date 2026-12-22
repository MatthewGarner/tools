import {parse} from '../../volvelle/wardley/parse.js';
import {components,positionComponent,stages,stageName} from './wardley-model.js';
import {el} from './review.js';
import {selection,choice} from './selection.js';
export {css} from './selection.js';

export const inline='Edit evolution →';
export const start=selection({
 name:'Wardley map',noun:'Component',parse,
 empty:'Add a component in Edit source.',
 rows:source=>components(source).map(c=>({...c,title:c.name+(c.ghost?' · unplaced':'')})),
 editing({selected:c,context,grid,change}){
  for(const [title,list] of [['Needs',c.needs],['Needed by',c.requiredBy]]){
   if(!list.length)continue;
   const p=el(context,'p');el(p,'b',title+' · ');el(p,'span',list.join(', '));
  }
  const values=stages.map(s=>[s,s[0].toUpperCase()+s.slice(1)]);
  values.push(['number','Exact position']);
  if(c.ghost)values.unshift(['','Choose a stage']);
  const original=c.stage??(c.ghost?'':'number');
  const stage=choice(grid,'Evolution',values,original);
  const label=el(grid,'label','Position · 0 to 1');
  const input=el(label,'input');
  input.inputMode='decimal';
  input.value=c.positionRaw??'';
  const note=el(grid,'p');note.className='wide sub';
  function sync(){
   const exact=stage.value==='number';
   label.hidden=!exact;
   stage.parentElement.className=exact?'':'wide';
   const x=Number(input.value);
   note.textContent=exact&&input.value.trim()&&x>=0&&x<=1?
    'Stage · '+stageName(x)+'. Dependencies stay the same.':
    'Evolution moves the component horizontally. Dependencies determine its height.';
  }
  sync();
  stage.onchange=input.oninput=()=>{sync();change()};
  return {
   dirty:()=>stage.value!==original||stage.value==='number'&&input.value!==c.positionRaw,
   revise:source=>positionComponent(source,c.key,stage.value==='number'?input.value:stage.value)
  };
 }
});
