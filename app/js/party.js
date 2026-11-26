import { $, clamp, sum, storage } from './util.js';

// Heroes the user has saved. Encounters and stories size themselves to this party.
export let party = storage.read('party', []);

const listeners = new Set();
export const onPartyChange = (listener) => listeners.add(listener);

function save() {
  storage.write('party', party);
  for (const listener of listeners) listener();
}

export const isInParty = (hero) => party.some((member) => member.id === hero.id);

export function addToParty(hero) {
  if (isInParty(hero)) return;
  party = [...party, hero];
  save();
}

// After an edit: the party keeps the edited hero.
export function updatePartyMember(hero) {
  if (!isInParty(hero)) return;
  party = party.map((m) => (m.id === hero.id ? hero : m));
  save();
}

export function removeFromParty(id) {
  party = party.filter((member) => member.id !== id);
  save();
}

const averageLevel = () => (party.length ? sum(party, (m) => m.level) / party.length : 0);

// Party size and level from the encounter controls, falling back to the saved party.
export function partySettings() {
  const sizeInput = $('#party-size');
  const levelInput = $('#party-level');
  const typedSize = parseFloat(sizeInput.value);
  const typedLevel = parseFloat(levelInput.value);

  const size = typedSize > 0 ? clamp(typedSize, 1, 10) : party.length ? clamp(party.length, 1, 10) : 4;
  const level = typedLevel > 0 ? clamp(typedLevel, 1, 20) : party.length ? clamp(averageLevel(), 1, 20) : 3;

  // Show the corrected value if we had to clamp what was typed.
  if (typedSize > 0 && Number(sizeInput.value) !== size) sizeInput.value = size;
  if (typedLevel > 0 && Number(levelInput.value) !== level) levelInput.value = level;
  return { size, level };
}

export function updatePartyPlaceholders() {
  $('#party-size').placeholder = party.length || 4;
  $('#party-level').placeholder = party.length ? Math.round(averageLevel()) : 3;
}
