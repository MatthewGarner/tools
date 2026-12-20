// Standalone examples. Edits in one diagram never change another.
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
 'volvelle-distribution':`title: Could Saturday make a loss?
unit: £ per Saturday
-220 = 10%
-80 = 15%
120 = 40%
220 = 25%
320 = 10%`,
 'volvelle-histogram':`title: How long did riders wait?
unit: minutes
start: 0
width: 5
counts: 8 | 24 | 38 | 27 | 13 | 7 | 3 | 0`,
 'volvelle-fan':`title: How could ridership grow?
unit: rides each Saturday
March = 520 | 520 | 520 | 520 | 520
April = 510 | 525 | 540 | 555 | 575
May = 490 | 530 | 565 | 590 | 615
June = 495 | 540 | 585 | 615 | 650
July = 480 | 545 | 600 | 645 | 710
August = 455 | 530 | 610 | 665 | 750`,
 'volvelle-regret':`title: Where should the spare bus go?
max: rides
states: Busy | Quiet | Festival
West = 200 | 60 | 180
East = 140 | 140 | 110
Split = 170 | 105 | 150`,
 'volvelle-calibration':`title: Are the busiest days predictable?
// Yes means at least 500 rides. Predict five days ahead.
10% = 4 / 25
30% = 13 / 40
50% = 21 / 40
70% = 25 / 40
90% = 20 / 25`,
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
? Did people know about the trial?`,
 'volvelle-cascade':`title: Parking permits
aim: Renew from a phone in two minutes
where: Returning residents | First-time applicants
win: Confirm saved details | Complete a new form
capability: Match existing records | Request fresh uploads
system: Track two-minute renewals | Count portal visits`,
 'volvelle-capability':`title: Library skills by branch
columns: North | Central | East
Book repair = 1/2 | 3/2 | 2/2
Audio loans = 2/2 | 1/3 | ?/2
Digitising = 0/3 | 2/2 | 1/2
Home visits = 3/3 | 2/2 | 2/2`,
 'volvelle-allocation':`title: Spring conservation work
unit: ranger days
capacity: Marsh = 18 | Heath = 12 | Dunes = 15
Surveys = 6 | 4 | 4
Habitat work = 9 | 7 | 6
Patrols = 3 | 4 | 2`,
 'volvelle-matrix':`title: Choir rehearsal spaces
scale: 1 .. 5
weights: Sound = 50% | Value = 30% | Travel = 20%
Town hall = 4 | 3 | 5
Arts centre = 3 | 5 | 4
Old mill = 5 | 4 | 5
veto: Old mill | No step-free entrance`,
 'volvelle-causal':`title: Do extra buses attract riders?
exposure: More buses
outcome: Saturday riders
Market day -> More buses
Market day -> Saturday riders
More buses -> Shorter waits
Shorter waits -> Saturday riders`,
 'volvelle-sequence':`title: Who confirms the booking?
actors: Rider | Desk | Driver
Rider -> Desk: Request an accessible seat
Desk -> Driver: Check the ramp
Driver -> Desk: Ramp tested
Desk -> Rider: Confirm the seat`,
 'volvelle-worlds':`title: What might Saturday look like?
x: Demand | Light | Heavy
y: Staffing | Full | Short
A1: Spare capacity | Half empty at noon | Offer day tickets
B1: Busy market | All seats sold | Run an extra bus
A2: Quiet streets | No queue at ten | Combine routes
B2: Long queues | People left behind | Call a partner`,
 'volvelle-options':`title: Can we wait for ticket sales?
as-of: 2027-06-12
Reserve a coach = 2027-06-03 .. 2027-06-14 | £90 deposit | bookings exceed 50
Add a minibus = 2027-06-09 .. 2027-06-20 | £20 fee | bookings exceed 30
Share a route = 2027-06-17 .. 2027-06-23 | no fee | both routes are quiet`,
 'volvelle-stock':`title: How many buses will be ready?
unit: buses
Available this week = 18
+ Repaired = 4
+ Hired = 2
- Due for service = 3
- Returned = 1`,
 'volvelle-behaviour':`title: Are waits getting shorter?
unit: minutes at the stop
series: West | East
March = 16 | 10
April = 18 | 11
May = 15 | 14
June = 11 | 12
July = 8 | 13
August = 7 | 11`,
 'volvelle-intervention':`title: Could we make the last train?
