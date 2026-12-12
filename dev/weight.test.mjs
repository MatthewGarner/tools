/* Bloat tripwires: (a) each page's real load — html + css + its full module
   graph — stays under budget; (b) every shipped .js file is reachable from
   some page (orphans fail). Budgets are ~25% above today's actuals: they trip
   on creep, not on honest features. */
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync, readdirSync, statSync} from 'node:fs';
import {join} from 'node:path';
import {TOOL_DIRS} from './tool-dirs.mjs';
import {STANDARD_REGISTRY} from './embed-registry.mjs';
import {FONT_FACES} from '../assets/chapter-fonts.js';
import {COMPATIBILITY_MODULES, moduleGraph as walkModules, unalias} from './module-graph.mjs';

const ROOT = new URL('..', import.meta.url).pathname;
const read = p => readFileSync(join(ROOT, p), 'utf8');
const size = p => statSync(join(ROOT, p)).size;
const ARTICLE_TOOLS=JSON.parse(read('embed/catalogue.json')).tools;

function resolveRef(fromDir, ref){
  if(ref.startsWith('/')) return ref.slice(1);
  const parts = (fromDir + '/' + ref).split('/');
  const out = [];
  for(const part of parts){
    if(part === '.' || part === '') continue;
    else if(part === '..') out.pop();
    else out.push(part);
  }
  return unalias(out.join('/'));
}
function moduleGraph(entry, seen = new Set(), skip = new Set()){
  return walkModules(new URL('../', import.meta.url), entry, seen, skip);
}
// Fetched on first use, not at load: the Your work panel. Budgets measure first paint; the chunk has its own cap.
// Likewise Roadmap's importer, fetched when the import box opens, and the assistant round trip's modules: the brief builder
// (File > Copy syntax for an assistant), Paste source, and the line shown when most of a pasted document was not read.
// Roadmap's Needs… checklist and the needs/fixed tag writers load when those card-menu rows are used.
// Roadmap's palette menu loads when Appearance first opens, and its snapshot differ when a baseline is first chosen.
// And Rank's pounds-and-weeks mode (rank/units-app.js and what only it imports), fetched when the mode is first opened.
// And the link-safety keeper (assets/keep-draft.js), fetched only when a document arrives through a link.
const LAZY = new Set(['assets/tool-work.js', 'roadmap/import.js', 'assets/assistant-copy.js', 'assets/assistant-paste.js', 'assets/assistant-unread.js', 'roadmap/needs-menu.js', 'roadmap/edit-links.js', 'assets/appearance-menu.js', 'roadmap/diff.js', 'rank/units-app.js', 'timeline/after-menu.js', 'timeline/before-menu.js', 'assets/keep-draft.js']);
function pageLoad(page, skip = LAZY){
  const dir = page.split('/').slice(0, -1).join('/');
  const html = read(page);
  const files = new Set([page]);
  for(const m of html.matchAll(/<script[^>]*src="([^"]+)"/g))
    moduleGraph(resolveRef(dir, m[1]), files, skip);
  for(const m of html.matchAll(/<link rel="stylesheet" href="([^"]+)"/g))
    files.add(resolveRef(dir, m[1]));
  // Count CSS-local font files too: the shared identity must not hide its
  // cold-load cost behind @font-face declarations.
  for(const file of files){
    if(!file.endsWith('.css')) continue;
    for(const match of read(file).matchAll(/url\(['"]?([^'")]+\.woff2)(?:['"])?\)/g)){
      if(!/^(?:https?:|data:)/.test(match[1])) files.add(resolveRef(file.split('/').slice(0,-1).join('/'),match[1]));
    }
  }
  // Chapter eagerly fetches its local registry before measuring live or export text.
  if(files.has('assets/chapter-font-loader.js'))
    for(const face of FONT_FACES) files.add('assets/fonts/' + face.file);
  if(page.startsWith('embed/')){
    // The article host uses CSS imports and frozen FontFace URLs in its entry.
    for(const file of files){if(file.endsWith('.css'))for(const m of read(file).matchAll(/@import\s+['"]([^'"]+)['"]/g))files.add(resolveRef(file.split('/').slice(0,-1).join('/'),m[1]));}
    // The live entry names the required faces itself, as files under assets/fonts.
    if([...files].some(f=>f==='assets/chapter-fonts.js'))for(const face of FONT_FACES)files.add('assets/fonts/'+face.file);
  }
  return files;
}

/* 2026-11-13 feel audit (Roadmap + Timeline interaction fixes): the shared code the fixes live in grew every page that loads it,
   by up to 9.2k on a page that loads all of it (edit-in-place's focus restore + visible error 2.6k, motion's view cross-fade 1.7k,
   tool-shell's disclosure menus 1.2k, workspace 0.9k, exports/page/controls/tokens ~1.4k) and 3-5k on pages that load part. Each affected budget below was raised by
   what it needed plus ~1.5k (rounded up to 0.5k): home +2.0k, fermi +3.5k, rank +5.0k, flow +3.0k, premortem +2.0k, tree +3.5k,
   map +2.5k, gauge +8.0k, timeline +14.0k (its own app.js/style/markup are ~3.5k of that), wardley +6.0k, bets +3.0k,
   energy/risk +9.0k, energy/cycles +9.5k, energy/frequency +4.5k, energy/merit-order +6.0k, energy/intraday +6.5k. */
/* 2026-12-06 audit pipeline (one change, many pages). Each budget below was raised by what the page needed plus ~1.5k, rounded
   up to 0.5k: fermi +3.5k, rank +12.0k, flow +2.0k, case +19.5k, roadmap +31.0k, tree +8.5k, map +5.5k, gauge +47.5k, timeline +5.0k, wardley +6.0k, bets +6.5k, energy/risk +11.5k, energy/cycles +16.0k, energy/frequency +3.5k, energy/merit-order +2.0k, energy/intraday +7.5k, paths +20.0k, proxy +12.0k.
   What the bytes are: Gauge's ranking question (the form, the participant control, the reveal with its camps), its blank start and
   the phone's warnings block; Roadmap's needs, fixed dates, tracker status words, group by status and the verdict that reads them
   (its Needs checklist and tag writers are a lazy chunk with their own cap); Rank's mode switch and its copy-only assistant item
   (the pounds-and-weeks mode itself is a lazy chunk); the real-document fixes on Paths, Case, Proxy Hunt, Cycles, Risk, Frequency,
   Merit order and Intraday (reading pasted source faithfully, print views, true sentences at the edges); Fermi's stale-context and
   compare cautions; Tree's no-values state. Every text tool also carries the assistant round trip's eager wiring
   (assets/assistant-items.js 2.7k and the unread-note rule in controls.css 0.7k; the brief builder, Paste source and
   the unread check are lazy), 0.7k more of edit-in-place, and on Map, Wardley, Gauge and Tree the closed rail tab's own
   row. Flow moved only because controls.css is shared. */
