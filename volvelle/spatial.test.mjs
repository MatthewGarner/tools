import test from 'node:test';
import assert from 'node:assert/strict';
import {check,inspect,render,specimen} from './api.js';
import {treeVerdictParts} from '../tree/render.js';
import {mapLayout,placeMapKeys} from './map-article.js';

test('narrow and crowded maps position indexed pins without wrapping discarded names',()=>{
 const field={planeX:12,planeY:40,planeW:300,planeH:200,measure:()=>assert.fail('measured discarded name')};
 for(const [count,narrow] of [[2,true],[14,false]]){
  const placed=Array.from({length:count},(_,i)=>({id:i,item:{x:25,y:85,label:'Long name '+i}}));
  const plan=mapLayout(placed,narrow,field);
  assert.equal(plan.mode,'keyed');
  assert.equal(plan.records.length,count);
  for(const [i,r] of plan.records.entries()){
   assert.equal(r.item,placed[i].item);
   assert.deepEqual([r.cx,r.cy],[87,70]);
  }
 }
});

test('map keys share a baseline placement contract and avoid fixed zone labels',()=>{
 const points=[1,3].map(sourceOrder=>({sourceOrder,id:'M0'+sourceOrder,cx:100,cy:90}));
 const options={w:260,h:180,measure:t=>t.length*7,font:'600 13px sans-serif'};
 const obstacles=Object.freeze([Object.freeze({x:110,y:73,w:80,h:33})]);
 const {labels,near}=placeMapKeys(points,{...options,obstacles});
 assert.deepEqual([...labels.keys()],['M01']);
 assert.equal(labels.get('M01').key,'M01 +1');
 assert.equal(near.get('M03'),'with M01');
 assert.ok(labels.get('M01').x<100);
 assert.ok(placeMapKeys(points,options).labels.get('M01').x>100);
});

test('a neighbour just above the corner leaves room for a grouped key',()=>{
 const points=[1,2,3].map(sourceOrder=>({sourceOrder,id:'M0'+sourceOrder,cx:sourceOrder===3?152:212,cy:sourceOrder===3?243:270}));
 const {labels}=placeMapKeys(points,{w:212,h:270,measure:t=>t.length*8,font:'600 13px sans-serif'});
 assert.equal(labels.get('M01')?.key,'M01–M02');
 assert.ok(labels.has('M03'));
});

const article=(f,width=320,dark=false)=>{
 const rendered=render(f,{width,dark,article:true});
 assert.equal(rendered.view,check(f).view);
 assert.match(rendered.svg,/data-volvelle-layout="article"/);
 assert.ok(rendered.svg.includes('viewBox="0 0 '+width+' '));
 assert.doesNotMatch(rendered.svg,/NaN|Infinity|<script/);
 return rendered.svg;
};

test('the opportunity tree keeps every editable claim and direct parent, including repeated names',()=>{
 const f={tool:'why',source:[
  'outcome: Return visits','  Too little time','    Reminders [testing]',
  '      ? Easy to act [broken]','      ? Easy to act [untested]',
  '  No motivation','    Credits [candidate]','outcome: Referrals','  No reward'
 ].join('\n')};
 for(const width of [320,660]){
  const svg=article(f,width);
  const parents=Array.from(svg.matchAll(/<g data-causal-node="(\d+)"([^>]*)>/g),m=>
   [Number(m[1]),Number(m[2].match(/data-causal-parent="(\d+)"/)?.[1]??-1)]);
  assert.deepEqual(parents,[[0,-1],[1,0],[2,1],[3,2],[4,2],[5,0],[6,5],[7,-1],[8,7]]);
  for(const word of ['Testing','Broken','Untested','Candidate'])assert.ok(svg.includes(word));
 }
 // A Delivery Lens is a separate projection even in the same column.
 const lens=render({...f,view:'map'},{article:true,width:320}).svg;
 assert.match(lens,/Delivery lens/);
 assert.doesNotMatch(lens,/data-causal-node=/);
});

test('the pilot decision retains forks, likelihoods, currency and the native expected value in a narrow note',()=>{
 const f={...specimen('tree')};
 f.source=f.source.replace('currency: £','currency: €\nverdict: auto');
 const {m,p}=inspect(f);
 for(const width of [260,320,660]){
  const svg=article(f,width);
  assert.match(svg,/40%–55%/);
  assert.match(svg,/Remainder/);
  assert.match(svg,/−€12k/);
  assert.match(svg,/€28k to €48k/);
  assert.ok(svg.includes(treeVerdictParts(m,p).line));
 }
 assert.doesNotMatch(article({...f,source:f.source.replace('verdict: auto','verdict: off')}),/Choose Run circles|P90/);
 assert.match(article({tool:'tree',source:'verdict: auto\nWhich?\n  First\n  Second'}),/No values yet/);
});

