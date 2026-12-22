import test from 'node:test';
import assert from 'node:assert/strict';
import {markdownBlock} from '../../assets/markdown-block.js';
import {calculationsIn,resolveCalculations} from '../../volvelle/metric-decision.js';
import {structureModel} from '../structure-model.js';
import {startDecision} from '../starter.js';

const starter=startDecision({question:'Open late?',option:'Extend',chance:'60',currency:'£',win:'900',loss:'-100',alternative:'Keep hours',fixed:'300'});
const fixed={action:'add',kind:'fixed',option:'One evening',fixed:'520.50'};
const uncertain={...fixed,kind:'chance',chance:'80',assumption:'Friday demand',first:'Full',second:'Quiet',win:'800',loss:'0'};
const decision=text=>markdownBlock('volvelle tree',text);
const metric=text=>markdownBlock('volvelle-metrics',text);
function read(text,other={}){
 const notes=new Map(Object.entries({Draft:text,...other}));
 const entries=resolveCalculations(new Map([...notes].map(([path,raw])=>[path,calculationsIn(raw)])));
 const entry=entries.find(e=>e.tool==='decision');
 const model=structureModel({entry,entries,notes,path:'Draft'});
 return {entry,...model};
}

test('add an option inside an indented fence without changing comments, prose or the historical snapshot',()=>{
 const before='\uFEFFMy note\r\n  '+starter.replaceAll('\n','\r\n  ').replace('Keep hours: 300','Keep hours: 300 \r\n    // End')+'\r\nHistory\r\n'+markdownBlock('volvelle tree','  Stay: 20\n  Go: 40');
 const next=read(before).preview(fixed);
 assert.equal(next.markdown,before.replace('// End\r\n','// End\r\n    One evening: 520.5\r\n'));
 assert.equal(next.now.choice,'One evening');
 assert.equal(next.now.value,520.5);
 assert.equal(read(next.markdown).entry.before.choice,next.now.choice);
});

test('an added binary option watches its own estimate and keeps its original fallback through a change',()=>{
 const next=read(starter).preview(uncertain);
 const choice=read(next.markdown);
 assert.equal(choice.entry.now.value,640);
 assert.equal(next.id,'friday-demand');
 assert.deepEqual(choice.entry.refs.map(r=>r.id),['success','friday-demand']);
 const updated=choice.preview({action:'edit',index:2,option:'Fridays',chance:'20.25',loss:'-10',win:'700'});
 const {entry}=read(updated.markdown);
 assert.equal(entry.now.choice,'Extend');
 assert.equal(entry.before.choice,'Fridays');
 assert.equal(entry.refs[1].saved,.8);
 assert.equal(entry.refs[1].current,.2025);
 assert.deepEqual(entry.now.options.map(o=>o.value),[500,300,133.775]);
});

test('a preceding estimate that lengthens cannot move a same-transaction amount or rename to the wrong offset',()=>{
 const [d,m]=starter.trim().split('\n\n');
 const raw=(m+'\n\n'+d).replace('Chance = 0.6','  Chance = 0.6  ').replace('  Extend\n','  // Extend\n  Extend\n').replaceAll('\n','\r\n');
 const result=read(raw).preview({action:'edit',index:0,option:'Open late',chance:'45.12',win:'500',loss:'-20'});
 assert.equal(result.markdown,raw.replace('0.6','0.4512').replace('  Extend\r','  Open late\r').replace('900','500').replace('-100','-20'));
 assert.equal(read(result.markdown).entry.refs[0].saved,.6);
});

test('promoting a literal uses its own unit and avoids duplicate or previously missing metric IDs',()=>{
 const other={More:metric('id: also\nCost = 30 £ live [[Draft#sales]]')};
 const next=read(starter,other).preview({action:'assume',literal:0,assumption:'Sales',rule:'product',value:'20',other:'15'});
 assert.equal(next.id,'sales-2');
 const {entry}=read(next.markdown,other);
 assert.equal(entry.refs[1].unit,'£');
 assert.equal(entry.refs[1].current,300);
 assert.equal(entry.refs[1].saved,900);
 assert.equal(entry.now.choice,'Keep hours');
 assert.equal(entry.before.choice,'Extend');
 const again=read(next.markdown).preview({action:'assume',literal:0,assumption:'Sales 2'});
 assert.equal(again.id,'sales-2-2');
 const changed=read(again.markdown).preview({action:'edit',index:0,option:'Extend',loss:'-220'});
 assert.match(changed.markdown,/Otherwise \(p=rest\): -100 live/);
 assert.match(changed.markdown,/Amount = -220 £/);
});

