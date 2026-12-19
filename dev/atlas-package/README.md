# Atlas package experiment

The local `@tools-lab/atlas` tarball is an ESM package for Node and browsers. Its root exports the same functions as `atlas/api.js`. The optional `@tools-lab/atlas/markdown` entry adds the browser readers and bundled fonts. Both entries share one copy of the native tools. No runtime dependencies or network access are required.

## Use the tarball without a checkout

In a new empty folder with Node and Python 3 installed, run

```sh
npm init -y
npm install --offline --ignore-scripts --no-audit --no-fund /path/to/tools-lab-atlas-0.1.0.tgz
cp node_modules/@tools-lab/atlas/example/* .
node prepare.mjs
python3 -m http.server 8080 --bind 127.0.0.1
```

Open [the workshop review](http://127.0.0.1:8080/). The example reads `strategy.md`, changes the owner of a named decision, checks the result and writes `review.md` and `decision.svg`. Try both outcomes in the browser. To change the model, edit `strategy.md` and run `node prepare.mjs` again.

```js
import {blocks, change, check, fence, render} from '@tools-lab/atlas';

const [figure] = blocks(markdownText);
const revised = change(figure, 'decision.refill.owner', 'Front desk');
const {diagnostics} = check(revised);
const {svg} = render(revised, {width: 820});
const sourceBlock = fence(revised);
```

For a browser host, import `mountFigure` from `@tools-lab/atlas/markdown` and call `mountFigure(element, revised)`. A Markdown processor can instead call `mount(element, info, body)`. Both return a cleanup function. The example uses an import map, so a bundler is optional. `@tools-lab/atlas/schema` exports the Atlas document schema as JSON.

## Build and test from Tools

```sh
npm --prefix dev/atlas-markdown ci
node dev/atlas-package/pack.mjs
node --test dev/atlas-package/package.test.mjs
```

The packer reuses the Markdown build dependency. It writes a private tarball to `dev/atlas-package/dist/` and reports compressed and uncompressed sizes. The test uses the repository’s Chromium harness to install a fresh tarball and run the review on a separate local origin.

## Findings

The first local build was about 303 kB packed. The core loaded about 579 kB of JavaScript (203 kB gzipped) and the optional Markdown reader added 147 kB (95 kB gzipped). Even a single figure loads all nine renderers. Node estimates text widths by default, so use the renderer’s `measure` option with loaded fonts when exact layout matters. This is a private experiment with no registry release or public compatibility guarantee.
