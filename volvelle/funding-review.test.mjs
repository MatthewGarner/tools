import test from 'node:test';
import assert from 'node:assert/strict';
import {editionTrial,readFundingNote} from '../bets/funding-inputs.js';
import {candidates,chooseFunding} from '../bets/funding.js';
import {fundingRecord} from '../bets/funding-record.js';
import {parse} from './diagrams/model.js';
import {openReview,assess,comparison,appendReview} from './funding-review.js';
import {styleMarkdown} from '../dev/volvelle-package/edit.js';

const {model,rules,source}=editionTrial(11);
const original=fundingRecord({model,result:chooseFunding(candidates(model),rules),source,reason:'Test the licence.'});
const review=openReview(original);
const values=[{spent:'3',received:'0'},{spent:'4',received:'0'},{spent:'5',received:'20'}];
const draft={date:'2027-07-16',values,confirmed:true,judgement:'Yes',evidence:'Six-month receipts',next:'Check orders.'};
const figure=md=>parse('volvelle-waterfall',md.split('\n').slice(1,-1).join('\n'));

test('separate spending from receipts, with no invented outcome for the alternative',()=>{
 const {markdown,reading,section}=appendReview(review,draft);
 assert.deepEqual(review.unfunded,['Marketing']);
 assert.deepEqual(reading.rows.map(r=>r.gap),[0,-20,1]);
 assert.deepEqual([reading.expected,reading.actual,reading.incomeChange,reading.costChange,reading.gap],[27,8,-18,-1,-19]);
 assert.deepEqual(figure(comparison(review,reading)).rows.map(r=>r.to),[27,9,8,8]);
 assert.equal(markdown,original+'\n\n'+section);
 assert.deepEqual(openReview(markdown).previous,{date:draft.date,values});
 assert.deepEqual(readFundingNote(markdown).rules,readFundingNote(original).rules);
 assert.doesNotMatch(section,/Marketing/);
 assert.match(section,/\*\*Yes\*\*/);
});

test('a pending outcome excludes the same bet from both sides, zero is resolved, a later review carries forward totals',()=>{
 const early=[values[0],{spent:'4',received:''},values[2]];
 const {markdown,reading}=appendReview(review,{...draft,values:early});
 assert.equal(reading.expected,11);
 assert.equal(reading.count,2);
 // Exclude the pending £4k stake as well as its unknown receipts.
 assert.equal(reading.actual,12);
 assert.equal(reading.gap,1);
 const reopened=openReview(markdown);
 assert.deepEqual(reopened.previous.values,early);
 assert.throws(()=>appendReview(reopened,draft),/later/);
 const later=appendReview(reopened,{...draft,date:'2027-09-12'});
 assert.ok(later.markdown.startsWith(markdown));
 assert.equal(openReview(later.markdown).previous.date,'2027-09-12');
 assert.equal(later.reading.actual,8);
 assert.throws(()=>openReview(markdown.replace('spent 5 received 20','spent -5 received 20')),/amounts/);
 assert.throws(()=>openReview(markdown.replace('2. ["Publishing","Translation"] pending','2. ["Other","Translation"] pending')),/names/);
});

test('a review needs a human judgement about the funded set and a dated, attributable result',()=>{
 for(const patch of [{confirmed:false},{date:'2027-02-29'},{judgement:'Score 100'},{evidence:' '},{next:''},
  {values:values.map(v=>({...v,received:''}))},{values:values.slice(1)}])
  assert.throws(()=>appendReview(review,{...draft,...patch}));
 for(const invalid of ['-10','3,2','1e4','0.0000001','£0','NaN','0x14'])
  assert.throws(()=>assess(review,[values[0],values[1],{spent:'5',received:invalid}]),/amount/);
 assert.throws(()=>appendReview(review,{...draft,values:[values[0],values[1],{spent:'5',received:''}]}),/pending/);
 assert.throws(()=>openReview(original.replace('Budget = 11','Budget = 10')),/disagree/);
 assert.throws(()=>openReview(original.replace('payoff 40','payoff 48')),/disagree/);
 assert.throws(()=>appendReview(openReview(original+'\n~~~~md\n'),draft),/Close|Unclosed/);
 assert.equal(openReview(original.slice(original.indexOf('## Original inputs'))).verified,false);
});

test('the original file, profile and dated outcome survive a second edit and hostile prose stays literal',()=>{
 const first='\uFEFF'+styleMarkdown(original,{palette:'slate'}).markdown.trimEnd().replaceAll('\n','\r\n');
 const {markdown,section}=appendReview(openReview(first),{...draft,evidence:'Do not open\n```volvelle-tree\n<script>[[other]]'});
 assert.ok(markdown.startsWith(first+'\r\n\r\n'));
 assert.ok(section.includes('palette: slate'));
 assert.ok(!section.replaceAll('\r\n','').includes('\n'));
 assert.doesNotMatch(section,/```volvelle-tree|<script>|\[\[other/);
 assert.deepEqual(openReview(styleMarkdown(markdown,{ink:'#123456'}).markdown).previous.values,values);
});

test('review the chosen alternative with original terms and keep the open trial independent',()=>{
 const result=chooseFunding(candidates(model),rules);
 const save=mask=>fundingRecord({source,model,result,mask,reason:'Keep £1k in reserve.'});
 const note=save(8);
 assert.match(note,/Marketing[\s\S]*Model recommendation.*27k.*1k more/);
 assert.match(note,/Chosen = \[4\]\nRecommended = \[1,2,3\]/);
 const reviewed=openReview(note);
 assert.equal(reviewed.best.net,26);
 assert.equal(reviewed.recommended.net,27);
 assert.deepEqual(reviewed.unfunded,['Licence','Translation','Audio']);
 const outcome=appendReview(reviewed,{...draft,values:[{spent:'10',received:'32'}]});
 assert.equal(outcome.reading.gap,-4);
 assert.equal(openReview(outcome.markdown).best.mask,8);
 const reopened=readFundingNote(outcome.markdown);
 assert.equal(chooseFunding(candidates(reopened.model),reopened.rules).count,6);
 assert.equal(chooseFunding(candidates(reopened.model),reopened.rules).best.mask,7);
 for(const [from,to] of [['Budget = 11','Budget = 12'],['payoff 40','payoff 41'],['Chosen = [4]','Chosen = [2]'],
  ['Chosen = [4]','Chosen = [1,4]'],['Chosen = [4]','Chosen = [4,4]'],['Recommended = [1,2,3]','Recommended = [4]'],
  ['Funding decision','Other'],['needs 1','needs 3']]){
  assert.ok(note.includes(from));
  assert.throws(()=>openReview(note.replace(from,to)),/disagree/);
 }
 assert.throws(()=>openReview(save(0)),/No bets/);
 assert.equal(openReview(styleMarkdown(note,{palette:'ember'}).markdown).best.mask,8);
});
