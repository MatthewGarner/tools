import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { experiments } from '../lab/dist/shared/catalog.js';
import { TOOLS_DOOR } from './door-catalogue.mjs';
import { sketch } from './front-door-art.mjs';
import { STATS } from './front-door-stats.mjs';
import { workedDecisions } from '../assets/decision-examples.js';
import { allFigures,additions,lessonURL } from '../volvelle/gallery-index.js';
import { catalog } from '../volvelle/catalog.js';
import { symbol } from '../volvelle/art.js';

const root = fileURLToPath(new URL('../', import.meta.url));
const check = process.argv.includes('--check');
const escape = value => String(value).replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);

const subjects={
  authority:['teams','systems'],context:['teams','systems'],consistency:['teams','systems'],alignment:['teams','product'],possibilities:['teams','product'],clocks:['teams','systems'],
  commitment:['teams','systems'],teams:['teams'],exploration:['product','teams'],
  flexibility:['energy','systems'],delay:['systems'],exceptions:['teams','systems'],
  knowledge:['teams'],local:['teams','systems'],predictions:['systems'],accuracy:['energy','product'],
  reliability:['systems'],adoption:['product','systems'],interventions:['ideas','systems'],
};
// The front door's tiers: scaffolds are workbenches, every other Lab page a model; four models are pictured.
// Order numbers continue the product-side list in assets/suite-catalog.js (Flow 1, Alarm 2).
const labFeatured={commitment:3,delay:4,teams:5,context:6};
// Store each experiment's distinct fields once. The browser expands the
// common metadata in labEntry without loading the Lab catalogue a second time.
const lab = experiments.map(({route,title,question,kind,caption,status,archiveReason,mergedInto}) => {
  const keywords = caption + (['flexibility','accuracy'].includes(route) ? ' battery bess decisions energy' : '');
  const fields = [route,title,question,kind,keywords,subjects[route] || ['ideas']];
  const extra = { featured:labFeatured[route], status, archiveReason, mergedInto };
  if (Object.values(extra).some(Boolean)) fields.push(extra);
  return '  labEntry(' + fields.map(value => JSON.stringify(value)).join(',') + ')';
});

const moduleFile = path.join(root, 'assets/suite-catalog.js');
const original = fs.readFileSync(moduleFile, 'utf8');
// Keep the homepage synchronous without importing samples, readers or editors.
// Tools owns the core routes. The remaining titles come from the same gallery.
const directory=allFigures.map(key=>{
  if(catalog[key])return [key,catalog[key].name];
  const [title,question,,editor]=additions[key];
  return [key,title,editor||'/volvelle/'+lessonURL(key).slice(2),question];
});
const moduleSource = original.replace(/\/\/ figure-catalogue:start[\s\S]*?\/\/ figure-catalogue:end/,
  '// figure-catalogue:start\nconst directory = {\n'+directory.map(([key,...values])=>'  '+key+': '+JSON.stringify(values)+',').join('\n')+'\n};\n// figure-catalogue:end').replace(/\/\/ lab-catalogue:start[\s\S]*?\/\/ lab-catalogue:end/, `// lab-catalogue:start\nconst lab = [\n${lab.join(',\n')},\n];\n// lab-catalogue:end`);
// A data URL has no base for the catalogue’s relative import.
const executable=moduleSource.replace("'./tool-names.js'",JSON.stringify(new URL('../assets/tool-names.js',import.meta.url).href));
const { SUITE_CATALOG, DOMAINS, TYPES, MATURITIES, ROOMS, toolHref, searchHref, filterCatalog } = await import(`data:text/javascript;base64,${Buffer.from(executable).toString('base64')}`);

