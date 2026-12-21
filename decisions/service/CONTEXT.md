# Service allocation

A busy or quiet Saturday is shared by both allocations. Each split changes
route demand and applies its own seat limits before totals are weighted.
Compare like days. Multiplying the probabilities for two independent
Saturdays would give a different answer. The two West counts identify
the pair at the same total. Changing the fleet starts a new comparison.

The least-regret recommendation must meet every service limit. Its
benchmark for each possible day is the best split at that total that meets
the wait rule alone. Filtering the benchmark by the ride targets as well
would make a single qualifying split look risk-free. A day with zero
probability contributes to neither the average nor the worst regret.

One integer ride target applies to both the mean and the required chance.
A ceiling for the mean alone can overstate what is achievable. Every
proposed change is checked by rerunning the complete search. Trying one
changes only the stated settings. Adopting its allocation is separate.

The note’s named input block is authoritative for reopening a calculation.
Its figures and comparison table are independent snapshots. A reader can
edit those snapshots without silently changing the service assumptions.

The opening comparison asks which split serves the most rides for this
fleet under the wait rule. It deliberately ignores the two ride targets.
Keep every joint leader. The selected timetable can be different, even
outside the wait rule, so inspection cannot imply endorsement. A trial
must have a wait-eligible selection before it can be applied. The
smallest service search below still honours all three limits.

During a trial every calculation uses its inputs. Preserve the entire
live timetable separately inside the same named block and URL fragment.
Reopen by recalculating both, with the trial still pending. A survey
decision is an independent copy of only the wait-eligible splits. It
shares one market chance across all of them. Service counts and both
outcomes stay fixed when that chance changes.

## Several estimates

The base estimate stays live. Up to three explicit alternatives each
retain their four numbers for West busy, West quiet, East and the busy
chance, all measured at four departures per route. Seat count, both
demand gains, target, reliability and waiting limits apply to every row.
A busy chance belongs only to the two possible days within its own row.
There is no distribution over estimates.

Keep the **same split** across all estimates. Taking the largest of the
individual minimum fleets would let us pick the split after learning
which estimate is correct. From the defaults, a 25% busy chance needs
1 West / 3 East at four departures, while an East estimate of 105 at the
base chance needs 2 West / 2 East. Neither passes both. Together they
need 2 West / 3 East.

Choose the smallest qualifying fleet, then minimise regret across every
possible day of every estimate, with the same per-day benchmark as above.
Break ties by the highest minimum average, then the most departures on
the less frequent route, then the fewest West departures. The ordinary
service calculation and its proposed repairs still use the base alone.

A split’s common integer ceiling is its lowest supported target across
the estimates. For each row take the average rounded down, or the quiet
total if the required chance exceeds the busy chance. The quiet total
cannot exceed the average. This can make a different estimate bind than
the one with the lowest average. If no split passes, show the maximum
common ceiling over all wait-eligible splits. A ceiling of zero cannot
yield a valid target. If waits alone exclude every split, there is no
ride ceiling to offer.

Extra estimates appear inside the same authoritative input block in
the full note and the independent demand check. Reopening those inputs
recalculates the results. Editing a displayed table or a chart leaves
the saved assumptions alone.
