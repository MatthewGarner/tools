import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {eveningNote} from '../switch-example.js';
import {calculationsIn,resolveCalculations} from '../../volvelle/metric-decision.js';
import {prepareRanges} from '../../volvelle/decision-ranges.js';
import {caseMap,directRanges,previewTrial,replayContrast} from '../switch-model.js';
import {scanFences} from '../../assets/figure-fence.js';
import {parse} from '../../volvelle/diagrams/model.js';
import {startDecision} from '../starter.js';
import {readFigure} from '../figure-entry.js';
import {checklist} from '../map-review.js';

function prepare(md=eveningNote){
 const notes=new Map([['Plan',md]]);
 const docs=new Map([['Plan',calculationsIn(md)]]);
 const entries=resolveCalculations(docs),entry=entries[0];
 const study=prepareRanges(docs,{note:'Plan',source:entry.source});
 const ranges=directRanges(study,entry);
 return {study,notes,entries,entry,ranges,grid:caseMap(study,ranges)};
}

test('compare moving Friday alone, moving both chances and minimising worst loss',()=>{
 const {grid:g,study,ranges}=prepare();
 assert.equal(g.points.length,25);
 assert.deepEqual(g.base.winners,['Friday only']);
 assert.deepEqual(g.at([.6,.625]).winners,['Extend hours','Friday only']);
 assert.equal(g.at([.75,.25]).best,650);
 assert.deepEqual(g.robust,['Keep hours']);
 assert.deepEqual(g.risks.map(r=>r.loss),[900,600,900]);
 assert.throws(()=>g.at([.8]),/each/);
 assert.throws(()=>g.at([1.01,.3]),/range/);
 assert.throws(()=>caseMap(study,[ranges[0],ranges[0]]),/one range/);
 assert.throws(()=>caseMap(study,[{...ranges[0],expected:.61}]),/changed/);
 assert.equal(caseMap(study,ranges.slice(0,1)).points.length,5);
});

test('one change set preserves unrelated bytes, rejects stale edits and never writes through shared inputs',()=>{
 const text='My proposal\r\n'+eveningNote.replaceAll('\n','\r\n');
 const plan=prepare(text);
 const result=previewTrial(plan,plan.grid.axes,[.75,.25]);
 assert.equal(result.markdown,text.replace('0.8','0.25').replace('0.6','0.75'));
 assert.equal(plan.notes.get('Plan'),text);
 assert.equal(result.changes.length,2);
 assert.throws(()=>previewTrial(plan,plan.grid.axes,[.6,.8]),/different/);
 plan.notes.set('Plan',text.replace('0.8','0.7'));
 assert.throws(()=>previewTrial(plan,plan.grid.axes,[.75,.25]),/changed/);
 const shared=prepare(eveningNote+'\n~~~volvelle-metrics\nid: backup\nCopy = 0.4 live [[#success]]\n~~~');
 assert.throws(()=>previewTrial(shared,shared.grid.axes,[.75,.25]),/shared/);
 const pinned=prepare(eveningNote.replace('live [[#success','pinned [[#success'));
 assert.deepEqual(pinned.ranges.map(i=>i.id),['friday-demand']);
 const ratio=prepare(eveningNote.replace('Chance = 0.6','Chance = Hits / Days\nHits = 6 days\nDays = 10 days'));
 assert.deepEqual(ratio.ranges.map(i=>i.id),['friday-demand']);
});

test('a text client reaches the same choice and test value offline',async()=>{
 const {entry,ranges}=prepare();
 const request={kind:'contrast',note:'Plan',title:entry.title,notes:{Plan:eveningNote},ranges,values:[.75,.25],probability:.4,test:{sensitivity:.8,specificity:.8,fee:20,delay:5}};
 const {result,markdown}=await replayContrast(request);
 assert.equal(result.test.net,6.2);
 assert.equal(result.evpi,84);
 assert.equal(result.switches[0].exact,'14/59');
 const child=spawnSync(process.execPath,['dev/decision-study.mjs','--markdown'],{input:JSON.stringify(request),encoding:'utf8'});
 assert.equal(child.status,0,child.stderr);
 assert.equal(child.stdout,markdown);
});

test('non-financial decisions are self-contained and survive the independent reader',()=>{
 const input={goal:'shared',question:'Save time?',option:'Automate',alternative:'Keep template',chance:'60',win:'12',loss:'-3',fixed:'4',currency:'hours'};
 for(const currency of ['hours','people','days','points']){
  const md=startDecision({...input,currency});
  const [{figure}]=scanFences(md,tool=>({tool})).blocks;
  const m=parse(figure.tool,figure.source);
  assert.deepEqual(m.winners,['Automate']);
  assert.equal(m.rows[0].expected,6);
  assert.equal(m.unit,currency);
 }
 for(const option of ['// discard','max: cash','one | two','name = 9'])assert.throws(()=>startDecision({...input,option}));
});

test('reviewing a selected map item changes just a Markdown checkbox, even in an older export',()=>{
 const {context}=readFigure({kind:'map',title:'Conditions',items:['Visitors return','Rail & bus']});
 const text=eveningNote+'\n'+context.replaceAll('\n','\r\n');
 const [a,b]=checklist(text);
 assert.equal(b.name,'Rail & bus');
 assert.equal(a.change(),text.replace('- [ ] Visitors','- [x] Visitors'));
 assert.equal(checklist(a.change())[0].change(),text);
 assert.equal(checklist(text.replace('- [ ] Visitors','- Visitors'))[0].change(),a.change());
 assert.deepEqual(checklist('~~~md\n'+context+'~~~'),[]);
});
