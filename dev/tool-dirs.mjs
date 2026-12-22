import {existsSync} from 'node:fs';
/* Single source of truth for the tools-origin tool directories. gen-sw's
   precache walk, pwa-precache.test's coverage check, weight.test's orphan
   check and smoke.mjs's landing sweep all derive from this — before it
   existed the list was copy-pasted ~4× and silently drifted (two lists
   forgot 'wardley', so the precache and orphan guards couldn't see the
   newest tool). Add a new tools-origin tool here in ONE place.
   Energy tools live under energy/ and are walked separately (never add
   'energy' here — the tools origin redirects /energy/* away). */
export const TOOL_DIRS = ['fermi', 'rank', 'roadmap', 'why', 'tree', 'map', 'gauge', 'flow', 'timeline', 'wardley', 'alarm', 'duel', 'premortem', 'bets', 'signal-vs-noise', 'case', 'paths', 'proxy'];

/* Binders sit APART from the instruments (Matt, 2026-08-02): /case is an optional
   layer that BINDS instruments rather than being one. It is the one page that keeps
   a kicker above its title; home shows it as a distinct binder band. */
export const BINDERS = ['case'];

/* The four real families (2026-08-15 assessment) — grouped by interaction
   mechanism and audience, not by subject matter. Two names inherited from
   the earlier "five family" pass because they were already right: Teaching
   (fixed-concept demonstrations — you explore someone else's mechanism, not
   your own situation) and Workshop (the artefact is built FROM other people;
   the point is a reveal). The other three original names — Planning,
   Mapping, Analysis — didn't correspond to a visual split: Planning and
   Mapping share one shell (workspace.css: rail + stage, edit-in-place,
   collapse-to-read) and differ only in subject matter, so they're one family
   here (document); Analysis was a mixed bag — Fermi and Rank share a
   ruler/form shell with no text source (calculator), while Tree and Bets
   were always document-family tools that happened to get filed elsewhere.
   A "family" here is a claim about mechanism, not workflow order.
   dev/families.test.mjs asserts every TOOL_DIRS entry (BINDERS included) is
   classified exactly once. */
export const FAMILIES = {
  document: ['roadmap', 'timeline', 'bets', 'map', 'tree', 'why', 'wardley', 'case', 'paths', 'proxy'],
  calculator: ['fermi', 'rank'],
  teaching: ['alarm', 'flow', 'signal-vs-noise'],
  workshop: ['duel', 'gauge', 'premortem'],
};

/* Single source of truth for the energy-origin tool directories (energy/<dir>/).
   Before this existed the count/list was hand-copied per suite (smoke.mjs's
   "five tool cards" check, pwa.mjs's cache.match chain) — add a new energy tool
   here in ONE place. Energy tools live under energy/ on disk but are served at
   the origin root (energy.matthewgarner.me/<dir>/) via dev/origins.mjs's route
   table — keep that table's ENERGY_ROUTES in sync too. */
export const ENERGY_TOOL_DIRS = ['cycles', 'risk', 'frequency', 'merit-order'];

/* The energy origin's E-series numbering, printed in the masthead strip:
   WAYFINDING LABELS only, never a URL, filename or route. The order is the reading order the
   masthead nav prints, and it runs from the asset outwards: the battery's own
   life budget (E1), the contract wrapped around it (E2), the grid it answers
   to in seconds (E3), and the market that prices it through a trading day (E4;
   Intraday, once E5, folded into it in December 2026). dev/scaffold.test.mjs asserts every energy page
   lists the full series, in this order, in its masthead nav — so the row can't
   drift page to page. */
export const ENERGY_INSTRUMENTS = {
  cycles: 'E1', risk: 'E2', frequency: 'E3', 'merit-order': 'E4',
};

/* A tool's language lives beside the tool, or under volvelle/ once Volvelle owns
   it. Checks that discover tools by their parser ask here, so a move cannot
   silently drop one from coverage. Returns a repo-relative path, or null. */
export const parserFor = tool => ['volvelle/' + tool + '/parse.js', tool + '/parse.js']
  .find(path => existsSync(new URL('../' + path, import.meta.url))) ?? null;
