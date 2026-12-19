import {views} from '../notation.js';
import {parse as parseMap} from '../../wardley/parse.js';
import {layoutMap} from '../../wardley/layout.js';
import {renderMap,GEOM,NARROW,comparisonSafety} from '../../wardley/render.js';
import {appearance,intent,headerSettings} from './common.js';
import {chosen} from '../../assets/schemes.js';
import {chartColors} from '../../assets/accent.js';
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
 render(f,ctx,{m}=wardley.inspect(f)){
  const mode=intent(ctx,NARROW);
  const layout=layoutMap(m,{measure:ctx.measure,intent:mode,geom:GEOM});
  if(ctx.article&&!ctx.diff){
   const drawing=articleWardley(m,layout,ctx);
   if(drawing)return drawing;
  }
  const colors=chosen(m)?chartColors(m,ctx):ctx.colors;
  return renderMap(m,layout,{...ctx,colors,intent:mode},{intent:mode,edit:false,compare:ctx.diff});
 }
};
export default wardley;
