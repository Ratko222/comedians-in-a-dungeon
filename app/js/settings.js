// Settings: the house book editor, sharing, Clean/Bar, and the crowd answer archive.
// Everything here changes this device only, unless a shared list is set.
import { countingAvailable, countingOn, setCounting } from './analytics.js';
import { archiveCsv, archivedShows, removeShow } from './archive.js';
import {
  allLines, clearMarks, editedTables, exportBook, exportCsv, getSetting, importBook, markList, markOf, mark, newNight,
  onBookChange, readBookFile, refreshShared, resetAllEdits, resetTable, saveTable, setSetting, setSharedSource,
  sharedSource, source, tableInfo, tableKeys,
} from './book.js';
import { lastBackup, makeBackup, readBackup, restoreBackup } from './backup.js';
import { loadTemplate, removeTemplate, saveTemplate } from './template-store.js';
import { $, $$, downloadFile, escapeHtml, storage } from './util.js';

const SOURCE_TEXT = {
  app: 'Using the app’s lines.',
  shared: 'Using the shared list.',
  device: 'Edited on this device. Reset to go back to the shared or app lines.',
};

let currentKey = null;
let working = []; // the table being edited, as line objects
let pendingHighlight = null; // a line to jump to once Settings opens

const stamp = () => new Date().toISOString().slice(0, 10);
const jsonFile = (value) => new Blob([JSON.stringify(value, null, 2)], { type: 'application/json' });
const csvFile = (text) => new Blob([`﻿${text}`], { type: 'text/csv' }); // BOM so Excel reads accents

/* Table picker */

function renderPicker() {
  const groups = new Map();
  for (const key of tableKeys()) {
    const info = tableInfo(key);
    if (!groups.has(info.group)) groups.set(info.group, []);
    groups.get(info.group).push(key);
  }
  const edited = new Set(editedTables());
  $('#table-picker').innerHTML = [...groups].map(([group, keys]) => `<optgroup label="${escapeHtml(group)}">${keys.map((key) => {
    const count = allLines(key).filter((l) => !l.cut).length;
    return `<option value="${escapeHtml(key)}"${key === currentKey ? ' selected' : ''}>${escapeHtml(tableInfo(key).label)} (${count})${edited.has(key) ? ' ✎' : ''}</option>`;
  }).join('')}</optgroup>`).join('');
}

function openTable(key, highlight) {
  currentKey = key;
  working = allLines(key).map((l) => ({ ...l }));
  renderPicker();
  renderLines(highlight);
}

/* Lines */

function lineRow(line, i) {
  const m = markOf(currentKey, line.text);
  const notes = [
    line.cut && `<span class="line-note line-note--cut">Cut: ${escapeHtml(line.cut)}</span>`,
    m.cut && '<span class="line-note line-note--cut">Cut during a show on this device</span>',
    m.love && `<span class="line-note line-note--love">♥ ${m.love}</span>`,
    line.was && `<span class="line-note">Was: “${escapeHtml(line.was)}”</span>`,
  ].filter(Boolean).join('');
  const cut = line.cut || m.cut;
  return `<li class="line-row${cut ? ' is-cut' : ''}" data-index="${i}">
    <textarea data-field="text" rows="1" aria-label="Line ${i + 1}">${escapeHtml(line.text ?? '')}</textarea>
    <div class="line-row__meta">
      <input data-field="by" value="${escapeHtml(line.by ?? '')}" placeholder="By" aria-label="Written by" size="8">
      <label class="line-row__bar"><input type="checkbox" data-field="bar"${line.tone === 'bar' ? ' checked' : ''}> Bar only</label>
      ${cut ? '<button class="text-button" data-act="restore">Restore</button>' : '<button class="text-button" data-act="cut">Cut</button>'}
      <button class="text-button line-row__delete" data-act="delete" aria-label="Delete line ${i + 1}">Delete</button>
      ${notes}
    </div>
  </li>`;
}

