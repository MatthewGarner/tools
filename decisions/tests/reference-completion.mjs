import {test} from 'node:test';
import assert from 'node:assert/strict';
import {calculateNotes,calculationsIn,describeLinks,linkTargets,previewReference,trialMarkdown} from '../../dev/volvelle-package/calculate.js';

const metric=body=>'~~~volvelle-metrics\n'+body+'\n~~~';
const decision=body=>'~~~volvelle-decision\n'+body+'\n~~~';
const plan=['title: Opening hours','plan: Book | Call | Hire | Train','plan: Rotate | Ask | Agree | Review',
 '// Busy (p=30%): 2000.00','Weekend?','  Book: -500','    Demand',
 '      Busy (p=30%): 2000.00  ','      Quiet (p=rest): 100','  Rotate: 250'].join('\n');
const choices={Plan:'\uFEFFPrivate brief.\r\n  '+decision(plan).replaceAll('\n','\r\n  ')+'\r\nEnd.',
 'Team/Survey':metric('id: share\nBusy = .60')+'\n'+metric('id: intake\nGross = 800 £')};
const first={note:'Plan',block:0,literal:1,mode:'live',expectedSource:plan,replacement:'Team/Survey#share'};

test('a first link previews the fixed decision without accepting an unfinished block in a reader',()=>{
 const [f]=describeLinks(choices);
 assert.equal(f.needsLink,true);
 assert.equal(calculateNotes(choices).verified,false);
 assert.equal(f.literals.length,5);
 assert.equal(f.literals[1].probability,true);
 assert.equal(f.literals[2].probability,false);
 assert.equal(f.literals[1].line,f.literals[2].line);
 assert.equal(f.literals[1].saved,.3);
 assert.equal(f.literals[2].unit,'£');
 assert.doesNotMatch(JSON.stringify(f),/Private brief|\/\/ Busy/);
 const draft=previewReference(choices,first);
 assert.equal(draft.noteLine,f.literals[1].line);
 assert.equal(draft.markdown,choices.Plan.replace('      Busy (p=30%)','      Busy (p=30% live [[Team/Survey#share]])'));
 assert.equal(draft.before,'      Busy (p=30%): 2000.00  ');
 assert.equal(draft.after,'      Busy (p=30% live [[Team/Survey#share]]): 2000.00  ');
 const [{before,after}]=draft.impact;
 assert.equal(before.choice,'Rotate');
 assert.equal(after.choice,'Book');
 assert.equal(before.value,250);
 assert.equal(after.value,740);
 assert.equal(before.options[0].value,170);
 assert.deepEqual(after.plan,['Call','Hire','Train']);
 assert.equal(calculateNotes({...choices,Plan:draft.markdown}).verified,true);
 const pin=previewReference(choices,{...first,mode:'pinned'});
 assert.deepEqual(pin.impact[0].after,before);
 assert.match(pin.after,/30% pinned/);
});

test('adding links either way round on one line preserves both fallback spellings and original whitespace',()=>{
 for(const payoffFirst of [true,false]){
  const start=payoffFirst?{...first,literal:2,replacement:'Team/Survey#intake'}:first;
  const {markdown}=previewReference(choices,start);
  const notes={...choices,Plan:markdown};
  assert.throws(()=>previewReference(notes,start),/moved or changed/);
  const expectedSource=calculationsIn(markdown)[0].source;
  const second=previewReference(notes,{...first,expectedSource,
   replacement:payoffFirst?'Team/Survey#share':'Team/Survey#intake'});
  assert.equal(second.after,'      Busy (p=30% live [[Team/Survey#share]]): 2000.00 live [[Team/Survey#intake]]  ');
  assert.equal(second.impact[0].after.choice,'Rotate');
  assert.equal(second.impact[0].after.options[0].value,20);
  const [completed]=describeLinks({...choices,Plan:second.markdown});
  assert.equal(completed.literals.length,3);
  assert.deepEqual(completed.inputs.map(r=>[r.saved,r.latest]),[[.3,.6],[2000,800]]);
 }
});

test('no link is offered for a formula, remainder, derived value, already linked field or unsupported token',()=>{
 const [f,m]=describeLinks({'':decision(plan.replace('rest','70%').replace('2000.00','£2000').replace(' 2000.00  ',' 2k  '))+
  '\n'+metric('id: total\nTotal = A + B\nA = 3\nB = 4 pinned [[#gone]]')});
 assert.equal(f.literals.some(x=>x.probability),false);
 assert.equal(f.literals.some(x=>x.saved===2000),false);
 assert.deepEqual(m.literals.map(x=>x.name),['A']);
 assert.equal(describeLinks({'':decision(plan.replace('p=rest','p=30%'))})[0].literals.length,0);
});

