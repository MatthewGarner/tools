# Timeline quality plan

Based on [PR #82](https://github.com/MatthewGarner/tools/pull/82), release `e86ad0ef`. These are proposed fixes. The screenshots show the release before any corrections. All examples are fictional.

**Status, 15 December 2026.** All nine issues are resolved on `worktree-timeline-quality`, each with a check that fails without its fix. These choices depart from the proposals:
- **Issue 2.** A deadline on open ranged work now uses the Forecast's own curve and function for its milestone, so the two agree exactly. Linked milestones are included, and figures elsewhere move by a point at most (the mobile-app example's Store review goes from 87% to 86%). The figure as written appears beside it, labelled as including days already past, only where some of the range lies behind today. A deadline of today on open work reads "due today".
- **Issue 4.** Source warnings no longer hide the forecast's own notes.
- **Weight.** The Forecast dialogs now load on first use (`timeline/forecast/dialogs.js`), so the fixes fit Timeline's existing weight allowance.

**Release priority.** Fix the interpretation of probabilities and the recovery search before relying on Timeline for commitments. Then protect scenario work across views and dates. Finish with keyboard and upgrade behaviour. Keep the [Timeline model contract](../../../timeline/CONTEXT.md), existing saved plans, templates, snapshots and links compatible.

## First · Make the forecast trustworthy

### 1. Workstream percentages are inverted · Critical

Open **East Wing reopening → Forecast assumptions** at 12 March 2027. The combined 55% agrees with the model. The panel lists the chance of missing the date without labelling it as such.

| Workstream | Panel | Chance of finishing on time |
| --- | ---: | ---: |
| Exhibition | 8% | 92% |
| Collections | 9% | 91% |
| Visitor services | 14% | 86% |
| Building | 24% | 76% |