function renderLines(highlight) {
  const info = tableInfo(currentKey);
  $('#table-hint').textContent = info.hint ?? '';
  $('#table-source').textContent = SOURCE_TEXT[source(currentKey)];
  $('#reset-table').hidden = source(currentKey) !== 'device';
  const live = working.filter((l) => !l.cut && !markOf(currentKey, l.text).cut).length;
  $('#table-count').textContent = `${live} in use · ${working.length - live} cut`;
  // In use first, then cut ones, keeping each line's place in `working`.
  const order = working.map((l, i) => [l, i]).sort(([a], [b]) => Number(Boolean(a.cut || markOf(currentKey, a.text).cut)) - Number(Boolean(b.cut || markOf(currentKey, b.text).cut)));
  $('#line-list').innerHTML = order.map(([l, i]) => lineRow(l, i)).join('');
  $$('#line-list textarea').forEach(fitText);
  if (highlight) {
    const row = [...$$('#line-list .line-row')].find((r) => working[r.dataset.index]?.text === highlight);
    if (row) {
      row.classList.add('is-highlight');
      row.scrollIntoView({ block: 'center' });
    }
  }
}

// Line boxes grow with their text, so nothing hides behind a scrollbar on a phone.
function fitText(textarea) {
  textarea.style.height = 'auto';
  textarea.style.height = `${textarea.scrollHeight + 2}px`;
}

function commit() {
  saveTable(currentKey, working);
  $('#table-source').textContent = SOURCE_TEXT.device;
  $('#reset-table').hidden = false;
}

/* Sharing */

function status(id, text) {
  $(id).textContent = text;
}

async function importFile(file) {
  try {
    const { tables, unknown } = readBookFile(await file.text());
    const count = Object.keys(tables).length;
    if (!count) return status('#share-status', 'No tables found in that file.');
    importBook(tables);
    status('#share-status', `Imported ${count} table${count === 1 ? '' : 's'}${unknown.length ? `. Skipped unknown: ${unknown.join(', ')}` : ''}.`);
    openTable(currentKey);
  } catch (error) {
    status('#share-status', `Couldn’t read that file: ${error.message}`);
  }
}

function renderShared() {
  const shared = sharedSource();
  $('#shared-url').value = shared?.url ?? '';
  $('#shared-auto').checked = Boolean(shared?.auto);
  $('#shared-refresh').disabled = !shared?.url;
  status('#shared-status', shared?.fetched
    ? `Last refreshed ${new Date(shared.fetched).toLocaleString()} · ${Object.keys(shared.tables ?? {}).length} tables.`
    : shared?.url ? 'Not refreshed yet.' : '');
}

/* Feedback and archive */

function renderMarks() {
  const list = markList().sort((a, b) => b.love - a.love);
  $('#marks-list').innerHTML = list.length
    ? list.map((m) => `<li><span class="${m.cut ? 'is-cut' : ''}">${escapeHtml(m.text)}</span> <small>${escapeHtml(m.label)}${m.love ? ` · ♥ ${m.love}` : ''}${m.cut ? ' · cut' : ''}</small></li>`).join('')
    : '<li class="hint">Tap any generated line in Story, Places or the run sheet to Love or Cut it. The results collect here.</li>';
}

function renderArchive() {
  const shows = archivedShows();
  $('#archive-list').innerHTML = shows.length
    ? shows.map((s) => `<li><strong>${escapeHtml(new Date(s.date).toLocaleDateString())}</strong> ${escapeHtml(s.title ?? '')}
        <button class="text-button" data-remove-show="${escapeHtml(s.id)}">Delete</button>
        <ul>${s.answers.map((a) => `<li>${escapeHtml(a.prompt)} <strong>${escapeHtml(a.answer)}</strong></li>`).join('')}</ul></li>`).join('')
    : '<li class="hint">Answers typed into a show plan’s crowd prompts appear here, with the date.</li>';
}

function renderShow() {
  for (const button of $$('[data-tone]')) button.setAttribute('aria-pressed', button.dataset.tone === getSetting('tone'));
  $('#book-initials').value = getSetting('initials') ?? '';
}

/* The official character sheet */

async function renderTemplate() {
  const template = await loadTemplate();
  $('#template-status').textContent = template
    ? `Loaded: ${template.name}. Export PDF on the Hero tab fills it in.`
    : 'No sheet loaded: Export uses the app’s own sheets.';
  $('#template-remove').hidden = !template;
}

