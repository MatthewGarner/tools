import {test} from 'node:test';
import assert from 'node:assert/strict';
import {blocks} from '../../assets/figure-fence.js';
import {parse as parseTree} from '../../tree/parse.js';
import {noteFigure} from '../../assets/source-clean.js';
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

test('ranges, the retired name and a paste into Decision tree all say what to do',async()=>{
 const [entry]=resolveCalculations(new Map([['',calculationsIn(tree('min: hours\nChoose\n  Hire: 2-5\n  Wait: 6'))]]));
 assert.match(entry.error,/remove the goal/);
 assert.throws(()=>calculationsIn(tree(options,'volvelle-decision')),/Change “volvelle-decision” to “volvelle tree”/);
 await assert.rejects(noteFigure(tree('min: hours\n'+options),'tree'),/Open it in Linked decisions/);
 assert.equal((await noteFigure(tree(options),'tree')).source,options);
});

test('Decision tree never draws a goal as an option',()=>{
 for(const goal of ['min: hours','max: people','min: £']){
  const model=parseTree(goal+'\n'+options);
  assert.equal(model.root.label,'Choose',goal);
  assert.deepEqual(model.warnings,['line 1: this page picks the highest expected value. Use Linked decisions for “'+goal+'”.']);
 }
 const money=parseTree('max: $\n'+options);
 assert.deepEqual([money.currency,money.root.label,money.warnings],['$','Choose',[]]);
 // These are ordinary labels.
 assert.equal(parseTree('Choose\n  Max: 500\n  Min: 200').root.children[0].label,'Max');
 assert.equal(parseTree('max: 500\nmin: 200').root.children.length,2);
});
