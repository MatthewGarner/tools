# Test integrity

Read this before adding or changing Node, browser, or meta-tests.

Test the observable contract. For a regression test, demonstrate that the relevant
bug makes the named assertion fail, then show the focused test passing with the fix.
Use an existing failing reproduction or a small, valid mutation when needed; syntax
errors and unrelated failures are not evidence. Routine fixture, naming or harness
maintenance does not require manufacturing a failure unless assertion sensitivity
is in question. Add tests when they protect meaningful behavior, not simply to
mirror a reversible, low-impact edit.

Wait for the state required by the next assertion, not a weaker early signal. If the
state has no honest predicate, keep a documented, bounded settle rather than adding a
generic retry. A negative assertion must first be shown true after the action that is
supposed to change it. Use a known-positive check before treating a tool's silence as
absence.

A bounded delay is valid only where elapsed time changes the asserted contract; name
that temporal dependency or configuration beside the delay.

Start with the focused test. `npm run test:changed` selects against the merge base
with the origin/main branch, including local staged, unstaged and untracked files. Use
`npm run test:changed -- --plan` to inspect the reasons without running anything.
For a quick browser loop, use `npm run test:browser -- --tool rank`; add
`--suites smoke.mjs` to investigate one suite. Explicit tool selection is focused
evidence, not a claim to have checked all effects of a change.

PR CI uses the same selection policy against the proposed merge. Owned tool edits
include consumers and complete registered handoffs; shared code, infrastructure,
deletions and uncertain scope select the full gate. Documentation has a narrow
path allowlist. Non-documentation changes retain all Node checks and goldens.
Check the real dependency graph as well as synthetic examples. For a computed
import, account for every possible target or retain full coverage. A missing
bound can make every code change run the full browser matrix. Keep an
isolated edit and a shared consumer as controls for that regression.
Main and manual CI runs always cover the complete catalogue. Selection lives in
`dev/test-plan.mjs`; suite membership still comes from the executable browser chain.

CI splits the longest browser suites by tool and runs three pieces side by side in
each job (`dev/pw/shards.mjs`). Each tool in a split suite has its own assertion floor
in `dev/pw/tool-floors.json`; raise it when you add checks and lower it only when you
remove them on purpose. Checks that belong to no tool go after `scope.unscoped()` so
they run once. After a large change to suite length, refresh the timings and floors
with `node dev/ci-timings.mjs <run id>` from a green full run. Node tests run side by
side through `dev/node-gate.mjs`, so they must not share files or ports; a test that
reads `performance.now()` runs alone afterwards. Browser checks that measure
animation or response time belong in `SOLO`. A limit in real milliseconds uses
`speedLimit` (`dev/pw/_harness.mjs`): going over it warns on the run and never fails
it, so read "Slower than its limit" warnings before dismissing them. When a piece fails beside others, CI
runs it once more alone: a second failure fails the job, a pass leaves an
"Intermittent failure" warning and both logs. Treat that warning as a bug to fix.

Use `npm run gate` for a full local diagnosis or testing-infrastructure changes.
A routine PR does not need a second full local run before its authoritative CI.
Never repeat passing checks on unchanged relevant content without a new concern.
Diagnose a parallel red using that suite with `--jobs 1`; do not retry until green
or weaken its assertion. Preserve genuine elapsed-time contracts when adjusting waits.

Each runner owns ephemeral origins and evidence directories; relay suites own
separate servers too. Never kill a server discovered by port. Logs and timings are
retained at the evidence path printed by the runner. Full browser runs retain their
assertion floors; focused runs must prove each selected tool reached scoped browser
assertions, not merely metadata checks.

Prefer pure-module tests for exhaustive logic cases and browser tests for actual
integration contracts. Targets are seconds for focused logic, under a minute for
ordinary tool journeys and 2–3 minutes for an ordinary PR; measure before claiming
an improvement. Keep broad timing cleanups separate from changes to selection.

## Calculation correctness

For a new or changed method, name the objective, units, inputs, assumptions,
precision, bounds and failure behaviour. Put the working and limitations where
the person sees the answer. Preserve provenance and distinguish a saved fallback
from a verified current result.

Choose checks appropriate to the claim. Anchor the answer in at least one
independently worked case. Use hand totals, a small enumeration or another
independent derivation. Repeating the implementation in the test can repeat
its error. Exercise these where applicable.

- Test invariants such as conservation, valid bounds, stable results under
  reordering and unchanged choices under a shared cost. Include both directions
  of optimisation. For simulation, fix inputs and seeds and justify tolerances.