action: Move the last departure ten minutes earlier.
mechanism: Riders have longer to change at the station.
outcome: Fewer people miss the train home.
risk: Late shifts may miss the bus instead.
watch: Count missed connections and unserved shift workers.`,
 'volvelle-hypotheses':`title: Why are evening rides down?
hypotheses: Fare rise | Earlier finish | Roadworks
Daytime demand held steady = - | + | 0
Losses began before works = 0 | 0 | -
Pass holders still travel = + | ? | 0
Stops near factories lost most = ? | + | ?`,
 'volvelle-critical':`title: How soon can we launch?
unit: days
Approve route = 3
Book buses = 2
Train drivers = 4 <- Approve route, Book buses
Print maps = 2 <- Approve route
Brief the team = 1 <- Print maps, Train drivers
Launch = 0 <- Brief the team`
};

export const prompts={
 loop:['Trace a change around a system. Does it compound or push back?', 'Close the loop with the first name. Use +> for a change in the same direction and -> for the opposite. Add a second > for a delay. Each name needs one incoming and one outgoing link.', 'Try crowding', examples['volvelle-loop'],'title: What holds back growth?\nRiders +> Crowding\nCrowding -> Comfort\nComfort +> Riders'],
 fermi:['Break a difficult estimate into smaller, checkable assumptions.', 'Write the result first. Combine two named inputs with +, -, * or / and spaces. Give each input one parent. Use a number, percentage or low .. high range for each leaf. Check the units yourself.', 'Raise uptake', '3% .. 5%', '5% .. 8%'],
 influence:['Separate choices from uncertain events and the outcome that matters.', 'Start each item with chance, decision or value. Add <- and the names it depends on, separated by commas. Inputs to decisions must be known then. Every path ends at a value.', 'Decide before the forecast','decision Dispatch <- Forecast','decision Dispatch'],
 frontier:['Compare two objectives without forcing them into a single score.', 'Start with two axes. Use min: when lower is better or max: when higher is better. List each option with its horizontal and vertical values separated by a comma. Use plain numbers with no grouping marks.', 'Try risk and return',examples['volvelle-frontier'],
  `title: Which service earns its risk?
