import {instruments} from './instruments.js';
export const catalog={
 why:{name:'Opportunity tree',toolName:'Why',label:'Discover',question:'Why would readers come back?',caption:'Two ways to help a reader return, each with an assumption we need to test.',body:'Three of the eight readers we interviewed missed having someone to talk to about a book. Others had lost the thread of the story. We could start with company or with a recap.',source:`title: The return visit
outcome: More readers return in week four
  No shared ritual
    Private reading circles [testing]
      ? Readers want company
      ? A friend gives them a reason to return
  Hard to pick up the story
    Chapter recaps [candidate]
      ? A short recap is enough`},
 map:{name:'Assumption map',toolName:'Map',label:'Prioritise',question:'Which belief should we test first?',caption:'Interest in reading together matters most and has the thinnest evidence. These positions are the team’s judgements.',body:'Joining a group and coming back to read are different behaviours. Test demand before we invest in discovery or public profiles.',source:`title: What has to be true
preset: assumptions
Readers want company @ 19,88 :: test: Offer a private pilot
Invites feel welcome @ 65,79 :: test: Count unwanted invites
Small groups last @ 35,43
Sync is reliable @ 84,24
Recaps help @ 61,31`},
 paths:{name:'Decision paths',toolName:'Paths',label:'Decide',question:'What changes if the pilot fails?',caption:'The same pilot supports two plans. We can commit to the test while keeping both outcomes open.',body:'Offer private circles to a random group of new readers and compare their week-four retention with a solo group. A five-point lift earns a safety review. We need both results before expanding.',source:`title: The pilot decision
style: tree
palette: ember
today: 2027-01-05

decision lift:
  question: Do circles lift retention?
  signal: Week-four retention
  learn: Compare the pilot and solo cohorts
  enough: A lift of five percentage points
  owner: Discovery
  answer-by: 2027-02-19

decision trust:
  question: Are invitations welcome?
  when: lift
  signal: Unwanted invitations per 100 sent
  learn: Review invitation reports with members
  enough: Fewer than two per 100
  owner: Trust
  answer-by: 2027-02-26

NOW
  Core: Run the pilot [doing]
  Trust: Add reporting controls
NEXT
  Core: Expand circles [if lift and trust]
  Trust: Redesign invitations [if lift and not trust]
  Core: Improve recaps [unless lift]`},
 roadmap:{name:'Conditional roadmap',toolName:'Roadmap',label:'Plan',question:'What can the team commit to?',caption:'If the pilot clears both thresholds, we can expand. Otherwise keep the investment small and revisit the alternative.',body:'We are asking for one product team and support from Trust for six weeks. Hold the remaining capacity until the February review. A wider launch will need a separate decision.',source:`title: The next six weeks
headline: Pilot first. Expand only with evidence.
style: grid
date: 2027-01-05

NOW
Product: Reading circles pilot [doing] [bet: circles]
Trust: Private invites [doing]
NEXT
Product: Expand circles [if circles]
Product: Chapter recaps [unless circles]
Trust: Review reports
LATER
Product: Club discovery [if circles]`}
};
export const lanternIds=Object.keys(catalog);
Object.assign(catalog,instruments);
export const ids=Object.keys(catalog);
export const example={title:'The case for a second chapter',subtitle:'Lantern   /   Product strategy   /   Q1 2027',
 lead:'Only 32 of our last 100 new readers were reading four weeks later. We want to reach 37. Before we spend a quarter building social features, we’ll test one small bet. Does reading with a friend help people return?',
 closing:'Review the findings on 26 February. If the sample is too small to tell, keep the decision open. We will not treat a rise in invitation volume as proof of better retention.'};
export function specimen(tool){
 const {source,caption,body,question}=catalog[tool];
 return {tool,source,caption,body,heading:question,...(tool==='why'?{view:'ost'}:tool==='paths'?{view:'ripple'}:{})};
}
export const guide={
 ...Object.fromEntries(Object.entries(instruments).map(([key,entry])=>[key,entry.guide])),
 why:'Indent opportunities under an outcome and solutions beneath those. Start an assumption with ?.',
 map:'Use “Label @ x,y” to place a point. Add a field with “:: test: How to learn”.',
 paths:'Name each decision, then use [if name] or [unless name] on the work it selects.',
 roadmap:'Put settings above the horizons. Mark a bet with [bet: name] and dependent work with [if name].'
};
