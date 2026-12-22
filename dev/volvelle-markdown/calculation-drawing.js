import {article} from '../../volvelle/article-drawing.js';
import {typography} from '../../volvelle/typography.js';
import {display,glyph} from '../../volvelle/metric-view.js';
import {followUps,moneyFor} from '../../volvelle/metric-decision-view.js';

const end={anchor:'end'},bold={weight:650};

// A note shows a calculation as live controls. A slide needs the same
// figures as a drawing, without the controls or the working behind them.
function metric(c,{model}){
 const {p,w,span,accent,muted,text,block,lines,ruleAt,number,small}=c;
 let y=c.header('Metric tree',model.title);
 const shown=new Set();
 function row(name,depth){
  const item=model.rows.get(name),x=p+Math.min(depth,6)*(small?14:22);
  const size=depth?16:small?20:24,value=display(item.result),figure={size:depth?17:small?26:34,face:number,weight:depth?650:400,...end};
  const room=w-p-x-c.measure(value,figure)-20;
  // A long name takes the whole line and its value goes underneath.
  const stacked=room<120;
  if(depth){ruleAt(y,x);y+=10}
  const label={size,...bold};
  const top=y,height=lines(name,stacked?w-p-x:room,label).length*(size+5);
  block(x,y,name,stacked?w-p-x:room,label);
  text(w-p,stacked?top+height+figure.size*.9:top+figure.size*.85,value,{...figure,fill:depth?c.ink:accent});
  y=Math.max(top+height+(stacked?figure.size+4:0),top+figure.size+4);
  if(shown.has(item)){y+=8;return}
  shown.add(item);
  if(item.mode)y=block(x,y,(item.mode==='pinned'?'Pinned':'Live')+' · '+(item.note||'This note')+' › '+item.id,w-p-x,{size:13,fill:muted});
  if(item.op)y=block(x,y,item.args.join(' '+glyph[item.op]+' '),w-p-x,{size:14,fill:muted});
  y+=8;
  for(const child of item.op?item.args:[])row(child,depth+1);
 }
 row(model.root,0);
 return c.finish(y,model.title||model.root,'metrics');
}

function decision(c,entry){
 const {p,w,span,ink,accent,muted,text,block,ruleAt,number,serif,small}=c;
 const {now,before,refs,experiment:test,plan}=entry,money=moneyFor(entry);
 let y=c.header('Decision',entry.title);
 const best=entry.min?'Lowest':'Highest';
 y=block(p,y,now.choice,span,{size:small?28:36,face:serif,weight:400,fill:accent,balance:true})+2;
 y=block(p,y,money(now.value)+' · '+best.toLowerCase()+' expected value',span,{size:16,...bold})+16;
 const columns=refs.length?['In note',refs.every(r=>r.mode==='pinned')?'Pinned':'Now']:['Expected value'];
 const step=Math.min(170,span*.29),at=i=>w-p-(columns.length-1-i)*step;
 columns.forEach((name,i)=>text(at(i),y+12,name,{size:13,fill:muted,...end}));
 y+=22;
 for(const [i,option] of now.options.entries()){
  ruleAt(y);y+=10;
  const cells=refs.length?[before.options[i],option]:[option],top=y;
  cells.forEach((cell,n)=>{
   text(at(n),top+15,money(cell.value),{size:17,face:number,weight:cell.best?700:500,fill:cell.best?accent:ink,...end});
   if(cell.best)text(at(n),top+32,best,{size:12,fill:accent,...end});
  });
  y=Math.max(block(p,y,option.label,span-columns.length*step,{size:16,weight:option.best?650:500}),top+(cells.some(cell=>cell.best)?38:20))+8;
 }
 ruleAt(y);y+=12;
 for(const line of followUps(now))y=block(p,y,line,span,{size:15})+4;
 if(test)y=block(p,y+4,(test.net?'Testing first is worth '+money(Math.abs(test.net))+(test.net>0?' more':' less'):'Testing breaks even')+'. Information worth '+money(test.evsi)+' at a cost of '+money(test.cost)+'.',span,{size:15})+4;
 if(plan){
  y=block(p,y+6,'If you choose “'+now.choice+'” now',span,{size:15,...bold})+4;
  plan.forEach((stage,i)=>{
   text(p,y+13,['Now','Next','Later'][i],{size:13,fill:muted});
   y=block(p+64,y,stage,span-64,{size:15})+4;
  });
 }
 for(const ref of refs)y=block(p,y+2,(ref.mode==='pinned'?'Pinned':'Live')+' · '+ref.name+' · '+(ref.note||'This note')+' › '+ref.id,span,{size:13,fill:muted});
 return c.finish(y,entry.title||now.choice,'decision');
}

// A figure with an error or an unchecked input must not reach a slide,
// where nothing would say so.
export const canSlide=entry=>!entry.error&&!entry.unverified&&!entry.result?.issue&&
 ![...entry.model?.rows?.values()??[]].some(row=>row.unverified||row.result?.issue);

export function drawEntry(entry,{width,dark=false,title=true,white=false,measure}){
 const model=entry.now?.model??entry.model,profile=white?{...model,paper:'#ffffff'}:model;
 const c=article(profile,{width,dark,measure,type:typography(entry.source),untitled:!title});
 return {svg:(entry.tool==='decision'?decision:metric)(c,entry)};
}