min: Chance of a loss (%)
max: Expected surplus (£)
Core = 5, 30
Station = 15, 85
Shuttle = 20, 60
Market = 25, 101
Express = 40, 130`,
  {restore:'Restore routes',result:'Station earns £85 on average with a 15% chance of loss. That beats Shuttle on both measures. The frontier uses the supplied estimates.'}],
 boundary:['When would a different option win? Change the chance of a busy day to find out.', 'Use max: for a benefit or min: for a cost. On the chance: line, name both outcomes, with the chance of the first as a percentage or fraction. Enter two to six options, each with its values in the same order. Use one number for a constant. Assume the same chance for each option.', 'Try a quieter day', 'Busy 65%', 'Busy 40%',
  {restore:'Restore 65%',result:'At 40%, West expects 116 rides. East wins with 140. Both expect 140 when the chance of a busy day is exactly 4/7.'}],
 scenarios:['Measure how alternative futures differ from your baseline.', 'Start with a unit. Put your baseline first, then enter each scenario and its value on a new line in the same unit. Give each scenario a distinct name.', 'Raise the baseline','Usual service = 520','Usual service = 700'],
 distribution:['How likely is each outcome? Compare the average with the middle of the distribution.', 'Add a unit. Write one distinct numeric outcome per line, followed by = and its chance. The chances must total exactly 100%. Use up to four decimal places for percentages.', 'Reduce losses', '-220 = 10%\n-80 = 15%', '-220 = 5%\n-80 = 10%\n20 = 10%',
  {restore:'Restore losses',result:'The chance of a loss falls from 25% to 15%. The mean rises by £17 per Saturday.'}],
 histogram:['How many of the 120 riders waited at least 20 minutes?', 'Give the unit, first edge (start) and positive band width. Separate whole counts with | and keep 0 for an empty band.', 'Shorten 12 waits', '27 | 13', '39 | 1',
  {restore:'Restore original waits',result:'Twelve waits move from the 20–25 minute band into the 15–20 minute band. Now 11 riders waited at least 20 minutes, down from 23. We still have 120 riders.'}],
 fan:['How wide is the range of possible futures? Track the median and percentiles over time.', 'Start with a unit. Enter consecutive, equally spaced periods. Give each period three values in order (P10, P50, P90) or five (P10, P25, P50, P75, P90). Separate the values with |.', 'Tighten August range','455 | 530 | 610 | 665 | 750','510 | 565 | 610 | 650 | 685',
  {restore:'Restore August',result:'The August median stays at 610 rides. The gap between P10 and P90 narrows by 120 rides.'}],
 regret:['How much could we miss out on? Compare the gap to the best option in each possible future.', 'Choose max: for a benefit or min: for a cost. Name the unit on that line. List the states, separated by |. Enter the original results for each option in the same order. The diagram calculates regret.', 'Improve West on quiet days','200 | 60 | 180','200 | 120 | 180',
  {restore:'Restore West',result:'West now misses out on at most 20 rides. The split service can still miss out on 35.'}],
 calibration:['When we say 70%, how often are we right? Group forecasts of the same event by the chance we gave it.', 'Use one row per probability. After =, enter the count of yes results / total resolved cases. Use the same rule for yes and comparable lead times. Leave out unresolved cases.', 'Add ten busy days','90% = 20 / 25','90% = 30 / 35',
  {restore:'Remove ten days',result:'Among the 90% forecasts, the observed rate rises from 80% to 85.71%. The other groups stay unchanged.'}],
 waterfall:['What explains the difference between two totals?', 'Start with a unit and an opening amount. Give each change a sign and finish with a label followed by = total. The chart adds the changes in order.', 'Start on time','Late start = -20','Late start = 0',
  {restore:'Restore late start',result:'Recovering those 20 rides takes the total from 545 to 565.'}],
 sensitivity:['Which assumption matters most? A tornado chart puts the widest swings first.', 'Give the base outcome and its unit. Change one assumption at a time, holding the rest fixed. Write each assumption, = and two cases separated by |. Follow each case label with a colon and its calculated outcome in the same unit. Only the span is calculated here.', 'Narrow demand', '420 rides: -80 | 620 rides: 320', '500 rides: 80 | 540 rides: 160',
  {restore:'Restore demand',result:'The Riders span falls from £400 to £80. Fare now has the widest span at £208.'}],
 forecast:['How did our forecasts turn out? Compare each prediction with the result.', 'Set one rule for yes and an as-of date. Forecast the chance of yes before each target day. Keep the same lead time where possible. Add a dated result with evidence once known. Use void with a reason for a day you can’t judge. The score averages squared errors across yes and no results only.', 'Try 518 rides', '489 rides', '489 rides\nresult 2027-03-27 yes on 2027-03-30 | 518 rides',
  {restore:'Remove trial result',result:'27 March met the target. The squared error is (0.65 − 1)² = 0.1225. The mean falls from 0.2175 to 0.19375.'}],
 network:['See which prerequisites hold up the greatest number of steps.', 'Write each step once. Add <- and the steps it needs, separated by commas. Each stage waits for all prerequisites. Circular dependencies need to be resolved before staging.', 'Train without a bus','Train drivers <- Approve route, Book buses','Train drivers <- Approve route'],
 evidence:['Give objections and unanswered questions a place alongside the claim.', 'Put the claim in the title. Begin each finding with + for support, - for a challenge or ? for an open question. Add | followed by the source when known. Include only notes you intend to share.', 'Record a finding','? Did people know about the trial?','+ Only five of 42 respondents knew about the trial. | Follow-up survey'],
 cascade:['Can residents renew in two minutes if they have to find and upload documents?', 'Start with an aim. Follow with where, win, capability and system in that order. At each step give the chosen approach, then | and the alternative you are setting aside.', 'Require fresh uploads','Match existing records | Request fresh uploads','Request fresh uploads | Match existing records',
  {restore:'Reuse records',result:'Requiring new uploads puts the two-minute aim at risk. Check whether confirming saved details still makes sense.'}],
 capability:['Where does the library need training? Which branch still needs an assessment?', 'List the columns separated by |. For each capability, give the current and required level in each column as current/required. Use ? for a missing assessment.', 'Assess East audio loans','?/2','1/2',
  {restore:'Remove assessment',result:'East handles audio loans on an ad hoc basis but needs a repeatable process. The assessment reveals a fifth gap.'}],
 allocation:['Can the rangers cover three sites with 45 days of work and 45 days of capacity?', 'Give a common unit. Name each resource and its capacity, separated by =. Use | between resources. Enter the work assigned to each in the same order.', 'Move three patrol days','Patrols = 3 | 4 | 2','Patrols = 3 | 1 | 5',
  {restore:'Restore patrols',result:'Moving three days of patrols from Heath to Dunes uses the spare days there. All three sites now fit exactly.'}],
 matrix:['Which rehearsal space leads when sound matters most? What if value matters more?', 'Set the scale, then give positive percentage weights totalling 100%. Rate every option in that order, with higher always better. End with any hard exclusions using veto: name | reason.', 'Give value more weight','Sound = 50% | Value = 30%','Sound = 30% | Value = 50%',
  {restore:'Prioritise sound',result:'The arts centre now leads the eligible spaces with 4.2. The old mill scores 4.5 but the lack of step-free access still rules it out.'}],
 causal:['Would adding buses still look useful if you accounted for market days?', 'Name an exposure and an outcome on the first two lines. Add one proposed cause -> effect per line. Match names exactly. Arrows point towards the effect and have no sign.', 'Remove the extra service on market days', 'Market day -> More buses\n', '',
  {restore:'Restore extra service',result:'Market day now affects ridership alone. It no longer explains why more buses ran.'}],
 sequence:['What has to happen before the desk confirms a seat?', 'List the actors on one actors: line, separated by |. Use Sender -> Recipient: message in reading order. Use each actor at least once.', 'Add a delay', 'Driver -> Desk: Ramp tested', 'Driver -> Desk: Ramp blocked\nDesk -> Driver: Try the spare bus\nDriver -> Desk: Ramp tested',
  {restore:'Remove the delay',result:'Two extra messages are needed before the desk can confirm a seat.'}],
 worlds:['Which early signal would change the Saturday plan?', 'Give x: and y: a name and two states separated by |. Label the x states A and B by position, the y states 1 and 2. For each combination write a name, signal and response separated by |.', 'Act before anyone is left behind', 'People left behind', 'Queue reaches 15',
  {restore:'Restore the signal',result:'The partner now gets a call as soon as the queue reaches 15 in the heavy demand, short staffing scenario.'}],
 options:['Will we still have the same choices when the sales figures arrive?', 'Set as-of: to a date. Write each option as Name = first date .. last date | cost to keep open | condition for acting. Both dates count. Use YYYY-MM-DD.', 'Wait five days', 'as-of: 2027-06-12', 'as-of: 2027-06-17',
  {restore:'Return to 12 June',result:'The coach reservation has expired. A shared route opens today and the minibus remains available.'}],
 stock:['See what flows into and out of a single stock over one period.', 'Give a unit and the opening stock. Start each flow with + for an inflow or - for an outflow, then a space, a label and = amount. Use totals over the same period in the stock unit.', 'Delay two repairs', 'Repaired = 4', 'Repaired = 2',
  {restore:'Restore repairs',result:'Four buses enter and four leave. The week closes with the same 18 buses it started with.'}],
 behaviour:['Spot changes in direction or gaps between observations over time.', 'Give a unit. List equally spaced periods with a value for each. To compare up to three series, add series: with names separated by | and give each period the same number of values in order.', 'Try a summer delay','July = 8 | 13','July = 15 | 13',
  {restore:'Remove delay',result:'West rises above East again in July. The August waits are unchanged.'}],
 intervention:['Make an idea testable. Explain how the action might lead to the desired outcome.', 'Use one action:, one or more mechanism: lines in sequence, and one outcome:. List possible side effects with risk: and checks with watch:.', 'Add a check', 'unserved shift workers.', 'unserved shift workers.\nwatch: Compare taxi requests after each shift.',
  {restore:'Remove check',result:'Taxi requests could reveal whether the change shifts costs onto late workers.'}],
 hypotheses:['Challenge different explanations with the same evidence.', 'List two to six explanations on a hypotheses: line separated by |. For each finding, enter a judgement per explanation in order. Use + for support, - for a challenge, 0 for neutral or ? for unknown.', 'Check pass holders','Pass holders still travel = + | ? | 0','Pass holders still travel = + | - | 0',
  {restore:'Restore uncertainty',result:'If pass holders work the same shifts, their steady use challenges the earlier finish as an explanation.'}],
 critical:['Find the tasks that set the earliest finish date.', 'Give a time unit. Enter each task and duration, with 0 for milestones. Add <- followed by any prerequisites, separated by commas. A task waits for all of them to finish. Work can run in parallel.', 'Delay bus booking', 'Book buses = 2', 'Book buses = 5',
  {restore:'Restore booking',result:'Booking uses its one day of slack and adds two days to the plan. Training can now start on day five.'}]
};
