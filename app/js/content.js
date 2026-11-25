// Build advice and the show's structure. Rules data lives in data/rules.json; every joke,
// name and table line lives in data/house.json (the house book, editable in Settings).

// Spells players actually reach for, best first. Spell ids must exist in the SRD.
export const spellPicks = {
  bard: {
    0: ['vicious-mockery', 'minor-illusion', 'mage-hand', 'prestidigitation', 'light', 'dancing-lights', 'message'],
    1: ['healing-word', 'hideous-laughter', 'charm-person', 'sleep', 'silent-image', 'feather-fall', 'thunderwave', 'comprehend-languages'],
    2: ['suggestion', 'invisibility', 'heat-metal', 'hold-person', 'shatter', 'enhance-ability', 'knock', 'calm-emotions', 'detect-thoughts'],
    3: ['hypnotic-pattern', 'fear', 'dispel-magic', 'major-image', 'tongues', 'sending', 'clairvoyance', 'speak-with-dead'],
    4: ['polymorph', 'greater-invisibility', 'dimension-door', 'confusion', 'compulsion', 'freedom-of-movement'],
    5: ['animate-objects', 'hold-monster', 'dominate-person', 'mass-cure-wounds', 'seeming', 'geas', 'awaken'],
    6: ['mass-suggestion', 'irresistible-dance', 'eyebite', 'true-seeing', 'programmed-illusion'],
    7: ['forcecage', 'teleport', 'etherealness', 'regenerate', 'mirage-arcane', 'project-image'],
    8: ['feeblemind', 'power-word-stun', 'mind-blank', 'dominate-monster', 'glibness'],
    9: ['foresight', 'power-word-kill', 'true-polymorph'],
  },
  cleric: {
    0: ['sacred-flame', 'guidance', 'spare-the-dying', 'light', 'thaumaturgy', 'resistance'],
    1: ['healing-word', 'bless', 'guiding-bolt', 'shield-of-faith', 'cure-wounds', 'command', 'sanctuary', 'inflict-wounds', 'detect-magic'],
    2: ['spiritual-weapon', 'aid', 'hold-person', 'lesser-restoration', 'silence', 'prayer-of-healing', 'augury', 'blindness-deafness'],
    3: ['spirit-guardians', 'revivify', 'dispel-magic', 'mass-healing-word', 'speak-with-dead', 'daylight', 'bestow-curse'],
    4: ['banishment', 'guardian-of-faith', 'death-ward', 'freedom-of-movement', 'locate-creature'],
    5: ['flame-strike', 'greater-restoration', 'mass-cure-wounds', 'raise-dead', 'insect-plague', 'scrying', 'commune'],
    6: ['heal', 'heroes-feast', 'harm', 'word-of-recall', 'blade-barrier', 'true-seeing'],
    7: ['regenerate', 'resurrection', 'plane-shift', 'fire-storm', 'divine-word'],
    8: ['holy-aura', 'earthquake', 'antimagic-field'],
    9: ['mass-heal', 'gate', 'true-resurrection', 'astral-projection'],
  },
  druid: {
    0: ['shillelagh', 'produce-flame', 'guidance', 'druidcraft', 'poison-spray', 'resistance'],
    1: ['entangle', 'healing-word', 'goodberry', 'faerie-fire', 'thunderwave', 'speak-with-animals', 'fog-cloud', 'cure-wounds', 'animal-friendship', 'jump'],
    2: ['moonbeam', 'pass-without-trace', 'heat-metal', 'spike-growth', 'flaming-sphere', 'barkskin', 'lesser-restoration', 'gust-of-wind'],
    3: ['call-lightning', 'conjure-animals', 'plant-growth', 'dispel-magic', 'water-breathing', 'sleet-storm', 'wind-wall'],
    4: ['polymorph', 'giant-insect', 'conjure-woodland-beings', 'freedom-of-movement', 'ice-storm', 'stoneskin', 'blight'],
    5: ['insect-plague', 'wall-of-stone', 'mass-cure-wounds', 'awaken', 'tree-stride', 'greater-restoration', 'reincarnate', 'conjure-elemental'],
    6: ['sunbeam', 'heal', 'wall-of-thorns', 'transport-via-plants', 'move-earth', 'heroes-feast'],
    7: ['regenerate', 'fire-storm', 'reverse-gravity', 'plane-shift', 'mirage-arcane'],
    8: ['earthquake', 'sunburst', 'animal-shapes', 'control-weather', 'feeblemind'],
    9: ['shapechange', 'foresight', 'storm-of-vengeance', 'true-resurrection'],
  },
  paladin: {
    1: ['bless', 'shield-of-faith', 'command', 'cure-wounds', 'divine-favor', 'heroism', 'protection-from-evil-and-good', 'detect-evil-and-good'],
    2: ['aid', 'find-steed', 'lesser-restoration', 'magic-weapon', 'zone-of-truth', 'branding-smite'],
    3: ['revivify', 'dispel-magic', 'remove-curse', 'daylight', 'create-food-and-water'],
    4: ['banishment', 'death-ward', 'locate-creature'],
    5: ['dispel-evil-and-good', 'raise-dead', 'geas'],
  },
  ranger: {
    1: ['hunters-mark', 'goodberry', 'cure-wounds', 'fog-cloud', 'speak-with-animals', 'longstrider', 'jump', 'animal-friendship'],
    2: ['pass-without-trace', 'spike-growth', 'silence', 'lesser-restoration', 'darkvision', 'locate-object', 'barkskin'],
    3: ['conjure-animals', 'plant-growth', 'water-breathing', 'wind-wall'],
    4: ['freedom-of-movement', 'stoneskin', 'locate-creature'],
    5: ['tree-stride', 'commune-with-nature'],
  },
  sorcerer: {
    0: ['fire-bolt', 'mage-hand', 'minor-illusion', 'prestidigitation', 'ray-of-frost', 'shocking-grasp', 'light', 'chill-touch'],
    1: ['shield', 'magic-missile', 'sleep', 'burning-hands', 'feather-fall', 'charm-person', 'thunderwave', 'mage-armor'],
    2: ['misty-step', 'scorching-ray', 'hold-person', 'web', 'mirror-image', 'suggestion', 'invisibility', 'enlarge-reduce', 'darkness'],
    3: ['fireball', 'haste', 'counterspell', 'fly', 'hypnotic-pattern', 'lightning-bolt', 'fear'],
    4: ['polymorph', 'greater-invisibility', 'banishment', 'dimension-door', 'wall-of-fire'],
    5: ['telekinesis', 'cone-of-cold', 'animate-objects', 'hold-monster', 'dominate-person'],
    6: ['disintegrate', 'chain-lightning', 'mass-suggestion', 'globe-of-invulnerability', 'true-seeing'],
    7: ['finger-of-death', 'teleport', 'delayed-blast-fireball', 'plane-shift', 'reverse-gravity'],
    8: ['sunburst', 'power-word-stun', 'dominate-monster', 'incendiary-cloud'],
    9: ['wish', 'meteor-swarm', 'time-stop', 'power-word-kill'],
  },
  warlock: {
    0: ['eldritch-blast', 'minor-illusion', 'mage-hand', 'prestidigitation', 'chill-touch', 'true-strike'],
    1: ['hellish-rebuke', 'charm-person', 'protection-from-evil-and-good', 'unseen-servant', 'comprehend-languages', 'expeditious-retreat'],
    2: ['misty-step', 'hold-person', 'invisibility', 'suggestion', 'mirror-image', 'darkness', 'shatter', 'spider-climb'],
    3: ['hypnotic-pattern', 'counterspell', 'fly', 'fear', 'vampiric-touch', 'dispel-magic', 'gaseous-form'],
    4: ['banishment', 'dimension-door', 'blight'],
    5: ['hold-monster', 'scrying', 'dream', 'contact-other-plane'],
  },
  wizard: {
    0: ['fire-bolt', 'mage-hand', 'minor-illusion', 'prestidigitation', 'ray-of-frost', 'shocking-grasp', 'light', 'message'],
    1: ['shield', 'magic-missile', 'find-familiar', 'sleep', 'detect-magic', 'mage-armor', 'grease', 'feather-fall', 'hideous-laughter', 'silent-image', 'unseen-servant', 'comprehend-languages', 'identify', 'color-spray'],
    2: ['misty-step', 'web', 'invisibility', 'mirror-image', 'hold-person', 'scorching-ray', 'suggestion', 'knock', 'levitate', 'rope-trick', 'arcane-lock'],
    3: ['fireball', 'counterspell', 'fly', 'haste', 'hypnotic-pattern', 'dispel-magic', 'lightning-bolt', 'slow', 'tiny-hut', 'sending', 'animate-dead'],
    4: ['polymorph', 'greater-invisibility', 'banishment', 'dimension-door', 'wall-of-fire', 'arcane-eye', 'black-tentacles', 'secret-chest', 'resilient-sphere'],
    5: ['wall-of-force', 'cone-of-cold', 'animate-objects', 'telekinesis', 'hold-monster', 'scrying', 'teleportation-circle', 'cloudkill'],
    6: ['disintegrate', 'chain-lightning', 'globe-of-invulnerability', 'true-seeing', 'mass-suggestion', 'contingency', 'freezing-sphere'],
    7: ['forcecage', 'plane-shift', 'teleport', 'finger-of-death', 'reverse-gravity', 'simulacrum', 'magnificent-mansion'],
    8: ['maze', 'mind-blank', 'feeblemind', 'sunburst', 'power-word-stun', 'clone'],
    9: ['wish', 'time-stop', 'meteor-swarm', 'foresight', 'power-word-kill', 'true-polymorph'],
  },
};

