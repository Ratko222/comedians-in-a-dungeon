import { CLASS_PORTRAITS, decorativeImage } from './art.js';
import { draw, drawText, lineHtml } from './book.js';
import { loadTemplate } from './template-store.js';
import { builds, comicSpells, kits, raceFits, spellPicks } from './content.js';
import { data, entryLink } from './data.js';
import { rollButton } from './dice.js';
import { applyEdit, refreshDerived, rememberGenerated, renderEditor, resetToGenerated } from './hero-editor.js';
import { addToParty, isInParty, onPartyChange, party, removeFromParty, updatePartyMember } from './party.js';
import { defaultProficiencies, initiativeOf, passiveOf, showsWho, subclassLabel } from './sheet-values.js';
import {
  $, ABILITIES, ABILITY_NAMES, abilityModifier, describeResource, escapeHtml, ordinal, pick, randomInt, shuffle, signed, storage,
} from './util.js';

const STANDARD_ARRAY = [15, 14, 13, 12, 10, 8];
const MONK_SPEED_BONUS = [0, 10, 10, 10, 10, 15, 15, 15, 15, 20, 20, 20, 20, 25, 25, 25, 25, 30, 30, 30];
const ALWAYS_PREPARED_CLASSES = ['cleric', 'druid', 'paladin'];
const isAsi = (feature) => /ability score improvement/i.test(feature.name);

function rollAbilityScores(method) {
  if (method !== 'roll') return [...STANDARD_ARRAY];
  const rollOne = () => {
    const dice = Array.from({ length: 4 }, () => 1 + randomInt(6)).sort((a, b) => b - a);
    return dice[0] + dice[1] + dice[2];
  };
  return Array.from({ length: 6 }, rollOne).sort((a, b) => b - a);
}

function chooseRace(classId, chaos) {
  const { races } = data.rules;
  if (chaos || Math.random() < 0.2) return pick(races);
  const preferred = pick(raceFits[classId]);
  return races.find((race) => race.id === preferred) ?? pick(races);
}

// Ability Score Improvements go into the build's priority order, +2 until 20.
function applyImprovements(scores, priority, count) {
  const chosen = [];
  for (let i = 0; i < count; i++) {
    const target = priority.find((a) => scores[a] <= 18);
    if (target) {
      scores[target] += 2;
      chosen.push(target);
      continue;
    }
    const nearlyMaxed = priority.find((a) => scores[a] < 20);
    if (nearlyMaxed) {
      scores[nearlyMaxed] += 1;
      chosen.push(nearlyMaxed);
    }
  }
  return chosen;
}

function chooseSkills({ cls, race, background, mods, chaos }) {
  const { skills } = data.rules;
  const known = new Set(background.skills);
  const traitIds = race.traits.map((t) => t.id);
  if (traitIds.includes('keen-senses')) known.add('perception');
  if (traitIds.includes('menacing')) known.add('intimidation');

  const byAbility = (list) =>
    list
      .map((skill) => [skill, mods[skills[skill]] + Math.random() * 1.5])
      .sort((a, b) => b[1] - a[1])
      .map(([skill]) => skill);

  const options = cls.skillChoices.options.filter((s) => !known.has(s));
  for (const skill of (chaos ? shuffle(options) : byAbility(options)).slice(0, cls.skillChoices.count)) known.add(skill);

  if (race.id === 'half-elf') {
    for (const skill of byAbility(Object.keys(skills).filter((s) => !known.has(s))).slice(0, 2)) known.add(skill);
  }
  return [...known];
}

function chooseExpertise(classId, level, skillList, mods) {
  let count = 0;
  if (classId === 'rogue') count = level >= 6 ? 4 : 2;
  if (classId === 'bard' && level >= 3) count = level >= 10 ? 4 : 2;
  const { skills } = data.rules;
  return [...skillList].sort((a, b) => mods[skills[b]] - mods[skills[a]]).slice(0, count);
}

function armorClass(armor, mods, fightingStyle) {
  let ac = armor.unarmored ? armor.base + mods.dex + mods[armor.unarmored] : armor.base;
  if (!armor.unarmored) {
    if (armor.maxDex === null || armor.maxDex === undefined) ac += mods.dex;
    else if (armor.maxDex > 0) ac += Math.min(mods.dex, armor.maxDex);
  }
  if (armor.shield) ac += 2;
  if (fightingStyle === 'Defense' && armor.base > 10) ac += 1;
  return ac;
}

const martialArtsDie = (level) => (level >= 17 ? '1d10' : level >= 11 ? '1d8' : level >= 5 ? '1d6' : '1d4');

function buildAttacks({ classId, kit, mods, proficiency, level, fightingStyle }) {
  return kit.weapons.map((weapon) => {
    let ability = weapon.ability;
    if (/finesse/.test(weapon.notes) || classId === 'monk') ability = mods.dex >= mods.str ? 'dex' : 'str';
    const die = weapon.damage === 'martial-arts' ? martialArtsDie(level) : weapon.damage;
    const archery = fightingStyle === 'Archery' && /range/.test(weapon.notes) ? 2 : 0;
    return {
      name: weapon.name,
      toHit: proficiency + mods[ability] + archery,
      damage: die + (mods[ability] ? signed(mods[ability]) : ''),
      damageType: weapon.type,
      notes: weapon.notes,
    };
  });
}

