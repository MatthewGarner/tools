# Hosting Volvelle

A document belongs to its author. Keep the original Markdown. A host owns navigation, prose, access and saving. Volvelle draws a figure from text and lets a reader change a local copy.

## Publish a static handbook

The included handbook asks whether a community library should book extra staff on Saturdays. A writer can change demand in the note, rebuild the site and compare the two options. The second figure records the assumptions behind the trial.

In a clean project with the tarball installed, run these commands with Node 24 and Python 3.

```sh
cp -R node_modules/@tools-lab/volvelle/handbook .
node handbook/conformance.mjs
node handbook/build.mjs site
python3 -m http.server 8080 --bind 127.0.0.1 --directory site
```

Open [the handbook](http://127.0.0.1:8080/). Try changing the probability of a busy day from 60% to 30%. The rota becomes more attractive. Close the experiment to return to the published account.

The builder takes [Saturday’s brief](handbook/saturday.md) and an empty output folder. It treats each section as a heading, a plain paragraph, a figure and a caption. It stops on a figure warning. It prints each figure at four widths in both colour schemes, with a fixed reporting date for reproducibility. Read the resulting HTML and inspect the source even with scripts disabled. The dialog loads the reader on demand. If it cannot load, the original article stays available.

Serve the whole output directory at any path, with JS modules served as JavaScript. Readers receive the full source in `source.md`, including comments. Use only content intended for that audience. A static copy taken before a revision remains a snapshot. To update, edit the Markdown, build into another empty folder and publish the matching HTML, modules, SVGs and font licences together.

## Connect another host

- **Fenced-code callback.** Hand `mount(element, info, body)` from `@tools-lab/volvelle/markdown` the full opener after the backticks. Keep the unmodified body. Call the returned disposer before changing documents or removing the host.
- **Rendered Markdown.** Preserve the opening info on the `pre` or `code` element as `data-info`. Call `enhance(article)` and then its returned function to restore the original highlighted nodes. The single word `volvelle-tree` works in a host that discards all attributes, but loses the ID and view.
- **Static output.** Use `blocks(text)` or `readBrief(text)` and `await load(tool)` from `@tools-lab/volvelle/v1`. Pass `article: true` for reading layouts. Keep the SVG as an image, escape prose, show diagnostics and provide an accessible description or adjacent equivalent text.
- **Views.** Interactive readers offer a selector when the figure has several views. The selection belongs to the mounted figure and resets on disposal. For custom hosts, read `describe().views` and the resolved `render().view`. Keep temporary selections out of the Markdown. A static SVG shows the selected layout only.
- **Saving.** Separate a local experiment from any requested write. Use [a guarded edit](AGENTS-API.md) and compare the entire original document with the latest host revision before saving. Preserve IDs, connection metadata, source comments and unrelated text. Show a diff and provide undo. A source guard alone cannot detect a changed view.

## Extend a host

A reusable starting point can be a Markdown block with an ID and a default view. For example a host can offer a staffing template using the Saturday decision tree.

```js
import {blocks, fence, load} from '@tools-lab/volvelle/v1';

const tree = blocks(saturdayMarkdown).find(f => f.id === 'cover');
const api = await load(tree.tool);
const draft = api.change(tree, 'title', 'Sunday cover');
const copy = fence({tool: draft.tool, source: draft.source});
```

For a genuinely new method, keep a distinct host-owned fence and load its renderer only when that language occurs. Hand recognised Volvelle blocks to the standard reader. Unknown blocks should stay as readable code. Never execute a module path taken from a document. This preview keeps the official family registry closed. A custom renderer needs its own distribution, accessibility tests and long-term owner.

## Version and compatibility

Pin the exact tarball and its checksum while this package is in preview. The package and Obsidian plugin share a release number. The `/v1` API and the `volvelle/1` document format are separately versioned. Treat added families and optional fields as additive. Use `tools` and `describe()` to discover capabilities. A breaking API change needs a new entry point. A breaking document change needs a new format identifier and an explicit conversion that retains the original.

Before upgrading a host, run `node handbook/conformance.mjs path/to/sample.md` in a scratch project with the candidate tarball. The test compares all built-in examples plus the supplied figures through the public reader, agent and rendering interfaces. It checks both themes, two widths, a guarded edit in a CRLF document and a stale write. It never overwrites the supplied file. Include examples from the previous release. Inspect the resulting diagrams with real host typography, keyboard controls and a narrow column. Introduce new readers before emitting new syntax.
