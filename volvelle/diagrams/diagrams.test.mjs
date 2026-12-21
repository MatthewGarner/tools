import test from 'node:test';
import assert from 'node:assert/strict';
import {scanFences} from '../../assets/figure-fence.js';
import {fences,names,parse,render,markdown,caption,readSource,appendForecast,appendResult,setChance} from './index.js';
import {reviewRecord} from './forecast-controls.js';
import {examples,prompts} from './examples.js';

const model=(name,source)=>parse('volvelle-'+name,source);
test('every diagram uses author-selected faces, with values distinct from names that contain digits',()=>{
 const settings='// volvelle.display-font: Head\n// volvelle.body-font: Label\n// volvelle.number-font: Value\n';
 for(const [fence,example] of Object.entries(examples))for(const width of [280,960]){
  const m=parse(fence,settings+example);
  const svg=render(m,width);
  const glyphs=[...svg.matchAll(/<text [^>]*font-family="'([^']+)'[^>]*>([^<]*)<\/text>/g)];
  assert.equal(glyphs.length,svg.split('<text ').length-1,fence);
  assert.ok(glyphs.every(([,name])=>['Head','Label','Value'].includes(name)),fence);
  for(const [,name,value] of glyphs){
   if(/^[−+]?[\d,.]+%?$/.test(value))assert.equal(name,'Value',fence+' '+value);
  }
 }
 const m=model('fermi',settings+'title: Route 12\nTotal = Zone 2 * Trips\nZone 2 = 5 .. 8\nTrips = 2');
 const measured=[];
 const svg=render(m,840,'dark',(value,font)=>{measured.push([value,font]);return value.length*7});
 for(const [value,face] of [['Route 12','Head'],['Zone 2','Label'],['10 – 16','Value']]){
  assert.ok(measured.some(([s,f])=>s===value&&f.includes(face)),value+' measured');
  assert.ok(svg.split('<text ').some(fragment=>fragment.includes('>'+value+'</text>')&&fragment.includes("font-family=\"'"+face+"'")),value+' drawn');
 }
});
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
const route=examples['volvelle-boundary'];
const decision=body=>model('boundary',body);
test('a probability change can select either route or their exact break-even point',()=>{
 const m=decision(route);
 assert.equal(m.unit,'rides');
 assert.deepEqual(m.rows.map(row=>row.expected),[151,140]);
 assert.deepEqual(m.winners,['West']);
 assert.deepEqual(m.intervals.map(i=>[i.from.fraction,i.to.fraction,i.includeFrom,i.includeTo,i.winners]),
  [['0/1','4/7',true,false,['East']],['4/7','1/1',false,true,['West']]]);
 assert.deepEqual(m.switches.map(t=>t.fraction),['4/7']);
 assert.match(caption(m),/At 65% for Busy.*West.*expected 151.*Below 4\/7.*East.*Tie.*Above 4\/7.*West/);
 assert.deepEqual(decision(setChance(route,'57.14%')).winners,['East']);
 const tie=decision(setChance(route,'4/7'));
 assert.deepEqual(tie.winners,['West','East']);
 assert.deepEqual(tie.rows.map(row=>row.expected),[140,140]);
 assert.doesNotThrow(()=>JSON.stringify(m));
});
test('only changes to a best option count, with coincident winners and isolated ties',()=>{
 const data='max: rides\nchance: Busy 50% | Quiet\n';
 const m=decision(data+'A = 0 | 2\nB = 2 | 0\nC = 1\nAlso A = 0 | 2\nD = .25\nE = 0 | 0.9');
 assert.deepEqual(m.switches.map(t=>t.fraction),['1/2']);
 assert.deepEqual(m.winners,['A','B','C','Also A']);
 assert.deepEqual(m.intervals.map(i=>i.winners),[['A','Also A'],['B']]);
 const full=decision(data+'A = 140\nB = 140 | 140');
 assert.equal(full.switches.length,0);
 assert.deepEqual(full.intervals[0].winners,['A','B']);
 assert.match(render(full,260),/Every chance/);
 const plain=decision(data+'Low = -4 | 2\nHigh = 9\nLower = 0 | 1');
 assert.equal(plain.switches.length,0);
 assert.deepEqual(plain.intervals[0].winners,['High']);
});
test('minimising a signed cost includes ties at zero and one, keeping single-option interiors open',()=>{
 const body='min: cost (£)\nchance: Snow 0% | Clear\nA = -3 | -2\nB = -3 | 4\nC = -1 | -2';
 const m=decision(body);
 assert.deepEqual(m.winners,['A','C']);
 assert.deepEqual(m.switches.map(t=>t.fraction),['0/1','1/1']);
 assert.deepEqual(m.intervals.map(r=>[r.includeFrom,r.includeTo,r.winners]),[[false,false,['A']]]);
 assert.deepEqual(decision(setChance(body,'100%')).winners,['A','B']);
 assert.equal(decision(setChance(body,'25%')).rows[0].expected,-2.25);
 assert.match(caption(m),/At 0%.*0% < p < 100%.*At 100%/);
});
test('tiny winning intervals survive even when the two coordinates round to the same pixel',()=>{
 const body='max: output\nchance: High 50% | Low\nA = 0 | 200000000000000\nB = 100000000000000\nC = 200000000000000 | -0.000000001';
 const m=decision(body);
 assert.equal(m.switches.length,2);
 assert.equal(m.switches[0].chance,m.switches[1].chance);
 assert.notEqual(m.switches[0].fraction,m.switches[1].fraction);
 assert.deepEqual(m.intervals.map(i=>i.winners),[['A'],['B'],['C']]);
 assert.deepEqual(decision(setChance(body,m.switches[1].fraction)).winners,['B','C']);
 assert.match(render(m,260),/Nearby switches/);
});
test('editing the probability preserves authored whitespace, comments, branding and outcome values',()=>{
 const source='// Busy 65%\r\npalette: plum\r\nmax: rides\r\n  chance: Busy day  65%  |  Quiet day  \r\nWest = 200 | 60\r\nEast = 140';
 const changed=setChance(source,'4/7');
 assert.equal(changed,source.replace('day  65%','day  4/7'));
 assert.equal(readSource('volvelle-boundary',markdown('volvelle-boundary',changed)),changed.replaceAll('\r\n','\n'));
 for(const token of ['101%','-5%','1.1','7/6','1/0','0% \npalette: ocean',undefined])
  assert.throws(()=>setChance(source,token));
});
test('the exact switch remains a valid input even at the largest difference in slopes',()=>{
 const source='max: output\nchance: High 0% | Low\nA = 999999999999999 | .000000001\nB = -999999999999999 | .000000002';
 const [cut]=decision(source).switches;
 assert.equal(cut.fraction,'1/1999999999999998000000001');
 assert.deepEqual(decision(setChance(source,cut.fraction)).winners,['A','B']);
 assert.doesNotMatch(cut.label,/≈0%/);
});
test('boundaries require distinct options and events, one goal, and two comparable outcomes or a constant',()=>{
 for(const body of [route.replace('max: rides',''),route+'\nmin: cost',route.replace('Busy','Quiet'),
  route.replace(' | Quiet',''),route.replace('East','west'),route.replace('200 | 60','200 | 60 | 0'),
  route.replace('200','£200'),route.replace('200','1.0000000001'),route.replace('East = 140 | 140',''),
  route+'\nA = 23\nB = 42\nC = 50\nD = 32\nE = 6',route+'\nchance: Storm 20% | Clear'])assert.throws(()=>decision(body));
 assert.doesNotMatch(render(decision(route.replace('West','<script>'))),/<script>/);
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

test('waterfall keeps decimal additions exact through negative balances, crossings and zero steps',()=>{
 const fill=text=>model('waterfall','unit: £k\n'+text);
 const m=fill('Plan = 0.1\nExtra = +0.2\nFees = -0.3\nLate = 0\nOther = -1.21\nNew = total');
 assert.equal(m.total,-1.21);
 assert.deepEqual(m.rows.map(r=>r.balance),['0.1','0.3','0','0','−1.21','−1.21']);
 assert.match(caption(m),/Extra · \+0.2, balance 0.3/);
 assert.throws(()=>fill('Plan = 1\nLate = 2\nNew = total'),/sign/);
 assert.throws(()=>fill('Plan = 1\nLate = -2\nNew = 3'),/total/);
 assert.throws(()=>fill('Plan = 1\nLate = -0.0000001\nNew = total'),/six/);
 assert.throws(()=>fill('Plan = 1000000000000000\nLate = +0.000001\nNew = total'),/balances/);
 assert.doesNotMatch(render(fill('Plan = 0\nLate = 0\nNow = total'),260),/NaN|Infinity/);
});