- Include zero, endpoints, ties, nearby genuine differences, large common
  terms, invalid units, impossible combinations and stale or missing links.
  Compare before display rounding. A tolerance needs a scale and a reason.
  Check advice, follow-up actions and exports as well as the numeric result.
- Carry the same case through visual edits, DSL, the machine interface and
  the independent reader. Verify live and pinned values and what survives a
  round trip. Use a different, unfamiliar case to judge the overall journey.

The shift example in `decisions/tests/decision-contract.mjs` and
`dev/volvelle-package/reader.test.mjs` exercises a real false recommendation
at break-even. Keep exhaustive arithmetic in Node and a small shared example
in each applicable host.

## Local comparison

On Node 24 with browser and Markdown dependencies installed, run
`node dev/quality-baseline.mjs save /tmp/before.json` on the base revision.
Use a new filename. Run `node dev/quality-baseline.mjs compare /tmp/before.json`
after editing, on the same idle machine. Keep browser versions, RUNS and WIDTH
fixed. For a change to the probe itself, use the same probe on both revisions.

The probe checks cold content and the result of a real interaction, then
exercises the difficult figures in `dev/quality-baseline.md`. Investigate a
median increase over both 20% and 16 ms. Record the comparison, any explanation
and the decision. Keep timing comparisons local. The deterministic tests for
the comparison run in the existing gate. Inspect actual drawings too. This
browser sample cannot establish native startup, physical touch or usability.

## Product journeys

Recreate the failure from a real entry point. Compare the outcome with the
original roadmap priority, including a blank case outside the tutorial. Keep
the check that would have prevented the regression.

- Follow a search alias to the canonical title, then check the accessible
  name and export. Derive catalogue totals from the records actually shown.
- Exercise Tools → editor and Volvelle → lesson → same editor. Switch views
  in the reader. Opening a lesson alone must leave drafts untouched.
- Change one source and verify the live result, an unchanged pin, a dated
  record and Undo. Follow the same Markdown into the independent reader.
- For saving, test reload halfway through, after an edit and with storage
  blocked. Try a second tab and import a private note. Restore a backup to
  an empty store and reopen from Your work. Check excluded content too.

## Volvelle text layout

Run `node dev/volvelle-fit.mjs` from the root with the Playwright and Markdown
build dependencies installed. This covers each shared view, named preset and
grouping in the reader, plus mixed display, body and number faces on both
reading and native drawings. Use `--diagrams` for the standalone gallery
examples and their reversible edits. Run with `--fixtures` to redraw the
golden examples with real font metrics, including slides, comparisons and
secondary outputs. Pass extra Markdown files in either reader mode to include more
reading-layout fixtures. The offline check measures upright text in both
engines and simulates opening a finished SVG without the local font. Inspect
the actual drawings too, especially connectors, rotated labels and emphasis.

The Node identity tests enumerate shared views, map presets, spotlight
horizons, register groups and standalone drawings. Keep variant fixtures in
`dev/figure-variants.mjs` derived from the owning parsers and view menus.
Use a real browser to check zoom, edge clipping and font loading. The
Node assertions protect the SVG contract only.

## Volvelle figures and views

A new diagram must be reachable from both the gallery and the language guide.
Compare both with the Markdown registries, including calculations. A shared
menu alone cannot detect an omitted grammar. Exercise the example, undo it
and reopen the copied block with the real reader. Keep CLI instructions
limited to supported operations. Search by a term a reader would use. The union
of gallery filters must include every figure exactly once. New nested
Volvelle `.test.mjs` files run automatically through `dev/volvelle.test.mjs`.
The coverage check flags unregistered suites. Register a test that needs built
packages or browser dependencies with the actual integration runner before
excluding it from the pure suite.

Search Tools for each gallery title. From the homepage, start a multi-part
decision with your own question and reopen its Markdown. From a figure, copy
Markdown and follow setup to the published reader. In Obsidian Sandbox,
inspect the visible Reading view. A hidden Live Preview can contain a second,
zero-width copy of the same block.

Check every gallery card against its own language guide URL. Try a card, Enter
in filtered search and a bookmarked figure fragment. All stay in Volvelle.
Back should restore the filtered gallery. Check the separate styling and
SVG export route for standalone diagrams.

For a shared editor, follow **Open in Tools** from the guide and compare
the destination with direct entry from Tools. Verify the selected view,
source and an advanced action there. Neither step should change prior drafts.
Start a brief separately and verify the same source and layout. Return
a change to the selected figure and test a stale return against a newer edit.