const PAGES = {
  // Article demos carry the live model and a focused shell, with no identity fonts.
  'embed/v1/flow/index.html': 40_000,
  // 2026-09 design bar: complete Alarm/Energy export receipts, faithful Flow
  // queue states, readable Bets/Premortem phone artefacts and native Energy
  // controls. Measured loads: Flow147k, Alarm117.2k, Premortem134.1k, Bets583k,
  // Frequency118.4k, Merit164.2k; revised caps retain only 2–3k headroom.
  /* --- unset-edit fix batch (2026-08-04): assets/edit-in-place.js's shared
     opens-row fallback (a missing inline target now opens the same
     interaction anchored at the card-menu trigger, never a silent no-op) —
     plus the opts.kind/opts.raw override, the never-silent announce() path,
     and the review-pass doc comments that came with it — rides EVERY
     attachEditInPlace page, all eleven of them (tree, bets, why, roadmap,
     wardley, map, gauge, case, timeline, energy/risk, energy/cycles).
     Reason written here once rather than per page: only the seven that had
     under ~5k headroom actually needed a bump — roadmap, tree, gauge,
     wardley, case, energy/risk, energy/cycles, each with its own comment
     below — the other four absorbed the same few hundred bytes inside
     existing slack and are untouched. --- */
  /* --- try-it specimens (2026-08-02): syntax-try.js + syntax.css affordance +
     data-try attrs ride the ten DSL pages; each +3k, reason written once. --- */
  /* --- Copy-the-verdict (2026-08-02): wireCopyVerdict/wireCopyTap (~2.6k on
     assets/verdict.js) + the .vcopy chip css (~0.7k on page.css) ride EVERY
     page graph, so every budget below moved once, +3-4k, reason written here
     rather than nineteen times (the Swiss 6b precedent). --- */
  'explore/index.html': 90_000,
  'backup/index.html': 75_000,
  /* home 145k -> 55k and models 88k (2026-12-07, the front door split in two): `/` is seven pictured cards, a plain list and
     a row of links, with no device script (actual 263.1k with the shared 211k of identity, recent-work and discovery code
     the catalogue pages load; was 145k of its own when the one page carried all 46 tools). `/models/` takes the 24 model
     cards, the device script and front-door.css (actual 265.3k; no recent-work code, so only the identity 180k is added).
     Both are set to the actual plus about 3k so the tripwire trips. */
  'home/index.html': 55_000,
  'models/index.html': 88_000,
  /* fermi 120k -> 132k (2026-07-15, debt sizing / levered returns): debt.js
     (sculpt + co-fund + leverTrials), engine.js probit/distQuantile/irrOf, the
     financing card in render-cashflow.js, and the debt inputs in app.js. Eager
     in the first-load graph (cashflow mode shares the module set).
     132k -> 148k (2026-07-16, the "Replay the maths" pour): histlayout.js (shared
     axis geometry), engine.js traceDraws (seeded telescoping replay), pour.js
     (mountPour canvas overlay + the honest verdict), and the Replay wiring in app.js.
     148k -> 152k (2026-07-16, Fable pour scrutiny): the verdict metric moved from IQR
     to variance-delta (telescopes additively, so equal drivers read equal — kills a
     false-dominance verdict) and the animation became timestamp-driven (frame-rate
     independent). Genuinely new code, not creep; actual load ~148.2k, ~3.8k real
     headroom on purpose (Stage B's confession lands on this page next — see the
     roadmap live-view raises for why thin headroom is a trap).
     152k -> 176k (2026-07-16, Stage B step 2 — the "What must be true" confession, the
     flagged raise above): solve.js (the bisection solver — solveStretch + confess) plus
     the confession interaction in app.js (threshold grab-handle drag, live #tout, the
     ghost-row render + dashed ghost sparklines, Adopt/undo, the err-tinted verdict) and
     its CSS. Genuinely new first-load code (the whole feature), not creep; actual load
     ~169.5k, ~6.5k real headroom on purpose (see the "previous six raises" note for why
     thin headroom is a trap). */
  /* fermi 176k -> 183k (2026-07-30, Swiss 6b — the shared verdict anatomy).
     Every tool page now carries the 6b header/verdict treatment: assets/verdict.js
     (the DOM rendition + the pure figure-splitting, ~4k) plus the page.css /
     tokens.css / controls.css growth the pattern needs (~1.9k). fermi is a
     DOM-verdict tool, so it takes verdict.js only — the SVG emitter was split into
     assets/verdict-svg.js precisely so a page carries one rendition, not both.
     ~1.1k of the raise is fermi's own (the say-it-out-loud line becoming the verdict
     block, the metrics row). Genuinely new shipped code, not creep. fermi's headroom
     was ~900B before this; actual now ~180.2k, set with ~2.8k. */
  /* --- Swiss 6b (2026-07-30), the shared verdict/header anatomy: EVERY page's
     budget below moved, so the reason is written once here rather than eight times.
     Three costs, all genuinely new shipped code:
       - assets/verdict.js (~4k) — the DOM rendition (kicker/metrics/verdict painters)
         plus the pure figure-splitting both renditions share;
       - assets/verdict-svg.js (~3.7k) — the in-SVG rendition, on the seven tools whose
         verdict is part of the exported artefact ONLY. The module was deliberately
         SPLIT from verdict.js so no page carries a rendition it never uses (before the
         split, DOM-only pages like rank paid for the SVG emitter AND pulled svg.js in
         behind it);
       - ~1.9k of page.css/tokens.css/controls.css that every page has always loaded.
     On top of that each tool carries its own verdict projection and metrics derivation
     (~1-5k, largest on roadmap and why, which had NO verdict before this phase and
     gained a whole tested projection each — and why pays roadmap's too, via the
     render-map.js delegation documented below).
     Every raise is set with ~5k real headroom, on purpose: the fermi/roadmap history
     below records what happens when a raise leaves 300B and the next author learns to
     bump the gate reflexively. --- */
  /* fermi 183k -> 185k, rank 94k -> 95k (2026-07-31, the `verdict:` key):
     assets/verdict.js gains firstFigure + resolveVerdict (~400B) — the shared
     three-state semantics that stop seven parsers each inventing their own idea
     of what "off" means. Both pages import verdict.js for its DOM rendition, so
     both pay. Neither is a verdict: tool itself; they carry the helper because
     the module is shared, which is the trade that keeps the semantics single.
     Both were on hair-thin headroom before this (fermi ~900B, rank ~240B) and
     tripped on 400B, so the raise buys back real room rather than the next
     400B of anything: fermi actual ~183.4k (~1.6k headroom), rank ~94.2k
     (~840B). See the "previous six raises" note above on why thin is a trap. */
  /* 190k -> 197k (2026-08-04 interaction reliability): fermi's explicit
     pending-state/export flush, URL-coherent cashflow threshold and horizon,
     reduced-motion cleanup, and tested interaction helper are first-load
     correctness code. Actual 191.6k; the budget restores ~5k headroom instead
     of leaving the next small reliability fix to trip a 1.6k overage. */
  /* 199k -> 215k (2026-08-12 Fermi provenance): receipt normalisation, durable
     URL/save state, the review-needed Gauge draft gate, semantic export copy and
     taller accessible driver-tree leaves are product correctness, not optional
     decoration. Actual 210k; retain roughly 5k headroom. */
  /* 215k -> 217k (2026-08-13 semantic-quality foundation): the shared, bounded
     no-writeback return receipt is part of the review-needed Gauge handoff, and
     Driver Tree now carries the source-aware semantic description needed by
     accessible exports. Actual 215.7k; 1.3k headroom keeps those correctness
     seams eager and avoids loading a second runtime solely to save bytes. */
  /* 217k -> 235k (2026-08-15 review-first Fermi): the single-sheet model trace,
     textual percentile receipt and explicit author return replace a competing
     input card; their a11y/focus state stays eager so an offline model is never
     reduced to chart pixels. Actual 225.4k; ~9.6k headroom. */
  /* 2026-09-07 usability: authored question/units and fresh model-link copying
     add ~11.6k over the earlier measured 225.4k. Actual 237k; 5k headroom. */
  'fermi/index.html': 345_300 /* -56.0k 2026-12-11 chart stage: the page left the chapter font loader, so the DM Sans allowance now applies to it; the budget drops by the allowance and the limit is unchanged. +3.0k 2026-12-07 refine round: shared code only: copy and export controls say whether they worked (assets/exports.js), a link is shown without being saved and an unreadable one says so (assets/link-note.js, mobile.js, tool-shell.js) (actual over by 1161) */ /* +2.0k 2026-12-06 polish round: shared code only (assets/mobile.js; no Fermi file changed; actual over by 195) */ /* +4.5k 2026-12-05 audit fixes: the divisor-crosses-zero pass (divisorCrossings, the AST printer) and its caution sentence, plus the %/currency number reader. Actual 618.5k against a 615.8k ceiling before; ~1.8k headroom. */ /* +3.5k 2026-11-13 feel pass: shared workspace, menu, focus and motion code (merged with the engine-audit raise) */ /* 250k -> 265k 2026-11-13 exact answers: the closed-form log-normal (exactLogNormal, the double-precision normal curve, one summary/probability/compare seam), the variance-share transform and one dominance rule, the unconditional cash-flow draw order with its selection-based quantiles, Newton IRR and shared money step. Actual 491.0k against a 477.5k ceiling before; ~1.5k headroom (0.1k was a trap: the next 150-byte fix tripped it). */ /* 242k -> 250k 2026-11-13 engine correctness: fermi/words.js (every sentence and format the page prints, now testable in node, 9.8k), seeds.js, the one number reader, IRR sign-change scan. Actual 475.8k against a 469.5k ceiling before; ~1.7k headroom. */, 'rank/index.html': 152_700 /* +2.5k 2026-12-07 refine round: a link is cut to 100 rows and 10 criteria and says so (linkShape), plus the shared code only: copy and export controls say whether they worked (assets/exports.js), a link is shown without being saved and an unreadable one says so (assets/link-note.js, mobile.js, tool-shell.js) (actual over by 860) */ /* +5k 2026-11-13 feel pass: shared workspace, menu, focus and motion code (merged with the engine-audit raise) */ /* 118.3k -> 120.0k 2026-11-13 runs x4: the allocation-free simulate (typed arrays, inline stream, insertion sort, set bitmask) and the run-count constant. Actual 345.9k against a 345.8k ceiling before; ~1.6k headroom. */ /* 110.5k -> 118.3k 2026-11-13 engine audit fixes: the shared score/link readers, paste parser moved into engine.js, tie-sharing and set counting, the multiplicative-wobble copy and the verdict rewrite. Actual 344.2k against a 338.0k ceiling before; ~1.5k headroom. */ /* Design-bar recovery + atomic export: actual 108.6k, ~1.9k headroom. */, /* 106k->107.5k 2026-08-15 start-your-own: rank/starter.js plus the on-ramp chip — rank opened on a full example and the only other route to your own list was deleting five rows one at a time. Actual 106.1k; ~1.4k headroom. */ /* 104.5k -> 106k 2026-08-14: the shared phone-control floor in assets/controls.css makes compact controls genuinely tappable on fine-pointer phone viewports too; Rank inherits it despite no Rank-specific feature. Actual 104.8k, so this restores useful room rather than leaving a 259B trap. */ /* +2.5k 2026-08-05 slider-runaway fix: sliderScale calibration + fmt readouts + eased rescale tween (rank was 796B from the line before it) */  /* +2k 2026-08-02 compressed-hash: series.js +1.1k rides every page; rank had 45B slack */   /* 2026-08-02 review: +1k each off hair-thin (662B/300B) headroom — see the thin-is-a-trap notes */   /* 90k->94k 2026-07-30 Swiss 6b: the shared verdict
     anatomy (assets/verdict.js ~4k, the DOM rendition only — the SVG emitter lives in
     verdict-svg.js so this page doesn't carry it) plus the page.css/tokens/controls
     growth it needs. rank had ~2.5k headroom; actual now ~90.3k, set with ~3.7k. */
  /* 116k -> 122k (2026-08-04 interaction reliability): the visibility-gated
     queue animation runtime, export/hash flush and preset state semantics are
     first-load correctness code. Actual 116.9k; retain about 5k headroom. */
  'flow/index.html': 157_700 /* +2.0k 2026-12-07 refine round: shared code only: copy and export controls say whether they worked (assets/exports.js), a link is shown without being saved and an unreadable one says so (assets/link-note.js, mobile.js, tool-shell.js) (actual over by 90) */ /* +1.7k 2026-11-13 export fixes: print, face loading and the Copy slide row on the shared export modules (actual over by 114) */,   /* 144k->146k 2026-08-15 start-your-own: the shared on-ramp chip (assets/app-common.js exampleChips + .chip.start in controls.css) — flow carries no starter of its own, it just pays for shared code. NB the 2026-08-13 note below claimed ~6k headroom; flow had already grown to 143.7k (313 bytes slack) before this change, so that figure was stale. Actual 144.5k; ~1.5k headroom. */   /* 124k->144k 2026-08-13: two bounded operational lenses (expedite service-class sensitivity + dependent dice), their seeded/exportable models and live-hash state. Actual 138.0k; retain ~6k headroom. */   /* 108k->110k 2026-08-02 verdict-eip: verdict-edit.js + EIP menu/placeholder + svgVerdict targets (real feature bytes) */   /* 107k->108k 2026-08-02 review: radiogroup ARIA sync (real a11y bytes); 90k->91k 2026-07-30 Swiss 6a: motion.js DEADLINE bytes */
  /* 102k -> 108k (2026-08-04 interaction reliability): keyboard threshold
     policy, pointer lifecycle cleanup, selected-preset state and dialog focus
     restoration are first-load interaction correctness. Actual 103.1k; leave
     real room for the next small safety fix. */
  'alarm/index.html': 124_200 /* +2.5k 2026-12-07 refine round: shared code only: copy and export controls say whether they worked (assets/exports.js), a link is shown without being saved and an unreadable one says so (assets/link-note.js, mobile.js, tool-shell.js) (actual over by 634) */,   /* 2026-08-04 fold wave 2: trapPopoverFocus replaces the hand-rolled claim-dialog Tab trap; actual 111.1k, ~5k headroom */
  /* 444k -> 454k (2026-08-04 interaction reliability): the Case parity pass
     adds status editing and honest absent-field affordances to the rendered
     artifact. Actual 448.6k; keep ~5k of headroom for this CodeMirror page. */
  /* 467k -> 479k (2026-08-12 planning-family context): canonical URL
     recognition, bounded Roadmap-basis decoding and claim-labelled exports
     are the Case binder's job, not decorative shell bytes. Actual 472.8k;
     retain ~6.2k headroom for this CodeMirror page. */
  'case/index.html': 609_100 /* +4.5k 2026-12-07 refine round: shared code only: the shared link-safety and copy-feedback code, the long-quote clipper for warnings (assets/input-clip.js, warning-list.js) (actual over by 2501) */ /* +2.5k 2026-12-06 polish round: shared code only (the example adoption in assets/mobile.js beyond the shell allowance; actual over by 810) */, // Chapter review, local fonts and complete paginated decks: measured 561k; bounded headroom for the approved feature.
  'duel/index.html': 93_000,   /* no editor/CodeMirror — pure engine + render + app shell */
  /* 113k -> 125k (2026-08-13 pre-parade): the inverse workshop adds a distinct
     opportunity register, commitment-only rendering/markdown, explicit home
     entry point and shared phase language. It deliberately does not reuse risk
     scoring, so the retained code is semantic protection rather than duplicated
     presentation. Actual ~120.2k; retain ~4.8k headroom. */
  'premortem/index.html': 141_000 /* +3.0k 2026-12-07 refine round: shared code only: copy and export controls say whether they worked (assets/exports.js), a link is shown without being saved and an unreadable one says so (assets/link-note.js, mobile.js, tool-shell.js) (actual over by 1255) */ /* shared accessible copy-dialog CSS; actual 132.5k */, /* 125k -> 132k (2026-08-13 integration): the pre-parade surface and imported-risk handoff state coexist; actual 126.4k, retaining a meaningful guardrail. */
  'signal-vs-noise/index.html': 111_600 /* +2.5k 2026-12-07 refine round: shared code only: copy and export controls say whether they worked (assets/exports.js), a link is shown without being saved and an unreadable one says so (assets/link-note.js, mobile.js, tool-shell.js) (actual over by 830) */ /* +2.1k 2026-11-13 export fixes: print, face loading and the Copy slide row on the shared export modules (actual over by 576) */,   /* 103k -> 107k (2026-08-20 P1): shared first-load code now totals 103.0k; restore real headroom. */
  /* roadmap 480k -> 515k (2026-07-14). Two features, both eager in the first-load
     graph by design, on a page whose bulk is vendored CodeMirror:
       - the 16:9 DECK EXPORT (render-deck.js) — roadmap is the first tool to ship a
         SECOND renderer; app.js needs its effectiveStyle() on every render to light
         the right picker chip, so it cannot be lazy;
       - multi-column SPANS — pack.js, the span mark, the three drag gestures, the
         phone run-line, and the pure rewrites in edit-targets.js.
     Set with real headroom on purpose: the previous six raises each left ~300B, so
     every subsequent commit tripped the gate and taught the next author to raise it
     reflexively — which is how a budget stops being a budget. Actual load ~507.7k.
     515k -> 516k (2026-07-15, register model layer): the register table's pure cell
     rewrites (setLane/addNote/addStatus/ensureHorizonHeader in edit-targets.js) are
     genuinely new code, not creep, and tipped the page 67B over on their own — the
     "real headroom" above was already down to ~4k after the previous raise. Expect
     another raise when renderRegisterLive lands (the register deck's live-edit
     renderer, tracked separately) — noted here so that one isn't a surprise.
     516k -> 533k (2026-07-15, renderRegisterLive — the flagged raise above landed):
     the register's LIVE editable-table renderer (render-register.js: renderRegisterLive
     + paintRow + cellText + statusWithTarget) plus its column-model sibling
     (deck-parts.js: registerColumnsLive) — genuinely new first-load code (this renderer
     is reached from render-deck.js's existing eager import, same reasoning as the deck
     export above), not creep. Actual load ~525.4k; set with ~7.6k real headroom on
     purpose (see the "previous six raises" note above for why thin headroom is a trap).
     533k -> 548k (2026-07-15, renderBoardLive — the board deck's live-edit sibling):
     render-board.js gained renderBoardLive + paintBoardCard (columns-as-cards analogue
     of renderRegisterLive/paintRow), reached via render-deck.js's existing eager import
     of render-board.js — genuinely new first-load code, not creep. Actual load ~540.9k;
     set with ~7k real headroom on purpose (see the "previous six raises" note above).
     548k -> 566k (2026-07-15, renderFocusLive — the focus deck's live-edit sibling):
     render-focus.js gained renderFocusLive + paintFocusHeroCard + paintFocusRailRow
     (the hero-plus-rail analogue of renderBoardLive/paintBoardCard, plus a compact
     ranked-row paint the other two live views don't have), reached via
     render-deck.js's existing eager import of render-focus.js — genuinely new
     first-load code, not creep. Actual load ~557.9k; set with ~8k real headroom on
     purpose (see the "previous six raises" note above for why thin headroom is a
     trap — this is now the fourth consecutive live-view raise on this page).
     566k -> 574k (2026-07-16, mobile-input Stage 0): the shared editor/workspace
     modules every DSL page loads grew ~2.6k real bytes — createEditorCore's undo()
     via the vendored historyKeymap, mountTouchUndo + the coarse-only button CSS
     (Rule 2, phones have no ⌘Z). The chip-bypass merge had already eaten the old
     headroom (actual was ~565.6k before this change); actual now ~568.2k, set with
     ~5.8k real headroom. */
  /* roadmap 591k -> 593k (2026-07-31, the standfirst on every export): the shared
     standfirst() block in deck-parts.js plus its call site in each of the four
     renderers. `headline:` previously reached only the deck, so the author's claim
     was absent from two of their four exports — this is the fix for that, and the
     four call sites are the irreducible cost of four separate artefacts. Actual
     ~591.9k. Then 593k -> 596k for `story:` — the diff narrative: storyLine()
     plus a call site in each of the same four renderers, and the markdown path.
     Actual ~595.1k, ~900B headroom. */
  /* --- 2026-07-31, assets/syntax.css. The DSL syntax reference's CSS lived in ten
     BYTE-IDENTICAL copies (verified before the move, at Matt's explicit condition).
     It is now one sheet — but a DEDICATED one, not page.css: page.css is loaded by
     every page, and the nine tools with no syntax block would have paid ~1.6k for
     markup they don't have (fermi tripped by 43B proving exactly that). Only the ten
     grammar tools link syntax.css, so the cost lands where the feature is. Each of
     those pages nets ~+1.15k (the shared sheet, less the ~450B copy it deleted).
     roadmap also gained `story:` and a corrected `headline:` gloss. --- */
  /* 611k -> 622k (2026-08-04 interaction reliability): menu moves now use
     the same FLIP path as drags and the pointer-scoped post-drag guard makes
     cancellation safe. Actual 616.1k; preserve ~6k headroom. */
  /* 636k -> 641k (unset-edit fix batch): assets/edit-in-place.js grows an
     opens-row fallback (missing inline target ⇒ same interaction anchored at
     the card-menu trigger, never a silent no-op) plus the opts.kind/opts.raw
     override threaded through open() — shared bytes every EIP-using page
     pays once. Actual 636.1k; preserve ~5k headroom. */
  /* 705k -> 716k (2026-08-10, E9 honest counts): condCount() +
     the F/M split label (board/focus/grid/register), register per-horizon group headers, and the
     roadmapMetrics min/max "in play" range enumeration (parse.js) + its memo. Actual 710.8k,
     ~5.2k headroom. */
  /* 716k -> 723k (2026-08-10, E1 board outcome zones): render-board.js's card-mode
     column ladder gains group-aware capFit heights (zone header bundled into its
     group's first card) plus the wash/label paint, and cond-parts.js gains
     splitColumnZones — roadmap-only, both boards (deck card mode + live).
     Actual 717.5k, ~5.5k headroom. */
  /* 736k -> 751k (2026-08-12, planning-family Gate 1): the reject-by-default
     Roadmap -> Paths builder preserves conditional work only when the fresh
     starter can be truthful, plus its compact health/action surface. The
     22.3k Paths parser remains test-only: target-parser round trips prove the
     contract without making every Roadmap visit load it. Actual 743.2k; keep
     ~7.8k headroom.
     751k -> 765k (2026-08-12, Gate 2 projection basis): the export-wide
     `basis:` datum, its atomic parser and the readable conditional Markdown /
     Focus treatment are first-load Roadmap semantics. Why also pays the shared
     renderer/parser through its Roadmap delegation, but remains under its own
     budget. Actual 758.4k; this restores ~6.6k headroom rather than masking a
     known shipped feature behind a permanently red gate.
     765k -> 800k (2026-08-14 view-system): the exhaustive deck page planner,
     dense-Board navigation and accessible slide-set preflight stay eager so
     exports, URL-local view state and offline use share one factual model.
     Actual 788.0k; 12k headroom covers the complete artefact contract.
     800k -> 808k (2026-08-14 remediation): bounded source-item continuation
     pages keep arbitrarily long titles and notes exhaustive at the existing
     type floor, rather than hiding text or adding a second export model.
     Actual 802.8k; retain ~5.2k meaningful headroom.
     808k -> 822k (2026-08-14 focused item review): source-safe selection,
     a textual receipt and keyboard restoration remain eager so the review
     surface cannot diverge from the URL-owned artefact. Actual 816.5k;
     retain ~5.5k meaningful headroom.
     830k -> 850k (2026-08-20 visual system): first-class live phone
     renderers for Board, Focus and Register, plus the exhaustive presentation
     reflow and geometry-aware continuation planner, replace Grid-only mobile
     and obsolete export fallbacks. They stay eager so live editing and Copy
     PNG share the same source-local model. Actual 843.9k; retain ~6.1k
     headroom. */
  'roadmap/index.html': 925_600 /* +6.0k 2026-12-08 Spotlight on a phone groups conditional work under a label: the group layout, its rules and 44px label target in chapter-layout.js and chapter-svg.js, the rule's draw in roadmap/zone-motion.js, the focus return by position (actual over by 5175) */ /* +6.0k 2026-12-07 refine round: Fit with the source rail open lays Spotlight and Register out for the pane, the rail state in links (railHash), plus the shared link-safety and copy-feedback code, the long-quote clipper for warnings (assets/input-clip.js, warning-list.js) (actual over by 4106) */ /* +7.0k 2026-12-06 polish round: Fit lays the time grid out for the pane (lane names across the top, the column note), renames in snapshot compare, tags read before the note, Register column minimums, focus kept across a re-render, less the retired roadmap/layout.js (actual over by 5404) */ /* +20.0k 2026-12-06 tracker round: tracker keys, owners and the links: base; needs by key; group: owner; the generated axis with undated columns (parseHorizonSpec); rename carrying needs; the Owner and Key menu rows and the owner and key line in every view and export (actual over by 18150; the editors themselves stay in the lazy chunk) */ /* +2k 2026-12-05 copy syntax for an assistant: the File-menu item, its on-open loader and handler (~0.6k at first paint; the copier and brief builder are lazy). Actual 1,089.2k against a 1,089.1k ceiling before; ~1.9k headroom. */,
  /* 2026-08-09 adversarial-review fix batch (F1-F8): activeCount
     routing for WIP counts, previewableBet's TEXT-WORLD bets contract (+ ctx.textBets threading in
     app.js/render*.js), the setWhatIf/restoreWhatIfFocus keyboard-focus-survives-repaint fix, the
     DECK-only always-show-tag path (board narrowest ramp + focus rail suffix) — actual 703.1k,
     ~1.9k headroom. */
  /* 2026-08-09 review-fix batch: parse.js gains the resolution-
     beats-bare same-line rule, the cross-line duplicate sweep, direct-unless aftermath tracking,
     cycle-member exclusion from the fork tier, the two structural warnings moved into deriveWorld
     (world-state gated), the [done]-under-moot warning, near-miss/multi-word tolerances, and the
     moot-before-assumed effectiveOf precedence — actual 697.9k, ~2.1k headroom. */
  /* 2026-08-09 conditional roadmap A4: what-if preview — the
     whatIf state/prune/cycle/chip/cross-fade wiring in app.js, the whatifHitRect/previewableBet
     helpers in cond-parts.js, and the sibling-rect emission in render.js/render-board.js/
     render-register.js/render-focus.js (all roadmap-only — the opacity cross-fade stayed local
     to app.js rather than growing the shared assets/motion.js, so no other page pays for it);
     actual 683.6k, ~1.4k headroom. */   /* 2026-08-09 A5: resolveBet/setCondition/clearCondition
     + the addStatus/status/setLane/setSpan hardening in edit-targets.js, plus the Resolve…/
     Condition…/What-if menu rows + onCommit arms in app.js; actual 694.6k, ~3.4k headroom. */
  /* 2026-08-09 conditional roadmap A3: render states for cond/
     dropped/bet items across chart+board+register+focus+deck (a new cond-parts.js module, plus
     capsule/opacity/flag-suppression wiring in every renderer); actual 671.3k, ~5k headroom.
     Was 666_000 (A2: the verdict ladder gains the aftermath/fork tiers (+ the applyWorld diff
     each fork candidate runs) and the authored `verdict:` key's EIP wiring (verdict-edit.js +
     a second attachEditInPlace root); actual 661.0k, ~5k headroom, same convention as the folds
     below. Was 656_000 (A1: parse.js gains bet/cond tokens + the applyWorld cascade engine;
     actual 650.6k, ~5.4k headroom). */
     /* 2026-08-04 fold: density + interaction branches both land real bytes; merged actual 630.8k, ~5k headroom */   /* 599k->601k 2026-08-02 review: 436B headroom was the thin trap again; actual 598.6k, set with ~2.4k. 598k->599k 2026-08-02 review: deck storyLine + editor story/focus keys; 574k->576k 2026-07-30 Swiss 6a: uppercase add-ghost voice (+755B real) */
  /* Why keeps the same shared editor/workspace contract as the other DSL tools:
     createEditorCore.undo() via the vendored history keymap + mountTouchUndo.
     Its visual projections are now purpose-built Causal Field and Delivery Lens
     modules, not a borrowed time-plan renderer. */
  /* why 511k -> 515k (2026-07-31, the standfirst): /why inherits the shared
     workspace presentation chrome (~2.4k of
     font stacks, clip1/wrapN and standfirst). Stated plainly: /why has no
     `headline:` key, so the block is inert there — it pays for a delegated
     renderer's feature it cannot use. The alternative was worse in both
     directions: leaving standfirst in deck-parts.js dragged that whole 9.2k deck
     toolkit into /why instead (measured: 520.7k, +9.7k), and duplicating
     clip1/wrapN into a why-local copy breaks the no-duplication rule for a
     helper three renderers already share. text-parts.js is the minimum subset
     render.js needs. Raised again to 517k the same day when `story:` added
     storyLine() to the same module — /why inherits that too, and cannot use it
     either (no snapshot compare, no `story:` key). Actual ~515.6k, ~1.4k. */
  /* 530k -> 539k (2026-08-04 interaction reliability): Why now consumes the
     exact post-render add locator, which prevents the reported DSL-focus jump
     and supplies Escape/undo-safe creation. Actual 533.3k; retain ~5.7k. */
  /* 678k -> 686k (2026-08-10, E9 honest counts): why pays render.js's
     grid condLabel + parse.js's condCount/roadmapMetrics range growth too (same delegation as
     below). Actual 680.3k, ~5.7k headroom. */
  /* 686k -> 693k (2026-08-10, E1 board outcome zones): why pays cond-parts.js's
     splitColumnZones growth too — render.js imports the whole module even though
     the chart doesn't paint zones. Actual 687.0k, ~6.0k headroom. */
  /* 700k -> 716k (2026-08-12): Why retains shared workspace accessibility and
     source-edit infrastructure rather than creating a second interaction model. */
  /* Shared workspace’s joined rail/stage edge replaces the old gutter for every
     DSL surface, including Why. Actual 716110 bytes; retain a small 90-byte
     allowance rather than making this common visual correction an untracked overage. */
  /* 716.2k -> 730k (2026-08-15 Mapping family): Why now shares the lightweight
     review-margin stylesheet with Map and Wardley, keeping its causal artefact
     readable in review without adding a runtime dependency. Actual 722.6k.
     730k -> 750k (2026-08-21 Causal Field): Why replaces borrowed plan rendering
     with native discovery/readiness projections, including independent phone and
     complete-or-refuse presentation paths. They remain eager for offline parity. */
  'why/index.html': 750_000,
     /* 519k->521k 2026-08-02 review: 637B headroom, thin trap; actual 518.4k, ~2.6k */   /* 490k->492k 2026-07-30 Swiss 6a: square-ghost voice rides roadmap's delegated painter */   /* 2026-08-04 fold wave 2: popover-focus.js roving-focus + role=menu, editor-common's isolate-tagged insertLinesAfter; actual 630.5k, ~5.5k headroom */
  /* raised 470k -> 478k (2026-07-17, B4 the priced-insistence walk's mobile
     treatment): tree/style.css gained the coarse-pointer sticky-bottom
     explore bar (spec I6 — position:fixed + safe-area padding + the 44px
     track/close sizing) and the touch-action:manipulation rule (spec C3).
     Genuinely new CSS, not creep — tree's own budget was already the
     tightest of the DSL pages (no headroom left after Stage 0's shared
     editor/workspace growth). Actual load ~470.9k, set with ~7.1k headroom,
     in line with the other DSL pages. */
  /* 506k -> 515k (2026-08-04 interaction reliability): Tree consumes the
     exact post-render add locator for inline default creation (the other
     reported DSL-focus path). Actual 508.8k; retain ~6k headroom. */
  /* 536k -> 541k (unset-edit fix batch): edit-in-place.js's shared opens-row
     fallback (above) plus tree's own cardmenu-chance gating (hasIncomingProb,
     a functional cardMenu `field`) and the prob/value set-when-unset
     rewrites in edit-targets.js. Actual 536.2k; preserve ~5k headroom. */
  /* 541k -> 553k (2026-08-12, Decision comparison Copy PNG): comparison.js
     projects every root option's paired evidence, chance provenance and nearest
     flip range status; render-density.js replaces the selected policy-path slide
     with the complete/explicitly-partial fixed-canvas comparison. Copy PNG must
     resolve during its originating click, so this is honest first-load code, not
     a payload that can be deferred. Actual 547.1k; preserve ~5.9k headroom. */
  /* The same shared joined rail/stage edge reaches Tree. Roadmap's named DSL
     return path is an optional workspace label, so Tree pays only the tiny
     shared parameter. Actual 554669 bytes; retain 331 bytes of headroom. */
  'tree/index.html': 691_000 /* -56.0k 2026-12-11 chart stage: the page left the chapter font loader, so the DM Sans allowance now applies to it; the budget drops by the allowance and the limit is unchanged. +9.0k 2026-12-07 refine round: the head-to-head limit past 20 options and its note, powers of ten for huge payoffs (assets/big-number.js), title clamp (assets/clip-lines.js), duplicate and tab warnings, the not-read rule for prose, plus the shared link-safety and copy-feedback code, the long-quote clipper for warnings (assets/input-clip.js, warning-list.js) (actual over by 7142) */ /* +1.5k 2026-12-06 tracker round: shared code only (the untouched-example guard in assets/mobile.js, keepOpen menu rows in assets/edit-in-place.js; actual over by 33) */ /* +21.6k 2026-11-13 off-thread evaluation: the sequencer, the pending/final signal, the evaluation wire and its kept-result carry in the page's first paint (actual over by 20091, +1.5k headroom) */ /* 706_400 before: +98.4k 2026-11-13 export fixes: print, face loading and the Copy slide row on the shared export modules (actual over by 96814) */ /* +10.5k 2026-11-13 feel pass 2: the evaluation memo, slider commit scheduler, pinned slider bar, undo-aware slider, landing fold and focus-by-identity (actual over by 8.7k). +3.5k 2026-11-13 feel pass: shared workspace, menu, focus and motion code (merged with the engine-audit raise) */,   /* 578.4k -> 581.2k (2026-11-13 speed pass: the inlined generator and bulk normal fill; actual 815.2k, ~1.5k headroom). */   /* 574.4k -> 578.4k (2026-11-13 exact expected values: rangeMean, leaf quantiles, quickselect and the shared P10/P90 step; actual 812.4k, ~1.5k headroom). */   /* 568k -> 574.4k (2026-11-13 engine-audit fixes: percent, en-dash and minus readers, the digit-colon label rule, the wide-range and above-top warnings, every-boundary flips, effective-probability overrides, the sibling-rewriting slider commit, the near-tie verdict and honest shares; real feature bytes, +4.8k over the old ceiling: actual 808.3k, ~1.5k headroom). */   /* 557k -> 568k (2026-08-20 P1): reader-state workspace code is eager by design; actual 561.2k retains ~6.8k. */   /* 555k->557k 2026-08-15 start-your-own: tree/starter.js plus the shared on-ramp chip (exampleChips + .chip.start). Actual 556.0k. */   /* 491k->497k 2026-08-02 verdict-eip: verdict-edit.js + EIP menu/placeholder + svgVerdict targets (real feature bytes) */   /* 2026-08-04 fold wave 2: popover-focus.js roving-focus + role=menu, editor-common's isolate-tagged insertLinesAfter; actual 531.1k, ~5k headroom. 553k->554k 2026-08-14: Roadmap’s shared workspace guard keeps an active editor visible before reclaiming artefact space; Tree shares the tiny module. Actual 553.4k. */
  /* 497k -> 507k (2026-08-04 interaction reliability): Map's reachable-menu
     derivation and scoped drag click guard prevent dead field actions and
     stale suppression. Actual 500.8k; retain ~6k headroom. */
  /* 538k -> 550k (2026-08-15 Mapping family): Map now includes the shared
     review-margin treatment for source-owned spatial inspection. Actual 542.8k. */
  'map/index.html': 589_400 /* +8.0k 2026-12-07 refine round: the phone layout drawn at the pane's width, title clamp (assets/clip-lines.js), duplicate warning, the rail state in links, plus the shared link-safety and copy-feedback code, the long-quote clipper for warnings (assets/input-clip.js, warning-list.js) (actual over by 6436) */ /* +2.5k 2026-12-06 tracker round: the not-read measure for pasted prose (map/unread.js) plus the shared mobile.js and edit-in-place.js changes (actual over by 850) */ /* +3.5k 2026-11-13 feel pass: shared workspace, edit-in-place, disclosure, export-flash and CSS code (actual over by 1833) */ /* current-state model-link copy + fallback; actual 558.9k */,
  /* raised 470k → 476k (2026-07-17, Camp A phone width), consciously: the shared
     workspace.css gained the "16px prose / 10px surface" phone edge block (~1k) —
     every workspace page pays it; gauge was simply the page nearest its ceiling
     and tipped 682B over. Actual now ~470.7k, ~5.3k headroom — in line with the
     other DSL pages. */
  /* gauge 494k -> 496k (2026-07-31, `verdict:`). gauge carries FOUR verdict
     mirrors — the SVG band, the facilitator console headline, the composer's
     on-screen headline, and markdownSummary (itself wired to three copy buttons)
     — and review caught two of them bypassing the key, so app.js and engine.js
     both had to route through resolveVerdict. ~400B of imports and call sites on
     a page that had 103B of headroom. Actual ~494.4k, ~1.6k headroom. */
  /* 515k -> 533k (2026-08-04 interaction reliability): Gauge now carries
     participant draft recovery/race safety plus precise default-add targeting.
     Actual 526.6k; retain ~6k headroom. */
  /* Timeline also carries the shared exact post-render add locator: 505k ->
     516k (2026-08-04), actual 509.2k with ~6k remaining. */
  /* gauge 540k -> 546k (unset-edit fix batch): edit-in-place.js's shared
     opens-row fallback lands on every EIP page, gauge included. Actual
     540.4k; preserve ~5.6k headroom. */
  /* 560k -> 562k (2026-08-13 semantic-quality foundation): Timeline's target
     handoff now retains bounded source-local return context and no-writeback
     semantics. Actual 560.7k; this preserves that navigation correctness with
     enough headroom for small shared-module changes.
     562k -> 563k (2026-08-14 Roadmap remediation): the shared workspace Source
     control now remains named and truthful when leaving focused-artefact mode.
     Timeline imports that same workspace module; actual 562.0k, retain a real
     ~1k guardrail rather than stripping the accessibility fix. */
  /* gauge 561k -> 570k (2026-08-15 workshop review): the revealed-room surface
     now keeps a screen-reader reading receipt, a compact discussion queue, an
     explicit author route, and focus-safe session feedback. They share the live
     SVG statistics rather than creating a second model; actual 565.6k leaves a
     4.4k guardrail. */
  'gauge/index.html': 660_000 /* +8.0k 2026-12-07 refine round: title clamp (assets/clip-lines.js), duplicate warning, the export status line, plus the shared link-safety and copy-feedback code, the long-quote clipper for warnings (assets/input-clip.js, warning-list.js) (actual over by 6389) */ /* +2.5k 2026-12-06 tracker round: the phone warnings block carries the not-read pointer, the participant page re-checks after the reveal, plus the shared mobile.js and edit-in-place.js changes (actual over by 702) */ /* +3.5k 2026-11-13 feel pass: shared workspace, edit-in-place, disclosure, export-flash and CSS code (actual over by 1957) */ /* separate author/participant surfaces and phone labels; actual 581k */, 'timeline/index.html': 781_200 /* +13.0k 2026-12-07 refine round: far-date and duplicate warnings with an axis thinned to fit, the Deadlines list ranked as the verdict is, the rail state in links, plus the shared link-safety and copy-feedback code, the long-quote clipper for warnings (assets/input-clip.js, warning-list.js) (actual over by 11139) */ /* +20.0k 2026-12-06 polish round: [before:] deadlines: parseBefore and the backward placement in derive.js, timeline/deadline.js wording, the due and start-by marks, the Deadlines list, links drawn under halos, the Register lines; the Due before panel itself is lazy (actual over by 18283) */ /* +40.5k 2026-12-06 tracker round: [after:] links and [takes:] durations. The day-grid derivation engine (timeline/derive.js, 15.4k), its parsing, the merge-risk rules that read dependencies, drawing, inspecting, editing and exporting derived milestones, and rename carrying [after:] (actual over by 38645; the Comes after checklist is lazy and capped below) */ /* +4.0k 2026-11-13 feel pass: shared workspace, edit-in-place, disclosure, export-flash and CSS code (actual over by 2172) */ /* 691k -> 692.5k (2026-11-13, control alignment F42: the 44px control block; actual 926,974 against 926,500, +1,500) */ /* 668k -> 677k (2026-11-13, engine correctness; +1,000 for the date-relative Start your own and the lane fold, actual 912,069 against 911,500): the lane model (double-precision normal, log-survival conditional), one date/duration printer, clock and the new verdict, Compare and Markdown rules; page load actual 910,910 bytes against the old limit of 903,500; the new limit is 911,500, +8,000. */ /* 665k -> 668k (2026-11-12, export round 4): print paper behind the "(continued)" strip and the stop-short slice end, both in assets/print-artefact.js, which Timeline loads. Page load actual 900,934 bytes against the old limit of 900,500; the new limit is 903,500, +3,000 */,   /* Timeline Observatory adds the local font registry, measured four-view renderer and complete PNG decks (~646k). */ /* P1 shared workspace/export seams: actual Gauge 572.5k, Timeline 569.6k; each regains ~6k headroom. */   /* 564k->566k 2026-08-15 start-your-own: timeline/starter.js plus the shared on-ramp chip. Actual 564.3k. */   /* Mapping's precache addition updates the shared worker carried by every tools-origin page; Timeline actual 563.1k. */
  /* 482k -> 494k (2026-08-04 interaction reliability): Wardley's pre-entry
     add returns focus to the fresh semantic component and its pointer-scoped
     guard prevents stale post-drag clicks. Actual 487.6k; retain ~6k. */
  /* wardley 512k -> 518k (unset-edit fix batch): edit-in-place.js's shared
     opens-row fallback lands on every EIP page, wardley included. Actual
     512.5k; preserve ~5.5k headroom. */
  /* 518k -> 530k (2026-08-15 Mapping family): Wardley's review margin adds
     source-owned inspection while retaining the native strategic landscape. Actual 523.4k. */
  /* 530k -> 538k (2026-08-28): comparison identity refusal and clean export
     composition are eager reader truth, shared by snapshots and exports.
     Actual 533.0k; retain a normal ~5k guardrail. */
  'wardley/index.html': 567_300 /* +7.0k 2026-12-07 refine round: the not-read rule for prose, long quotes clipped in the field, the rail state in links, plus the shared link-safety and copy-feedback code, the long-quote clipper for warnings (assets/input-clip.js, warning-list.js) (actual over by 5066) */ /* +1.5k 2026-12-06 tracker round: shared code only (Needs checklist stays open through keepOpen rows in assets/edit-in-place.js, the mobile.js guard; actual over by 8) */ /* +3.5k 2026-11-13 feel pass: shared workspace, edit-in-place, disclosure, export-flash and CSS code (actual over by 1773) */,
  /* raised 480k → 486k (2026-07-16, mobile-input bets stage), consciously: the
     phone structure surface is real feature bytes across three modules —
     edit-targets.js grew the four parse-verified structure rewrites (~2.8k),
     render.js the edit-gated rename targets + ＋ capsules (~1.6k), app.js the
     betMenu/adds wiring (~1.9k). Tipped 182B over; actual now ~480.2k, ~5.8k
     headroom — in line with the other DSL pages. */
  /* 506k -> 516k (2026-08-04 interaction reliability): Bets' shareable view
     state and exact pre-entry/default add targeting are first-load behavior.
     Actual 509.8k; retain ~6k headroom. */
  /* 541k -> 570k (2026-08-12 shared-outcome stress): Bets now carries a paired
     independent/shared-outcome portfolio reading across Board, Quadrant, PNG
     and Markdown, plus fail-closed invalid-row handling and occurrence-safe
     snapshot protection. This is first-load decision truth, not optional
     chrome. Actual 563.3k; retain ~6.7k headroom. */
  /* 580k -> 582k (2026-08-28): strict source integrity and complete
     comparison markdown are eager export behavior. Actual 580.9k. */
  'bets/index.html': 716_100 /* -56.0k 2026-12-11 chart stage: the page left the chapter font loader, so the DM Sans allowance now applies to it; the budget drops by the allowance and the limit is unchanged. +8.0k 2026-12-07 refine round: duplicate and tab warnings with merged groups, powers of ten for huge figures (assets/big-number.js), plus the shared link-safety and copy-feedback code, the long-quote clipper for warnings (assets/input-clip.js, warning-list.js) (actual over by 6300) */ /* +2.5k 2026-12-06 tracker round: the not-read measure for pasted prose (bets/unread.js) plus the shared mobile.js and edit-in-place.js changes (actual over by 791) */ /* +1.9k 2026-11-13 per-figure pending markup (data-mc) and the ellipsis rows in the Board and Quadrant renderers (actual over by 378, +1.5k headroom) */ /* 753_200 before: +18.7k 2026-11-13 off-thread simulation: the sequencer, the pending/final signal and the carried last result in the page's first paint (actual over by 17161, +1.5k headroom) */ /* 734_500 before: +2.6k 2026-11-13 export fixes: print, face loading and the Copy slide row on the shared export modules (actual over by 1038) */ /* +2.8k 2026-11-13 export fixes: print, face loading and the Copy slide row on the shared export modules (actual over by 1213) */ /* +107.7k 2026-11-13 export fixes: print, face loading and the Copy slide row on the shared export modules (actual over by 106115) */ /* +7.0k 2026-11-13 feel pass: shared workspace, edit-in-place, disclosure, export-flash and CSS code (actual over by 5464) */ /* +3k 2026-11-13 feel pass: shared workspace, menu, focus and motion code (merged with the engine-audit raise) */,   /* 590k -> 600k 2026-11-13 runs x10 and print steps: the allocation-free draw loop, rank-index quantiles, split by partition, the stepped printer. Actual 833.9k against a 825.5k ceiling before; ~1.6k headroom. */ /* 585k -> 590k 2026-11-13 engine audit fixes: one number reader and authored text in parse.js, the shared printer (format.js), the split median, counted loss chance and the named snapshot headline. Actual 823.8k against a 820.5k ceiling before; ~1.6k headroom. */ /* 570k -> 580k (2026-08-20 P1): shared reader/export seams put the eager graph at 572.3k; retain ~7.7k. */   /* 499k->497k 2026-08-02 review re-tighten: poster/bare dead code gone — budgets back to actual+~3k so the tripwire trips; actual 494.3k */   /* 486k -> 489k (2026-07-30, Swiss 6a): motion.js liveness-DEADLINE fix + docs ride every mounted-motion page; ~2.7k real headroom */   /* 2026-08-04 fold wave 2: kill-add undo() rollback + popover-focus.js roving-focus; actual 536.0k, ~5k headroom */
  /* Swiss 6c (2026-07-30) gave the energy origin the tools origin's 6b anatomy
     plus its own chrome, so every page here grew the same real bytes: the shared
     assets/energy.css (the ember token block, hoisted out of five per-tool
     copies, + the masthead/series-nav/family-strip/footer, ~3.4k), the shared
     assets/verdict.js (~4k, new to this origin's module graph) and the masthead/
     nav/family/footer markup (~2k a page). Only two budgets actually tripped;
     the rest had headroom and stay put. cycles 470k -> 472k (actual ~466.8k,
     ~5.2k headroom) — it was the tightest energy page before this. */
  /* Risk 462k -> 472k (2026-08-04): exact default-add target and Escape/
     two-step undo safety are first-load behavior. Actual 466.1k; keep ~6k. */
  'energy/index.html': 40_000, 'energy/risk/index.html': 548_300 /* +12.0k 2026-12-07 refine round: a refused model keeps the last good one on screen with exports off, number forms refused by name (assets/energy-number-form.js), long titles fitted (assets/energy-title-fit.js), plus the shared link-safety and copy-feedback code (actual over by 10053) */ /* +2.5k 2026-12-06 polish round: the P5 and P95 sentence on the canvas and in the export, the phone verdict measure, KEYS exported for the editor test, plus mobile.js (actual over by 695) */ /* +4.0k 2026-12-06 tracker round: unread-parameter warnings (wrong unit, unknown word), the under-5% binding sentence, plus shared code (actual over by 2223) */ /* +4.0k 2026-11-13 feel pass: shared workspace, edit-in-place, disclosure, export-flash and CSS code (actual over by 2203) */,   /* 498k -> 500k (2026-11-12 engine audit): the AS241 inverse-normal grid and the parse warnings add ~0.4k; the page was 368 bytes over, retains ~1.6k. */   /* 486k -> 498k (2026-08-20 P1): the reader-state workspace path is eager; actual 490.2k retains ~7.8k. */   /* unset-edit fix batch (2026-08-04, see the PAGES-map note above): actual 481k, ~5k headroom */   /* 2026-08-04 fold: merged actual 474.1k, ~6k headroom */   /* 449k->453k 2026-08-02 verdict-eip bytes */
  /* Cycles 486k -> 501k (2026-08-04): worker-revision stale-edit protection,
     exact default-add focus and the narrow editable discount field. Actual
     494.2k; retain ~6.8k. */
  'energy/cycles/index.html': 598_800 /* +13.5k 2026-12-07 refine round: a refused model keeps the last good one on screen with exports off, number forms refused by name (assets/energy-number-form.js), long titles fitted (assets/energy-title-fit.js), the horizon cap, plus the shared link-safety and copy-feedback code (actual over by 11917) */ /* +10.0k 2026-12-06 polish round: the asset-life label placer (energy/cycles/labels.js) and assets/label-geometry.js, the price axis inside its card, the rate-plus-warranty pill edit, unit atoms in the editor, plus mobile.js (actual over by 8240) */ /* +8.0k 2026-12-06 tracker round: per-key unit warnings, the warranty: key and the cycles-per-day pair with its Read as receipt, label placement, grouped pills, plus shared code (actual over by 6310) */ /* +4.0k 2026-11-13 feel pass: shared workspace, edit-in-place, disclosure, export-flash and CSS code (actual over by 2238) */,   /* 529k -> 532.5k (2026-11-12, CYC-7 revised): the shared quantile-grid module (AS241) and the price/rough formatters; was 2.9k over, retains ~0.6k. */   /* 526k -> 529k (2026-11-12 engine audit): unit-aware parse + refused-input handling + model-error path, year-1 copy; the page was 2.1k over, retains ~0.9k. */   /* 514k -> 526k (2026-08-20 P1): the reader-first workspace is first-load code; actual 518.2k retains ~7.8k. */   /* unset-edit fix batch (2026-08-04, see the PAGES-map note above): actual 509k, ~5k headroom */   /* 2026-08-04 fold: merged actual 502.2k, ~6k headroom */   /* 472k->477k 2026-08-02 verdict-eip bytes */   /* risk 470k->449k 2026-08-02 review re-tighten: poster/bare dead code gone — budgets back to actual+~3k so the tripwire trips; actual 445.5k */
  'energy/frequency/index.html': 144_100 /* +5.5k 2026-12-07 refine round: an untouched page writes nothing to the URL and an unreadable link says so (assets/hash-boot.js), number forms refused by name, plus the shared copy-feedback code (actual over by 3714) */ /* +5.0k 2026-12-06 tracker round: the label placer (energy/frequency/labels.js) and the named limit line (actual over by 3402) */ /* +2.5k 2026-11-13 feel pass: shared workspace, edit-in-place, disclosure, export-flash and CSS code (actual over by 752) */,   /* 121k -> 121.5k (2026-11-12 engine audit): one shared Hz formatter and the inertia wording; 24 bytes over, retains ~0.5k. */ 'energy/merit-order/index.html': 189_800 /* +5.0k 2026-12-07 refine round: an untouched page writes nothing to the URL and an unreadable link says so (assets/hash-boot.js), crafted keys refused, number forms refused by name, plus the shared copy-feedback code (actual over by 3408) */ /* +2.0k 2026-12-06 polish round: the marginal badge kept clear of the demand line: assets/label-geometry.js now loads here (actual over by 245) */ /* +3.0k 2026-11-13 feel pass: shared workspace, edit-in-place, disclosure, export-flash and CSS code (actual over by 1195) */,   /* 173k -> 175k (2026-11-13 import assumption): the import sentence, its edited variant and the metrics item add ~0.65k; retains ~1.5k. */   /* P1: Frequency’s semantic scene/canvas graph is 111.4k; Merit Order’s shared seams are 158.1k. Keep 4.9–6.6k rather than hairline budget traps. */   /* 156.2k->157.5k 2026-08-15 start-your-own: merit-order carries no starter, it just pays for the shared chip bytes; its own 138-byte tripwire (below) left no room for them. Actual 156.8k. */   /* 470k->97k/145k 2026-08-02 review: both wore the big-CodeMirror-page tier while actually loading 93k/139k — a page could triple before the tripwire noticed. No editor on either; set actual+~4%. 2026-08-14: shared workspace seam refinement adds 486 bytes to every consumer; retain a 138-byte tripwire. */
  /* raised 100k -> 106k (a11y batch, 2026-07): the shared renderStack() module
     it pulls in grew real bytes (tabindex/role/aria-label on every data-plant
     block) and app.js gained a small popover focus-trap import + keydown
     handler — an honest feature cost, not creep; actual load ~102.2k. */
  /* Raised 120k → 126k (2026-07-14), consciously. intraday is the heaviest page — it
     carries BOTH the merit-order renderer and the shared motion layer — so it's the
     one that trips first when a shared module grows. Two deliberate growths pushed it
     580B over: assets/motion.js 9.1k → 11.6k (the reveal gate rewrite, which fixed six
     tools shipping blank), and the shared component-CSS/exampleChips extraction. Both
     bought correctness or de-duplication, neither is fat to trim. Headroom now ~5.4k;
     next tightest page is flow at 3.4k, so this is intraday-specific, not suite bloat. */
  /* Raised 126k → 127k (2026-07-17, phone width reclamation), consciously: the
     ~330B "16px prose / full-bleed card" phone edge block in style.css tipped it
     285B over. Every card-band page pays the same ~330B; intraday trips first
     because it was already the heaviest. Actual ~126.3k, headroom ~0.7k. */
  /* Raised 127k → 128k (2026-07-17, desktop width pass), consciously: two honest
     growths landed together — the Route B true-measured-width render (app.js resize
     plumbing + comments, ~0.5k) and the merged tokens.css color-scheme Safari
     dark-flash fix (~0.5k, paid by every page, intraday trips first as the heaviest).
     301B over. Neither is fat to trim. Actual ~127.3k, headroom ~0.7k. */
  /* Raised 128k → 130k (2026-07-30, Swiss Phase 1), consciously: the shared control
     re-skin (controls.css Swiss buttons/chips + page.css micro utilities + tokens
     --brand/--brand-text/--data, ~0.5k paid by every page) — intraday trips first
     as ever. 528B over. Actual ~128.5k, headroom ~1.5k. */
  /* Raised 133k → 135k (2026-07-30, Swiss 6c), consciously: the shared
     .segmented control landed in controls.css (~1.3k, paid by every page) and
     REPLACED eight local copies, so the suite net-shrank — intraday just has no
     local copy to give back, and as ever it's the page that trips first.
     1,026B over. Actual ~134.0k, headroom ~1.0k. */
  /* Raised 135k -> 152k (2026-07-30, Swiss 6c), consciously: the energy origin's
     share of the 6c growth described above (energy.css + verdict.js + the chrome
     markup) is ~12k on every page here, and intraday had ~1.0k headroom, so it
     tripped by 11.3k. None of it is intraday-specific and none is fat to trim —
     energy.css replaced five per-tool token blocks and verdict.js replaced this
     page's hand-rolled verdict paragraph. Actual ~146.3k, ~5.7k headroom, which
     puts it back in line with the other pages instead of on the edge. */
  /* 156k -> 163k (2026-08-04 interaction reliability): stable callout-focus
     restoration, one owned playback loop, reduced-motion settle and viewport
     clamping are first-load interaction safety. Actual 156.9k; keep ~6k. */
  'energy/intraday/index.html': 207_700 /* +4.5k 2026-12-07 refine round: an untouched page writes nothing to the URL and an unreadable link says so (assets/hash-boot.js), number forms refused by name, plus the shared copy-feedback code (actual over by 2773) */ /* +2.0k 2026-12-06 polish round: the marginal badge kept clear of the demand line: assets/label-geometry.js now loads here (actual over by 122) */,  /* 187k -> 191k (2026-11-13 summer-weekday default): the legacy-link defaults and v2 codec, dayLabel, the longer about copy and the one-cycle words add ~1.9k; retains ~2k. */  /* 180k -> 180.5k (2026-11-13: the dispatch boundary tolerance, ~0.3k, in the shared merit-order engine). 178k -> 180k (2026-11-13 engine audit): the part-slice re-entry pass, trough/peak clamp, hash validation and merit-order verdict/rent helpers added ~1.8k to this page's load; not trimmed — it is readable code and copy. 166k -> 178k (2026-08-20 P1): the composite export renderer is eager for reliable actions. */
  /* 817k -> 878k (2026-08-13 integration): Paths deliberately carries both
     the all-outcomes Brief / Question lens / Conditions renderers and the
     fail-closed exact-world Roadmap projection. These share the evaluator and
     must stay eager for offline export parity. Actual 869.6k; retain ~8k. */
  /* 878k -> 881k (2026-08-13 semantic-quality foundation): return-safe
     Roadmap handoff metadata and selected-decision receipt behaviour are live
     across the contingency lenses; keeping them eager preserves keyboard,
     export and offline parity. Actual 878.7k; retain ~2.3k. */
  /* 881k -> 925k (2026-08-13 Learning Agenda dossier): the approved sixth
     eager Paths lens adds a full, evaluator-backed decision dossier alongside
     a parallel roster and all-state static export. Its exact authored learning
     contract and yes/no effects must remain offline and export-ready rather
     than being a smaller, second model. The scoped decision-receipt export
     keeps this same complete semantics instead of generating a second model.
     Actual ~917.8k; retain ~7.2k headroom. */
  /* 925k -> 980k (2026-08-13 Learning Close-out): the selected-decision
     receipt reuses the existing evaluator and four-view Paths surface, but adds
     an authored, append-only close-out projection, scoped semantic export and
     undoable source edits. They deliberately stay eager: a Close-out opened
     from any Paths view must preserve the same URL-local state offline. Actual
     971.7k; 8.3k headroom avoids disguising this complete semantic layer as a
     lazy second model. */
  /* 980k -> 990k (2026-08-14 Decision Margin): the review-first Paths surface
     adds a source-line provenance/action contract, URL-neutral reader folding,
     and stable Tree return handling. These stay eager with the existing
     CodeMirror/evaluator graph so author handoff works offline without a
     second, lossy review model. Actual 981.1k; ~8.9k headroom. */
  'paths/index.html': 1_058_200 /* -56.0k 2026-12-11 chart stage: the page left the chapter font loader, so the DM Sans allowance now applies to it; the budget drops by the allowance and the limit is unchanged. +8.5k 2026-12-07 refine round: the not-read measure for pasted prose (paths/unread.js), the example of another day, tab and duplicate warnings, plus the shared link-safety and copy-feedback code, the long-quote clipper for warnings (assets/input-clip.js, warning-list.js) (actual over by 6745) */ /* +1.5k 2026-12-06 tracker round: shared code only (mobile.js guard, edit-in-place.js keepOpen rows; actual over by 50) */ /* +1.8k 2026-11-13 the fitted Brief (briefFit, columns scaled to the width beside the margin) */ /* +1.6k 2026-11-13 export fixes: print, face loading and the Copy slide row on the shared export modules (actual over by 42) */ /* +1.9k 2026-11-13 export fixes: print, face loading and the Copy slide row on the shared export modules (actual over by 309) */ /* +75.3k 2026-11-13 export fixes: print, face loading and the Copy slide row on the shared export modules (actual over by 73736) */,
  /* New Instrument 17 (2026-08-13): Proxy Hunt is a standalone parser →
     projection → SVG surface. The full graph includes CodeMirror, renderer,
     URL state, full/scoped exports and the common workspace modules; no runtime
     dependency or lazy data path is introduced. Actual 448.2k; 11.8k headroom. */
  /* 460k -> 500k (2026-08-14 authored sharing statement): the Proxy-specific
     author-stated verdict is intentionally a menu-first, undoable CodeMirror
     edit in the stage chrome. It imports the shared edit-in-place/menu helpers
     so the annotation remains URL-local and accessible on phone rather than
     becoming an untracked DOM field. Actual 492.1k; 7.9k headroom. */
  'proxy/index.html': 535_000 /* +5.0k 2026-12-07 refine round: shared code only: the shared link-safety and copy-feedback code, the long-quote clipper for warnings (assets/input-clip.js, warning-list.js) (actual over by 3076) */ /* +3.0k 2026-12-06 polish round: shared code only (the example adoption in assets/mobile.js and its call; actual over by 1236) */,
};

