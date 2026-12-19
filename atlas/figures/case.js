import {views} from '../notation.js';
import {parse as parseCase,CONFIG_KEYS as caseKeys} from '../../case/parse.js';
import {setConfig as setCase} from '../../case/edit-targets.js';
import {renderReview} from '../../case/render.js';


const caseFile={
 toolName:'Case file',label:'Record',name:'Decision brief',
 question:'What exactly are we approving?',
 body:'The decision today covers the pilot only. Discovery will bring the retention comparison and invitation reports back to the team in February.',
 caption:'The record separates the pilot commitment from the conditions for a wider launch.',
 guide:'State a decision and what remains unresolved. Use option, claim or review followed by an ID and indent the details.',
 source:`title: Private reading circles
question: Should we test reading with a friend?
headline: Fund a six-week pilot
status: decided
decision: Approve £12,000 for a private pilot.
unresolved: A wider launch needs a separate decision.
owner: Discovery
date: 2027-01-05
review-by: 2027-02-26
verdict: Review retention and invitation reports before expanding.
view: brief

option pilot: Test private circles
  value: Learn whether a shared ritual brings readers back.
  requires: A solo comparison group and invitation reporting.
  downside: Unwanted invitations could put readers off.

option solo: Keep solo reading
  value: Preserve the current experience.
  requires: No additional spending.
  downside: We learn little about reading together.

claim return: 32 of 100 new readers returned in week four.
  basis: observation
  qualification: One cohort, before the pilot.

claim company: A friend gives readers a reason to return.
  basis: assumption
  detail: Look for a lift of at least five percentage points.

review safety: Set an invitation limit
  date: 2027-01-05
  change: Trust requested an explicit safety check.
  implication: Require fewer than two unwanted invitations per 100 sent.
  decision: Keep the pilot private.`,
 settings:caseKeys,setting:setCase,views:views.case,
 inspect(f){
  const m=parseCase(f.source);
  return {m,p:null,view:m.view,warnings:m.warnings};
 },
 setView({view,...f},id){return {...f,source:setCase(f.source,'view',id)};},
 render(f,ctx,{m}=caseFile.inspect(f)){
  return renderReview(m,{...ctx,dark:m.theme==='system'?ctx.dark:m.theme==='dark'});
 }
};
export default caseFile;
