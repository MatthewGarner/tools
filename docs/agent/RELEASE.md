# Release and handoff

Read this before a preview deploy, push, merge, or production check.

Read [product principles](../../PRODUCT.md) and use the [PR template](../../.github/pull_request_template.md)
even when opening a PR programmatically. Carry forward the original outcomes
and record any exceptions. Distinguish a tested preview, a merged change,
a verified deployment and evidence from people using it.

Use focused local checks while iterating. Group related changes into one tested
revision before opening a PR. Inspect `npm run test:changed -- --plan` to see
what will run. Reuse evidence for unchanged work. Avoid manual CI dispatches
when the existing PR or main run already covers the revision.

Work on a feature branch in its own linked worktree. Run the appropriate focused
checks, push the branch, open a PR (draft is fine), and confirm its `verified` CI
check passes for the proposed merge. CI runs on PR revisions and pushes to `main`;
a branch without a PR needs a manual dispatch. A full local `npm run gate` remains
appropriate for testing-infrastructure changes or unresolved cross-suite concerns,
but is not a second mandatory gate for every PR. Passing evidence remains valid
for unchanged relevant content; rerun only what subsequent changes or failures affect.

Use the Git integration's preview or deploy with `npx vercel deploy`. Confirm the
preview corresponds to the tested commit, check the affected behavior and give Matt
its URL. Merge only with his explicit approval for that change. Approval already
given in the conversation counts; do not ask again unless the scope materially
changes. Prepare the branch, checks and preview before requesting approval. Never
push feature work to `main`.

After an approved merge, confirm that the production deployment contains the merged
commit and run `node dev/prod-check.mjs`. Record unfinished work, verification evidence
and pending approval in the task or an agreed handoff location.

`AGENTS.md` is the canonical guide; `CLAUDE.md` only points to it. Optional private
instructions belong in `AGENTS.local.md`, not in a second operational manual.

## Volvelle downloads

Keep Obsidian a manual GitHub preview. A green package test covers the local build.
Complete a download release only after verifying what a visitor can fetch.

1. Follow “Assemble a release” in the [packaging guide](../../dev/volvelle-markdown/README.md).
   Publish the approved files together as a prerelease on the merged commit.
2. Once the site and downloads are live, run `node dev/volvelle-release-check.mjs`
   from that exact revision with the same Node 24, npm, zip and packaging dependencies.
   This local command rebuilds in a temporary folder, checks the public GitHub tag
   and inventory, downloads every file anonymously and compares its SHA-256 with
   the build, GitHub metadata and published checksum list. It checks the production
   setup links too. The CI tests use fixtures and make no release requests.
3. Record the tag and result alongside the production check. If any step fails,
   report the release as unverified and investigate before calling it shipped.
   Never replace a tested archive just to match a later checkout.
