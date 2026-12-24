# How it's built

The tools in this repo are small, sharp, and share a spine. This document is the
spine — the properties that hold across every tool, and the reasons they're shaped
the way they are. It's deliberately not an inventory: the list of tools, the path
map across the collections, and the browser suites all live in code that's checked
at test time (`dev/tool-dirs.mjs`, `dev/suite-pages.mjs`, `dev/origins.mjs`, `dev/pw/package.json`), so
listing them again here would just be a second copy to drift. Where a fact is
enumerable, this points at the code that enumerates it.

## Tools and Volvelle

**Tools is where people work through difficult problems and decisions.**
**Volvelle is the independent visual language for expressing that thinking
wherever people work.** A person can leave with one figure. A tool can solve
a problem without producing a figure.

### One full editor per task

We previously offered two roadmap editors. Where someone started determined
which layouts and planning features they could find. Sharing a parser alone
didn't prevent the two interfaces from drifting.

Decide ownership by what the person is trying to do, regardless of the page
or directory where a feature first appeared.

| Task | Owner | Example |
| --- | --- | --- |
| Express, style, read or export a figure | Volvelle | Show a roadmap as a register and set its opening view in the DSL. |
| Analyse alternatives, plan, simulate, optimise or decide together | Tools | Test a delivery plan against constraints and compare proposals in Planner. |
| Write around a figure or try a local change | The host, using Volvelle | Reorder figures in a brief or preview a different assumption in an Obsidian note. |

If a full Tools editor exists, **extend it once**. Tools opens the working
editor directly. Choosing a figure in Volvelle opens its interactive DSL
guide. Someone browsing the language can try a view, change the source or
take the Markdown away without opening Tools or creating a brief.

Keep the handoff explicit. **Open in Tools** takes the selected figure,
settings and source into the same editor reached from Tools. Opening the
lesson must leave existing drafts alone. Give each gallery card the same
primary action, including standalone diagrams and linked calculations.

Volvelle can teach the DSL and offer lightweight standalone authoring for a
figure without a tool. Keep the gallery, guide, brief and plugin focused on
their own tasks. Reuse figure operations for inline edits. If a proposed
control needs its own scenario manager, planning history or multi-step
analysis, put that workflow in Tools. When a figure gains a full editor,
connect the guide to it and preserve the author's work.

A figure can illustrate a different problem. **Tools example** opens a
fresh, named case at the relevant calculation. Leave the original draft
open and send none of its contents. Reserve **Open in Tools** for the
figure’s own full editor.

### Discovery and names

Use a single public name for a method in headings, instructions, controls,
accessibility text, exports and search results. Route keys, historical search
aliases and Markdown keywords are machine identifiers. Keep them usable as
addresses without asking the reader to learn them. A view describes how the
same information is displayed. A different calculation deserves a description
of its inputs and result. For example, a metric tree calculates a value while
a metric pressure test examines the incentives it creates.

Use the product name registry in `assets/tool-names.js` and shared figure
labels in `assets/figure-views.js`. Derive each total from the collection
being displayed. Never use a figure count as a tool count. Check the same
method from search through the editor, its help, the saved item and the export.

Home starts tasks. Explore owns the searchable tool catalogue. Workshops,
workbenches and models use public filters on that catalogue. The illustrated
tour and Lab are scoped views. Energy has its own front door. Keep a visible
route to Tools from a Volvelle lesson and a breadcrumb back to Decisions from
each step of a decision. A return link must work even when there is no saved work.

### What travels

- Keep the language, rendering and portable calculations usable offline
  without the Tools site. Load specialist analysis on demand. Explain inputs,
  units, assumptions and limits wherever a result appears.
- Give visual edits, DSL edits and agent changes the same meaning. Preserve
  comments and surrounding prose. Preview changes before replacing another
  document's work, reject stale overwrites and support undo.
- Keep reading temporary. Show every published layout in the DSL and in
  interactive readers. Changing the author's opening view is an explicit edit.
