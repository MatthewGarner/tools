/* A tested change, shown as the move it is: the estimate slides along its row first, then the finish curve leans to
   its new place and the chance follows it. Used for a press (a week later, Reset), not while a slider is held: the
   slider is already the motion. */
import {moves,along,mix} from '../../assets/change.js';
import {chance} from './forecast.js';
import {sample,scale,curve,hatch,pos,pct} from './chart.js';

const SLIDE=320,WAIT=200,LEAN=650;
const mean=a=>{let sum=0,all=0;a.forEach((v,j)=>{sum+=v*j;all+=v;});return all?sum/all:0;};
const at=(a,j)=>{const i=Math.floor(j),v=k=>a[Math.min(a.length-1,Math.max(0,k))];return v(i)+(v(i+1)-v(i))*(j-i);};

/* the chance and the curve, from the forecast before (`was`) to the one just drawn */
function lean(was,s,root){
  const {doc,base,span,target,plotWidth:w}=s,number=root.querySelector('#prob'),plot=root.querySelector('#plot svg');
  const from=chance(was,target),to=chance(doc,target);
  if(!plot||!number||from==null||to==null)return [];
  const a=sample(was,span,w),b=sample(doc,span,w),dx=w/b.length;
  if(a.every((v,j)=>Math.abs(v-b[j])<1e-6))return [];
  const high=Math.max(.000001,...b,...(doc!==base&&base.valid?sample(base,span,w):[])),top=scale(high);
  const shift=mean(b)-mean(a),part=moves(),count=moves();
  const lit=plot.querySelector('g[clip-path]'),line=lit.previousElementSibling,bars=line.previousElementSibling;
  const drawn=[[bars,hatch],[line,curve],[lit.children[0],hatch],[lit.children[1],curve]].map(([el,make])=>[el,make,el.getAttribute('d')]);
  part.add(t=>{
    const k=along(t,WAIT,LEAN),now=b.map((_,j)=>mix(at(a,j-k*shift),at(b,j+(1-k)*shift),k));
    const lines=curve(now,dx,top),fill=hatch(now,dx,top,high);
    for(const [el,make] of drawn)el.setAttribute('d',make===curve?lines:fill);
  },()=>{for(const [el,,d] of drawn)el.setAttribute('d',d);});
  const bound=doc.valid&&doc.stats.sharedWork?'≥ ':'';
  count.text(number,t=>bound+pct(mix(from,to,along(t,WAIT,LEAN))));
  return [...part.part(plot,WAIT+LEAN),...count.part(number,WAIT+LEAN)];
}

export function slipParts(was,s,root){
  if(!was?.valid||!s.doc.valid)return [];
  const old=new Map(was.model.items.map(i=>[i.srcLine,i])),parts=[];
  s.doc.model.items.forEach((item,n)=>{
    const before=old.get(item.srcLine),track=root.querySelectorAll('#fcRows .item')[n]?.querySelector('.track');
    const bar=track?.querySelector('.bar:not(.ghost)');
    if(!bar||!before||before.startBy||before.p50===item.p50&&before.p90===item.p90)return;
    const [l0,l1,r0,r1]=[before.p50,item.p50,before.p90,item.p90].map(d=>parseFloat(pos(s.span,d)));
    const tag=track.querySelector('em'),m=moves(),kept=[bar,tag].filter(Boolean).map(el=>[el,el.getAttribute('style')]);
    m.add(t=>{
      const k=along(t,0,SLIDE),left=mix(l0,l1,k)+'%';
      bar.style.left=left;bar.style.right=100-mix(r0,r1,k)+'%';
      if(tag)tag.style.left=left;
    },()=>{for(const [el,style] of kept)el.setAttribute('style',style);});
    parts.push(...m.part(track,SLIDE));
  });
  return [...parts,...lean(was,s,root)];
}
