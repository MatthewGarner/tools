import {views} from '../notation.js';
import {parse as parseMap} from '../../wardley/parse.js';
import {layoutMap} from '../../wardley/layout.js';
import {renderMap,GEOM,NARROW,comparisonSafety} from '../../wardley/render.js';
import {appearance,intent,headerSettings} from './common.js';
import {chosen} from '../../assets/schemes.js';
import {chartColors} from '../../assets/accent.js';

const wardleyKeys=[...appearance,'verdict'];
const wardley={
 toolName:'Wardley',label:'Position',name:'Wardley map',
 question:'Which parts should we build ourselves?',
 body:'A private reading circle needs a shared place in the book and a way to invite a friend. We can test the reading ritual without building a messaging service.',
 caption:'The team places each component by how established it is. Each line connects a need to something it depends on.',
 guide:'Start with “anchor: Reader”. Place components with “Name @ custom” and link dependencies with “Reader -> Name”.',
 source:`title: Reading with a friend
anchor: Reader
Private circle @ custom
Shared progress @ custom
Invitations @ product
Book catalogue @ commodity
Email delivery @ commodity
Reader -> Private circle -> Shared progress -> Book catalogue
Private circle -> Invitations -> Email delivery`,
 settings:wardleyKeys,setting:headerSettings(wardleyKeys),views:views.wardley,setView:f=>({...f}),
 safety:comparisonSafety,
 diff:({m:prev},current,label)=>({prev,label}),
 inspect(f){
  const m=parseMap(f.source);
  return {m,p:null,view:'map',warnings:m.warnings};
 },
 render(f,ctx,{m}=wardley.inspect(f)){
  const mode=intent(ctx,NARROW);
  const layout=layoutMap(m,{measure:ctx.measure,intent:mode,geom:GEOM});
  const colors=chosen(m)?chartColors(m,ctx):ctx.colors;
  return renderMap(m,layout,{...ctx,colors,intent:mode},{intent:mode,edit:false,compare:ctx.diff});
 }
};
export default wardley;
