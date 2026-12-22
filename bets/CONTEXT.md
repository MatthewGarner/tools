# Bets

Bets is the suite's portfolio-allocation context. Its canonical executable
vocabulary is the parsed model in `parse.js` and simulated result in `engine.js`.

## Language

**Bet**:
A concurrent allocation with a stake, a marginal success-odds range, a payoff
range and optionally a kill criterion. _Avoid_: Decision, roadmap item.

**Portfolio**:
The set of Bets whose realised outcomes are summed. Its loss reading depends on
the declared outcome scenario; it is not the expected value of one Bet.

**Independent baseline**:
The scenario in which every Bet resolves from its own random draw while retaining
its authored marginal odds. This is the existing model, not a claim about reality.

**Shared-outcome stress**:
The maximum-positive-co-movement scenario compatible with each Bet's authored
marginal odds: one shared draw resolves every Bet. It is a stress reading, not a
correlation coefficient or a causal dependency graph.

**Median outcome**:
The P50 of realised Portfolio outcomes. _Avoid_: Net EV. When the middle of the
outcome distribution has an empty stretch (typically one large bet winning or
losing on the shared draw), the median is not a stable figure, so it is shown as
the two values either side of that stretch ("P50 −300 or −144"), never a point.

**Average outcome**:
The mean of realised Portfolio outcomes: the sum of every Bet's average return.
Both scenarios share it, because linking wins and losses moves the spread, not
the mean. A few large payoffs can make it positive while most runs lose.

**Worst 5% average**:
The mean of the lowest 5% of Portfolio outcomes, reported for each scenario. It
shows a rare large loss that P10 to P90 leaves out. _Avoid_: worst case, maximum loss.

**Kill criterion**:
The authored condition that says when a Bet should stop. It is an audit of one
Bet, not a probability input.

**Funding choice**:
A temporary selection maximises the sum of mean net returns under a firm stake
cap. Each ranged stake needs an explicit fixed commitment. A prerequisite buys
another position in the same set regardless of how either bet resolves. The
board’s median EV and both simulated loss rates remain separate readings.

A funding note records a past comparison. Only the two adjacent original input
blocks reopen a new trial. The chosen subset, reasoning and simulated readings
are independent of those inputs. Each prerequisite uses the original row number
and checks both group and name before the trial can run.

## Projections

**Allocation Field (Board)** is the editing and review surface: every Bet stays
in source order, with its P10–P90 range and P50 on one outcome scale. It answers
which positions exist and how their exposures compare.

**Allocation Plane (Quadrant)** is a portfolio-shape lens: probability, P50
outcome, stake, uncertainty and a missing kill are geometric facts. It does not
replace Board for editing or hide a Bet.

**Presentation export** is one selected, five-second Allocation Field with the
same two outcome readings and the same shared portfolio ranges. It names its
selection and directs exhaustive detail to native SVG; it must not regress to a
card grid.

The model recommendation maximises expected net return. A person may choose another feasible set under the same rules. Recorded choices are distinct from required positions. Recalculating uses the open trial, while reviewing uses the recorded set and checks its original terms, including the alternatives.

A funding review compares cumulative outcomes for **resolved funded bets only**.
Blank receipts keep both sides of a bet pending, including its stake. Zero
receipts resolve a bet with no return. An overrun reduces net return. The
forecast remains as recorded, and no outcome is inferred for an alternative.
