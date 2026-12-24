import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFigure} from '../figure-entry.js';
import {treeFields,startValue,withEstimate} from '../link-estimate.js';
import {readDocument} from '../tree-document.js';
import {calculationsIn} from '../../volvelle/metric-decision.js';
import {evaluate} from '../../tree/engine.js';
import {parse} from '../../tree/parse.js';
import {catalog} from '../../volvelle/catalog.js';

const fields=source=>treeFields(parse(source),source);
const best=model=>{const r=evaluate(model);return [r.policy.get(model.root).label,r.stats.get(model.root).mean]};

test('one range becomes an estimate and every other range stays',()=>{
 const source=catalog.tree.source,all=fields(source);
 const chance=all.find(f=>f.prob),price=all.find(f=>f.raw==='28k to 48k');
 assert.throws(()=>withEstimate(source,chance,42e3),/Choose a value from 40 to 55/);
 assert.throws(()=>withEstimate(source,price),/Choose a value from/);
 const doc=readDocument(withEstimate(source,chance,50));
 assert.deepEqual(doc.model.warnings,[]);
 assert.equal(doc.entry.refs.length,1);
 assert.equal(doc.entry.refs[0].unit,'1');
 assert.match(doc.text,/28k to 48k/);
 assert.ok(doc.model.root.children.some(function ranged(n){return n.value&&n.value.lo!==n.value.hi||n.children.some(ranged)}));
 assert.match(readDocument(withEstimate(source,price,36000)).text,/title: Amount .*28k to 48k/);
});

test('a fixed estimate preserves precision, settings and surrounding comments',()=>{
 const choice='title: Test it\ncurrency: €\n// Same token twice\nOffer\n  Open: -1k\n    Market\n      Busy (p=0.3333333333333333): 30k\n      Quiet (p=rest): 0\n  Wait: 0';
 const all=fields(choice),text=withEstimate(choice,all[1]),doc=readDocument(text);
 assert.equal(doc.entry.refs[0].saved,0.3333333333333333);
 assert.ok(text.includes('currency: €\n// Same token twice\nOffer\n  Open: -1k'));
 assert.ok(text.includes('): 30k'));
 assert.deepEqual(best(doc.model),best(parse(choice)),'linking alone never moves the answer');
 assert.ok(withEstimate(choice,all[2]).includes('): 30000 live [[#estimate]]'));
 const two='One: -2\nTwo: 0';
 assert.equal(best(readDocument(withEstimate(two,fields(two)[1])).model)[0],'Two');
 const hours='min: hours\nPick\n  Train: 4\n  Drive: 3';
 assert.match(withEstimate(hours,fields(hours)[0]),/Amount = 4 hours/);
});

test('a ranged number starts from its average, so linking it keeps the recommendation',()=>{
 const wide='Launch: -150\n  Strong (p=40%): 10-1000\n  Weak (p=rest): 0\nDo nothing: 0';
 const all=fields(wide),payoff=all.find(f=>f.fixed===null);
 // 10 to 1,000 is log-normal around 100 with sigma ln(100)/3.28971, so its average is 100 exp(sigma²/2)
 assert.ok(Math.abs(startValue(payoff)-100*Math.exp((Math.log(100)/3.28971)**2/2))<.05,String(startValue(payoff)));
 assert.equal(best(parse(wide))[0],'Do nothing');
 assert.equal(best(readDocument(withEstimate(wide,payoff,startValue(payoff))).model)[0],'Do nothing');
 assert.equal(best(readDocument(withEstimate(wide,payoff,505)).model)[0],'Launch','the middle would change it');
 const chance=fields('Go\n  Win (p=0-10%): 100\n  Lose (p=rest): 0\nWait: 1').find(f=>f.prob);
 assert.ok(startValue(chance)>5&&startValue(chance)<5.2,'a chance held at 0% averages just above its middle');
 assert.equal(startValue(all[0]),-150);
});

test('never convert invalid or unsupported branches silently',()=>{
 assert.throws(()=>fields('Only option: 10'),/two options/);
 assert.throws(()=>withEstimate('Go: 10\nGo: 20',fields('Go: 10\nGo: 20')[0]),/different names/);
 assert.throws(()=>fields('Go: 10\nWait'),/Check the tree/);
 assert.equal(fields('Go\n  Win (p=35%): 30\n  Lose (p=65%): 0\nWait: 10')[0].linkable,false);
});

test('map wording cannot turn into an embed, a block or a link to a private note',()=>{
 const data={kind:'map',title:'Assumptions',items:['![[Survey]]','<img src=a>','[x](image)','```volvelle-metrics']};
 const transfer=readFigure(data);
 assert.deepEqual(transfer.items,data.items);
 assert.equal(calculationsIn(transfer.context).length,0);
 assert.ok(!transfer.context.includes('[[')&&!transfer.context.includes('<img')&&!transfer.context.includes('[x]'));
 for(const items of [[],['Two\nlines'],[null],[''],['\0']])
  assert.throws(()=>readFigure({...data,items}));
 assert.throws(()=>readFigure({...data,title:'A'.repeat(270000)}));
});