- The host owns the document. Obsidian users can stay local. Offer Markdown
  export without detecting an installation or requesting vault access. Make
  any handoff explicit, send only the selected material and distinguish live
  dependencies, dated snapshots and independent copies.

### Discovery

Start with the problem and keep direct access by figure or method. Use clear
task names. Tools offers both single figures and multi-part decisions at the
front door. A decision starter creates portable Markdown for the same editor
that opens existing notes. Volvelle teaches the language and how to set up a
reader wherever the figure will be used.

A question can select a starting state in an existing editor. Retain its
meaning when someone reopens their work. Personal priorities use weights
with equal effort. Capacity planning uses time, value and prerequisites.
An estimate can become a live input in its own note. Moving to another tab
creates a separate copy. Never convert a map position into a probability or
silently turn a range into a point.

Workshops help people think together, Models explain how systems
behave and Workbenches help people develop new thinking. Each can use
Volvelle where a figure helps. Energy keeps its own specialist destination.

## The shape of a tool

One folder per tool: an `index.html` plus ES modules, with node tests beside it
under `<tool>/tests/`. Lab retains its standalone source under `lab/dist/`, with
mechanism tests beside each route and shared workshop infrastructure under
`lab/dist/shared/`. Browser code ships as static files without a build step or
externally fetched JavaScript dependencies. Gauge additionally uses the ephemeral
relay described below.

The common boundary separates pure model operations from browser effects:

- **parse / input model** — text, URL state or UI input becomes plain data.
- **project / engine** — pure functions compute simulations, metrics and layouts.
- **artefact render** — pure functions produce exportable output, usually SVG strings.
- **browser shell** — app modules and shared browser helpers own DOM wiring, editors,
  storage, network calls and export delivery. Some live views also render DOM here.

Pure parsers, engines and artefact renderers are testable in Node without a browser.
The boundary follows responsibilities, not filenames: shared editor and saved-item
helpers legitimately touch the DOM.

URL state carries shareable models, not every piece of application state. Saved
items and snapshots may live locally. Premortem autosaves registers in localStorage;
a shared link imports a separate register rather than joining a live document.
Gauge keeps questions in the URL and numbers in a temporary relay; disclosed
receipts belong to the frozen question set described in `gauge/CONTEXT.md`.

Roadmap Planner commits accepted changes through the same source editor. Generated
item IDs are internal. IndexedDB holds private revisions and named planning archives
separately from the ordinary draft, copies, templates and baselines. A planning link
includes protections and an optional proposal. Evidence is opt-in. The Planner backup
includes private history and artwork, which the suite's localStorage backup cannot see.

## Chapter composition and exports

Roadmap uses one pure measured layout for live SVG and export composition. Font
selection controls both measurement and painting; the app waits for local fonts
before either. Detached SVG embeds those fonts, PNG rasterizes them, and the live
preview uses the already-loaded font faces to respect the document's security policy.

Slide pagination tests the same geometry as painting. Independent horizon columns
can fill earlier pages while preserving source order within each horizon. Item and
commentary continuations carry source identity and page context. No export is
certified complete while any selected item or measured fragment is missing or overflowing.

## Text-driven tools

For a text-driven tool, the source text is the model. The tool parses it, projects
the result, and renders it. Calculators, teaching tools and UI-driven workshops
use their own input models; this editor contract does not require adding a DSL. When you interact with the rendered
output — dragging a roadmap bar, editing a value in place — the interaction does
**not** mutate the DOM as if it were the model. It dispatches an ordinary, undoable
**text edit** to the editor (CodeMirror, vendored and pinned under `assets/vendor/`),
which flows back through the same parse-project-render loop. The result stays
URL-coherent and undoable, and there is exactly one source of truth.

Edit-in-place works by renderers marking targets with `data-edit` / `data-line` /
`data-raw` attributes; a shared handler (`assets/edit-in-place.js`) turns a click
into the right input/popover/cycle interaction; and each tool owns the pure, tested
function that rewrites its own text (`<tool>/edit-targets.js`). The rewrite is pure
and tested in node — the DOM is just the trigger.