**Fix.** [The panel](../../../timeline/forecast/controller.js#L166) subtracts [`lateProb`](../../../timeline/mergebias.js#L41) from one. Despite its name, the function already gives the chance of finishing by the date. Use that value directly and label the column “Chance of finishing by [date]”.

**Pass when** a single modelled workstream matches the headline and the unrounded independent probabilities multiply to the joint result. Check both the original date and a changed date.

[Breakdown](images/10-breakdown.jpg) · [Headline](images/02-forecast.jpg) · [Approved prototype](images/reference.jpg)

### 2. A single task shows two chances for the same day · Critical

```text
title: Handover
today: 2027-01-01
Sign-off 2027-01-02 .. 2027-01-10 [before: Handover]
Handover 2027-01-02 [fixed]
```

Forecast shows **11%** by 2 January. The deadline shows **53%**. The [forecast](../../../timeline/mergebias.js#L41) conditions on unfinished work as of today. The [deadline calculation](../../../timeline/derive.js#L59) uses the original distribution through the end of the day. Neither the buffer nor another task explains the gap.

**Fix.** Make the current conditional chance primary. Label the other figure “Original deadline estimate” and explain its day boundary. Preserve explicit buffers and derived duration calculations. Carry the distinction through Decisions, the inspector, Markdown and slides.

**Pass when** both figures have an unambiguous date and basis in this fixture. Add cases with a lead time, a buffer and linked work. Moving the test date must leave authored deadlines intact.

[Desktop](images/13-one-task.jpg) · [Phone](images/14-phone.jpg)

### 3. Recovery overlooks shifts shorter than a week · High

```text
title: Five-day launch
today: 2027-01-01
Test 2027-01-05 .. 2027-01-08
Release 2027-01-05 [fixed]
```

**Explore a path to 80%** stops at 48%. Moving Test three days earlier gives **85%**. [Candidate ranking](../../../timeline/forecast/forecast.js#L118) requires a full seven-day gain before [the search](../../../timeline/forecast/forecast.js#L135) considers smaller shifts.

**Fix.** Rank recovery candidates using their largest permitted step up to a week, using unrounded gains. Keep the “A week earlier” comparison strictly weekly. Recompute dependencies after each move and find the smallest final step that reaches the threshold.

**Pass when** the search finds the three-day move, agrees with manual projection and respects locked items. Test limits of one to six days, monthly estimates and the existing East Wing route. A possible shift still needs a human feasibility check.

[Search result](images/06-path.jpg) · [Three-day adjustment](images/07-manual.jpg) · [East Wing route](images/03-route.jpg)

### 4. The presentation conceals excluded work · High

```text
title: Spring release
today: 2027-01-01
Product: Checks 2027-03-01 .. 2027-03-02
Event: Launch 2027-03-04 [fixed]
Operations: Deployment 2027-05-01
```

**Present** shows over 99% by 4 March. The model excludes Operations because its last estimate is a single date. A reader of the cover cannot tell that the 1 May deployment sits outside the calculation.

**Fix.** Give the [workspace](../../../timeline/forecast/workspace.js#L9) and [export cover](../../../timeline/forecast/chart.js#L108) one shared scope summary. Show “1 of 2 workstreams modelled” and identify the excluded work. Distinguish work counted through a dependency from work left out. Preserve the lower-bound warning for shared dependencies.

**Pass when** a reader can identify the exclusion from the first slide, PNG and SVG. Test stale estimates and unplaced work too. For long lists, retain counts on the cover and give details on a continuation page.

[Workspace](images/08-limits.jpg) · [Assumptions](images/08-scope.jpg) · [Presentation](images/09-present.jpg)

## Next · Preserve the planning context

### 5. Switching views resets the question · High

Choose **20 March** on East Wing with no active test. Open Decisions and return to Forecast. The result changes from **82% by 20 March** to **55% by 12 March** without a milestone edit.

**Fix.** [Changing layout](../../../timeline/app.js#L480) writes a style setting into the source. [Synchronisation](../../../timeline/forecast/controller.js#L332) treats it as a new plan. Preserve the target, confidence threshold and exclusions across presentation-only edits. Remap exclusions by milestone identity when line numbers change. Keep the authored layout in the source.

**Pass when** every view round trip preserves the chosen question with and without a scenario. Repeat after a font or palette change. Loading a genuinely different plan must use its own settings.

[Before Decisions](images/11-before.jpg) · [Back in Forecast](images/12-return.jpg)

### 6. Undo and saved scenarios lose recoverability · High

- **Undo.** Apply the unsaved East Wing recovery and undo it. The source returns to 55%, but the editable 80% test is gone. The prototype restored both.
- **Day rollover.** With no authored `today`, use the two lines below. On a simulated 1 January 2027, save a seven-day earlier shift. On 2 January, [the new bounds](../../../timeline/forecast/forecast.js#L63) reject that shift. The record remains stored. This was a model and storage test, separate from the same-day screenshots.

```text
Cutover 2027-01-09 .. 2027-01-12
Launch 2027-01-09 [fixed]
```

**Fix.** Pair [Apply](../../../timeline/forecast/controller.js#L185) with the exact pre-apply test in undo history. Add an optional effective date to [saved scenarios](../../../timeline/forecast/library.js). Let users inspect the saved state and explicitly recalculate for today. Keep older records readable and offer their original source and changes if recalculation fails. Never silently rewrite a saved plan.

**Pass when** Undo brings back the editable test, Redo reapplies it once, and a saved scenario remains inspectable across midnight and backup restore. Verify legacy records and links. Share should carry the visible estimates while keeping the private library out of the URL.

[Review before Apply](images/04-review.jpg) · [Library after Undo](images/05-undo.jpg) · [Named save on the same day](images/19-library.jpg)

### 7. Repeated milestone names hide the affected workstream · High

At 390 px wide, create 24 sites with a “Readiness review” in each. Give Sites 1, 12 and 23 the same 5–25 March range. Select Site 1 and move it a week earlier. The suggestions and final confirmation omit the site.

**Fix.** Reuse a workstream-qualified label in the [selector and ranking](../../../timeline/forecast/workspace.js#L108), locks, recovery steps and [change review](../../../timeline/forecast/controller.js#L185). Include it in accessible names. Add an occurrence number for duplicates within a workstream.

**Pass when** a reader can identify the site before applying and only its estimate changes. Check duplicate labels and dates on desktop and phone in both themes.

[Phone overview](images/15-mobile.jpg) · [Suggestions](images/16-select.jpg) · [Adjustment](images/17-whatif.jpg) · [Confirmation](images/18-confirm.jpg)

## Then · Keep controls and updates predictable

### 8. Keyboard focus disappears after a quick change · Medium

Tab from the slider to **−1 week** and press Enter. The adjustment works but focus moves to the document body. The button is still enabled.

**Fix.** [The redraw](../../../timeline/forecast/workspace.js#L140) replaces the focused control. Keep it mounted or restore focus by action and milestone. At a movement limit, focus the slider and announce the new value.

**Pass when** two Enter presses make two adjustments without refocusing. Check the limit, reverse direction, and verify announcements with a screen reader.

[Before Enter](images/20-keyboard.jpg) · [After Enter](images/21-after.jpg)

### 9. Returning visitors can miss an update · Medium

The public site showed the older four-view interface in both an existing and a new tab while another Tools page was open. Server files matched the release. This fits the [documented worker lifecycle](../../../ARCHITECTURE.md#L127). Activation after closing all tabs was not tested in that browser. The release probe disabled service workers.

**Fix.** In [worker registration](../../../assets/pwa.js), detect an already waiting update and one that finishes installing during use. Explain how to save work and close all Tools tabs before reopening. Preserve atomic releases and avoid forced reloads.

**Pass when** the [existing upgrade test](../../../dev/pw/pwa-upgrade.mjs) also covers the notice. With workers enabled, keep another tool open during an upgrade, save a Timeline draft, close all controlled tabs, reopen and verify Forecast, the draft and offline use.

[Existing tab](images/01-existing.jpg) · [New public tab](images/02-fresh.jpg) · [Clean release](images/02-forecast.jpg)

## Verification before release

1. Turn each reproduction into a failing assertion first. Keep model checks in [Timeline’s tests](../../../timeline/tests/forecast.test.mjs) and user journeys in [the browser suite](../../../dev/pw/timeline.mjs). Check visible wording and focus alongside the numbers.
2. Run focused tests and `npm run test:changed`. Inspect desktop and phone renders in both themes and open actual exports. Exercise legacy templates, linked plans, named scenarios, backups and Undo with synthetic data.
3. Follow the [release guide](../../agent/RELEASE.md). Confirm the tested preview, required CI and approval. After deployment, check both a fresh browser and a returning one with service workers enabled.
