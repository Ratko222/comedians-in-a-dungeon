import { decorativeImage } from './art.js';
import { data, loadEntryText } from './data.js';
import { linkDiceInText } from './dice.js';
import { $, $$, escapeHtml, parseCR, storage } from './util.js';

const PAGE_SIZE = 150;

const FILTER_ORDER = {
  Level: ['Cantrip', '1', '2', '3', '4', '5', '6', '7', '8', '9'],
  Rarity: ['Common', 'Uncommon', 'Rare', 'Very Rare', 'Legendary', 'Artifact', 'Varies'],
  Size: ['Tiny', 'Small', 'Medium', 'Large', 'Huge', 'Gargantuan', 'Subrace'],
};

// Short tag shown on the right of each result.
const RESULT_TAGS = {
  spells: (e) => (e.filters.Level === 'Cantrip' ? 'Cantrip' : `Lvl ${e.filters.Level}`),
  monsters: (e) => `CR ${e.filters.CR}`,
  'magic-items': (e) => e.filters.Rarity,
  equipment: (e) => e.sort?.Cost ?? '',
  features: (e) => `Lvl ${e.filters.Level}`,
};

const state = {
  category: 'all',
  filters: {},
  sortBy: '',
  shown: PAGE_SIZE,
  current: null,
  saved: new Set(storage.read('saved-entries', [])),
};

const categoryLabel = (id) => data.categories.find((c) => c.id === id)?.label ?? id;
const countIn = (category) => data.entries.filter((e) => e.category === category).length;
const query = () => $('#search-input').value.trim().toLowerCase();
const fullText = () => $('#full-text').checked;

function entriesInCategory() {
  if (state.category === 'all') return data.entries;
  if (state.category === 'saved') return data.entries.filter((e) => state.saved.has(e.key));
  return data.entries.filter((e) => e.category === state.category);
}

const plainText = (html) =>
  html
    .replace(/<[^>]+>/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&#x27;|&#39;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/\s+/g, ' ');

function sortFilterValues(name, values) {
  if (name === 'CR') return values.sort((a, b) => parseCR(a) - parseCR(b));
  const order = FILTER_ORDER[name];
  if (order) {
    const rank = (v) => (order.includes(v) ? order.indexOf(v) : order.length);
    return values.sort((a, b) => rank(a) - rank(b) || a.localeCompare(b));
  }
  return values.sort();
}

function matchingEntries() {
  const q = query();
  let results = entriesInCategory().filter((entry) =>
    Object.entries(state.filters).every(([name, value]) => [].concat(entry.filters?.[name]).includes(value)),
  );

  if (q) {
    const words = q.split(/\s+/);
    const searchText = fullText() && data.entries[0]?.html !== undefined;
    const scored = [];
    for (const entry of results) {
      let score = 0;
      if (entry.searchName === q) score = 100;
      else if (entry.searchName.startsWith(q)) score = 80;
      else if (words.every((w) => entry.searchName.includes(w))) score = 60;
      else if (searchText) {
        entry.searchText ??= plainText(entry.html).toLowerCase();
        if (words.every((w) => entry.searchText.includes(w))) score = 20;
      }
      if (score) scored.push([score, entry]);
    }
    return scored.sort((a, b) => b[0] - a[0] || a[1].searchName.localeCompare(b[1].searchName)).map(([, e]) => e);
  }

  if (state.sortBy) {
    const key = state.sortBy;
    results = [...results].sort((a, b) => {
      const x = a.sort?.[key];
      const y = b.sort?.[key];
      const byValue = typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y), undefined, { numeric: true });
      return byValue || a.searchName.localeCompare(b.searchName);
    });
  }
  return results;
}

function highlight(text, q) {
  const at = q ? text.toLowerCase().indexOf(q) : -1;
  if (at < 0) return escapeHtml(text);
  return `${escapeHtml(text.slice(0, at))}<mark>${escapeHtml(text.slice(at, at + q.length))}</mark>${escapeHtml(text.slice(at + q.length))}`;
}

