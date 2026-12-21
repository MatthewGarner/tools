import {test} from 'node:test';
import assert from 'node:assert/strict';
import {scanFences} from '../../assets/figure-fence.js';
import {boundaryDraft,previewBoundary} from '../boundary-draft.js';

const markdown=[
 '\uFEFF# Service options',
 '  ~~~~volvelle-boundary',
 '  title: Which bus should we run?',
 ' // A short trial',
 '  accent: #6852ab',
 '  max: rides',
 '  chance: Busy day   4/7  | Quiet day ',
 '   Extra bus  = +0120 | 40.00 ',
 '  // A fixed option',
 '   Regular timetable = 080',
 '  // End',
 '  ~~~~',
 'Other notes',
 '~~~volvelle-boundary',
 'min: minutes',
 'chance: Wet 20% | Dry',
 'Walk = 40 | 20',
 'Ride = 30',
 '~~~',
].join('\r\n');
const blocks=scanFences(markdown,info=>info.trim()==='volvelle-boundary'?{tool:'boundary'}:null).blocks;

test('the original source survives a preview, including exact probabilities and formatting',()=>{
 const block=blocks[0],draft=boundaryDraft(block);
 assert.equal(draft.chance,'4/7');
 assert.deepEqual(draft.rows[1],{name:'Regular timetable',n:8,first:'080',second:'080'});
 assert.equal(previewBoundary(markdown,block,draft).markdown,markdown);
 draft.first='Market day';draft.chance='37.5';draft.second='Other days';
 const update=previewBoundary(markdown,block,draft);
 assert.equal(update.model.probability.fraction,'3/8');
 assert.equal(update.markdown,markdown.replace('Busy day   4/7  | Quiet day','Market day   37.5%  | Other days'));
});

test('turn a fixed option into two outcomes, add a third, then remove one without touching comments',()=>{
 const block=blocks[0],draft=boundaryDraft(block);
 draft.rows[1].second='60';
 draft.rows.push({name:'Shuttle',first:'95',second:'90'});
 const update=previewBoundary(markdown,block,draft);
 const expected=markdown.replace('= 080','= 080 | 60\r\n   Shuttle = 95 | 90');
 assert.equal(update.markdown,expected);
 assert.deepEqual(update.model.winners,['Shuttle']);
 draft.rows.shift();
 assert.equal(previewBoundary(markdown,block,draft).markdown,expected.replace('   Extra bus  = +0120 | 40.00 \r\n',''));
});

test('editing the later block preserves the earlier one and still minimises costs',()=>{
 const block=blocks[1],draft=boundaryDraft(block);
 draft.chance='1/2';
 const result=previewBoundary(markdown,block,draft);
 assert.equal(result.markdown,markdown.replace('Wet 20%','Wet 1/2'));
 assert.deepEqual(result.model.winners,['Walk','Ride']);
 assert.equal(result.model.min,true);
});

test('keep ill-formed drafts out of the note',()=>{
 const block=blocks[0];
 for(const change of [
  d=>{d.chance='110%'},d=>{d.first=d.second},d=>{d.rows[0].name=d.rows[1].name},
  d=>{d.rows[1].first='42\nNew = 2'},d=>{d.rows[1].second='4 | 5'},
  d=>{d.rows.push({name:'// Comment',first:'20',second:'20'})},
  d=>{d.rows.pop()},d=>{for(let i=0;i<5;i++)d.rows.push({name:'New '+i,first:'1',second:'1'})},
 ]){
  const draft=boundaryDraft(block);
  change(draft);
  assert.throws(()=>previewBoundary(markdown,block,draft));
 }
 assert.throws(()=>previewBoundary(markdown.replace('080','190'),block,boundaryDraft(block)),/note changed/);
});