Transient view state may project the source without editing it. The roadmap "what-if" view
lets you see a bet as won or lost without writing that resolution — it's a lens
computed over the parsed model, held in memory only, never written back into the
text and never carried into an export.

The DSLs share conventions: soft, line-numbered warnings rather than hard errors
(a half-finished document still renders); `//` comments; `title:` / `palette:` /
`accent:` config keys; two-space indents; and a source-line reference on every
parsed node so a warning can point back at the line that caused it.

The full grammar of every DSL tool — config keys, node syntax, worked examples, and
which tool supports what — is collected in `DSL.md`. Tests require an example for
every DSL parser and parse those examples through the real `parse.js`; prose and
unexercised syntax still need review against the parser.

## Shared code

Shared primitives belong in `assets/`: design tokens, SVG helpers, maths, hash-state,
editor and export plumbing. Three real consumers normally justify extracting a
common implementation. Two may justify it when that avoids depending on a sibling
tool's private implementation. Check the code touched by a feature for such reuse;
do not turn every feature into a repository-wide extraction pass or rewrite
thinly-tested code for tidiness alone.

CodeMirror is the one vendored dependency — a committed, pinned bundle under
`assets/vendor/` (rebuild recipe alongside it). It is never fetched at runtime;
there is no npm dependency in anything that ships.

Typed amounts have one reader (`assets/amounts.js`) and the average of a range one
definition (`assets/averages.js`). Each used to be written out in several tools, and the
same correction had to be made in each. A tool decides which amounts it allows, never how
a number is spelled.

Volvelle and Decisions are built from files inside the tools. `dev/shared-figures.mjs`
lists each one and a test keeps the list exact. When a change reaches them,
`npm run test:changed -- --plan` says so.

Current tools import generic primitives from `assets/`. Intentional domain composition
uses the target's small public modules: Intraday consumes Merit Order's model and
stack diagram, and Timeline consumes Premortem's link codec. Handoffs retain separate
models and snapshot state; target-parser contract tests guard their meaning. Copy PNG in
Opportunity tree, Assumption map and Wardley map is Volvelle's figure fitted to a slide
(`<tool>/slide.js`, loaded after the page is drawn), so a deck and a note show the same
picture. The tools still own their language and drawings. Historical
module URLs remain available for pages cached before a move, without making current
pages depend on those compatibility paths.

## Collections and origins

There are two public domains served from this one repository. The main tools serve
straight off the repo root; a second set of energy tools lives under `energy/` and
serves on a second domain via host-conditioned rewrites. The whole path map — which
URL maps to which file on which host — lives exactly once, in `dev/origins.mjs`, and
everything else (the production rewrites, the local dev server's emulation, the
service-worker precache lists) derives from it, with a test that fails on drift.

The trap worth writing down, because it shipped broken once: **Vercel serves the
filesystem before it applies rewrites.** So a rewrite can't shadow a file that
physically exists at that path. That's why each origin's root trio
(`index.html` / `sw.js` / `manifest.webmanifest`) is relocated into a subfolder —
`explore/` for the Tools catalogue, `home/` for its worker/manifest and Product
catalogue, `energy/` for the Energy origin — and served back by
rewrites, rather than sitting at the root where the wrong origin's copy would win.
Energy pages reference shared files by climbing-relative paths (`../../assets/…`) so
the same reference resolves correctly on both the served origin and in node.

Each service worker caches one complete release identified by file contents and
worker behavior. Installation checks every response's integrity and fails atomically
if any asset is missing or belongs to another release. Open pages keep their active
worker; a waiting release takes over after those pages close, and an open page says
so without reloading. Static requests then
read that release's cache, while APIs and unlisted URLs stay on the network. This
keeps lazy imports and offline navigation on the same version as their document.
The two workers name every shipped file by its contents, so they are never committed:
the Vercel build writes them (`npm run build`) and the local server makes them as it
serves. It is the only build step, and the pages themselves ship as written.