// Pick spells the way a player would: favourites first, spread across the levels they can cast.
function chooseSpells({ classId, cls, levelRow, level, mods, proficiency, chaos, landTerrain }) {
  const slots = (levelRow.slots ?? []).map((count, i) => [i + 1, count]).filter(([, count]) => count > 0);
  if (!cls.castingAbility || (!slots.length && !levelRow.cantrips)) return null;

  const { spells } = data.rules;
  const ability = cls.castingAbility;
  const highestLevel = slots.length ? Math.max(...slots.map(([lvl]) => lvl)) : 0;
  const subclassSpellIds = cls.subclass.spells.map((s) => s.spell);
  const castable = (id) => spells[id]?.classes.includes(classId) || (classId === 'warlock' && subclassSpellIds.includes(id));

  const count = levelRow.spellsKnown ?? (classId === 'paladin' ? Math.max(1, mods.cha + Math.floor(level / 2)) : Math.max(1, mods[ability] + level));

  const alwaysPrepared = ALWAYS_PREPARED_CLASSES.includes(classId)
    ? [...new Set(cls.subclass.spells
        .filter((s) => s.level <= level && spells[s.spell]?.level <= highestLevel && (!s.terrain || s.terrain === landTerrain))
        .map((s) => s.spell))]
    : [];

  const classSpellsAt = (spellLevel) => Object.keys(spells).filter((id) => spells[id].level === spellLevel && spells[id].classes.includes(classId));
  const ranked = (spellLevel) => {
    if (chaos) return shuffle(classSpellsAt(spellLevel));
    const favourites = (spellPicks[classId]?.[spellLevel] ?? [])
      .filter(castable)
      .map((id, rank) => [id, rank + Math.random() * 5])
      .sort((a, b) => a[1] - b[1])
      .map(([id]) => id);
    return [...favourites, ...shuffle(classSpellsAt(spellLevel))];
  };

  const cantrips = [...new Set(ranked(0))].slice(0, levelRow.cantrips ?? 0);
  if (classId === 'warlock' && !chaos && cantrips.length && !cantrips.includes('eldritch-blast')) cantrips[0] = 'eldritch-blast';

  // Round-robin from the top level down: three 1st-level picks, two at the top, one in between.
  const chosen = new Set();
  const levels = Array.from({ length: highestLevel }, (_, i) => i + 1);
  const queues = Object.fromEntries(levels.map((l) => [l, ranked(l).filter((id) => !alwaysPrepared.includes(id))]));
  while (chosen.size < count && levels.some((l) => queues[l].length)) {
    for (const spellLevel of [...levels].reverse()) {
      const share = spellLevel === 1 ? 3 : spellLevel === highestLevel ? 2 : 1;
      for (let i = 0; i < share && chosen.size < count; i++) {
        const queue = queues[spellLevel];
        while (queue.length && chosen.has(queue[0])) queue.shift();
        if (queue.length) chosen.add(queue.shift());
      }
    }
  }

  // Most casters get one spell purely for comedy, swapped in for their last pick.
  let comicPick = null;
  if (chosen.size && (chaos || Math.random() < 0.75)) {
    comicPick = shuffle(comicSpells).find(
      (id) => castable(id) && spells[id].level > 0 && spells[id].level <= highestLevel && !chosen.has(id) && !alwaysPrepared.includes(id),
    ) ?? null;
    if (comicPick) {
      chosen.delete([...chosen].at(-1));
      chosen.add(comicPick);
    }
  }
  comicPick ??= shuffle(comicSpells).find((id) => cantrips.includes(id)) ?? null;

  const byLevel = {};
  for (const id of [...chosen, ...alwaysPrepared]) (byLevel[spells[id].level] ??= []).push(id);
  for (const list of Object.values(byLevel)) list.sort((a, b) => spells[a].name.localeCompare(spells[b].name));

  return {
    ability,
    saveDC: 8 + proficiency + mods[ability],
    attackBonus: proficiency + mods[ability],
    slots,
    cantrips,
    byLevel,
    alwaysPrepared,
    comicPick,
    count,
    knowsSpells: levelRow.spellsKnown !== undefined,
    spellbookSize: classId === 'wizard' ? 6 + 2 * (level - 1) : null,
  };
}

// Class resources worth showing as chips (rages, ki, sneak attack…)
function classResources(classId, level, levelRow) {
  const resources = Object.entries(levelRow.resources ?? {}).filter(([key, value]) => value && !/^mystic|magical_secrets|creating/.test(key));
  if (classId === 'rogue') resources.unshift(['sneak_attack', `${Math.ceil(level / 2)}d6`]);
  if (classId === 'monk') resources.unshift(['martial_arts', martialArtsDie(level)]);
  return resources;
}

