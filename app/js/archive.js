// The crowd's answers from every show, kept on this device. They're the most "us" material
// there is: callbacks, names, places. Saved as they're typed into a show plan.
import { storage } from './util.js';

const read = () => storage.read('crowd-archive', []);
const write = (shows) => storage.write('crowd-archive', shows);

export const archivedShows = () => read().sort((a, b) => b.date.localeCompare(a.date));

export function saveAnswers(id, title, answers) {
  const filled = answers.filter((a) => a.answer?.trim());
  const shows = read().filter((s) => s.id !== id);
  if (filled.length) shows.push({ id, title, date: new Date().toISOString(), answers: filled });
  write(shows);
}

// The most recent other show, for "Last time on…".
export const previousShow = (currentId) => archivedShows().find((s) => s.id !== currentId) ?? null;

export function removeShow(id) {
  write(read().filter((s) => s.id !== id));
}

// "What's our adventuring party called?" and the like.
export const partyAnswer = (answers) => answers.find((a) => /party/i.test(a.prompt) && a.answer?.trim())?.answer.trim() ?? '';

export function archiveCsv() {
  const cell = (v) => (/[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);
  const rows = [['date', 'show', 'prompt', 'answer']];
  for (const show of archivedShows()) for (const a of show.answers) rows.push([show.date.slice(0, 10), show.title, a.prompt, a.answer]);
  return rows.map((r) => r.map((v) => cell(String(v ?? ''))).join(',')).join('\n');
}
