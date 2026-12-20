import test from 'node:test';
import assert from 'node:assert/strict';
import {scanFences} from '../../assets/figure-fence.js';
import {fences,names,parse,render,markdown,caption,readSource} from './index.js';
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
