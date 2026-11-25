// The house book: every joke, name and table line the generators use.
// Three layers, later ones win table by table:
//   1. data/house.json, shipped with the app
//   2. a shared source the cast keeps (a JSON file or a published spreadsheet), if set
//   3. edits made on this device
// Plus, per device: Cut/Love marks, Clean/Bar tone, and no-repeat decks for the night.
import { escapeHtml, randomInt, shuffle, storage } from './util.js';

const NIGHT = 12 * 60 * 60 * 1000; // decks reset after this long: a new show

let house = { tables: {} };
let shared = storage.read('book-shared', null); // { url, auto, fetched, tables }
let edits = storage.read('book-edits', {}); // key → lines
let marks = storage.read('book-marks', {}); // `${key}\n${text}` → { love, cut }
let settings = { tone: 'clean', initials: '', ...storage.read('book-settings', {}) };
let decks = storage.read('book-decks', { started: Date.now(), decks: {} });
const listeners = new Set();

export const onBookChange = (fn) => listeners.add(fn);
const changed = () => listeners.forEach((fn) => fn());

export function setHouse(json) {
  house = json?.tables ? json : { tables: {} };
}

/* Reading */

export const tableKeys = () => Object.keys(house.tables);
export const tableInfo = (key) => house.tables[key] ?? { label: key, group: 'Other', hint: '', lines: [] };

export function source(key) {
  if (edits[key]) return 'device';
  if (shared?.tables?.[key]) return 'shared';
  return 'app';
}

// Every line in the table, cut ones included (the editor shows them).
export function allLines(key) {
  return edits[key] ?? shared?.tables?.[key] ?? house.tables[key]?.lines ?? [];
}

const markKey = (key, text) => `${key}\n${text}`;
export const markOf = (key, text) => marks[markKey(key, text)] ?? {};

// The lines the generators may use right now.
export function lines(key) {
  return allLines(key).filter((l) => l.text?.trim() && !l.cut && !markOf(key, l.text).cut && (l.tone !== 'bar' || settings.tone === 'bar'));
}

export const texts = (key) => lines(key).map((l) => l.text);

/* Drawing: shuffled decks, so nothing repeats in a night until a table runs out. */

function deckFor(key) {
  if (Date.now() - decks.started > NIGHT) decks = { started: Date.now(), decks: {} };
  const available = texts(key);
  let deck = (decks.decks[key] ?? []).filter((t) => available.includes(t));
  if (!deck.length) deck = shuffle(available);
  decks.decks[key] = deck;
  return deck;
}

export function draw(key) {
  const deck = deckFor(key);
  const text = deck.shift();
  storage.write('book-decks', decks);
  if (text === undefined) return null;
  return { key, text, line: allLines(key).find((l) => l.text === text) };
}

export const drawText = (key, fallback = '') => draw(key)?.text ?? fallback;

// Several different lines at once (a tavern's two regulars).
export function drawMany(key, count) {
  const out = [];
  for (let i = 0; i < count; i++) {
    const next = draw(key);
    if (!next || out.some((o) => o.text === next.text)) break;
    out.push(next);
  }
  return out;
}

export function newNight() {
  decks = { started: Date.now(), decks: {} };
  storage.write('book-decks', decks);
}

// A drawn line in the page, with its table attached for Cut / Love.
export function lineHtml(drawn, html) {
  if (!drawn) return html ?? '';
  return `<span class="book-line" tabindex="0" data-book="${escapeHtml(drawn.key)}" data-text="${escapeHtml(drawn.text)}">${html ?? escapeHtml(drawn.text)}</span>`;
}

// Roll on a whole table, however long it is (wild magic: d15 if there are 15 lines).
export function rollOnTable(key) {
  const list = texts(key);
  if (!list.length) return null;
  const value = 1 + randomInt(list.length);
  return { key, text: list[value - 1], value, size: list.length };
}

/* Marks */

export function mark(key, text, kind) {
  const id = markKey(key, text);
  const current = marks[id] ?? {};
  if (kind === 'love') current.love = (current.love ?? 0) + 1;
  if (kind === 'cut') current.cut = true;
  if (kind === 'uncut') delete current.cut;
  marks[id] = current;
  if (!current.love && !current.cut) delete marks[id];
  storage.write('book-marks', marks);
  changed();
}

export function markList() {
  return Object.entries(marks).map(([id, m]) => {
    const [key, text] = id.split('\n');
    return { key, label: tableInfo(key).label, text, love: m.love ?? 0, cut: Boolean(m.cut) };
  });
}

export function clearMarks() {
  marks = {};
  storage.write('book-marks', marks);
  changed();
}

/* Editing on this device */

export function saveTable(key, newLines) {
  edits[key] = newLines.filter((l) => l.text?.trim() || l.cut);
  storage.write('book-edits', edits);
  changed();
}

export function resetTable(key) {
  delete edits[key];
  storage.write('book-edits', edits);
  changed();
}

