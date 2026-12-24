# Standalone Volvelle diagrams

[Try the worked examples](../diagrams.html). The examples use a single-word fence so a Markdown host can pass on the language even when it hides the rest of the opener. Each diagram stands alone. It has no note links or remote dependencies.

To set typefaces, put any of these lines above the title inside the diagram block. Use one installed family name per line. Values follow the body font unless you give them a separate font.

```text
// volvelle.display-font: Georgia
// volvelle.body-font: Arial
// volvelle.number-font: monospace
```

```volvelle-fermi
title: How many rides on Saturday?
unit: rides per day
Rides = Travellers * Trips
Travellers = Residents * Uptake
Residents = 8,000
Uptake = 3% .. 5%
Trips = 1.5 .. 2
```

The lower limit is 8,000 × 0.03 × 1.5 = 360. The upper limit is 8,000 × 0.05 × 2 = 800. The displayed estimates round to seven significant digits. Keep full precision in source. The unit describes the result. The author checks units and scale.

| Fence | Grammar and interpretation |
| --- | --- |
| `volvelle-loop` | Use one link per line. `A +> B` moves B in the same direction as A. `B -> A` moves A in the opposite direction. Add a second `>` for a delay. Close one loop. An odd number of reversals makes it balancing. The signs describe a hypothesis. |
| `volvelle-fermi` | Put the total first. Each line defines a named leaf or a binary calculation with spaces around `+`, `-`, `*` or `/`. Use numbers, percentages or `low .. high` for leaves. A letter or `%` on the second number covers both, as in `800 .. 900k`. Each factor has one parent so extrema can be combined. Divisors must exclude zero. Bounds have no assigned probability. Use the full Fermi tool for distribution estimates. |
| `volvelle-influence` | Declare each node with `chance`, `decision` or `value`. List inputs after `<-`, separated by commas. Information flowing into a decision must be available when choosing. Each path ends at a value. This shows relationships without inferring probabilities or payoffs. |
| `volvelle-frontier` | Write the horizontal axis then the vertical axis with `min:` or `max:` to set the preferred direction. Add `Name = x, y` rows with plain numbers. An option is dominated if another is at least as good on both axes and strictly better on one. Tied options stay together. The line between frontier points implies no extra options. |
| `volvelle-boundary` | Pick one goal with `min:` or `max:`. Give two outcomes and the chance of the first. Supply an outcome pair per option to see where the best expected value changes. |
| `volvelle-scenarios` | Write `unit:` and at least two `Name = number` rows. Every difference uses the first row as its baseline. Keep all numbers in one unit. |
| `volvelle-waterfall` | Set `unit:` and a starting balance. Each change adds a signed amount. End with `Actual = total` for a calculated balance. Use up to six decimal places and keep balances and changes within ±10¹⁵. |
| `volvelle-distribution` | Enter exact outcomes and their probabilities. The total must equal 100%. |
| `volvelle-histogram` | Count observations in equal-width bands. Give the first lower edge, the width and a count for every band. |
| `volvelle-fan` | Give P10, P50 and P90 for each equally spaced period. Optionally include P25 and P75. |
| `volvelle-regret` | Set one goal, then give the outcomes of each option in every state. Each regret compares against the best choice in that state. |
| `volvelle-calibration` | Group comparable predictions by their probability. For each group, give the number of yes results and the total resolved. |
| `volvelle-sensitivity` | Vary one input at a time. Use `base:` and `unit:`, then give two labelled cases per assumption. The chart ranks the absolute difference between their outcomes. |
| `volvelle-forecast` | Compare repeated predictions against the same `yes:` rule. Give an `as-of:` date, then a forecast date, percentage and target for each prediction. Append results as you learn them. |
| `volvelle-network` | Write a step per line. `Launch <- Permits, Team` needs both earlier steps. Stage equals one plus the latest prerequisite stage. Downstream totals count each reachable step once. Stages carry no durations. |
| `volvelle-evidence` | Write the claim in `title:`. Prefix each observation with `+`, `-` or `?` for support, objection or open question. Append `\| source` for attribution. Evidence stays unweighted. |
| `volvelle-cascade` | Set an aim. Give a choice and a forgone alternative for the scope, approach, capability and management system. |
| `volvelle-capability` | Compare current and required skill levels across teams, stages or periods. Keep unknowns explicit. |
| `volvelle-allocation` | Set a capacity per resource. Add assigned work in one shared unit to see spare capacity and overruns. |
| `volvelle-matrix` | Give preference ratings on a common scale with explicit weights. Name any vetoed options and the reasons separately. |
| `volvelle-causal` | Start with `exposure:` and `outcome:`. Each `A -> B` proposes that A affects B. Supply a connected graph without cycles. This arrow has no sign. |
| `volvelle-sequence` | List two to six names with `actors: A \| B`. Write `A -> B: message` once per exchange. Use every actor. Only the order of events is encoded. |
| `volvelle-worlds` | Use `x: factor \| A \| B` and `y: factor \| 1 \| 2`. For each of `A1:`, `B1:`, `A2:` and `B2:` write `name \| observable signal \| response`. Letters and digits refer to the order of the states. |
| `volvelle-options` | Begin with `as-of:`. For each choice use `Name = first .. last \| holding cost \| condition`. Dates use `YYYY-MM-DD`. Both endpoints count. Costs are descriptive and never summed. |
| `volvelle-stock` | Start with a `unit:` and an opening stock. Enter amounts added and removed during one period. |
| `volvelle-behaviour` | Give a `unit:` and equally spaced observations for one to three series in the same unit. |
| `volvelle-intervention` | Explain an `action:` with a `mechanism:` and an `outcome:`. Add a `risk:` or a `watch:` line to make the claim testable. |
| `volvelle-hypotheses` | Name explanations on a `hypotheses:` line. Record one judgement per explanation for each piece of evidence. |
| `volvelle-critical` | Set a `unit:` of time. Write `Task = duration <- A, B` to schedule work after both prerequisites finish. |

