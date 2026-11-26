// Everything a 5E character sheet shows for a hero, worked out once. Both the built-in classic
// sheet and the official fillable PDF draw from this, so they always agree.
import { data } from './data.js';
import { ABILITIES, ABILITY_NAMES, describeResource, signed } from './util.js';

export const SKILLS = [
  ['acrobatics', 'Acrobatics'], ['animal-handling', 'Animal Handling'], ['arcana', 'Arcana'], ['athletics', 'Athletics'],
  ['deception', 'Deception'], ['history', 'History'], ['insight', 'Insight'], ['intimidation', 'Intimidation'],
  ['investigation', 'Investigation'], ['medicine', 'Medicine'], ['nature', 'Nature'], ['perception', 'Perception'],
  ['performance', 'Performance'], ['persuasion', 'Persuasion'], ['religion', 'Religion'], ['sleight-of-hand', 'Sleight of Hand'],
  ['stealth', 'Stealth'], ['survival', 'Survival'],
];

const ABBR = { str: 'Str', dex: 'Dex', con: 'Con', int: 'Int', wis: 'Wis', cha: 'Cha' };

// Values a person may have typed over in the hero editor.
export const skillBonusOf = (hero, skill) => hero.mods[data.rules.skills[skill]]
  + (hero.skills.includes(skill) ? hero.proficiency : 0) + (hero.expertise.includes(skill) ? hero.proficiency : 0);
export const initiativeOf = (hero) => hero.overrides?.initiative ?? hero.mods.dex;
export const passiveOf = (hero) => hero.overrides?.passive ?? 10 + skillBonusOf(hero, 'perception');
export const subclassLabel = (hero) => (hero.subclass || hero.overrides?.subclass ? hero.subclassName : '');
// “Who they are” shows when the box is ticked, or when someone filled it in by hand.
export const showsWho = (hero, ticked) => Boolean(ticked || hero.showWhoTheyAre);
const spellName = (id) => data.rules.spells[id]?.name ?? id;

export function sheetValues(hero, options = {}) {
  const includePersonality = showsWho(hero, options.includePersonality);
  const skillBonus = (skill) => skillBonusOf(hero, skill);
  const s = hero.spellcasting;

  const features = [
    ...(hero.raceTraits ?? []).map((t) => `${t.name ?? t} (${hero.raceName})`),
    hero.fightingStyle && `Fighting Style: ${hero.fightingStyle}`,
    ...hero.features.filter((f) => !/^ability score improvement/i.test(f.name)).map((f) => (f.level ? `${f.name} (level ${f.level})` : f.name)),
    ...(hero.resources ?? []).map(([key, value]) => {
      const { label, value: amount } = describeResource(key, value);
      return amount ? `${label}: ${amount}` : label;
    }),
  ].filter(Boolean);

  const proficiencies = data.rules.classes[hero.classId]?.proficiencies ?? [];
  const proficienciesLine = hero.proficienciesText ?? (proficiencies.length ? `Proficiencies: ${proficiencies.join(', ')}.` : '');

  return {
    name: hero.name,
    classLevel: `${hero.className} ${hero.level}${subclassLabel(hero) ? ` (${subclassLabel(hero)})` : ''}`,
    // The background (and its story) only shows when “Who they are” is ticked.
    background: includePersonality ? hero.background.name : '',
    race: hero.raceName,
    alignment: hero.alignment ?? '',
    proficiency: signed(hero.proficiency),
    armorClass: String(hero.armorClass),
    initiative: signed(initiativeOf(hero)),
    speed: `${hero.speed} ft`,
    hitPointMax: String(hero.hitPoints),
    hitDice: `${hero.level}d${hero.hitDie}`,
    abilities: ABILITIES.map((a) => ({
      key: a, name: ABILITY_NAMES[a], score: String(hero.scores[a]), mod: signed(hero.mods[a]),
      save: signed(hero.mods[a] + (hero.saves.includes(a) ? hero.proficiency : 0)), saveProficient: hero.saves.includes(a),
    })),
    skills: SKILLS.map(([key, label]) => ({
      key, label, ability: ABBR[data.rules.skills[key]], value: signed(skillBonus(key)),
      proficient: hero.skills.includes(key), expert: hero.expertise.includes(key),
    })),
    passivePerception: String(passiveOf(hero)),
    weapons: hero.attacks.slice(0, 3).map((a) => ({ name: a.name, bonus: signed(a.toHit), damage: `${a.damage} ${a.damageType}` })),
    attackNotes: [
      ...hero.attacks.slice(3).map((a) => `${a.name}: ${signed(a.toHit)} to hit, ${a.damage} ${a.damageType}.`),
      ...hero.attacks.filter((a) => a.notes).map((a) => `${a.name}: ${a.notes}.`),
      s && `Spell attack ${signed(s.attackBonus)}, spell save DC ${s.saveDC} (${ABILITY_NAMES[s.ability]}).`,
      s?.cantrips?.length && `Cantrips: ${s.cantrips.map(spellName).join(', ')}.`,
    ].filter(Boolean).join('\n'),
    proficienciesText: [
      proficienciesLine,
      hero.expertise.length && `Expertise: ${hero.expertise.map((k) => k.replace(/-/g, ' ')).join(', ')}.`,
      `Languages: ${hero.languages.join(', ')}.`,
    ].filter(Boolean).join('\n\n'),
    equipment: [hero.armorName, ...hero.gear.split(/,\s*/), ...hero.attacks.map((a) => a.name)]
      .filter((item, i, all) => item && all.indexOf(item) === i),
    features,
    // “Who they are” stays blank for the player to fill in, unless the DM asked for it.
    personality: includePersonality ? {
      traits: [hero.quirk && `${hero.quirk}.`, hero.catchphrase].filter(Boolean).join('\n'),
      ideals: hero.motivation ? `${hero.name?.trim().split(' ')[0] || 'This hero'} ${hero.motivation}.` : '',
      bonds: hero.prompt ?? '',
      flaws: hero.flaw ? `${hero.flaw}.` : '',
      backstory: `${hero.background.name}. ${hero.background.story}`,
    } : null,
    spells: s ? {
      className: hero.className,
      ability: ABILITY_NAMES[s.ability],
      saveDC: String(s.saveDC),
      attack: signed(s.attackBonus),
      cantrips: s.cantrips.map(spellName),
      levels: Object.fromEntries(s.slots.map(([level, total]) => [level, {
        slots: String(total),
        spells: (s.byLevel[level] ?? []).map((id) => ({ name: spellName(id), prepared: !s.knowsSpells || Boolean(s.alwaysPrepared?.includes(id)) })),
      }])),
    } : null,
  };
}

export const defaultProficiencies = (hero) => {
  const list = data.rules.classes[hero.classId]?.proficiencies ?? [];
  return list.length ? `Proficiencies: ${list.join(', ')}.` : '';
};
