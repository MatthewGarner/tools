import {test} from 'node:test';
import assert from 'node:assert/strict';
import {decision,control,move,working} from './tree-model.js';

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
 assert.equal(move(s,r,0,.75),s.replace('0.4-0.6','0.65 to 0.85'));
 assert.equal(move(s,r,1,200),s.replace('100 to 200','150 to 250'));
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
