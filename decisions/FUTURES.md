# Test a linked decision

In [Decision tree](https://tools.matthewgarner.me/decisions/linked/), choose **Compare assumptions**. Select the option whose advantage matters. Enter a low and a high in each input’s original unit and choose **Compare**. Start with the weekend example to see how the number of busy days and the number of observations affect the choice to book cover.

Each result uses the same decision tree, costs, equations and linked inputs as the open note. A 20% probability is 0.2. An input that supplies several branches changes once per case. Pinned readings stay fixed. If a trial creates an impossible probability or a division by zero, the run stops and identifies the case. Dropping those cases would bias the result.

## Which analysis answers my question?

| Question | Action | What counts |
| --- | --- | --- |
| Which assumption matters most? | Compare | Change one input at a time while the others stay at their current values. Rank the span of the selected option’s lead. |
| Could the choice switch inside a range? | Check switches and combinations | Inspect intermediate values and joint endpoints. Each case has equal standing. There is no probability model. |
| How far must one input move to win? | What would it take to win? | Try one adjustable input at equally spaced levels, including both ends. At every level, check all low and high combinations of the other inputs. |
| Which choice holds up across plausible futures? | Simulate uncertain inputs | Choose how to distribute each estimate across its range and how the estimates move together. Compare the same draws across options. |

[What would it take to win?](https://tools.matthewgarner.me/decisions/linked/#target) reports the lowest tested level meeting the required lead over the best rival in every tested combination. With 20 intervals it checks 21 levels. A zero target allows ties. If no level passes, inspect the level with the best minimum lead, its limiting inputs and the remaining shortfall. There can be several separate passing regions. Nothing is inferred between levels or inside the remaining ranges. Choose spacing that makes operational sense. A day count of 2 to 8 uses six intervals to try each integer. The search allows 1–1,000 intervals and at most 8,192 combinations.

## Reading a simulation

[Run a simulation](https://tools.matthewgarner.me/decisions/linked/#simulation). Each draw changes the specified estimates, then evaluates every alternative. Chance nodes still use their stated probabilities. The fraction of draws in which an option leads describes how sensitive its **expected value** is to the input assumptions. Actual results may differ. An option with rare large upside can lead less often while having the highest average value.

- **Uniform** gives equal weight to equal lengths of the interval. **Whole numbers** gives each integer from low to high the same chance. **Triangular** places its peak at the current estimate, which must lie inside or on the limits.
- For every sample we draw one common standard normal variable `S` and one independent `E` per input, in the displayed order. For a movement setting `a`, we use `a × S + √(1 − a²) × E`. The product of two settings gives the correlation on this normal scale. Zero makes an input independent. +1 and −1 give opposite ranks. The final correlation can differ after the normal CDF and inverse distribution transform. A single shared factor cannot represent every pattern of dependence.
- A sole winner counts as a lead. A shared first place counts as a tie for every option involved. Regret is the best value on that draw minus this option’s value. Worst sampled regret can increase with more samples. The selected lead compares against the best **other** option on each draw, even if that rival changes.
- P10, median and P90 use linear interpolation on sorted leads. The average and its standard error use the original values. The standard error is the sample standard deviation divided by the square root of the sample count. It only measures sampling noise. The portable histogram counts observations in equal-width bands. For a single constant result the export is a discrete distribution.
- The seed is an unsigned 32-bit integer. The generator uses Mulberry32, polar normal draws and a normal CDF approximation. Keep the same note, input order, distributions, seed and sample count to repeat the run. Supported counts are 1,000, 2,000, 5,000 and 10,000.

## Run locally

**Repeat this analysis → Copy settings as JSON** includes the chosen input names, note paths, settings and starting values. Supply the original Markdown separately under `notes`. A note key is the exact path without the .md suffix. Use an empty string for an unnamed note. The command never looks up files through a reference. Check paths before sharing settings.

```json
{
  "kind": "simulation",
  "note": "Plan",
  "notes": {
    "Plan": "~~~volvelle-metrics\nid: offer\nValue = 25 £\n~~~\n~~~volvelle tree\ntitle: Choose cover\nWeekend?\n  Hire: 25 live [[#offer]]\n  Rotate: 30\n~~~"
  },
  "title": "Choose cover",
  "option": "Hire",
  "ranges": [
    {"note":"Plan","id":"offer","row":"Value","expected":25,"low":10,"high":50,"shape":"triangular","loading":0}
  ],
  "draws": 2000,
  "seed": 42
}
```

```sh
node dev/decision-study.mjs < request.json
node dev/decision-study.mjs --markdown < request.json > histogram.md
```

For a target search set `kind` to `target`. Replace `draws` and `seed` with `"lever": 0, "lead": 5, "steps": 40`. The lever is a zero-based index into the ranges. The first passing level here is £35. Distribution settings do not affect the target search. An `expected` value that no longer matches its source rejects the request. Keep the full original notes with any result that needs to be audited later.