function collectFeatures(cls, level) {
  const features = [];
  const seen = new Set();
  const add = (atLevel, feature, fromSubclass) => {
    if (isAsi(feature) || seen.has(feature.name)) return;
    seen.add(feature.name);
    features.push({ level: atLevel, id: feature.id, name: feature.name, fromSubclass });
  };
  cls.levels.slice(0, level).forEach((row, i) => row.features.forEach((f) => add(i + 1, f, false)));
  for (const group of cls.subclass.features) {
    if (group.level <= level) group.features.forEach((f) => add(group.level, f, true));
  }
  return features.sort((a, b) => a.level - b.level);
}

export function generateHero({ classChoice = 'random', levelChoice = '3', mode = 'classic', scoreMethod = 'array' } = {}) {
  const { classes } = data.rules;
  const classId = classChoice === 'random' ? pick(Object.keys(classes)) : classChoice;
  const cls = classes[classId];
  const chaos = mode === 'chaos';
  const level = levelChoice === 'random' ? 1 + randomInt(5) + randomInt(4) : Number(levelChoice);
  const levelRow = cls.levels[level - 1];
  const build = pick(builds[classId]);
  const kit = kits[build.kit];

  // Ability scores
  const priority = chaos ? shuffle(ABILITIES) : build.abilities;
  const rolled = rollAbilityScores(scoreMethod);
  const scores = Object.fromEntries(priority.map((ability, i) => [ability, rolled[i]]));
  const race = chooseRace(classId, chaos);
  for (const [ability, bonus] of Object.entries(race.bonuses)) scores[ability] += bonus;
  if (race.flexibleBonus) {
    for (const ability of priority.filter((a) => a !== 'cha').slice(0, race.flexibleBonus)) scores[ability] += 1;
  }
  const improvementCount = cls.levels.slice(0, level).filter((row) => row.features.some(isAsi)).length;
  const improvements = applyImprovements(scores, priority, improvementCount);
  const mods = Object.fromEntries(ABILITIES.map((a) => [a, abilityModifier(scores[a])]));
  const proficiency = levelRow.proficiency;

  // Skills
  const background = drawBackground(Object.keys(data.rules.skills));
  const skills = chooseSkills({ cls, race, background, mods, chaos });
  const expertise = chooseExpertise(classId, level, skills, mods);

  // Combat
  let hitPoints = cls.hitDie + mods.con + (level - 1) * (cls.hitDie / 2 + 1 + mods.con);
  if (race.id === 'hill-dwarf') hitPoints += level;
  // Draconic Resilience: +1 HP per sorcerer level, and 13 + Dex without armour.
  const draconic = cls.subclass.id === 'draconic' && level >= 1;
  if (draconic) hitPoints += level;
  hitPoints = Math.max(hitPoints, level);
  const armor = draconic && kit.armor.base === 10 && !kit.armor.shield
    ? { name: 'Draconic Resilience (13 + Dex)', base: 13, maxDex: null }
    : kit.armor;

  const fightingStyle = build.style && level >= (build.styleLevel ?? 1) ? build.style : '';
  const attacks = buildAttacks({ classId, kit, mods, proficiency, level, fightingStyle });

  let speed = race.speed;
  if (classId === 'monk') speed += MONK_SPEED_BONUS[level - 1];
  if (classId === 'barbarian' && level >= 5) speed += 10;

  // Spells
  const landTerrains = [...new Set(cls.subclass.spells.map((s) => s.terrain).filter(Boolean))];
  const landTerrain = landTerrains.length ? pick(landTerrains) : '';
  const spellcasting = chooseSpells({ classId, cls, levelRow, level, mods, proficiency, chaos, landTerrain });
  const knowsCantrip = (id) => spellcasting?.cantrips.includes(id);

  if (classId === 'druid' && knowsCantrip('shillelagh')) {
    const staff = attacks.find((a) => a.name === 'Quarterstaff');
    Object.assign(staff, { toHit: proficiency + mods.wis, damage: `1d8${mods.wis ? signed(mods.wis) : ''}`, notes: 'Shillelagh' });
  }
  if (classId === 'warlock' && knowsCantrip('eldritch-blast')) {
    const beams = level >= 17 ? 4 : level >= 11 ? 3 : level >= 5 ? 2 : 1;
    attacks.unshift({
      name: `Eldritch Blast${beams > 1 ? ` (×${beams} beams)` : ''}`,
      toHit: proficiency + mods.cha,
      damage: `1d10${level >= 2 ? signed(mods.cha) : ''}`,
      damageType: 'force',
      notes: `range 120 ft.${level >= 2 ? ', Agonizing Blast' : ''}`,
    });
  }

  const resources = classResources(classId, level, levelRow);

  const subclassLevel = cls.subclass.features.length ? Math.min(...cls.subclass.features.map((g) => g.level)) : null;

  return {
    id: `${Date.now().toString(36)}${randomInt(1e4)}`,
    name: '', // the player names their hero; the app leaves it blank
    classId,
    className: cls.name,
    level,
    buildName: build.name,
    mode,
    raceId: race.id,
    raceName: race.name,
    raceTraits: race.traits,
    languages: race.languages,
    speed,
    scores,
    mods,
    improvements,
    proficiency,
    saves: cls.saves,
    skills,
    expertise,
    hitDie: cls.hitDie,
    hitPoints,
    armorClass: armorClass(armor, mods, fightingStyle),
    armorName: armor.name + (armor.shield ? ' + shield' : ''),
    fightingStyle,
    attacks,
    gear: kit.gear,
    spellcasting,
    features: collectFeatures(cls, level),
    subclass: subclassLevel && level >= subclassLevel
      ? { id: cls.subclass.id, name: cls.subclass.name + (landTerrain ? ` (${landTerrain})` : '') }
      : null,
    subclassName: cls.subclass.name,
    subclassLevel,
    resources,
    background,
    quirk: drawText('hero.quirks'),
    catchphrase: drawText('hero.catchphrases'),
    motivation: drawText('hero.motivations'),
    flaw: drawText('hero.flaws'),
    prompt: drawText('hero.prompts'),
  };
}