function renderCategories() {
  const buttons = [
    ['all', 'All', data.entries.length],
    ['saved', 'Saved', state.saved.size],
    ...data.categories.map((c) => [c.id, c.label, countIn(c.id)]),
  ];
  $('#category-bar').innerHTML = buttons
    .map(([id, label, count]) => `<button data-category="${id}" aria-pressed="${id === state.category}">${escapeHtml(label)} <span>${count}</span></button>`)
    .join('');
}

function renderFilters() {
  const pool = state.category === 'all' || state.category === 'saved' ? [] : entriesInCategory();
  const options = {};
  for (const entry of pool) {
    for (const [name, value] of Object.entries(entry.filters ?? {})) {
      for (const v of [].concat(value)) (options[name] ??= new Set()).add(v);
    }
  }

  let html = Object.entries(options)
    .map(([name, values]) => {
      const items = sortFilterValues(name, [...values])
        .map((v) => `<option value="${escapeHtml(v)}"${state.filters[name] === v ? ' selected' : ''}>${escapeHtml(name)}: ${escapeHtml(v)}</option>`)
        .join('');
      return `<select data-filter="${escapeHtml(name)}" aria-label="${escapeHtml(name)}"><option value="">${escapeHtml(name)}: any</option>${items}</select>`;
    })
    .join('');

  const sortKeys = Object.keys(pool[0]?.sort ?? {});
  if (sortKeys.length) {
    const items = sortKeys.map((k) => `<option value="${escapeHtml(k)}"${state.sortBy === k ? ' selected' : ''}>Sort: ${escapeHtml(k)}</option>`).join('');
    html += `<select id="sort-by" aria-label="Sort"><option value="">Sort: name</option>${items}</select>`;
  }

  const active = Object.keys(state.filters).length || state.sortBy;
  html += `<button class="text-button" id="clear-filters"${active ? '' : ' hidden'}>Clear</button><span class="result-count" id="result-count"></span>`;
  $('#filter-bar').innerHTML = html;
}

function renderResults() {
  const results = matchingEntries();
  const q = query();
  const showCategory = state.category === 'all' || state.category === 'saved';
  $('#result-count').textContent = `${results.length.toLocaleString()} result${results.length === 1 ? '' : 's'}`;

  if (!results.length) {
    $('#results').innerHTML = `<li class="empty-state">${
      state.category === 'saved' ? 'Nothing saved yet. Press ☆ on any entry to keep it here.' : 'No matches. Try fewer words, or tick Full text.'
    }${decorativeImage(state.category === 'saved' ? 'mimic_chest' : 'mushroom_folk', 'empty-state__art')}</li>`;
    return;
  }

  const items = results.slice(0, state.shown).map((entry) => {
    const tag = showCategory ? categoryLabel(entry.category) : (RESULT_TAGS[entry.category]?.(entry) ?? '');
    const current = entry === state.current ? ' aria-current="true"' : '';
    return `<li><a class="result" href="#${entry.key}"${current}>
      <span class="result__name">${highlight(entry.name, q)}</span>
      <span class="result__tag">${escapeHtml(tag)}</span>
      <span class="result__summary">${escapeHtml(entry.summary)}</span>
    </a></li>`;
  });
  if (results.length > state.shown) {
    items.push(`<li><button class="show-more" id="show-more">Show more (${results.length - state.shown} left)</button></li>`);
  }
  $('#results').innerHTML = items.join('');
}

function setCategory(category) {
  Object.assign(state, { category, filters: {}, sortBy: '', shown: PAGE_SIZE });
  renderCategories();
  renderFilters();
  renderResults();
  document.body.classList.remove('is-reading');
}

