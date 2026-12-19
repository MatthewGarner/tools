import test from 'node:test';
import assert from 'node:assert/strict';
import {parse as hunt} from '../parse.js';
import {INVITATION_HUNT,MONITOR_HUNT,TRADE_OFF_HUNT} from '../example.js';
import {project as review} from '../project.js';
import {reviseHunt} from '../revise.js';

test('editing a paired check leaves the other theory, pattern and author judgement intact',()=>{
  const source=INVITATION_HUNT+'\n// Keep the note';
  const changed=reviseHunt(source,'risk',1,{guardrail:'Host time lost per week'});
  assert.equal(changed,source.replace('Support requests per newly active group','Host time lost per week'));
  assert.equal(review(hunt(changed),'support-load').selectedReceipt.reportedPattern,null);
  assert.equal(review(hunt(changed)).verdict.authoritative,false);
  assert.throws(()=>reviseHunt(source,'risk',0,{guardrail:'Oops\nmode: monitor'}));
});
test('a new objection starts speculative and cannot replace an existing theory',()=>{
  const input={id:'trust',mechanism:'New groups lose trust',harmedOutcome:'Groups retain after the first week',
    guardrail:'Opt-outs',basis:'speculative-concern',weakenWith:'No extra opt-outs'};
  const m=hunt(reviseHunt(INVITATION_HUNT,'add',0,input));
  assert.deepEqual(m.warnings,[]);
  assert.equal(m.failureTheories.length,3);
  assert.equal(review(m,'trust').selectedReceipt.basis,'speculative-concern');
  assert.throws(()=>reviseHunt(INVITATION_HUNT,'add',0,{...input,id:'low-intent'}));
});
test('monitor mode and unresolved trade-offs retain the native verdict rules',()=>{
  const m=hunt(reviseHunt(MONITOR_HUNT,'target',0,{optimisationPressure:'More signups'}));
  assert.equal(review(m).measurement.role,'guardrail');
  assert.match(review(m).verdict.line,/More signups/);
  assert.equal(review(hunt(TRADE_OFF_HUNT)).status,'trade-off not decided');
  const agreed=reviseHunt(TRADE_OFF_HUNT,'target',0,{decisionRule:'Stop on higher opt-outs'});
  assert.equal(review(hunt(agreed)).status,'ready');
});
test('outcome names propagate only along declared links and keep the reading',()=>{
  const src=INVITATION_HUNT.replace('after the first week\n','after the first week // rationale\n');
  const next=reviseHunt(src,'outcomes',0,{outcome:'Retention',name0:'Group health',extra:'Member satisfaction'});
  const m=hunt(next);
  assert.equal(m.failureTheories[1].harmedOutcomeRef.name,'Retention');
  assert.equal(m.failureTheories[0].harmedOutcomeRef.name,'Group health');
  assert.equal(m.reportedPattern.outcomeRef.name,'Group health');
  assert.equal(m.reportedPattern.outcomeReading,'-11%');
  assert.equal(m.protectedOutcomes[1].name,'Member satisfaction');
  assert.match(next,/Retention \/\/ rationale/);
  assert.throws(()=>reviseHunt(src,'outcomes',0,{outcome:'Retention',name0:'Retention',extra:''}));
});
test('adding protection keeps an implicit pattern bound to the original outcome',()=>{
  const src=reviseHunt('outcome: Retention','pattern',0,{proxyReading:'4',outcomeReading:'2'});
  const next=reviseHunt(src,'outcomes',0,{outcome:'Repeat visits',extra:'Support load'});
  assert.equal(hunt(next).reportedPattern.outcomeRef.name,'Repeat visits');
  assert.equal(hunt(reviseHunt(next,'pattern',0,{source:'Monthly report'})).reportedPattern.source,'Monthly report');
});
