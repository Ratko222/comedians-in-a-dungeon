import { ridiculousThemes } from './content.js';
import { pick } from './util.js';

// Attack names get swapped by what they are; anything unrecognised becomes the theme's weapon.
const ATTACK_SWAPS = [
  [/breath|spit|spray/i, (theme) => `${theme.breath} Breath`],
  [/bite|beak|fangs?/i, (theme) => theme.bite],
  [/claws?|talons?/i, () => 'Dramatic Swipe'],
  [/fist|slam|punch|unarmed/i, () => 'Belly Flop'],
  [/tail/i, () => 'Tail Wiggle'],
  [/sting|stinger/i, () => 'Pokey Bit'],
  [/tentacles?|pseudopod/i, () => 'Wet Noodle'],
  [/gore|horns?|ram/i, () => 'Headbutt of Disapproval'],
  [/rock|boulder/i, () => 'Thrown Sandwich'],
  [/touch|drain/i, () => 'Awkward Hug'],
  [/gaze/i, () => 'Disappointed Stare'],
];

const TRAILING_NOUNS = /(dragon|wyrmling|ape|goblin|hobgoblin|bugbear|orc|ogre|troll|giant|wolf|bear|owlbear|spider|skeleton|zombie|ghoul|ghost|lich|vampire|mage|bandit|knight|guard|elemental|golem|hag|hydra|naga|worm|kraken|demon|devil|imp|kobold|gnoll|harpy|wyvern|griffon|basilisk|mimic|ooze|pudding|cube)$/i;

// The creature word to keep, so a "Young Black Dragon" stays recognisably a dragon.
function baseNoun(name) {
  const words = name.replace(/\(.*?\)/g, '').replace(/,.*$/, '').trim().split(/\s+/);
  const last = words[words.length - 1];
  return TRAILING_NOUNS.test(last) ? last : words.slice(-1)[0];
}

function ridiculousName(monsterName) {
  const theme = pick(ridiculousThemes);
  return { theme, name: `${pick(theme.words)} ${baseNoun(monsterName)}` };
}

function ridiculousAttack(attackName, theme) {
  const swap = ATTACK_SWAPS.find(([pattern]) => pattern.test(attackName));
  return swap ? swap[1](theme) : theme.weapon;
}

// Returns display names; the monster's stats are untouched.
export function makeRidiculous(monster) {
  const { theme, name } = ridiculousName(monster.name);
  const attacks = Object.fromEntries((monster.actions ?? []).map((a) => [a.name, ridiculousAttack(a.name, theme)]));
  return { name, attacks };
}
