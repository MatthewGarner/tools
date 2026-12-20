import test from 'node:test';
import assert from 'node:assert/strict';
import {scanFences} from '../../assets/figure-fence.js';
import {fences,names,parse,render,markdown,caption,readSource,appendForecast,appendResult} from './index.js';
import {reviewRecord} from './forecast-controls.js';
import {examples,prompts} from './examples.js';

const model=(name,source)=>parse('volvelle-'+name,source);
test('the gallery, one-word fences and reversible trials cover every diagram',()=>{
 assert.deepEqual(Object.keys(examples),fences);
 for(const [info,body] of Object.entries(examples)){
  const source='// custom\r\n'+body.replaceAll('\n','\r\n')+'\r\n';
  const figure=parse(info,source);
  const {blocks}=scanFences(markdown(info,source),key=>fences.includes(key)?{tool:key}:null);
  assert.equal(blocks[0].figure.tool,info);
  assert.equal(blocks[0].figure.source,source.replaceAll('\r\n','\n'));
  assert.equal(readSource(info,markdown(info,source)),blocks[0].figure.source);
  const [,,,before,after]=prompts[figure.family];
  const trial=parse(info,body.replace(before,after));
  assert.notEqual(caption(trial),caption(figure));
  for(const m of [figure,trial])for(const width of [260,390,960])for(const mode of ['dark','light']){
   const svg=render(m,width,mode);
   assert.ok(svg.includes(names[m.family])&&svg.includes('width="'+width+'"'));
   assert.doesNotMatch(svg,/undefined|NaN|Infinity|<script/);
  }
 }
});
test('signed feedback needs a single closed loop and counts reversals, independent of input order',()=>{
 const m=model('loop','Speed -> Time\r\nDelay +>> Speed\r\nTime +> Delay');
 assert.equal(m.balancing,true);
 assert.deepEqual(m.rows.map(r=>r.name),['Speed','Time','Delay']);
 assert.equal(m.rows.at(-1).delay,true);
 assert.equal(model('loop','A -> B\nB -> A').balancing,false);
 assert.throws(()=>model('loop','A -> B\nB -> C'),/close the loop/);
 assert.throws(()=>model('loop','A -> B\nB -> B'),/closed loop/);
 assert.throws(()=>model('loop','A -> A\nB -> B'),/closed loop/);
});
test('Fermi bounds include all endpoint combinations, including negative factors and reciprocals',()=>{
 const [total,result]=model('fermi','Net = Gross - Cost\nCost = 5 .. 10\nGross = Price * Sales\nSales = 6 .. 8\nPrice = -20% .. 30%').rows;
 assert.equal(result.name,'Gross');
 assert.equal(total.lo,-11.6);
 assert.equal(total.hi,-2.6);
 const [rate]=model('fermi','Rate = Events / Hours\nEvents = 1k .. 2,000\nHours = 10 .. 25').rows;
 assert.deepEqual([rate.lo,rate.hi],[40,200]);
 assert.throws(()=>model('fermi','Rate = A / B\nA = 3\nB = -1 .. 2'),/zero/);
 assert.throws(()=>model('fermi','Rate = A + A\nA = 2 .. 3'),/one parent/);
 assert.throws(()=>model('fermi','Rate = A * B\nA = 2 .. 3\nB = 3\nC = 0'),/connect/);
});
test('influence distinguishes information, uncertain inputs and outcomes',()=>{
 const r=model('influence','value Returns <- Investment\ndecision Investment <- Yield\nchance Yield').rows;
 assert.deepEqual(r.map(n=>[n.kind,n.depth]),[['chance',1],['decision',2],['value',3]]);
 assert.throws(()=>model('influence','value Profit <- Stock\ndecision Stock <- Profit'),/end of a path/);
 assert.throws(()=>model('influence','decision Stock\nvalue Profit <- Stock\nchance Weather'),/Connect/);
});
test('stage depth and downstream reach count shared dependants once',()=>{
 const {rows}=model('network','C <- A\nA\nE <- D, A\nB <- A\nD <- B, C');
 assert.equal(rows[0].reach,4);
 assert.equal(rows.at(-1).depth,4);
 assert.throws(()=>model('network','A <- B\nB <- A'),/circular/);
 assert.throws(()=>model('network','A <- B\nC'),/Define/);
 assert.throws(()=>model('network','A <- B, B\nB'),/once/);
});
test('one objective must improve, ties survive and min/max directions apply independently',()=>{
 const rows='A = -4, 3\nB = -4, 3\nC = -4, 2\nD = -1, 2\nE = -1, 5';
 for(const [x,y,expected] of [['min','max','ABE'],['max','max','E'],['max','min','D'],['min','min','C']]){
  const m=model('frontier',x+': Time\n'+y+': Reach\n'+rows);
  assert.equal(m.rows.filter(r=>!r.dominated).map(r=>r.name).join(''),expected);
 }
 assert.throws(()=>model('frontier','max: Gain\nA = 2,3\nB = 0,1'),/axes/);
});
test('scenarios compare to the first value, even if it is negative or the values tie',()=>{
 const {rows}=model('scenarios','A = -2\nB = -2\nC = 3.5');
 assert.deepEqual(rows.map(r=>r.delta),[0,0,5.5]);
 assert.throws(()=>model('scenarios','A = 1\nA = 3'),/distinct/);
 assert.throws(()=>model('scenarios','A = 1\nB = bad'),/Line 2/);
});
test('tornado ranking compares decimal spans exactly and retains the authored labels',()=>{
 const m=model('sensitivity',[
  'unit: kg','base: 0',
  'Order = smaller: 0.3 | larger: 0.2',
  'Supply = one: .1 | two: .2',
  'Demand = weak: -1 | strong: 2',
  'Fees = extra: 0 | none: 0'
 ].join('\n'));
 assert.equal(m.base,0);
 assert.deepEqual(m.rows.map(r=>[r.name,r.span]),[['Demand',3],['Order',.1],['Supply',.1],['Fees',0]]);
 assert.deepEqual(m.rows[1].cases,[{label:'smaller',value:.3},{label:'larger',value:.2}]);
 assert.match(caption(m),/Base 0.*Demand.*weak gives -1.*strong gives 2.*span 3.*smaller gives 0.3/);
 const chart=render(m,960);
 assert.match(chart,/larger → 0.2.*smaller → 0.3/);
 assert.match(chart,/Span 0</);
 assert.doesNotMatch(chart,/0\.09999/);
});
test('same-side bars end at the two cases, even when the base lies outside the range',()=>{
 const chart=render(model('sensitivity','unit: rides\nbase: 0\nDemand = low: 20 | high: 30\nFare = low: -5 | high: -25'),600);
 const bars=[...chart.matchAll(/<rect x="([^"]+)" y="[^"]+" width="([^"]+)" height="10"/g)];
 assert.equal(bars.length,2);
 assert.ok(Math.abs(Number(bars[0][2])/Number(bars[1][2])-2)<1e-10);
 const flat=render(model('sensitivity','unit: hours\nbase: 0\nDays = one: 0 | two: 0'),260);
 assert.match(flat,/<circle /);
 assert.doesNotMatch(flat,/NaN|Infinity/);
});
test('tornado grammar requires a unit, a base and two labelled, comparable outcomes',()=>{
 const row='Capacity = bus: 50 | van: 10';
 assert.throws(()=>model('sensitivity','base: 0\n'+row),/unit/);
 assert.throws(()=>model('sensitivity','unit: seats\n'+row),/base/);
 for(const invalid of ['bus: 50','bus: 50 | van: 10 | car: 5','bus: 50 | bus: 5','bus: 50 | : 20',
  'bus: 50 seats | van: 10','bus: 1.0000000001 | van: 10','bus: 100000000000000 | van: 0.01']){
  assert.throws(()=>model('sensitivity','base: 20\nunit: seats\nCapacity = '+invalid),/Line 3/);
 }
});
const diary=examples['volvelle-forecast'];
const forecast=body=>model('forecast',body);
test('each binary outcome has equal weight, including misses and exact hits',()=>{
 const series=forecast(diary);
 assert.equal(series.scored,3);
 assert.equal(series.brier,.2175);
 assert.deepEqual(series.rows.map(r=>r.loss),[.04,.1225,.49,undefined,undefined]);
 assert.deepEqual(series.rows.map(r=>r.status),['yes','no','no','overdue','open']);
 assert.match(caption(series),/Brier score 0.2175.*70% for 20 Mar.*No on 22 Mar.*489 rides.*error 0.49/);
 const complete=forecast(diary.replace('80%','100%').replace('35%','0%').replace('70%','100%'));
 assert.deepEqual(complete.rows.slice(0,3).map(r=>r.loss),[0,0,1]);
 assert.equal(complete.brier,1/3);
 const reversed=forecast(diary.split('\n').reverse().join('\n'));
 assert.equal(caption(reversed),caption(series));
 assert.equal(series.mixedLead,false);
 assert.match(render(forecast(diary.replace('2027-03-01','2027-02-28')),680),/Lead times differ/);
});
test('review dates, voids and unresolved targets stand apart from scored errors',()=>{
 const body='yes: Open for service\nas-of: 2028-02-29\nforecast 2028-02-01 99.99% for 2028-02-29';
 const due=forecast(body);
 assert.equal(due.brier,null);
 assert.equal(due.rows[0].status,'due');
 assert.match(caption(due),/No score yet/);
 const voided=forecast(body+'\nresult 2028-02-29 void on 2028-02-29 | Missing <log>');
 assert.equal(voided.scored,0);
 assert.equal(voided.brier,null);
 assert.match(render(voided,260),/Void.*Missing &lt;log&gt;/);
 const hit=forecast(body.replace('99.99','100')+'\nresult 2028-02-29 yes on 2028-02-29 | Open');
 assert.equal(hit.brier,0);
 assert.match(caption(hit),/Brier score 0 /);
 const near=forecast(body+'\nresult 2028-02-29 yes on 2028-02-29 | Open');
 assert.equal(near.brier,.00000001);
 assert.doesNotMatch(caption(near),/Brier score 0 /);
});
test('append operations preserve original predictions and evidence and advance only the review date',()=>{
 const raw='// retain this comment\r\n'+diary.replaceAll('\n','\r\n')+'\r\n';
 const observed=appendResult(raw,{target:'2027-03-27',status:'yes',recorded:'2027-03-30',evidence:'518 rides'});
 assert.equal(observed,raw+'result 2027-03-27 yes on 2027-03-30 | 518 rides');
 assert.equal(forecast(observed).brier,.19375);
 const next=appendForecast(observed,{made:'2027-04-05',target:'2027-04-10',percent:0});
 assert.equal(next,observed.replace('as-of: 2027-03-30','as-of: 2027-04-05')+'\r\nforecast 2027-04-05 0% for 2027-04-10');
 assert.equal(forecast(next).rows.at(-2).status,'overdue');
 assert.match(reviewRecord(raw,next),/retained/);
 for(const change of ['80%','signed','524 rides','2027-03-15']){
  const edit=change==='80%'?'90%':change==='2027-03-15'?'2027-03-16':'redacted';
  assert.match(reviewRecord(raw,next.replace(change,edit)),/Check the history/);
 }
 assert.throws(()=>appendResult(raw,{target:'2027-03-27',status:'yes',recorded:'2027-03-30',evidence:'ok\npalette: ocean'}),/single line/);
 assert.throws(()=>appendResult(raw,{target:'2027-03-27',status:'no',recorded:'2027-03-30',evidence:'  '}),/evidence/);
 assert.throws(()=>appendResult(raw,{target:'2027-03-27',status:'no',recorded:'2027-03-29 | extra',evidence:'Log'}),/entry date/);
 assert.throws(()=>appendForecast(raw,{made:'2027-03-29',target:'2027-04-03',percent:55}),/original forecast/);
});
test('forecast records reject impossible, duplicated or ambiguous dates and invalid probabilities',()=>{
 for(const body of [
  diary.replace(/^as-of:.*$/m,''),diary.replace(/^yes:.*$/m,''),diary+'\nyes: Another rule',diary+'\nas-of: 2027-03-30',
  diary.replace('2027-03-01','2027-02-29'),diary.replace('2027-03-01','2027-03-06'),
  diary.replace('2027-03-30','2027-03-28'),diary.replace('on 2027-03-08','on 2027-03-05'),
  diary.replace('on 2027-03-08','on 2027-04-08'),diary.replace('result 2027-03-06','result 2027-03-05'),
  diary+'\nresult 2027-03-06 no on 2027-03-08 | contradictory',diary.replace('yes on','maybe on'),
  diary.replace(' | 524 rides',''),...['-1%','100.01%','1.111%','0.3','80'].map(p=>diary.replace('80%',p))
 ])assert.throws(()=>forecast(body));
});
test('32 forecasts can all be resolved before starting a new record',()=>{
 const days=Array.from({length:32},(_,i)=>new Date(Date.UTC(2027,2,i+1)).toISOString().slice(0,10));
 const body='as-of: 2027-04-02\nyes: Open\n'+days.map(target=>
  'forecast 2027-02-28 50% for '+target+'\nresult '+target+' no on '+target+' | Shut').join('\n');
 assert.equal(forecast(body).scored,32);
 assert.throws(()=>forecast(body+'\nforecast 2027-03-02 40% for 2027-04-02'),/32 forecasts/);
});
test('evidence keeps dissent, missing attribution and user text as inert text',()=>{
 const m=model('evidence','title: Enough room?\n+ <script>input</script> | "note"\n- Unknown\n? Sample size');
 const svg=render(m,390);
 assert.match(svg,/&lt;script&gt;/);
 assert.doesNotMatch(svg,/<script>/);
 assert.match(svg,/Source unrecorded/);
 assert.equal(m.rows[1].kind,'-');
 assert.throws(()=>model('evidence','title: A\n+ single | double | source'),/source/);
});
test('unknown fences and unsafe overrides fail before a copy is produced',()=>{
 const loop=markdown(fences[0],examples[fences[0]]);
 assert.throws(()=>readSource(fences[1],loop),/matching/);
 assert.throws(()=>readSource(fences[0],loop+'\nPrivate notes'),/one diagram/);
 assert.throws(()=>readSource(fences[0],loop+'\n'+loop),/one diagram/);
 assert.throws(()=>markdown('volvelle-loop\ninvalid','A -> B\nB -> A'),/supported/);
 assert.throws(()=>model('scenarios','A = 1\nB = 2\naccent: url(x)'),/hex/);
 assert.throws(()=>model('network','// volvelle.body-font: a"b\nA\nB <- A'),/font/);
 assert.throws(()=>model('network','title: X\n'.repeat(1500)),/characters/);
});
