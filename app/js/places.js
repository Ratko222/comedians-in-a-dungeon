import { PLACE_ART, decorativeImage } from './art.js';
import { draw, drawMany, drawText, lineHtml, lines } from './book.js';
import { terrains } from './content.js';
import { entryLink } from './data.js';
import { rollButton } from './dice.js';
import { buildEncounter, monsterSummary } from './encounters.js';
import { partySettings } from './party.js';
import { $, escapeHtml, pick, randomInt } from './util.js';

// Lines from the house book, shown tappable for Cut / Love. Decks mean no repeats in a night.
const show = (piece) => (piece ? lineHtml(piece) : '');
const showDraw = (key) => show(draw(key));
const local = (key, chance) => (lines(key).length && Math.random() < chance ? draw(key) : null);

const npc = (role) => ({
  name: `${drawText('hero.firstNames', 'Kyle')} ${drawText('hero.lastNames', '')}`.trim(),
  role: role ? { text: role } : draw('places.npcRoles'),
  voice: draw('places.npcVoices'),
  want: draw('places.npcWants'),
});

const npcItem = (person) =>
  `<li><strong>${escapeHtml(person.name)}</strong>, ${person.role?.key ? show(person.role) : escapeHtml(person.role?.text ?? '')}.${person.voice ? ` <i>Voice:</i> ${show(person.voice)}.` : ''}${person.want ? ` <i>Wants:</i> ${show(person.want)}.` : ''}</li>`;

function tavernName() {
  const venue = local('local.venues', 0.5);
  return venue ? show(venue) : `The ${showDraw('places.tavernAdjectives')} ${showDraw('places.tavernNouns')}`;
}

const encounterNote = (encounter, prefix = '') =>
  `<div class="callout">${prefix}${monsterSummary(encounter)} <small>(${encounter.difficulty})</small></div>`;

const GENERATORS = {
  tavern() {
    const regulars = [local('local.regulars', 0.5), ...drawMany('places.regulars', 2)].filter(Boolean).slice(0, 2);
    const rumour = draw('places.rumours');
    return `<h3>${tavernName()}</h3>
      <p><strong>House special:</strong> ${showDraw('places.specials')}.</p>
      ${regulars.length ? `<p><strong>Regulars:</strong> ${regulars.map(show).join('; and ')}.</p>` : ''}
      <ul class="npc-list">${npcItem(npc('the owner'))}</ul>
      ${rumour ? `<p class="hint">Rumour: “${show(rumour)}”</p>` : ''}
      <p class="hint">Bar fight breaks out? ${rollButton('1d6', 'Bar fight brewing (5–6 = yes)')}</p>`;
  },

  town() {
    const nearby = pick(['forest', 'mountain', 'coast', 'grassland', 'swamp']);
    const name = local('local.towns', 0.4) ?? draw('places.names.urban');
    const sights = [
      `${tavernName()} (tavern)`,
      `a temple to a god of ${showDraw('places.temples')}`,
      `a market selling ${showDraw('places.markets')}`,
    ];
    return `<h3>${show(name)}</h3>
      <p>A town near ${showDraw(`places.names.${nearby}`)}. Its trouble: someone needs to ${showDraw('story.goals')}.</p>
      <p><strong>Locals of note:</strong></p>
      <ul class="npc-list">${[npc(), npc(), npc()].map(npcItem).join('')}</ul>
      <p class="hint">Places to go: ${sights.join(' · ')}</p>`;
  },

  dungeon() {
    const party = partySettings();
    const terrain = Math.random() < 0.67 ? 'dungeon' : 'cave';
    const rooms = drawMany('places.rooms', 5).map((room, i) => {
      let extra = '';
      if (i === 1) extra = encounterNote(buildEncounter(terrain, 1, party));
      if (i === 2) extra = `<div class="callout">Trap: ${showDraw('places.traps')}</div>`;
      if (i === 3) extra = encounterNote(buildEncounter(terrain, 2, party));
      if (i === 4) {
        const boss = buildEncounter(terrain, 3, party);
        const treasure = boss.loot ? ` · Treasure: ${entryLink('magic-items', boss.loot.id, boss.loot.name)}` : '';
        extra = `<div class="callout"><strong>Boss:</strong> ${monsterSummary(boss)} <small>(${boss.difficulty})</small>${treasure}</div>`;
      }
      return `<li>${show(room)}${extra}</li>`;
    });
    return `<h3>${showDraw(`places.names.${terrain}`)}</h3>
      <p>A five-room dungeon for a party of ${party.size} at level ${party.level}.</p>
      <ol class="room-list">${rooms.join('')}</ol>`;
  },

  wilderness() {
    const terrain = pick(Object.keys(terrains).filter((t) => t !== 'urban' && t !== 'dungeon'));
    const encounter = buildEncounter(terrain, randomInt(3), partySettings());
    return `<h3>${showDraw(`places.names.${terrain}`)}</h3>
      <p>${escapeHtml(terrains[terrain])}. The party notices ${showDraw(`places.sights.${terrain}`)}.</p>
      <p>Weather: ${showDraw('places.weather')}.</p>
      ${encounterNote(encounter, 'Possible encounter: ')}`;
  },

  npcs() {
    return `<h3>Five people you could meet</h3>
      <ul class="npc-list">${Array.from({ length: 5 }, () => npcItem(npc())).join('')}</ul>`;
  },
};

export const generatePlace = (kind) => GENERATORS[kind]();

function addCard(kind) {
  const card = document.createElement('article');
  card.className = 'panel place-card';
  card.innerHTML = `${decorativeImage(PLACE_ART[kind], 'place-card__art')}
    <div class="place-card__body">${generatePlace(kind)}</div>
    <button class="close-button" aria-label="Remove card">×</button>`;
  $('#place-output').prepend(card);
}

export function initPlaces() {
  $('#place-buttons').addEventListener('click', (event) => {
    const button = event.target.closest('[data-place]');
    if (button) addCard(button.dataset.place);
  });
  $('#place-output').addEventListener('click', (event) => {
    if (event.target.matches('.close-button')) event.target.closest('.place-card').remove();
  });
  addCard('tavern');
  addCard('dungeon');
}
