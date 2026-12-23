# Rank stability

Rank is a sensitivity review for an authored WSJF-style priority order. It
perturbs the stated criterion weights and item scores, then shows how often
each initiative enters the chosen top-*k*. It is not a forecast, evidence
store, delivery plan, or decision recommendation.

## Language

**Settled place**: an item that remains in the chosen top-*k* in at least 85%
of the simulation runs under the authored wobble. It means the ranking is
stable under those assumptions, not that the item should be funded. "The top *k*
is settled" is a claim about the set: *k* items clear the line and one exact group
of *k* wins in at least 85% of runs. Items with exactly equal scores share the
places they occupy.

**Contested place**: a top-*k* place whose membership changes under the
authored wobble. Resolve it with strategy, sequencing, or better inputs; the
simulation must not manufacture a winner.

**Weight wobble**: the stated 90% uncertainty interval applied to criterion
weights. It is multiplicative: a wobble of 50 means each weight is up to 1.5×
larger or smaller (÷1.5 to ×1.5), not ±50%. It represents disagreement about relative importance, not a
probability that a criterion is true.

**Score wobble**: the stated perturbation applied to initiative scores. It
expresses imprecision in the authored scorecard, not delivery or outcome risk.

**Knife edge**: an item whose deterministic rank changes after a ±10% change
to one criterion weight. It is a local fragility probe, distinct from the
Monte Carlo top-*k* probability.

## Personal preferences

An option such as a job offer has no effort estimate. The divisor stays at
one, including in every simulation. Weighting favours larger ratings. Divide
the weighted sum by the sum of the weights to display a score out of ten.
Zero total weight leaves no meaningful score. Check any non-negotiable
requirements separately before comparing the remaining options.

The optional Volvelle matrix shows the stated ratings with proportional
weights. The optional allocation shows only the selected work at median
effort. Both are snapshots. The full table and comparison link carry the
assumptions and the simulation. If a snapshot would need to round inputs or
drop rows, copy the complete Markdown table and link alone.

## What could change this?

The preview holds all other inputs fixed. For a preference weight it checks
first place at every non-negative weight with a positive total. A crossing
between two lower-ranked options is irrelevant. Ties at boundaries count,
including a weight of zero that the multiplicative trials cannot reach.
For capacity it reruns the central search with the same medians and needs.
Neither preview reruns uncertainty trials. The two Markdown links carry the
active table only, excluding pasted orders and the other scoring method.

## Pounds and weeks

A second mode (`units.js`) plans one pool of effort instead of ranking scores. It
shares the words *settled in*, *settled out* and *contested* with the scores mode
(85% and 15%, applied to percentages as printed) but not their meaning.

**The plan** is the set of items worth the most a year that fits in the capacity,
closed under needs (an item is in only if everything it needs is in). Ties go to
fewer weeks, then the earlier row. It is found by branch and bound with a node cap
(`SEARCH_NODE_CAP`); a search that hits the cap keeps the best set found and is
counted, and the footnote says how many of the 8,000 runs were cut short. The old
rule, taking items strictly by value per week while they fit, survives only to
write the "why not the obvious order" sentence. Rows are still *ordered* by value
per week.

**In the plan, in N%**: the share of simulated runs whose *own* plan, built by the
same rule from that run's draws, includes the item. It is not the chance the
central plan's items are delivered, and a left-out item can have a higher share
than a plan item when the two compete for the same weeks.

**Knife-edge** here means contested in that sense (in the plan in 15% to 85% of
runs). It is unrelated to the weight probe above.

**Fits in N% of runs**: the central plan's own set of items, summed over each
run's weeks, is within the capacity. The plan never chooses a set that
overflows at the medians, so this is the plan's risk, not a second ranking.

**Medians, not averages.** The central plan uses the median of each range. Tree and
Bets use averages. In December 2026 averages were tried here on 1,200 random tables:
for value alone they finished at most 0.4% more value by the deadline, and for value
and weeks between nothing and 3% less, though those plans fitted more often (70% of
runs against 53% to 63%). So medians stay, and the method text says what they mean.

**Value per week** is the rate used to order the plan's rows: an item taken with unfinished
needs counts them in both value and weeks; a prerequisite pulled in for someone
else shows its own (often £0). It is not always value divided by weeks.