Lab is served from `/lab/` through a prefix rewrite to `lab/dist/`. The original
Site is packaged from the same source with common identity assets, preserving its
root paths and storage origin. Lab is network-only; it is deliberately outside the
Tools/Energy precaches. Catalogue discovery does not download its model engines.

Common navigation is generated into HTML and works without JavaScript. A small
controller keeps previews local and routes established domains to Tools.
The searchable catalogue is also static first; JavaScript progressively adds
URL-backed filters. Subject domains, interaction type and maturity are distinct;
source collection is provenance, not a navigation category.

### Saving and recovery

Show the scope beside the work. **Saved in this browser** means the user can
reload, return through Your work and recover the same revision through Backup.
Use one opaque identifier per document. Reopening a second tab must never
silently replace a newer revision. If a save fails, report the actual fallback
or warn before leaving. A downloaded file is a portable copy.

**This tab only** covers unfinished forms, imported notes, selected register
entries and Volvelle drafts. Preserve edits across reloads. Keep the contents
out of the URL, durable storage, Your work and Backup until the author
explicitly saves them. Adding private material to saved work starts a separate
tab copy. A Volvelle snapshot is a fixed copy and opens as a fresh draft.
Planner’s private history and artwork require the dedicated Planner archive.
Explain that boundary at Backup. A new storage exception needs a documented
reason and a recovery test.

Exercise creation, partial input, reload, stale concurrent edits, explicit
retention and removal, unavailable storage and backup contents. Use a new
browser context to prove isolation. A successful storage write by itself
does not prove a recovery journey.

Backup reads only known saved-work keys on the current origin. It preserves raw
values, validates the transport before writes, defaults to keeping conflicts and
requires a recovery download before replacement. Premortem's index and registers
are one conflict group. localStorage offers no multi-key transaction: detect stale
previews and concurrent changes, roll back only writes still owned by the import,
and expose a recovery path when rollback cannot safely finish. No backup operation
clears unrelated storage or claims to merge individual model semantics.
Production imports restore only families usable at the current address: Product
and Lab on Tools, Energy on Energy, and Lab on the original Site. Mixed files show
the remaining destinations and stay reusable there. Otherwise an Energy import on
Tools would report success before navigation redirected away from its saved values.
Recent-work links likewise return to the catalogue on the snapshot's own origin.


## The design system

Every tool renders in both light and dark, always, driven by design tokens rather
than raw colour values, and the viewer's chosen theme beats the media query. Every
colour is contrast-validated against the real surface, in both themes, before it's
committed.

Tools and Volvelle share one figure identity. The default is House from
`assets/schemes.js` in the reader’s theme. Use the shared colour roles for
the paper, text and accent. Keep colour that explains a state, series or
domain distinction and pair it with a label or shape. A host, example or
alternate layout must not silently supply its own brand. The surrounding
site, vault and editor keep their own navigation and control typography.

`assets/typography.js` owns display (Instrument Serif), body (DM Sans) and
numbers (follows body until set). Resolve styles before measuring. Pass the
same families to text wrapping, canvas painting, SVG and export. Number
roles include dates, units, axes and calculated results. An authored name
like “Phase 2” remains one label. Never fetch an author’s local font or
include it in a download. The bundled families provide offline fallbacks.

In a document, style choices travel with the source through undo, Markdown,
the standalone reader and the plugin. In a calculator or simulation with no
figure source they are a local reading preference. Article previews are
memory-only and leave the full-tool link alone.

A narrow reading layout and a draggable board may use different geometry.
Preserve the selected view, information, type and colour in both. Share the
projection and use the available width. If a compact composition would omit
a fact, use the complete drawing and identify the fallback. Render exports
from source independently of on-screen zoom.

Phones are a first-class target, not an afterthought. Tap targets clear 44px; text
inputs are at least 16px so iOS doesn't zoom the page; and board-width diagrams pan
rather than shrink below legibility. Below a narrow width, a tool re-lays-out rather
than merely scaling down, with the exports pinned to the wide artefact. Every
animation respects `prefers-reduced-motion`.