export async function showEntry(entry) {
  state.current = entry;
  const isSaved = state.saved.has(entry.key);
  $('#entry').innerHTML = `
    <div class="entry-bar">
      <button class="button button--small back-button" id="back-to-results">← List</button>
      <span>${escapeHtml(categoryLabel(entry.category))}</span>
      <button class="button button--small save-button" id="save-entry" aria-pressed="${isSaved}">${isSaved ? '★ Saved' : '☆ Save'}</button>
    </div>
    <h2 class="entry-title">${escapeHtml(entry.name)}</h2>
    <p class="entry-summary">${escapeHtml(entry.summary)}</p>
    <div class="entry-body">${entry.html ?? '<p class="hint">Loading…</p>'}</div>`;
  $('#entry-panel').scrollTop = 0;
  document.body.classList.add('is-reading');
  for (const link of $$('#results .result')) link.setAttribute('aria-current', link.getAttribute('href') === `#${entry.key}`);

  if (entry.html === undefined) {
    await loadEntryText();
    if (state.current !== entry) return;
    $('#entry .entry-body').innerHTML = entry.html;
  }
  linkDiceInText($('#entry .entry-body'), entry.name);
}

export function showSearchHome() {
  state.current = null;
  document.body.classList.remove('is-reading');
  const tiles = data.categories
    .map((c) => `<button data-category="${c.id}"><strong>${countIn(c.id)}</strong><span>${escapeHtml(c.label)}</span></button>`)
    .join('');
  $('#entry').innerHTML = `
    <div class="search-home__cast">
      ${decorativeImage('goblin_thief')}${decorativeImage('owlbear')}${decorativeImage('mimic_chest')}
    </div>
    <h2 class="entry-title">The whole rulebook, minus the heavy lifting</h2>
    <p class="entry-summary">${data.entries.length.toLocaleString()} spells, monsters, items, classes and rules from the free 5e SRD. Dice in the text are tappable: try any monster.</p>
    <div class="category-tiles">${tiles}</div>`;
}

function toggleSaved(button) {
  const key = state.current.key;
  if (state.saved.has(key)) state.saved.delete(key);
  else state.saved.add(key);
  storage.write('saved-entries', [...state.saved]);
  const isSaved = state.saved.has(key);
  button.setAttribute('aria-pressed', isSaved);
  button.textContent = isSaved ? '★ Saved' : '☆ Save';
  renderCategories();
}

export function initSearch() {
  let typingTimer;

  $('#category-bar').addEventListener('click', (event) => {
    const button = event.target.closest('[data-category]');
    if (button) setCategory(button.dataset.category);
  });

  $('#filter-bar').addEventListener('change', (event) => {
    const select = event.target;
    if (select.id === 'sort-by') state.sortBy = select.value;
    else if (select.dataset.filter) {
      if (select.value) state.filters[select.dataset.filter] = select.value;
      else delete state.filters[select.dataset.filter];
    }
    state.shown = PAGE_SIZE;
    $('#clear-filters').hidden = !Object.keys(state.filters).length && !state.sortBy;
    renderResults();
  });

  $('#filter-bar').addEventListener('click', (event) => {
    if (event.target.id !== 'clear-filters') return;
    state.filters = {};
    state.sortBy = '';
    renderFilters();
    renderResults();
  });

  $('#search-input').addEventListener('input', () => {
    clearTimeout(typingTimer);
    typingTimer = setTimeout(() => {
      state.shown = PAGE_SIZE;
      renderResults();
    }, 120);
  });

  $('#search-input').addEventListener('keydown', (event) => {
    const first = $('#results .result');
    if (event.key === 'Enter' && first) location.hash = first.getAttribute('href').slice(1);
  });

  $('#full-text').addEventListener('change', async () => {
    if (fullText()) await loadEntryText();
    renderResults();
  });

  $('#results').addEventListener('click', (event) => {
    if (event.target.id !== 'show-more') return;
    state.shown += PAGE_SIZE;
    renderResults();
  });

  $('#entry').addEventListener('click', (event) => {
    const button = event.target.closest('button');
    if (!button) return;
    if (button.dataset.category) setCategory(button.dataset.category);
    else if (button.id === 'back-to-results') document.body.classList.remove('is-reading');
    else if (button.id === 'save-entry' && state.current) toggleSaved(button);
  });

  document.addEventListener('keydown', (event) => {
    if (event.key !== '/' || /INPUT|SELECT|TEXTAREA/.test(document.activeElement.tagName)) return;
    event.preventDefault();
    location.hash = 'search';
    setTimeout(() => $('#search-input').focus());
  });

  renderCategories();
  renderFilters();
  renderResults();
}
