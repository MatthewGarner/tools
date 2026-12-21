import {context,causalLimit,windowState} from './perspectives.js';
import {day} from './forecast.js';
import {rect,pair} from './chart.js';

const center={anchor:'middle'},bold={weight:650};
const label={size:16,...bold};
function sideways(c,x,y,dir,color){
 c.stroke('M'+(x-dir*6)+' '+(y-5)+'l'+dir*6+' 5 '+(-dir*6)+' 5',color,2);
}

// Route links that skip a generation outside the columns. In a dense graph
// keep a single reading order with every proposed parent named on its row.
export function causal(c,m,y){
 const {p,span,accent,ink,muted,tag,len,block,smallText,stroke}=c;
 const groups=[],nodes=new Map();
 for(const r of m.rows){
  (groups[r.depth-1]??=[]).push(r);nodes.set(r.name,r);
 }
 const jumps=m.rows.flatMap(r=>r.inputs.filter(v=>r.depth-nodes.get(v).depth>1));
 const dense=groups.some(g=>g.length>Math.min(3,Math.floor(span/113)))||jumps.length>2||m.rows.length>10;
 const key=r=>r.name===m.exposure||r.name===m.outcome;
 if(dense){
  const left=p+40;
  for(const [i,r] of m.rows.entries()){
   c.ruleAt(y,left);
   c.dot(p+15,y+23,13,key(r)?accent:c.paper,accent);
   c.text(p+15,y+28,i+1,{...tag,...center,fill:key(r)?c.paper:accent});
   y+=13;
   if(r.role)y=block(left,y,r.role,span-40,tag)+3;
   y=block(left,y,r.name,span-40,label);
   if(r.inputs.length)y=block(left,y+5,'From '+r.inputs.join(' · '),span-40,smallText);
   y+=15;
  }
  return c.note(y,causalLimit(m));
 }
 const lane=jumps.length?20:0,usable=span-2*lane;
 const outer=Math.min(span/2-2,Math.max(...groups.map(g=>g.length*Math.min(usable/g.length,298)))/2+36);
 const pos=new Map(),nameStyle={...label,...center,size:c.small?14:17,balance:true};
 const sub={...tag,...center};
 for(const group of groups){
  const w=usable/group.length,box=Math.min(w-8,290),limit=box-16;
  const height=r=>len(r.name,limit,nameStyle)+(r.role?len(r.role,limit,sub)+2:0);
  const h=Math.max(...group.map(height))+22;
  for(const [i,r] of group.entries())pos.set(r.name,{x:p+lane+w*(i+.5),y,h,box,limit,t:(h-height(r))/2});
  y+=h+46;
 }
 let jump=0;
 for(const r of m.rows){
  const b=pos.get(r.name);
  const parents=r.inputs.map(name=>pos.get(name)).sort((a,b)=>a.x-b.x);
  const direct=parents.filter(a=>b.y-a.y-a.h<54);
  for(const a of parents){
   const color=key(r)||r.role==='On the path'?accent:muted;
   const xx=b.x+(direct.indexOf(a)-(direct.length-1)/2)*14;
   const end=b.y-5,start=a.y+a.h,turn=start+21;
   if(!direct.includes(a)){
    const d=jump++===0?1:-1,edge=p+span/2-d*outer;
    const from=a.x-d*17,to=b.x-d*(b.box/2-10);
    const ay=start+16,by=end-16;
    stroke('M'+from+' '+start+'V'+ay+'H'+(edge+d*9)+'q'+(-d*9)+' 0 '+(-d*9)+' 9V'+(by-9)+'q0 9 '+d*9+' 9H'+to+'V'+end,color);
    c.arrow(to,end,1,color);
   }else{
    stroke('M'+a.x+' '+start+'C'+a.x+' '+turn+' '+xx+' '+turn+' '+xx+' '+end,color);
    c.arrow(xx,end,1,color);
   }
  }
 }
 for(const r of m.rows){
  const a=pos.get(r.name),x=a.x-a.box/2;
  rect(c,x,a.y,a.box,a.h,key(r)?c.wash:c.paper);
  stroke('M'+x+' '+a.y+'h'+a.box,key(r)?accent:muted,key(r)?2.5:1);
  let top=a.y+a.t;
  if(r.role)top=block(a.x,top,r.role,a.limit,sub)+2;
  block(a.x,top,r.name,a.limit,{...nameStyle,fill:ink});
 }
 return c.note(y-24,causalLimit(m));
}

