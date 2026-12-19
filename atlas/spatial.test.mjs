import test from 'node:test';
import assert from 'node:assert/strict';
import {check,inspect,render,specimen} from './api.js';
import {treeVerdictParts} from '../tree/render.js';

const article=(f,width=320,dark=false)=>{
 const rendered=render(f,{width,dark,article:true});
 assert.equal(rendered.view,check(f).view);
 assert.match(rendered.svg,/data-atlas-layout="article"/);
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
 assert.match(lens,/Delivery Lens/);
 assert.doesNotMatch(lens,/data-causal-node=/);
});

test('the pilot decision retains forks, likelihoods, currency and the native expected value in a narrow note',()=>{
 const f={...specimen('tree')};
 f.source=f.source.replace('currency: £','currency: €');
 const {m,p}=inspect(f);
 for(const width of [260,320,660]){
  const svg=article(f,width);
  assert.match(svg,/40%–55%/);
  assert.match(svg,/Remainder/);
  assert.match(svg,/−€12k/);
  assert.match(svg,/€28k to €48k/);
  assert.ok(svg.includes(treeVerdictParts(m,p).line));
 }
 assert.doesNotMatch(article({...f,source:'verdict: off\n'+f.source}),/Choose Run circles|P90/);
 assert.match(article({tool:'tree',source:'Which?\n  First\n  Second'}),/No values yet/);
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
