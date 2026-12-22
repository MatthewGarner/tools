// One pending edit per tab. The opaque token identifies a visit, never a
// destination URL. Native Share and File use the tool's own current model.
import {encodeHash} from './series.js';
import {workToken} from './work-reference.js';

const slot='volvelle:visit:1';
export function visit(doc,index){
 const f=doc.figures[index];
 return {id:crypto.randomUUID(),tool:f.tool,work:doc.id,index,stamp:workToken(f)};
}
export function remember(trip){
 sessionStorage.setItem(slot,JSON.stringify(trip));
}
export function pending(id,tool){
 if(!id)return null;
 try{
  const trip=JSON.parse(sessionStorage.getItem(slot));
  if(trip?.id===id&&trip.tool===tool)return trip;
 }catch{}
 return null;
}
export function consume(id,tool){
 const trip=pending(id,tool);
 if(trip)sessionStorage.removeItem(slot);
 return trip;
}
export function destination(works,trip){
 const doc=works.find(d=>d.id===trip?.work),figure=doc?.figures[trip?.index];
 if(figure&&figure.tool===trip.tool&&workToken(figure)===trip.stamp)return {doc,figure,index:trip.index};
 return null;
}

// Send only the authored text and the documented, external view settings.
// A native model can also hold an earlier handoff, a proposal or a rehearsal.
export async function volvelleURL(tool,state,id){
 if(!/^[a-z]+$/.test(tool)||!state?.t?.trim())throw Error('Add source before opening this figure in Volvelle.');
 const payload={t:state.t};
 if(tool==='why'||tool==='bets')payload.v=state.v;
 if(tool==='paths'&&state.view==='ripple')payload.view='ripple';
 if(tool==='timeline'&&state.view==='forecast')Object.assign(payload,{view:'forecast',target:state.target,level:state.level});
 const hash=await encodeHash(payload);
 if(hash.length>24000)throw Error('This figure is too large for a link. Download the source and import it in Volvelle.');
 return '/volvelle/#from/'+tool+'/'+hash+(id?'/'+id:'');
}

export function wireVolvelle(back,caps,status,open){
 const tool=location.pathname.split('/')[1];
 const id=new URLSearchParams(location.search).get('volvelle');
 const returning=pending(id,tool);
 back.hidden=!returning;
 const launch=async updating=>{
  try{
   // Timeline's normal share action can include a trial. Use its authored source.
   const href=await volvelleURL(tool,caps.getState({preview:false,article:true}),updating?id:null);
   if(updating)location.replace(href);
   else location.assign(href);
  }catch(e){status.textContent=e.message||'Unable to open Volvelle. Try importing the source.'}
 };
 back.onclick=()=>launch(true);
 if(open)return launch(false);
}
