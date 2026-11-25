import { decorativeImage, monsterArt } from './art.js';
import { makeRidiculous } from './ridiculous.js';
import { draw, lineHtml } from './book.js';
import { terrains } from './content.js';
import { data, entryLink } from './data.js';
import { rollButton } from './dice.js';
import { partySettings } from './party.js';
import { $, escapeHtml, formatCR, pick, randomInt, signed, sum } from './util.js';

// XP thresholds per character, levels 1–20: easy, medium, hard, deadly (DMG p.82).
export const XP_THRESHOLDS = [
  [25, 50, 75, 100], [50, 100, 150, 200], [75, 150, 225, 400], [125, 250, 375, 500],
  [250, 500, 750, 1100], [300, 600, 900, 1400], [350, 750, 1100, 1700], [450, 900, 1400, 2100],
  [550, 1100, 1600, 2400], [600, 1200, 1900, 2800], [800, 1600, 2400, 3600], [1000, 2000, 3000, 4500],
  [1100, 2200, 3400, 5100], [1250, 2500, 3800, 5700], [1400, 2800, 4300, 6400], [1600, 3200, 4800, 7200],
  [2000, 3900, 5900, 8800], [2100, 4200, 6300, 9500], [2400, 4900, 7300, 10900], [2800, 5700, 8500, 12700],
];
const DIFFICULTIES = ['Easy', 'Medium', 'Hard', 'Deadly'];

const MULTIPLIER_STEPS = [0.5, 1, 1.5, 2, 2.5, 3, 4, 5];
const ATTEMPTS = 600;
const MAX_CREATURES = 10;

// Encounter multiplier for the number of monsters, shifted for small or large parties.
export function xpMultiplier(creatures, partySize) {
  let step = creatures <= 1 ? 1 : creatures === 2 ? 2 : creatures <= 6 ? 3 : creatures <= 10 ? 4 : creatures <= 14 ? 5 : 6;
  if (partySize < 3) step++;
  if (partySize >= 6) step--;
  return MULTIPLIER_STEPS[step];
}

const LOOT_TIERS = [
  [17, 'Legendary', 'Very Rare'],
  [11, 'Very Rare', 'Rare'],
  [5, 'Rare', 'Uncommon'],
  [1, 'Uncommon', 'Common'],
];

function rollLoot(level) {
  const [, rare, usual] = LOOT_TIERS.find(([minLevel]) => level >= minLevel);
  const rarity = Math.random() < 0.25 ? rare : usual;
  const items = data.rules.items.filter((item) => item.rarity === rarity);
  return items.length ? pick(items) : null;
}

// Four shapes of fight: a solo monster, a pack, a boss with minions, or a mixed pair.
function randomGroup(pool) {
  const shape = randomInt(4);
  if (shape === 0) return [{ monster: pick(pool), count: 1 }];
  if (shape === 1) return [{ monster: pick(pool), count: 1 + randomInt(8) }];
  if (shape === 2) {
    const boss = pick(pool);
    const minions = pool.filter((m) => m.cr < boss.cr);
    return minions.length ? [{ monster: boss, count: 1 }, { monster: pick(minions), count: 1 + randomInt(6) }] : null;
  }
  const first = pick(pool);
  const second = pick(pool);
  return first === second ? null : [{ monster: first, count: 1 + randomInt(3) }, { monster: second, count: 1 + randomInt(3) }];
}

/**
 * Build a fight for the party within the XP band of the chosen difficulty.
 * Tries many random groups and keeps the one that lands in the band with the fewest creatures.
 */
export function buildEncounter(terrain, difficultyIndex, { size, level }) {
  const thresholds = XP_THRESHOLDS[Math.min(19, Math.max(0, level - 1))].map((xp) => xp * size);
  const floor = thresholds[difficultyIndex];
  const ceiling = difficultyIndex < 3 ? thresholds[difficultyIndex + 1] : thresholds[3] * 1.5;
  const maxCR = level + (level >= 15 ? 8 : 3);

  const usable = data.rules.monsters.filter((m) => m.xp > 0 && m.cr <= maxCR);
  let pool = terrain === 'any' ? usable : usable.filter((m) => m.terrain.includes(terrain));
  if (pool.length < 6) pool = usable;

  let best = null;
  let bestScore = Infinity;
  for (let attempt = 0; attempt < ATTEMPTS; attempt++) {
    const groups = randomGroup(pool);
    if (!groups) continue;
    const creatures = sum(groups, (g) => g.count);
    if (creatures > MAX_CREATURES) continue;

    const baseXP = sum(groups, (g) => g.monster.xp * g.count);
    const adjustedXP = baseXP * xpMultiplier(creatures, size);
    let miss = 0;
    if (adjustedXP < floor) miss = (floor - adjustedXP) / floor;
    else if (adjustedXP >= ceiling) miss = (adjustedXP - ceiling) / ceiling + 0.001;

    const score = (miss > 0 ? 100 + miss * 100 : 0) + creatures * 0.4 + Math.random() * 2;
    if (score < bestScore) {
      bestScore = score;
      best = { groups, creatures, baseXP, adjustedXP };
    }
  }
  if (!best) return null;

  const reached = thresholds.filter((xp) => best.adjustedXP >= xp).length;
  return {
    ...best,
    difficulty: reached ? DIFFICULTIES[reached - 1] : 'Trivial',
    thresholds,
    terrain,
    tactic: draw('fights.tactics'),
    loot: rollLoot(level),
    gold: Math.round(best.baseXP / (2 + randomInt(3))),
  };
}

