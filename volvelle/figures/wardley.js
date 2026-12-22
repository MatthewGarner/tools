import {views} from '../notation.js';
import {parse as parseMap} from '../../wardley/parse.js';
import {layoutMap} from '../../wardley/layout.js';
import {renderMap,GEOM,NARROW,comparisonSafety} from '../../wardley/render.js';
import {appearance,intent,headerSettings,fallback,noteList} from './common.js';
import {chartColors} from '../../assets/accent.js';
import {mapReadout} from '../../wardley/render-field.js';
import {estimate} from '../engine.js';
import {articleWardley} from '../wardley-article.js';

const wardleyKeys=[...appearance,'verdict'];
const wardley={
 settings:wardleyKeys,setting:headerSettings(wardleyKeys),views:views.wardley,setView:f=>({...f}),
 safety:comparisonSafety,
 diff:({m:prev},current,label)=>({prev,label}),
 inspect(f){
  const m=parseMap(f.source);
  return {m,p:null,view:'map',warnings:m.warnings};
 },
 notes:({m})=>noteList([{code:'verdict',message:mapReadout(m,layoutMap(m,{measure:estimate,intent:'live-wide',geom:GEOM})).verdict}]),
 render(f,ctx,{m}=wardley.inspect(f)){
  const mode=intent(ctx,NARROW);
  const layout=layoutMap(m,{measure:ctx.measure,type:ctx.type,intent:mode,geom:GEOM});
  if(ctx.article&&!ctx.diff){
   const drawing=articleWardley(m,layout,ctx);
   if(drawing)return drawing;
  }
  const colors=chartColors(m,ctx);
  const svg=renderMap(m,layout,{...ctx,colors,intent:mode},{intent:mode,edit:false,compare:ctx.diff});
  return ctx.article&&!ctx.diff?fallback(svg,'unresolved-dependency'):svg;
 }
};
export default wardley;
