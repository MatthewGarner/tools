# Editing figures inside Markdown

A Volvelle figure with a stable ID can be edited in place in an existing document. For instance, the included workshop example has the info string `volvelle paths id=waitlist view=ripple`. The CLI reads stdin and writes stdout. Keep the input file separate from the output so a rejected edit cannot truncate your source.

```sh
volvelle describe paths
volvelle check --figure waitlist < strategy.md
volvelle edit --figure waitlist --set 'decision.refill.owner=Front desk' < strategy.md > review.md
volvelle svg --figure waitlist --width 820 < review.md > decision.svg
volvelle edit --figure waitlist --set 'display-font=Georgia' --set 'body-font=Arial' --set 'number-font=monospace' < review.md > branded.md
volvelle svg --figure waitlist --article --width 375 < branded.md > phone.svg
```

`describe` and `check` emit JSON. Omit the tool or figure to see all of them. Repeat `--set` for an atomic batch. Use `--today YYYY-MM-DD` for reproducibility and `--dark` for a dark SVG. Exit 0 means clean output, 1 means valid output with warnings, an unread block or pending link review, and 2 means a rejected request with JSON on stderr and no output. `check` also returns [`notes`](https://github.com/MatthewGarner/tools/blob/main/volvelle/REFERENCE.md#notes-for-the-author), findings for the author that the figure leaves out. Notes never change the exit code. Use `--set verdict=auto` to print the main one.

Use `--article` for reading layouts. Wide and reading layouts share local font names. Values inherit the body font until you specify a number font. The CLI estimates text widths. A browser can supply exact metrics to the renderer. Volvelle writes the choices inside the figure block as comments.

```text
// volvelle.display-font: Georgia
// volvelle.body-font: Arial
// volvelle.number-font: monospace
```

## Style a note

Run `volvelle style --preset Studio < review.md` to see the affected figures and link status. Add `--markdown > styled.md` to write a separate copy. Choose Journal, Studio, Press or Ledger, or replace `--preset Studio` with `--file team.json` to use a saved Volvelle style. Never redirect the command over its input.

`styleMarkdown(text, profile, {expectedMarkdown: original})` returns `markdown`, `brand`, `figures` and `connections`. It checks for stale input, keeps outstanding reviews open and works across mixed diagram types without requiring figure IDs. A style edit does not verify calculations. Run `calculate` separately for linked inputs.

## Guard an edit

```js
import {checkMarkdown, editMarkdown} from '@tools-lab/volvelle/agent';

const {figures} = checkMarkdown(markdown);
const {figure} = figures.find(entry => entry.figure.id === 'waitlist');
const revised = editMarkdown(markdown, figure.id, [
  ['decision.refill.owner', 'Front desk']
], {expectedSource: figure.source});
```

`checkMarkdown(text, {today})` returns `{format, figures, connections}`. Each entry has a `figure`, its opening fence `line` (one-based) and the native `report` with DSL diagnostics. A Volvelle block with an unknown type, view or attribute appears in `unread` as `{line, message}`, and the other figures are still checked. `unread` is absent when every block was read. Editing such a note is refused until the block is fixed. `editMarkdown(text, id, changes, {expectedSource, today})` returns `{markdown, figure, report, connections}`. Options are optional. The source guard compares the unindented DSL with LF line endings. It ignores presentation attributes and surrounding prose. Positional `line.N.field` edits address the original DSL before header edits. Check the revised connections before accepting dependent figures.

Both functions recognise top-level backtick and tilde fences indented up to three spaces, with `volvelle TOOL` or `dsl tool=TOOL`. Block quotes and nested list containers are outside this grammar. Duplicate IDs, stale source, invalid native edits and newly introduced warnings reject the entire batch. Unrelated Markdown and fence delimiters stay intact.

## Calculate a linked decision

Use `volvelle calculate < decision.md` for calculations in one note. For cross-note links, pass only the explicitly selected Markdown documents as a JSON object on stdin to `volvelle calculate --notes`. Keys are vault-relative paths without the final .md extension. The program never opens a path found in a document.

The same report is available through `calculateNotes({Rota, Plan})` from `@tools-lab/volvelle/calculate`. Inspect each input’s source, units, saved value, mode and issue. A missing live input withholds the affected result and sets exit status 1. A pinned value can still be used when its latest comparison is unavailable. Report that distinction. An invalid request exits with status 2. Keep these reports local as they can include note paths and labels.

A linked decision may include a `plan` for each option, a `test` specification or both. See the [worked model](https://tools.matthewgarner.me/decisions/launch/). When present in the report, `plan` gives the leading immediate option’s three steps. A tie leaves the plan unset. `experiment` reports the two conditional accuracies, cost, signal probabilities, updated probabilities for the first state, actions, perfect and sample information values (`evpi` and `evsi`) and `net` after cost. These fields are absent if a live input is unverified. Never treat a proposed plan as an author’s recorded choice.

## Trace and repair a dependency

Use `volvelle links` with the same JSON object of notes to trace each value. The array identifies each calculation by note, zero-based block within that note and one-based fence line. An input’s `target` points to the source’s array index. Each `users` item points back to a figure index and its input index. Follow live inputs when assessing effects. A pin keeps its saved value even when the latest reading is unavailable. Inspect issues before using a result. Indices apply only to this report.

To repair a link, supply `volvelle relink` with `{"notes":{…},"change":{"note":"Plan","block":0,"input":0,"expectedSource":"…","replacement":"Team/Rota#share"}}`. Supply the complete, unindented calculation body as `expectedSource`. Review the changed line and affected results. Use `--markdown` for the proposed note. Confirm that all source notes still match before applying it. The command never edits files. The package exports `describeLinks(notes)` and `previewReference(notes, change)` from `@tools-lab/volvelle/calculate`.

To create a link, choose a zero-based index from the figure’s `literals` list. These are unlinked metric values, decimal payoffs and fixed probabilities paired with a remainder. A `needsLink` decision is a draft whose saved figures supply the comparison. Choose a verified metric in the supplied notes with matching units. The package lists eligible sources with `linkTargets(figures, figure, figure.literals[0])` when `figure` belongs to the array returned by `describeLinks`. Use `#id` within one note. Use the same `relink` command or `previewReference` function with `literal` and an explicit `mode` in place of `input`.

```json
{
  "note": "Plan", "block": 0, "literal": 0, "mode": "live",
  "expectedSource": "id: budget\nHours = 40 hours",
  "replacement": "Team/Rota#capacity"
}
```

The proposed line is `Hours = 40 hours live [[Team/Rota#capacity]]`. The fallback remains 40. With `"mode": "pinned"` the calculation still uses 40. Cycles through either mode are rejected. To follow a trial or earlier proposal, put its returned Markdown in a copy of the notes, inspect the new `literals` and supply the revised body. Review each diff in order and compare every original note again before writing.

## Try one measured input

Use `trialMarkdown(notes, change)` from `@tools-lab/volvelle/calculate`. The change names an exact note, a metric ID, one local numeric row, the new value in its original unit and the expected block body. The source guard compares the unindented body with LF line endings. Equations, link modes and units stay untouched. A missing source, duplicate ID, mismatch or invalid downstream calculation blocks the edit.

For the CLI, supply this JSON on stdin.

```json
{
  "notes": {"Demand": "```volvelle-metrics\nid: demand\nShare = 0.2\n```"},
  "change": {"note":"Demand","id":"demand","row":"Share","value":0.6,"expectedSource":"id: demand\nShare = 0.2"}
}
```

```sh
volvelle trial < trial.json
volvelle trial --markdown < trial.json > proposed.md
```

The first command shows the changed line and the impact on the supplied notes. Include dependent notes in the request to see their results. The report follows live links and stops at pins. Several links to one decision give one comparison. A missing dependant outside the request cannot be discovered. The second command prints the revised target note only. It never writes through a link. A rejected request exits with status 2 and no Markdown.

Review the change before applying. A host should compare every supplied note with its latest version before writing, reject stale reviews, and retain the original for Undo. Neither the CLI nor the library accesses a vault.

## Hand a proposal to the author

Give the author the original JSON request for `volvelle trial` or `volvelle relink`, with only `notes` and one `change`. Include only files they chose to share. The request contains the **entire text** of those notes, including private prose. Keep it local. Omit generated results, patches and suggested Markdown.

In Tools, a decision and its estimates are one document. Download it from Decision tree and make the request against that single note. Its name does not matter. For metrics on their own, open the original notes together in Metric trees. Choose **Trace connections → Review a proposed edit**. Tools compares the exact text of every open copy, including whitespace and line endings, then recalculates the changed line and its effects locally. If any copy has changed, regenerate the proposal. The author can cancel or apply one change to a working copy and undo it. Saving the result back to a note is a separate, deliberate step.

## Compare assumptions

Use `volvelle sensitivity` with a JSON object on stdin. Supply a `notes` object containing only the Markdown documents to include. Set `note` to the path of the decision, and `title` if needed to identify it. Omit `ranges` for the list of available inputs, pins and options.

For example, pass the downloaded reading club Markdown as `club` to the JavaScript API.

```js
import {sensitivityNotes} from '@tools-lab/volvelle/calculate'
const notes = {Club: club}
const settings = {
  note: 'Club', option: 'Launch',
  ranges: [
    {id: 'renewal', row: 'Chance', expected: 0.2, low: 0.2, high: 0.8},
    {id: 'members', row: 'Conversion', low: 0.04, high: 0.12}
  ]
}
const report = sensitivityNotes(notes, settings)
```

For the CLI, send `JSON.stringify({notes, ...settings})`. Add `--markdown` for a fixed sensitivity chart. Use each input’s exact note path in its own `note` field if it lives elsewhere. Optional `expected` guards the current value. The default option is the first one written.

Each endpoint changes one original measurement across every live path to the decision. The reported gap is that option’s expected value less the strongest alternative. The span is the absolute difference between the two gaps. They do not establish what happens between the endpoints. No input file is modified.

Set `explore: true` with one to eight ranges for `exploration.singles`. We scan 17 evenly spaced points plus the current value when inside each range. We halve intervals where the winner changes up to 12 times, with at most 192 extra trials per input. Each switch has observed `lower` and `upper` cases. A jump can cross the boundary or a narrow change escape detection. `priority` lists the inputs where the selected option fell furthest behind in these trials. A failed scan returns an `issue` and suppresses priority.

For multiple inputs, `exploration.joint` tries all low/high combinations. Read `worst.inputs` in `joint.labels` order. Regret is the best expected value in a case less the option’s own value. `robust` lists the options with the smallest maximum regret. Any invalid combination returns `firstIssue` in place of rankings. Check that the settings can coexist. No probability weights apply.

Supply `experiment: {accuracy: 0.8, secondAccuracy: 0.9, cost: 1500, delay: 100}` with or without ranges. This prices a test at the current values for one two-outcome option against the best certain alternative. Each accuracy is the chance of correctly reporting its own outcome. Fee and optional delay are non-negative amounts in the same currency. Read `experiment.signals` for the responses, `evsi` for the expected gain before costs, `breakEvenFee` for the fee after allowing for delay (null if delay alone is too expensive), and `action` for `test`, `act` or `tie`. `--markdown` exports only the endpoint chart.