// Fixed ceilings include shared host/transport, model graph and required fonts.
// Current article payloads range roughly45–250KB; no editor/app shell is loaded.
/* 2026-11-14: bets 185000 -> 196000 and tree 165000 -> 167500 (the default) cover only the native drawing the round added; the
   export typeface, its loader, the workers and the slide/print code are kept out of the bundles (no chapter-fonts, no woff2).
   Bets v3 is 16.7k over v2: render-quadrant +9.1k (fanned bubbles, chip spread, strict label placement, wrapped readings),
   labels.js +2.5k (the rule labels), face.js +1.5k (the system faces), format +1.5k, render +1.5k, parse +0.8k, layout -0.7k.
   Tree v3 is 5.3k over v2: render-density +2.5k, face.js +1.1k, layout +0.7k, format +0.7k. */
/* 2026-12-06: roadmap 300000 -> 310000, paths 205000 -> 209000, tree 167500 -> 170000, for the versions the audit pipeline
   released. Roadmap v6 is 21.6k over v5 (needs, fixed dates, tracker status words, group by status and the verdict that reads
   them, all in parse and the renderers the bundle already carried); Paths v5 is 10.7k over v4 (reading pasted plans and status
   words, spaced decision names); Tree v4 is 1.7k over v3 (the no-values state). Rank v5 is 54.6k over v4 because the bundle now
   carries the pounds-and-weeks engine (rank/units.js); at 147.0k it is inside the 165000 default, as is Gauge v3 at 138.4k
   (+21.7k, the ranking question). */
