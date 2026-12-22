import {test} from 'node:test';
import assert from 'node:assert/strict';
import {blocks} from '../../assets/figure-fence.js';
import {parse as parseTree} from '../../tree/parse.js';
import {noteFigure} from '../../assets/source-clean.js';
import {decisionBoundary} from '../../volvelle/decision-boundary.js';
import {evaluate} from '../../tree/engine.js';
import {calculationsIn,resolveCalculations,standaloneDecision} from '../../volvelle/metric-decision.js';

const tree=(body,head='volvelle tree')=>'```'+head+'\n'+body+'\n```';
const options='Choose\n  Hire: 4\n  Wait: 6';
const kinds=text=>[blocks(text).map(b=>b.tool).join(),calculationsIn(text).map(b=>b.tool).join()];

test('one block name serves both readers and each tree has exactly one',()=>{
 for(const body of [options,'currency: £\n'+options,'Choose\n  Hire: 2-5\n  Wait: 6','Choose\n  Max: 500\n  Min: 200',
  '// was [[Demand#busy]]\n'+options,'Choose\n  See [[Rota]]: 4\n  Wait: 6'])
  assert.deepEqual(kinds(tree(body)),['tree',''],body);
 for(const body of ['min: hours\n'+options,'max: £\n'+options,'plan: Hire | A | B | C\n'+options,'test: 80% | 80% | 1\n'+options,
  'Choose\n  Hire: 4 live [[#cost]]\n  Wait: 6','Choose\n  Hire: 4 live [[Demand]]\n  Wait: 6'])
  for(const head of ['volvelle tree','volvelle-tree','volvelle tree id=cover'])
   assert.deepEqual(kinds(tree(body,head)),['','decision'],body);
 const indented=tree('min: hours\n'+options).split('\n').map(l=>'  '+l).join('\r\n');
 assert.deepEqual(kinds(indented),['','decision']);
});

test('a fixed copy that maximises money opens in Decision tree, another goal stays linked',()=>{
 const copy=goal=>standaloneDecision(resolveCalculations(new Map([['',calculationsIn(tree(goal+'\n'+options))]]))[0]);
 assert.deepEqual(kinds(copy('max: £')),['tree','']);
 assert.match(copy('max: £'),/^currency: £$/m);
 for(const goal of ['min: £','min: hours','max: people'])assert.deepEqual(kinds(copy(goal)),['','decision']);
});

test('a range counts as its average beside a goal and a link, the same as in the picture',()=>{
 const note=tree('min: hours\nChoose\n  Hire: 2-5\n  Agency\n    Cover\n      Quick (p=0.3-0.5): 1\n      Slow (p=rest): 9 live [[#slow]]\n  Wait: 6')+'\n\n```volvelle-metrics\nid: slow\nSlow = 8 hours\n```';
 const [entry]=resolveCalculations(new Map([['',calculationsIn(note)]]));
 assert.equal(entry.error,undefined);
 const model=parseTree(entry.resolved),results=evaluate(model);
 assert.deepEqual(entry.now.options.map(o=>o.value),model.root.children.map(c=>results.stats.get(c).mean));
 assert.equal(entry.now.choice,'Hire');
 assert.match(standaloneDecision(entry),/Hire: 2-5\n/);
 assert.equal(decisionBoundary(entry),null);
});

test('the retired name and a paste into Decision tree say what to do',async()=>{
 assert.throws(()=>calculationsIn(tree(options,'volvelle-decision')),/Change “volvelle-decision” to “volvelle tree”/);
 // A decision that needs its note arrives whole. Another tool says where it goes.
 for(const note of [tree('min: hours\n'+options),'Before.\n\n'+tree(options)+'\n\n```volvelle-metrics\nid: a\nA = 1\n```\nAfter.']){
  assert.equal((await noteFigure(note,'tree')).source,note);
 }
 await assert.rejects(noteFigure(tree('min: hours\n'+options),'why'),/Open it in Decision tree/);
 assert.equal((await noteFigure(tree(options),'tree')).source,options);
});

test('Decision tree reads a goal and never draws it as an option',()=>{
 for(const [goal,unit] of [['min: hours','hours'],['max: people','people'],['min: £','£']]){
  const model=parseTree(goal+'\n'+options);
  assert.deepEqual([model.root.label,model.currency,model.warnings],['Choose',unit,[]],goal);
 }
 const money=parseTree('max: $\n'+options);
 assert.deepEqual([money.currency,money.root.label,money.warnings],['$','Choose',[]]);
 // These are ordinary labels.
 assert.equal(parseTree('Choose\n  Max: 500\n  Min: 200').root.children[0].label,'Max');
 assert.equal(parseTree('max: 500\nmin: 200').root.children.length,2);
});