test('Wardley keeps authored x across crowded levels, direct dependencies and verbatim custom verdicts',()=>{
 const source=['title: Entry points','verdict: Wait & see <script>','anchor: Member',
  'Search @ 0.3333','Filter @ 0.3333','Index @ 1','Settings @ 0',
  'Member -> Search -> Index','Member -> Filter -> Index','Search -> Settings'].join('\n');
 const f={tool:'wardley',source};
 for(const width of [320,660])for(const dark of [false,true]){
  const svg=article(f,width,dark);
  assert.equal(svg.match(/data-dependency=/g).length,5);
  const x=Array.from(svg.matchAll(/<circle data-line="\d+" cx="([\d.]+)"/g),m=>Number(m[1]));
  assert.equal(x.length,4);
  const [lo,a,b,hi]=x.sort((a,b)=>a-b);
  assert.equal(a,b);
  assert.ok(Math.abs((a-lo)/(hi-lo)-.3333)<1e-6);
  assert.match(svg,/0\.3333/);
  assert.match(svg,/Wait &amp; see &lt;script&gt;/);
 }
 const off=article({...f,source:source.replace(/verdict: .*/,'verdict: off')});
 assert.doesNotMatch(off,/delivery forecast|direct dependant/);
});

test('collinear links name the actual direct dependency without displacing the middle component',()=>{
 const source='anchor: Member\nFilter @ product\nIndex @ product\nMember -> Filter\nMember -> Index';
 const svg=article({tool:'wardley',source});
 assert.match(svg,/>Member needs Index directly\.</);
 assert.doesNotMatch(svg,/Filter needs Index/);
});

test('unplaced components and dependency loops keep the native diagnostics',()=>{
 const f={tool:'wardley',source:'anchor: User\nA @ genesis\nB @ custom\nUser -> A -> B -> A\nA -> Missing'};
 const {svg,warnings}=render(f,{width:320,article:true});
 assert.match(warnings.join(' '),/Missing/);
 assert.match(svg,/Missing/);
 assert.match(svg,/DEPENDENCY LOOP/);
});

test('a long opportunity keeps the full measure instead of a mostly empty second column',()=>{
 const source=['outcome: More people book a visit',
  '  Visitors have trouble reaching their saved itineraries after changing phones',
  '    Accept the original confirmation email [testing]',
  '      ? People keep the email [testing]','  No dates left'].join('\n');
 const slots=svg=>Array.from(svg.matchAll(/<g [^>]*data-causal-stage="opportunity"[^>]*>.*?<rect x="([\d.]+)"/g),m=>+m[1]);
 const phone=article({tool:'why',source},342);
 const [a,b]=slots(phone);
 assert.equal(a,b);
 assert.ok(a>0);
 const [left,right]=slots(article(specimen('why'),375));
 assert.ok(left<right,'two concise opportunities still form a fork');
 const key='ServiceAvailability';
 const compact=article({tool:'why',source:'outcome: Visits\n  '+key+'\n  Empty queue'},342);
 assert.ok(compact.includes('>'+key+'<'),'an identifier stays intact when a full-width row has room');
});