/* 2026-12-06 tracker round: Roadmap v7 +9.5k (keys, owners, undated columns; actual over by 7703), Timeline v6 +16.5k (the derivation engine and the links it draws; actual over by 14880) */
/* 2026-12-06 polish round: Roadmap v8 +3.0k (renames in snapshot compare, tags read before the note, whole fixed dates; actual over by 1437), Timeline v7 +13.5k ([before:] deadlines, their marks and wording, links under halos; actual over by 11786) */
/* 2026-12-07 refine round: Timeline v8 +6.5k (far-date and duplicate warnings, the axis thinned for far dates, the Deadlines list ranking, long quotes clipped; actual over by 5259), Bets v5 +2.5k (duplicate and tab warnings with merged groups, powers of ten for huge figures; actual over by 1304), Tree v5 +1.5k (the head-to-head limit past 20 options and its note, powers of ten, title clamp; actual over by 214) */
/* roadmap +3.5k 2026-12-08: the Spotlight phone groups share chapter-layout.js and chapter-svg.js with the embed (actual over by 2323) */
const ARTICLE_BUDGETS={roadmap:326000,timeline:276500,case:215000,paths:209000,bets:198500,tree:171500};
for(const tool of ARTICLE_TOOLS)PAGES[tool.route.slice(1)+'index.html']=ARTICLE_BUDGETS[tool.id]??(tool.id.startsWith('lab-')?130000:165000);

