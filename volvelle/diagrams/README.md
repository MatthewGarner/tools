# Eight Volvelle diagrams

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
| `volvelle-scenarios` | Write `unit:` and at least two `Name = number` rows. Every difference uses the first row as its baseline. Keep all numbers in one unit. |
| `volvelle-sensitivity` | Vary one input at a time. Use `base:` and `unit:`, then give two labelled cases per assumption. The chart ranks the absolute difference between their outcomes. |
| `volvelle-network` | Write a step per line. `Launch <- Permits, Team` needs both earlier steps. Stage equals one plus the latest prerequisite stage. Downstream totals count each reachable step once. Stages carry no durations. |
| `volvelle-evidence` | Write the claim in `title:`. Prefix each observation with `+`, `-` or `?` for support, objection or open question. Append `\| source` for attribution. Evidence stays unweighted. |

Use up to 32 entries, each up to 240 characters, plus an optional `title:`, comments starting with `//`, and the usual `palette:`, `accent:`, `ink:`, `paper:` and local font settings. Copying preserves comments. Select the entire source editor to paste a single Markdown block of the same kind.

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

## Host integration

Import `fences` from `./fences.js` for lightweight registration. For a recognised fence, load `./index.js` and call `mount(element, info, source)`. Here `info` is the one-word language and `source` is the body without delimiters. Call the returned disposer when the host removes the block. This standalone trial stays local. The Obsidian adapter also offers a reviewed edit when the source matches the active note.

`parse(info, source)` returns a model or throws a diagnostic. `caption(model)` returns an accessible description. `render(model, width, mode, measure)` returns SVG, with a minimum width of 260 px. Mode is `light` or `dark`. Pass a text measurement function `(text, font) => width` for precise fitting. Without it the renderer estimates widths. Embed fonts separately for a portable copy. `markdown(info, source)` validates and wraps the source. `readSource(info, input)` unwraps one matching diagram or leaves bare text alone.
