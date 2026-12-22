# Tools Lab

Interactive tools for product work, energy and exploring uncertain situations. One repository and one searchable catalogue, with domain, interaction-type and maturity filters. Matthew’s [website identity](https://www.matthewgarner.me) ties the collection together; each tool keeps its own model and working surface.

[Tools](https://tools.matthewgarner.me) highlights common tasks. [All tools](https://tools.matthewgarner.me/explore/) counts the active tools in the catalogue, including [Energy](https://energy.matthewgarner.me). The [model tour](https://tools.matthewgarner.me/models/) groups Energy tools separately. [Lab experiments](https://tools.matthewgarner.me/lab/) shows experimental models and workbenches with an archive. Volvelle counts figures independently. See [CONSOLIDATION.md](CONSOLIDATION.md) for delivery status.

**Tools** helps people work through difficult decisions. [Volvelle](https://tools.matthewgarner.me/volvelle/)
is the independent visual language for expressing that thinking in Markdown,
Obsidian and other hosts. Read [Tools and Volvelle](ARCHITECTURE.md#tools-and-volvelle)
for how a figure, its full editor and a document work together.

[Choose a figure](https://tools.matthewgarner.me/volvelle/) to try in the browser
or [set up Volvelle in Obsidian](https://tools.matthewgarner.me/volvelle/notes.html).
[Start a multi-part decision](https://tools.matthewgarner.me/decisions/) to
compare uncertain outcomes, allocate limited team time or weigh personal
priorities. You can also [start from a number](https://tools.matthewgarner.me/decisions/metrics/#new)
and build a calculation around it. [How the decisions work](decisions/README.md).
To use your own Markdown, [open your notes](https://tools.matthewgarner.me/decisions/linked/#open).
Decision tree saves the draft in this browser. Download the note to update your own files.

## Work locally

Start with [product principles](PRODUCT.md) and [the contributor guide](AGENTS.md). Use Node 24.

```sh
npm --prefix dev/pw ci
node dev/serve.mjs 8087
node dev/serve.mjs 8089 --origin=energy
```

The first server emulates Tools and previews; the second emulates the Energy domain. Open `/`, `/explore/`, `/energy/` or `/lab/` on the first server. Plain HTML, CSS and ES modules ship without a framework build. CodeMirror is vendored; fonts are local.

After editing inventory, shared navigation or shipped assets:

```sh
npm run sync
npm run test:node
npm run gate
```

The gate runs the existing model/export tests, Lab’s mechanism tests, SVG goldens and browser journeys. Source inventories live in `dev/tool-dirs.mjs`, `lab/dist/shared/catalog.js` and `dev/suite-pages.mjs`. `dev/generate-catalogue.mjs` checks that the combined catalogue covers them; collection membership does not create a second copy of a tool.

For focused demonstrations inside writing, follow [the article embed guide](embed/README.md): supported views, example manifests, matching static figures and the cross-repository publishing workflow.

## State and maintenance

Tools saves new decisions and estimates in this browser. Reopen them from Your work. Imported notes and registers start in this tab. Save a browser copy to include them in Your work and Backup. Volvelle’s Export saves a snapshot or downloads a file. Planner history and artwork have their own backup in Roadmap. `/backup/` exports this browser origin’s saved work and previews an import before changing it. Existing items are kept by default; replacement requires a pre-import recovery copy. Export on the old address first. Product and Lab work can move to Tools Lab; Energy work stays on Energy. Mixed files import the compatible items and link to the remaining destinations. Keep share links for work held only in a URL. Backup transports damaged saved values too; it does not repair them.

Tools and Energy retain their complete offline releases. Lab still requires a connection and is not silently added to either collection’s precache. Keep the original Lab address available while saved work moves. `node dev/package-lab.mjs /tmp/new-lab-release` prepares that Site from the same source, including the common identity and backup page; follow the existing Site’s audience and release settings.

The personal website owns `assets/identity`; update its pinned copy explicitly with `node dev/sync-identity.mjs --from <website>/site/src/identity`, then `npm run sync`. Shared presentation must not change author-selected artefact fonts, chart semantics or export measurements.

Release from a tested feature branch using [the release guide](docs/agent/RELEASE.md). Keep the import merge ancestry when merging the consolidation. Roll back a bad deployment to the previous verified release; never clear users’ storage to fix an asset problem. Service workers activate a new complete release after old pages close, so an already-open tool stays coherent.

[ARCHITECTURE.md](ARCHITECTURE.md) explains the model/browser boundaries, routing, persistence and relay. [DSL.md](DSL.md) documents the text-driven tools. Lab assumptions stay beside their engines. Examples are fictional; models are explanatory tools rather than calibrated operational forecasts. Gauge’s ephemeral, numbers-only relay is the sole backend exception.
