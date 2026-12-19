// Starter text and gallery labels are plain data. Browsing needs no diagram engines.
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
const additional={
 timeline:{
 toolName:'Timeline',label:'Forecast',name:'Delivery forecast',
 question:'Will the evidence be ready for the review?',
 body:'The retention analysis and the invitation audit can run in parallel. We need both before we can make a recommendation at the end of February.',
 caption:'Ranges show median and 90th percentile finish dates. The fixed meeting gives us a deadline for preparing the decision.',
 guide:'Use a date range for a forecast. Add [fixed] to a calendar event and [lead: 3d] for the time needed to prepare.',
 source:`title: Evidence for the February review
today: 2027-01-05
style: field
Discovery: Retention analysis 2027-02-16 .. 2027-02-22
Trust: Invitation audit 2027-02-19 .. 2027-02-25
Team: Review meeting 2027-02-26 [fixed] [lead: 3d]`},
 tree:{
 toolName:'Tree',label:'Compare',name:'Decision tree',
 question:'What would make the pilot worth funding?',
 body:'A six-week pilot costs £12,000. We can stop there if it fails. If it clears both checks, we estimate the extra margin over the next year at £28,000 to £48,000 after rollout costs.',
 caption:'The expected value depends on our estimate of the chance of clearing both checks.',
 guide:'Indent options under a decision. Add (p=40%) or (p=rest) for chance branches and put the payoff after a colon.',
 source:`title: The value of a pilot
currency: £
Fund a pilot?
  Run circles: -12k
    Pilot result
      Both checks pass (p=40-55%): 28k to 48k
      Stop (p=rest): 0
  Keep solo reading: 0`},
 wardley:{
 toolName:'Wardley',label:'Position',name:'Wardley map',
 question:'Which parts should we build ourselves?',
 body:'A private reading circle needs a shared place in the book and a way to invite a friend. We can test the reading ritual without building a messaging service.',
 caption:'The team places each component by how established it is. Each line connects a need to something it depends on.',
 guide:'Start with “anchor: Reader”. Place components with “Name @ custom” and link dependencies with “Reader -> Name”.',
 source:`title: Reading with a friend
anchor: Reader
Private circle @ custom
Shared progress @ custom
Invitations @ product
Book catalogue @ commodity
Email delivery @ commodity
Reader -> Private circle -> Shared progress -> Book catalogue
Private circle -> Invitations -> Email delivery`},
 bets:{
 toolName:'Bets',label:'Allocate',name:'Portfolio bets',
 question:'How much could we lose if the bets fail together?',
 body:'Several experiments rely on readers returning after a break. If the same readers ignore every prompt, the bets could fail together. Compare that risk with the independent estimate before setting a budget.',
 caption:'Each stake buys a separate experiment. Payoffs are conditional on success and expressed in thousands of pounds.',
 guide:'Indent each bet under a group. Give it a stake, odds and payoff, then indent a kill condition beneath it.',
 source:`title: Retention experiments
unit: £k
Reading together
  Private circles: stake 12, odds 40-55%, payoff 28-48
    kill: Week-four lift below five points
  Buddy reminders: stake 5, odds 30-45%, payoff 10-16
    kill: Two unwanted reminders per 100
Reading alone
  Chapter recaps: stake 8, odds 50-70%, payoff 14-24
    kill: No increase in chapters finished`},
 case:{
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
  decision: Keep the pilot private.`}
};
Object.assign(catalog,additional);
export const ids=Object.keys(catalog);
export const example={title:'The case for a second chapter',subtitle:'Lantern   /   Product strategy   /   Q1 2027',
 lead:'Only 32 of our last 100 new readers were reading four weeks later. We want to reach 37. Before we spend a quarter building social features, we’ll test one small bet. Does reading with a friend help people return?',
 closing:'Review the findings on 26 February. If the sample is too small to tell, keep the decision open. We will not treat a rise in invitation volume as proof of better retention.'};
export function specimen(tool){
 const {source,caption,body,question}=catalog[tool];
 return {tool,source,caption,body,heading:question,...(tool==='why'?{view:'ost'}:tool==='paths'?{view:'ripple'}:{})};
}
export const guide={
 ...Object.fromEntries(Object.entries(additional).map(([key,entry])=>[key,entry.guide])),
 why:'Indent opportunities under an outcome and solutions beneath those. Start an assumption with ?.',
 map:'Use “Label @ x,y” to place a point. Add a field with “:: test: How to learn”.',
 paths:'Name each decision, then use [if name] or [unless name] on the work it selects.',
 roadmap:'Put settings above the horizons. Mark a bet with [bet: name] and dependent work with [if name].'
};
