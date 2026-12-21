// Only the two Decisions exports can reopen here. The text of an arbitrary
// link is never assigned to an anchor. Work from a verified Rank state.
import {decodeHash} from '../assets/series.js';
import {scanFences} from '../assets/figure-fence.js';
import {linkShape,readWeight,readScore,readWobbleWeights,readWobbleScores} from '../rank/engine.js';
import {readUnitsLink} from '../rank/units.js';

const keys=new Set(['via','c','i','e','k','w','s','o','m','u']);
const weight=row=>row.length===2&&Number.isFinite(row[1])&&readWeight(row[1])===row[1];
const text=value=>typeof value==='string';
const label=s=>s.trim().slice(0,64);

// Rank repairs partial input from a Share URL. Here a repaired table or
// fallback example would misrepresent what someone saved in a note.
function describe(s){
 const shape=linkShape(s);
 if(!shape||shape.left||!['capacity','offers'].includes(s.via)||Object.keys(s).some(k=>!keys.has(k)))return;
 if(!s.c.every(weight)||s.e&&!weight(s.e)||!Number.isSafeInteger(s.k)||s.k<1||s.k>s.i.length||
    !Number.isFinite(s.w)||!Number.isFinite(s.s)||readWobbleWeights(s.w)!==s.w||readWobbleScores(s.s)!==s.s)return;
 if(!s.i.every(row=>Array.isArray(row)&&row.length===s.c.length+2&&text(row[0])&&
   row.slice(1).every(v=>Number.isFinite(v)&&readScore(v)===v)))return;
 if(s.o!==undefined&&(!Array.isArray(s.o)||s.o.length!==2||!s.o.every(text)))return;
 if(s.u!==undefined){
  const u=s.u;
  if(!u||Object.keys(u).some(k=>k!=='i'&&k!=='c')||!Array.isArray(u.i)||!u.i.length||!Number.isFinite(u.c)||u.c<=0||
    !u.i.every(row=>Array.isArray(row)&&row.length===4&&row.every(text))||
    readUnitsLink(s).units.items.length!==u.i.length)return;
 }
 if(s.m==='u'&&s.u)return {name:'capacity plan',detail:s.u.c+(s.u.c===1?' week · ':' weeks · ')+label(s.u.i[0][0])};
 if(s.m===undefined&&s.via==='offers'&&s.i.length>=2&&s.i.every(row=>row.at(-1)===1))
  return {name:'priorities',detail:s.i.length+' options · '+label(s.i[0][0])};
}

export async function savedTables(markdown,origin){
 const tables=[],seen=new Set();
 let skipped=false;
 // Never treat a table inside an example fence as a live invitation.
 const {lines,blocks}=scanFences(markdown,()=>({}));
 let next=0;
 for(let i=0;i<lines.length;i++){
  if(blocks[next]?.start===i){i=blocks[next++].end;continue}
  for(const match of lines[i].text.matchAll(/(?<![\\!])\[live table\]\(([^\s()]*)\)/g)){
   const [path,fragment,...more]=match[1].split('#');
   if(!['/rank/',origin+'/rank/','https://tools.matthewgarner.me/rank/'].includes(path)||
      more.length||!fragment||fragment.length>24000||!/^z:[\w-]+$/.test(fragment)){
    skipped=true;continue;
   }
   if(seen.has(fragment))continue;
   // Bound decompression work per note as well as per individual link.
   if(seen.size>=8)return {tables,skipped:true};
   seen.add(fragment);
   const info=describe(await decodeHash(fragment));
   if(!info){skipped=true;continue}
   tables.push({...info,line:i+1,href:'/rank/#'+fragment});
  }
 }
 return {tables,skipped};
}
