import test from 'node:test';
import assert from 'node:assert/strict';
import {markdownBlock} from '../../assets/markdown-block.js';
import {calculationsIn,resolveCalculations} from '../../volvelle/metric-decision.js';
import {structureModel} from '../structure-model.js';

const tree=s=>markdownBlock('volvelle-decision',s);
const metric=s=>markdownBlock('volvelle-metrics',s);
const initial=[
 'Weekend notes',
 tree('title: How should we cover the weekend?\nChoose\n  Contract: 30\n  Wait: 10 live [[#pay]]'),
 metric('id: pay\nRate = 20 £'),
 'Keep this paragraph.'
].join('\n\n');

function read(text,extra={}){
 const notes=new Map(Object.entries({Draft:text,...extra}));
 const entries=resolveCalculations(new Map([...notes].map(([path,raw])=>[path,calculationsIn(raw)])));
 const entry=entries.find(e=>e.tool==='decision');
 assert.ifError(entry.error);
 const model=structureModel({entry,entries,notes,path:'Draft'});
 return {entry,...model};
}

const split={action:'edit',index:0,option:'Contract',grow:'chance',parent:'2',a:'Available',b:'Busy',
 otherValue:'-10',assumption:'Cover confirmed',splitChance:'60'};
const decide={action:'edit',index:0,option:'Contract',grow:'decision',parent:'4',a:'Carry on',b:'Call agency',otherValue:'15'};

