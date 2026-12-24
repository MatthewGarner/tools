import {test} from 'node:test';
import assert from 'node:assert/strict';
import {decision,control,findings,move,working,styled} from './tree-model.js';
import {probabilityMean,rangeMean} from '../../tree/engine.js';
import {compare} from './tree-compare.js';
import {worthFinding} from '../../tree/worth.js';

test('style changes use the portable settings without touching like-named outcomes or pricing',()=>{
 const s=['// Weekend','title: Print','Choose?','  Ink: 20','  Paper: 14','  Accent: 8'].join('\n');
 const opts={palette:'sage',accent:'#4B2244',paper:'#F2F5FE',ink:'#242424','display-font':'Georgia','body-font':'Arial'};
 const a=styled(s,opts);
 assert.deepEqual(decision(a).brand(),opts);
 assert.equal(decision(a).amount,decision(s).amount);
 assert.equal(styled(a,{}),s);
 assert.throws(()=>styled(s,{accent:'red'}),/hex/);
 assert.throws(()=>styled(s,{'body-font':'remote(url)'}),/local font/);
 assert.ok(decision('// volvelle.body-font: remote(url)\n'+s).warnings.some(w=>/local font/.test(w)));
});

test('show the expected payoff for a three-way event and keep the other odds proportional',()=>{
 const s=['// Weekend','Act?','  Try','    A (p=50%): 0','    B (p=30%): 6','    C (p=20%): 8','  Wait: 2'].join('\n');
 const r=decision(s);
 assert.equal(r.choice,'Try');
 assert.equal(r.amount,'£3.4');
 assert.match(working(r)[0],/30% × £6 \(B\)/);
 assert.equal(move(s,r,0,.5),s);
 assert.equal(move(s,r,0,.75),s.replace('50%','0.75').replace('30%','0.15').replace('20%','0.1'));
 assert.equal(decision(move(s,r,0,.75)).choice,'Wait');
 assert.ok(control(r,0).marks.length);
 assert.throws(()=>move(s,r,0,NaN));
});

test('range exploration retains the spread, remainder and calculation method',()=>{
 const s='Risk?\n  Try\n    A (p=0.4-0.6): 100 to 200\n    B (p=rest): 50\n  Wait: 2';
 const r=decision(s);
 assert.equal(r.ranged,true);
 assert.equal(control(r,0).text(.75),'65% to 85%');
 const odds=decision(move(s,r,0,.75)).fields[0].node.p;
 assert.ok(Math.abs(odds.hi-odds.lo-.2)<1e-5&&Math.abs(probabilityMean(odds)-.75)<1e-5);
 const pay=decision(move(s,r,1,200)).fields[1].node.value;
 assert.ok(Math.abs(pay.hi/pay.lo-2)<1e-5&&Math.abs(rangeMean(pay)-200)<1e-3);
 assert.equal(r.fields.filter(f=>f.kind==='prob').length,1);
 assert.match(working(r).at(-1),/60,000 runs/);
});

test('distinguish ties, duplicate labels and a decision with no payoffs',()=>{
 const tie=decision('currency: $\nTry?\n  Yes: 42\n  No: 42');
 assert.equal(tie.amount,'$42');
 assert.match(tie.choice,/Tied/);
 const r=decision('Act?\n  Yes\n  No');
 assert.equal(r.amount,'');
 assert.equal(r.fields.length,0);
 assert.match(working(r)[0],/Add payoffs/);
 const nested=decision('Action?\n  Try\n    Wet (p=40%): 4\n    Dry (p=rest): 1\n  Wait\n    Wet (p=30%): 5\n    Dry (p=rest): 0');
 assert.deepEqual(nested.fields.filter(f=>f.kind==='prob'&&f.ambiguous).map(f=>f.label),['Try › Wet','Wait › Wet']);
});