if(process.env.WEIGHT_DEBUG){
  for(const [page, budget] of Object.entries(PAGES)){
    const bytes = [...pageLoad(page)].reduce((a, f) => a + size(f), 0);
    console.error(page.padEnd(34), String(bytes).padStart(7), '/', budget, ' slack', budget - bytes);
  }
}
test('per-page load stays under budget', () => {
  for(const [page, budget] of Object.entries(PAGES)){
    const files = pageLoad(page);
    const bytes = [...files].reduce((a, f) => a + size(f), 0);
    // Identity v1: 160,488 bytes of pinned local variable fonts, plus scoped
    // CSS, controller and static markup. Paid once per origin and cached offline.
    // Recent work: ~14k of shared storage, accessible UI and static CSS;
    // Catalogues also load the codec and native work discovery. The 2026-10
    // library reaches 241.4k on Product (formerly capped at 241k); allow 2k
    // for that explicit capability. Individual tools do not import discovery.
    const recent = files.has('assets/recent-ui.js') ? (page==='home/index.html' || page==='energy/index.html' || page==='explore/index.html' ? 23_000 : 15_000) : 0;
    // Personal work: ~8k for durable organisation/change dates, ~10k for the
    // template store/editor. Catalogue pages deliberately exclude that editor.
    const personal = (files.has('assets/work-metadata.js') ? 8_000 : 0) + (files.has('assets/template-ui.js') ? 10_000 : 0);
    // Shared tool header (2026-11): what a stamped page loads at first paint beyond its pre-shell
    // budget, measured on all 23 stamped pages after the retirements (the chip-row on-ramp, the injected
    // save/share buttons and their CSS are gone). Largest: Rank +19.6k, Premortem +17.5k, Frequency +17.4k,
    // Gauge +15.3k, Flow +14.4k, then Cycles, Risk, Signal vs noise, Wardley 13.4-14.0k, the rest below
    // 12k (tool-shell.js and .css with the Energy strip rules, model-link, popover focus, kicker and
    // recent-ui additions). Fix round 2 (2026-11-11: menu fit, popover set, a page's own Share refusal,
    // the 320px title step) added 2.0k of shared code, so Rank is +21.6k. 22.5k = the largest plus 0.9k. The Your work panel (tool-work.js and
    // its imports) is LAZY, fetched on first use, and is capped separately below. Paid by every
    // stamped page, so no per-page raises, and no transitional allowance for unstamped pages: none left.
    // 2026-12-06 polish round: +1.5k. The status note has three placements (a bottom note on phones, the title row beside the
    // tool's name on wide pages, dropped under the row when it cannot fit) in tool-shell.css (+1.2k) and .js (+0.1k), and the
    // chip and button hover fill is limited to devices that hover in controls.css (+0.2k). The per-page raises dated the same
    // day are what each page needed beyond this.
    const shell = files.has('assets/tool-shell.js') ? 24_000 : 0;
    // 2026-12-10 brand base: identity-tools.css declares DM Sans (dm-sans-latin.woff2 36,980 + dm-sans-latin-ext.woff2 18,192 = 55,172 bytes).
    // The allowance is for a page that did not already count those two files through the chapter-font loader; they are never counted twice.
    const dmSans = files.has('assets/identity-tools.css') && !files.has('assets/chapter-font-loader.js') ? 56_000 : 0;
    // 2026-12-12 palettes (Matt agreed one 6,000-byte allowance): a page that loads assets/schemes.js has the eight palettes and
    // custom colours. Measured on full tool pages: ~4.0k shared (schemes.js, palette-names.js, palette-wiring.js, config-line.js and
    // the palette branch of accent.js) plus 1.5-2k of the tool's own (the Appearance button, its syntax entries, parser keys, wiring).
    // The menu itself is LAZY (assets/appearance-menu.js), capped separately below.
    const palettes = files.has('assets/schemes.js') ? 6_000 : 0;
    const limit =budget + (files.has('assets/identity/identity.css') ? 180_000 : 0) + recent + personal + shell + dmSans + palettes;
    assert.ok(bytes <= limit, page + ': ' + bytes + ' bytes > budget ' + limit);
  }
});

