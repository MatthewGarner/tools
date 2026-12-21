import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFigure,treeInputs} from '../figure-entry.js';
import {calculationsIn,resolveCalculations} from '../../volvelle/metric-decision.js';
import {catalog} from '../../volvelle/catalog.js';

const resolve=text=>resolveCalculations(new Map([['Decision',calculationsIn(text)]]))[0];
const copy=(source,input,values)=>readFigure({kind:'tree',source,input,values}).markdown;

test('the pilot needs a chosen case before it can become a linked decision',()=>{
 const source=catalog.tree.source;
 const fields=treeInputs(source);
 const chance=fields.findIndex(f=>f.prob);
 const price=fields.findIndex(f=>f.raw==='28k to 48k');
 assert.throws(()=>copy(source,chance),/inside the range/);
 assert.throws(()=>copy(source,chance,{[chance]:42}),/inside the range/);
 assert.throws(()=>copy(source,chance,{[chance]:39,[price]:30000}),/inside the range/);
 const values={[chance]:50,[price]:36000};
 for(const input of [chance,price]){
  const note=copy(source,input,values);
  assert.match(note,/Fixed snapshot[\s\S]*40-55% → 50%[\s\S]*28k to 48k → £36000/);
  const decision=resolve(note);
  assert.equal(decision.now.choice,'Run circles');
  assert.equal(decision.now.value,6000);
  assert.equal(decision.refs.length,1);
  assert.equal(decision.refs[0].unit,input===chance?'1':'£');
  assert.equal(decision.before.value,decision.now.value);
  const changed=resolve(input===chance?note.replace('Chance = 0.5','Chance = 0.2'):note.replace('Amount = 36000','Amount = 4000'));
  assert.equal(changed.now.choice,'Keep solo reading');
  assert.equal(changed.before.value,6000);
 }
});

test('a fixed estimate preserves precision, settings and surrounding comments',()=>{
 const choice='title: Test it\ncurrency: €\n// Same token twice\nOffer\n  Open: -1k\n    Market\n      Busy (p=0.3333333333333333): 30k\n      Quiet (p=rest): 0\n  Wait: 0';
 const note=copy(choice,1);
 assert.ok(!note.includes('Fixed snapshot'));
 const entry=resolve(note);
 assert.equal(entry.refs[0].saved,0.3333333333333333);
 assert.ok(note.includes('currency: €\n// Same token twice\nOffer\n  Open: -1k'));
 assert.equal(entry.currency,'€');
 assert.ok(note.includes('): 30k'));
 assert.ok(copy(choice,2).includes('): 30000 live [[#estimate]]'));
 assert.equal(resolve(copy('One: -2\nTwo: 0',1)).now.choice,'Two');
});

test('never convert invalid or unsupported branches silently',()=>{
 assert.throws(()=>copy('Only option: 10',0),/two options/);
 assert.throws(()=>copy('Go: 10\nGo: 20',0),/different names/);
 assert.throws(()=>copy('Go: 10\nWait: 20',4),/Choose/);
 assert.throws(()=>copy('Go: 10\nWait',0),/Check the tree/);
 assert.throws(()=>copy('Go\n  Win (p=35%): 30\n  Lose (p=65%): 0\nWait: 10',0),/Choose/);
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

test('both ranges on a single line can be revised independently without erasing the original case',()=>{
 const source=catalog.tree.source,fields=treeInputs(source);
 const input=fields.findIndex(f=>f.prob),price=fields.findIndex(f=>f.raw==='28k to 48k');
 const {markdown}=readFigure({source,kind:'tree',input,values:{[input]:50,[price]:36000},keepRanges:true});
 const entry=resolve(markdown);
 assert.equal(entry.refs.length,2);
 assert.equal(entry.now.value,6000);
 const revised=resolve(markdown.replace('Amount = 36000','Amount = 40000').replace('Chance = 0.5','Chance = 0.55'));
 assert.equal(revised.before.value,6000);
 assert.ok(revised.now.value>6000);
 assert.deepEqual(revised.refs.map(ref=>ref.current),[0.55,40000]);
 assert.match(markdown,/title: Amount .*28k to 48k/);
});