// One of these is slipped into most spell lists, if the class can cast it.
export const comicSpells = [
  'hideous-laughter', 'prestidigitation', 'grease', 'animal-friendship', 'speak-with-animals',
  'enlarge-reduce', 'thaumaturgy', 'druidcraft', 'minor-illusion', 'silent-image', 'unseen-servant',
  'irresistible-dance', 'polymorph', 'fog-cloud', 'levitate', 'reincarnate', 'alter-self', 'seeming',
  'magic-mouth', 'animate-objects', 'spider-climb', 'feather-fall', 'vicious-mockery', 'tongues',
  'command', 'zone-of-truth', 'create-food-and-water', 'purify-food-and-drink',
];

// Ability scores are assigned in this order, highest first.
export const builds = {
  barbarian: [{ name: 'Raging bruiser', abilities: ['str', 'con', 'dex', 'wis', 'cha', 'int'], kit: 'barbarian' }],
  bard: [
    { name: 'Silver-tongued face', abilities: ['cha', 'dex', 'con', 'wis', 'int', 'str'], kit: 'bard' },
    { name: 'Duelling bard', abilities: ['cha', 'dex', 'con', 'wis', 'int', 'str'], kit: 'bard' },
  ],
  cleric: [
    { name: 'Front-line priest', abilities: ['wis', 'con', 'str', 'dex', 'cha', 'int'], kit: 'cleric' },
    { name: 'Battlefield healer', abilities: ['wis', 'con', 'dex', 'str', 'cha', 'int'], kit: 'cleric' },
  ],
  druid: [{ name: 'Nature caster', abilities: ['wis', 'con', 'dex', 'int', 'cha', 'str'], kit: 'druid' }],
  fighter: [
    { name: 'Sword-and-board', abilities: ['str', 'con', 'dex', 'wis', 'cha', 'int'], kit: 'fighter', style: 'Defense' },
    { name: 'Archer', abilities: ['dex', 'con', 'wis', 'str', 'int', 'cha'], kit: 'fighterArcher', style: 'Archery' },
    { name: 'Great-weapon wrecker', abilities: ['str', 'con', 'dex', 'wis', 'int', 'cha'], kit: 'fighterGreatWeapon', style: 'Great Weapon Fighting' },
  ],
  monk: [{ name: 'Martial artist', abilities: ['dex', 'wis', 'con', 'str', 'int', 'cha'], kit: 'monk' }],
  paladin: [{ name: 'Holy tank', abilities: ['str', 'cha', 'con', 'wis', 'dex', 'int'], kit: 'paladin', style: 'Defense', styleLevel: 2 }],
  ranger: [
    { name: 'Archer scout', abilities: ['dex', 'wis', 'con', 'str', 'int', 'cha'], kit: 'ranger', style: 'Archery', styleLevel: 2 },
    { name: 'Twin blades', abilities: ['dex', 'con', 'wis', 'str', 'int', 'cha'], kit: 'ranger', style: 'Two-Weapon Fighting', styleLevel: 2 },
  ],
  rogue: [
    { name: 'Sneaky stabber', abilities: ['dex', 'con', 'int', 'wis', 'cha', 'str'], kit: 'rogue' },
    { name: 'Smooth talker', abilities: ['dex', 'cha', 'con', 'wis', 'int', 'str'], kit: 'rogue' },
  ],
  sorcerer: [{ name: 'Blaster', abilities: ['cha', 'con', 'dex', 'wis', 'int', 'str'], kit: 'sorcerer' }],
  warlock: [{ name: 'Eldritch blaster', abilities: ['cha', 'con', 'dex', 'wis', 'int', 'str'], kit: 'warlock' }],
  wizard: [
    { name: 'Battle mage', abilities: ['int', 'con', 'dex', 'wis', 'cha', 'str'], kit: 'wizard' },
    { name: 'Scholar', abilities: ['int', 'dex', 'con', 'wis', 'cha', 'str'], kit: 'wizard' },
  ],
};

