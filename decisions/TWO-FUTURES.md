# Compare two possible futures

Use this comparison when the same uncertainty affects several options. A is the current set of inputs. B is one alternative set. Give B a probability `p` only if A and B are mutually exclusive and cover the possibilities you intend to model. The number of grid points and the probabilities inside a decision tree tell us nothing about `p`.

Each option has an expected payoff in A and in B. These can already include uncertain outcomes. Their weighted average is `(1 − p) × A + p × B`. The highest average wins. Use the same unit throughout and express costs as negative payoffs. For points or hours, check that a gain of one unit has the same meaning across options.

The comparison holds the setting fixed while you learn and choose. It assumes you could carry out each option as valued in either setting. If a later choice would require knowing the setting, check that information will be available then. The analysis does not infer how individual outcomes move together, your chance of making a loss, or a preference for avoiding risk.

## Reading the map

Each square recalculates the choice at one combination of inputs. The least worst loss compares the largest gap to the winning payoff for each option across these squares. An impossible square blocks that comparison. A better option may exist between the sampled values.

For an unshared chance with two fixed payoffs, changing just that chance produces a straight line. Compare the options at 0% and 100%, then solve for the intersections on the upper envelope. Other chances stay at their original values. This gives a different question from weighting two complete scenarios.

Review changes before applying a trial. An edit updates only direct, unshared chance estimates in the open note. One undo restores them together. Pins and saved fallbacks stay fixed. To change a calculated input, follow its source. A copied report is independent of subsequent changes to the estimates.

## Is a test worth waiting for?

Perfect information lets you choose the best option in each setting. Its value is the weighted average of those two best payoffs minus the best average available today. It only resolves which setting holds.

For one test, `sensitivity` is the chance of a B report in B and `specificity` the chance of an A report in A. A B report has probability `p × sensitivity + (1 − p) × (1 − specificity)`. Divide the first term by this sum to get the updated probability of B. For an A report use `p × (1 − sensitivity)` and `(1 − p) × specificity`. An impossible report has no updated probability or recommended action.

Choose again after each report. Weight each best payoff by the report probability, then subtract the best payoff today to get the gross gain. Deduct the fee and total cost of waiting once, both in payoff units. The break-even fee equals the gross gain less waiting cost. A negative ceiling means even a free test loses. The report changes what you know. Waiting has a fixed cost and does not change the setting, available options or their payoffs.

## Example and replay

In the [evening example](switch-example.js), A gives extending hours a 60% chance of success and Friday only 80%. Changing just Friday’s chance gives a tie at 62.5%. In B the chances are 75% and 25%. At 40% probability of B, extending hours leads with £560 against £464 for Fridays and £300 for keeping existing hours. Perfect information is worth £84. The test below adds £31.20 before costs. After a £20 fee and £5 for waiting, the gain is £6.20. Choose Fridays after an A report and extend hours after a B report.

Run from the repository root. Omit `--markdown` to inspect the results as JSON.

```sh
node --input-type=module <<'NODE' | node dev/decision-study.mjs --markdown
import {eveningNote} from './decisions/switch-example.js';
const input={kind:'contrast',notes:{Plan:eveningNote},note:'Plan',title:'Should we open in the evening?',
ranges:[{id:'success',row:'Chance',low:0,high:1},{id:'friday-demand',row:'Chance',low:0,high:1}],values:[.75,.25],probability:.4,test:{sensitivity:.8,specificity:.8,fee:20,delay:5}};
console.log(JSON.stringify(input))
NODE
```

The engine compares the decimal inputs before rounding. It identifies every probability interval where each option leads or shares first place, including isolated ties. Use the exact fraction or percentage when displayed chances look identical. The exported note is a fixed comparison. It includes a Volvelle boundary for the immediate options when their names, amounts and probability fit the diagram exactly. Otherwise the note lists the winning intervals as text. Changing the diagram alone leaves the test analysis fixed.
