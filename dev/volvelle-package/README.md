# Volvelle for decision diagrams

This ESM package runs in Node and modern browsers. Install the tarball directly. It has no runtime dependencies. The example reads a strategy document, changes two fields of one decision, and renders the result with the same Paths engine used in Volvelle.

Use `readBrand(figure)` to copy the authored palette, colours and type from one figure and `withBrand(another, profile)` to apply them elsewhere. The on-demand engine offers both methods. Omitted fields reset to defaults. For a single change, use `change(figure, 'display-font', 'Georgia')`. The `display-font`, `body-font` and `number-font` keys take local family names in wide and reading layouts. Values follow the body font until you specify a number font. Render with `{article: true, width: 660}` for a note or `{article: true, width: 375}` for a phone.

For a strategy document, use `withBriefBrand(figures, profile)` to apply a style to the full list and preserve the review state of its connections. When all figures use one explicit profile, the Volvelle reader and exported HTML carry those settings through to the headings, contents and prose. Mixed collections keep the default document styling.

## Choose a host

The [host guide](HOSTS.md) walks through publishing a community handbook. Its diagrams and source work without JavaScript. Trying a change loads the requested reader locally. The guide covers API versions, new integrations and an executable conformance check for your own Markdown.

## Try the workshop review

In an empty folder with Node 24 and Python 3, replace the tarball path below with your local copy.

```sh
npm init -y
npm install --offline --ignore-scripts --no-audit --no-fund /path/to/tools-lab-volvelle-0.26.0.tgz
cp node_modules/@tools-lab/volvelle/example/* .
node prepare.mjs
python3 -m http.server 8080 --bind 127.0.0.1
```

