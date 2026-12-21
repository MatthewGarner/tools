# Work through a decision

[Start with a question](https://tools.matthewgarner.me/decisions/) or continue with a figure you already have.

| Question | First step | What the result means |
| --- | --- | --- |
| Is it worth the risk? | Compare a two-outcome option with a fixed alternative. Try the evening service. | At 60%, £900 × 0.6 − £100 × 0.4 gives £500 against £300. At 40% the choices tie. An average can hide a serious loss. |
| What fits the time we have? | Open the editable capacity example. Enter the available team weeks, value per year, effort and any prerequisites. | The plan maximises annual value for one team within its time budget. It includes required work. Check the search limits and uncertainty in [the planning model](../rank/CONTEXT.md). |
| Which option suits me? | Open the job offers example. Rename the options and criteria, rate each option from 1 to 10 and set the weights. | Divide the sum of each rating times its weight by the sum of weights. Effort is fixed equally. Screen out deal breakers separately. The weight trials describe sensitivity to preferences. |

## From a figure

- In a decision tree, choose **Use in a decision**. Choose a specific case for every range, then select a chance or amount to vary. The new tab holds an independent copy. The chosen input becomes a live estimate inside it.
- In an assumption map, select the assumptions to keep. Only the map title and selected wording travel. Supply your own probabilities. The positions express judgements.
- [Build an estimate](https://tools.matthewgarner.me/decisions/metrics/#new) with one number or two inputs. Multiply 16 people by 8 £/people to get £128. Add or subtract matching units. **Calculate from this** uses the current result as a live input. Choose **Use in a decision** to link an amount in a single unit or use a ratio from 0 to 1 as a chance. Choose **Live** or **Pinned**. An observed fraction may be a poor forecast.

## Try a change on the decision

Start with the [commute](https://tools.matthewgarner.me/decisions/linked/#commute), [launch](https://tools.matthewgarner.me/decisions/linked/#rollout) or [Saturday buses](https://tools.matthewgarner.me/decisions/service/#wait-limit). A decision can stay simple. The highlighted options lead on average. A tie has no sole winner. **Copy standalone Markdown** takes one independent figure.

Use **Try a change** for a temporary trial. Check the source of another input under **All inputs & sources**. **Review changes** shows the original lines and affected calculations before applying them across the open notes. One undo restores the set. Reload discards an unpinned trial.

- **What tips the balance?** compares settings. Selecting a square does not weight that future. When testing a whole scenario, give it its own probability. This is different from revising a chance inside a single option.
- **Can we reach a target?** checks an absolute outcome using the best option at every tested level. A direct probability uses whole percentages. Choose the endpoints and number of steps for quantities. A gap between passing bands stays a gap. An exact switch is only offered for a verified linear comparison. For a desired lead over rivals and simulations use [Compare assumptions](FUTURES.md) on the note.
- **Is a test worth it?** uses the displayed inputs. Compare acting immediately with the responses to each possible report, including waiting and fees in the same unit. [See the assumptions](EXPERIMENTS.md). Matching percentages alone cannot establish a shared event.

**Pin comparison** adds a fixed result and a `tools-study` fence to the active Markdown. Check the included calculations and comments before sharing, especially across notes. No prose from linked notes is needed. The fence belongs to Tools and remains inert in Volvelle. Download the working notes and reopen them together. **Comparisons** checks the original calculation and lets you replay the selected changes, target and test on current inputs. A changed source is flagged even if the answer stayed the same. Pin another comparison to keep the update. Earlier pins remain fixed.

The same operations work locally in [linked/study.js](linked/study.js). Read a saved comparison with `readPins(text)`, pass the pin and original note name to `originalStudy` or use `replayPin` with the current decision entry, resolved entries and prepared ranges. Only supplied calculation blocks are used. A decision record separately documents a choice someone actually made.

## Develop and keep your work

**Add option** compares another fixed amount or pair of outcomes. **Edit options** lets you turn an amount or probability into a named assumption. Choose a single value, quantity times net amount, or successes divided by trials. Preview the result and Markdown change before applying it. Undo restores the earlier source.

Use **Show in source** for advanced branches and **Trace connections** to follow an input to its source. Edit shared or calculated values there. When a test or plan refers to an option, adjust the names and rules together in Markdown. [Compare assumptions](FUTURES.md) or [price a test](EXPERIMENTS.md) when the decision supports it.

Download each changed note to update your own files. Use **Open your notes** to reopen the Markdown with its dependencies. **Copy standalone Markdown** fixes one figure at its current values. Capacity and preference tables have their own Markdown export with a link to reopen the editor. A Volvelle snapshot accompanies the table when the data fits that figure exactly. Review links before sharing them. A [compatible reader](https://tools.matthewgarner.me/volvelle/notes) displays the figures in a note.

## Working on your own decision

Start with the question, goal and unit. Select an option to change its outcomes or add a later choice. A split adds two outcomes at a time. Existing larger branches keep their values and chances. When copying a tree, pick a starting value for each range. Keep the linkable ranges as named estimates to revisit later or fix the others at the chosen values. Under each assumption, Estimate starts a calculation with the statement as its title. Choose **Link to existing decision**, select the probability or amount and review the effect before applying it. Existing pins keep their original value. Reviewing a statement has no numerical effect. Inspect linked inputs to check the source, dependants and pins before changing a shared value.

New decisions and estimates autosave locally. Reopen from Your work. Imported notes stay in this tab through reloads. Select the save status to keep a browser copy. Download Markdown for Obsidian. The register stores only records you selected. See the [recovery rules](../ARCHITECTURE.md#saving-and-recovery).