test('the Your work panel chunk stays small', () => {
  const chunk = [...moduleGraph('assets/tool-work.js')].filter(f => !pageLoad('alarm/index.html').has(f));
  const bytes = chunk.reduce((a, f) => a + size(f), 0);
  // tool-work.js 13.3k + work-store 7.3k + work-metadata 6.2k + work-actions 2.8k + saved-work-keys and
  // work-reference 2k = 31.6k; recent-ui, template-store and series are already in first paint.
  assert.ok(bytes <= 33_000, 'Your work chunk is ' + bytes + ' bytes (' + chunk.join(', ') + ')');
});

test('the Roadmap importer chunk stays small', () => {
  const chunk = [...moduleGraph('roadmap/import.js')].filter(f => !pageLoad('roadmap/index.html').has(f));
  const bytes = chunk.reduce((a, f) => a + size(f), 0);
  // import.js alone: 27.9k at first, 33.2k since 2026-12-06 (it reads Blocked by, Due and Status columns into needs, fixed dates
  // and status tags). parse.js, its only import, is already in first paint.
  assert.ok(bytes <= 35_000, 'Roadmap importer chunk is ' + bytes + ' bytes (' + chunk.join(', ') + ')');
});

test('the Roadmap card-menu editors (Needs… checklist, tag writers) stay a small lazy chunk', () => {
  const chunk = [...moduleGraph('roadmap/needs-menu.js'), ...moduleGraph('roadmap/edit-links.js')].filter((f, i, all) => all.indexOf(f) === i && !pageLoad('roadmap/index.html').has(f));
  const bytes = chunk.reduce((a, f) => a + size(f), 0);
  assert.ok(bytes <= 12_000, 'Roadmap editors chunk is ' + bytes + ' bytes (' + chunk.join(', ') + ')');
});