/* Levelling up: one level at a time, keeping every edit. Returns what changed, in words. */

export function levelUp(hero) {
  const cls = data.rules.classes[hero.classId];
  if (!cls || hero.level >= 20) return [hero.level >= 20 ? 'Already level 20: that’s the top.' : 'Unknown class: change the level in Edit anything.'];
  rememberGenerated(hero);
  const level = hero.level + 1;
  const row = cls.levels[level - 1];
  const notes = [];

  // Hit points: the average roll, plus Constitution (and the usual extras).
  let gain = Math.max(1, hero.hitDie / 2 + 1 + hero.mods.con);
  if (hero.raceId === 'hill-dwarf') gain += 1;
  if (hero.classId === 'sorcerer' && cls.subclass.id === 'draconic') gain += 1;
  hero.hitPoints += gain;
  hero.level = level;
  notes.push(`+${gain} hit points (now ${hero.hitPoints}).`);

  // New class and subclass features.
  const have = new Set(hero.features.map((f) => f.name));
  const added = collectFeatures(cls, level).filter((f) => f.level === level && !have.has(f.name));
  hero.features.push(...added);
  if (!hero.subclass && hero.subclassLevel && level >= hero.subclassLevel) {
    hero.subclass = { id: cls.subclass.id, name: cls.subclass.name };
    notes.push(`Joins the ${hero.subclassName}.`);
  }
  if (added.length) notes.push(`New: ${added.map((f) => f.name).join(', ')}.`);
  if (row.features.some(isAsi)) notes.push('Ability Score Improvement: add 2 to one score, or 1 to two scores, in Edit anything.');
  hero.resources = classResources(hero.classId, level, row);
  refreshDerived(hero);

  // Spells: new slots, and suggestions to fill any new cantrips or spells. Existing picks stay.
  const fresh = chooseSpells({ classId: hero.classId, cls, levelRow: row, level, mods: hero.mods, proficiency: hero.proficiency, chaos: false, landTerrain: '' });
  if (fresh && !hero.spellcasting && !hero.overrides?.noSpells) {
    hero.spellcasting = fresh;
    notes.push('Starts casting spells: see the spell list.');
  } else if (fresh && hero.spellcasting) {
    const s = hero.spellcasting;
    // Only what this level adds: spells someone removed on purpose don't come back.
    const prevRow = cls.levels[level - 2] ?? {};
    const cantripGain = Math.max(0, (row.cantrips ?? 0) - (prevRow.cantrips ?? 0));
    let missing = Math.max(0, fresh.count - (s.count ?? fresh.count));
    Object.assign(s, { slots: fresh.slots, count: fresh.count, knowsSpells: fresh.knowsSpells, spellbookSize: fresh.spellbookSize });
    s.alwaysPrepared = [...new Set([...(s.alwaysPrepared ?? []), ...fresh.alwaysPrepared])];
    const newCantrips = fresh.cantrips.filter((id) => !s.cantrips.includes(id)).slice(0, cantripGain);
    s.cantrips.push(...newCantrips);
    const mine = new Set(Object.values(s.byLevel).flat());
    const newSpells = [];
    for (const [spellLevel, ids] of Object.entries(fresh.byLevel).sort((a, b) => b[0] - a[0])) {
      for (const id of ids) {
        if (missing <= 0 || mine.has(id)) continue;
        (s.byLevel[spellLevel] ??= []).push(id);
        mine.add(id);
        newSpells.push(id);
        missing -= 1;
      }
    }
    const name = (id) => data.rules.spells[id]?.name ?? id;
    notes.push(`Spell slots: ${s.slots.map(([l, n]) => `${n}× ${ordinal(l)}`).join(', ')}.`);
    if (newCantrips.length || newSpells.length) {
      notes.push(`Suggested new ${newSpells.length ? 'spells' : 'cantrips'}: ${[...newCantrips, ...newSpells].map(name).join(', ')} (swap them in Edit anything).`);
    }
    refreshDerived(hero);
  }
  return notes;
}

/* Sheet rendering */