// Races that suit each class. Chaos mode ignores this.
export const raceFits = {
  barbarian: ['half-orc', 'hill-dwarf', 'human', 'dragonborn'],
  bard: ['half-elf', 'tiefling', 'lightfoot-halfling', 'human'],
  cleric: ['hill-dwarf', 'human', 'half-elf', 'dragonborn'],
  druid: ['hill-dwarf', 'high-elf', 'human', 'half-elf'],
  fighter: ['human', 'half-orc', 'hill-dwarf', 'dragonborn'],
  monk: ['high-elf', 'human', 'lightfoot-halfling', 'half-elf'],
  paladin: ['dragonborn', 'half-elf', 'human', 'half-orc'],
  ranger: ['high-elf', 'human', 'lightfoot-halfling', 'half-elf'],
  rogue: ['lightfoot-halfling', 'high-elf', 'half-elf', 'tiefling'],
  sorcerer: ['tiefling', 'dragonborn', 'half-elf', 'human'],
  warlock: ['tiefling', 'half-elf', 'human', 'dragonborn'],
  wizard: ['rock-gnome', 'high-elf', 'human', 'tiefling'],
};

// Armour: base AC plus Dex up to maxDex (null = no cap, 0 = none).
// Unarmoured classes add a second ability instead.
const weapon = (name, damage, type, ability, notes = '') => ({ name, damage, type, ability, notes });
const longbow = weapon('Longbow', '1d8', 'piercing', 'dex', 'range 150/600');
const shortswords = weapon('Shortsword (×2)', '1d6', 'piercing', 'dex', 'finesse, light');
const lightCrossbow = weapon('Light crossbow', '1d8', 'piercing', 'dex', 'range 80/320');
const daggers = weapon('Dagger (×2)', '1d4', 'piercing', 'dex', 'finesse, light, thrown');