test('the Appearance menu stays a small lazy chunk on every page that has it', () => {
  const pages = ['roadmap/index.html', ...Object.keys(PAGES).filter(page => pageLoad(page).has('assets/palette-wiring.js'))];
  assert.ok(pages.length >= 6, 'Roadmap and the chart tools: ' + pages.join(', '));
  for(const page of pages){
    const chunk = [...moduleGraph('assets/appearance-menu.js')].filter(f => !pageLoad(page).has(f));
    const bytes = chunk.reduce((a, f) => a + size(f), 0);
    /* 2026-12-11: the palette swatches, the three custom colours and the guard note, fetched when Appearance first opens. Actual 4.7k. */
    assert.ok(bytes <= 6_000, page + ' Appearance chunk is ' + bytes + ' bytes (' + chunk.join(', ') + ')');
  }
});

test('the link-safety keeper stays a small lazy chunk on every text tool', () => {
  const pages = Object.keys(PAGES).filter(page => pageLoad(page).has('assets/mobile.js'));
  assert.ok(pages.length >= 13, pages.join(', '));
  for(const page of pages){
    const chunk = [...moduleGraph('assets/keep-draft.js')].filter(f => !pageLoad(page).has(f));
    const bytes = chunk.reduce((a, f) => a + size(f), 0);
    /* 2026-12-12: keeps the earlier draft as a copy in Your work on a linked document's first edit, with the copy store where a page lacks it. */
    assert.ok(bytes <= 5_000, page + ' keeper chunk is ' + bytes + ' bytes (' + chunk.join(', ') + ')');
  }
});

