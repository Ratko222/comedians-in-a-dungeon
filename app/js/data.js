import { setHouse } from './book.js';
import { escapeHtml } from './util.js';

// Loaded once at startup. The rules text is large, so it arrives separately in the background.
export const data = {
  rules: null,
  categories: [],
  entries: [],
  byKey: new Map(),
};

let textRequest = null;

const fetchJson = (path) =>
  window.__OFFLINE__?.data?.[path] ? Promise.resolve(window.__OFFLINE__.data[path]) : fetch(path).then((response) => {
    if (!response.ok) throw new Error(`${path}: ${response.status}`);
    return response.json();
  });

const entryKey = (category, id) => `${category}--${id}`;

export async function loadData() {
  const [rules, index, house] = await Promise.all([fetchJson('data/rules.json'), fetchJson('data/compendium-index.json'), fetchJson('data/house.json')]);
  setHouse(house);
  data.rules = rules;
  data.categories = index.categories;
  data.entries = index.entries;
  for (const entry of data.entries) {
    entry.key = entryKey(entry.category, entry.id);
    entry.searchName = entry.name.toLowerCase();
    data.byKey.set(entry.key, entry);
  }
}

// Resolves once every entry has its html.
export function loadEntryText() {
  textRequest ??= fetchJson('data/compendium-text.json').then((text) => {
    for (const entry of data.entries) entry.html = text[entry.key] ?? '';
  });
  return textRequest;
}

// Link to a compendium entry, or plain text if it doesn't exist.
export function entryLink(category, id, label) {
  const key = entryKey(category, id);
  return data.byKey.has(key) ? `<a href="#${key}">${escapeHtml(label)}</a>` : escapeHtml(label);
}