export const kits = {
  barbarian: {
    armor: { name: 'Unarmored Defense', base: 10, unarmored: 'con' },
    weapons: [
      weapon('Greataxe', '1d12', 'slashing', 'str', 'heavy, two-handed'),
      weapon('Handaxe (×2)', '1d6', 'slashing', 'str', 'light, thrown 20/60'),
      weapon('Javelin (×4)', '1d6', 'piercing', 'str', 'thrown 30/120'),
    ],
    gear: "Explorer's pack",
  },
  bard: {
    armor: { name: 'Leather armor', base: 11, maxDex: null },
    weapons: [weapon('Rapier', '1d8', 'piercing', 'dex', 'finesse'), weapon('Dagger', '1d4', 'piercing', 'dex', 'finesse, light, thrown 20/60')],
    gear: "Entertainer's pack, a lute with one suspicious dent",
  },
  cleric: {
    armor: { name: 'Scale mail', base: 14, maxDex: 2, shield: true },
    weapons: [weapon('Mace', '1d6', 'bludgeoning', 'str'), weapon('Light crossbow', '1d8', 'piercing', 'dex', 'range 80/320, loading')],
    gear: "Priest's pack, holy symbol",
  },
  druid: {
    armor: { name: 'Leather armor', base: 11, maxDex: null, shield: true },
    weapons: [weapon('Quarterstaff', '1d6', 'bludgeoning', 'str', 'versatile (1d8)'), weapon('Sickle', '1d4', 'slashing', 'dex', 'light')],
    gear: "Explorer's pack, druidic focus",
  },
  fighter: {
    armor: { name: 'Chain mail', base: 16, maxDex: 0, shield: true },
    weapons: [weapon('Longsword', '1d8', 'slashing', 'str', 'versatile (1d10)'), lightCrossbow],
    gear: "Dungeoneer's pack",
  },
  fighterArcher: {
    armor: { name: 'Leather armor', base: 11, maxDex: null },
    weapons: [longbow, shortswords],
    gear: "Explorer's pack, 20 arrows",
  },
  fighterGreatWeapon: {
    armor: { name: 'Chain mail', base: 16, maxDex: 0 },
    weapons: [weapon('Greatsword', '2d6', 'slashing', 'str', 'heavy, two-handed'), weapon('Javelin (×4)', '1d6', 'piercing', 'str', 'thrown 30/120')],
    gear: "Dungeoneer's pack",
  },
  monk: {
    armor: { name: 'Unarmored Defense', base: 10, unarmored: 'wis' },
    weapons: [
      weapon('Unarmed strike', 'martial-arts', 'bludgeoning', 'dex', 'martial arts'),
      weapon('Shortsword', '1d6', 'piercing', 'dex', 'finesse, light'),
      weapon('Dart (×10)', '1d4', 'piercing', 'dex', 'thrown 20/60'),
    ],
    gear: "Explorer's pack",
  },
  paladin: {
    armor: { name: 'Chain mail', base: 16, maxDex: 0, shield: true },
    weapons: [weapon('Longsword', '1d8', 'slashing', 'str', 'versatile (1d10)'), weapon('Javelin (×5)', '1d6', 'piercing', 'str', 'thrown 30/120')],
    gear: "Priest's pack, holy symbol",
  },
  ranger: {
    armor: { name: 'Scale mail', base: 14, maxDex: 2 },
    weapons: [longbow, shortswords],
    gear: "Explorer's pack, 20 arrows",
  },
  rogue: {
    armor: { name: 'Leather armor', base: 11, maxDex: null },
    weapons: [weapon('Rapier', '1d8', 'piercing', 'dex', 'finesse'), weapon('Shortbow', '1d6', 'piercing', 'dex', 'range 80/320'), daggers],
    gear: "Burglar's pack, thieves' tools",
  },
  sorcerer: {
    armor: { name: 'No armor', base: 10, maxDex: null },
    weapons: [lightCrossbow, daggers],
    gear: "Explorer's pack, arcane focus",
  },
  warlock: {
    armor: { name: 'Leather armor', base: 11, maxDex: null },
    weapons: [lightCrossbow, daggers],
    gear: "Scholar's pack, arcane focus",
  },
  wizard: {
    armor: { name: 'No armor (Mage Armor: 13 + Dex)', base: 10, maxDex: null },
    weapons: [weapon('Quarterstaff', '1d6', 'bludgeoning', 'str', 'versatile'), weapon('Dagger', '1d4', 'piercing', 'dex', 'finesse, light, thrown')],
    gear: "Scholar's pack, spellbook, arcane focus",
  },
};

