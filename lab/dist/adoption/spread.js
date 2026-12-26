/* A run, shown round by round: the links from people already using the new way reach each newcomer, then the
   newcomer switches. Used by Step and Run to outcome; the round slider goes straight to its round. */
import {moves,along} from '/assets/change.js';

const ROUND=720,LONGEST=3600,REACH=.42,SWITCH=.45;   // the last two are shares of a round
const count=people=>people.filter(Boolean).length;

/* `states` holds who is using it from the round on screen to the round reached, both included */
export function spreadParts(root,states,first,links){
  const last=states.length-1;
  if(last<1)return [];
  const round=Math.min(ROUND,LONGEST/last),svg=root.querySelector('.network svg');
  const reached=t=>Math.max(0,Math.min(last,Math.floor((t-round*SWITCH)/round)+1)),parts=[],net=moves();
  root.querySelectorAll('[data-person]').forEach((node,i)=>{
    if(states.every(state=>state[i]===states[last][i]))return;
    const label=node.querySelector('small'),seed=label.textContent==='Pilot';
    node.style.transition='background-color .22s,color .22s,border-color .22s';
    net.add(t=>node.classList.toggle('adopted',states[reached(t)][i]),()=>{node.classList.toggle('adopted',states[last][i]);node.style.removeProperty('transition');});
    if(!seed)net.text(label,t=>states[reached(t)][i]?'New':'Old');
  });
  for(let r=1;r<=last;r++)for(const [a,b] of links)for(const [from,to] of [[a,b],[b,a]]){
    if(!states[r-1][from]||states[r-1][to]||!states[r][to])continue;
    const line=[...svg.querySelectorAll('line:not(#draft-link)')][links.findIndex(l=>l[0]===a&&l[1]===b)],reach=line.cloneNode();
    const [x1,y1,x2,y2]=['x1','y1','x2','y2'].map(k=>+line.getAttribute(k)),[sx,sy,ex,ey]=from===a?[x1,y1,x2,y2]:[x2,y2,x1,y1],start=(r-1)*round;
    reach.setAttribute('class','adjacent reach');reach.setAttribute('x1',sx);reach.setAttribute('y1',sy);svg.append(reach);
    net.add(t=>{
      const k=along(t,start,round*REACH);
      reach.setAttribute('x2',sx+(ex-sx)*k);reach.setAttribute('y2',sy+(ey-sy)*k);
      reach.style.opacity=k?1-along(t,start+round*.62,round*.33):0;
    },()=>reach.remove());
  }
  const ms=last*round;
  parts.push(...net.part(svg,ms));
  const told=(el,say)=>{if(!el)return;const m=moves();m.text(el,t=>say(states[reached(t)],first+reached(t)));parts.push(...m.part(el,ms));};
  const [now,,cohorts]=root.querySelectorAll('.metric');
  told(now.querySelector('strong'),people=>count(people)+'/12');
  const when=now.querySelector('small').textContent;
  told(now.querySelector('small'),(_,round)=>when.replace(/\d+/,round));
  told(cohorts.querySelector('strong'),people=>count(people.slice(0,6))+' / '+count(people.slice(6)));
  return parts;
}