test('observed chance becomes a unitless calculation, checks counts and preserves the payoff link on the same line',()=>{
 const raw=decision('Choose\n  A\n    Full (p=30%): 80 live [[#pay]]\n    Quiet (p=rest): 0\n  B: 40')+'\n'+metric('id: pay\nIncome = 100 £');
 const model=read(raw);
 const data={action:'assume',literal:0,assumption:'Observed share',rule:'ratio',value:'9',other:'10'};
 for(const bad of [{value:'11'},{other:'0'},{value:'1.3'},{value:'-1'},{rule:'product'}])assert.throws(()=>model.preview({...data,...bad}));
 const next=model.preview(data);
 assert.match(next.markdown,/Full \(p=30% live \[\[#observed-share\]\]\): 80 live \[\[#pay\]\]/);
 const {entry}=read(next.markdown);
 assert.equal(entry.now.value,90);
 assert.equal(entry.before.value,40);
});

test('a saved pin or a shared input is never overwritten by changing a local option',()=>{
 for(const mode of ['live','pinned']){
  const raw=decision('Choice\n  One: 1 '+mode+' [[#sales]]\n  Two: 3 live [[#sales]]')+'\n'+metric('id: sales\nIncome = 4 £');
  const model=read(raw);
  assert.equal(model.options[0].fields.fixed.readOnly,true);
  assert.throws(()=>model.preview({action:'edit',index:0,option:'One',fixed:'2'}),/source/);
  const next=model.preview({action:'edit',index:1,option:'Three'});
  assert.equal(next.markdown,raw.replace('Two:','Three:'));
 }
});

test('a pair with explicit chances stays normalised, keeping all costs and comments intact',()=>{
 const raw=decision('Choice: -20\n  Act: -5\n    Volume\n      High (p=0.25): 200\n      Low (p=75%): 100\n  Wait: 110 live [[#floor]]')+'\n'+metric('id: floor\nReturn = 100 £');
 const next=read(raw).preview({action:'edit',index:0,option:'Act',chance:'65.23',win:'400'});
 assert.equal(next.markdown,raw.replace('0.25): 200','65.23%): 400').replace('75%','34.77%'));
});

test('reject stale, ambiguous, unsupported and structurally unsafe edits',()=>{
 const model=read(starter);
 for(const patch of [{option:'Keep hours'},{option:'X\n  Extra'},{option:'// Skip'},{option:'Y (p=70%)'},{chance:'100.1'},{chance:'1.234'},{first:'Quiet'},{win:'1e8'},{loss:''},{assumption:'\n'},{second:'[[Ref]]'}])
  assert.throws(()=>model.preview({...uncertain,...patch}),JSON.stringify(patch));
 const plan=starter.replace('Choose\n','plan: Extend | Prepare | Start | Review\nplan: Keep hours | Wait | Watch | Review\nChoose\n');
 assert.throws(()=>read(plan).preview(fixed),/plan/);
 assert.throws(()=>read(plan).preview({action:'edit',index:0,option:'More'}),/Rename/);
 const entries=[model.entry];
 assert.throws(()=>structureModel({entry:model.entry,entries,notes:new Map([['Draft',starter.replace('900','450')]]),path:'Draft'}),/Check/);
});

test('a preview includes only changed blocks, even for a second decision with the same text',()=>{
 const [d,m]=starter.trim().split('\n\n');
 const raw=['Private words',d,m,d,'Afterword'].join('\n\n');
 const notes=new Map([['',raw]]);
 const entries=resolveCalculations(new Map([['',calculationsIn(raw)]]));
 const model=structureModel({entry:entries[2],entries,notes,path:''});
 assert.equal(model.options[0].fields.chance.readOnly,true);
 const result=model.preview({action:'edit',index:1,option:'One evening',fixed:'700'});
 assert.equal(result.update,d.replace('Keep hours: 300','One evening: 700'));
 assert.equal(result.markdown,['Private words',d,m,result.update,'Afterword'].join('\n\n'));
 assert.equal(result.now.value,700);
});

test('a linked scalar outside this note is read-only, including on a fixed-only, implicit choice',()=>{
 const raw=decision('Hire: 200 live [[Costs#pay]]\nWait: 240');
 const model=read(raw,{Costs:metric('id: pay\nIncome = 300 £')});
 assert.equal(model.options[0].fields.fixed.readOnly,true);
 assert.throws(()=>model.preview({action:'edit',index:0,option:'Hire',fixed:'20'}),/source/);
 const next=model.preview(fixed);
 assert.equal(next.now.choice,'One evening');
 assert.equal(next.markdown,raw.replace('Wait: 240','Wait: 240\nOne evening: 520.5'));
});

test('remove an alternative without deleting estimates, comments or the only remaining link',()=>{
 const added=read(starter).preview(uncertain).markdown;
 const before=added.replace('    Full','    // Keep the survey\n    Full').replaceAll('\n','\r\n');
 const remove={action:'remove',index:2};
 const after=read(before).preview(remove);
 assert.equal(after.now.choice,'Extend');
 assert.equal(after.markdown,before.split('\r\n').filter(s=>!/^  One evening|^    (Full|Quiet)/.test(s)).join('\r\n'));
 assert.throws(()=>read(after.markdown).preview(remove),/two options/);
 assert.throws(()=>read(read(starter.replace('max: £','currency: £')).preview(fixed).markdown).preview({...remove,index:0}),/last linked input/);
});