function spellTag(id, spellcasting) {
  const spell = data.rules.spells[id];
  if (!spell) return `<span class="spell-tag">${escapeHtml(id)}</span>`; // typed in by hand
  const always = spellcasting.alwaysPrepared.includes(id);
  const classes = ['spell-tag', always && 'spell-tag--always', spellcasting.comicPick === id && 'spell-tag--comic'].filter(Boolean).join(' ');
  const title = [spell.school, spell.castingTime, spell.range, spell.concentration && 'concentration'].filter(Boolean).join(' · ');
  return `<a class="${classes}" href="#spells--${id}" title="${escapeHtml(title)}">${always ? '★ ' : ''}${escapeHtml(spell.name)}${
    spell.concentration ? '<sup>C</sup>' : ''}${spell.ritual ? '<sup>R</sup>' : ''}</a>`;
}

function spellPanel(hero) {
  const s = hero.spellcasting;
  if (!s) return '';
  let preparation;
  if (s.knowsSpells) preparation = `Knows ${s.count} spells.`;
  else if (hero.classId === 'wizard') preparation = `Spellbook holds ${s.spellbookSize}; prepares ${s.count} each day (shown below).`;
  else preparation = `Prepares ${s.count} each day${s.alwaysPrepared.length ? ', plus always-prepared subclass spells (★)' : ''}.`;

  const rows = Object.keys(s.byLevel)
    .sort((a, b) => a - b)
    .map((lvl) => `<p><span class="spell-level">${ordinal(Number(lvl))}</span> ${s.byLevel[lvl].map((id) => spellTag(id, s)).join(' ')}</p>`)
    .join('');

  return `<section class="panel spell-panel">
    <h3>Spellcasting <small>${ABILITY_NAMES[s.ability]}</small></h3>
    <div class="chips">
      <span class="chip">Save DC <strong>${s.saveDC}</strong></span>
      <span class="chip">Spell attack ${rollButton(`1d20${signed(s.attackBonus)}`, 'Spell attack', signed(s.attackBonus))}</span>
      ${s.slots.map(([lvl, n]) => `<span class="chip chip--slots" title="${ordinal(lvl)}-level slots">${ordinal(lvl)} <strong>${'◆'.repeat(n)}</strong></span>`).join('')}
    </div>
    <p class="hint">${preparation}</p>
    ${s.cantrips.length ? `<p><span class="spell-level">Cantrips</span> ${s.cantrips.map((id) => spellTag(id, s)).join(' ')}</p>` : ''}
    ${rows}
    ${s.comicPick ? `<p class="hint">Comic-relief pick: <strong>${escapeHtml(data.rules.spells[s.comicPick].name)}</strong>. Use responsibly. Or don't.</p>` : ''}
  </section>`;
}

function renderSheet(hero, options = {}) {
  const includePersonality = showsWho(hero, options.includePersonality);
  const { skills: skillAbilities } = data.rules;
  const save = (a) => hero.mods[a] + (hero.saves.includes(a) ? hero.proficiency : 0);
  const skillBonus = (s) =>
    hero.mods[skillAbilities[s]] + (hero.skills.includes(s) ? hero.proficiency : 0) + (hero.expertise.includes(s) ? hero.proficiency : 0);
  const d20 = (bonus, label) => rollButton(`1d20${signed(bonus)}`, label, signed(bonus));

  const subtitle = [
    `${escapeHtml(hero.buildName)} build`,
    hero.mode === 'chaos' && '<strong>chaos roll</strong>',
    includePersonality && `${escapeHtml(hero.background.name)} background`,
    hero.fightingStyle && `${escapeHtml(hero.fightingStyle)} style`,
  ].filter(Boolean).join(' · ');

  const abilities = ABILITIES.map((a) => `
    <div class="ability panel">
      <span class="ability__name">${a.toUpperCase()}</span>
      ${d20(hero.mods[a], `${ABILITY_NAMES[a]} check`)}
      <span class="ability__score">${hero.scores[a]}</span>
      <span class="ability__save">Save ${d20(save(a), `${ABILITY_NAMES[a]} save`)}${hero.saves.includes(a) ? '<i title="Proficient">●</i>' : ''}</span>
    </div>`).join('');

  const skills = Object.keys(skillAbilities).map((skill) => {
    const label = skill.replace(/-/g, ' ');
    return `<li class="${hero.skills.includes(skill) ? 'is-proficient' : ''}">
      ${d20(skillBonus(skill), `${label} check`)}
      <span>${escapeHtml(label)}${hero.expertise.includes(skill) ? ' <i>expertise</i>' : ''}</span>
      <em>${skillAbilities[skill]}</em>
    </li>`;
  }).join('');

  const attacks = hero.attacks.map((a) => `<tr>
    <td><strong>${escapeHtml(a.name)}</strong><small>${escapeHtml(a.notes)}</small></td>
    <td>${d20(a.toHit, `${a.name} attack`)}</td>
    <td>${rollButton(a.damage, `${a.name} damage`)} <small>${escapeHtml(a.damageType)}</small></td>
  </tr>`).join('');

  const resources = hero.resources.map(([key, raw]) => {
    const { label, value } = describeResource(key, raw);
    const shown = /^\d+d\d+$/.test(value) ? rollButton(value, label) : value && `<strong>${escapeHtml(value)}</strong>`;
    return `<span class="chip">${shown ? `${shown} ` : ''}${escapeHtml(label)}</span>`;
  }).join('');

  const features = hero.features.map((f) =>
    `<li><span class="feature-list__level">${f.level}</span>${entryLink('features', f.id, f.name)}${f.fromSubclass ? ` <small>${escapeHtml(hero.subclassName)}</small>` : ''}</li>`,
  ).join('');

  const passivePerception = passiveOf(hero);
  const traits = hero.raceTraits.length ? hero.raceTraits.map((t) => escapeHtml(t.name)).join(', ') : '+1 to every ability score';

  return `<div class="sheet">
    <header class="sheet-header panel">
      <div class="hero-portrait">${decorativeImage(CLASS_PORTRAITS[hero.classId])}</div>
      <div>
        <h2 class="hero-name"><input class="hero-name__input" data-hero-name value="${escapeHtml(hero.name)}" placeholder="Name your hero" aria-label="Hero name (optional)" autocomplete="off" spellcheck="false"></h2>
        <p class="hero-line">Level ${hero.level} ${entryLink('races', hero.raceId, hero.raceName)} ${entryLink('classes', hero.classId, hero.className)}${
          subclassLabel(hero) ? ` · ${entryLink('subclasses', hero.subclass?.id, subclassLabel(hero))}` : ''}${hero.alignment ? ` · ${escapeHtml(hero.alignment)}` : ''}</p>
        <p class="hero-build">${subtitle}</p>
        <div class="hero-edit-buttons">
          <button class="button button--secondary button--small" data-edit-hero>✎ Edit anything</button>
          <button class="button button--secondary button--small" data-level-up${hero.level >= 20 ? ' disabled' : ''}>⬆ Level up</button>
        </div>
      </div>
      <div class="vitals">
        <div class="vital"><strong>${hero.armorClass}</strong><span>Armor Class</span></div>
        <div class="vital"><strong>${hero.hitPoints}</strong><span>Hit Points</span></div>
        <div class="vital">${d20(initiativeOf(hero), `${hero.name || 'Hero'} initiative`)}<span>Initiative</span></div>
        <div class="vital"><strong>${hero.speed}</strong><span>Speed (ft.)</span></div>
        <div class="vital"><strong>+${hero.proficiency}</strong><span>Proficiency</span></div>
        <div class="vital"><strong>${passivePerception}</strong><span>Passive Perception</span></div>
      </div>
    </header>

    <div class="ability-row">${abilities}</div>

    <div class="sheet-columns">
      <section class="panel"><h3>Skills</h3><ul class="skill-list">${skills}</ul></section>
      <div class="sheet-stack">
        <section class="panel">
          <h3>Attacks</h3>
          <table class="attack-table"><tr><th>Weapon</th><th>Hit</th><th>Damage</th></tr>${attacks}</table>
          <p class="hint">Armor: ${escapeHtml(hero.armorName)}. Gear: ${escapeHtml(hero.gear)}. Hit dice: ${hero.level}${
            rollButton(`1d${hero.hitDie}${signed(hero.mods.con)}`, 'Hit die', `d${hero.hitDie}`)}.</p>
          ${resources ? `<div class="chips">${resources}</div>` : ''}
        </section>
        ${spellPanel(hero)}
        <section class="panel">
          <h3>Features &amp; traits</h3>
          <ul class="feature-list">${features}</ul>
          ${!hero.subclass && hero.subclassLevel ? `<p class="hint">Chooses ${escapeHtml(hero.subclassName)} at level ${hero.subclassLevel}.</p>` : ''}
          <p class="hint"><strong>${escapeHtml(hero.raceName)} traits:</strong> ${traits}. <strong>Languages:</strong> ${escapeHtml(hero.languages.join(', '))}.</p>
          ${hero.improvements.length ? `<p class="hint">Ability Score Improvements: ${hero.improvements.map((a) => a.toUpperCase()).join(', ')}.</p>` : ''}
        </section>
      </div>
    </div>

    ${includePersonality ? personalityPanel(hero) : ''}
  </div>`;
}

// Heroes start unnamed, so sentences fall back to “This hero”.
export const firstName = (hero) => hero.name?.trim().split(' ')[0] || 'This hero';

// Each line is tappable for Cut / Love, like everywhere else the house book shows up.
const bookLine = (key, text) => (text ? lineHtml({ key, text }) : '');

function personalityPanel(hero) {
  // The whole background line is the book entry; show its story part, tappable.
  const story = hero.background.story ? ` ${lineHtml({ key: 'hero.backgrounds', text: hero.background.line }, escapeHtml(hero.background.story))}` : '';
  return `<section class="panel persona">
    <h3>Who they are</h3>
    <p><strong>${escapeHtml(hero.background.name)}.</strong>${story}</p>
    ${hero.motivation ? `<p><strong>Adventures because</strong> ${escapeHtml(hero.name ? firstName(hero) : 'this hero')} ${bookLine('hero.motivations', hero.motivation)}.</p>` : ''}
    <p>${hero.quirk ? `<strong>Quirk:</strong> ${bookLine('hero.quirks', hero.quirk)}. ` : ''}${hero.flaw ? `<strong>Flaw:</strong> ${bookLine('hero.flaws', hero.flaw)}.` : ''}</p>
    ${hero.catchphrase ? `<p class="catchphrase">${bookLine('hero.catchphrases', hero.catchphrase)}</p>` : ''}
    ${hero.prompt ? `<p class="hero-prompt">${bookLine('hero.prompts', hero.prompt)}</p>` : ''}
  </section>`;
}

// Backgrounds are written “Name: story”. Ones added in Settings get two random skills.
function drawBackground(skillIds) {
  const drawn = draw('hero.backgrounds');
  const text = drawn?.text ?? 'Drifter: Nobody asks where you came from.';
  const split = text.indexOf(':');
  const name = split > 0 ? text.slice(0, split).trim() : text.trim();
  const story = split > 0 ? text.slice(split + 1).trim() : '';
  const skills = drawn?.line?.skills ?? shuffle(skillIds).slice(0, 2);
  return { name, story, skills, line: text };
}

function heroAsText(hero, includePersonality) {
  const spellNames = hero.spellcasting
    ? [...hero.spellcasting.cantrips, ...Object.values(hero.spellcasting.byLevel).flat()].map((id) => data.rules.spells[id]?.name ?? id)
    : [];
  return [
    `${hero.name ? `${hero.name} — ` : ''}Level ${hero.level} ${hero.raceName} ${hero.className}${subclassLabel(hero) ? ` (${subclassLabel(hero)})` : ''}`,
    `AC ${hero.armorClass} · HP ${hero.hitPoints} · Speed ${hero.speed} · Prof +${hero.proficiency}`,
    ABILITIES.map((a) => `${a.toUpperCase()} ${hero.scores[a]} (${signed(hero.mods[a])})`).join(' · '),
    `Skills: ${hero.skills.join(', ')}`,
    `Attacks: ${hero.attacks.map((a) => `${a.name} ${signed(a.toHit)} ${a.damage}`).join('; ')}`,
    spellNames.length && `Spells: ${spellNames.join(', ')}`,
    `Features: ${hero.features.map((f) => f.name).join(', ')}`,
    includePersonality && [`${hero.background.name}.`, hero.motivation && `${firstName(hero)} ${hero.motivation}.`, hero.quirk && `Quirk: ${hero.quirk}.`, hero.flaw && `Flaw: ${hero.flaw}.`, hero.catchphrase, hero.prompt].filter(Boolean).join(' '),
  ].filter(Boolean).join('\n');
}

/* Tab wiring */

let currentHero = null;
const includePersonality = () => $('#hero-personality').checked;

let editing = false;

function showHero(hero) {
  currentHero = hero;
  storage.write('current-hero', hero); // edits survive a reload
  $('#hero-sheet').innerHTML = editing
    ? renderEditor(hero, { proficienciesDefault: defaultProficiencies(hero) })
    : renderSheet(hero, { includePersonality: includePersonality() });
  $('#add-to-party').textContent = isInParty(hero) ? '✓ In party' : '+ Add to party';
}

// After typing in the editor: save, and refresh the few numbers shown beside the fields.
function afterEdit() {
  storage.write('current-hero', currentHero);
  updatePartyMember(currentHero);
  for (const a of ABILITIES) {
    const mod = $(`[data-edit="score:${a}"]`)?.closest('.edit-ability')?.querySelector('.edit-ability__mod');
    if (mod) mod.textContent = signed(currentHero.mods[a]);
  }
  const hint = (key, text) => { const input = $(`[data-edit="${key}"]`); if (input) input.placeholder = text; };
  hint('proficiency', `${currentHero.proficiency} (from level)`);
  hint('initiative', `${signed(currentHero.mods.dex)} (Dex)`);
  if (currentHero.spellcasting) {
    hint('spellDC', `${currentHero.spellcasting.saveDC} (worked out)`);
    hint('spellAttack', `${signed(currentHero.spellcasting.attackBonus)} (worked out)`);
  }
}

function renderParty() {
  $('#party-list').innerHTML = party.length
    ? party.map((member) => `<li>
        <button class="party-member" data-hero="${member.id}">${decorativeImage(CLASS_PORTRAITS[member.classId], 'party-member__avatar')}<strong>${escapeHtml(member.name || `${member.className}`)}</strong><span>Lvl ${member.level} ${escapeHtml(member.raceName)} ${escapeHtml(member.className)}</span></button>
        <button class="close-button" data-remove="${member.id}" aria-label="Remove ${escapeHtml(member.name || member.className)}">×</button>
      </li>`).join('')
    : '<li class="empty-state">No one yet. Roll a hero and add them.</li>';
}

function rollHero() {
  editing = false;
  showHero(generateHero({
    classChoice: $('#hero-class').value,
    levelChoice: $('#hero-level').value,
    mode: $('#hero-mode').value,
    scoreMethod: $('#hero-scores').value,
  }));
}

export function initHero() {
  // The optional name box on the sheet, and every field of the editor.
  const sheet = $('#hero-sheet');
  sheet.addEventListener('input', (event) => {
    if (!currentHero) return;
    if (event.target.matches('[data-hero-name]')) {
      currentHero.name = event.target.value.trim();
      storage.write('current-hero', currentHero);
    }
    const key = event.target.dataset.edit;
    if (key && event.target.type !== 'checkbox' && event.target.tagName !== 'SELECT') {
      applyEdit(currentHero, key, event.target.value);
      afterEdit();
    }
  });
  sheet.addEventListener('change', (event) => {
    if (!currentHero) return;
    if (event.target.matches('[data-hero-name]')) updatePartyMember(currentHero);
    const key = event.target.dataset.edit;
    if (key && (event.target.type === 'checkbox' || event.target.tagName === 'SELECT')) {
      applyEdit(currentHero, key, event.target.value, event.target.checked);
      afterEdit();
    }
  });
  sheet.addEventListener('click', (event) => {
    if (!currentHero) return;
    if (event.target.closest('[data-edit-hero]')) {
      editing = true;
      showHero(currentHero);
      sheet.scrollIntoView({ block: 'start' });
      return;
    }
    if (event.target.closest('[data-level-up]')) {
      const notes = levelUp(currentHero);
      updatePartyMember(currentHero);
      showHero(currentHero);
      sheet.insertAdjacentHTML('afterbegin', `<div class="panel level-up-notes" role="status">
        <strong>Level ${currentHero.level}!</strong>
        <ul>${notes.map((n) => `<li>${escapeHtml(n)}</li>`).join('')}</ul>
        <button class="text-button" data-dismiss-notes>Got it</button>
      </div>`);
      return;
    }
    if (event.target.closest('[data-dismiss-notes]')) {
      event.target.closest('.level-up-notes').remove();
      return;
    }
    const action = event.target.closest('[data-edit-action]')?.dataset.editAction;
    if (!action) return;
    if (action === 'done') {
      editing = false;
      showHero(currentHero);
      sheet.scrollIntoView({ block: 'start' });
      return;
    }
    if (action === 'reset') resetToGenerated(currentHero);
    else applyEdit(currentHero, action);
    updatePartyMember(currentHero);
    showHero(currentHero);
  });
  const { classes } = data.rules;
  $('#hero-class').innerHTML = '<option value="random">Any class</option>' +
    Object.entries(classes).map(([id, cls]) => `<option value="${id}">${escapeHtml(cls.name)}</option>`).join('');

  $('#roll-hero').addEventListener('click', rollHero);
  $('#add-to-party').addEventListener('click', () => {
    if (!currentHero) return;
    addToParty(currentHero);
    showHero(currentHero);
  });

  $('#party-list').addEventListener('click', (event) => {
    const remove = event.target.closest('[data-remove]');
    const member = event.target.closest('[data-hero]');
    if (remove) {
      removeFromParty(remove.dataset.remove);
      if (currentHero) showHero(currentHero);
    } else if (member) {
      showHero(party.find((m) => m.id === member.dataset.hero));
      $('#hero-sheet').scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  });

  $('#copy-hero').addEventListener('click', ({ currentTarget: button }) => {
    if (!currentHero) return;
    navigator.clipboard.writeText(heroAsText(currentHero, showsWho(currentHero, includePersonality()))).then(
      () => (button.textContent = 'Copied'),
      () => (button.textContent = 'Copy failed'),
    );
    setTimeout(() => (button.textContent = 'Copy as text'), 1600);
  });

  $('#hero-personality').checked = storage.read('show-personality', false);
  // The classic sheet is the default. (Devices that remembered an older choice start over once.)
  if (!storage.read('export-style-v2')) {
    storage.write('export-style', null);
    storage.write('export-style-v2', true);
  }
  const chosen = storage.read('export-style');
  $('#export-style').value = ['classic', 'official', 'player'].includes(chosen) ? chosen : 'classic';
  // Once the DM has loaded the official sheet, it becomes the default export.
  loadTemplate().then((template) => {
    if (template && !chosen) $('#export-style').value = 'official';
  });
  $('#export-style').addEventListener('change', () => storage.write('export-style', $('#export-style').value));
  $('#hero-personality').addEventListener('change', () => {
    storage.write('show-personality', includePersonality());
    if (currentHero) showHero(currentHero);
  });

  $('#export-pdf').addEventListener('click', async ({ currentTarget: button }) => {
    if (!currentHero) return;
    const status = $('#export-status');
    button.disabled = true;
    status.textContent = 'Building PDF…';
    const { exportHeroPdf } = await import('./export-pdf.js'); // only loads when someone exports
    status.textContent = await exportHeroPdf(currentHero, { includePersonality: includePersonality(), style: $('#export-style').value });
    button.disabled = false;
    setTimeout(() => (status.textContent = ''), 5000);
  });

  onPartyChange(renderParty);
  renderParty();
  // Come back to the last hero (with any edits); roll a fresh one the first time.
  const saved = storage.read('current-hero');
  try {
    if (saved?.scores && saved?.mods) showHero(saved);
    else rollHero();
  } catch {
    rollHero();
  }
}

