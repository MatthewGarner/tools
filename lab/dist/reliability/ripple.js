/* A component taken down or restored: the change travels along the dependencies in the order they feel it, and stops
   where another route holds. What the map says at each node waits with it. */
import {moves,along} from '/assets/change.js';
import {hops} from './hops.js';

const HOP=260,SWEEP=200,FLASH=30;
const DOWN=['failed','blocked'];

/* what the map and its first two results said before the repaint */
export function readMap(root){
  const says=el=>[...el.querySelectorAll('.node-meta,.gate-state')].map(x=>x.lastChild?.textContent);
  return {nodes:new Map([...root.querySelectorAll('.node')].map(el=>[el.dataset.node,{is:DOWN.filter(c=>el.classList.contains(c)),says:says(el)}])),
    results:results(root).map(el=>[el.textContent,el.className])};
}
const results=root=>[...root.querySelectorAll('.metric')].slice(0,2).flatMap(el=>[...el.querySelectorAll('.metric-label,.metric-value strong')]);

export function rippleParts(root,before,graph,was,now){
  const felt=hops(graph,was,now),m=moves(),parts=[];
  if(!felt.size)return [];
  const node=id=>root.querySelector(`[data-node="${CSS.escape(id)}"]`),ms=Math.max(...felt.values())*HOP+SWEEP+FLASH;
  for(const n of graph.nodes){
    const el=node(n.id),old=before.nodes.get(n.id);
    if(!old)continue;
    const at=felt.has(n.id)?felt.get(n.id)*HOP:null,is=DOWN.filter(c=>el.classList.contains(c));
    if(at!==null)m.add(t=>{for(const c of DOWN)el.classList.toggle(c,(t<at?old.is:is).includes(c));},()=>{for(const c of DOWN)el.classList.toggle(c,is.includes(c));});
    /* a gate that holds still counts one input fewer, from when that input goes */
    const heard=at??Math.min(...n.inputs.filter(id=>felt.has(id)).map(id=>(felt.get(id)+1)*HOP));
    if(Number.isFinite(heard))[...el.querySelectorAll('.node-meta,.gate-state')].forEach((x,i)=>{const words=x.lastChild,said=words.textContent;if(said!==old.says[i])m.text(words,t=>t<heard?old.says[i]:said);});
  }
  root.querySelectorAll('.wire-hit').forEach(hit=>{
    const id=hit.dataset.edgeSource;
    if(!felt.has(id))return;
    /* the solid line draws back from the source as the link is lost, and grows from it as the link returns */
    const wire=hit.previousElementSibling,line=wire.cloneNode(),lost=!now[id],length=wire.getTotalLength(),from=felt.get(id)*HOP+FLASH,named=wire.getAttribute('class'),tip=wire.getAttribute('marker-end');
    line.classList.remove('blocked');line.classList.add('passing');line.setAttribute('marker-end','url(#arrow-up)');wire.after(line);
    m.add(t=>{
      const k=along(t,from,SWEEP);
      wire.classList.add('blocked');wire.setAttribute('marker-end',lost&&k===1||!lost&&k<1?'url(#arrow-down)':'none');
      line.style.strokeDasharray=`${length} ${length}`;line.style.strokeDashoffset=lost?-length*k:length*(1-k);
      line.style.visibility=k===(lost?1:0)?'hidden':'';line.setAttribute('marker-end',(lost?k<1:k===1)?'url(#arrow-up)':'none');
    },()=>{line.remove();wire.setAttribute('class',named);wire.setAttribute('marker-end',tip);});
  });
  const first=graph.nodes.filter(n=>felt.get(n.id)===0)[0];
  parts.push(...m.part(node(first.id),ms));
  /* the result changes when the change has gone as far as it goes */
  const end=Math.max(...felt.values())*HOP;
  if(end)results(root).forEach((el,i)=>{
    const [words,named]=before.results[i]||[],own=el.className,said=el.textContent,r=moves();
    if(words===undefined||words===said)return;
    r.text(el,t=>t<end?words:said);
    r.add(t=>{el.className=t<end?named:own;},()=>{el.className=own;});
    parts.push(...r.part(el,ms));
  });
  return parts;
}
