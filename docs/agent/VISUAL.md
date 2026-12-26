# Visual work

Read this for visible layout, styling, SVG, motion, or interaction changes.

Both themes and phones are first-class output. Use design tokens rather than raw
colours; validate any new palette against its real surface. Tap targets are at least
44px, text inputs at least 16px, and wide artefacts pan or re-layout rather than
shrinking below legibility. Motion respects reduced-motion.

Inspect the actual screenshots before offering a preview. For a new or substantially
changed tool, compare the desktop and phone contact sheets against a shipped sibling
with `dev/pw/bar.mjs`; exports remain based on the wide artefact. Capture goldens only
for intentional visual changes, then use the normal gate before review.

## Suite principles

Drawn from what Timeline, Roadmap's Spotlight, Case file and Frequency do well (December 2026).
A tool may break one only with a stated reason.

1. **One surface.** The picture sits on the paper. Use at most one tinted plane, and
   never put a card inside a card or a framed chart inside a tinted panel.
2. **One answer, said once.** Each view has a single headline: one large figure or one
   sentence, in the reading serif. Supporting facts are quieter and smaller, and no
   paragraph is set in bold. If a fact is already in the picture, it does not appear
   again underneath.
3. **Controls sit beside what they move.** Use a ruled rail on desktop. On a phone the
   picture comes first and the controls follow directly. Labels are 16px and in
   sentence case. Section heads use the display face, not tracked capitals.
   Every tool works alike: underlined tabs change the view, a filled segment picks a
   setting, document buttons stand in the title row on a wide page (`dockControls` in
   `assets/workspace.js`), and a page has at most one purple button, its main action.
4. **Colour carries meaning.** The subject's main actor gets the strongest colour and
   context stays quiet. The accent marks the answer. Run every chart palette through
   the dataviz validator against the real paper, in both themes.
   The drawing shows the finding its headline states: what the answer counts or names is
   what the accent and the thickest line pick out, and one line under the drawing says how
   to read it. Decision tree (branches as thick as their odds), Opportunity tree (work
   under way, back to the outcome) and Wardley map (the part most depended on) do this.
5. **Legible at rest.** Live chart text is at least 12px. Labels sit in place, not in
   legends, and the axes say what they measure.
   Page text uses seven sizes: 13, 14, 16, 18, 20, 24 and 28px. The answer stands apart
   at 44px (42px in a drawing) and 32px on a phone, in one typeface from first word to
   last, figures included. A wrapped headline breaks into even lines and keeps its figure whole.
6. **Motion shows change.** When an input changes the answer, the change moves once,
   along the path it really takes. There is no ambient motion. Under reduced motion
   the final state appears at once and a frame is never left empty. A change below the
   screen waits until the reader reaches it (`assets/change.js`).

## Instrumental editorial systems

When a tool needs a presentation-quality visual family, begin with the reading job of
each view, then give every view one strong spatial primitive. Do not make a single
generic dashboard/card pattern wear four labels. Roadmap established this useful
precedent:

- time and sequence → an occupancy field whose physical width communicates duration;
- portfolio and commitment → an open ruled ledger;
- a decision or narrative → one dominant reading surface plus a factual rail;
- accountable review → a formal table with explicit fields.

The family can still share one grammar: a strict grid, strong type hierarchy, flat
forms, square geometry, generous paper, hairline rules, and purposeful asymmetry.
Colour is a semantic signal (for example, commitment state), not an ornament, brand
stripe, or substitute for hierarchy. Prefer removing a mark, fill, label, or border
to adding one. Repeated facts should normally appear once in the place that owns them:
for example, a Grid lane belongs in its rail, while a span is legible through width.

Live and exported forms are one system projected for different jobs. Live preserves
scanability, drag targets, and contextual controls; resting authoring affordances stay
quiet and appear on hover/focus. Export privileges five-second comprehension and must
never fall back to a legacy card treatment. Keep the semantic DSL and renderer model
as the common source of truth rather than styling a second, incomplete export path.

Treat export pagination as layout, not an item-count bucket. Estimate or measure the
same packed tracks, rows, wrapping and footer reserve that the renderer uses. A normal
representative fixture should remain one deliberate 16:9 artefact in every selected
view; dense or wordy work earns continuations before any content reaches the footer.
Lock that expectation with a regression alongside overflow tests.

The review bar for this class of work is desktop, phone, dark theme, complex data
(including overlapping/spanning work), and actual Copy-PNG/page-set output—not an
isolated attractive screenshot. Use the golden suite and a fresh, harsh visual review
to challenge unnecessary marks, weak item delineation, export/live divergence, and
unearned blank space before calling the family complete.

## Figure identity

Check the complete view registry, including the less visible alternatives in
a picker, comparison and presentation output. Try default, customised and
reset typefaces. Inspect a figure followed by an unstyled one to catch leaked
state. Measure labels after the host has applied its zoom. A nominal SVG size
cannot establish legibility on screen. Use the real width for stacked layouts.

The [design system](../../ARCHITECTURE.md#the-design-system) owns figure
roles and persistence boundaries. Extend an existing reader or editor.
Keep the choice in source when it is part of the figure. Keep the ordinary
path free of font scans, network lookups and duplicate editors.

## Shared identity

The personal website owns the canonical identity folder in its source tree; Tools checks in a pinned copy at
`assets/identity`. Update it with `node dev/sync-identity.mjs --from <canonical-identity-directory>`,
then regenerate both service workers. `--check` detects asset or static masthead drift.
Fonts are local and counted in the cold-load budget. The appearance preference is
origin-local and defaults to the OS. The footer offers a reset only after an override; it never enters a model URL.

Keep identity selectors prefixed `mg-`. Tool actions belong in `[data-tool-header]`.
`assets/identity-tools.css` maps the HTML shell's colours on body; root renderer tokens,
Chapter font/palette selections and SVG text measurements remain independent. A late
identity font load may move a workspace, so its existing fit controller reconciles after fonts settle.

Alarm and Decision tree (December 2026) are the worked examples of these principles: Alarm for a page of sliders
and pictures, Decision tree for an editor beside a drawing. In a drawing, give each row of text its own
baseline and measure a label against the room it has before choosing its wording.
