import { findFigures, TYPES, SUITE_CATALOG, DEFAULT_FILTERS, parseFilters, filtersToSearch, filterCatalog, normaliseText, searchHref } from './suite-catalog.js';
import {findExamples,workedDecisions} from './decision-examples.js';
import { FAVOURITE_PREFIX, readFavourites, writeFavourite, applyFavouriteChanges } from './catalogue-favourites.js';

const form = document.querySelector('[data-explore-form]');
const search = form.elements.q;
const type = form.elements.type;
const maturity = form.elements.maturity;
const domain = form.elements.domain;
const title = document.querySelector('.explore-intro h1');
const description = document.querySelector('.explore-intro p');
const tour = document.querySelector('.model-tour');
const defaultIntro = [title.textContent, description.textContent, search.placeholder];
const collections = {
  model: ['Models', 'See how a system reacts to a change.', 'Try feedback or team boundaries'],
  workshop: ['Workshops', 'Make decisions together.', 'Try a premortem or group estimates'],
  scaffold: ['Workbenches', 'Find a new angle on a problem.', 'Try reframing or constraints'],
};
const rows = [...document.querySelectorAll('[data-catalog-id]')];
const count = document.querySelector('[data-result-count]');
const library = document.querySelector('.catalogue-library');
const libraryText = normaliseText(library.textContent + ' diagrams figures product thinking gallery strategy brief DSL Markdown');
const decisions = document.querySelector('.explore-decisions');
const exampleRow = decisions.firstElementChild;
const empty = document.querySelector('[data-empty-results]');
const clear = form.querySelector('[data-clear-filters]');
const archived = document.querySelector('[data-archive-list]');
const emptyClear = document.querySelector('[data-empty-clear]');
const favouritesOnly = document.createElement('button');
favouritesOnly.type = 'button';
favouritesOnly.className = 'explore-favourites-filter';
favouritesOnly.dataset.favouritesOnly = '';
favouritesOnly.textContent = 'Favourites only';
const toggle = form.querySelector('.explore-toggle');
const choices = form.querySelector('.explore-filter-row');
choices.append(favouritesOnly);
const phone = matchMedia('(max-width: 760px)');
function showChoices(open) {
  toggle.hidden = !phone.matches;
  choices.hidden = phone.matches && !open;
  toggle.setAttribute('aria-expanded', String(!choices.hidden));
}
toggle.addEventListener('click', () => showChoices(choices.hidden));
phone.addEventListener('change', () => showChoices(choices.contains(document.activeElement)));
showChoices(false);
const favouriteStatus = document.createElement('p');
favouriteStatus.className = 'explore-favourite-status';
favouriteStatus.dataset.favouriteStatus = '';
favouriteStatus.setAttribute('role', 'status');
form.append(favouriteStatus);
const ids = SUITE_CATALOG.map(tool => tool.id);
const toolsById = new Map(SUITE_CATALOG.map(tool => [tool.id, tool]));
let filters = parseFilters(location.search);
let editingSearch = false;
let savedFavourites = new Set();
let favourites = new Set();
let readFailed = false;
const temporaryChanges = new Map();

function refreshFavourites() {
  try { savedFavourites = readFavourites(localStorage, ids); readFailed = false; }
  catch { readFailed = true; }
  favourites = applyFavouriteChanges(savedFavourites, temporaryChanges);
}

function showFavouriteStatus(message = '') {
  favouriteStatus.textContent = temporaryChanges.size
    ? 'The tool cannot save favourite changes. They apply only in this tab.'
    : readFailed ? 'The tool cannot read saved favourites. They are not available in this tab.'
    : message;
}

for (const row of rows) {
  // A favourite needs JavaScript. Create its control only when it works.
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'explore-favourite';
  button.dataset.favouriteToggle = '';
  const star = document.createElement('span');
  star.setAttribute('aria-hidden','true');
  button.append(star);
  row.append(button);
  row.classList.add('has-favourite-control');
  button.addEventListener('click', () => {
    const id = row.dataset.catalogId;
    const selected = !favourites.has(id);
    try {
      writeFavourite(localStorage, id, selected);
      if (selected) savedFavourites.add(id); else savedFavourites.delete(id);
      temporaryChanges.delete(id);
      refreshFavourites();
    } catch {
      temporaryChanges.set(id, selected);
      favourites = applyFavouriteChanges(savedFavourites, temporaryChanges);
    }
    render();
    showFavouriteStatus(`${selected ? 'Added' : 'Removed'} ${toolsById.get(id).method} ${selected ? 'to' : 'from'} favourites. Saved in this browser.`);
  });
}

// Volvelle opens the visual library. It has no tool ID, maturity or star of its own.
function showLibrary({ q, domain, type, maturity, favourites }) {
  if (favourites || maturity || (domain && domain !== 'product') || (type && type !== 'artefact')) return false;
  return normaliseText(q).trim().split(/\s+/).every(term => libraryText.includes(term));
}