test('a measured row retains its unit, decimal, indentation and comment while its dependants are reviewed',()=>{
 const expectedSource='id: budget\n// Team\nTotal = Days * Daily\nDays = 2 days\n  Daily  =  10.00  £/days   ';
 const notes={Budget:metric(expectedSource),
  Market:metric('id: price\nPrice = 12.5 £/days'),
  Choice:decision('Weekend?\n  Offer: 20 live [[Budget#budget]]\n  Wait: 22'),
  Fixed:metric('id: fixed\nAmount = 17 £ pinned [[Budget#budget]]')};
 const change={note:'Budget',block:0,literal:1,mode:'live',expectedSource,replacement:'Market#price'};
 const draft=previewReference(notes,change);
 assert.equal(draft.markdown,notes.Budget.replace('£/days','£/days live [[Market#price]]'));
 assert.deepEqual(draft.impact.map(i=>[i.mode,i.after.value]),[['source',25],['live',25],['pinned',17]]);
 assert.equal(draft.impact[1].before.choice,'Wait');
 assert.equal(draft.impact[1].after.choice,'Offer');
 const pinned=previewReference(notes,{...change,mode:'pinned'});
 for(const effect of pinned.impact)assert.deepEqual(effect.before,effect.after);
});

test('the picker and agent both exclude cycles through live and pinned edges, including indirect paths',()=>{
 const expectedSource='id: root\nBase = .20';
 const notes={'':[
  metric(expectedSource),metric('id: first\nOne = .2 pinned [[#root]]'),
  metric('id: second\nTwo = .2 live [[#first]]'),metric('id: good\nValid = .4'),
  metric('id: duplicate\nOne = 2'),metric('id: duplicate\nTwo = 3'),
  metric('id: missing\nUnverified = 1 live [[#unknown]]'),metric('id: bad\nBad = 1 person')
 ].join('\n')};
 const figures=describeLinks(notes),f=figures[0];
 assert.deepEqual(linkTargets(figures,f,f.literals[0]).map(t=>t.id),['good']);
 for(const mode of ['live','pinned']){
  const change={expectedSource,block:0,literal:0,mode};
  for(const replacement of ['#root','#first','#second','#duplicate','#missing','#bad','#absent','../secret#good','#good]]\nmore']){
   assert.throws(()=>previewReference(notes,{...change,replacement}),/verified metric/);
  }
  assert.match(previewReference(notes,{...change,replacement:'#good'}).after,/ \[\[#good\]\]$/);
 }
});

test('replacing a pin obeys the same cycle guard as creating one',()=>{
 const expectedSource='id: base\nDaily = 2 pinned [[#hours]]';
 const text=[expectedSource,'id: hours\nTime = 3','id: plan\nNeeded = 2 live [[#base]]'].map(metric).join('\n');
 assert.throws(()=>previewReference({'':text},{block:0,input:0,expectedSource,replacement:'#plan'}),/Circular/);
});

test('no implicit mode or source, no incompatible probability and no invalid downstream calculation',()=>{
 for(const patch of [{mode:undefined},{mode:'yes'},{input:0},{literal:7},{literal:-1},{expectedSource:null},
  {replacement:'Team/Survey#intake'},{replacement:'#share'},{note:'Absent'}])
  assert.throws(()=>previewReference(choices,{...first,...patch}));
 const ratios={...choices,High:metric('id: share\nAmount = 1.1'),Low:metric('id: share\nAmount = -.2')};
 for(const mode of ['live','pinned'])for(const note of ['High','Low'])
  assert.throws(()=>previewReference(ratios,{...first,mode,replacement:note+'#share'}),/0 to 1/);
 const expectedSource='id: share\nAmount = .3';
 const request={...first,note:'Rate',literal:0,expectedSource,replacement:'High#share'};
 const downstream={...ratios,Rate:metric(expectedSource),Plan:decision(plan.replaceAll('30%','30% live [[Rate#share]]'))};
 assert.throws(()=>previewReference(downstream,request),/probability/);
 assert.equal(previewReference(downstream,{...request,mode:'pinned'}).impact[1].after.choice,'Rotate');
 const split={...downstream,Zero:metric('id: zero\nZero = 0'),Unit:metric('Output = People / Share\nPeople = 2\nShare = 1 live [[Rate#share]]')};
 assert.throws(()=>previewReference(split,{...request,replacement:'Zero#zero'}),/divide by zero/);
});

test('an agent can chain a guarded trial and a link against a disposable copy',()=>{
 const expectedSource='id: share\nBusy = .60';
 const trial=trialMarkdown(choices,{note:'Team/Survey',id:'share',row:'Busy',value:.2,expectedSource});
 const proposal={...choices,[trial.note]:trial.markdown};
 const review=previewReference(proposal,first);
 assert.equal(review.impact[0].after.choice,'Rotate');
 assert.equal(previewReference(choices,first).impact[0].after.choice,'Book');
 assert.equal(describeLinks(choices)[0].needsLink,true);
});
