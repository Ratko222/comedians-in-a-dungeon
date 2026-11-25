import { assetUrl, escapeHtml } from './util.js';

// Character cut-outs in assets/characters, all 440px tall.
const CHARACTERS = {
  bucket_paladin: { width: 250, alt: 'A paladin in a bucket helm, holding a spear and shield' },
  explorer: { width: 308, alt: 'A panicking explorer in a pith helmet with a banjo on his back' },
  ghost_butler: { width: 288, alt: 'A ghostly butler in a top hat carrying a steaming teacup' },
  goblin_thief: { width: 307, alt: 'A grinning goblin thief with a sack of loot' },
  jester_bard: { width: 239, alt: 'A jester bard in yellow motley with a lute' },
  kobold_miner: { width: 369, alt: 'A kobold miner with a pickaxe and torch' },
  mimic_chest: { width: 346, alt: 'A treasure chest mimic full of gold and teeth' },
  mushroom_folk: { width: 314, alt: 'A worried mushroom creature with a spotted cap' },
  necromancer: { width: 283, alt: 'A skeletal necromancer with a glowing skull staff' },
  owlbear: { width: 355, alt: 'A fluffy, slightly smug owlbear' },
  serpent: { width: 262, alt: 'A giant sea serpent with its mouth wide open' },
  skeleton_knight: { width: 206, alt: 'A skeleton knight with a curved sword' },
  swamp_witch: { width: 306, alt: 'A swamp witch with a wooden spoon and a pointed hat' },
  wizard: { width: 510, alt: 'A terrified old wizard clinging to a broomstick' },
};

export const CAST = [
  'wizard', 'explorer', 'jester_bard', 'goblin_thief', 'bucket_paladin', 'mushroom_folk', 'ghost_butler',
  'kobold_miner', 'swamp_witch', 'necromancer', 'skeleton_knight', 'owlbear', 'mimic_chest', 'serpent',
];

export const CLASS_PORTRAITS = {
  barbarian: 'kobold_miner',
  bard: 'jester_bard',
  cleric: 'ghost_butler',
  druid: 'swamp_witch',
  fighter: 'skeleton_knight',
  monk: 'mushroom_folk',
  paladin: 'bucket_paladin',
  ranger: 'explorer',
  rogue: 'goblin_thief',
  sorcerer: 'wizard',
  warlock: 'necromancer',
  wizard: 'wizard',
};

export const PLACE_ART = {
  tavern: 'jester_bard',
  town: 'ghost_butler',
  dungeon: 'mimic_chest',
  wilderness: 'owlbear',
  npcs: 'mushroom_folk',
};

// First match wins: specific monster names, then broad creature types.
const MONSTER_ART = [
  [/owlbear/, 'owlbear'],
  [/^were|wolf|bear|boar|ape$|tiger|lion|panther|elk/, 'owlbear'],
  [/mimic/, 'mimic_chest'],
  [/kobold/, 'kobold_miner'],
  [/goblin|hobgoblin|bugbear|bandit|thug|spy|assassin/, 'goblin_thief'],
  [/skeleton|zombie|wight|mummy|death-knight|minotaur-skeleton/, 'skeleton_knight'],
  [/ghost|specter|wraith|banshee|poltergeist|shadow|will-o/, 'ghost_butler'],
  [/hag|dryad|sprite|pixie|satyr/, 'swamp_witch'],
  [/lich|mage|necromancer|cult|priest|acolyte|archmage|druid/, 'necromancer'],
  [/myconid|shrieker|violet-fungus|gas-spore|treant|shambling|blight/, 'mushroom_folk'],
  [/serpent|snake|naga|plesiosaurus|shark|octopus|kraken|eel|hydra|purple-worm|dragon-turtle/, 'serpent'],
  [/knight|guard|veteran|gladiator|soldier|captain|noble/, 'bucket_paladin'],
];

const TYPE_ART = {
  undead: 'skeleton_knight',
  plant: 'mushroom_folk',
  fey: 'swamp_witch',
  humanoid: 'goblin_thief',
  dragon: 'serpent',
  beast: 'owlbear',
  monstrosity: 'owlbear',
  construct: 'mimic_chest',
  fiend: 'necromancer',
};

export function monsterArt(monster) {
  const match = MONSTER_ART.find(([pattern]) => pattern.test(monster.id));
  return match ? match[1] : TYPE_ART[monster.type.split(' ')[0]] ?? null;
}

// <img> for a character. Pass loading="eager" for art that's visible on first paint.
export function characterImage(id, className = '', { loading = 'lazy', alt } = {}) {
  const character = CHARACTERS[id];
  if (!character) return '';
  return `<img class="${className}" src="${assetUrl(`assets/characters/${id}.webp`)}" width="${character.width}" height="440"
    alt="${escapeHtml(alt ?? character.alt)}" loading="${loading}" decoding="async">`;
}

export const decorativeImage = (id, className = '') => characterImage(id, className, { alt: '' });
