// One fictional Saturday bus service, seen from different angles.
export const examples={
 'volvelle-loop':`title: How does a route grow?
Riders +> Fare income
Fare income +>> Departures
Departures -> Wait time
Wait time -> Riders`,
 'volvelle-fermi':`title: How many rides on Saturday?
unit: rides per day
Rides = Travellers * Trips
Travellers = Residents * Uptake
Residents = 8,000
Uptake = 3% .. 5%
Trips = 1.5 .. 2`,
 'volvelle-influence':`title: Should we add a relief bus?
chance Forecast
decision Dispatch <- Forecast
chance Demand <- Forecast
chance Crowding <- Demand, Dispatch
value Service quality <- Crowding`,
 'volvelle-frontier':`title: Which route earns its cost?
min: Daily cost (£)
max: Riders reached
Quayside = 320, 210
High Street = 450, 520
Station = 600, 620
Riverside = 520, 330
Market = 740, 810
West End = 710, 510`,
 'volvelle-boundary':`title: Which route should we run?
max: rides
chance: Busy 65% | Quiet
West = 200 | 60
East = 140 | 140`,
 'volvelle-scenarios':`title: What could Saturday look like?
unit: rides per day
Usual service = 520
Rail closure = 780
Free fares = 680
Heavy rain = 350
Festival = 920`,
 'volvelle-waterfall':`title: Where did the extra rides come from?
unit: rides on Saturday
Forecast = 520
Rail closure = +120
Rain = -75
Late start = -20
Actual = total`,
 'volvelle-sensitivity':`title: What moves our surplus?
unit: £ per Saturday
base: 120
// 520 rides at £2, less £920 in costs
Riders = 420 rides: -80 | 620 rides: 320
Fare = £1.80: 16 | £2.20: 224
Crew cost = £380: 180 | £530: 30
Extra trips = 1 trip: 70 | 2 trips: 20`,
 'volvelle-forecast':`title: Did we reach 500 rides?
as-of: 2027-03-30
yes: At least 500 boardings on the target day in the signed depot log.

forecast 2027-03-01 80% for 2027-03-06
forecast 2027-03-08 35% for 2027-03-13
forecast 2027-03-15 70% for 2027-03-20
forecast 2027-03-22 65% for 2027-03-27
forecast 2027-03-29 55% for 2027-04-03

result 2027-03-06 yes on 2027-03-08 | 524 rides
result 2027-03-13 no on 2027-03-15 | 463 rides
result 2027-03-20 no on 2027-03-22 | 489 rides`,
 'volvelle-network':`title: What has to happen first?
Approve route
Book buses
Train drivers <- Approve route, Book buses
Print maps <- Approve route
Brief the team <- Print maps, Train drivers
Launch <- Brief the team`,
 'volvelle-evidence':`title: Will later buses bring riders back?
+ Late shifts account for 38 missed trips a week. | Staff diary, May
+ One in three riders asked for a later service. | Stop survey, June
- The evening trial filled only six seats. | Ticket log, July
? Did people know about the trial?`
};

export const prompts={
 loop:['Trace a change around a system. Does it compound or push back?', 'Close the loop with the first name. Use +> for a change in the same direction and -> for the opposite. Add a second > for a delay. Each name needs one incoming and one outgoing link.', 'Try crowding', examples['volvelle-loop'],'title: What holds back growth?\nRiders +> Crowding\nCrowding -> Comfort\nComfort +> Riders'],
 fermi:['Break a difficult estimate into smaller, checkable assumptions.', 'Write the result first. Combine two named inputs with +, -, * or / and spaces. Give each input one parent. Use a number, percentage or low .. high range for each leaf. Check the units yourself.', 'Raise uptake', '3% .. 5%', '5% .. 8%'],
 influence:['Separate choices from uncertain events and the outcome that matters.', 'Start each item with chance, decision or value. Add <- and the names it depends on, separated by commas. Inputs to decisions must be known then. Every path ends at a value.', 'Decide before the forecast','decision Dispatch <- Forecast','decision Dispatch'],
 frontier:['Compare two objectives without forcing them into a single score.', 'Start with two axes. Use min: when lower is better or max: when higher is better. List each option with its horizontal and vertical values separated by a comma. Use plain numbers with no grouping marks.', 'Cut Riverside cost', 'Riverside = 520','Riverside = 290'],
 boundary:['When would a different option win? Change the chance of a busy day to find out.', 'Use max: for a benefit or min: for a cost. On the chance: line, name both outcomes, with the chance of the first as a percentage or fraction. Enter two to six options, each with its values in the same order. Use one number for a constant. Assume the same chance for each option.', 'Try a quieter day', 'Busy 65%', 'Busy 40%',
  {restore:'Restore 65%',result:'At 40%, West expects 116 rides. East wins with 140. Both expect 140 when the chance of a busy day is exactly 4/7.'}],
 scenarios:['Measure how alternative futures differ from your baseline.', 'Start with a unit. Put your baseline first, then enter each scenario and its value on a new line in the same unit. Give each scenario a distinct name.', 'Raise the baseline','Usual service = 520','Usual service = 700'],
 waterfall:['What explains the difference between two totals?', 'Start with a unit and an opening amount. Give each change a sign and finish with a label followed by = total. The chart adds the changes in order.', 'Start on time','Late start = -20','Late start = 0',
  {restore:'Restore late start',result:'Recovering those 20 rides takes the total from 545 to 565.'}],
 sensitivity:['Which assumption matters most? A tornado chart puts the widest swings first.', 'Give the base outcome and its unit. Change one assumption at a time, holding the rest fixed. Write each assumption, = and two cases separated by |. Follow each case label with a colon and its calculated outcome in the same unit. Only the span is calculated here.', 'Narrow demand', '420 rides: -80 | 620 rides: 320', '500 rides: 80 | 540 rides: 160',
  {restore:'Restore demand',result:'The Riders span falls from £400 to £80. Fare now has the widest span at £208.'}],
 forecast:['How did our forecasts turn out? Compare each prediction with the result.', 'Set one rule for yes and an as-of date. Forecast the chance of yes before each target day. Keep the same lead time where possible. Add a dated result with evidence once known. Use void with a reason for a day you can’t judge. The score averages squared errors across yes and no results only.', 'Try 518 rides', '489 rides', '489 rides\nresult 2027-03-27 yes on 2027-03-30 | 518 rides',
  {restore:'Remove trial result',result:'27 March met the target. The squared error is (0.65 − 1)² = 0.1225. The mean falls from 0.2175 to 0.19375.'}],
 network:['See which prerequisites hold up the greatest number of steps.', 'Write each step once. Add <- and the steps it needs, separated by commas. Each stage waits for all prerequisites. Circular dependencies need to be resolved before staging.', 'Train without a bus','Train drivers <- Approve route, Book buses','Train drivers <- Approve route'],
 evidence:['Give objections and unanswered questions a place alongside the claim.', 'Put the claim in the title. Begin each finding with + for support, - for a challenge or ? for an open question. Add | followed by the source when known. Include only notes you intend to share.', 'Record a finding','? Did people know about the trial?','+ Only five of 42 respondents knew about the trial. | Follow-up survey']
};