async function loadTemplateFile(file) {
  $('#template-status').textContent = 'Checking the PDF…';
  try {
    const bytes = await file.arrayBuffer();
    const { checkTemplate } = await import('./official-sheet.js');
    await checkTemplate(bytes);
    await saveTemplate(file.name, bytes);
    storage.write('export-style', 'official');
    $('#export-style').value = 'official';
    renderTemplate();
  } catch (error) {
    $('#template-status').textContent = error.message.startsWith('That PDF') ? error.message : `Couldn’t use that file: ${error.message}`;
  }
}

/* Backup */

let pendingRestore = null; // a backup read from a file, waiting for the second tap

function renderBackup() {
  const last = lastBackup();
  $('#backup-status').textContent = pendingRestore
    ? `Backup from ${new Date(pendingRestore.made).toLocaleString()} ready. Tap “Restore a backup” again to replace everything on this device with it.`
    : last ? `Last backup: ${new Date(last).toLocaleString()}.` : 'No backup made on this device yet.';
}

export function renderSettings() {
  renderTemplate();
  renderBackup();
  if (!currentKey || !tableKeys().includes(currentKey)) currentKey = tableKeys()[0];
  renderShow();
  renderShared();
  renderMarks();
  renderArchive();
  if (currentKey) openTable(currentKey, pendingHighlight);
  pendingHighlight = null;
}

// From a Cut / Love menu: jump straight to that line.
export function editLine(key, text) {
  currentKey = key;
  pendingHighlight = text;
  if (location.hash === '#settings') renderSettings();
  else location.hash = 'settings';
}

