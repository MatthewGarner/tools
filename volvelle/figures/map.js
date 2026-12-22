import {parse as map} from '../../map/parse.js';
import {resolve} from '../../map/zones.js';
import {readout} from '../../map/readout.js';
import {render as drawMap} from '../../map/render.js';
import {articleMap} from '../map-article.js';
import {setPosition} from '../../map/edit-targets.js';
import {warnings,noteList} from './common.js';

export default {
 settings:['preset','title','palette','accent','paper','ink','x','y','zones','verdict'],
 itemFields:['x','y'],
 inspect(f){
  const m=map(f.source);
  return {m,p:null,view:m.preset||'custom',warnings:[...warnings(m.warnings),...warnings(resolve(m).warnings)]};
 },
 notes({m}){
  const {verdict,flagged}=readout(m,resolve(m));
  return noteList([{code:'verdict',message:verdict},
   ...flagged.map(({item,msg})=>({code:'risk',message:item.label+' · '+msg,line:item.srcLine+1}))]);
 },
 render(f,c,{m}){
  const zones=resolve(m);
  return (c.article?articleMap:drawMap)(m,zones,readout(m,zones),c);
 },
 revise(f,m,i,field,value){
  const lines=f.source.split('\n'),t=m.items[i];
  if(!value||Number(value)<0||Number(value)>100||!Number.isFinite(+value))throw Error('Use a position between 0 and 100.');
  const coords={x:t.x??50,y:t.y??50,[field]:Number(value)};
  // setPosition is a drag helper that rounds both axes. Retain authored decimals.
  lines[t.srcLine]=setPosition(lines[t.srcLine],coords.x,coords.y).replace(/@ \d+,\d+(?= *(?:::|\/\/|$))/,'@ '+coords.x+','+coords.y);
  return lines.join('\n');
 }
};