Use up to 32 entries, each up to 240 characters, plus an optional `title:`, an optional `note:`, comments starting with `//`, and the usual `palette:`, `accent:`, `ink:`, `paper:` and local font settings. Histogram `counts:` lines can use up to 512 characters. Copying preserves comments. Select the entire source editor to paste a single Markdown block of the same kind.

## The line under a diagram

Each diagram ends with a sentence on how to read it. Write `note: Your own words` to replace it or `note: off` to leave it out. Some of those sentences explain a mark, such as which band of a fan chart is P10 to P90. If you remove one, say it in the surrounding text.

## Decision boundary

When would a different option win? The [decision boundary](../diagrams.html#boundary) varies one shared probability. Use the [trade-off frontier](../diagrams.html#frontier) to compare two separate objectives.

```volvelle-boundary
title: Which route should we run?
max: rides
chance: Busy 65% | Quiet
West = 200 | 60
East = 140 | 140
```

The day must be either Busy or Quiet, whichever route runs. Each option lists its values in that order. A single value such as `East = 140` applies in both cases. Compare two to six options in the same unit. Use `min:` to minimise cost or delay. Negative values are allowed. Enter up to 15 digits per value, including at most nine decimal places.

If p is the chance of a busy day, West expects 200p + 60(1 − p) rides. At 65% that gives 151, ahead of East’s 140. The lines meet when 60 + 140p = 140, so p = 4/7. East wins below that point and West above. **Try tie at 4/7** uses the exact fraction. At 57.14% East still wins by 0.004 rides. The slider tries whole percentages. **Keep chance** updates the local draft in one undoable edit. **Discard trial** restores the previous picture.

The chart draws the best expected value in bold. A filled dot shows the selected chance. Rings mark where options meet for first place, including ties at the endpoints. Identical lines can share an interval. Crossings that leave the best choice unchanged have no effect. The table preserves exact thresholds even when they overlap on screen. `≈` marks rounded values. Enter a chance from `0%` to `100%` with up to ten decimal places, or a fraction from `0/1` to `1/1`. The comparison assumes expected value is the objective. Consider risk, capacity and other constraints separately.

## Sensitivity chart

```volvelle-sensitivity
title: What moves our surplus?
unit: £ per Saturday
base: 120
Riders = 420 rides: -80 | 620 rides: 320
Fare = £1.80: 16 | £2.20: 224
Crew cost = £380: 180 | £530: 30
Extra trips = 1 trip: 70 | 2 trips: 20
```

The [tornado chart](../diagrams.html#sensitivity) starts from 520 rides at £2 each, less £920 in costs including £440 for the crew. That leaves £120. With 420 rides the service loses £80. With 620 rides it earns £320. The span is £400. The last row assumes each extra trip costs £50 with no extra fares. Both outcomes are below the base.

Calculate each outcome separately, changing only the named input. Use one common outcome unit. State the base assumptions in comments if useful. Use plain numbers with at most nine decimal places. All outcomes must fit in 15 digits at the shared precision. The labels describe your inputs. They stay with their outcomes, even when higher inputs mean lower results. The base line uses the same scale throughout.

Ties retain source order. Equal outcomes share a point. A wide bar can reflect a wider range of inputs. It tells you nothing about the likelihood of either case or the effect of varying assumptions together.

## Forecast record

Each Monday the scheduler predicts the chance of a busy Saturday. The [forecast record](../diagrams.html#forecast) keeps the original estimates beside the signed counts.

```volvelle-forecast
title: Did we reach 500 rides?
as-of: 2027-03-30
yes: At least 500 boardings on the target day in the signed depot log.

forecast 2027-03-01 80% for 2027-03-06
forecast 2027-03-08 35% for 2027-03-13
forecast 2027-03-15 70% for 2027-03-20
forecast 2027-03-22 65% for 2027-03-27
forecast 2027-03-29 55% for 2027-04-03

result 2027-03-06 yes on 2027-03-08 | 524 rides
result 2027-03-13 no on 2027-03-15 | 463 rides
result 2027-03-20 no on 2027-03-22 | 489 rides
```

Use one measurable rule and comparable lead times. Enter up to 32 forecasts, one per target date, made before that day. Give the chance of yes from 0% to 100% with up to two decimal places. `as-of:` is the review date. It determines which missing results are open, due or overdue, even when you reopen the file years later.

Keep the original forecast. Choose **Record result** or append `result 2027-03-27 yes on 2027-03-30 | 518 rides`. The first date identifies the target. The second is when you recorded the evidence, on or after the target. An entry after the review date requires advancing `as-of:`. The controls do this for you. If the depot lost a log, record `void` with the reason. An overdue entry stays unscored until resolved. Keep a dated copy if you need to audit revisions to the source.

The binary Brier score averages (probability − outcome)² over yes and no results, equally weighted. Yes counts as 1 and no as 0. In the example, (0.8 − 1)², (0.35 − 0)² and (0.7 − 0)² give 0.04, 0.1225 and 0.49. Their mean is 0.2175. Adding the 27 March result brings the mean to 0.19375. Zero is perfect. Predicting 50% every time scores 0.25. A few results cannot establish calibration, and missing results may bias the score.

## Probability distribution

```volvelle-distribution
title: Could Saturday make a loss?
unit: £ per Saturday
-220 = 10%
-80 = 15%
120 = 40%
220 = 25%
320 = 10%
```

In this [distribution](../diagrams.html#distribution), 25% of the probability lies below zero. The mean of £101 sums each amount multiplied by its chance. The median £120 is the first outcome where the running total reaches or exceeds 50%. Bar lengths are relative to the largest probability.

Use 1–32 distinct amounts. Enter all chances explicitly, with up to four decimal places before %. A rounded total such as 99.9999% produces an error. Distribution, fan and regret amounts support up to six decimal places and 15 digits at the precision of the most precise amount.

## Histogram

[How long did riders wait?](../diagrams.html#histogram) The 120 recorded waits are grouped in five-minute bands.

```volvelle-histogram
title: How long did riders wait?
unit: minutes
start: 0
width: 5
counts: 8 | 24 | 38 | 27 | 13 | 7 | 3 | 0
```

Exactly 20 minutes belongs in the band from 20 up to 25. Add the counts from that band onwards to see how many riders waited at least 20 minutes. Here that’s 13 + 7 + 3 + 0 = 23. A wait of exactly 40 minutes would count in the last band.

Give the measured `unit:`, the first lower edge in `start:`, a positive `width:` and one `counts:` line. Each band includes its lower edge. Only the final band includes its upper edge. Supply one whole count per band in increasing order of the edges. Enter `0` to retain an empty band. Use 1 to 32 bands with 1 to 1,000,000,000 observations in total.

Write the start and width as plain decimals with up to nine fractional places. Keep all edges within ±10¹⁵. The chart shows exact counts. On a narrow screen it can turn sideways or number the bands from 1.

Grouped counts cannot tell us the precise median or mean, or how many riders waited exactly 20 minutes. Keep the original measurements for those questions. Use a [probability distribution](../diagrams.html#distribution) when you know the probability of each exact outcome.

## Fan chart

```volvelle-fan
title: How could ridership grow?
unit: rides each Saturday
March = 520 | 520 | 520 | 520 | 520
April = 510 | 525 | 540 | 555 | 575
May = 490 | 530 | 565 | 590 | 615
June = 495 | 540 | 585 | 615 | 650
July = 480 | 545 | 600 | 645 | 710
August = 455 | 530 | 610 | 665 | 750
```

The [August forecast](../diagrams.html#fan) gives a median of 610 rides. The P10–P90 range is 455 to 750. The inner band shows P25–P75. The fan connects supplied percentiles at 2–32 equally spaced periods. It makes no prediction about an individual path staying inside a band throughout. Use the same three or five ordered percentiles in each period.

## Regret matrix

```volvelle-regret
title: Where should the spare bus go?
max: rides
states: Busy | Quiet | Festival
West = 200 | 60 | 180
East = 140 | 140 | 110
Split = 170 | 105 | 150
```

On a busy day the best option carries 200. A split carries 170 so its regret is 30. Its largest shortfall is 35 in the quiet state. West could miss out on 80 rides and East on 70. The [matrix](../diagrams.html#regret) highlights Split because its worst regret is smallest. All tied choices are shown.

Use 2–12 states and 2–31 options. Write outcomes in state order. With `max:` each cell is the state maximum minus the option’s result. With `min:` subtract the state minimum from the result. No probability weighting is used.

## Calibration plot

```volvelle-calibration
title: Are the busiest days predictable?
// Yes means at least 500 rides. Predict five days ahead.
10% = 4 / 25
30% = 13 / 40
50% = 21 / 40
70% = 25 / 40
90% = 20 / 25
```

The [plot](../diagrams.html#calibration) compares a predicted chance with the observed fraction of yes results. The 70% group met the target 25 times out of 40, or 62.5%. Below the diagonal, the event occurred less often than predicted.

Enter 1–32 distinct probabilities with up to four decimal places before %. Each count must be a whole number. Use 1–1,000,000,000 resolved predictions per group. Omit unresolved and void cases. The overall observed rate divides all yes results by all resolved cases. Small groups, missing results and incompatible forecast criteria can make a pattern misleading.

## Strategy choice cascade

[Renewing a permit](../diagrams.html#cascade) should take two minutes on a phone. Can the team keep that promise if it requires a fresh document upload?

```volvelle-cascade
title: Parking permits
aim: Renew from a phone in two minutes
where: Returning residents | First-time applicants
win: Confirm saved details | Complete a new form
capability: Match existing records | Request fresh uploads
system: Track two-minute renewals | Count portal visits
```

Write one aim, then four choices in order. Each pair reads **choose | set aside**. The first choice sets the scope, the second explains how to succeed there, the third names a capability the approach needs and the fourth names a way to manage it. Give two distinct alternatives at every step.

Read back up from the measure. Tracking two-minute renewals tests the aim directly. Counting visits alone cannot tell us if the service is quick. The author supplies the links between choices. The figure leaves the judgement of whether they hold together to the reader.

## Capability heatmap

[Library branches](../diagrams.html#capability) compare their current skills with what each branch needs. A cell reads **current / required**.

```volvelle-capability
title: Library skills by branch
columns: North | Central | East
Book repair = 1/2 | 3/2 | 2/2
Audio loans = 2/2 | 1/3 | ?/2
Digitising = 0/3 | 2/2 | 1/2
Home visits = 3/3 | 2/2 | 2/2
```

Give 1 to 6 columns such as teams, stages or periods, and 1 to 16 capability rows. In each cell use levels 0 (absent), 1 (ad hoc), 2 (repeatable) and 3 (reliable). Levels are ordered judgements. Avoid averaging them across teams.

A triangle marks a shortfall. Its cell shade depends on the number of levels missing. A tick means the current level reaches or exceeds the target. For an unassessed skill use `?` before the slash and keep the target. East’s audio lending is unknown, so the chart counts four gaps and one unknown. Assessing that skill at level 1 reveals a fifth gap.

## Resource allocation

[The conservation team](../diagrams.html#allocation) has 45 ranger days for 45 days of work. Will the rota fit?

```volvelle-allocation
title: Spring conservation work
unit: ranger days
capacity: Marsh = 18 | Heath = 12 | Dunes = 15
Surveys = 6 | 4 | 4
Habitat work = 9 | 7 | 6
Patrols = 3 | 4 | 2
```

Choose one unit and define 1 to 6 separate resource limits on the capacity line. Give 1 to 16 work items with one amount per resource in header order. Use explicit zeroes for unused resources. Enter non-negative plain amounts with up to six decimal places. Each column’s limits, amounts and totals must fit in 15 digits at that column’s shared decimal precision.

Each total sums the work in that column. Subtract it from the limit to find spare capacity. A negative balance is the amount over capacity. The tick marks each limit. Bars share a scale unless a resource would be too small to read. In that case a note explains that the bars use separate scales. Heath needs 4 + 7 + 4 = 15 days against 12 available. Dunes has 3 spare. Moving 3 patrol days to Dunes fits all three limits, if the team can move that work. The figure never transfers capacity between resources.

## Weighted decision matrix

[The choir](../diagrams.html#matrix) needs a rehearsal space everyone can enter. Sound quality matters, but it cannot compensate for inaccessible steps.

```volvelle-matrix
title: Choir rehearsal spaces
scale: 1 .. 5
weights: Sound = 50% | Value = 30% | Travel = 20%
Town hall = 4 | 3 | 5
Arts centre = 3 | 5 | 4
Old mill = 5 | 4 | 5
veto: Old mill | No step-free entrance
```

Set a common inclusive scale with two increasing whole limits between 0 and 100. Use 2 to 6 criteria with positive percentage weights totalling exactly 100%. Weights allow two decimal places. Give 2 to 12 options with one whole rating per criterion in order. Higher always means better. Turn cost or travel time into a preference rating before entering it.

Each score adds the products of ratings and weights. Town hall scores 4 × 0.5 + 3 × 0.3 + 5 × 0.2 = 3.9. The old mill scores 4.7 but lacks step-free access. Place each hard veto after the options as `veto: exact option name | reason`. Give at most one veto per option. The author checks this requirement separately from the ratings.

A veto leaves the score intact and excludes the option. The highest remaining score leads. Equal leaders tie. The figure distinguishes one eligible option from none. Weights describe the trade-offs you accept. Check whether it makes sense for a higher rating on one criterion to offset a lower rating on another.

## Causal graph

```volvelle-causal
title: Do extra buses attract riders?
exposure: More buses
outcome: Saturday riders
Market day -> More buses
Market day -> Saturday riders
More buses -> Shorter waits
Shorter waits -> Saturday riders
```

A shared cause can influence both the exposure and the outcome through separate paths. Examine the assumptions behind each arrow before attributing an effect. Remove `Market day -> More buses`. Market day now affects ridership alone. It no longer explains why more buses ran.

## Event sequence

```volvelle-sequence
title: Who confirms the booking?
actors: Rider | Desk | Driver
Rider -> Desk: Request an accessible seat
Desk -> Driver: Check the ramp
Driver -> Desk: Ramp tested
Desk -> Rider: Confirm the seat
```

The same actors can hand work back and forth. Follow the numbered arrows in order. The distance between messages carries no timing information. Try switching to the spare bus before the driver confirms the ramp. Two extra messages are needed before the desk can confirm a seat.

## Scenario matrix

```volvelle-worlds
title: What might Saturday look like?
x: Demand | Light | Heavy
y: Staffing | Full | Short
A1: Spare capacity | Half empty at noon | Offer day tickets
B1: Busy market | All seats sold | Run an extra bus
A2: Quiet streets | No queue at ten | Combine routes
B2: Long queues | People left behind | Call a partner
```

The signals help you tell four situations apart. Responses describe what you would do in each situation. The axes need no probabilities. Replace `People left behind` with `Queue reaches 15`. The partner now gets a call as soon as the queue reaches 15 in the heavy demand, short staffing scenario.

## Option windows

```volvelle-options
title: Can we wait for ticket sales?
as-of: 2027-06-12
Reserve a coach = 2027-06-03 .. 2027-06-14 | £90 deposit | bookings exceed 50
Add a minibus = 2027-06-09 .. 2027-06-20 | £20 fee | bookings exceed 30
Share a route = 2027-06-17 .. 2027-06-23 | no fee | both routes are quiet
```

An option is available through its closing date. Compare the cost of keeping each choice open with the evidence you expect before its deadline. Move `as-of:` to 17 June. The coach reservation has expired. A shared route opens today and the minibus remains available.

## Stock and flow

```volvelle-stock
title: How many buses will be ready?
unit: buses
Available this week = 18
+ Repaired = 4
+ Hired = 2
- Due for service = 3
- Returned = 1
```

The [weekly balance](../diagrams.html#stock) is 18 + 6 − 4 = 20 buses. A flow is the total added or removed during that period. If the input is a daily rate, multiply by the number of days before adding it. The diagram makes no assumptions about timing within the week or how future flows will behave.

Use a signed opening balance and at least one flow. Put the direction before the name and a non-negative amount after `=`. A negative closing balance is allowed. For this diagram, the time series and the critical path, use up to six decimal places and 15 digits at their common precision, including calculated totals.

## Behaviour over time

```volvelle-behaviour
title: Are waits getting shorter?
unit: minutes at the stop
series: West | East
March = 16 | 10
April = 18 | 11
May = 15 | 14
June = 11 | 12
July = 8 | 13
August = 7 | 11
```

[West and East](../diagrams.html#behaviour) are measured in minutes on the same scale. West goes from the longer wait in May to the shorter one in June. The connecting lines make the change visible. They cannot tell us the exact day the two lines crossed.

For a single series omit `series:` and give one value per period. For a comparison give up to three names separated by `|` and keep the values in that order. Give at least two observations at equal intervals. The chart follows source order without sorting dates or filling gaps.

## Intervention map

```volvelle-intervention
title: Could we make the last train?
action: Move the last departure ten minutes earlier.
mechanism: Riders have longer to change at the station.
outcome: Fewer people miss the train home.
risk: Late shifts may miss the bus instead.
watch: Count missed connections and unserved shift workers.
```

[Moving the bus](../diagrams.html#intervention) could improve connections for some riders while making the service unusable for others. Write one action and one desired outcome. Put the proposed mechanism between them, using multiple `mechanism:` lines in sequence if needed. Repeat the optional `risk:` and `watch:` lines to name other harms and measures to check. The arrows are hypotheses about causes.

## Competing hypotheses

```volvelle-hypotheses
title: Why are evening rides down?
hypotheses: Fare rise | Earlier finish | Roadworks
Daytime demand held steady = - | + | 0
Losses began before works = 0 | 0 | -
Pass holders still travel = + | ? | 0
Stops near factories lost most = ? | + | ?
```

[Compare the explanations](../diagrams.html#hypotheses) against the same findings. If losses began before roadworks, that challenges roadworks as the original cause. The same observation may tell us nothing about fares.

List two to six distinct explanations separated by `|`. Give one symbol for each explanation in the same order. Use `+` for support and `-` for a challenge. Use `0` for a finding you judge neutral and `?` when you cannot yet judge. The diagram gives no overall score. One reliable contradiction can matter more than several weak signs of support.

## Critical path

```volvelle-critical
title: How soon can we launch?
unit: days
Approve route = 3
Book buses = 2
Train drivers = 4 <- Approve route, Book buses
Print maps = 2 <- Approve route
Brief the team = 1 <- Print maps, Train drivers
Launch = 0 <- Brief the team
```

The [launch](../diagrams.html#critical) takes at least eight days. Training starts after the later of approval and booking, at day three. It finishes at day seven. Maps are ready on day five, so they have two days of slack before briefing must start. Booking can slip one day with no effect on launch.

Durations must be non-negative. Use zero for milestones. Name prerequisites after `<-`, separated by commas. For each task, the earliest start is the latest finish of its prerequisites or zero if there are none. The finish is the start plus duration. The project ends when all tasks finish.

Work backwards from that end. For each task, take the latest allowable start of every direct successor. The smallest of those times sets the task’s latest finish. A task with no successors can finish at the project end. Subtract the duration to find its latest start. Slack is latest start minus earliest start. Zero slack marks a critical task, including ties and parallel critical paths. The calculation assumes parallel capacity and one time scale. It makes no allowance for holidays, resource conflicts or uncertainty in durations.

## Risk and return

```volvelle-frontier
title: Which service earns its risk?
min: Chance of a loss (%)
max: Expected surplus (£)
Core = 5, 30
Station = 15, 85
Shuttle = 20, 60
Market = 25, 101
Express = 40, 130
```

Open the [trade-off frontier](../diagrams.html#frontier) and choose **Try risk and return**. Define risk explicitly. Here it means the percentage chance of losing money in one Saturday. Return means expected surplus for that Saturday. Supply both estimates for each option. Station dominates Shuttle because its chance of loss is lower and its return is higher. Choosing between Station and Market still depends on how much risk is acceptable.

## Host integration

Import `fences` from `./fences.js` for lightweight registration. For a recognised fence, load `./index.js` and call `mount(element, info, source)`. Here `info` is the one-word language and `source` is the body without delimiters. Call the returned disposer when the host removes the block. This standalone trial stays local. The Obsidian adapter also offers a reviewed edit when the source matches the active note.

`parse(info, source)` returns a model or throws a diagnostic. `caption(model)` returns an accessible description. `render(model, width, mode, measure)` returns SVG, with a minimum width of 260 px. Mode is `light` or `dark`. Pass a text measurement function `(text, font) => width` for precise fitting. Without it the renderer estimates widths. Embed fonts separately for a portable copy. `markdown(info, source)` validates and wraps the source. `readSource(info, input)` unwraps one matching diagram or leaves bare text alone.