export function resetAllEdits() {
  edits = {};
  storage.write('book-edits', edits);
  changed();
}

export const editedTables = () => Object.keys(edits);

/* Settings */

export const getSetting = (name) => settings[name];
export function setSetting(name, value) {
  settings[name] = value;
  storage.write('book-settings', settings);
  changed();
}

/* Sharing: export, import, and a shared source the whole cast can refresh from */

const FIELDS = ['text', 'by', 'tone', 'cut', 'was', 'skills', 'art', 'colour'];
const cleanLine = (l) => Object.fromEntries(FIELDS.filter((f) => l[f] !== undefined && l[f] !== '').map((f) => [f, l[f]]));

export function exportBook({ onlyEdits = false } = {}) {
  const keys = onlyEdits ? editedTables() : tableKeys();
  return {
    app: 'Comedians in a Dungeon',
    exported: new Date().toISOString(),
    tables: Object.fromEntries(keys.map((k) => [k, allLines(k).map(cleanLine)])),
  };
}

const csvCell = (value) => (/[",\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value);
export function exportCsv() {
  const rows = [['table', 'text', 'by', 'tone', 'cut']];
  for (const key of tableKeys()) {
    for (const l of allLines(key)) rows.push([key, l.text ?? '', l.by ?? '', l.tone ?? '', l.cut ? 'yes' : '']);
  }
  return rows.map((r) => r.map((v) => csvCell(String(v))).join(',')).join('\n');
}

function parseCsv(text) {
  const rows = [];
  let row = [''];
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') { row[row.length - 1] += '"'; i++; }
      else if (ch === '"') quoted = false;
      else row[row.length - 1] += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ',') row.push('');
    else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i++;
      rows.push(row);
      row = [''];
    } else row[row.length - 1] += ch;
  }
  if (row.length > 1 || row[0]) rows.push(row);
  return rows;
}

// Accepts our JSON export or a spreadsheet with columns table, text, by, tone, cut.
export function readBookFile(text) {
  const trimmed = text.trim();
  let tables = {};
  if (trimmed.startsWith('{')) {
    const json = JSON.parse(trimmed);
    for (const [key, list] of Object.entries(json.tables ?? {})) {
      if (Array.isArray(list)) tables[key] = list.map((l) => (typeof l === 'string' ? { text: l } : cleanLine(l))).filter((l) => l.text);
    }
  } else {
    const [header, ...rows] = parseCsv(trimmed);
    const col = (name) => header.findIndex((h) => h.trim().toLowerCase() === name);
    const [t, x, b, tone, cut] = ['table', 'text', 'by', 'tone', 'cut'].map(col);
    if (t < 0 || x < 0) throw new Error('The spreadsheet needs “table” and “text” columns.');
    for (const r of rows) {
      const key = r[t]?.trim();
      const lineText = r[x]?.trim();
      if (!key || !lineText) continue;
      const entry = { text: lineText };
      if (b >= 0 && r[b]?.trim()) entry.by = r[b].trim();
      if (tone >= 0 && r[tone]?.trim().toLowerCase() === 'bar') entry.tone = 'bar';
      if (cut >= 0 && /^(yes|y|x|true|1)$/i.test(r[cut]?.trim() ?? '')) entry.cut = 'Cut in the shared list';
      (tables[key] ??= []).push(entry);
    }
  }
  // Keep app-provided extras (skills, card art) for lines that already exist.
  for (const [key, list] of Object.entries(tables)) {
    const known = new Map((house.tables[key]?.lines ?? []).map((l) => [l.text, l]));
    tables[key] = list.map((l) => ({ ...cleanLine(known.get(l.text) ?? {}), ...l }));
  }
  const unknown = Object.keys(tables).filter((k) => !house.tables[k]);
  for (const key of unknown) delete tables[key];
  return { tables, unknown };
}

export function importBook(tables) {
  for (const [key, list] of Object.entries(tables)) edits[key] = list;
  storage.write('book-edits', edits);
  changed();
}

export const sharedSource = () => shared;

export function setSharedSource(url, auto) {
  const sameList = shared?.url === url;
  shared = url ? { ...(sameList ? shared : {}), url, auto } : null;
  storage.write('book-shared', shared);
  changed();
}

export async function refreshShared() {
  if (!shared?.url) throw new Error('No shared list set.');
  const response = await fetch(shared.url, { cache: 'no-store' });
  if (!response.ok) throw new Error(`The shared list answered ${response.status}.`);
  const { tables, unknown } = readBookFile(await response.text());
  shared = { ...shared, tables, fetched: new Date().toISOString() };
  storage.write('book-shared', shared);
  changed();
  return { tables: Object.keys(tables).length, unknown };
}

// On start: pull the shared list if the DM asked for that, at most once an hour.
export function refreshSharedIfDue() {
  if (!shared?.url || !shared.auto) return;
  if (shared.fetched && Date.now() - Date.parse(shared.fetched) < 60 * 60 * 1000) return;
  refreshShared().catch(() => {});
}