Within that one shared grammar, tools split into four families by interaction
mechanism and audience rather than subject matter. A
**document** tool is text that becomes an artefact — a rail to write in, a
stage to read the result, edit-in-place, collapse-to-read; most tools are
this. A **calculator** has no text source at all — a formula or a weight
goes in, a number or a ranked list comes out immediately. A **teaching**
tool is a fixed-concept demonstration: you explore someone else's mechanism
(a base rate, a signal threshold) by dragging sliders, not your own
situation. A **workshop** tool builds its artefact from other people, and
the point is a reveal. The membership list lives once, in
`dev/tool-dirs.mjs`'s `FAMILIES`, guarded by a test that every tool is
classified exactly once — this file names the split, not the set.

## How correctness is enforced

The standard here *is* the checks — the suites are the trade for having no error
telemetry in production (the privacy promise outranks debuggability). Page visits
are counted, nothing else: see `assets/visits.js` and `/privacy/`.

Because the core is pure, most of it is tested in node: every parser, engine and
renderer has tests beside it. On top of that sit two kinds of standing gate:

- **Byte-exact golden regression.** Renderers emit SVG strings, so a corpus of
  golden SVGs can be compared byte-for-byte. A refactor that's meant to preserve
  behaviour has to leave the goldens identical; an intentional visual change
  re-captures them, once, on the record.
- **Meta-tests that make invariants self-enforcing** rather than memory-enforced.
  Every renderer must survive an injection corpus (XML/XSS) — and a meta-test fails
  if a renderer on disk isn't in that corpus. Every tool's page must carry the PWA
  head block — and a test fails if one doesn't. The precache lists, the per-page
  byte budgets, and this document's own file references are all checked the same
  way. When a rule that used to live in prose drifted, it became a test; that's the
  pattern. Documentation checks validate selected file references, DSL examples,
  README catalogue membership and DSL navigation/comparison coverage. They do not
  certify prose accuracy or unexercised syntax.

Two more properties hold by test. SVG strings are XML, not HTML — the browser
forgives sloppiness inline that the export decoder rejects, so a well-formedness
test scans every golden (this shipped broken twice before it was a test). And the
node run is **serial**: one of the suites is a wall-clock performance benchmark, and
node parallelises test files by default, so a parallel run lets sibling suites steal
cores and flake the budget. Serial is deterministic; it's not optional.

The security posture is strict and static: a tight Content-Security-Policy
(`script-src 'self'` — no inline scripts, ever), no-sniff, no-referrer, no runtime
dependency beyond the visit counter, and no telemetry. The counter
(`assets/visits.js`) sends a page address with its query and fragment removed, only on
the two live addresses, and never from embeds, the Volvelle package or the Obsidian
plugin. The one deliberate backend exception is a tiny
ephemeral relay for the shared-estimation tool, which sees only numbers, never the
question, and forgets everything after a day.

---

*This file is the public companion to the repo's local working notes. It describes
what the code **is**; how work happens here (branching, gates, deploy) is separate.*

### The page header and saving

Every page — Product and Energy — carries one stamped header: a
title row with a File menu (New, Examples, Your work, Save a copy, Save as
template, Backup & restore, each only where the page offers it) and Share. A
page's facts are one entry in `dev/shell-manifest.mjs`; `npm run sync` stamps the
header from it (`dev/sync-shell.mjs`) and `assets/tool-shell.js` wires it. The page
hands over what it can do with `provide()` (`assets/recent-ui.js`): `getState`,
`getHash`, `save`, `blank`, `examples`, `items`, `shareMax`; `mountRecentSave` and
`mountModelLink` are the usual routes, and `provide({withdraw: true})` takes the
offer back. Pages do not render their own save, share, example or start-your-own
controls; page actions sit in one row at the top of `main`. Energy headers add the
E1-E5 strip as a 44px first row (120px in all) and have their
own limits. The gate (`dev/pw/first-screen.mjs`, `dev/pw/tool-shell*.mjs`) holds
every page to its header budget, one verb each and a working File and Share.