// Established is the ordinary case, so only the exceptions are labelled.
function row(tool) {
  const meta = [...tool.domains.map(c => DOMAINS[c]), TYPES[tool.type], ...(tool.maturity === 'established' ? [] : [MATURITIES[tool.maturity]])].join(' · ');
  return `    <li class="explore-row" data-catalog-id="${escape(tool.id)}"><a href="${escape(toolHref(tool))}"><h2>${escape(tool.method)}</h2><div class="explore-copy"><p>${escape(tool.description)}</p><span class="explore-meta">${escape(meta)}</span>${tool.archiveReason ? `<span class="explore-meta">${escape(tool.archiveReason)}</span>` : ''}</div><span class="explore-arrow" aria-hidden="true">→</span></a></li>`;
}
// Stamp the same native mark and link on both pages without loading the studio.
const libraryLink = `<a class="catalogue-library" href="/volvelle/">${symbol}<strong>Volvelle</strong> <span>Visual library<span> for decisions</span></span><span class="short">Figures</span></a>`;
const current = filterCatalog();
const markup = `<!-- suite-catalog:start -->
  <div class="explore-summary">
    <p class="explore-result-count" role="status" aria-live="polite" aria-atomic="true" data-result-count>${current.length} tools</p>
    ${libraryLink}
    <a class="model-tour" href="/models/#models" hidden>Illustrated tour →</a>
  </div>
  <div class="explore-empty" data-empty-results hidden><p>No tools match these filters.</p><button type="button" class="explore-clear" data-empty-clear>Clear filters</button></div>
  <ul class="explore-list" aria-label="Current tools">
${current.map(row).join('\n')}
  </ul>
  <ul class="explore-list explore-decisions" aria-label="Decisions and figures">
    <li class="explore-row"><a href="${workedDecisions.href}"><h2>${escape(workedDecisions.title)}</h2><div class="explore-copy"><p>${escape(workedDecisions.detail)}</p><span class="explore-meta">Multi-part decision</span></div><span class="explore-arrow" aria-hidden="true">→</span></a></li>
  </ul>
  <details class="explore-archives" data-archive-list>
    <summary>Archived and merged experiments</summary>
    <ul class="explore-list" aria-label="Archived and merged experiments">
${SUITE_CATALOG.filter(t => t.maturity === 'archived').map(row).join('\n')}
    </ul>
  </details>
<!-- suite-catalog:end -->`;

// The front door offers one route per tool, plus direct actions for the decision tree.
const byId = new Map(SUITE_CATALOG.map(t => [t.id, t]));
const inRoom = room => current.filter(t => t.room === room);
const featuredFirst = tools => [...tools.filter(t => t.featured !== undefined).sort((a, b) => a.featured - b.featured), ...tools.filter(t => t.featured === undefined)];
const toolCard = (id, line) => {
  const tool = byId.get(id);
  if(id === 'product:tree') {
    const actions = ['Draw a decision tree', 'Compare uncertain outcomes'];
    return `      <li class="tools-card"><span class="tools-art" aria-hidden="true">${sketch(tool.route)}</span><div class="tools-actions">${actions.map(action => `<a href="${searchHref(tool, action)}">${action}</a>`).join('')}</div></li>`;
  }
  return `      <li><a class="tools-card" href="${escape(toolHref(tool))}"><span class="tools-art" aria-hidden="true">${sketch(tool.route)}</span><span class="tools-text"><span class="tools-name">${escape(tool.method)}</span><span class="tools-line">${escape(line)}</span></span></a></li>`;
};
const moreItem = ([id, line]) => { const tool = byId.get(id); return `    <li><a href="${escape(toolHref(tool))}">${escape(tool.method)}</a><span>${escape(line)}</span></li>`; };
const [[start,href],...other]=TOOLS_DOOR.links;
const connected = '<svg width="36" height="36" aria-hidden="true" viewBox="0 0 36 36" fill="none" stroke="currentColor" stroke-width="2"><path d="M6 9v5q0 4 6 4h12q6 0 6 6v3M6 27v-5q0-4 6-4M24 18q6 0 6-4V9"/><circle cx="6" cy="6" r="4"/><circle cx="6" cy="30" r="4"/><circle cx="30" cy="6" r="4"/><circle cx="30" cy="30" r="4" fill="currentColor"/></svg>';
const toolsMarkup = `<!-- front-door:start -->
<div class="tools-body">
<div class="destinations">
<a class="catalogue-library start" href="/volvelle/">${symbol}<span><strong>Find a figure</strong><span>Volvelle visual library · ${allFigures.length} figures</span></span></a>
<nav class="tools-links" aria-label="Work in Tools">
<a class="start" href="${escape(href)}">${connected}<span><strong>${escape(start)}</strong><span>Compare risks, plans or priorities.</span></span></a>
<div class="collections">${other.map(([label, href]) => `<a href="${escape(href)}">${escape(label)}</a>`).join('')}</div>
</nav>
</div>
${TOOLS_DOOR.groups.map((g, n) => `<section class="tools-group" aria-labelledby="tools-g${n}">
  <h2 id="tools-g${n}">${escape(g.title)}</h2>
  <ul class="tools-cards">
