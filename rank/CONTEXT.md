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

## Pounds and weeks

A second mode (`units.js`) plans one pool of effort instead of ranking scores. It
shares the words *settled in*, *settled out* and *contested* with the scores mode
(85% and 15%, applied to percentages as printed) but not their meaning.

**In the plan, in N%**: the share of simulated runs whose *own* plan, built by the
same rule from that run's draws, includes the item. It is not the chance the
central plan's items are delivered, and a left-out item can have a higher share
than a plan item when the two compete for the same weeks.

**Knife-edge** here means contested in that sense (in the plan in 15% to 85% of
runs). It is unrelated to the weight probe above.

**Fits in N% of runs**: the central plan's own set of items, summed over each
run's weeks, is within the capacity. The plan rule never chooses a set that
overflows at the medians, so this is the plan's risk, not a second ranking.

**Value per week** is the rate the plan rule used: an item taken with unfinished
needs counts them in both value and weeks; a prerequisite pulled in for someone
else shows its own (often £0). It is not always value divided by weeks.