### Your work

The catalogue reads native saved-work stores without loading tool engines or
rewriting their models. It distinguishes editable workspaces, current drafts, saved copies
and comparison baselines. Workspace links select an existing record in the owning
tool's validated state; the pointer is consumed before further work. Baselines
open the comparison controls without replacing the current draft. Named Gauge
question sets and Premortem registers retain their native editing behaviour.
Unreadable stores remain available for recovery; one damaged store does not hide
other work. Favourites store only explicit tool preferences, never visit history.

Catalogue names, pins and reversible archives live in separate per-record metadata.
Archiving hides work from the active catalogue; it does not delete it or remove it
from its native tool. Stable workspace IDs and content identities keep organisation
from following array positions after deletion. Native saves record changed-content
dates; opening work, switching workspace and organising the index do not move those
dates. Older work without a reliable date remains undated. A failed metadata write
does not prevent a model save; fingerprint matching prevents stale dates being shown.

Personal templates are explicit, fixed copies of starting material, with a per-tool
default pointer. New Lab work imports through the native validator into a fresh
workspace; blank remains an explicit choice. Original model-link tools preserve the
outgoing model as a saved copy before starting a template, and stop if preservation
fails. Merely opening a tool never applies a default. Templates, defaults and work
organisation participate in browser backup and its existing origin boundaries.

Decision notes project authored choices, reasoning, unknowns and next checks into
short text. They retain pending or stale judgments and separate predictions from
observations; they do not infer a decision or establish a causal result. The full
workspace export remains the editable record.

Volvelle has a single Markdown scanner and one adapter per figure family. The
studio starts the requested families alongside the workspace. The editor
language loads only for authoring. The versioned library loads each family
on request. Both use the same pure engine to describe, edit, check and render a figure. A host
owns its prose and the lifetime of mounted readers. Targeted edits keep the
original Markdown outside the chosen figure. Package builds stay independent
of the static site.

A brief owns prose, ordering and the published view. Planner is a Tools
workspace. Only the figure's declared layouts travel with it. The gallery
and language guide cover the same set of figures, including standalone
grammars and linked calculations. Each example uses its own parser and
Markdown spelling.

A figure's declared views drive both the DSL and its selectors. An explicit
fence view takes precedence over a body setting. Authoring a view goes
through the same edit and undo path as changing its source. An interactive
reader can preview another view and reset it independently. Reading cannot
change the source, exports, another figure or a trial answer.

Volvelle keeps document drafts in tab storage. Only explicit snapshots enter the browser library. A visit to a specialist tool carries only the
selected figure's source and supported view settings in the fragment. An opaque
visit ID matches the returning figure to the original tab, draft, position and
content. Reviewing the change is explicit. A missing or stale match creates a new
figure. No trial answers, saved comparisons or other sections cross the boundary.

Volvelle review copies carry the brief. Readers return notes separately, with
section references and revision markers. The author previews feedback before
importing it into a tab-local store separate from the model. Notes cannot change
the DSL, mark a connection reviewed or enter an exported brief. A section
position is meaningful only within the reviewed edition. After a revision,
attachment requires a stable figure ID or a unique content match.

Each catalogue also has an origin-local shelf of explicitly named copies. Visiting a
tool, loading an example or editing never adds or updates a snapshot. Each save
captures the current model through the tool’s state callback, not its debounced
URL. Reopening restores a separate copy; later edits require another explicit save.
The shelf holds up to 20 snapshots, reports storage failures, and never silently
evicts work. Browser storage clearing removes it; it is not a backup or cross-device
sync. Tools and Energy retain separate scopes even on a combined preview origin.

Gauge snapshots contain authored questions, never room keys or responses. Premortem
uses its existing bounded link import and opens a transient separate register,
leaving native saved registers untouched. Teaching simulations save settings, with
Signal vs noise also preserving its current turn. Appearance is not model state.
