# Timeline

Timeline is the suite's **timing-forecast** instrument. Its executable
vocabulary is the parsed model in `parse.js`; this glossary fixes the meaning
around it.

## Language

**Milestone**:
A dated event or forecasted delivery point. An open milestone carries a P50–P90
range; it is not a delivery promise.

**Actual start**:
An authored, observed work-start date: `[started: YYYY-MM-DD]`. It is optional,
never inferred from the finish distribution and never a planned start. An actual
start plus P50/P90 finish gives estimated calendar spans, not effort, progress or
a duration distribution. Completed work ends elapsed time at its actual finish;
open work uses the same effective UTC today as the chart. Contradictory future or
post-finish starts remain visible as authored facts with warnings, but calculate
no duration. Fixed external events cannot carry work starts.

**Fixed event**:
A date outside the team's control, written `[fixed]`. It certifies the date,
not that every other milestone must precede it.

**Decision lead**:
An explicitly authored preparation time on a fixed event, written
`[lead: 6w]`. It is the time needed after a decision and before that event.
It is not a duration forecast and creates no `[after:]` link: a fixed event is
a date, not work that something waits on.

**Last responsible moment (LRM)**:
The derived **decide-by** date: fixed-event date minus its decision lead. It
means “decide by this date to retain the stated lead time”, not “the decision
will happen then” and not “the downstream event is guaranteed”.

**Decision clock**:
The visible Timeline receipt for a decision lead: its derived decide-by date,
the stated lead, and the fixed event that anchors it. A closed clock is an
urgent planning condition, not a rewritten forecast.

**Merge risk**:
The probability-modelled chance that every lane forecast clears a date. It
remains separate from a decision clock; `[fixed]` alone does not make an event
a binding programme dependency. Links change what counts as
independent, in two ways. An open milestone that a derived open milestone is
built on, directly or down a chain of derived ones, is left out: the later one
being done implies it. A dated milestone covers nothing, because its dates are
only what was written and its forecast does not depend on what it comes after;
a derived one with an actual start covers nothing either. A lane left with
nothing open by this rule is left out and named, with what it is counted
through. And two lanes that still count but both
wait on the same open work are not independent. Where both finishes are worked
out from that work, each keeps its own chance and `shared.js` works out how
often they land together, by giving the shared work one value for all of them in
each of an even spread of cases. Where one
has written dates, nothing says how it follows the work, so the lanes are
multiplied, which understates the chance, and the readout says it is a floor.

**Predecessor**:
A milestone another one comes after, written `[after: Label]` on the later one
and matched by label alone (lane not included). A link is a claim about order,
not a promise: a dated milestone keeps its dates and is only checked against
its predecessors; a derived milestone's finish is worked out from them. A
predecessor that another listed predecessor's finish is worked out from,
directly or through a chain, plays no part in the arithmetic, because the later
one finishing implies it. A link alone does not imply it: work with an actual
start or its own dates can finish before what it comes after, so then both count. Predecessors built on the same open work are read
together, as lanes are; others are treated as independent. A derived finish
treats its start and its duration as independent of each other.

**Duration**:
An authored estimate of working time from the moment the work starts, written
`[takes: 6w..8w]`. It is not the uncertainty interval of a date. It is fitted as
a lognormal with the written P50 as its median and the written P90 as its 90th
percentile (a single value is a point), so it cannot be negative and may
overrun more than it underruns. A **derived milestone** has no date: its finish
is its start plus its duration, on a day grid, never by sampling. Its start is
the actual start when one is written (predecessors then play no part), and
otherwise the latest of its predecessors' finishes and today, because work that
has not started cannot start before today. A predecessor that is still open has
not finished by today, so its finish is taken given that; the predecessor's own
written range is the author's and stays on the chart as written, past days
included, because a range left behind today is the prompt to estimate again. Its median start is an expected
start, drawn differently from an actual start. The sum of two late cases is not
the late case of the sum, and the tool must not print it as one.

**Deadline chance**:
The chance an item with `[before:]` finishes by its deadline day. Open ranged work
is asked exactly what the Forecast asks of it, through the same curve and function:
the chance it is done by that day, given it is not done by today. A written range is
the normal curve through its P50 and P90; a derived finish is read off its own
distribution, which is skewed, never off a normal refitted to it. So one milestone
has one chance on every surface. Both are read at the same moment, so the chance of
finishing by a P50 day is 50% whether the dates are written or worked out (within the
rounding of a worked-out finish to a whole day). Where some of the range lies behind today the
unconditional figure reads higher; it is shown beside the current one as the
figure **as written**, labelled as including days already past, never instead of it.
A deadline of today on open work reads **due today**, not as a chance.

**Lane**:
One workstream: it is finished when every open ranged item in it is, so its
chance of being done by a date is the smallest of its items' chances, and its
shown P50/P90 are the latest item's. An open lane has not finished by today, so
its chance is conditional on that: a lane past its median reads lower than the
plain normal. Unlaned milestones are one lane; a lane whose latest item is a
single date is left out, and the readout says so. Lane names compare without
case or repeated spaces.

## Field contract

Timeline is a calibrated **Field**, not a delivery board. Every live form,
native SVG and presentation uses the same chronological vocabulary: a forecast
has a P50 point, its interval ends in a P90 cap, and a fixed event is a vertical
fact. The field's rules and shared ruler establish place; they are not
commitment bars. Done may be green and an overdue fixed event may be red. Risk,
forecast movement and ordinary uncertainty must remain legible through text and
geometry without depending on colour.

The DSL is visible in the artefact, not merely retained in parsing:

- `font` selects the same locally bundled Chapter or DM Sans typography used by
  Roadmap. `style` selects field, review, decisions or register; the picker writes
  this canonical source setting, not a second hidden visual state. Review requires
  a separately selected snapshot baseline.
- `palette` and `accent` derive the paper and rule scheme in every Field output;
  they never turn uncertainty into decorative badges.
- An authored note is a measured secondary fact beneath its milestone dates in
  live, native, presentation and Markdown output. It wraps rather than clips.
- An authored verdict occupies the Field receipt; `verdict: off` removes that
  receipt while leaving other facts intact. A live decision clock remains
  independently visible.

Comparison identifies an item by normalized lane, label and its occurrence
within that lane. Moving a milestone to another lane is deliberately a drop plus
a new milestone: lane membership is a meaningful portfolio fact and the DSL has
no stable ID to claim otherwise. A change may therefore preserve historic P50,
historic P90, actual start, or a former fixed/forecast state; historic marks are inert
and visually distinguishable by construction, never colour alone.

Native SVG is exhaustive and may grow vertically. Presentation exports must
account for the complete selected view: every milestone, note, decision clock
and historic dropped item. A single-slide copy must refuse if it cannot fit;
complete slide sets paginate rows and commentary while repeating the header,
lane context and identical chronological scale on every page. No interval may
be divided across a page boundary, silently selected away or cropped. Font
measurement and painting use the same font, and detached exports embed it.

Live editing stays quiet at rest, but never undiscoverable: every milestone has
an accessible menu, every named lane plus the unlaned field has an add route,
and keyboard focus reveals the relevant control. Escape cancels without source
change; invalid input remains visibly invalid; commit and undo return focus to
the initiating Field target. Popovers remain on-screen at every supported
viewport. The canonical URL carries source state, including its declared view and font; snapshots, Premortem handoff, next-up selection and motion all retain
their existing semantics.
