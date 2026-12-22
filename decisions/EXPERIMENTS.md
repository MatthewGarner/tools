# Which test is worth running?

Start from the decision in [Linked decisions](https://tools.matthewgarner.me/decisions/linked/). You can also use **Compare assumptions → Compare experiments**. Compare one to eight tests with acting now. Each test produces one report before you choose. Prices use the current verified inputs.

- One uncertain option can have two or more named outcomes alongside certain alternatives.
- Several uncertain options need the same two outcomes. Give each the **same live probability link on the same named outcome** and `p=rest` on its sibling. Matching percentages, pins or names alone cannot establish a common event. Only use this model if one true state determines all the payoffs and a report updates every option together.
- Use the decision’s unit for every cost. For a flat quote, enter the amount in Setup, leave sample size blank (`null` in JSON) and set per item to zero. For a total waiting cost, use one day. The quick `test:` instruction in the Volvelle reader remains limited to one uncertain option and one certain alternative with a maximised benefit.

For each design give the sample size, setup cost, cost per observation and days to wait. Estimate report probabilities for the **whole test at that sample size**. Changing the count changes the bill. It cannot tell us accuracy without an observation model and a decision rule. Check the rates again whenever the design changes.

- With two outcomes, give the chance of reporting each correctly. The remaining probability belongs to the other report.
- With more outcomes, name at least two possible reports per design. Include ambiguous or inconclusive reports when these are possible. Each test produces exactly one report. For each true outcome, enter the chance of **every** report. Each row must total 100%.

## Read the result

For each report, multiply every outcome’s starting chance by its chance of producing this report. Add the products for the probability of the report. Divide each product by this sum to get the updated chance of the corresponding outcome. A report with zero probability has no posterior or action.

Compare all options at the updated chances. Weight the best responses by the report probabilities. For a maximised benefit, subtract the value of acting now from this weighted result. For a minimised total such as minutes, subtract this weighted result from the total for acting now. The improvement is the value of sample information. From this improvement deduct setup, sample size × per-observation cost and days × cost per day **once**. A positive net gain favours the test over acting immediately. Compare gains before rounding. All values assume that testing changes only what you know and that delay has a fixed daily cost. Count a delay already included in a fee only once.

With two outcomes you can choose a different response after either report. The comparison deducts the expected loss from those responses. The best response stays visible. **Use best responses** restores automatic choices. Follow-up pricing requires automatic choices for every test.

[Morning commute](https://tools.matthewgarner.me/decisions/linked/#commute) minimises minutes. Cycling takes 27. The bus takes 15 on clear roads and 45 in traffic. At a 55% chance of clear roads, cycle if deciding now. A check correct in each state 80% of the time reports clear roads on 44 clear and 9 congested trips in every 100 on average. Catch the bus after a clear report and cycle otherwise. Spending one minute to check gives (44 × 15 + 9 × 45 + 47 × 27) ÷ 100 + 1 = 24.34 minutes. The saving is 2.66 minutes.

[Reading circles](https://tools.matthewgarner.me/decisions/linked/#rollout) links both launch sizes to one retention estimate. Try 35% strong retention. A small launch leads at £2,300. The 80% pilot reports strong retention 41% of the time. Launch fully on a strong report and wait otherwise. The expected contribution is £10,320 before the £2,000 cost, a net improvement of £6,020. If you always launch fully, the expected contribution falls to −£800 after costs.

The weekend example gives £740 for booking cover now. A quiet report from the quick check lowers the chance of a busy day to about 27.27%, below the switch near 34.21%. Rotate instead. The information adds £58 on average. A £30 fee and £10 for one day leave £18. The longer check adds £159 before costs, then loses £6 after paying £125 and waiting four days at £10 per day. At £2 per day the tests tie. At £28 per day the quick check ties with acting now.

A design’s winning range compares its net gain with every other design and zero as daily cost varies. Hold durations, quality and fees fixed. A break-even fee or duration changes just that input against acting now. These are separate limits.

Plan for one report at the stated sample size. After each report the value of perfect information sets an upper bound on further spending. A cheaper follow-up still needs its own model, including how its results depend on the first test. The optional two-stage comparison below makes that assumption explicit.

## Which venue should we book?

[Open the festival example](https://tools.matthewgarner.me/decisions/linked/#festival). The small hall guarantees £400. After the linked £1,600 hire cost, an outdoor stage pays −£1,400 on a quiet day, £200 with steady demand or £2,600 at full capacity. Acting immediately favours the outdoor stage at £520 expected value.

The ticket survey has these illustrative rates. Read across each row.

| Attendance | Starting chance | Weak report | Mixed report | Strong report |
| --- | ---: | ---: | ---: | ---: |
| Quiet | 25% | 85% | 13% | 2% |
| Steady | 45% | 10% | 80% | 10% |
| Full | 30% | 3% | 15% | 82% |

A mixed report has probability 25% × 13% + 45% × 80% + 30% × 15% = 43.75%. Given that report, the chance of steady demand is 36% ÷ 43.75% ≈ 82.29%. The updated outdoor value is £328. Switch to the small hall. This switch adds 43.75% × (£400 − £328) = £31.50 to the value of the survey. A weak report also favours the hall. A strong report keeps the outdoor stage ahead.

The survey adds £403.20 before costs. Subtract £110 for 100 observations including setup, plus four days at £10, leaving £253.20. A waitlist check adds £360 before costs, yet wins with £270 after its £80 fee and one day of waiting. The survey takes the lead below £4.40 per day. **Edit tests** lets you vary those assumptions.

For three or more outcomes, keep the probabilities in the decision and link a monetary amount such as hire. Only two-outcome probabilities with a single `p=rest` sibling support a live link. The lightweight reader keeps the two-outcome calculator.

## Is a second test worth it?

In [Weekend cover](https://tools.matthewgarner.me/decisions/linked/#experiments), expand **Would a second test help?** Only confirm the assumption if, for **each true outcome**, the next test's report rates would be unchanged by the first report. For example, use fresh samples with independent errors. Two analyses of the same responses can double count evidence. Both tests must leave the real outcome, available decisions, payoffs and daily cost unchanged.

For each first report, start from its updated chances. Compare stopping with buying each other complete test once. A follow-up's gain is the value of its information at these new chances less its own fee and delay. Stop for zero or negative gains. For equal positive gains use the shorter test, then the cheaper one, then input order. Add the probability-weighted positive gains to the first test’s net gain. Compare all starting tests with acting now. No early peeking, repeats or third test are modelled.

- After a busy report, book cover. After a quiet report (44% chance), the longer check adds about £259.55 in information. Subtract £125 for the test and £40 for four days. This leaves £94.55 **only on that branch**.
- Before the first test, this extra option is worth £41.60. Together with the quick check's £18 it adds £59.60 over acting now. Allow up to five days. The expected wait is 1 + 44% × 4 = 2.76 days.

In the festival case a mixed ticket survey makes the waitlist check worthwhile. This adds £10.125 on average to a survey-first plan. Starting with the waitlist check still wins and needs no second test.

**Copy stopping plan** gives the response to each report and a fixed tree of the first decision when the labels and values round-trip accurately. Its branches include the expected net benefit of any subsequent test. The original test designs, note paths and live inputs stay out of the tree. The ordinary brief and decision copy still describe one test.

## Keep the result

Select a test to copy its Markdown brief or assumption map. Place the assumptions yourself in Map. Their probabilities do not establish strength of evidence or importance. The fixed decision tree compares all tests with acting now. Its report branches use the expected value of the chosen response before costs. These copies stay fixed. Keep the test settings with the decision when you want to recalculate.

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

The copied settings bind the report rates to the original outcome names. For two outcomes, `states` gives the order. A test can specify `responses: [null, "Wait"]` to choose automatically after the first report and always wait after the second. Omit this field for automatic choices. The JavaScript helper `testSettings(model)` returns just these design inputs.

Read `action` for `act`, `test` or `tie` and `leaders` for tied or winning test names. Each test has `signals` with posterior, action and `remaining` perfect-information value, plus `winningRates` for daily costs. A null range means the design cannot win or tie, while a null upper endpoint means the range is unbounded. The function reads only the supplied text.

For the festival, give the report names in column order and the matching outcome names in decision order. Each row supplies one probability per report. A stale outcome name or a row that does not sum to one stops the calculation.

```js
import {festivalNote} from './experiment-festival.js'

const venue = compareExperiments({Festival: festivalNote}, {
  note: 'Festival', dayCost: 10,
  tests: [{
    name: 'Ticket survey', n: 100, setup: 10, perUnit: 1, days: 4,
    reports: ['Weak', 'Mixed', 'Strong'],
    conditionals: [
      {outcome: 'Quiet', probabilities: [0.85, 0.13, 0.02]},
      {outcome: 'Steady', probabilities: [0.10, 0.80, 0.10]},
      {outcome: 'Full', probabilities: [0.03, 0.15, 0.82]}
    ]
  }]
})
```

Each signal’s `posterior` follows `choice.outcomes` order. In the two-outcome case it remains the single probability of the first outcome. `best` is the value of the best response before charges. In a multi-outcome table `expected` gives the uncertain option’s updated value. In a binary comparison `choices` gives each option’s updated value and regret. A manual choice sets `selected` and `value` while `action` keeps the optimal response. Tests report `evsi` for the best policy, `loss` for a manual policy and `net` after any loss and costs. `afterFee` is the resulting total in the decision’s original unit. `switches` is null for ties and impossible reports. The pure function `assessReports(choice, design, prior?)` evaluates a complete table of report rates before costs. An optional prior must follow the same outcome order. Use rates appropriate to that prior and history. The function makes no assumption about repeated testing.

To run the same analysis from the repository, choose **Copy test settings**. Add `"kind": "experiments"`, the `note` and `title` from your decision, and a `notes` object keyed by note name. The [study command](FUTURES.md#run-locally) reads the completed JSON. Run `node dev/decision-study.mjs < request.json`. It outputs one JSON result and reads only the text supplied.

For a two-stage comparison use the same request with `"kind": "followup"` and `"independentGivenOutcome": true`. Omit the confirmation if the assumption is unjustified. Tools refuses the calculation without it. The result contains the original `study`, the `plan` and independent `markdown`. Use `--markdown` to print just the plan. In JavaScript call `planFollowUp(study, {independentGivenOutcome: true})` from [stopping-model.js](stopping-model.js) with an unmodified result of `compareExperiments`. A null branch denotes an impossible report. A null `next` means stop. To bound work, the sum of report pairs across ordered test pairs times the number of outcomes cannot exceed 50,000.
