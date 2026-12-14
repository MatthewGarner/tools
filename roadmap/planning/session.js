import {cleanPlan,identify,historyKeys,parse,read,reconnect,stamp} from './model.js';
import {validateProposal} from './proposals.js';

export function packetFor(data){
  if(data?.v!==1||!data.p)throw Error('Use a link made by Roadmap.');
  const p=cleanPlan(data.p);
  if(data.request){
    const why=validateProposal(read(p.text),data.request);
    if(why)throw Error(why);
  }
  return {p,request:data.request,planner:!!data.planner,titles:!!data.titles};
}

export function begin(p,reason){
  return {p,history:[{text:p.text,reason,at:stamp()}],proposals:[],rebased:false};
}

export function resume(text,previous,{editing=false}={}){
  if(previous){
    const before=parse(previous.p.text),p=reconnect(text,previous.p,historyKeys(previous.history)),m=read(p.text);
    const keys=new Set(before.items.map(i=>i.key));
    // Only reconnect the current document. A new plan or a different example
    // must never inherit the last plan's evidence just because the tab was reused.
    const matches=m.items.filter(i=>keys.has(i.key)).length;
    const withoutTitle=t=>t.replace(/^[ \t]*title[ \t]*:.*\n?/gim,'');
    const renamed=editing&&withoutTitle(previous.p.text)===withoutTitle(p.text);
    if((renamed||before.title===m.title)&&matches>=Math.ceil(Math.max(m.items.length,before.items.length)/2)){
      const axis=JSON.stringify(before.horizons)===JSON.stringify(m.horizons);
      const proposals=previous.proposals.filter(req=>axis&&!validateProposal(m,req));
      const history=[...previous.history,{text:p.text,reason:'Edited in Roadmap',at:stamp()}].slice(-50);
      return {...previous,p,proposals,history,rebased:!!proposals.length};
    }
  }
  return begin(cleanPlan(identify({text})),'Opened in Planner');
}