test('a fixed amount becomes two outcomes and a conditional choice after observing one',()=>{
 const expanded=read(initial).preview(split);
 assert.equal(expanded.now.choice,'Wait');
 assert.equal(expanded.now.options[0].value,14);
 assert.match(expanded.markdown,/Contract\n    Available \(p=60% live \[\[#cover-confirmed\]\]\): 30\n    Busy \(p=rest\): -10/);
 const again=read(expanded.markdown).preview(decide);
 assert.equal(again.now.choice,'Contract');
 assert.equal(again.now.value,24);
 assert.match(again.markdown,/Busy \(p=rest\)\n      Carry on: -10\n      Call agency: 15/);
 assert.deepEqual(again.follow,['Call agency']);
 const nested=read(again.markdown);
 const revised=nested.preview({action:'edit',option:'Contract',index:0,chance:'45',name_6:'Call friend',amount_6:'10'});
 assert.equal(revised.now.choice,'Wait');
 assert.match(revised.markdown,/Available \(p=60% live/);
 assert.match(revised.markdown,/Chance = 0.45/);
 assert.match(revised.markdown,/Call friend: 10/);
 assert.ok(revised.markdown.endsWith('Keep this paragraph.'));
});

test('changing two chance branches can share one live observation without duplicate entry',()=>{
 const a=read(initial).preview(split);
 const model=read(a.markdown);
 assert.deepEqual(model.chances().map(c=>c.reference),['#cover-confirmed']);
 const b=model.preview({...split,index:1,option:'Wait',parent:'5',source:'#cover-confirmed',a:'Ready',b:'Late',otherValue:'1'});
 assert.match(b.markdown,/Wait\n    Ready \(p=0.6 live \[\[#cover-confirmed\]\]\): 10 live \[\[#pay\]\]\n    Late \(p=rest\): 1/);
 assert.equal((b.markdown.match(/id: cover-confirmed/g)||[]).length,1);
 const linked=read(b.markdown.replace('Chance = 0.6','Chance = 0.8'));
 assert.equal(linked.options[0].fields.chance.readOnly,true);
 assert.equal(linked.options[1].fields.chance.readOnly,true);
 assert.deepEqual(linked.entry.refs.filter(r=>r.prob).map(r=>r.current),[.8,.8]);
 assert.deepEqual(linked.entry.refs.filter(r=>r.prob).map(r=>r.saved),[.6,.6]);
 assert.throws(()=>linked.preview({...split,grow:'',chance:'90'}),/source/);
});

test('use a remote calculated probability and leave the original payoff pinned',()=>{
 const text=initial.replace('10 live','10 pinned');
 const other={Survey:metric('id: observed\nShare = Yes / Total\nYes = 2 people\nTotal = 5 people')};
 const model=read(text,other);
 const result=model.preview({...split,source:'Survey#observed',index:1,option:'Wait',parent:3});
 assert.match(result.markdown,/Available \(p=0.4 live \[\[Survey#observed\]\]\): 10 pinned \[\[#pay\]\]/);
 assert.equal(read(result.markdown,other).entry.refs[1].current,10);
 assert.throws(()=>model.preview({...split,source:'Survey#missing'}),/valid chance/);
 assert.throws(()=>model.preview({...split,source:'#pay'}),/valid chance/);
});

test('minimise hours and account for a one-off setup before the later choice',()=>{
 const text=initial.replace('Choose','min: hours\nChoose').replace('Rate = 20 £','Rate = 20 hours');
 const a=read(text).preview({...split,parent:3,otherValue:'60'});
 const b=read(a.markdown.replace('  Contract\n','  Contract: 3\n'));
 const c=b.preview({...decide,parent:5,otherValue:'5'});
 assert.equal(c.now.choice,'Wait');
 assert.deepEqual(c.follow,['Call agency']);
 assert.equal(c.now.options[0].value,23);
 assert.equal(c.now.options[1].value,20);
 assert.match(c.markdown,/Contract: 3\n    Available/);
 assert.equal(read(c.markdown).entry.min,true);
});

test('rename a branch, shift its preceding metric and grow in one edit without changing line endings',()=>{
 const text='Personal note\r\n'+metric('id: pay\nRate = 20 £').replaceAll('\n','\r\n')+'\r\n  '+
  tree('Choice\n  Hire: 7 live [[#pay]]\n  // Historical\n  Wait: 8').replaceAll('\n','\r\n  ')+'\r\nEnd';
 const result=read(text).preview({...split,option:'Hire crew',parent:1,fixed:'100.50'});
 assert.match(result.markdown,/Rate = 100.5 £/);
 assert.match(result.markdown,/    Hire crew\r\n      Available \(p=60% live \[\[#cover-confirmed\]\]\): 7 live \[\[#pay\]\]\r\n      Busy \(p=rest\): -10\r\n    \/\/ Historical/);
 assert.equal(result.now.value,56.3);
 assert.ok(!result.markdown.replaceAll('\r\n','').includes('\n'));
 assert.equal(result.markdown.slice(-3),'End');
 assert.doesNotMatch(result.update,/Personal note|End/);
});

test('nested probabilities update without touching the parent or an unrelated repeated label',()=>{
 const pair=read(initial).preview(split);
 const two=read(pair.markdown).preview({...split,parent:4,assumption:'Backup ready',splitChance:'25'});
 assert.match(two.markdown,/Busy \(p=rest\)\n      Available \(p=25% live \[\[#backup-ready\]\]\): -10/);
 const edit=read(two.markdown).preview({action:'edit',index:0,option:'Contract',chance_5:'50',name_5:'Cover found',amount_5:'3.25'});
 assert.match(edit.markdown,/Cover found \(p=25% live \[\[#backup-ready\]\]\): 3.25/);
 assert.match(edit.markdown,/Available \(p=60% live \[\[#cover-confirmed\]\]\): 30/);
 assert.match(edit.markdown,/Chance = 0.5/);
 assert.match(edit.markdown,/Chance = 0.6/);
});

test('probability totals stay valid with multiple explicit outcomes and a remainder',()=>{
 const raw=tree('Choose\n  Run\n    Full (p=10%): 10\n    Some (p=30%): 5\n    Empty (p=rest): 0\n  Wait: 4 live [[#stay]]')+'\n'+metric('id: stay\nStay = 4 £');
 const m=read(raw);
 const data={action:'edit',option:'Run',index:0,chance_2:'60',chance_3:'30'};
 assert.equal(m.preview(data).now.value,7.5);
 assert.throws(()=>m.preview({...data,chance_2:'80'}),/add to 100/);
});

test('refuse malformed steps, an accidental cost and growth incompatible with a test',()=>{
 const model=read(initial);
 for(const change of [{parent:3},{grow:'unknown'},{a:'Busy'},{a:'// ignored'},{b:'x\nOther'},{splitChance:'101'},{otherValue:'2k'},{assumption:'[link]'},{option:'Trouble: 7'},{grow:'decision'}])
  assert.throws(()=>model.preview({...split,...change}),JSON.stringify(change));
 const paired=model.preview(split).markdown;
 const withTest=read(paired.replace('Choose','test: 80% | 80% | 3\nChoose'));
 assert.throws(()=>withTest.preview({...decide,parent:5}),/test/);
 const withPlan=paired.replace('Choose','plan: Contract | Enquire | Check | Review\nplan: Wait | Ask | Wait | Review\nChoose');
 const next=read(withPlan).preview({...decide,parent:6,name_6:'Agency busy'});
 assert.match(next.markdown,/Agency busy \(p=rest\)/);
 assert.deepEqual(read(next.markdown).entry.plan,['Enquire','Check','Review']);
 assert.match(next.markdown,/plan: Wait \| Ask \| Wait \| Review/);
});

test('a decision measured in hours can drop a third option and reuse its own units for an estimate',()=>{
 const text=tree('min: hours\nChoose\n  Call in: 20\n  Borrow: 10\n  Hire: 30');
 const kept=read(text).preview({action:'remove',index:2});
 assert.equal(kept.now.choice,'Borrow');
 const factor=read(kept.markdown).preview({action:'assume',literal:0,rule:'product',assumption:'Training shifts',value:'2',other:'3'});
 assert.match(factor.markdown,/Call in: 20 live \[\[#training-shifts\]\]/);
 assert.equal(factor.now.choice,'Call in');
 assert.equal(factor.now.value,6);
});

test('probabilities before the name or after the amount stay on the observation as it expands',()=>{
 const raw=tree('Choose\n  Contract\n    (p=rest) Ready: 40\n    Busy: 7 (p= 20%)\n  Wait: 4 live [[#stay]]')+'\n'+metric('id: stay\nStay = 4 £');
 const result=read(raw).preview({...decide,parent:3,name_2:'Cover found',name_3:'Help needed',win:'8',chance:'35'});
 assert.match(result.markdown,/\(p=rest\) Cover found: 40\n    Help needed \(p= 35%\)\n      Carry on: 8\n      Call agency: 15/);
 assert.deepEqual(result.follow,['Call agency']);
});
