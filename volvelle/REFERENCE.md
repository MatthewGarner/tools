# Volvelle

[Get started with Volvelle](./notes.html). Try a figure in the browser without installing anything. To see a diagram when you paste Markdown into a note, set up a compatible reader first.

[Turn a lunar wheel](./wheel.html) to discover how a rotating page gave the language its name.

Trace [strategic choices](./diagrams.html#cascade), check [capability gaps](./diagrams.html#capability), review [resource commitments](./diagrams.html#allocation) or compare options in a [weighted decision matrix](./diagrams.html#matrix). See the [worked examples and calculations](./diagrams/README.md#strategy-choice-cascade).

[Try every figure in the interactive language guide](./guide.html). Explore [standalone diagrams](./diagrams.html), including the [probability distribution](./diagrams.html#distribution), [histogram](./diagrams.html#histogram), [fan chart](./diagrams.html#fan), [regret matrix](./diagrams.html#regret), [calibration plot](./diagrams.html#calibration), [decision boundary](./diagrams.html#boundary), [sensitivity chart](./diagrams.html#sensitivity) and [forecast record](./diagrams.html#forecast), and their [preview grammars](./diagrams/README.md). The versioned core, standalone single-word grammars and linked calculations share the Markdown reader. Each can be used independently.

A [causal graph](./diagrams.html#causal) shows proposed causes, including shared ones. A [sequence](./diagrams.html#sequence) shows ordered messages between actors. Use a [scenario matrix](./diagrams.html#worlds) to plan for four possible futures, or [option windows](./diagrams.html#options) to see which choices could expire before the evidence arrives.

Use [stock and flow](./diagrams.html#stock) for one period or [behaviour over time](./diagrams.html#behaviour) for a sequence of observations. Compare [competing hypotheses](./diagrams.html#hypotheses), trace an [intervention](./diagrams.html#intervention) and check the [critical path](./diagrams.html#critical) before scheduling work. The [trade-off frontier](./diagrams.html#frontier) also has a risk and return example.

[Choose a figure](./) to open its interactive language guide. For standalone diagrams, **Style and export** beneath the gallery example opens the palette, type and SVG controls. For figures shared with Tools, **Use in a document** starts a document around the example. Try [the Lantern strategy](./#lantern) to see several figures together.

The [host guide](../dev/volvelle-package/HOSTS.md) includes a worked static handbook, host integration patterns, version policy and an offline conformance command.

## Work with the original tools

In the [language guide](./guide.html), search by task or figure. On smaller screens choose **Find**. Try a view, edit the example and choose **Open in Tools** when a full editor is available. The new tab gets a separate copy through its URL, including source comments. Changes there stay separate from the lesson. A link labelled **Tools example** opens a related public example with its own inputs.

Choose **File → Use in a Volvelle document** to bring the current source into a document. When working in a document, choose **Edit in …** for the full editor. Choose **← Volvelle** to review changes, apply them to this figure, keep the original or save a new figure. Undo restores the previous source and view. If the original is unavailable or has changed, Volvelle opens a new figure.

Try [Roadmap in Volvelle](./guide.html#roadmap). Choose **Open in Tools** to continue in the [Roadmap editor](../roadmap/). Planner lets you explore dependencies and scenarios. Time grid, Horizons, Spotlight and Register are layouts you can publish. In a document, choose **Opening view** above the figure.

## Switch views

In a note, a document you’re reading or an interactive HTML file, choose **View** above a figure to try another layout. **Preview** marks a temporary choice. **Reset** restores the author's opening view. Each figure has its own selection. The note, exports and other readers keep their original settings. Static PNG and SVG files capture one view.

For a roadmap, `style: focus` opens Spotlight. A fence such as `volvelle roadmap view=register` overrides that setting for this block. Use **Opening view** while editing a document to change what readers see first. A published view can live in the body or in the fence, so use **Copy Markdown** to keep both.

Only the selected figure travels. Drafts stay in this tab. Download a Volvelle file before closing it. **Open a separate copy** keeps the studio open in its own tab. Use **Import** to bring that copy back.

## Write in Markdown

Start with `volvelle tree` for a decision tree. Use `volvelle-tree` when a host keeps only the first word of a fence.
The agent editor preserves the original spelling during an edit.

Use a Volvelle fence with a tool name and optional attributes. An ID gives an agent a stable way to address a figure after you reorder a document.

````md
```volvelle paths id=pilot view=ripple
title: The pilot decision
decision lift:
  question: Do readers return more often?
  owner: Discovery
  signal: Week-four retention
  enough: An increase of five percentage points

NOW
  Core: Run a private pilot
NEXT
  Core: Expand circles [if lift]
  Core: Improve recaps [unless lift]
```
````

The [DSL reference](../DSL.md) covers each language. Existing `dsl tool=paths` fences also work. Use [the Markdown adapter](../dev/volvelle-markdown/README.md) for offline Obsidian or browser rendering. The studio accepts native tool links, raw DSL, Markdown and [Volvelle JSON](./volvelle-1.schema.json).

## Load just the figure you need

For a browser module on this site, import [v1.js](./v1.js). Inside a project with the private Volvelle package installed, use `@tools-lab/volvelle/v1`. Both expose the same contract.

```js
import {load, blocks} from './volvelle/v1.js';

const [figure] = blocks(markdownText);
const renderer = await load(figure.tool);
const {diagnostics} = renderer.check(figure);
const {svg} = renderer.render(figure, {width: 720, prefix: 'plan'});
```

Loading is asynchronous and cached per family. The returned `describe`, `check`, `change` and `render` methods are synchronous. Use `renderer.describe()` to discover settings. For a Timeline forecast, set `view` to `forecast` before changing `level` or `target`. The edit takes a date as YYYY-MM-DD and stores it as an epoch day. Clear either field with an empty string.

## Reuse a brand

Open **Design → Type & colour** to try a starting point, choose a palette or enter your own fonts and colours. The preview shows your actual figure. **Try dark** and **Try light** affect just this preview. **Apply style** commits one undoable source edit. Cancel leaves your draft alone.

Choose **Save style** to download a small JSON file. It contains just the style settings, so you can share it without sharing your diagram. **Load style** previews that file on another figure.

In a document, choose **All figures** to preview the style on each section before applying it. You can undo the document style until the figures, source or links change. Prose edits and reordering are independent. The synchronous API offers `withBriefBrand(figures, profile)` for the same operation. Previously reviewed links stay current across a style-only edit. Pending reviews remain open.

Use [Style a Markdown note](notes.html#style) to open or paste a note, preview a figure and apply colours and fonts to one figure or the whole note. Copy or download the result. The original file stays on your device and remains unchanged. A preview only sees the note you supply. It cannot verify a live value in another note. Fonts use local fallbacks where unavailable.

A saved style travels between the studio and all nine Markdown editors. Choose **Style → Load style** in a draft. A saved JSON file includes typography and colours only.

From 0.25.0, all figure layouts, standalone diagrams and calculations accept the same three font comments. Put any of them inside the figure block on its own line. Display controls headings and conclusions, Body controls labels and prose, and Numbers controls values. The defaults are Instrument Serif for display and DM Sans for body. Numbers follow the body font unless set separately. A display override takes precedence over a native `font:` choice. The four colour fields are ordinary settings. The default palette is `house`.

```text
// volvelle.display-font: Georgia
// volvelle.body-font: DM Sans
// volvelle.number-font: monospace
palette: tide
accent: #155c64
ink: #162329
paper: #fffcf6
```

Use one local family name per line, up to 64 letters, digits, spaces and hyphens. Volvelle fetches no third-party fonts. A recipient without your local face sees the bundled fallback. PNG preserves the appearance on your machine. Omit custom colours for a palette that follows light and dark mode. The reading layouts adjust low-contrast text without changing your source.

```js
const brand = renderer.readBrand(figure);
const updated = renderer.withBrand(figure, {...brand, 'display-font': 'Georgia'});
const {svg} = renderer.render(updated, {article: true, width: 375});
```

`withBrand` replaces the complete style and leaves the original figure intact. Pass `{}` to restore the defaults. For one setting use `change(figure, 'body-font', 'Verdana')`. Pass an empty string to clear it. Both the synchronous API and the on-demand engine support these operations.

## Use the JavaScript library

Import the ES modules directly in a browser or Node. No editor, account or build step is required.

```js
import {specimen, change, render, fence} from './volvelle/api.js';

const before = specimen('paths');
const after = change(before, 'decision.lift.owner', 'Research');
const {svg, diagnostics} = render(after, {
  width: 840, today: '2027-01-05', prefix: 'pilot'
});
console.log(fence(after), diagnostics);
```

- `tools` and `describe(tool)` list supported languages, views, writable headers and item fields. `inspect(figure, day)` returns the native model and projection. `check(figure, options)` reports the effective view, diagnostics with source lines where available and [notes for the author](#notes-for-the-author).
- `readSource(text, tool)` reads one model. `readDocument(text, tool)` returns `{figures, meta}` for a file, link or document. Both are asynchronous. `blocks(markdown)` extracts the figures synchronously. `markdown({...meta, figures})` writes the document. Keep the original Markdown if it contains formatting outside the Volvelle document structure.
- `change(figure, key, value)` returns a new figure. Use `decision.<name>.<field>` for Paths and `line.<number>.<field>` for Why, Map and Roadmap. Line numbers start at one in the DSL body. Read again after any edit that changes line positions. `view` changes a native style or selects an external lens. Forecast's optional `target` is an integer UTC epoch day and `level` a confidence percentage.
- `render(figure, options)` returns `{svg, view, warnings, diagnostics, notes}`. Set `prefix` per instance when inserting repeated SVGs. Set `dark` and `today` to pin a theme and clock. Pass `measure(text, font)` for exact metrics with loaded fonts. Node defaults to estimated widths. A supplied `baseline: {source, label}` enables comparisons in Why, Timeline, Roadmap, Wardley and the Bets board.
- Pass `{article: true, width: 660}` to fit a column. Each gallery example has a reading layout. Explicit alternative views keep their tool's own rendering and oversized boards can use its narrow layout. Comparisons retain the original comparison drawing. Markdown readers enable reading layouts automatically. Omit `article` to use the native drawing. From 0.27.0, `title: false` leaves the title out when your page or slide already shows one.
- `publish(figureOrDocument, options, load)` from `volvelle/portable.js` creates one HTML file with responsive figures, fonts, SVG fallbacks and local interactions. In Node pass `readFileSync` as `load`. In the browser it reads the site's own modules. `embed(html, title)` creates a sandboxed iframe for hosts that allow scripts in embedded HTML.

When the studio shows a reading layout, **Save SVG** and **Save PNG** use the figure's current width. In **Export**, choose **Image layout** to draw it for a 375 px phone, a 660 px note or the original wide canvas. Changing the layout leaves the DSL and selected view intact.

## Notes for the author

A figure prints your words. What Volvelle works out from the model comes back beside it, as `notes`. The guide, the studio and an open draft in a Markdown reader show them. Reading, presenting and exporting leave them out.

```js
const {notes} = renderer.check(figure);
// {code: 'condition', line: 9, message: 'If the circles bet does not pay off, Launch loses Expand circles, which it needs.'}
```

| Code | What it tells you |
| --- | --- |
| `verdict` | The line Volvelle would lead with. `inFigure` says whether it is showing. |
| `condition` | What would change the plan or the choice: a bet that breaks a dependency or a fixed date, or a probability where the best option flips. |
| `plan` | Something in the plan to check, such as a column over its limit or a missed date. |
| `risk` | An item or range to look at again. |

From 0.26.0, a figure with no `verdict:` setting prints no computed line. Earlier versions printed it. To bring it back, set `verdict: auto`. It follows later edits. Write your own text to replace it. Leave the setting out, or use `off`, to print neither. A note is never a warning, so it does not change the CLI's exit code. The standalone diagrams have no verdict. They end with a sentence on how to read them, which [`note:`](./diagrams/README.md#the-line-under-a-diagram) replaces or removes.

## Edit with an agent

The private package includes a CLI for editing one named figure inside a larger Markdown file. It preserves the surrounding text, including comments, other figures and line endings. Use separate input and output paths. The `@tools-lab/volvelle/agent` functions `checkMarkdown` and `editMarkdown` support the same workflow with an optional source guard.

```sh
volvelle describe paths
volvelle check --figure pilot < strategy.md
volvelle edit --figure pilot --set decision.lift.owner=Research < strategy.md > review.md
volvelle svg --figure pilot < review.md > pilot.svg
```

For whole Volvelle documents, links and standalone HTML exports, use the repository command below.

Start with `--describe`, inspect the source and target a stable decision or figure ID. Check the result before replacing a file. The CLI reads standard input. With no output flag it prints a JSON report. Exit code 1 indicates warnings or connections to review. Code 2 means invalid input or a failed operation. When emitting an artifact, diagnostics go to standard error.

```sh
node volvelle/volvelle.mjs --describe
node volvelle/volvelle.mjs paths < pilot.dsl
node volvelle/volvelle.mjs paths --set decision.lift.owner=Research --source < pilot.dsl
node volvelle/volvelle.mjs paths --set view=ripple --width 920 --svg < pilot.dsl > pilot.svg
node volvelle/volvelle.mjs document --figure pilot --set palette=sage --markdown < strategy.md
node volvelle/volvelle.mjs document --html < strategy.md > strategy.html
```

Other outputs include `--json` for an editable document and `--link` for a Volvelle URL path. Use `--dark` and `--today YYYY-MM-DD` for the initial image. Interactive readers follow the reader's colour scheme. The JSON format is `volvelle/1`. Keep that file for a lossless copy of the surrounding prose, captions and configuration.

## Compose a document

A Volvelle document combines figures with your own text. A **Decision brief** is one figure you can include in it. It records a decision, the evidence and a verdict.

Choose **Make a document** on any figure. In **Shape the document**, edit the opening, section headings, arguments, takeaways and closing. Move a section to try a different order. Its diagram, source and connections travel with it. Cancel discards the draft. **Undo composition** restores the previous prose and order until you edit the prose or change the section list again.

In **Read**, choose a question in the contents or follow **Builds on** and **Informs** between figures. These links also work in offline HTML. A changed or missing source is flagged for the author.

## Review connections

In **Outline**, choose a figure that the current argument builds on. A Why assumption can supply a Map point label. A Map test can supply a Paths learning plan. In Paths, choose a delivery outcome and confirm its assumptions to make a separate Roadmap. The original plan remains editable.

`connect(figures, fromIndex, toIndex)` returns a new array. `links(figures)` reports reviewed, changed or missing sources. Each `from` reference records a figure ID and a short revision marker of its DSL. Only mark a change reviewed after reading it. `choices` and `adopt` preview the available wording and produce the selected destination source. A missing source or a changed marker never triggers an edit. References survive reordering. Extracted figures are independent.

## Ask for feedback

In **Edit → Review**, copy the Volvelle link or save a review copy. Readers can try the figures and use **+ Note** on a section or **Leave feedback** on the whole document. Notes stay in memory until the reader copies or downloads them. Send the resulting text or JSON file to the author separately. It includes the document title, optional reviewer name, notes and section references. The diagram source and trial answers stay out of this file.

In **Review**, paste the text or load the file. Preview it before adding notes to this tab. Follow a section to see its feedback beside the figure. Resolve or reopen a note in Review. Names are supplied by readers. Keep the returned files if you want to import them in another tab.

Named figures keep their feedback after edits. For figures without IDs, Volvelle looks for a unique match to the reviewed content after a revision. Unmatched notes stay in Review. For lasting references, give each Markdown fence a distinct `id`.

Generate an offline review copy with `node volvelle/volvelle.mjs document --review < strategy.md > review.html` or pass `{review:true}` to `publish`. Ordinary HTML exports omit the note controls. No exported document includes received feedback.

## Sharing and storage

Drafts stay in this tab. **Export → Save browser snapshot** keeps a fixed copy in Tools’ **Your work** and **Backup**. Opening it starts a fresh tab draft. Export again to keep later changes. Explicit baseline saves use the corresponding tool's snapshot store on this device. Baseline selection stays in the editor. Reader trials never overwrite the source. Links, Markdown, Volvelle files, offline HTML and embeds include the model text, including comments. Review that text before sharing. SVG and PNG show the authored figure.

## Metric trees

[Explore metric trees in Tools](../decisions/metrics/). Copy all three figures to try a live change beside a pinned review in Obsidian.

```volvelle-metrics
id: staffing
title: Can we cover Saturday?
Hours available = Volunteers * Shift
Volunteers = 12 person
Shift = 4 hours/person
```

```volvelle-metrics
id: cover
title: The current plan
Hours spare = Capacity - Demand
Capacity = 40 hours live [[#staffing]]
Demand = 42 hours
```

```volvelle-metrics
id: approved
title: At the January review
Hours spare = Capacity - Demand
Capacity = 40 hours pinned [[#staffing]]
Demand = 42 hours
```

The first measurement is the output. Every other row must contribute to it. Use one operation per line with spaces around `+`, `-`, `*` or `/`. Quantities have explicit units, for example `hours/person`. Use the same unit and scale for addition or subtraction. A unitless ratio is a decimal. This deterministic calculation does no conversions or sampling. Keep full precision in source. The displayed total rounds to seven significant digits.

An ID is local to one note. Use `[[#staffing]]` here or `[[Team/Rota#staffing]]` for a saved note at that exact path in the same vault. A live value follows a valid result. An open plugin session can retain the last verified value. On a fresh open the literal is the saved fallback. A pinned value always uses the literal and shows the latest result separately. Missing, renamed, ambiguous, circular or incompatible live sources mark the result unverified. Fix the path after a move. Copying an independent figure removes its ID and replaces links with the numbers used. Source comments remain.

Obsidian reads up to 32 explicitly connected local Markdown files while these figures are open. References in another note can also lead to further files. Use trusted notes. Used-by information is limited to those documents. The web preview only knows the notes you supply. Agents may use `metricsIn(markdown)`, `calculate(new Map([['Rota', sources]]))` and `standalone(entry)` from `@tools-lab/volvelle/metrics`. Check both `entry.error` and `entry.result.issue` before using a value. These APIs are experimental and separate from the nine v1 families.

### Work with your own notes

[Open your notes](../decisions/linked/#open) or paste Markdown. Select the decision and any notes it references. Use the exact paths in the links, such as `Team/Demand` without the `.md` suffix. You can open up to 32 UTF-8 files of 2 MB each, with up to 32 calculations per note. Tools has no vault access and writes nothing back to disk.

A note with a decision opens in [Decision tree](../tree/). The notes become one document: the decision’s note in full, then a block for each estimate it uses, with the links rewritten to match. If a source is missing, its link and saved value stay and a warning names the line. The draft saves in this browser and appears in Your work and Backup. Your original notes stay separate, and Obsidian keeps following the links between them.

Notes with only metrics open in [Metric trees](../decisions/metrics/) and stay separate. Those copies survive a reload in this tab. Choose **This tab only → Save in this browser** to keep them in Your work and Backup.

Follow **Go to** to see the source of a value and **Used by** to return to a decision. Select an underlined number to try an edit. **Pin saved value** uses the number written beside the link, which may differ from the current reading. Review the effects before applying. **Undo** restores the previous draft.

Choose **Trace connections** in Tools to follow a calculation in either direction. **Inputs** lists its sources. **Used by** lists the open calculations that reference its output. Only explicit links between calculations count. Text citations have no effect. The saved value travels with the note. The current value can change while you work. A pin always uses the saved value.

For a change suggested by a script or an agent, choose **Trace connections → Review a proposed edit**. Select or paste the original JSON request for `volvelle trial` or `volvelle relink`. It includes your full notes, so keep the file private. Tools checks that every open note still matches and calculates the results locally. Compare the best option with the values of the individual options before applying the change to a copy. Your files stay untouched.

To add a link, choose **Link a value** under **Trace connections**. Pick a saved value, a metric with an ID in an open note, then **Live** to follow it or **Pinned** to keep your number and compare. Only compatible units appear. A source cannot depend on this figure, even through a pin. The proposed line retains your exact number as its fallback. Check all affected open calculations before choosing **Apply to copy**. **Undo** restores the previous text.

In a metric tree you can also choose **Link to metric** from an underlined value. To link the first number of an ordinary decision tree, choose **Link an estimate…** under the picture. The number becomes an estimate below the tree, and the branch follows it. Select a linked number in the picture to go to its estimate, pin it, change its source or unlink it. Use a plain decimal for a payoff, or a probability such as `(p=30%)` with one sibling marked `(p=rest)`.

If a source moved, open its replacement and choose **Repair link**. To compare another source, choose **Change source**. Select a verified metric with matching units. Check the line and the effect on downstream results before choosing **Apply to copy**. A probability also has to fall between zero and one. A pin changes only where it looks for a comparison. **Show line** selects the reference in the original note. Use **Undo** to restore the previous link. The [agent commands](../dev/volvelle-package/AGENTS-API.md) support the same inspection and repair.

Download the note to update your own files. **Download .md** includes the full note with its prose. In Metric trees, **Combine calculations** gathers its metrics and decisions plus their linked metrics, including pinned sources, into one portable note. It gives conflicting IDs distinct names and rewrites the links. It leaves out surrounding prose but keeps comments inside figures. Check the preview before sharing.

### Review a change before saving

In the [metric editor](../decisions/metrics/), choose an underlined input, change it and select **Review change**. The review shows the one source line and how results would move. Check **Live** and **Pinned**, then apply the edit or cancel. Choose **Find in source** to select the original block. A linked input names its source. Change the number there.

In Obsidian, review covers calculations in the open notes and their explicit references. Unopened dependants outside this set are unknown. The plugin never searches the vault for them. Applying an edit updates only the active note. Other live figures recompute. Copies made with **Copy revised block** retain the original ID and links, so replace the original block instead of inserting a duplicate. An [agent can review the same edit](../dev/volvelle-package/AGENTS-API.md#try-one-measured-input) using selected Markdown.

## Linked decisions

[Try a decision driven by a metric](../decisions/linked/). The frequency of busy days provides an estimate of future demand. This assumes the sample represents the coming weekend. Copy both blocks together.

```volvelle-metrics
id: busy
Busy share = Busy / Observed
Busy = 6 days
Observed = 10 days
```

```volvelle tree
title: Weekend cover
Hire?
  Book cover: -500
    Demand
      Busy (p=30% live [[#busy]]): 2000
      Quiet (p=rest): 100
  Rotate: 250
  Wait: 100
```

The saved 30% makes booking worth £170, below the guaranteed £250 for rotating. With six busy days in ten, the live estimate gives −£500 + 0.6 × £2,000 + 0.4 × £100 = £740. Booking overtakes rotating near 34.21%. Change `live` to `pinned` to retain the reviewed 30% and see the latest source beside it.

This is an ordinary `volvelle tree`. A link, a goal, a plan or a test makes it
a linked decision, calculated with the rest of the note. Without them the tree
is drawn on its own. Either kind can use ranges, and a range counts as its
average. This block was called
`volvelle-decision` before 0.28.0. Change that first line to `volvelle tree`,
and add `max: £` if the block has no link.

Choose one goal per decision. The default compares money and favours
the largest expected value. Write `min: hours` for time spent or
`max: people` for reach in place of the currency line. Use one unit throughout. Every
follow-up choice uses this same goal. Enter time spent as positive amounts.
Each outcome contributes its probability times its amount, including any
follow-up. A fixed copy keeps its goal, except that the highest total in £, $ or €
becomes an ordinary tree. Test pricing requires a maximised
benefit. A tie keeps all leading options visible and activates no plan.
Computed results within floating-point round-off can tie even if their
last digits differ. The comparison uses 32 machine epsilons times the
larger of the two absolute branch values, capped at 0.00000001 units.
It excludes shared costs. Two fixed amounts remain exact. Use the same
reader version across devices (0.24.1 or later).

```volvelle tree
title: How much time will cover take?
min: hours
Choose
  Volunteers
    Available
      Ready (p=70%): 2
      Short (p=rest)
        Call in help: 6
        Work late: 9
  Regular shift: 4
```

Call in help if short. The volunteer option averages 3.2 hours against 4.

Use a decision with at least two distinctly named options and fixed values. Each link follows one plain number. A linked probability takes a unitless decimal from 0 through 1 and needs a single sibling with `p=rest`. For a linked payoff, `Rotate: 250 live [[#rota]]` requires a metric that produces the exact objective unit, for example `Payoff = 280 £`. A single linked probability can show approximate switching points using the decision tree sensitivity scan. **Show working** explains the rollback. **Copy standalone Markdown** fixes the current values and removes the links. Decisions that maximise money become ordinary trees.

In Obsidian, `[[Ops/Demand#busy]]` follows the exact saved note and ID. A missing source leaves a live decision unverified and blocks independent copy. A pin remains usable with its saved value. Choose **Repair link** in the active note, review the old and new lines and apply the change. A move seen during this session can suggest the new address. The plugin waits for approval before following the replacement. The metric preview’s local scope, file limits and privacy rules apply to both kinds of figure.

### Compare assumptions

Choose **Compare assumptions** in a verified linked decision on the web or in Obsidian. The [launch example](../decisions/launch/#ranges) offers editable starting ranges. Pick one option and up to eight live inputs. For a rate enter a fraction such as 0.2 for 20%. Each endpoint replaces one source number for a single calculation. Shared inputs change together along their live paths. Pins and original files stay fixed.

The chart compares the selected option’s expected value with the best of the others at each endpoint. A positive gap means the selected option leads. A different option can become its closest rival. A tie is zero. Testing the two endpoints does not check intermediate values, interactions or probabilities. The pilot gain, when present, is measured separately against acting now.

**Copy sensitivity chart** creates an independent figure with the option, input labels and values. Note paths stay out of the chart. [Compare the same inputs offline](../dev/volvelle-package/AGENTS-API.md#compare-assumptions) from your own Markdown.

To look for a switch, run the extra check below the comparison. It tries 17 evenly spaced settings per input, includes the current value if in range and halves observed changes of leader up to 12 times. Expand a switch to see the two values checked. A jump can cross a boundary and a narrow change can go undetected. The suggested input to check first is the one where your choice fell furthest behind. This measures exposure. The likelihood of that setting and the value of learning more remain separate questions.

With two to eight inputs we also try every combination of low and high values. Each option’s regret is the best expected value in that case minus its own. The smallest maximum regret limits the shortfall across these cases. There are no probability weights. Check that the combinations make sense together and remember that intermediate values could do worse. An invalid combination blocks the joint ranking.

In [Decision tree](../decisions/linked/), choose **Compare assumptions**, then **Simulate uncertain inputs** to compare options under shared draws, or **What would it take to win?** to search a grid of levels against all other endpoint combinations. [Read the methods and reproduce a run](../decisions/FUTURES.md). A simulation concerns the expected value of each option under different assumptions. The histogram takes away a fixed set of counts. A target result applies only to tested settings.

For one or more designs in Tools, choose **Compare experiments**. Provide sample size, the reliability of the entire test for each outcome, fees and days. With three or more outcomes, specify the chance of each possible report given each true outcome. The [festival example](../decisions/linked/#festival) compares a waitlist check with a survey and shows how a mixed report changes the venue choice. The [experiment guide](../decisions/EXPERIMENTS.md) explains the limits, calculation, exports and offline command.

In an Obsidian note, **Price an experiment** works with one two-outcome option and one or more certain alternatives. It uses today’s inputs, including the highest certain payoff. Describe how often each true outcome would be reported correctly. For each possible report the calculator updates the odds and chooses the best response. It weights these payoffs by report probability, subtracts the value of acting now and deducts the fee and cost of waiting once. The break-even fee is the gain from better information less delay. Include delay only once, in money. The test must leave the outcomes and payoffs unchanged. This trial leaves your Markdown and any saved test untouched.

For more than two outcomes, compare complete report rates in [the festival example](../decisions/linked/#festival). In [Weekend cover](../decisions/linked/#experiments), open **Would a second test help?** to see which reports justify another test. Check the [independence assumption and calculations](../decisions/EXPERIMENTS.md) before using this plan.

### Price an experiment and show a plan

In [Worked decisions](../decisions/), each full calculation opens with your selected values. For the funding example, change the budget from £11,000 to £10,000. Marketing now fits and the two editions together do not. **Note** exports the chosen positions as a Volvelle figure and keeps the original board and trial rules together. Paste those two blocks into **Reopen a funding note** to run a fresh comparison. Neither the prose nor the independently editable figure can change those rules. See [the funding tool](../bets/) to write your own board.

[Try the reading club](../decisions/launch/). At 60% chance of strong retention the expected first-year surplus is £19,200. Test information is worth £1,920 before a £2,000 fee. At 20% the immediate decision changes to Wait. A positive test can change it back to Launch, so the information is worth £3,840. Use **Edit Markdown** to see the exact numbers and **Download Markdown** to keep this worked example. The page keeps the equations fixed. **Open a copy in Decision tree** sends an independent Markdown copy, including dated decisions and reasons, to a new tab on the same site. No note text goes in the URL. Edit the equations there or open the downloaded note in [Decision tree](../decisions/linked/#open). **Copy decision boundary** takes a snapshot of the immediate choices and their fixed outcomes. It excludes the pilot and fee. This action is available for a verified choice between a two-outcome bet and up to five certain alternatives when the chart can express the numbers without rounding.

[Try the retention cohort](../decisions/launch/#cohort). Paste twelve complete monthly counts of the original paying members, starting with all joiners. Exclude new members and anyone who returned after a gap. The example has 500 payments from 100 joiners. At £15 net per payment the strong margin becomes £75 per member. **Use this cohort** links that metric to the strong case in `£/people`. Waiting now leads by £2,400. Neither the weak margin nor the probability of strong retention comes from the cohort.

[Open the dated example](../decisions/linked/#reading-club). The January judgement keeps the original counts, £120 margin and launch plan. The live calculations use the later cohort. Only the worked example checks that counts never increase. Retain this assumption when editing the general metric tree.

These optional lines start at the left edge of a `volvelle tree`.

```text
test: 80% | 80% | 2000
plan: Launch | Open paid enrolment | Run reading circles | Review renewals
plan: Wait | Keep the waiting list | Interview readers | Revisit the offer
```

**Test** takes the probability of a correct report given the first outcome, the same for the second outcome, then one non-negative fee in the tree currency. Use one binary chance against a certain alternative. The test reveals a signal before choosing. For each report, multiply each state's prior by its chance of producing that report. Divide by the sum to update the probabilities. Choose the higher expected value after each report and weight it by the chance of that report. Subtract today's best value to price the information. Subtract the fee to get the net gain. Impossible reports contribute zero. Include the cost of delay in the fee. The test itself cannot change the outcome or remove an option.

**Plan** matches an exact option label and gives plain text for Now, Next and Later. Write one line for each option or omit them all. The plan follows the single leading immediate choice, even if a test would be worthwhile. Ties leave the plan open. An unverified live value withholds both the experiment and the plan. A pin retains its stated amount.

**Copy roadmap Markdown** fixes the current plan as a separate editable roadmap. **Copy standalone Markdown** keeps the resolved decision tree without these optional instructions. To keep the live model, copy the full linked source. A dated record on the launch page keeps your actual choice, reasoning and fixed numbers even when you disagree with the immediate calculation.

### Record a choice and revisit it

Open **Decision record** on a verified linked decision. Pick the option you actually chose, give the reason and a review condition, then add it to your note. Download the full note to keep the record in your files.

Keep one judgement with a choice. In the workshop choose **Review for a brief**, remove identifying details and add any disagreement. Choose **Copy Markdown** or **Download .md**. **Open Decision tree** takes you to the example without sending the finding. You can also keep the file and continue later.

- [Group estimates](../gauge/) carries one revealed question and its summary. **Run offline** records a facilitator’s account of a paper exercise. Neither establishes accuracy or consensus.
- [Premortem](../premortem/) carries one failure from **Risk register** and the number of actions. A scored risk keeps the workshop’s 90% range for its likelihood. An unscored risk stays unscored. Action details, owners and votes stay in the register.
- [Pairwise ranking](../duel/) carries a single contender’s provisional position, wins minus losses and comparison count. Check for ties, loops and unresolved neighbours. The decision remains yours. Other names, criteria and voting history stay in the workshop.

In **Decision record → Include a workshop finding**, paste that one block or choose the file. Check the wording for private details. Only the finding and concern travel into the record. The brief’s proposed options and plans stay separate. Name the concern if missing, give your response and say what would make you reconsider. For example, if cover might cancel, arrange a reserve and switch to Rotate if nobody confirms by Friday. Download the full note. Reopen its dated record and expand **Workshop judgement** to review what you did.

The workshop never supplies a model input. For a group estimate and a live linked probability, **Try two chances** uses percentages you supply. Each scenario changes all live uses of that metric in this decision together. Pins and other inputs stay fixed. In Weekend cover, 20% favours Rotate and 80% favours Book cover. These checks apply only at those points. Your record keeps them separately from the estimate.

The record includes the input values and source paths, an independent decision tree and the chosen option’s plan if defined. The amounts are expected values. An optional prediction creates a `volvelle-forecast` block. You can score it in Obsidian or when reviewing the decision on the web.

Reopen the full note and its live sources. **Decision record** lists earlier choices in that note with the same title and currency. Select the date and source line, check the original reasoning and compare it with today's model. **Compare recorded inputs** pairs a branch only with the same note path and metric ID. The previous reading comes from the recorded inputs in your Markdown. Keep the four labelled paragraphs immediately before the tree for automatic matching. A review adds your evidence and assessment. An outcome also advances the forecast's review date when necessary and appends the result. Undo restores the entire previous note.

**Forecasts across open notes** groups identical event definitions at the same lead time. Check the individual notes for comparability. A Brier score averages squared errors for resolved yes and no outcomes. Duplicate targets within a group are excluded. A calibration plot is offered for 20 or more resolved events, 2–32 distinct predicted probabilities and at least five observations at each probability. These are display thresholds. They do not establish statistical significance.

### Review decisions across notes

In Tools, open [Review past decisions](../decisions/register/) or [try July's register](../decisions/register/#example). Choose the records to include. The review queue uses the selected date. When comparing forecasts, check the evidence for each event before combining scores. A saved register is a fixed copy of selected fields. It leaves out workshop findings and note locations. A reason or assessment you typed can still identify someone. Reopen the original notes to record new evidence.

See [what the register keeps and how it scores forecasts](../decisions/register/README.md).

## Review a funding decision

In **Choose funding**, expand **Choose a different set**. For up to 64 feasible sets, choose a row. For larger comparisons, select the individual bets. A different plan still has to fit the same budget, required bets, exclusions, firm stakes and prerequisites. **Use model recommendation** returns to the highest expected net return. You can leave the budget unspent. A decision to fund nothing has no receipts to review.

The Markdown note records your choice, reasoning and model recommendation separately. The numbered rows record the group, bet, firm stake, odds, payoff, instruction and prerequisite numbers. **Review outcomes** checks those terms and the funded figure before using the original estimates. **Recalculate** ignores the saved choice and reruns the original inputs, so a new trial cannot silently replace a past judgement.

Open [the worked review](../decisions/#review) or [reopen your funding note](../decisions/#reopen). Verify the funded set and its stakes. Leave receipts blank while an outcome is unknown. Enter 0 only when you know there was no return. For each resolved bet, compare the original expected net with actual gross receipts less actual spending. The waterfall separates those two effects. Unfunded outcomes stay unknown.

Record your evidence and what you would do with the information you had at the time. Download a copy with a dated review or copy only the addition. Reopening the copy restores the latest cumulative amounts from the Funding outcomes block. Each new review needs a later date. Changes to the example do not change your vault.

## Saturday buses

[Split four hours of service](../decisions/service/) between the West loop and East line. Moving one of two West departures east raises expected rides from 179 to 183 but doubles the West wait to 120 minutes. Try a 90% chance of a busy market to separate the highest average from the smallest worst regret.

**Work backwards** checks every split up to twelve departures against the average, the chance of reaching the target and the wait on each route. Clear **Keep both routes within the wait limit** to allow service on just one route. **Download Markdown** keeps the assumptions, a metric, the scenarios and the trade-off frontier. Each figure stands alone. Paste the note into **Edit inputs** to recalculate from its input block.

[Test demand estimates](../decisions/service/#demand-check) checks a single timetable against the base and up to three alternatives. Try **Test 25% busy** and **Test 105 East riders**. Each works on its own with four departures but they need different splits. A fifth departure makes one timetable feasible for all three estimates. Each busy chance applies only within its row. Every row must meet the limits.

At the smallest fleet, the check minimises the worst regret over all estimates and possible days. **Copy demand check** keeps the estimates, method and the inputs needed to reproduce it. Paste this note or the full comparison into **Edit inputs**. A copied figure on its own remains a snapshot.