export function sequence(c,m,y){
 const {p,span,stroke,block,text,tag,accent,ink,muted,paper}=c;
 const step=span/m.actors.length;
 const role={size:14,...bold,...center,balance:true};
 const wide=step>=82&&m.actors.every(a=>c.lines(a,step-10,role).length<=3);
 if(wide){
  const x=i=>p+step*(i+.5);
  const top=Math.max(...m.actors.map((a,i)=>block(x(i),y,a,step-10,role)))+12;
  let at=top;
  const style={size:15,...center,halo:true};
  const events=m.rows.map((r,i)=>{
   const start=x(r.from),end=x(r.to),dir=Math.sign(end-start),cx=(start+end)/2;
   const w=Math.min(Math.abs(end-start)+step*.8,span*.77);
   const height=c.len(r.name,w,style);
   const line=at+height+22;
   at=line+14;
   return {r,i,start,end,dir,cx,w,line,height};
  });
  for(let i=0;i<m.actors.length;i++)stroke('M'+x(i)+' '+top+'V'+at,c.rule,1.5,'4 4');
  for(const {r,i,start,end,dir,cx,w,line,height} of events){
   const finish=end-dir*5;
   block(cx,line-height-10,r.name,w,style);
   stroke('M'+start+' '+line+'H'+finish,accent,1.8);
   sideways(c,finish,line,dir,accent);
   c.dot(start,line,11,paper,accent);
   text(start,line+4,i+1,{...tag,...center,size:12});
  }
  y=at+12;
 }else{
  // Repeat the endpoints on a phone. A lane narrower than a name would
  // make it hard to follow a long exchange back to the actors at the top.
  for(const [i,r] of m.rows.entries()){
   c.ruleAt(y);
   text(p,y+23,String(i+1).padStart(2,'0'),tag);
   stroke('M'+p+' '+(y+34)+'h18',muted,1.5);
   sideways(c,p+18,y+34,1,muted);
   y=block(p+35,y+10,m.actors[r.from]+' → '+m.actors[r.to],span-35,tag);
   y=block(p+35,y+4,r.name,span-35,{...label,fill:ink})+15;
  }
 }
 return c.note(y,'Read from top to bottom. Spacing shows order only.');
}

export function worlds(c,m,y){
 const {p,span,block,tag,smallText,accent,stroke}=c;
 const title={size:c.plain?18:23,weight:c.plain?650:500,face:c.serif,balance:true};
 function response(r,x,top,w){
  top=block(x,top,r.name,w,title)+10;
  top=block(x,top,'Signal',w,smallText)+2;
  top=block(x,top,r.signal,w,{size:15})+10;
  top=block(x,top,'Response',w,tag)+2;
  return block(x,top,r.action,w,label)+18;
 }
 if(span>=545){
  const rail=Math.min(176,span*.21);
  const gap=26,w=(span-rail-gap)/2;
  const x=i=>p+rail+i*(w+gap);
  const top=y;
  y=Math.max(...m.x.states.map((name,i)=>{
   const at=block(x(i),top,m.x.name,w,smallText)+3;
   return block(x(i),at,name,w,label);
  }))+16;
  for(const [j,name] of m.y.states.entries()){
   c.ruleAt(y);
   let stop=block(p,y+16,m.y.name,rail-18,smallText)+3;
   stop=block(p,stop,name,rail-18,label);
   for(const r of m.rows.slice(j*2,j*2+2)){
    stroke('M'+x(r.x)+' '+y+'h'+w,accent,2.3);
    stop=Math.max(stop,response(r,x(r.x),y+14,w));
   }
   y=stop+12;
  }
 }else{
  for(const r of m.rows){
   stroke('M'+p+' '+y+'h'+span,accent,2);
   y=block(p,y+12,context(m,r),span,tag)+6;
   y=response(r,p,y,span);
  }
 }
 return c.note(y,'Each scenario combines one state of each uncertainty. No likelihoods are assigned.');
}

export function options(c,m,y){
 const {p,span,accent,muted,ink,block,tag,smallText,stroke}=c;
 y=pair(c,y,'As of '+day(m.asOf),m.rows.length+(m.rows.length===1?' option':' options'),c.valueTag,c.smallValue)+13;
 const first=Math.min(...m.rows.map(r=>r.starts)),last=Math.max(...m.rows.map(r=>r.ends));
 const start=p+4,range=span-8;
 const x=value=>last===first?start+range/2:start+range*(value-first)/(last-first);
 const marker=first<=0&&last>=0;
 for(const r of m.rows){
  const active=r.starts<=0&&r.ends>=0,color=active?accent:r.ends<0?muted:ink;
  c.ruleAt(y);
  y=pair(c,y+11,r.name,windowState(r),label,{...c.valueTag,fill:color})+6;
  y=block(p,y,day(r.open)+(r.open===r.close?' only':' – '+day(r.close)),span,c.smallValue)+20;
  stroke('M'+start+' '+y+'h'+range,c.rule,2);
  const left=x(r.starts),right=x(r.ends);
  if(left!==right)stroke('M'+left+' '+y+'H'+right,color,6);
  c.dot(left,y,3,color);c.dot(right,y,3,color);
  if(marker){
   if(active&&right-left<10)c.dot(x(0),y,7,color);
   stroke('M'+x(0)+' '+(y-11)+'v22',ink,1.5);
   c.dot(x(0),y,4,c.paper,ink);
  }
  y=block(p,y+17,'Hold · '+r.cost,span,/\d/.test(r.cost)?c.smallValue:smallText)+4;
  y=block(p,y,'Act if '+r.signal,span,{size:15})+17;
 }
 return c.note(y,(marker?'The ring marks '+day(m.asOf)+'. ':'')+'All windows use the same calendar scale. Both dates count. Holding costs are supplied by the author.');
}