test('a phone keeps every fork, probability and price on a four-stage decision',()=>{
 const f={tool:'tree',source:[
  'verdict: auto','How do we grow?','  Trial: -8k','    Demand (p=60%)','      Shops: -12k',
  '        Strong (p=40%): 80k','        Weak (p=rest): 10k','      Online: 18k',
  '    Decline (p=rest): 2k','  Stay: 0'
 ].join('\n')};
 for(const width of [260,342,960]){
  const svg=article(f,width);
  assert.deepEqual([...svg.matchAll(/<g data-line="(\d+)"/g)].map(m=>+m[1]),[2,3,4,5,6,7,8,9]);
  for(const part of ['60%','40%','Remainder','−£8k','−£12k','£80k','£10k','£18k','£2k','£0','expected value']){
   assert.ok(svg.includes(part),part);
  }
  assert.ok([...svg.matchAll(/font-size="([\d.]+)"/g)].every(m=>+m[1]>=12));
  assert.match(svg,/aria-label="[^"]*Shops[^"]*Strong/);
  assert.match(svg,/Flip points/);
 }
});

test('an unbalanced tree spends its width where the choices actually branch',()=>{
 const source=['outcome: Trial bookings','  No spare time','    Send reminders [testing]',
  '      ? Alerts are useful','    Move bookings [candidate]','      ? People return','  Cost'].join('\n');
 const svg=article({tool:'why',source},780);
 const at=line=>+svg.match(new RegExp('<g data-causal-node="'+line+'".*?<rect x="([\\d.]+)"'))[1];
 assert.equal(at(1),at(6),'the two opportunities share a stem');
 assert.ok(at(2)<at(4),'the solutions use the lateral room');
});

test('an excluded chance outcome never shares the emphasis of a reachable one',()=>{
 const svg=article({tool:'tree',source:'Result\n  Never (p=0): 2\n  Always (p=100%): 1\n  Other (p=rest): 3'});
 const stroke=line=>svg.match(new RegExp('<g data-line="'+line+'"[^>]*><path [^>]*stroke="([^"]+)"'))?.[1];
 assert.equal(stroke(2),svg.match(/data-accent="([^"]+)"/)[1]);
 assert.notEqual(stroke(1),stroke(2));
 assert.equal(stroke(1),stroke(3));
});

test('a fixed probability correction states both figures, and a zero-total chance names the missing outcomes',()=>{
 const over=article({tool:'tree',source:'Result\n  A (p=60%): 10\n  B (p=60%): 20'});
 assert.match(over,/60% entered · 50% used/);
 const remainder=article({tool:'tree',source:'Result\n  A (p=60%): 10\n  B (p=rest): 20'});
 assert.match(remainder,/Remainder · 40%/);
 const f={tool:'tree',source:'verdict: auto\nInvest?\n  Risk\n    A (p=0): 100\n    B (p=0): 200\n  Safe: 10'};
 const runs=inspect(f).p.worlds;
 for(const width of [260,660]){
  const svg=article(f,width);
  assert.ok(svg.includes('None of '+runs.toLocaleString('en-GB')+' runs had an outcome'));
  assert.match(svg,/Choose Safe/);
 }
});

test('a long decision label has room to wrap across the phone while a short fork stays horizontal',()=>{
 const f={tool:'tree',source:'Invest?\n  Grow through an alliance of small independent retailers in our region\n    Yes (p=50%): 70\n    No (p=rest): -20\n  Stay: 0'};
 const phone=article(f,260);
 assert.match(phone,/>Grow through an/);
 assert.match(article(specimen('tree'),260),/<path d="M[\d. ]+C/);
});

test('a Wardley fan with dependencies on both extremes leaves the user need above its outgoing lines',()=>{
 const f={tool:'wardley',source:'anchor: Reader\nWrite @ 0\nRead @ 1\nReader -> Write\nReader -> Read'};
 for(const width of [260,342,660]){
  const svg=article(f,width);
  const origin=+svg.match(/data-dependency="" d="M[\d.]+ ([\d.]+)/)[1];
  const caption=+svg.match(/<text [^>]*y="([\d.]+)"[^>]*>User need</)[1];
  assert.ok(caption+7<origin,'the origin is clear of its own label');
 }
});

test('collinear sibling components give a complete direct-dependency key, without inventing a chain',()=>{
 const source=['anchor: Shop','Author @ product','Genre @ product','Index @ product',
  'Shop -> Author -> Index','Shop -> Genre -> Index'].join('\n');
 const svg=article({tool:'wardley',source},342);
 const key=svg.split('>Direct dependencies<')[1];
 assert.ok(key);
 for(const relation of ['Shop → Author, Genre','Author → Index','Genre → Index'])assert.ok(key.includes(relation),relation);
 assert.doesNotMatch(key,/Author → Genre|Genre → Author/);
});

test('coincident positions share a visible key and keep separate source facts',()=>{
 const f={tool:'map',source:['preset: assumptions','Teachers @ 0,100','Pupils @ 0,100',
  'Parents @ 0,100','Staff @ 0,100','Visitors @ 100,0','Carers @ 100,0','Trainees'].join('\n')};
 for(const width of [260,342,740]){
  const {svg}=render(f,{width,article:true});
  const field=svg.split('>Evidence →')[0];
  assert.match(field,/>M01–M04</);
  assert.match(field,/>M05–M06</);
  const pins=Array.from(field.matchAll(/<path data-line="\d+" d="M([\d.]+ [\d.]+)/g),m=>m[1]);
  assert.equal(pins.length,6);
  assert.equal(new Set(pins).size,2);
  assert.equal(new Set(pins.slice(0,4)).size,1);
  const alt=svg.match(/aria-label="([^"]+)"/)[1];
  for(const key of ['Importance','Evidence','Teachers','Pupils','0, 100','100, 0','Unplaced'])assert.ok(alt.includes(key),key);
  for(const id of ['M01','M02','M03','M04','M05','M06','M07'])assert.ok(svg.includes('>'+id+'<'),id);
 }
});

test('a mixed cluster across a boundary keeps both authored positions and zone readings',()=>{
 const f={tool:'map',source:'preset: assumptions\nLeft @ 49.99,49.99\nFar @ 3,90\nRight @ 50.01,50.01'};
 const {svg}=render(f,{width:342,article:true});
 assert.match(svg,/>M01 \+1</);
 assert.match(svg,/safe enough · 49.99, 49.99/);
 assert.match(svg,/keep an eye on · 50.01, 50.01/);
 assert.match(svg,/near M01/);
});

test('a risk audit explains the reason for a flag even when the verdict is hidden',()=>{
 const f={tool:'map',source:'preset: risk\nverdict: off\nStockout @ 83,94\nDelay @ 85,90 :: owner: Delivery'};
 const {svg}=render(f,{width:375,article:true});
 assert.match(svg,/>severe risk with no owner · 83, 94</);
 assert.match(svg,/>severe · 85, 90</);
});