Open [Oak Lane](http://127.0.0.1:8080/). Compare Original and Revised, inspect the DSL and try both outcomes. Downloads reflect the chosen version. Experiments stay in the reader. The original file is `strategy.md`, and the script writes `review.md` and `decision.svg`.

## Load a single family

```js
import {load, blocks} from '@tools-lab/volvelle/v1';

const [figure] = blocks(markdownText);
const api = await load(figure.tool);
const {diagnostics} = api.check(figure);
const {svg} = api.render(figure, {width: 820, prefix: 'pilot', article: true});
```

The `/v1` entry has `apiVersion === 1`. It reads fences without loading a renderer. Each call to `load(tool)` resolves to a cached engine with synchronous `describe()`, `check(figure, options)`, `change(figure, key, value)` and `render(figure, options)` methods. Only pass figures of the requested type. Changes return a new figure. Diagnostics include a source line when available. An unknown language, unsupported edit or invalid configuration can throw. Supply `today` as YYYY-MM-DD for date-sensitive models. Headless text measurement is approximate. Pass `measure(text, font)` using loaded fonts where exact layout matters.

The v1 contract permits additional families and optional fields. Breaking changes require a new entry point. The `volvelle/1` document schema is independent of the package version and available at `/schema`. The root import retains the synchronous all-tools API. Ship every generated JS file together so browsers can resolve on-demand imports. Use an import map or a bundler for bare specifiers. The example shows an import map.

## Read figures in a Markdown host

```js
import {enhance, mount} from '@tools-lab/volvelle/markdown';

const restore = enhance(document.querySelector('article'));
const dispose = mount(container, 'volvelle paths view=ripple', source);
```

`enhance` finds rendered code blocks such as `<pre data-info="volvelle paths view=ripple"><code>…</code></pre>`. Put the fence info on the pre or code element. A `language-volvelle-map` class works when the host discards attributes. Ordinary code stays untouched. Call `restore()` to recover the original DOM. For one block, use `mount` or `mountFigure(host, figure)` and call the returned disposer before removing the host. Source stays visible while a figure loads and on failure.

Use [the agent API or CLI](AGENTS-API.md) to edit one named figure inside an existing document. The command lives at `node_modules/.bin/volvelle` after a local install.

## More diagrams

The [language guide](https://tools.matthewgarner.me/volvelle/guide.html) pairs each example with an editable exercise. The [preview collection](https://tools.matthewgarner.me/volvelle/diagrams.html) adds causal loops, estimates, influence diagrams, trade-off frontiers, decision boundaries, scenarios, waterfalls, probability distributions, histograms, fan charts, regret matrices, calibration plots, sensitivity charts, forecast records, dependencies, evidence, strategic choices, capability heatmaps, resource allocations, weighted decision matrices, stock and flow, behaviour over time, intervention maps, competing hypotheses and critical paths. Each has a single-word fence. The Markdown adapter recognises these alongside the nine core families and two calculation grammars.

```js
import {parse, render, caption} from '@tools-lab/volvelle/diagrams';

const diagram = parse('volvelle-network', 'Approve route\nLaunch <- Approve route');
const svg = render(diagram, 660, 'light');
const description = caption(diagram);
```

A [histogram](https://tools.matthewgarner.me/volvelle/diagrams.html#histogram) takes `unit:`, `start:`, a positive `width:` and a `counts:` line with whole counts separated by `|`. Each of its `rows` has exact decimal strings `low` and `high`, a numeric `count` and a boolean `includeHigh` that is true only for the last band. All bands include their lower edge. Use `total` for the number of observations. Grouped counts do not preserve exact percentiles.

A [waterfall](https://tools.matthewgarner.me/volvelle/diagrams.html#waterfall) takes a unit, a starting value, one or more signed changes and a final line such as `Net = total`. The six-place decimal sum is returned in `total`, along with each row’s running `balance`. The [funding review](https://tools.matthewgarner.me/decisions/#review) shows a worked reconciliation.

A [strategy choice cascade](https://tools.matthewgarner.me/volvelle/diagrams.html#cascade) keeps the aim and four choices in `rows`, each choice paired with its `alternative`. A [capability heatmap](https://tools.matthewgarner.me/volvelle/diagrams.html#capability) returns `gaps` and `unknown` counts. Unassessed cells have `current: null` and `gap: null`.

A [resource allocation](https://tools.matthewgarner.me/volvelle/diagrams.html#allocation) reports each resource’s `capacity`, `used` and signed `remaining` in the same unit. A [weighted decision matrix](https://tools.matthewgarner.me/volvelle/diagrams.html#matrix) keeps the weighted average in each row’s `score` even for an option with a `veto` reason. Check the `eligible` count and `leaders` array for ties and exclusions.

The [causal graph](https://tools.matthewgarner.me/volvelle/diagrams.html#causal) exposes a directed `path` flag and the role of each variable. An event sequence indexes its `actors` from zero in each row’s `from` and `to`. The scenario matrix uses zero-based `x` and `y` indices. Option windows return `starts` and `ends` in calendar days relative to the authored `asOf` date. A window closes at the end of its last day.

A [stock](https://tools.matthewgarner.me/volvelle/diagrams.html#stock) returns `opening`, `inflow`, `outflow`, `net` and `closing` in one shared unit. The [critical path](https://tools.matthewgarner.me/volvelle/diagrams.html#critical) reports the project `duration` and each task’s `start`, `finish`, `latestStart`, `slack` and `critical` flag. Both use decimal arithmetic at the precision of the source amounts.

For a decision boundary, `setChance` changes only the probability token. Use `switches[].fraction` to reproduce a tie exactly, `intervals` for the winning ranges and `rows[].expectedFraction` for exact values. Floating-point coordinates are for plotting.

```js
import {parse, setChance} from '@tools-lab/volvelle/diagrams';

const source = 'max: rides\nchance: Busy 65% | Quiet\nWest = 200 | 60\nEast = 140';
const route = parse('volvelle-boundary', source);
const tie = setChance(source, route.switches[0].fraction); // 4/7
const {winners} = parse('volvelle-boundary', tie); // ['West', 'East']
```

For a forecast record, append entries to the body of a `volvelle-forecast` block. Both functions return a new validated source string, advancing `as-of:` if needed. The Brier score averages squared errors for yes and no results. It is `null` until one is recorded.

```js
import {parse, appendForecast, appendResult} from '@tools-lab/volvelle/diagrams';

const original = 'as-of: 2027-03-01\nyes: At least 500 rides in the depot log\nforecast 2027-03-01 80% for 2027-03-06';
const next = appendForecast(original, {made: '2027-03-08', percent: 35, target: '2027-03-13'});
const updated = appendResult(next, {target: '2027-03-06', status: 'yes', recorded: '2027-03-08', evidence: '524 rides'});
const {brier, scored} = parse('volvelle-forecast', updated); // 0.04, 1
```

Use the [agent guide](AGENTS-API.md) for calculations. A Markdown host may pass a complete rendered article to `enhance(article)` to resolve links within that article. It cannot open files in a vault.

## Build from the repository

```sh
npm ci --prefix dev/volvelle-markdown
npm ci --prefix dev/pw
npm --prefix dev/pw exec -- playwright install chromium webkit
node dev/volvelle-package/pack.mjs
node --test dev/volvelle-package/*.test.mjs
npm --prefix dev/volvelle-markdown test
```

Only packaging uses esbuild. The packer produces a local tarball in `dev/volvelle-package/dist/` and reports gzip sizes for the loader and each family. The browser tests use a clean installation and local origins. The Obsidian tests use an API stub.
