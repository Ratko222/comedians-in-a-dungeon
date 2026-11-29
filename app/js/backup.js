// One file with everything this device knows: line edits, Cut/Love marks, crowd answers, the
// party, the current hero, the run sheet, settings and the loaded character sheet PDF.
// Browsers can clear website data (Safari after about a week unused), so this is the safety net.
import { loadTemplate, saveTemplate } from './template-store.js';
import { bufferToBase64 as toBase64, storage } from './util.js';

const PREFIX = 'cid:';
// Per-device identities: copying them to a second device would make the two clash.
const SKIP = new Set(['room-code', 'device', 'last-backup']);


function fromBase64(text) {
  const raw = atob(text);
  const bytes = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
  return bytes.buffer;
}

function appKeys() {
  const keys = [];
  for (let i = 0; i < localStorage.length; i++) {
    const key = localStorage.key(i);
    if (key?.startsWith(PREFIX) && !SKIP.has(key.slice(PREFIX.length))) keys.push(key.slice(PREFIX.length));
  }
  return keys.sort();
}

export async function makeBackup() {
  const data = Object.fromEntries(appKeys().map((key) => [key, storage.read(key, null)]));
  const template = await loadTemplate();
  storage.write('last-backup', new Date().toISOString());
  return {
    app: 'Comedians in a Dungeon',
    kind: 'backup',
    version: 1,
    made: new Date().toISOString(),
    data,
    sheetTemplate: template ? { name: template.name, pdf: toBase64(template.bytes) } : null,
  };
}

export function readBackup(text) {
  const backup = JSON.parse(text);
  if (backup?.kind !== 'backup' || typeof backup.data !== 'object') {
    throw new Error('That isn’t a Comedians in a Dungeon backup file.');
  }
  return backup;
}

// Replaces this device's data with the backup's. The page reloads afterwards.
export async function restoreBackup(backup) {
  for (const key of appKeys()) localStorage.removeItem(PREFIX + key);
  for (const [key, value] of Object.entries(backup.data)) {
    if (!SKIP.has(key)) storage.write(key, value);
  }
  if (backup.sheetTemplate?.pdf) await saveTemplate(backup.sheetTemplate.name, fromBase64(backup.sheetTemplate.pdf));
}

export const lastBackup = () => storage.read('last-backup', null);
