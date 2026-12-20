# Eleven Volvelle diagrams

[Try the bus service examples](../diagrams.html). The examples use a single-word fence so a Markdown host can pass on the language even when it hides the rest of the opener. Each diagram stands alone. It has no note links or remote dependencies.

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
| `volvelle-fermi` | Put the total first. Each line defines a named leaf or a binary calculation with spaces around `+`, `-`, `*` or `/`. Use numbers, percentages or `low .. high` for leaves. Each factor has one parent so extrema can be combined. Divisors must exclude zero. Bounds have no assigned probability. Use the full Fermi tool for distribution estimates. |
| `volvelle-influence` | Declare each node with `chance`, `decision` or `value`. List inputs after `<-`, separated by commas. Information flowing into a decision must be available when choosing. Each path ends at a value. This shows relationships without inferring probabilities or payoffs. |
| `volvelle-frontier` | Write the horizontal axis then the vertical axis with `min:` or `max:` to set the preferred direction. Add `Name = x, y` rows with plain numbers. An option is dominated if another is at least as good on both axes and strictly better on one. Tied options stay together. The line between frontier points implies no extra options. |
| `volvelle-boundary` | Pick one goal with `min:` or `max:`. Give two outcomes and the chance of the first. Supply an outcome pair per option to see where the best expected value changes. |
| `volvelle-scenarios` | Write `unit:` and at least two `Name = number` rows. Every difference uses the first row as its baseline. Keep all numbers in one unit. |
| `volvelle-waterfall` | Set `unit:` and a starting balance. Each change adds a signed amount. End with `Actual = total` for a calculated balance. Use up to six decimal places and keep balances and changes within ±10¹⁵. |
| `volvelle-sensitivity` | Vary one input at a time. Use `base:` and `unit:`, then give two labelled cases per assumption. The chart ranks the absolute difference between their outcomes. |
| `volvelle-forecast` | Compare repeated predictions against the same `yes:` rule. Give an `as-of:` date, then a forecast date, percentage and target for each prediction. Append results as you learn them. |
| `volvelle-network` | Write a step per line. `Launch <- Permits, Team` needs both earlier steps. Stage equals one plus the latest prerequisite stage. Downstream totals count each reachable step once. Stages carry no durations. |
| `volvelle-evidence` | Write the claim in `title:`. Prefix each observation with `+`, `-` or `?` for support, objection or open question. Append `\| source` for attribution. Evidence stays unweighted. |

Use up to 32 entries, each up to 240 characters, plus an optional `title:`, comments starting with `//`, and the usual `palette:`, `accent:`, `ink:`, `paper:` and local font settings. Copying preserves comments. Select the entire source editor to paste a single Markdown block of the same kind.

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

## Host integration

Import `fences` from `./fences.js` for lightweight registration. For a recognised fence, load `./index.js` and call `mount(element, info, source)`. Here `info` is the one-word language and `source` is the body without delimiters. Call the returned disposer when the host removes the block. This standalone trial stays local. The Obsidian adapter also offers a reviewed edit when the source matches the active note.

`parse(info, source)` returns a model or throws a diagnostic. `caption(model)` returns an accessible description. `render(model, width, mode, measure)` returns SVG, with a minimum width of 260 px. Mode is `light` or `dark`. Pass a text measurement function `(text, font) => width` for precise fitting. Without it the renderer estimates widths. Embed fonts separately for a portable copy. `markdown(info, source)` validates and wraps the source. `readSource(info, input)` unwraps one matching diagram or leaves bare text alone.