test('the Timeline Comes after… checklist stays a small lazy chunk', () => {
  const chunk = [...moduleGraph('timeline/after-menu.js')].filter(f => !pageLoad('timeline/index.html').has(f));
  const bytes = chunk.reduce((a, f) => a + size(f), 0);
  /* 2026-12-06: fetched when the card menu's Comes after… row opens (timeline/app.js imports it on demand). Actual 5.1k. */
  assert.ok(bytes <= 6_500, 'Timeline Comes after chunk is ' + bytes + ' bytes (' + chunk.join(', ') + ')');
});

test('the Timeline Due before… panel stays a small lazy chunk', () => {
  const chunk = [...moduleGraph('timeline/before-menu.js')].filter(f => !pageLoad('timeline/index.html').has(f));
  const bytes = chunk.reduce((a, f) => a + size(f), 0);
  /* 2026-12-06: fetched when the card menu's Due before… row opens (timeline/app.js imports it on demand). Actual 4.5k. */
  assert.ok(bytes <= 6_000, 'Timeline Due before chunk is ' + bytes + ' bytes (' + chunk.join(', ') + ')');
});

test('the Rank pounds-and-weeks chunk stays small', () => {
  const chunk = [...moduleGraph('rank/units-app.js')].filter(f => !pageLoad('rank/index.html').has(f));
  const bytes = chunk.reduce((a, f) => a + size(f), 0);
  /* 64k -> 76k 2026-12-06: the plan search (bestPlan), the safer-plan sentence, and the off-main-thread run (assets/sim-sequencer.js and sim-pending.js, shared with Bets and Tree). Actual 74.6k. This cap is the mode's own and loads only when the mode opens. */
  assert.ok(bytes <= 76_000, 'Rank units chunk is ' + bytes + ' bytes (' + chunk.join(', ') + ')');
});

test('no orphaned shipped modules', () => {
  const reachable = new Set();
  for(const page of Object.keys(PAGES)) for(const f of pageLoad(page, new Set())) reachable.add(f);
  ['home/sw.js', 'energy/sw.js', 'assets/pwa.js'].forEach(f => reachable.add(f));
  for(const file of COMPATIBILITY_MODULES) moduleGraph(file, reachable);
  // Explicit authoring and portable-export roots are consumed by the release
  // CLI/website, not the iframe. Walk their real imports instead of exempting JS.
  for(const entry of STANDARD_REGISTRY)moduleGraph(entry.file,reachable);
  for(const file of ['embed/core/legacy.js','embed/portable/definition.js','embed/portable/legacy.js'])moduleGraph(file,reachable);
  const orphans = [];
  const DIRS = [...TOOL_DIRS, 'energy', 'home', 'explore', 'backup', 'assets', 'embed'];
  for(const d of DIRS){
    (function walk(dir){
      for(const f of readdirSync(join(ROOT, dir))){
        if(f === 'tests' || f === 'node_modules' || (dir==='embed'&&f==='current')) continue;
        const rel = dir + '/' + f;
        if(statSync(join(ROOT, rel)).isDirectory()) walk(rel);
        else if(f.endsWith('.js') && !f.endsWith('.test.mjs') && !reachable.has(rel)) orphans.push(rel);
      }
    })(d);
  }
  assert.deepEqual(orphans, [], 'unreachable shipped modules: ' + orphans.join(', '));
});