For a new route into a decision, test a fresh start and an existing draft.
Change an option using the controls, inspect the generated source, undo and
reopen the exported copy. On phones check focus after a long form closes.
A named search for an existing task should keep its original destination.
Check that cancelled transfers leave both source and destination intact.
A metric alone should never fetch the decision engine.

For a phase review, compare the delivered experience with each original
priority. Start from a blank problem beyond the worked examples, including
a non-financial one. Start again from each promised figure and return from
a saved note. Record where someone must retype information, understand
syntax, hunt for a control or make an independent copy. Check which inputs
really update the answer, what stays fixed, and whether a person can
reverse a mistake. A passing example alone cannot establish ease of use.
Report production, preview and unverified outcomes separately. Keep gaps
in the roadmap until someone can complete those journeys.

For a worked decision, try a problem search and a related figure. Follow the
example to its actual comparison. Keep the source tab intact and check that
the destination URL contains no draft or search text. Open an existing note
link offline and verify its chosen inputs in the calculation. Exercise the
appearance switch on each destination as well as loading both themes.

Test a conflicting fence and body setting through native paste and export.
Preview every declared view, reset,
and check that another figure, trial answers and the note are unchanged.
Decode the SVG as an image. HTML can silently repair invalid SVG that fails
in Obsidian. Include a narrow pane and a desktop width in both themes.

Run `dev/pw/volvelle.mjs` against the local server, `npm --prefix dev/volvelle-markdown test`
and `node --test dev/volvelle-package/*.test.mjs` when changing a shared reader.
Check offline HTML with the network disabled and use a sandbox vault for
native checks. Keep these checks in the existing suites.

## Volvelle speed

Use `node dev/volvelle-opening-speed.mjs` for direct visits to the guide,
workflows and examples. Set `MODULE_DELAY=65` to expose sequential imports,
`ENGINE=webkit`, `WIDTH=1280` or `RUNS=7` to repeat a comparison. Measure
from navigation to the requested content in a fresh context. A drawing
must decode. Compare the median and the two-frame estimate on the same
machine. Browser test retries back off by hundreds of milliseconds, so
record these times inside the document. Check the ordinary visit too.
A deep link may start its own analysis immediately. Opening the default
editor must not fetch the solver or test designer. Check that a chart
which arrives after an edit cannot restore a discarded result.

Run `node dev/volvelle-handoff-speed.mjs` for the time from selecting a
guide’s **Open in Tools** link to the first drawing in the full editor.
The probe opens the lesson through the gallery before timing. Each sample
uses a fresh browser context with service workers blocked. The handoff ends
at navigation. Drawing time starts there. The frame estimate includes both
and two animation frames. Check `ENGINE=webkit`, a desktop `WIDTH` and
`MODULE_DELAY=65` to expose chains of module requests. Verify the initial
model as well as speed. Keep folded readers free of editor downloads.

Run `node dev/volvelle-speed.mjs` for the shared editors and a complete brief,
or pass names such as `map paths brief`. Set `ENGINE=webkit` to compare
with Chromium. Each phone-sized session starts from a loaded gallery or
draft shelf with the worker blocked. Compare medians on the same machine.
First measures the active drawing and editor. Mounted requires every plot
to have its drawing. Loading and error panels never count. Edit measures
the next drawing after input. Frame columns include two animation
frames as a proxy for presentation. kB counts decoded JavaScript.
Set `MODULE_DELAY=65` to delay each JavaScript request by 65 ms after the
gallery loads. This isolates chains of imports. It does not model a real
cellular connection or device.

## Editorial interfaces

Editorial live views deliberately keep unneeded controls quiet at rest. Exercise the
visible menu or named return route, not a hidden empty field. Identify wrapped SVG
content by authored semantic data rather than its visual line breaks, and assert each
phone view's own reading purpose instead of expecting a desktop fallback. Motion
checks must likewise exclude controls intentionally dormant until hover or focus.

## Edit-in-place checks

`check-eip.mjs` runs one file per tool from `dev/pw/eip/`. Add a tool's checks to its own file, and helpers that several
tools need to `dev/pw/eip/_shared.mjs`.

## Waiting in browser suites

Wait for a condition with `until`, or for the page to stop changing with `visit` and `settled` (`dev/pw/_harness.mjs`). Do not
add `networkidle` or a fixed sleep: each costs its full time on every run and still loses on a slow machine. The one use for a
fixed wait is proving that something never happens, such as an example never being saved.