function render() {
  const focusedRow = document.activeElement?.closest('[data-catalog-id]');
  const matches = filterCatalog(filters, SUITE_CATALOG, favourites);
  const visible = new Set(matches.map(tool => tool.id));
  for (const row of rows) {
    const id = row.dataset.catalogId;
    row.hidden = !visible.has(id);
    if (!row.hidden) row.querySelector('a').href = searchHref(toolsById.get(id), filters.q, location.hostname);
    const button = row.querySelector('[data-favourite-toggle]');
    if (button) {
      const selected = favourites.has(id);
      const label = `${selected ? 'Remove' : 'Add'} ${toolsById.get(id).method} ${selected ? 'from' : 'to'} favourites`;
      button.setAttribute('aria-pressed', String(selected));
      button.setAttribute('aria-label', label);
      button.title = label;
      button.firstElementChild.textContent = selected ? '★' : '☆';
    }
  }
  // The disclosure remains useful without JS; filtering makes it one result list.
  archived.open = filters.maturity === 'archived';
  archived.hidden = filters.maturity !== 'archived';
  library.hidden = !showLibrary(filters);
  const [heading, intro, placeholder] = collections[filters.type] || defaultIntro;
  if (title.textContent !== heading) {
    title.textContent = heading;
    description.textContent = intro;
    search.placeholder = placeholder;
    document.title = heading + ' — Matthew Garner';
  }
  tour.hidden = filters.type !== 'model' || Boolean(filters.domain || filters.favourites || filters.maturity || filters.q.trim());
  // Keep a route into the examples when browsing. Show specific cases
  // when searching, after tools, so a name still leads to its editor.
  const filtered = filters.domain || filters.type || filters.favourites || filters.maturity;
  const figures = filtered ? [] : findFigures(filters.q);
  const cases = filtered ? [] : filters.q.trim() ? findExamples(filters.q).filter(c=>!figures.some(f=>f.href===c.href)) : [workedDecisions];
  decisions.hidden = !cases.length && !figures.length;
  decisions.replaceChildren(...[...figures,...cases].map(item => {
    const row = exampleRow.cloneNode(true);
    row.querySelector('a').href = item.href;
    row.querySelector('h2').textContent = item.title;
    row.querySelector('p').textContent = item.detail;
    row.querySelector('.explore-meta').textContent = figures.includes(item) ? 'Figure' : item.href===workedDecisions.href ? 'Multi-part decision' : 'Worked example';
    return row;
  }));
  const counts = [];
  if(matches.length){
    const unit = filters.type
      ? (matches.length === 1 ? TYPES[filters.type] : type.selectedOptions[0].text).toLowerCase()
      : (matches.length === 1 ? 'tool' : 'tools');
    counts.push(matches.length+' '+unit);
  }
  if(figures.length) counts.push(figures.length+(figures.length===1?' figure':' figures'));
  if(filters.q.trim() && cases.length) counts.push(cases.length+(cases.length===1?' example':' examples'));
  if(!counts.length && !library.hidden) counts.push('1 library');
  count.textContent = counts.join(' · ') || '0 tools';
  empty.hidden = counts.length !== 0;
  clear.disabled = Object.keys(DEFAULT_FILTERS).every(key => !filters[key]);
  favouritesOnly.setAttribute('aria-pressed', String(Boolean(filters.favourites)));
  const selected = [domain, type, maturity].filter(select => select.value).map(select => select.selectedOptions[0].text);
  if (filters.favourites) selected.push('Favourites');
  toggle.textContent = selected.length ? 'Filters (' + selected.length + ') · ' + selected.join(' · ') : 'Filters';
  const noFavourites = filters.favourites && favourites.size === 0;
  empty.querySelector('p').textContent = noFavourites
    ? readFailed ? 'No favourites are available in this tab.' : 'No favourites yet. Use the star beside a tool to keep it here.'
    : filters.favourites ? 'No favourites match these filters.' : 'No tools match these filters.';
  emptyClear.textContent = noFavourites ? 'Browse all tools' : 'Clear filters';
  if (focusedRow?.hidden) {
    const index = rows.indexOf(focusedRow);
    const neighbour = rows.slice(index + 1).find(row => !row.hidden) || rows.slice(0, index).reverse().find(row => !row.hidden);
    const next = neighbour?.querySelector('[data-favourite-toggle]') || (choices.hidden ? toggle : favouritesOnly);
    next.focus();
  }
}

function restoreControls() {
  search.value = filters.q;
  domain.value = filters.domain;
  type.value = filters.type;
  maturity.value = filters.maturity;
}

function update(next, replace = false) {
  filters = next;
  const url = `${location.pathname}${filtersToSearch(filters, location.search)}${location.hash}`;
  const current = `${location.pathname}${location.search}${location.hash}`;
  if (url !== current) {
    // Filtering still works in restricted embeds where history is unavailable.
    try { history[replace ? 'replaceState' : 'pushState'](null, '', url); } catch {}
  }
  render();
}

search.addEventListener('input', () => {
  // One entry per editing session, not one Back press per letter.
  update({ ...filters, q: search.value }, editingSearch);
  editingSearch = true;
});
search.addEventListener('blur', () => { editingSearch = false; });
for (const select of [domain, type, maturity]) select.addEventListener('change', () => {
  editingSearch = false;
  update({ ...filters, [select.name]: select.value });
});
function reset() {
  editingSearch = false;
  filters = { ...DEFAULT_FILTERS };
  restoreControls();
  showChoices(false);
  update(filters);
  search.focus();
}
clear.addEventListener('click', reset);
emptyClear.addEventListener('click', reset);
favouritesOnly.addEventListener('click', () => {
  editingSearch = false;
  update({ ...filters, favourites: filters.favourites ? '' : '1' });
});
form.addEventListener('submit', event => { event.preventDefault(); search.blur(); });
addEventListener('popstate', () => {
  editingSearch = false;
  filters = parseFilters(location.search);
  restoreControls();
  render();
});
addEventListener('storage', event => {
  if (event.key !== null && !event.key.startsWith(FAVOURITE_PREFIX)) return;
  try { if (event.storageArea && event.storageArea !== localStorage) return; } catch {}
  refreshFavourites();
  render();
  showFavouriteStatus('Favourites updated from another tab.');
});
refreshFavourites();
restoreControls();
render();
showFavouriteStatus();
form.hidden = false;