function comparison(source,index=0){
 const r=decision(source);
 return compare(source,r,index,control(r,index));
}
test('the switch includes common costs and compares only with the best unaffected alternative',()=>{
 const s=['Hire?: -10','  Book cover: -500','    Demand','      Busy (p=60%): 2000','      Quiet (p=rest): 100','  Wait: 100','  Rotate: 250'].join('\n');
 const p=comparison(s);
 assert.equal(p.left,'Book cover');
 assert.equal(p.right,'Rotate');
 assert.equal(p.cut,650/1900);
 assert.match(p.formula,/\(£240 \+ £410\) ÷ \(£1,490 \+ £410\) ≈ 34.21%/);
 assert.deepEqual(p.read(decision(s)),['£730','£240']);
 assert.deepEqual(p.trials.map(t=>[t.input,...t.values]),[['25%','£65','£240'],['45%','£445','£240']]);
 for(const trial of p.trials)assert.deepEqual(trial.values,p.read(decision(trial.draft)));
 // The shared root cost is also an editable payoff.
 const payoff=comparison(s,decision(s).fields.findIndex(f=>f.node.label==='Busy'&&f.kind==='value'));
 assert.ok(Math.abs(payoff.cut-710/.6)<1e-6);
 assert.match(payoff.formula,/÷ 60% ≈ £1,183.33/);
});

test('a downside probability has the opposite slope and its siblings keep their proportions',()=>{
 const s='currency: $\nPlan?\n  Try\n    Fail (p=50%): 0\n    OK (p=30%): 100\n    Great (p=20%): 200\n  Wait: 70';
 const p=comparison(s);
 assert.equal(p.cut,.5);
 assert.match(p.heading,/Wait overtakes Try/);
 assert.match(p.trials[0].draft,/p=0.4.*\n.*p=0.36.*\n.*p=0.24/);
 assert.deepEqual(p.trials[0].values,['$84','$70']);
 assert.deepEqual(p.trials[1].values,['$56','$70']);
});

test('no switch is promised for tied endpoints, flat inputs, ranged or incomplete data and later decisions',()=>{
 const s='Act?\n  Go\n    A (p=40%): 10\n    B (p=rest): 0\n  Wait: 5';
 assert.match(comparison(s.replace('Wait: 5','Wait: 10')).heading,/tie at 100%/);
 assert.match(comparison(s.replace('Wait: 5','Wait: 11')).heading,/Wait leads throughout/);
 assert.match(comparison(s.replace('rest): 0','rest): 10')).heading,/Go leads throughout/);
 assert.match(comparison(s.replace('40%','30-50%')).reason,/averages/);
 assert.match(comparison(s.replace('Wait: 5','Wait')).reason,/source warnings/);
 assert.match(comparison(s.replace('rest','0%').replace('40%','100%')).reason,/positive probability/);
 assert.match(comparison(s.replace('  Wait:','    C (p=10%): 2\n  Wait:')).reason,/single remainder/);
 assert.match(comparison('Act?\n  Try\n    One: 10\n    Two: 2\n  Wait: 5').reason,/later decision/);
 assert.match(comparison('Act?: -2\n  Try: 3\n  Wait: 0').reason,/equally/);
 assert.match(comparison('Act?\n  Try\n  Wait').reason,/payoffs/);
});

test('a tied payoff still has distinct, undoable trials even at zero and with repeated names',()=>{
 for(const amount of [0,25]){
  const s='Act?\n  Try: '+amount+'\n  Try: '+amount;
  const view=comparison(s);
  assert.equal(view.cut,amount);
  assert.notEqual(view.left,view.right);
  assert.equal(decision(view.trials[0].draft).p.policy.values().next().value.srcLine,2);
  assert.equal(decision(view.trials[1].draft).p.policy.values().next().value.srcLine,1);
 }
});

test('worth finding out lists what Tree lists, and points at the matching input',()=>{
 const s='Launch?\n  Now\n    Hit (p=30-70%): 200 to 600\n    Miss (p=rest): -150\n  Wait: 60';
 const r=decision(s),{ranged,rows,more}=findings(r),{list}=worthFinding(r.m);
 assert.equal(ranged,2);assert.equal(more,0);
 assert.equal(rows.length,list.length);assert.ok(rows.length);
 rows.forEach((row,i)=>{
  assert.equal(r.fields[row.field].line,list[i].line);assert.equal(r.fields[row.field].kind,list[i].kind);
  assert.ok(row.name.includes(list[i].label));assert.match(row.worth,/^£/);
  assert.equal(row.changes,Math.round(100*list[i].changes)+'% chance it changes the choice');
 });
 assert.equal(findings(decision('Act?\n  Try: 5\n  Wait: 2')),null,'nothing is a range');
 assert.equal(findings(decision('Act?\n  Try\n  Wait')),null,'no payoffs yet');
});
