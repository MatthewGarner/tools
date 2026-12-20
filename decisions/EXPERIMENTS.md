# Which test is worth running?

Open [Linked decisions](https://tools.matthewgarner.me/decisions/linked/), then **Compare assumptions → Compare experiments**. Compare one to eight designs against acting now, using the current verified chance and payoffs. The model requires one option with two outcomes and at least one certain alternative. Every design produces one report before choosing. The reading club case uses these same controls. The quick single-test calculator stays available in the reader. For a flat quote, use Setup and leave the sample size blank (`null` in JSON) with zero per item. For a single total delay cost, use one day.

For each design give the sample size, the chance of a correct report **for each true outcome**, setup cost, cost per observation and days to wait. Estimate accuracy for the whole test at that sample size. Changing the count changes the bill. It cannot tell us accuracy without an observation model and a decision rule. Check both rates again whenever the design changes.

## Read the result

For the first report, multiply the starting chance of the first outcome by its correct-report rate. Add the chance of the second outcome times its false-report rate. This sum is the probability of the report. Divide the first product by that sum for the updated chance of the first outcome. Repeat with the opposite report. A report with zero probability has no posterior or action.

Choose the better of the updated option and the best certain alternative. Weight the best responses by their report probabilities and subtract the expected value of acting now. This gives the value of sample information. Deduct setup, sample size × per-observation cost and days × cost per day **once**. A positive net gain favours the test over acting immediately. Compare gains before rounding. All values assume that testing changes only what you know and that delay has a fixed daily cost. Count a delay already included in a fee only once.

The weekend example gives £740 for booking cover now. A quiet report from the quick check lowers the chance of a busy day to about 27.27%, below the switch near 34.21%. Rotate instead. The information adds £58 on average. A £30 fee and £10 for one day leave £18. The longer check adds £159 before costs, then loses £6 after paying £125 and waiting four days at £10 per day. At £2 per day the tests tie. At £28 per day the quick check ties with acting now.

A design’s winning range compares its net gain with every other design and zero as daily cost varies. Hold durations, quality and fees fixed. A break-even fee or duration changes just that input against acting now. These are separate limits.

Plan for one report at the stated sample size. After either report the value of perfect information sets an upper bound on further spending. A cheaper follow-up still needs its own model, including how its results depend on the first test. No sequential stopping rule or benefit from peeking early is assumed.

## Keep the result

Select a test to copy its Markdown brief or assumption map. Place the assumptions yourself in Map. Their probabilities do not establish strength of evidence or importance. The fixed decision tree compares all tests with acting now. Its report branches use the expected value of the chosen response before costs. These are independent copies. Changing inputs or leaving the comparison discards the trial.

## Reproduce it locally

**How this was calculated → Copy test settings** copies the design inputs. Use decimal probabilities in JSON. Provide named Markdown separately, with the exact note name and optional title or decision source to select one calculation.

```js
import {compareExperiments} from './experiment-model.js'

const report = compareExperiments({Plan: markdown}, {
  note: 'Plan', title: 'Weekend cover', dayCost: 10,
  tests: [
    {name: 'Quick check', n: 10, accuracy: 0.8, secondAccuracy: 0.8, setup: 10, perUnit: 2, days: 1},
    {name: 'Longer check', n: 40, accuracy: 0.9, secondAccuracy: 0.9, setup: 5, perUnit: 3, days: 4}
  ]
})
```

Read `action` for `act`, `test` or `tie` and `leaders` for tied or winning test names. Each test has `signals` with posterior, action and `remaining` perfect-information value, plus `winningRates` for daily costs. A null range means the design cannot win or tie, while a null upper endpoint means the range is unbounded. The function reads only the supplied text.

To run the same analysis from the repository, choose **Copy test settings**. Add `"kind": "experiments"`, the `note` and `title` from your decision, and a `notes` object keyed by note name. The [study command](FUTURES.md#run-locally) reads the completed JSON. Run `node dev/decision-study.mjs < request.json`. It outputs one JSON result and reads only the text supplied.
