# Tools agent guide

Tools for product work, energy and exploring uncertain situations. The consolidation plan and delivery evidence live in `CONSOLIDATION.md`. Each does one job
exceptionally well: no accounts, page-visit counts only, and static browser code without a
build step. Shareable models belong in the URL; local persistence and Gauge’s
ephemeral relay have explicit boundaries in `ARCHITECTURE.md`. This guide adds repository constraints to the user-level
working standards.

## First principles

- Read [Product principles](PRODUCT.md) before substantial work. Record the
  original outcome, the simplest useful path and what can be removed or reused.
  Assess usefulness, clarity, coherence, craft and performance against that
  outcome before claiming completion. Keep gaps visible.
- For a calculation, apply the calculation correctness standard in
  [Testing](docs/agent/TESTING.md). Verify advice as well as numbers.
- **One full editor per task.** Read [Tools and Volvelle](ARCHITECTURE.md#tools-and-volvelle)
  before designing a figure, editor, analysis or handoff. Tools owns the full
  workflow. Volvelle owns the portable language. Extend the existing editor
  and reuse its figure operations in hosts. Never build a competing workspace
  in the gallery, guide, brief or plugin.
- Work only on a feature branch in a linked worktree. Never make feature changes or
  push from `main`. Prepare a tested preview before seeking merge approval; Matt's
  explicit approval for the change already given in the conversation counts.
- Keep employer/private material out of shipped copy, examples, commits and external
  services. Use fictional or generic examples.
- Keep parsing, computation and artefact rendering pure; browser modules own DOM
  and storage effects. For text-driven tools, source edits are undoable and flow
  through parse → project → render. UI-driven tools retain their own state model.
- Add or update a tool `CONTEXT.md` only when a plausible semantic misreading would
  survive ordinary reading of its parser, UI, and tests. Record meaning, boundaries,
  and handoffs—not file inventories, commands, or change history.
- Keep stable concepts in `ARCHITECTURE.md` and `DSL.md`; mutable inventories,
  routes, and gate behaviour belong in their executable sources.

If `AGENTS.local.md` exists, read it after this file. It is an optional private
overlay and is intentionally not versioned.

## Changes that cross surfaces

Read the ownership, discovery and saving rules in `ARCHITECTURE.md` before adding
an editor, route, public label, catalogue, export or store. Extend the existing
owner. When consolidating behaviour, record the decision beside its owner and
add a regression that exercises the old failure across the affected surfaces.
Check the full journey from each relevant start, including a blank case,
reload, reopening and export. State any part of the original outcome still open.

## Canonical commands

Use Node 24 from the repository root. Create a linked worktree before editing.
The helper fetches the main branch and checks the exact GitHub verification.
Read the new checkout's guidance even if the primary checkout is behind.
For offline work or to repair a failed build, pass `--base <ref>` explicitly
and state why. This bypasses the remote check. Reconcile with main before release.

```bash
npm run test:node
npm run test:changed
npm run gate
npm run gate:serial
npm run worktree -- create <name>
```

`npm run test:changed` is the usual local check; PR CI is the authoritative
pre-merge verification. `npm run gate` retains full local coverage. Selection and
execution live in `dev/test-plan.mjs` and `dev/pw/run.mjs`; do not duplicate their
mutable inventories here. A parallel red needs the failed suite re-run serially before it is classified.

## Route by the work you are doing

| Work | Read before changing it | Evidence |
|---|---|---|
| Tool semantics, parser, or engine | that tool's `CONTEXT.md` when present; `ARCHITECTURE.md` | focused Node tests; golden verification when output changes |
| Visual or interaction work | `docs/agent/VISUAL.md` | inspected desktop and phone renders in both themes |
| Any text a person reads | `docs/agent/WRITING.md` | the changed text read in place on the page |
| Tests or Playwright harness | `docs/agent/TESTING.md` | focused passing result; regression tests detect the bug |
| Volvelle figures, views or navigation | `ARCHITECTURE.md` and `docs/agent/TESTING.md` | gallery and guide coverage, source round trip, reader previews and reset |
| Article embeds or example posters | `embed/README.md`; `docs/agent/VISUAL.md` | matching figure/model; `dev/embed-interface.test.mjs` and focused Node tests; real article preview |
| New tool | `docs/agent/NEW_TOOL.md` | approved design/spec before implementation |
| Preview, CI, or merge | `docs/agent/RELEASE.md` | focused checks, preview, branch CI, then approval |

Use `dev/tool-dirs.mjs` and `lab/dist/shared/catalog.js` for tool inventories,
`dev/suite-pages.mjs` for shared pages, `dev/origins.mjs` for origin routing,
and `dev/pw/package.json` for the browser-suite chain. These are sources of truth,
not prose to copy.
