# Volvelle in Markdown

For Obsidian, [download the plugin and try a first figure](https://tools.matthewgarner.me/volvelle/notes.html#obsidian). The GitHub release includes a ready-to-use plugin folder. Without a compatible reader the Markdown appears as code.

Open [the example](example.md) for a product decision with two editable diagrams. The Markdown stays authoritative. Try a different answer in Paths or move a point in Map, then close the exploration to return to the original figure. Trying a change leaves the file untouched.

For hosts that support multiple files, the [portable package](../volvelle-package/README.md) loads only the requested diagram families. Its `enhance` method can turn existing rendered code blocks into figures and restore the original DOM. The single-file options below include all families.

Choose **View** above any figure with several layouts. In a roadmap, switch from Spotlight to Register to check each work item. **Preview** and **Reset** apply only to this reading of the figure. To change the opening layout, edit `style: focus` in the roadmap or put `view=register` on the fence. An explicit fence view takes precedence.

Each gallery example has a layout for the note. Trees keep their branches, maps show dependencies and timelines align dates on a common scale. Choose **Wide figure** or **Wide map** for the original drawing and **Reading view** to return. **Explore positions** lets you try moves. Paths opens with **Explore outcomes**. Explicit alternative views and very dense drawings can use the native compact layout.

To publish the same source on a static documentation site, follow the [host guide](../volvelle-package/HOSTS.md). The handbook example shows the figures without scripts and opens local trials on demand.

In a linked decision, use `min: hours` for time spent or `max: people` for reach in place of currency. Use the same unit for every payoff and linked amount. [See the worked example](../../volvelle/REFERENCE.md#linked-decisions).

## Take a figure into Tools and back

Copy a single figure with **Copy Markdown**. In the matching Tools editor, choose **File → Paste source**. A portable block keeps its authored whitespace. An opportunity tree reopens in the Delivery Lens if that view was selected. The paste stops if you supply another diagram family or include surrounding prose with the portable block.

Choose **Export → Editable Markdown**. In a decision brief, choose **Editable Markdown** beside **Copy as Markdown** below the figure. Inspect the comments before sharing. To bring a change back to the same note, paste the block into **Edit source**, update the draft and review the changed lines. The original header and ID stay in the note. No step requires granting Tools access to your vault.

## Copy a figure for a slide

In Obsidian, choose **Copy for slide** on any figure. It is above the nine editable figures, below a standalone diagram, and at the foot of a metric or decision. Pick **Widescreen 16:9**, **Standard 4:3** or **Half of a 16:9 slide**, check the preview, then choose **Copy image** and paste it into PowerPoint. **Save PNG** gives you a file. A full widescreen slide is 3840 × 2160 pixels.

The figure is laid out again for the shape you pick. It is never stretched or cropped. If its smallest text would fall below 8 pt the image is unavailable and the panel says why. For a roadmap too full for one slide, copy its Markdown into Tools and use **Export deck** to spread it over several.

**Background** starts as white, or as the figure's own colours if you have styled it. **None** leaves it transparent, with dark text for a light slide. Clear **Include title** when your slide has its own title. The image is then 6 in tall to fit underneath. The date stays. The panel remembers your choices until you close Obsidian and never writes them into the note.

The image shows the figure saved in the note, in the view on screen. Close an open draft first. It is a PNG because PowerPoint ignores the fonts inside an SVG. A calculation with an unchecked input has no slide, because the image could not say so.

The [language guide](https://tools.matthewgarner.me/volvelle/guide.html) has the same panel under **Copy slide**. Both use `volvelle/slide-panel.js`. A lesson keeps its example date until you change the source, then its figure shows today's.

New figure types get this without extra work. `slide.test.mjs` and `plugin.test.mjs` go through every registered language and fail if one has no example, no button, no readable widescreen slide, or a title that stays when it is turned off.

## Try the standalone examples

Open **Volvelle-bus-service.md** in a test vault, then choose **Edit Fermi estimate**. Change the number of residents to 10,000 and update the draft. The estimate becomes 450 to 1,000 rides per day. Review the edited line, apply it or use Undo. All [diagram grammars](../../volvelle/diagrams/README.md) share this workflow.

In **Edit weighted decision matrix**, change Sound to 30% and Value to 50%. The arts centre now leads with 4.2. The old mill still has the highest score but remains excluded because of its steps. Review the edit before applying it to the note.

In **Edit option windows**, change `as-of: 2027-06-12` to `as-of: 2027-06-17`. The coach option has closed and sharing a route is now possible. The saved date controls the view even if you open the note years later.

In **Edit decision boundary**, use the slider to see when East wins. Choose **Try tie at 4/7** to see both routes at 140 rides. **Keep chance** changes just the probability in the draft. Review the change before applying it to the note. **Discard trial** or closing the editor abandons an unkept trial.

In **Edit sensitivity chart**, replace the Riders cases with `500 rides: 80 | 540 rides: 160`. The smaller range moves Riders below Fare and Crew cost. Review the change and use Undo to restore the original order.

In **Edit forecast record**, choose **Record result**. Select 27 March, choose Yes and enter `518 rides` as evidence. **Add result** appends the observation to the draft. The Brier score falls from 0.2175 to 0.19375. **Review changes** flags edits to prior predictions, results or the shared rule. The note changes only when you apply the draft.

## Read the notes on a draft

A figure prints your words. Open its editor and unfold **1 note for you** below the figure to see what Volvelle works out from the source. A roadmap names the answer to an open bet that would break the plan. A tree gives the probability at which the best choice changes. Someone reading the note never sees them.

Add `verdict: auto` to the source to print the main line in the figure, or write your own after `verdict:`. Before 0.26.0 the line printed unless you turned it off. The standalone diagrams use [`note:`](../../volvelle/diagrams/README.md#the-line-under-a-diagram) for the sentence beneath them.

## Style a figure or edit its source

Open any of the nine figure editors and choose **Style**. Try a preset or choose local fonts and colours. **Save style** downloads just these settings. **Load style** accepts the same JSON file in another figure or in the web studio. **Apply style** changes the draft in one undoable step. Nothing is written into a note until you review the change.

To style any figure, including standalone diagrams and calculations, put any of these lines inside its Markdown block above the content.

```text
// volvelle.display-font: Georgia
// volvelle.body-font: Arial
// volvelle.number-font: monospace
```

Headings use Instrument Serif by default. Labels and prose use DM Sans. Values follow the body font unless you choose a number font. A note carries local font names. Someone without the font sees a fallback.

In **Edit source**, Ctrl+Enter or ⌘+Enter updates the draft. If the parser reports a line in the raw source, the editor selects it for correction. Pasting an entire fenced block keeps its surrounding code visible for review.

## Connect metric trees in the preview

Choose **Compare assumptions** in a linked decision to try a range, find switches and compare the worst shortfall for each option. With one two-outcome option and certain alternatives, **Price an experiment** compares acting now with waiting for a test. [How the comparison works](../../volvelle/REFERENCE.md#compare-assumptions). These checks stay local and leave your notes untouched.

Select an underlined number in a named metric tree and choose **Review change**. Check the exact source line and follow the effects on live values, pinned comparisons, the decision and its pilot. **Apply to note** is available for an exact block in the active note. This writes a single input. Undo restores it. Use **Copy revised block** to keep the same identity and links, or copy standalone Markdown for an independent figure.

Use the separate `volvelle-metrics` fence. [Metric tree syntax and privacy](../../volvelle/REFERENCE.md#metric-trees) describes how references work. This preview reads explicit local note paths and updates after a note is saved. It never writes the result into a note automatically. Obsidian reads only open calculations and the local notes they explicitly reference. It never searches the vault for matches.

In Obsidian, **Open source** beside a live or pinned input opens its metric’s output line in a new editor tab. Expand **Used by** on the metric to follow each direct reference back to its exact line. The block number counts metric and decision fences together from the top of that note. Live inputs follow verified changes. A pin keeps its saved value even if the source changes.

Missing or conflicting IDs leave the input without a jump. Check the path and ID before trusting an earlier value. If the saved location shifts during a jump or an open editor has different text, the plugin leaves the cursor alone. Opening a link never creates or edits a note.

The [linked decision example](../../volvelle/REFERENCE.md#linked-decisions) pairs a metric with a `volvelle tree` block. Try a live probability, pin it at the original estimate, or repair a moved input after reviewing the proposed line. **Copy standalone Markdown** creates a regular tree for Tools or a note that needs no access to the source.

[Download the reading club example](https://tools.matthewgarner.me/decisions/launch/) using **Download Markdown**. Change `Chance = 0.6` to `Chance = 0.2` and save the note. The plan follows Wait while the pilot becomes worthwhile. **Copy roadmap Markdown** makes an independent plan. Dated entries stay fixed.

In either browser reader, call `enhance(article)` once per document to resolve local references across rendered code blocks, including a source further down the page. Call its disposer before re-rendering. A single `mount` is isolated. Neither browser reader looks outside its supplied blocks or reads other notes.

## Edit a roadmap or timeline

Choose **Edit work** to see which items need the selected work. Rename it, change its lane, horizon, status or note, then choose **Update figure**. A rename follows existing references. If a change would silently point a dependency at different work, resolve it in **Edit source**.

Choose **Edit dates** to change a forecast. P50 and P90 indicate a 50% and 90% chance of finishing by those dates. An actual start records something that happened. A dependent milestone keeps its duration and recalculates its finish. Set the preparation time on a fixed event to see when you need to decide. The review shows changed estimates or decision dates. A Markdown copy retains the target and confidence level of an explicit forecast.

## Edit an opportunity tree

Choose **Edit branches** and pick a source line. Check the parent path, edit the label or change the status. You can also add an opportunity under an outcome, a candidate solution under an opportunity or an untested assumption under a solution. **Update figure** or **Add to draft** changes only the local draft. The tree and Delivery Lens use the same source. A broken assumption flags a risk to the solution. A status alone cannot establish what happened.

## Change a Wardley map

Choose **Edit evolution**. **Needs** lists what the component depends on. **Needed by** lists its direct dependants. Choose a stage or enter an exact position from 0 to 1. Named stages use their midpoints. At 0.25, 0.5 and 0.75 the next stage begins. Placing a component mentioned only in a dependency adds its declaration and keeps the chain intact. Vertical placement follows dependencies.

Both editors support **Edit source**, **Undo**, **Reset draft** and **Copy Markdown**. Close the draft to discard unapplied edits. In Obsidian, review the original and proposed lines before applying a change. A stale note stays untouched.

## Review positions on a map

Choose **Explore positions**. Move a diamond, use the arrow keys or type both coordinates. The trail and the change in zone show what your move means under this map’s rules. A position represents a judgement. Moving it does not record new evidence.

**Undo** steps back one draft edit. **Reset positions** clears the moves since the last source update. **Reset draft** returns to the original. Use **Edit source** to change labels, tests, colours or zone rules, or to paste a single map block. A copy includes the draft positions and comments, without the original ID, references or surrounding note.

In an active Obsidian note, **Review changes** shows the exact lines before you choose **Apply to note**. A newer edit prevents the write. The same undo and copy-only rules as for trees apply. Closing the exploration discards unapplied edits.

## Change a portfolio

Choose **Edit bets** and select a bet by group and line. Enter a single amount or a range such as `12–18`. An amount can end in `k`, `M` or `B`, read in the unit of the figure. Odds use percentages. The stake is spent on every attempt and the payoff is received only on success. A stop condition and date flag when to reconsider, without changing the odds.

The portfolio adds the outcomes of all bets with valid inputs. Its loss chance is the share of 40,000 seeded runs below zero. Enter the middle 90% of each input distribution. The chart shows the 10th, 50th and 90th percentiles of the results.

The simulation samples each range independently. It uses a normal distribution for odds and clips them to 0–100%. Amounts use a lognormal distribution for positive ranges and a normal distribution with a floor of zero for ranges starting at zero. Each bet has its own draw for success in the baseline. A stress test uses one shared draw against each bet’s odds to show how much a common outcome could matter. Neither scenario measures actual correlation.

## Revisit a decision brief

Choose **Edit brief**. The **Section** picker separates the original decision from options, evidence and review conditions. Classify each claim by its basis. References stay in the source and the reader never follows them. Use **Edit source** to revise a field that spans several lines or to update a reference.

Choose **Record a review** to append a date, what changed and what it means. **Add review to draft** keeps the original authorisation, unresolved questions and earlier reviews intact. Use **Section** to read any review, or set `view: review` in the source for the history.

In either editor, **Undo** and **Reset draft** operate locally. **Copy Markdown** includes the figure’s source, comments and any links in it. Check them before sharing. In an active Obsidian note, **Review changes** shows the exact proposed edit before **Apply to note**.

## Revise a conditional plan

Choose **Explore outcomes** and try an answer in Ripple, or select work to keep or avoid in **Work backwards**. These choices never enter the source. A branch appearing in a rehearsal does not mean it has been approved.

In Ripple, select a question and choose **Edit question**. Revise the question, signal, latest reading, decision threshold, learning method, owner or answer date. **Update question** makes a single undoable edit. It clears the rehearsal and shows the evidence with the authored plan. The threshold is the author’s criterion. The reader never turns a reading into a recorded answer automatically.

Use **Edit source** for conditions, assumptions, work, presentation settings or a returned plan. The review flags changes to explicit answers. **Copy Markdown** includes source comments and the selected figure view while omitting the note’s ID, links to other figures and all rehearsal choices. In Obsidian, **Apply to note** keeps the original block header. New warnings and conflicts must be resolved before saving.

## Try a Volvelle decision tree

Paste this decision tree into a note.

````md
```volvelle tree id=weekend
title: Weekend cover
currency: £
Hire?
  Book cover: -500
    Demand
      Busy (p=60%): 2000
      Quiet (p=rest): 100
  Wait: 100
  Rotate: 250
```
````

Choose **Explore decision** to test a probability or payoff. The figure updates as you drag a fixed input. Release the slider to rerun a simulation. **Show working** explains the result. **Edit source** lets you inspect comments and change branches or settings. **Undo** steps back through the draft. Closing it restores the original.

Open **Compare outcomes** to compare one option with its strongest alternative. For the example above, cover earns −£400 on a quiet weekend and £1,500 on a busy one after costs. To match rotation at £250, cover needs £650 of that £1,900 difference. The choice changes at about 34.21% busy weekends. Try 25% or 45% to see the calculation in the draft. Undo restores each earlier version.

The calculation assumes fixed inputs and a straight line between the two values tested. Other explicit probabilities share the balance proportionally. A single remainder takes the unused probability. For ranged inputs, a later decision on the same branch or an event with several outcomes and a remainder, use the slider and inspect **Show working**. The slider holds every other input at its average. The simulated choice can change at a slightly different point.

When a decision has ranges, open **Worth finding out** to see which figure to research first. It lists how much better you would do on average if you knew one figure exactly before choosing. Choose an input in the list to test it.

**Style** sets the palette, custom colours and local fonts for reading and wide layouts. The samples show light and dark variants with contrast adjustments. Leave a colour blank to inherit it. **Apply style** makes one undoable change to the draft.

**Copy Markdown** copies just this tree in a new Volvelle block, including comments and settings in the source. It omits the original block ID and the rest of the note.

In Obsidian you can also paste one returned block into **Edit source**. Choose **Update draft**, then **Review changes**. Check the lines and the decision before choosing **Apply to note**. This preserves the original fence and ID. If the note has changed, copy your draft and reopen the current version before trying again. Use the editor’s Undo in Live Preview or **Undo update** in the temporary Reading view notice. A block without an exact location in the active note stays copy-only. The plugin never searches other files for a match.

In a preview that hides the opener, use `volvelle-tree` as the language.

## Build the offline packages

From the repository root, with Node and npm installed, run

```sh
npm --prefix dev/volvelle-markdown ci
npm --prefix dev/volvelle-markdown run build
```

Only packaging uses esbuild. The two output folders in `dist/` include local fonts and their licences. Neither renderer needs a server, an account or a network connection.

**Obsidian** — Copy the entire `dev/volvelle-markdown/dist/volvelle-figures` folder into `.obsidian/plugins/` inside the vault you choose. Reload Obsidian, enable **Volvelle Figures** under Community plugins and open the example in Reading view. Building does not install the plugin or access any vault.

Use `volvelle paths view=ripple` or `volvelle map` after the opening backticks. The same processor accepts `volvelle tool=map` and existing `dsl tool=map` blocks. Each diagram uses the native tool's DSL and settings. When an embedded preview hides the opening line, use the single-word language `volvelle-paths` or `volvelle-map` for the default view. Unqualified `dsl` remains code.

**Other Markdown hosts** — Copy `dev/volvelle-markdown/dist/browser/` alongside the host. In the host's fenced-code handler, pass a dedicated element, the complete info string without backticks, and the unmodified body.

```js
import {mount} from './browser/volvelle-markdown.mjs';

const dispose = mount(container, 'volvelle paths view=ripple', source);
// Call before removing the block or mounting an edited version.
dispose();
```

## Assemble a release

Use the same version in both manifests. After installing the packaging dependencies above, run `node dev/volvelle-package/release.mjs` with Node 24, npm and zip. It writes a new versioned folder under `dev/volvelle-package/dist/`. You can instead pass an empty destination directory. The output includes the plugin files, both zipped integrations with font notices, an installable tarball, the same nine-figure brief in Markdown and offline HTML, and `SHA256SUMS`.

Run `node --test dev/volvelle-package/package.test.mjs` with unzip and the browser dependencies below. This builds a release in a temporary directory, verifies archive contents and checksums, installs the tarball in a clean offline consumer, and opens the HTML directly from disk.

## Test

With the repository’s Playwright dependencies, Chromium and WebKit installed, run `npm --prefix dev/volvelle-markdown test`. It builds both packages and exercises them offline in both browsers using an Obsidian API stub. This test does not open the desktop application.

After building, run `node dev/volvelle-note-speed.mjs` for a local comparison in a synthetic note. Optionally supply two paths to built main.js files. The probe alternates builds in fresh browser contexts. It reports registration, first decision, two-frame presentation times and how many figures were rebuilt after one changed input. Use `COPIES` to vary the number of six-figure models and `RUNS` to change the sample count. These measurements exclude disk I/O and native vault startup.

Use `MIXED=1 node dev/volvelle-note-speed.mjs` for a long note containing two sets of the poster and inline diagram examples. Each copy uses distinct titles. Times run from script insertion to plugin registration, first poster decode, two more animation frames and all figures drawn. The last two measures report elapsed time for a continuous pane drag and count changes to the first inline chart observed across animation frames. Keep the two builds on the same examples. Use the plugin tests for delayed attachment, hidden resize, reactivation and disposal, then check a visible note on a real device.