export function initSettings() {
  const counting = $('#counting-on');
  counting.checked = countingOn();
  counting.disabled = !countingAvailable();
  if (!countingAvailable()) counting.closest('label').append(' (only on the published site)');
  counting.addEventListener('change', () => setCounting(counting.checked));
  $('#table-picker').addEventListener('change', (event) => openTable(event.target.value));

  const list = $('#line-list');
  list.addEventListener('input', (event) => {
    const row = event.target.closest('.line-row');
    const field = event.target.dataset.field;
    if (!row || !field) return;
    const line = working[row.dataset.index];
    if (field === 'text') {
      line.text = event.target.value;
      fitText(event.target);
    }
    if (field === 'by') line.by = event.target.value.trim() || undefined;
    if (field === 'bar') line.tone = event.target.checked ? 'bar' : undefined;
    commit();
  });
  list.addEventListener('click', (event) => {
    const button = event.target.closest('[data-act]');
    if (!button) return;
    const i = Number(button.closest('.line-row').dataset.index);
    const line = working[i];
    if (button.dataset.act === 'delete') working.splice(i, 1);
    if (button.dataset.act === 'cut') line.cut = 'Cut on this device';
    if (button.dataset.act === 'restore') {
      delete line.cut;
      if (markOf(currentKey, line.text).cut) mark(currentKey, line.text, 'uncut');
    }
    commit();
    renderLines();
  });
  $('#add-line').addEventListener('click', () => {
    working.unshift({ text: '', by: getSetting('initials') || undefined });
    renderLines();
    $('#line-list textarea')?.focus();
  });
  $('#reset-table').addEventListener('click', () => {
    resetTable(currentKey);
    openTable(currentKey);
  });

  // The show
  for (const button of $$('[data-tone]')) {
    button.addEventListener('click', () => {
      setSetting('tone', button.dataset.tone);
      renderShow();
    });
  }
  $('#book-initials').addEventListener('change', (event) => setSetting('initials', event.target.value.trim()));
  $('#new-night').addEventListener('click', () => {
    newNight();
    status('#night-status', 'Fresh decks: every line can come up again.');
  });

  // Shared list
  const saveShared = () => {
    setSharedSource($('#shared-url').value.trim(), $('#shared-auto').checked);
    renderShared();
  };
  $('#shared-url').addEventListener('change', saveShared);
  $('#shared-auto').addEventListener('change', saveShared);
  $('#shared-refresh').addEventListener('click', async () => {
    status('#shared-status', 'Refreshing…');
    try {
      const { tables, unknown } = await refreshShared();
      renderShared();
      status('#shared-status', `Got ${tables} table${tables === 1 ? '' : 's'}${unknown.length ? ` (skipped unknown: ${unknown.join(', ')})` : ''}. ${$('#shared-status').textContent}`);
      openTable(currentKey);
    } catch (error) {
      status('#shared-status', `Couldn’t refresh: ${error.message}`);
    }
  });

  // Share and back up
  $('#export-edits').addEventListener('click', () => {
    if (!editedTables().length) return status('#share-status', 'Nothing edited on this device yet.');
    downloadFile(`dungeon-lines-edits-${stamp()}.json`, jsonFile(exportBook({ onlyEdits: true })), 'lines-edits');
  });
  $('#export-all').addEventListener('click', () => downloadFile(`dungeon-lines-${stamp()}.json`, jsonFile(exportBook()), 'lines-json'));
  $('#export-csv').addEventListener('click', () => downloadFile(`dungeon-lines-${stamp()}.csv`, csvFile(exportCsv()), 'lines-csv'));
  $('#import-file').addEventListener('change', (event) => {
    const [file] = event.target.files;
    if (file) importFile(file);
    event.target.value = '';
  });
  $('#reset-edits').addEventListener('click', () => {
    if (!editedTables().length) return status('#share-status', 'Nothing to reset.');
    resetAllEdits();
    status('#share-status', 'Back to the shared or app lines everywhere.');
    openTable(currentKey);
  });

  // Backup
  $('#backup-make').addEventListener('click', async () => {
    const backup = await makeBackup();
    downloadFile(`comedians-in-a-dungeon-backup-${stamp()}.json`, jsonFile(backup), 'backup');
    renderBackup();
  });
  // Restoring replaces everything, so it takes two steps: pick the file, then confirm.
  $('#backup-file').closest('label').addEventListener('click', async (event) => {
    if (!pendingRestore) return;
    event.preventDefault();
    const backup = pendingRestore;
    pendingRestore = null;
    $('#backup-status').textContent = 'Restoring…';
    await restoreBackup(backup);
    location.reload();
  });
  $('#backup-file').addEventListener('change', async (event) => {
    const [file] = event.target.files;
    event.target.value = '';
    if (!file) return;
    try {
      pendingRestore = readBackup(await file.text());
    } catch (error) {
      pendingRestore = null;
      $('#backup-status').textContent = error.message.startsWith('That isn') ? error.message : `Couldn’t read that file: ${error.message}`;
      return;
    }
    renderBackup();
  });

  // Character sheet
  $('#template-file').addEventListener('change', (event) => {
    const [file] = event.target.files;
    if (file) loadTemplateFile(file);
    event.target.value = '';
  });
  $('#template-remove').addEventListener('click', async () => {
    await removeTemplate();
    if ($('#export-style').value === 'official') {
      $('#export-style').value = 'classic';
      storage.write('export-style', 'classic');
    }
    renderTemplate();
  });

  // Feedback and archive
  $('#export-marks').addEventListener('click', () => {
    const rows = [['table', 'line', 'love', 'cut'], ...markList().map((m) => [m.label, m.text, m.love, m.cut ? 'yes' : ''])];
    downloadFile(`dungeon-cut-and-love-${stamp()}.csv`, csvFile(rows.map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(',')).join('\n')), 'cut-and-love');
  });
  $('#clear-marks').addEventListener('click', () => {
    clearMarks();
    renderMarks();
    openTable(currentKey);
  });
  $('#export-archive').addEventListener('click', () => downloadFile(`dungeon-crowd-answers-${stamp()}.csv`, csvFile(archiveCsv()), 'crowd-answers'));
  $('#archive-list').addEventListener('click', (event) => {
    const id = event.target.dataset.removeShow;
    if (!id) return;
    removeShow(id);
    renderArchive();
  });

  onBookChange(() => {
    if (!$('#tab-settings').hidden) renderMarks();
  });
}