${g.tools.map(([id, line]) => toolCard(id, line)).join('\n')}
  </ul>
</section>`).join('\n')}
<section class="tools-more" aria-labelledby="tools-more-h">
  <h2 id="tools-more-h">More tools</h2>
  <ul class="tools-more-list">
${TOOLS_DOOR.more.map(moreItem).join('\n')}
  </ul>
</section>
</div>
<!-- front-door:end -->`;
const doorFile = path.join(root, 'home/index.html');
const doorOriginal = fs.readFileSync(doorFile, 'utf8');
const door = doorOriginal.replace(/<!-- front-door:start -->[\s\S]*?<!-- front-door:end -->/, () => toolsMarkup);

// /models/: the character-select device over two classes. Each tool is a full card (art, name, line, Open) written as a plain list;
// assets/front-door-device.js turns the lists into the device.
const CLASSES = [
  { id: 'models', label: ROOMS.model, short: 'Models', tools: featuredFirst(inRoom('model').filter(t => t.source !== 'energy')) },
  { id: 'energy', label: 'Energy', short: 'Energy', tools: current.filter(t => t.source === 'energy') },
];
const doorCard = tool => {
  const href = escape(toolHref(tool));
  return `    <li class="door-card" data-id="${escape(tool.id)}">
      <a class="door-art" href="${href}" tabindex="-1" aria-hidden="true">${sketch(tool.route)}</a>
      <div class="door-body">
        <h3 class="door-name">${escape(tool.method)}</h3>
        <p class="door-line">${escape(tool.description)}</p>
        <a class="door-open" href="${href}" aria-label="Open ${escape(tool.method)}">Open</a>
      </div>
    </li>`;
};
const doorClass = cls => `<section class="door-class" id="${cls.id}" data-class="${cls.id}" data-label="${escape(cls.label)}" data-short="${escape(cls.short)}" aria-labelledby="${cls.id}-h">
  <header class="door-head"><h2 id="${cls.id}-h">${escape(cls.label)}</h2></header>
  <ul class="door-list">
${cls.tools.map(doorCard).join('\n')}
  </ul>
</section>`;
const modelsMarkup = `<!-- front-door:start -->
<div class="door-rooms" data-door-rooms>
${CLASSES.map(doorClass).join('\n')}
</div>
<p class="door-foot"><a href="/">Tools</a></p>
<script src="/assets/front-door-device.js"></script>
<!-- front-door:end -->`;
const modelsFile = path.join(root, 'models/index.html');
const modelsOriginal = fs.existsSync(modelsFile) ? fs.readFileSync(modelsFile, 'utf8') : '';
const models = modelsOriginal.replace(/<!-- front-door:start -->[\s\S]*?<!-- front-door:end -->/, () => modelsMarkup);
const pageFile = path.join(root, 'explore/index.html');
const pageOriginal = fs.readFileSync(pageFile, 'utf8');
const page = pageOriginal.replace(/<!-- suite-catalog:start -->[\s\S]*?<!-- suite-catalog:end -->/, markup);
let stale = false;
for (const [file, previous, next] of [[moduleFile, original, moduleSource], [pageFile, pageOriginal, page], [doorFile, doorOriginal, door], [modelsFile, modelsOriginal, models]]) {
  if (previous === next) continue;
  if (check) { console.error(`Catalogue is stale: ${path.relative(root, file)}`); stale = true; }
  else fs.writeFileSync(file, next);
}
if (stale) process.exitCode = 1;
else console.log(`Catalogue ${check ? 'verified' : 'generated'}: ${current.length} current, ${SUITE_CATALOG.length - current.length} archived.`);