// Encounters on screen, by id, so buttons on a card can find theirs.
const shown = new Map();
let nextId = 1;
export const findEncounter = (id) => shown.get(id);

export const monsterSummary = (encounter) =>
  encounter.groups.map((g) => `${g.count}× ${entryLink('monsters', g.monster.id, g.monster.name)}`).join(', ');

export function renderEncounter(encounter, title = '') {
  if (!encounter) return '<p class="hint">No fitting monsters found.</p>';
  encounter.id ??= `e${nextId++}`;
  encounter.title = title || encounter.title || '';
  shown.set(encounter.id, encounter);
  const monsters = encounter.groups.map(({ monster: m, count, display }, i) => `<li class="monster">
      <span class="monster__count">${count}×</span>
      <span class="monster__name">${display
        ? `<strong class="monster__silly">${escapeHtml(display.name)}</strong><small>really ${entryLink('monsters', m.id, m.name)}</small>`
        : `${entryLink('monsters', m.id, m.name)}<small>${escapeHtml(m.size)} ${escapeHtml(m.type)}</small>`}
        <button class="text-button make-silly" data-encounter="${encounter.id}" data-group="${i}">${display ? 'Make it normal' : 'Make it ridiculous'}</button></span>
      <span class="monster__stat">CR ${formatCR(m.cr)}</span>
      <span class="monster__stat">AC ${m.ac}</span>
      <span class="monster__stat">HP ${m.hpDice ? rollButton(m.hpDice, `${m.name} hit points`, m.hp) : m.hp}</span>
      ${rollButton(`1d20${signed(m.dexMod)}`, `${m.name} initiative`, `Init ${signed(m.dexMod)}`)}
    </li>`).join('');

  const loot = encounter.loot
    ? `, ${entryLink('magic-items', encounter.loot.id, encounter.loot.name)} <small>(${escapeHtml(encounter.loot.rarity)})</small>`
    : '';

  const headliner = encounter.groups.reduce((top, g) => (g.monster.cr > top.monster.cr ? g : top)).monster;
  const art = monsterArt(headliner);

  return `<section class="panel encounter" data-encounter-card="${encounter.id}">
    ${art ? decorativeImage(art, 'encounter__art') : ''}
    ${title ? `<h3>${escapeHtml(title)}</h3>` : ''}
    <div class="encounter-meta">
      <span class="difficulty difficulty--${encounter.difficulty.toLowerCase()}">${encounter.difficulty}</span>
      <span>${encounter.baseXP.toLocaleString()} XP (${Math.round(encounter.adjustedXP).toLocaleString()} adjusted)</span>
      <span>${escapeHtml(terrains[encounter.terrain] ?? 'Anywhere')}</span>
    </div>
    <ul class="monster-list">${monsters}</ul>
    ${encounter.tactic ? `<p class="hint">${lineHtml(encounter.tactic)}</p>` : ''}
    <p class="hint"><strong>Loot:</strong> ${encounter.gold} gp${loot}</p>
    <button class="button run-fight" data-encounter="${encounter.id}">Run this fight</button>
  </section>`;
}

export function terrainOptions() {
  return '<option value="any">Any terrain</option>' + Object.entries(terrains).map(([id, label]) => `<option value="${id}">${label}</option>`).join('');
}

function showEncounter() {
  const party = partySettings();
  const encounter = buildEncounter($('#encounter-terrain').value, Number($('#encounter-difficulty').value), party);
  const [easy, medium, hard, deadly] = encounter.thresholds;
  $('#encounter-output').innerHTML = `
    <p class="hint">Party of ${party.size} at level ${party.level}: Easy ${easy} · Medium ${medium} · Hard ${hard} · Deadly ${deadly} XP.</p>
    ${renderEncounter(encounter)}`;
}

export function initEncounters() {
  // "Make it ridiculous" swaps a monster's name and attacks on any encounter card in the app.
  document.addEventListener('click', (event) => {
    const button = event.target.closest('.make-silly');
    if (!button) return;
    const encounter = findEncounter(button.dataset.encounter);
    const group = encounter?.groups[Number(button.dataset.group)];
    if (!group) return;
    group.display = group.display ? null : makeRidiculous(group.monster);
    const card = button.closest('[data-encounter-card]');
    card.outerHTML = renderEncounter(encounter, encounter.title);
  });

  $('#encounter-terrain').innerHTML = terrainOptions();
  $('#build-encounter').addEventListener('click', showEncounter);
  showEncounter();
}