export const terrains = {
  forest: 'Forest', swamp: 'Swamp', mountain: 'Mountains', cave: 'Underground caves', dungeon: 'Dungeon or crypt',
  desert: 'Desert', arctic: 'Frozen north', coast: 'Coast and sea', urban: 'City streets', planar: 'Other planes',
  grassland: 'Grasslands',
};

// One-hour bar show running order. The words (crowd prompts, wild magic, cards…) live in
// data/house.json and can be edited in Settings.
export const showRunningOrder = [
  { at: 0, minutes: 8, title: 'Warm-up and crowd work', kind: 'crowd', note: 'Explain the d20 in one line: high is good, 20 is amazing, 1 is a disaster. Hand out the audience cards and the players’ plain-English sheets. Ask the crowd prompts. If the bar has agreed to a Bar Tab, announce it: a natural 20 on a drinking roll gets that player a real drink.' },
  { at: 8, minutes: 5, title: 'Meet the heroes', kind: 'intro', note: 'Each player gives a name, a terrible day job, and why they’re adventuring. Read each player’s two best spells aloud. Roll a d20 for how famous the party is.' },
  { at: 13, minutes: 12, title: 'Scene 1: on the road', kind: 'fight', note: 'Something attacks while the heroes are distracted. Keep it short: three rounds, then the monsters flee or explode. Around minute 20, remind the crowd about their cards.' },
  { at: 25, minutes: 10, title: 'Campfire and backstories', kind: 'roleplay', note: 'Each hero tells why they really became an adventurer. The DM rolls a d20 to decide if it’s true. Good spot for a crowd vote.' },
  { at: 35, minutes: 15, title: 'Scene 2: the lair', kind: 'boss', note: 'The villain, the stolen thing, a speech. Let the crowd decide what the boss is made of (crowd vote, then rename it on the run sheet). Around minute 40, remind the crowd about their cards.' },
  { at: 50, minutes: 8, title: 'The twist and the ending', kind: 'finale', note: 'Reveal the twist. Last crowd vote decides how it ends.' },
  { at: 58, minutes: 2, title: 'Bows', kind: 'crowd', note: 'Thank the players, plug the next show.' },
];

// "Make it ridiculous": themes keep the monster's stats and swap its name and attacks.
export const ridiculousThemes = [
  { words: ['Blueberry Cake', 'Custard', 'Marzipan', 'Jelly', 'Cinnamon Bun', 'Pudding', 'Waffle'], breath: 'Syrup', weapon: 'Baguette', bite: 'Nibble' },
  { words: ['Sock', 'Mop', 'Laundry', 'Bath Mat', 'Teapot'], breath: 'Steam', weapon: 'Feather Duster', bite: 'Nip' },
  { words: ['Disco', 'Karaoke', 'Glitter', 'Jazz', 'Accordion'], breath: 'Glitter', weapon: 'Tambourine', bite: 'Love Bite' },
];
