# The DSL reference

This reference covers the tools that read a text DSL and render from it. Give an LLM
the relevant section to author input for that tool. Source text lives in the URL hash as a bookmarkable, shareable model. Local saves
and snapshots are separate. Gauge also uses an ephemeral relay for session numbers;
its questions remain in the URL. No tool requires an account.

Tools without a DSL take input through sliders, wizards or forms. Do not invent
text syntax for them. The sections below cover every tool with a DSL parser;
`dev/dsl-doc.test.mjs` discovers those parsers from disk.

Jump to a tool: [proxy](#proxy) · [paths](#paths) · [roadmap](#roadmap) · [wardley](#wardley) · [bets](#bets) ·
[timeline](#timeline) · [map](#map) · [tree](#tree) · [why](#why) · [gauge](#gauge) ·
[energy/cycles](#energycycles) · [energy/risk](#energyrisk) · [case](#case)

---

## Shared conventions

The grammars share conventions, with tool-specific details in each section:

- **Config is `key: value`, one per line.** Most tools want config lines *before* the first
  content line — `roadmap`, `wardley`, `bets`, `gauge`, `tree` and `why` warn (or re-read
  the line as content) if a config key appears after content. `timeline`, `map`,
  `energy/cycles` and `energy/risk` are order-free.
- **`//` starts a comment** — a whole line, or a trailing comment after content. Roadmap's
  atomic `basis:` provenance is the exception: `//` there invalidates the datum rather
  than being stripped.
- **Indentation is 2 spaces, and it means structure** in `bets`, `tree` and `why` (a child
  is one level deeper than its parent). Paths and Case also use indented block fields;
  follow their section-specific rules. Other tools read flat lines or lists.
- **Parsers never throw. Mistakes come back as soft, line-numbered warnings** (`line N: …`),
  and a half-finished or partly wrong document still renders. You can paste an incomplete
  draft and iterate. A warning quotes about 60 characters of the line it is about, then an
  ellipsis. A tab at the start of a line counts as two spaces; Paths says so once for the whole
  document, naming how many lines and which.
- **Numbers** are a point (`120`) or a range (`30-50`, or `30–50` with an en-dash); some
  fields take a trailing `%`.
- **`palette:`** is a whole colour scheme (paper, ink and accent, in a light and a dark form): `house`, `sage`, `ocean`,
  `slate`, `ember`, `plum`, `tide` or `plain`. **`accent:`**, **`paper:`** and **`ink:`** (each a 6-digit hex like `#C05621`)
  replace that colour of the palette; a lone `accent:` gets a paper tinted to suit it, and text is kept readable on any paper.
  This holds on `roadmap`, `tree`, `paths`, `proxy`, `map`, `wardley`, `why`, `gauge`, `energy/cycles` and `energy/risk`, whose
  Appearance menu writes these lines; with none of them a chart keeps the page's own colours (`roadmap`: `house`).
  `timeline` and `case` take `ocean`, `slate`, `ember` or `plum`, and `accent:` tints one accent role.
- **`title:`** is free text on every tool.
- **`verdict:`** decides whose words lead the artefact, on the seven tools whose verdict
  is part of the exported picture (`map`, `wardley`, `timeline`, `tree`, `gauge`,
  `energy/cycles`, `energy/risk`). Leave it out and the tool writes the line, as it
  always has. `verdict: off` removes it entirely — from the artefact, the export and the
  page. Anything else is *your* line, in the tool's slot: the first number in it is
  marked as the key figure, and a line with no number carries no colour. The rule is that
  a claim on your artefact should be a claim you made — where a tool props its line up
  with a supporting sentence (`tree`'s evidence, `timeline`'s operational bits), that
  goes too, because it was explaining a line you replaced.
  `paths`, `case` and `proxy` read `verdict:` too, each in its own way (see their sections):
  `paths` takes your line or `off`; `case` shows it under the question when there is no
  `headline:`, and `off` hides it; `proxy` shows it as a labelled note beside the tool's own
  review state, never in place of it, and `off` hides only the note.

## What each tool supports

| Tool | `title` | `palette` | `accent` | Signature config keys | Signature node syntax |
|---|---|---|---|---|---|
| [paths](#paths) | ✓ | ✓ | ✓ | `date` `today` `style` `verdict` | `decision name:` blocks, period headers, then `Lane: Item [status] [if/unless] -- note -> url` |
| [proxy](#proxy) | ✓ | ✓ | ✓ | `date` `outcome` `proxy` `action` `mode` | intended theory, protected outcomes and up to three failure theories |
| [roadmap](#roadmap) | ✓ | ✓ | ✓ | `date` `headline` `story` `horizons` `wip` `fade` `style` `font` `focus` `verdict` `group` `basis` | `HORIZON` header, then `Lane: Item [status] [bet:/if/unless] xN -- note -> url` |
| [wardley](#wardley) | ✓ | ✓ | ✓ | `anchor` `verdict` | `Name @ stage` and `A -> B -> C` edges |
| [bets](#bets) | ✓ | ✓\* | ✓\* | `unit` | indent 0 group / 2 `Bet: stake N, odds N-N%, payoff N-N` / 4 `kill:` |
| [timeline](#timeline) | ✓ | ✓ | ✓ | `today` `style` `font` `verdict` | `Lane: Label DATE [.. DATE] [status] // note`, or `Label [after: Label] [takes: 6w..8w]` |
| [map](#map) | ✓ | ✓ | ✓ | `preset` `x` `y` `zones` `verdict` | `Label @ x,y :: field: value`, plus `zone …:` directives |
| [tree](#tree) | ✓ | ✓ | ✓ | `currency` `verdict` | indented tree; `Label (p=…) : value` |
| [why](#why) | ✓ | ✓ | ✓ | — | indented tree; `outcome:` / `? assumption` / `Solution [status]` |
| [gauge](#gauge) | ✓ | ✓ | ✓ | `names` `verdict` | `Question :: prob` / `:: range unit` / `:: chips A \| B` |
| [energy/cycles](#energycycles) | ✓ | ✓ | ✓ | `battery` `spread` `charge` `drift` `rte` `fade` `calendar` `cycles` `second` `augment` `discount` `verdict` | numeric `key: value` sheet only |
| [energy/risk](#energyrisk) | ✓ | ✓ | ✓ | `unit` `verdict` | `merchant: LO..HI`, then `floor` / `toll` / `insure` structures |
| [case](#case) | ✓ | ✓ | ✓ | `question` `status` `decision` `unresolved` `view` `font` `review-by` | `option`, `claim` and `review` blocks with indented fields |

\* Accepted but not validated: `bets` stores `palette`/`accent` without using them yet.

---

## proxy

**`/proxy`** — test whether pressure on an operating metric can harm the desired
outcome or a protected outcome. It records authored theories and reported
patterns separately; neither proves a causal mechanism.

**Layout.** Top-level `key: value` lines, then blocks. A block is a heading at column zero
that ends in a colon (`intended-theory:`, `protects:`, `failure-theory name:`,
`reported-pattern:`), with its lines indented by two or more spaces or a tab. Keys and
block names are not case-sensitive and may use spaces or hyphens (`Harmed outcome:` is
`harmed-outcome:`). Enumerated values are not case-sensitive either. `//` starts a comment
at a whitespace boundary. A bullet is `-` or `*`, with or without a space after it.

**Top-level keys.**

| Key | Needed | Meaning |
|---|---|---|
| `outcome:` | yes | the outcome you want |
| `proxy:` | yes | the measure under pressure, never a step in a causal route |
| `action:` | yes | the action whose consequences you are testing |
| `mode:` | defaults to `optimise` | `optimise` or `monitor` (`optimize` is read as `optimise`) |
| `optimisation-pressure:` | when `mode: monitor` | the target the monitored measure is under |
| `trade-off:` | no | a named conflict between two protected outcomes |
| `decision-rule:` | when `trade-off:` is set | how the conflict is settled; empty leaves it undecided |
| `verdict:` | no | your own hunt-level note (see below) |
| `title:`, `date:` (`YYYY-MM-DD`), `palette:`, `accent:` | no | context and colour |

A key declared twice keeps its first value (`verdict:` keeps its last).

**Blocks.**

- `intended-theory:` one block, one field: `mechanism:`. Needed.
- `protects:` up to 20 bullets, each a protected outcome, one per line.
- `failure-theory id:` up to 3 blocks, each needing `mechanism:`, `harmed-outcome:`,
  `guardrail:`, `basis:` (`reasoned-mechanism` or `speculative-concern`) and `weaken-with:`.
  `basis:` also reads natural words: speculative, speculation, concern, hunch, guess, gut feel
  mean `speculative-concern`; reasoned, reasoning, mechanism, reasoned argument mean
  `reasoned-mechanism` (any case, hyphen or space).
  `support:` is optional. `harmed-outcome:` must match the `outcome:` line or a `protects:`
  bullet (case, spacing and punctuation round the name are ignored).
- `reported-pattern:` one block of `proxy-reading:`, `outcome-reading:`, `outcome:`,
  `population:`, `horizon:`, `comparator:` and `source:`. `outcome:` may be left out only
  when a single outcome is declared. It is context, not evidence of a mechanism.

**One verdict.** The tool writes one verdict for the whole hunt. The page, the live drawing
and every full-hunt export show the same words, whichever failure theory is selected. It
reads `Do not optimise “proxy” alone` (or `Monitor “proxy” against “pressure”`) and names
the paired guardrails once every theory is complete and reasoned; otherwise it says what
is missing (naming each field and theory) or which concern to stress-test. Selecting a
theory changes only its receipt. `verdict:` is your own note, shown beside the tool's
verdict and labelled as yours; `verdict: off` hides only the note.

**Warnings** are soft and carry the line number. The same fault on three or more lines is
one warning with the line range (for example, 180 protected outcomes past the limit of 20).
`unknown ... field` lists the accepted fields. `harmed-outcome ... matches no outcome in
this hunt` lists the outcomes it could mean. `is missing ...` names the field a failure
theory or the reported pattern lacks. `trade-off is declared without a decision-rule` and
`monitor mode needs optimisation-pressure` are the two conditional requirements above.

```dsl tool=proxy
title: Lantern invite pressure
date: 2026-08-13
outcome: Groups retain after week one
proxy: Invitation rate
action: Prompt every active member
mode: optimise
intended-theory:
  mechanism: A timely prompt helps a member invite a collaborator who returns
protects:
  - New members retain trust
failure-theory fatigue:
  mechanism: Repeated prompts pressure people into low-intent invitations
  harmed-outcome: New members retain trust
  guardrail: Seven-day invitee retention
  basis: reasoned-mechanism
  weaken-with: Matched cohorts show retention does not fall
reported-pattern:
  proxy-reading: Invitation rate rose from 11% to 19%
  outcome-reading: Seven-day invitee retention fell from 42% to 35%
  outcome: New members retain trust
  population: New solo members
  horizon: First seven days
  comparator: Prior prompt
  source: Author-entered product reading
```

---

## paths

**`/paths`** — a plan that keeps its unresolved decisions visible and shows which work is
included, excluded, waiting, or following an explicit assumption.

**Config keys:** `title:`, `date:` (`YYYY-MM-DD` or `off`), `today:` (`YYYY-MM-DD`, to pin
the clock), `style:` (`tree`), `verdict:` (authored text or `off`), `palette:`,
and `accent:`.

**Decision blocks:** `decision name:` at column zero, with two-space-indented fields.
`question:`, `signal:`, `owner:` and `answer-by:` describe the question; `reading:` records
the current evidence. `learn:` authors the next deliberate evidence move and `enough:`
states what result is sufficient to decide. Both are optional in Paths generally, but an
active unanswered question needs both to be ready in the Learning Agenda. `when:` makes a
decision open only under another condition.
`answer: yes|no [date] [target: value] [actual: value] [-- receipt]` records reality.
`assume: yes|no YYYY-MM-DD` records a working assumption. It takes effect only once both dates
have passed: today is later than `answer-by:` (the due date is the last day to answer) and today is
on or after the assumption's own date, which is the day it starts. Until then the question is
simply overdue and unanswered. An assumption never becomes a known answer. An item that depends
on an assumed question is read as if the assumption were the answer: it is *working to* the
assumption if its condition would hold, *set aside* by it if it would fail, and *waiting* if it
also depends on something else still unknown.

**Counting plans:** a *possible plan* is a distinct set of work. The raw number of yes/no
answer sets is called *combinations of answers*; several combinations can lead to the same
plan, and the Plans and Tree views count the distinct plans.

**Learning Close-out:** an answered or read decision may contain a nested `close-out:`
receipt. It is selected detail inside the existing Paths views, not another plan view.
`basis-kind:` records the stated kind of basis; `carry-forward:` is one of
`operating-claim`, `scoped-finding`, or `no-carry-forward`; then author `decision-use:`,
`claim:`, `scope:`, and (when carrying something forward) `review-by:`,
`reconsider-if:`, and `next-check:`. Append dated `review:` or `retirement:` blocks rather
than rewriting the original receipt. The result records what the author says may travel; it
does not certify evidence quality, causal truth, or change the decision, plan, or Roadmap
projection.

A `review:` appends `prior-claim:`, `prior-scope:`, `new-observation:`, `relation:`
(`inside-scope` or `outside-scope`), and `reviewed-on:`; an outside-scope review also needs
`new-scope:`. A `retirement:` appends `reason:` and `retired-on:`. These are six-space
indented under their event heading, remain in source order, and never replace the prior
receipt.

**Plan items:** a column-zero period heading opens a section. Its two-space-indented items
are `Lane: Title [status] [if expression] -- note -> url`. Status is `done`, `doing`, `risk`
or `blocked`; expressions use one uniform `and` or `or`, with optional `not`. `[unless x]`
is an alias for `[if not x]`. Natural words are read as the status they mean, in any case, with a
hyphen or a space (`[In-Progress]`): doing <- in progress, wip, started, underway; done <- complete,
completed, shipped, finished; risk <- at risk; blocked <- on hold, stuck. Any other tag is warned
about and ignored.

`->` starts a link only when a URL (`https://…`), a site path (`/docs/x`) or a bare domain
(`example.com/x`) follows it; anywhere else it is part of the title, so `Migrate v1 -> v2` keeps
both versions. ` -- note` always starts the note.

Forgiving reads, each reported in the warnings: a `Lane: Title` line at column zero is read as an
item under the period above it (with no period above, it is kept in "Now" and warned); a leading
Markdown bullet (`-`, `*`, `1.`) is dropped; `# Heading` on the first line is read as the title and
a later `# Heading` as a period; a first line with no items under it, before a decision block or the
first period, is read as the title when no `title:` is given; inside a `decision` block a field
written `answer by:` is read as `answer-by:`, `owner - Priya` or `owner = Priya` as `owner: Priya`,
and any other line that is not a field is warned about and skipped without ending the block.
A decision heading of up to three words (`decision Trader Trial:`) is read as `trader-trial` with a
warning, and a condition may name it either way; any other heading that is not one word is warned
about, with the name to use instead, and its indented lines are ignored.

```dsl tool=paths
title: Lantern — winter paths
date: 2026-12-22
today: 2026-12-22
style: tree
verdict: Keep the fallback visible until pricing is answered
palette: ocean
accent: #C05621

decision groups:
  question: Do people invite at least three friends to a book club without prompting?
  signal: invites per user >= 3
  reading: 3.4 in the winter cohort
  owner: growth squad
  answer-by: 2026-12-15
  answer: yes 2026-12-15 target: 3 actual: 3.4 -- winter cohort

decision pricing:
  question: Will publishers accept a 20% fee?
  signal: signed publishers >= 10
  learn: Put both offers to 12 publishers using the same blinded script
  enough: Yes at 8 of 12; no at 3 of 12 or fewer; otherwise keep the question open
  owner: storefront
  answer-by: 2026-12-15
  assume: yes 2026-12-22

decision reminders:
  question: Do reminders lift day-7 retention?
  signal: retention lift >= 15%
  owner: core squad
  answer-by: 2026-12-10
  answer: no 2026-12-10

decision pilot:
  question: Did the guided setup pilot help solo users return?
  signal: matched return rate among setup completers vs non-completers
  reading: Completers returned more often in the pilot cohort
  owner: growth squad
  answer-by: 2026-12-15
  answer: yes 2026-12-15
  close-out:
    basis-kind: observation
    carry-forward: scoped-finding
    decision-use: Keep the pilot narrow while we check a wider cohort
    claim: Setup completers returned more often in the pilot
    scope: New solo users, first session, pilot cohort
    review-by: 2027-01-31
    reconsider-if: A matched solo-user reading no longer shows the pattern
    next-check: Compare an assigned setup variant before wider rollout

decision storefront:
  when: groups and pricing
  question: Can supply support a January launch?
  signal: available publishers >= 20
  owner: storefront
  answer-by: 2027-01-20

NOW
  Core: Resume position fix [doing]
  Growth: Club challenges [if groups] [done]
LATER
  Core: Reminder fallback [unless reminders] [risk]
  Growth: Publisher pricing [if pricing] [blocked]
  Growth: Storefront launch [if storefront]
  Growth: Supply preparation [if groups and pricing]
  Growth: Pilot follow-up [if pilot]
```

## roadmap

**`/roadmap`** — a now/next/later product roadmap: items in horizon columns, optional
swimlanes, WIP limits, and a deck export.

**Config keys** (put them above the first horizon header):
- `title:` free text.
- `date:` deck date, free text; `date: off` hides it.
- `headline:` the main editorial heading, free text. Never generated — if you want one,
  write one. It appears on **every** export (chart, board, register, focus, and the markdown).
- `story:` one authored line about what changed, printed under the standfirst and shown
  **only while a snapshot comparison is active** — it is a claim about a diff, so with no
  diff there is nothing for it to be about. The tool detects *what* moved; this is where you
  say *why*.
- `horizons:` either a comma list of 2–8 names (default `Now, Next, Later`), or a generator:
  `horizons: quarterly from Q3 2026 x4` or `horizons: monthly from Aug 2026 x6`. A generated
  (time) axis is what enables `xN` spans. Follow it with one or two undated columns for work that has no date:
  `horizons: quarterly from Q1 2027 x4, Later` (also `then Later`, `+ Later`, `…, Later, Not planned`). Dates,
  spans and the fixed-date check use only the dated columns; a span stops at the last dated one, and `xN` on
  an item in an undated column is ignored. The Time grid draws the undated columns after a break, headed "No date".
- `wip:` a number (default 6) or `off` — the per-column work-in-progress limit; a breach is
  an editor warning, not a slide.
- `fade:` retained for older documents. Chapter preserves full text contrast in every horizon.
- `palette:` a whole colour scheme, paper and ink and accent in a light and a dark form: `house` (default), `sage`,
  `ocean`, `slate`, `ember`, `plum`, `tide` or `plain`. `accent:`, `paper:` and `ink:` (each a 6-digit hex) replace that
  colour of the palette. A lone `accent:` gets a paper tinted to suit it. Text is kept readable on any paper: a colour
  that would not be is darkened or lightened, never rejected. The Appearance menu writes these keys.
- `style:` live and export composition: `board` (Horizons), `focus` (Spotlight),
  `register` (Register), or `grid` (Time grid). Omission selects Time grid.
  The view picker edits this same DSL setting as one undoable change, removing
  superseded `style:` declarations. Source edits update the picker and all exports.
- `font:` `Chapter` (Instrument Serif headings, DM Sans body) or `DM Sans` throughout.
  Names are case-insensitive; omission selects Chapter. Unknown names warn and fall back
  to Chapter. Both families are bundled locally; no network font service is required.
- `focus:` which horizon is the hero of the `focus` style (case-insensitive); defaults to the
  first non-empty horizon when absent, blank, or naming no real horizon.
- `verdict:` — `off` to suppress the verdict, or your own line. Authored verdicts travel
  with the artifact and exports; automatic diagnosis appears while editing the source.
- `links:` a base address for tracker keys: `links: https://tracker.example.com/browse/` adds the key on the end;
  with `{key}` in it, the key goes there instead. http(s) only. An item with a key and no `-> url` of its own links to
  the result; its own `-> url` always wins.
- `group:` the register's grouping lens, `lane` (default), `outcome`, `status` or `owner`: `group: outcome`
  regroups the register into either-way / only-if-a-bet-pays-off / only-if-it-doesn't / not-needed
  sections instead of by horizon; `group: status` into Blocked / At risk / In progress / Not started /
  Done (empty sections omitted), each row keeping its horizon, lane, note, needs and fixed date; `group: owner` into one
  section per owner in the order they first appear, then No owner.
  Affects only the `register` style — elsewhere it warns.
- `basis:` identifies a delivery projection made from one exact Paths world. It is absent
  on an ordinary roadmap and atomic when present:
  `basis: paths "Growth decisions"; answered pricing=yes@2026-08-03; assumed groups=no@2026-08-12`.
  `answered` means a written answer in Paths; `assumed` means a choice accepted only for
  planning. Each decision key can appear once across both comma-separated ledgers, and
  every entry carries a real ISO date. Any malformed or duplicate part discards the whole
  basis rather than retaining partial provenance. To keep the fixed deck header fully
  readable, source labels are capped at 80 characters, keys at 32 characters, and the
  two ledgers together at 8 entries.

**Node syntax:**
- A line equal to a horizon name (case-insensitive, trailing `:` optional) opens that
  **column**: `NOW`, `Next`, `Later`.
- Under a column, each line is an **item**: `[Lane:] Title [status] [xN] [-- note] [-> url]`.
  - `Lane:` optional swimlane prefix (`Platform: …`).
  - `[status]` one of `[done]`, `[doing]`, `[risk]`, `[blocked]` (with a few aliases, including the
    spaced forms people type: `[in progress]`, `[at risk]`, `[complete]`). `[on track]`, `[not started]`,
    `[todo]`, `[to do]` and `[planned]` are read as "no status": accepted silently, written nowhere.
  - `[bet: name]` flags this item as a fork point (`name` is letters/digits/hyphens only);
    `[bet: name won]` / `[bet: name lost]` writes the resolution once reality answers — a
    written resolution always beats a bare declaration, whatever order the lines are in.
    `[if name]` / `[unless name]` make an item conditional on that bet paying off (or not);
    at most one condition per item.
  - `[needs: Title of another item]` records a dependency; repeat it for several:
    `Offline downloads [blocked] [needs: Sync engine rewrite] [needs: Licensing sign-off]`. The reference is
    another item's **title**, matched case-insensitively after trimming; with no exact match, the one item whose
    title starts with it is taken, otherwise it is unresolved (and warns). Every view and
    export shows the dependent a quiet `needs Sync engine rewrite` line and the needed item `2 wait on this`;
    when the need is `[risk]` or `[blocked]` (and not done) the line is drawn in that status's colour with its
    word, `needs Sync engine rewrite (blocked)`, and a `[done]` need reads `(done)`. Needing work in the same
    column or an earlier one is the normal case and never warns; only needing something in a *later* column warns.
    When something not done waits on a flagged need, the auto verdict says so
    (`2 items wait on Sync engine rewrite, which is blocked.`); an authored `verdict:` still wins.
  - `[key: LAN-101]` is the item's tracker key (one word, at most 32 characters, one per item; a key on two items
    warns). `[owner: Priya]` is free text, one per item. Both show as one quiet line under the title (`LAN-101 · Priya`),
    the key being the link when there is one, and as Key and Owner columns in the Register. `[needs: LAN-101]`
    may name an item by its key; a key match is tried before any title. Titles-only slides leave the line out. In the
    live view a key link underlines on hover and keyboard focus; exports leave it plain.
  - `[fixed: 2027-11-30]` is a commitment date that will not move (a contract, a launch, a regulation).
    It reads `2027-11-30`, `2027-11`, `30 Nov 2027` or `Nov 2027` (full month names and `1st`/`2nd` work too;
    a month alone means the end of that month) and is written back as ISO. One per item; a second is ignored.
    Every view and export shows it as a semibold `Fixed 30 Nov 2027` line. On a generated time axis the plan is
    checked against it: an item whose columns (with its `xN`) run past the date's period warns, and the auto
    verdict says `Data export is planned to finish after its fixed date, 30 Nov 2027.`; a fixed item waiting on
    something `[risk]` or `[blocked]` (directly or through a chain) reads `Data export is fixed for 30 Nov 2027
    and waits on Sync engine rewrite, which is at risk.` Both outrank the other verdict lines; an authored
    `verdict:` still wins. Named columns (Now/Next/Later) are not compared. An item in an undated column counts the same way when its date falls
    on or before the end of the last dated period (`"Data export" is in Later but is fixed for 30 Nov 2027`); a date
    beyond the axis says nothing about undated work. A date already past (against
    `date:` when it is readable, else today) warns; done and dropped items stay quiet.
  - `-- note` optional subtitle or commentary beneath the item title. Every `[tag]` is read only before the note
    (and before `-> url`): square brackets after ` -- ` are plain words, so `-- see the [needs: design] thread` records
    no need. Empty notes take no
    space. Longer commentary wraps and continues across slides without being dropped.
    `-> url` is a link; `xN` spans N columns (time axis only) and is written straight after
    the title and status, as the app writes it. A trailing `xN` at the very end of the line
    (after the note or link) is read as the span too; if both are present the first wins.

The slide preview includes commentary by default; **Titles only** is an explicit export
choice. Single slides download as PNG; multi-slide sets download as one ZIP. SVG and
PNG artifact exports retain the selected typography and colours.

**Worlds.** Each bet is unresolved, won or lost until you write a resolution. A bet whose
own item is dropped (its condition failed) reads **moot** — "never ran", never "lost" — and
its `[if]` dependents drop the same way (`never ran`, not a claimed loss) while its
`[unless]` fallbacks stay **live** (a bet that never ran certainly didn't pay off). `[done]`
always outranks the fork: a finished item never ghosts or drops, though it warns if it's
itself *conditioned* on a bet that's still unresolved, lost, or never ran — the past can't be
conditional.

**What it warns about:** unknown font / unknown palette / bad accent, paper or ink / bad `wip` / unknown `style`; a config
line placed after the first header (read as a lane item); header typos; items before any
header (skipped); an unknown `[status]`; a span used without a time axis; a bet name that
isn't letters/digits/hyphens; a reserved bet name (`won`/`lost`); a duplicate `[bet: x]`
declaration; conflicting `won` + `lost` resolutions (reads unresolved); a second condition on
one item; an unknown outcome word; a condition naming a bet that doesn't exist (with a
suggested name when a declared bet's name is within edit distance 1); an item
conditioning on its own bet (condition dropped); near-miss forms `[bet x]` / `[if: x]`
(missing colon/space); a bet with no items that depend on it; a conditioned item in the first horizon
(a conditional item in the commitment column); a conditioned item in an earlier horizon than its bet;
`[done]` conditioned on an unresolved, lost, or never-ran bet; `[doing]` on a dropped item;
a `[needs: …]` reference that matches no item (with a suggested title within edit distance 2), matches
several items, or names the item itself; a needs cycle (those links read unresolved); an item placed in an
earlier column than something it needs; a needed item that never runs in the current world; the near-miss
`[needs Title]` (missing colon); an empty, second or near-miss (`[key LAN-101]`) `[key: …]` or `[owner: …]`, a key
with a space or over 32 characters, an owner holding ` -- ` or ` -> `, and two items with one key; a `links:` that is
not an http(s) address; undated columns after the generated axis beyond two, naming a period, or named twice; a span
on an item in an undated column; an item in an undated column fixed for a date the dated columns reach; a `[fixed: …]` that is not a date, a second one on a line, the near-miss
`[fixed 2027-03-31]` (missing colon), an item that runs past its fixed date, and a fixed date already past;
a cascade cycle (reads unresolved); a malformed or duplicate `basis:` datum (the whole
projection basis is ignored).

```dsl tool=roadmap
title: Team roadmap
headline: We are betting the quarter on retention
story: We chose depth over breadth after the pilot
palette: ocean
paper: #F3F6FA
ink: #131A2A
links: https://tracker.example.com/browse/
horizons: quarterly from Q1 2027 x4, Later
wip: 6
style: register
group: owner
Q1 2027
Platform: Onboarding revamp [doing] [key: LAN-101] [owner: Priya] x2 -- cut signup steps
Q2 2027
Platform: Enterprise SSO [key: LAN-114] [owner: Sam] [needs: LAN-101]
Platform: Retention engine [bet: retention]
Platform: Proactive nudges [if retention]
Q4 2027
Billing: Usage-based pricing [fixed: 2027-11-30]
Later
Billing: Manual outreach fallback [unless retention]
```

## wardley

**`/wardley`** — a Wardley map: value-chain components placed on the evolution axis, with
vertical position *derived* from the dependency edges (anchors at the top).

**Config keys** (`title` / `palette` / `accent` must come before any content):
- `title:` / `palette:` / `accent:` — as above. With neither `palette:` nor `accent:`, the map uses the site accent.
- `verdict:` — `off` to carry no verdict at all, or your own line to replace the tool's. Omit it and the tool writes it, as before.
- `anchor:` a user-need name at the top of the chain. This behaves like content (you can
  have several), and **a map needs at least one** — omit it and the parser adds "User need"
  and warns.

**Node syntax:**
- `Name @ stage` where stage is `genesis`, `custom`, `product` or `commodity` — or a precise
  position `Name @ 0.83` (a number 0–1).
- `A -> B -> C` an edge chain meaning "A needs B, B needs C". Chains welcome; depth is
  derived from these.
- A bare `Name` with no `@` renders as a ghost and warns until you place it — so a
  warning-free map positions every non-anchor node.

**What it warns about:** config after content; duplicate component; an edge with an empty end
or a self-dependency; an unknown stage word; a position outside 0–1 (clamped); an
unpositioned (ghost) node; an undeclared edge endpoint (auto-ghosted); no `anchor:` line.

```dsl tool=wardley
title: Checkout
verdict: Buy the payments layer
palette: ocean
anchor: User need
Storefront @ product
Payments @ commodity
User need -> Storefront -> Payments
```

## bets

**`/bets`** — a portfolio of bets grouped into board lanes; each bet carries stake, odds,
payoff and an optional kill criterion, and drives a Monte-Carlo "P(loses money)" view.

**Config keys** (before the first group): `title:`, `unit:` (the money-unit label, e.g. `£k`),
`palette:`, `accent:`. `palette`/`accent` are accepted but not yet used.

**Node syntax** (2-space indentation is the structure):
- **Indent 0** — a **group heading** (any line that isn't a known config key; a trailing `:`
  is stripped).
- **Indent 2** — a **bet**: `Name: stake N, odds N-N%, payoff N-N`. The three attributes are
  comma-separated; each value is a point or a range (`odds` in `%`). Numbers are plain digits
  with at most one decimal point; commas are read only as thousands separators in groups of
  three (`1,000` is 1000). **Payoff is gross**: it is what comes back on a win, before the
  stake is taken off, so a win nets `payoff − stake` and a loss costs `stake`. Inputs print as
  written (`0.5-2.5` stays `0.5–2.5`).
- **Indent 4** — `kill: free text [by YYYY-MM-DD]` — the abandon criterion; a real ISO date
  after `by` is read as the deadline.

**What it warns about:** an unknown config key; a config key after the first group; a bet
before any group, or written at indent 0 (filed under an implicit "Bets"); an indented line that isn't `kill:`; a
bet missing its `: stake …, odds …, payoff …`; an unrecognised attribute; an unreadable,
malformed (`1.2.3`, `1,5`) or non-finite number (the bet is left out of the simulation);
odds outside 0–100%; odds written at or below 1 with no `%` (read as percent, not
fractions); a `%` sign on a stake or payoff; a `by` date that does not exist; a stake or payoff
past 999T (drawn in powers of ten); a bet written twice under one group heading (both are counted, and
the second is named); the same group heading twice in a row (read as one group), or again later
(kept as a second group). A tab at the start of a line counts as two spaces.

```dsl tool=bets
title: Q3 portfolio
unit: £k
palette: ocean
Growth bets
  Search revamp: stake 120, odds 30-50%, payoff 400-900
    kill: no lift in trial signups by 2026-09-30
  Referral loop: stake 40, odds 20-35%, payoff 150-300
```

## timeline

**`/timeline`** — a milestone timeline with P50–P90 date ranges, swimlanes and a
"today" line.

**Config keys** (order-free):
- `title:`, `palette:` and `accent:` follow the shared conventions. Palette and accent
  apply to every view and export in both light and dark themes.
- `font:` `Chapter` (Instrument Serif headings, DM Sans body) or `DM Sans` throughout.
  Names are case-insensitive; unknown names warn and fall back to Chapter. Both families
  are bundled locally, including for detached SVG and deck exports.
- `style:` `field` (shared chronology), `review` (snapshot changes), `decisions`
  (fixed events and decision windows) or `register` (milestone details). Default: `field`.
  The view picker writes this same DSL key and removes superseded declarations;
  editing the source updates the picker. Review needs an explicitly selected snapshot
  for comparisons; choosing the view never invents a baseline or embeds local history
  in the shared URL.
- `today:` a date (`YYYY-MM` or `YYYY-MM-DD`) for the today line and elapsed-time facts.
  Omit it to use the current UTC day.
- `verdict:` `off` suppresses the verdict; any other text becomes the authored verdict.

**Node syntax:** each milestone is
`[Lane:] Label DATE [.. DATE] [status] [started: YYYY-MM-DD] [lead: 6w] [after: Label] [before: Label [by 2w]] [// note]`,
or, for a **derived** milestone with no date, `[Lane:] Label [after: Label] [takes: 6w..8w] [before: Label [by 2w]] [// note]`.
- Finish dates are `YYYY-MM` (treated as mid-month, displayed at month precision) or
  `YYYY-MM-DD`. A range uses `..` (or an en/em-dash) between P50 and P90 finish dates.
  The interval is uncertainty about the finish, not the duration of work.
- `[status]` is `[done]`, `[risk]` or `[fixed]`. `// note` is trailing commentary,
  retained in the view, item focus and exports. `Lane:` prefixes a swimlane. Any lane
  name works except `Today` and `Verdict`, which always read as config keys.
- `[started: YYYY-MM-DD]` records an **actual start**, never a planned start. It is
  optional, requires a full valid date and applies to open or completed work. No start
  is inferred when absent. It adds a quiet start mark and connector; the P50–P90
  finish marks retain their meaning. Calendar time elapsed runs from start to today
  for open work, or from start to the actual `[done]` date for completed work. Start-to-
  P50/P90 spans are calendar-duration estimates, not effort or percent complete.
- Starts after today or after P50/completion produce warnings and no calculated
  durations until corrected. Valid authored dates stay in the source and model;
  they do not move the finish forecast. A start on `[fixed]` warns and is ignored.
- `[fixed]` marks a date outside the team's control, such as a contract expiry or
  conference. It has no uncertainty interval; it does not create a dependency on
  every other milestone. The merge-risk model may use a future fixed event as its
  reference date, under its separate independence assumption.
- `[lead: 6w]` or `[lead: 10d]` on `[fixed]` supplies positive preparation time. Its
  decide-by date is the fixed date minus that lead. It is separate from actual start
  and from forecast duration; non-fixed leads warn and are ignored.
- `[after: Label]` says this milestone comes after another one. The reference is the other
  milestone's label (no lane), matched case-insensitively; with no exact match, the one
  milestone whose label starts with it. Repeat the tag for several predecessors. It may
  name a `[done]` or `[fixed]` milestone. A name that matches nothing, matches several,
  names the milestone itself, or closes a loop warns and the link is ignored.
- `[takes: 6w..8w]` is how long the work takes once it can start: a P50..P90 duration in
  days or weeks (`d`, `w`, `days`, `weeks`; `6..8w` puts the unit on both ends; `[takes: 3w]`
  is a single value; decimals such as `1.5w` are fine). It is an estimate of working time, not the
  uncertainty of a date.
- A **derived milestone** has no date, a `[takes:]`, and `[after:]` or `[started: YYYY-MM-DD]`.
  The tool works out its P50 and P90 finish from when the work can start (the later of
  what it comes after, and today, or the actual start) and the duration, and draws it like
  any other range, with an expected start mark. **Write the durations as given and never add
  dates up yourself**: the sum of two P90s is not the P90 of the sum, and the tool knows that.
- A **dated milestone** may also carry `[after: …]` and no `[takes:]`: its dates stay as
  written, the link is drawn, and the tool warns when its P50 falls before the P50 of
  something it comes after.
- `[before: Label]` or `[before: Label by 2w]` is a **deadline**: the named `[fixed]` milestone's
  date, minus the gap (one duration in days or weeks, decimals allowed). The reference
  resolves exactly as `[after:]` does. One per milestone; a second warns and is ignored. The
  target must be `[fixed]`; anything else warns and the tag is ignored. `[before:]` on a
  `[done]` or `[fixed]` milestone warns and is ignored. It never moves a date:
  - **With a forecast** (a written range, or derived from `[after:]` / `[started:]` plus
    `[takes:]`) the tool states the chance the milestone finishes on or before the deadline
    (for a derived one, off its day-grid finish distribution; for a written range, the Normal),
    e.g. `Due 26 Jun 2027, 2 weeks before Publisher conference · ≈ 75%`.
  - **With only `[takes:]` and `[before:]`** (nothing to start from) it is placed backwards:
    `Start by 12 Jun 2027 to finish 1 week before Publisher conference`, using the P90 duration,
    with the P50 start (19 Jun) as even odds. It has no finish forecast, takes no part in merge
    risk, and an `[after:]` naming it warns that it has a start-by date but no forecast finish.
  - Merge risk is separate: it asks whether every lane clears the reference date together; a
    deadline asks whether one milestone clears its own date.
  - **For an assistant writing this:** order only (B follows A) is `[after: A]` on B; "must be
    done N before a fixed date" is `[before: Fixed by N]` on the milestone; "nothing to start from
    but must be done by" is `[takes:]` plus `[before:]`. Never write `[before:]` to mean order.
- A single **undone, un-fixed** finish date warns about false precision. Supply a
  P90 range or mark the point as an actual completion or fixed event.

Snapshot comparisons distinguish changes to actual starts from finish slips.
Changing a lane remains a dropped item plus a new item; repeated labels are compared
by their occurrence within that lane. Historic marks are inert and never alter forecasts.
Complete slide sets repeat their chronological scale and lane context across pages;
no interval is split across pages, and no milestone or commentary is silently omitted.

**What it warns about:** unknown font / style / palette; bad accent / today; missing,
unreadable, too many or reversed dates; a date more than 50 years from today (it is drawn, on an
axis thinned to fit; five or more lines are one warning); a milestone written twice in one lane (both are
drawn and counted, and the second is named); unknown tags; invalid or repeated starts and
leads; unreadable, reversed, zero, negative or over-ten-year `[takes:]`; `[after Label]` or
`[takes 6w]` without the colon; an `[after:]` that matches nothing, several, or itself;
loops of `[after:]` links; a derived milestone with `[takes:]` but nothing to start from (and no usable `[before:]`), a `[before:]` that matches nothing, several, itself, or a milestone that is not `[fixed]`, or whose `by` is not one duration, or
with `[after:]` but no `[takes:]`, or after one that could not be placed (these are left off
the chart and named); `[takes:]` on a line with dates or on `[done]` / `[fixed]`; a dated
milestone forecast before what it comes after; incompatible tags; starts after today or finish; ranges on completed/fixed
items; bare single forecast dates.

```dsl tool=timeline
title: Lantern launch
font: DM Sans
style: field
palette: ocean
accent: #537D76
verdict: External review remains the widest uncertainty
today: 2026-09-05
App: Beta cut 2026-09-18 .. 2026-10-02 [started: 2026-08-24]
App: Store review 2026-10 .. 2026-11 [risk] // External review timing
Marketing: Landing page 2026-09-01 [done] [started: 2026-08-20]
Release build [after: Beta cut] [takes: 2w..4w] [before: Conference by 2w]
Conference 2026-12-15 [fixed] [lead: 6w]
```

## map

**`/map`** — a generic positioning matrix (assumptions, stakeholders, futures, risk, skills,
RAG): items placed at x,y on a plane, with method presets, custom axes and named zones.

**Config keys** (order-free): `title:`, `palette:`, `accent:` (with neither, the map uses the site accent), plus:
- `preset:` one of `assumptions`, `stakeholders`, `futures`, `risk`, `skills`, `rag` — sets
  axes and zones for that method.
- `x:` / `y:` custom axis label, optionally with end labels: `x: Effort (low → high)`.
- `zones: grid NxM` — an N×M grid of cells (1×1 to 6×6).
- `verdict:` — `off` carries no verdict at all; any other text becomes *your* line.
- A **`zone` directive** (distinct from `zones:`): `zone 2,1: Quick wins` names a cell, or
  `zone Watch: x>50 & y>50` defines a rule-bounded zone (`x`/`y`/`x+y`/`x-y` compared with a
  number, joined by `&`).

**Node syntax:** `Label [@ x,y] [:: field: value ...] [// comment]`.
- `@ x,y` positions the item (numbers 0–100). Without a position it's unplaced until you drag
  it.
- `:: key: value` attaches fields (e.g. `:: note: from interviews`); an unrecognised field is
  kept as a note.

**What it warns about:** unknown palette / preset; a label written twice (both are drawn and counted, and the second is named); a bad `zones:` spec or zone rule; a
position clamped to 0–100; a stray `@` that looks like a fumbled position; a `::` field that
isn't `key: value`; more than ~40 items (crowding).

```dsl tool=map
title: Assumptions
verdict: Test the churn claim first
preset: assumptions
Readers finish what they start @ 30,90
Abandoned books drive churn @ 75,80 :: note: from interviews
```

## tree

**`/tree`** — a decision tree: decision, chance and outcome nodes with cash values and
probabilities, run through a 10,000-sample EV / distribution.

**Config keys** (before any node): `title:`, `currency:` (one of `£`, `$`, `€`), `palette:`,
`accent:`.
- `verdict:` — `off` carries no verdict at all; any other text becomes *your* line in the tool's verdict slot. Omit it and the tool writes one, as it always has.

**Node syntax** (2-space indentation = one level deeper):
- Every line is `Label [(p=…)] [: value]`.
- `(p=…)` is a probability — a number (`0.4`), a percentage (`40%`), a range (`0.3-0.45`,
  `30%-45%`), or `rest` (which soaks up the remaining probability among its siblings).
- `: value` is money — `900k`, `-150k`, `1.2m`, a range `A to B` (or `A-B`, `A–B`), with
  `£$€,` and `k/m/b` understood; the minus sign the tool prints (`−`) reads back too. The
  colon needs a space after it, and a colon between two digits (`Meet at 10:30`) stays in
  the label.
- **Node kinds are inferred**: children carrying `p=` make their parent a *chance* node;
  children without `p=` make it a *decision*; a node with no children is a *leaf* and
  **must carry a value** (a valueless leaf warns and is treated as 0).

**What it warns about:** bad currency / palette / accent; an unreadable probability or one
outside 0–1; an indent that isn't a multiple of 2; a leaf with no value; a p-less child among
probabilistic siblings; a positive range wider than 1,000× (its average is driven by rare
extremes and may print above its own top); a payoff past 999T (drawn in powers of ten); more than 20 options at the root (head-to-head shares are then worked out against the recommended option only, and the artefact says so).

```dsl tool=tree
title: Bid or no bid
verdict: We bid, and we bid high
currency: £
Bid decision
  Submit bid
    Win (p=0.4) : 900k
    Lose (p=rest) : -150k
  Walk away : 0
```

## why

**`/why`** — an opportunity-solution tree: outcomes → opportunities → solutions →
assumptions, which also projects into a now/next/later roadmap view.

**Config keys** (before any node): `title:`, `palette:`, `accent:`. With neither `palette:` nor `accent:`, the chart uses the site accent.

**Node syntax** (2-space indentation = one level deeper; kind is inferred from the prefix):
- `outcome: Label` — a root outcome.
- A plain indented line — an **opportunity**.
- `Label [status]` where status is `candidate`, `testing`, `delivering`, `shipped` or
  `parked` — a **solution**. Natural words are accepted, in any case, and read as the
  canonical status: `building`, `in progress`, `wip`, `doing`, `started` → delivering;
  `idea`, `proposed`, `backlog`, `todo`, `to do`, `planned` → candidate; `live`, `done`,
  `released`, `launched`, `complete`, `completed` → shipped; `experiment`, `trial`,
  `pilot`, `test` → testing; `paused`, `on hold`, `shelved`, `dropped` → parked. Your
  text stays as you typed it until you change the status from the menu. A bracketed word
  at the end of a line that is none of these is still a solution, read as `candidate`,
  with a warning. Any other bracket is part of the text and stays as typed: `Fix the
  [iOS] crash` is an opportunity called exactly that.
- A leading `Opportunity:`, `Solution:` or `Assumption:` is not syntax. It is dropped from
  the displayed text when it matches what the line already is (an untagged line, a tagged
  line, a `?` line); when it does not match, it stays visible so the mismatch shows.
- `? Label [status]` where status is `untested`, `testing`, `holds` or `broken` — an
  **assumption**; assumptions sit under a solution.

**What it warns about:** unknown palette / accent; an odd indent; an unknown assumption or
solution status (the line is kept, a solution read as `candidate`, an assumption as `untested`); a top-level line that isn't an `outcome:` (treated as one); an assumption
not under a solution; a solution nested under a solution; the same line twice under one parent
(both are counted, and the second is named).

```dsl tool=why
title: Retention
outcome: Improve 30-day retention
  Readers lose their place between sessions
    Reading reminders [testing]
      ? readers want reminders [holds]
```

## gauge

**`/gauge`** — a live estimation session: a **list of questions** the room answers privately,
revealed together. Not a diagram — the DSL is a questionnaire (up to 20 questions).

**Config keys** (before the first question): `title:`, `names:` (`on` or `off` — `off` is
anonymous, the default), `palette:`, `accent:`.
- `verdict:` — `off` carries no verdict at all; any other text becomes *your* line in the tool's verdict slot. Omit it and the tool writes one, as it always has.

**Node syntax:** each question is `Question text :: type`, where type is:
- `prob` — a probability (0–100%).
- `range unit` — a numeric 90% range; give it a **unit** (`range weeks`) or it warns.
- `chips A | B | C` — a pick from 2–8 `|`-separated options.
- `rank A | B | C` — an order: each person puts the 2–8 options in order, most important first.
  The reveal pools the places into one order and reports how far the room agrees on it.

**What it warns about:** a config key after the first question; `names` not `on`/`off`; a line
that isn't `text :: type`; missing question text; a `range` with no unit; empty or duplicate
chips or rank options, or fewer than 2 / more than 8; an unknown type; more than 20 questions;
a question written twice (the room is asked both, and the second is named).

```dsl tool=gauge
title: Q3 review
verdict: The room is split on shipping
names: off
We ship by Q3 :: prob
Weeks to migrate :: range weeks
Biggest risk :: chips Scope | Staffing | Tech debt
What first? :: rank Scope | Staffing | Tech debt
```

## energy/cycles

**`/energy/cycles`** — battery-storage cycle-budget economics: an order-free sheet of numeric
parameters fed to a Monte-Carlo engine. There is no node structure — every line is
`key: value`. Uses the fictional "Wexcombe" BESS as the house example.

**Config keys** (order-free; six are required):
- Required: `battery: 100MW / 200MWh`; `spread:` (day-ahead £/MWh spread, point or range);
  `rte:` round-trip efficiency %; `fade:` degradation per cycle; `calendar:` calendar fade
  %/yr; `cycles: 6000 over 15yr` (throughput warranty).
- Recommended (each auto-warns if omitted): `charge:` charging cost, and `drift:` the
  year-on-year spread drift %.
- `verdict:` — `off` carries no verdict at all; any other text becomes *your* line
  (it governs the threshold band, cycles' one display verdict).
- Optional: `second:` second-cycle capture %, `augment:` augmentation cost (£/kWh),
  `discount:` discount rate % (default 8), plus `title:`, `palette:`, `accent:`.
- Values are a number or a `lo..hi` range; `%` fields are read as percentages.
- Accepted spellings: `battery: 0.05GW / 0.1GWh` (GW and GWh are converted); `spread: £30..£110`
  (a `£` on the numbers; spread cannot be below 0); `cycles: 6000 over 15 years` (`yr`, `yrs`,
  `year` and `years` all work); `fade: 20% over 6000 cycles` (per-cycle fade 20/6000 percent) and
  `fade: 80% at 6000 cycles` (capacity *retained*, so per-cycle fade (100−80)/6000 percent), also
  as ranges on the percent (`78..82% at 6000 cycles`). The line prints back as written.
- Ranges read `lo..hi`, `lo-hi`, `lo–hi`, `lo—hi` and `lo to hi`, spaced or not; a minus that starts a
  number is its sign (`-4-0` is -4 to 0, `-4--1` is -4 to -1). `charge: 45% of spread` is that share
  of the *median* spread (a constant £/MWh, exactly what the omitted-`charge:` default does at 45%);
  `cycles: 1.5/day over 20 years` (also `1.5 per day`, `1.5 a day`) is 1.5 × 365 × years. A datasheet
  that gives the rate and the warranty apart reads the same way: `cycles: 1.5/day` with
  `warranty: 20 years` is 10,950 cycles over 20 years, and the export receipt says how it was read. A per-day
  rate with no term (and no `warranty:` line) is refused with what it would come to; a `warranty:` line
  with no cycles line is flagged, and one beside a full `cycles: N over Y` line is not used.
- A line with a unit the tool does not know (`spread: 0.03k..0.11k`) is not used: the warning says
  so, and a required key refused this way counts as missing. Each key reads only its own units:
  `drift` and `calendar` are per year (`%`, `%/yr`), `fade` per cycle (`%`, `%/cycle`), `rte`,
  `second` and `discount` a plain `%`, `battery` MW/GW with MWh/GWh, `cycles` years or `/day`.

**What it warns about:** an unreadable line or unknown key; a bad `battery` / `cycles` format;
a range that wants a number (or an inverted one, swapped); a horizon over 30 years;
`fade: 0`; a missing `charge:` (assumes ≈45% of spread) or `drift:` line; a spread below 0; an
unusual duration (MWh ÷ MW above 8 hours or below 0.5 hours: power does not change the result);
fade × the cycle budget above 100% of capacity; drift that compounds the spread past 10× or
below a tenth over the horizon.

```dsl tool=energy/cycles
title: Wexcombe cycle budget
verdict: The warranty binds before the wear does
battery: 100MW / 200MWh
spread: 35..85
charge: 15..45
drift: -4..0
rte: 86..90
fade: 0.006..0.012
calendar: 1.0..1.8
cycles: 6000 over 15yr
```

## energy/risk

**`/energy/risk`** — route-to-market comparison: a merchant revenue distribution plus
floor / toll / insurance structures, each scored as a payoff transform.

**Config keys** (order-free): `title:`, `unit:` (display label, default `£k/MW/yr`),
`palette:`, `accent:`.
- `verdict:` — `off` carries no verdict at all; any other text becomes *your* line in the tool's verdict slot. Omit it and the tool writes one, as it always has.

**Node syntax** — a required merchant range, then any of three structures (each takes an
optional trailing `"label"`):
- `merchant: LO..HI` — the merchant revenue 90% range (one per model, required). Also read:
  `£40..£110`, `40 to 110`, `40–110`, and a trailing unit that matches `unit:`
  (`40..110 £k/MW/yr`). A unit that differs from `unit:` is a warning and the line is not used;
  `45k..130k` is read as `45..130` with one warning when `unit:` is already thousands (the default
  `£k/MW/yr`), and refused when it is not.
- Numbers are written in plain digits, here and on `/cycles`: scientific notation (`1e3`), a thousands or decimal comma (`5,000`, `1,5`), a doubled sign (`--5`) or percent (`50%%`) and a figure of more than 15 digits are not read. The line is not used, and the warning says what was written and what to write (`1e3 is not read; write 1000`). A `merchant:` line that cannot be read is reported as unreadable, not as missing.
- `floor: LEVEL [share N%] [fee N]` — a revenue floor.
- `toll: FIXED [fee N]` — a fixed tolling payment.
- `insure: premium P attach A [limit L]` — an insurance structure.

**What it warns about:** unknown palette / accent; an unrecognised line kind; a bad or
inverted merchant range; a second merchant line (ignored); a parameter not applicable to its
structure; a unit it does not read on a number (`floor: 70 share 80 kg`: named, and the line is not used) or a word it does not read (`toll: 95 coffee 5`: named and ignored, the rest is drawn); a missing required parameter; honesty checks (a floor or a toll above P95 or at or
below P5; an insurance attach above P95, or at the fitted median); a floor with `share 0%` (a
fixed payment, i.e. a toll); an insurance `limit 0` (it can never pay).

```dsl tool=energy/risk
title: Route to market
verdict: Take the floor and sleep
unit: £k/MW/yr
merchant: 60..180
floor: 90 share 60% fee 5
insure: premium 8 attach 40 limit 120
```

---

## case

A portable, authored decision review. Case does not compute a verdict or infer
agreement between instruments. `decision:` states the commitment authorised now;
`unresolved:` preserves the question still open. `status: decided` can therefore
mean an experiment was approved while rollout remains undecided.

Config: `title:`, `question:`, `headline:`, `status:` (`open` | `decided` | `parked`),
`decision:`, `unresolved:`, `verdict:` (authored; `off` hides it), `owner:`, `date:`
and `review-by:` (a `YYYY-MM-DD` date, or plain words such as `end of March`, kept as written;
a date-shaped value that is not a real day is warned), `reconsider:`, `constraints:`, `view:`
(`brief` | `compare` | `review`), `font:` (`chapter` | `dm-sans`), `theme:`
(`system` | `light` | `dark`), `palette:` and six-digit hex `accent:`. View and
appearance controls edit these source settings; there is one presentation state.

Keys are not case-sensitive and may be written with spaces or hyphens: `Review by:`,
`review-by:` and `reviewBy:` are the same key. Enumerated values (`status`, `view`, `font`,
`theme`, `basis`) are not case-sensitive either. A line that starts with a known key is
that setting, whatever its value contains; `decision: Move from v1 -> v2` is a decision.
An arrow makes a link only when a URL (`https://…`) or a site path (`/fermi/#…`) follows it.

Blocks have a unique id, a label, and indented fields. An id is one word of letters, digits,
`-` or `_` and may start with a digit (`option 1:`, `claim A:`, `claim opt-2:`); an id with
spaces is warned once and read under a suggested id (`option big win:` becomes `big-win`).
A field's value may continue on the indented lines under it; a continuation line is not
shaped like another field (`name: …`).

- `option id: Label`: `value`, `requires`, `downside`, `reconsider`.
  Natural names are read as these, with no warning: `requires` also takes `require`, `needs`,
  `need`, `cost`, `costs`, `effort`, `depends on`, `dependencies`; `downside` takes `downsides`,
  `risk`, `risks`, `cons`, `con`; `value` takes `benefit`, `benefits`, `upside`, `pros`, `pro`,
  `outcome`; `reconsider` takes `reconsider if`, `revisit`, `revisit if`. Two lines for one field
  are both kept, joined with `; `; editing from the page puts the edit on the first of them.
- `claim id: Label`: `basis` (`observation` | `assumption` | `model` | `judgement`; `judgment` is read as `judgement`),
  `detail`, `qualification`, `assumptions`, `url`.
- `review id: Label`: `date`, `change`, `implication`, `decision`, `url`, `previous`.
  Each review is a separate authored record; a later decision does not overwrite
  the original authorisation. Planned reviews must say they contain no new evidence.

Reference fields accept exact suite URLs or explicit external HTTP(S) references.
A tool link needs meaningful URL-carried state to be called captured. A bare link,
teaching seed or malformed hash is qualified; successful decoding does not validate
its assumptions or conclusions. External references are links, never captured
models. Case reads state already in the URL and never fetches external evidence.
`previous:` links the exact earlier model used in a dated review.

Legacy exhibits remain valid alongside claims: `[Lane:] Label -> url [// note]`.
Their existing suite-only allowlist remains unchanged; other URLs stay visible as
dead exhibits. Use a claim's `url:` for an explicit external reference. Comments
start with `//` at a whitespace boundary. Blank lines do not end a block; the next
unindented declaration does.

Warnings, all soft and line-numbered: `unknown option field "cost:"` names the field and lists
the accepted ones, and the line is ignored; `not recognised` is a line that is neither a
key and value, a block, nor an exhibit (three or more in a row are one warning with the
line range); `"->" needs a URL or site path after it` is an arrow to plain words, so the
line was ignored; a `basis` outside the four words is left unstated.

```dsl tool=case
title: Morrow / Paid tier
question: Launch now, learn first, or defer?
headline: Fund the pilot. Keep launch open.
status: decided
decision: Approve the pilot within its cost ceiling
unresolved: General launch remains undecided
verdict: Learn first, provided the pilot costs no more than £13.6k.
owner: Pricing lead
date: 2026-09-05
review-by: 2026-11-13
reconsider: Total pilot cost exceeds £13.6k.
font: dm-sans
view: brief
option pilot: Run the pilot
  value: £16.6k expected contribution under the authored assumptions
  requires: £10k pilot cost and an informative signal
  downside: Eight weeks of delay
option launch: Launch now
  value: £13k expected contribution under the same assumptions
  downside: Commit before learning about demand
claim margin: The pilot leads by £3.6k
  basis: model
  detail: The expected-value comparison includes the pilot cost.
  qualification: Expected value is not a revenue promise.
  assumptions: Viable-demand prior 30%; sensitivity and specificity 80%.
review budget: Cost estimate changes
  date: 2026-09-12
  change: Pilot cost is now estimated at £14k; no customer evidence changed.
  implication: The model preference reverses.
  decision: Reopen the pilot approval before spending.
```

## rank

Rank in **Pounds and weeks** mode does not read a DSL. It reads a table: one row per initiative,
with a value a year, the weeks it takes, and what it needs first. Ask for the table, then paste it
into Rank's own "Paste from spreadsheet" box with the mode set to Pounds and weeks. (The Scores 1-10
mode takes a different table, scored against criteria; this section is for Pounds and weeks only.)
A table pasted from a spreadsheet, with tabs, works the same.

**Rows and columns.** Separate columns with `|` (a Markdown table), a tab, or a comma. The separator
row of a Markdown table is skipped. A header row is optional. With one, the column for each role is
found by whole words in its text (case ignored), and any other column is ignored and named in the
import message. Without one, the order is name, value, weeks, needs.

- **Name:** `item`, `initiative`, `name`, `title`, `summary`, `feature`, `epic`
- **Value:** `value`, `benefit`, `revenue`, `saving`, `savings`, `worth`, `£`, `$`, `€`
- **Weeks:** `weeks`, `effort`, `estimate`, `size`
- **Needs:** `needs`, `depends`, `dependency`, `dependencies`, `blocked`, `after`

A column called "Value per week" only stands in for the value when no plainer column does.
Value and weeks are required in a header; if either is missing nothing is imported.

**Value** is money a year: `£150k`, `£1.2m`, `$40,000`, `0`. A `£`, `$` or `€` sign, a `k` or `m`
suffix and a trailing "a year" or `/yr` are all optional. A range is two figures joined by `-`,
`to` or a dash (`60-110`, `£60k to £110k`). A unit in the header sets the unit for bare figures
in the column: under `Value (£k a year)`, a bare `150-320` means £150k-£320k. A cell with its
own suffix is left as written. Zero is allowed, and is how an enabler that earns nothing itself
is written.

**Weeks** is a number or a range (`6-8`; `to` works too), with an optional `weeks` or `wks`.
A header that says `days` (`Effort (days)`) converts every bare figure at 5 days a week, so
`25-40` becomes 5-8 weeks. A header in any of `months`, `sprints`, `points` or `hours` is
refused: the whole paste is rejected until the column is converted to weeks.

**Needs** lists other rows by name, separated by commas or semicolons. A name matches a row
exactly (case ignored), or, when nothing matches exactly, the one row it is the start of. A need
that matches no row, matches two, or names the row itself is reported and left out; a row that
needs something is only planned with that something. Plan capacity in weeks is set on the page
(the Capacity control in Rank), never in the table.

**Cells it cannot read** do not drop the row. The row is kept as typed, the cell is marked on the
page, and the import message says which rows need a value or weeks. Only a line with no name, or
(without a header) fewer than three cells, is skipped, and the message says which.

**Text around the table** is left out and counted in the message: with one code fence, every line
outside it; and under a header row written with `|` or tabs, any line without that separator. So a
whole reply (a sentence, the fenced table, notes underneath) can be pasted as it is.

Use fictional or generic initiative names unless the user supplies real ones. Give each row a
value range and a weeks range rather than a single guess where the figure is uncertain.

```table tool=rank
| Initiative | Value (£k a year) | Effort (days) | Needs |
| --- | --- | --- | --- |
| Sync engine rewrite | 0 | 30-40 | |
| Offline reading | 150-320 | 25-40 | Sync engine rewrite |
| Resume position | 60-110 | 10-15 | |
| Reading reminders | 40-90 | 15-20 | |
| Club challenges | 50-160 | 30-50 | |
| Home widget | 45-150 | 30-45 | |
| Onboarding redesign | 30-70 | 40-60 | |
```

---

`dev/dsl-doc.test.mjs` checks that every DSL parser has a worked example and that
all examples parse without warnings. It also checks that navigation and comparison
links cover those parsers exactly once and point to their sections. It does not prove
every prose claim or config combination correct; review those against the parsers
when changing syntax. `ARCHITECTURE.md` explains
the common boundaries and tool contexts explain domain meaning.
