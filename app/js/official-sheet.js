// Fills the official 5E character sheet (the fillable PDF the DM loads in Settings) with a hero.
// The PDF stays the DM's own copy; this only writes into its form fields, which stay editable.
import { data } from './data.js';
import { ABILITIES, ABILITY_NAMES, describeResource, loadScript, signed } from './util.js';

const loadPdfLib = () => loadScript('js/vendor/pdf-lib.min.js', () => window.PDFLib);

// Field names exactly as the sheet spells them (several end in a space).
const SCORE = { str: 'STR', dex: 'DEX', con: 'CON', int: 'INT', wis: 'WIS', cha: 'CHA' };
const MOD = { str: 'STRmod', dex: 'DEXmod ', con: 'CONmod', int: 'INTmod', wis: 'WISmod', cha: 'CHamod' };
const SAVE = { str: ['ST Strength', 'Check Box 11'], dex: ['ST Dexterity', 'Check Box 18'], con: ['ST Constitution', 'Check Box 19'],
  int: ['ST Intelligence', 'Check Box 20'], wis: ['ST Wisdom', 'Check Box 21'], cha: ['ST Charisma', 'Check Box 22'] };
const SKILL = {
  acrobatics: ['Acrobatics', 23], 'animal-handling': ['Animal', 24], arcana: ['Arcana', 25], athletics: ['Athletics', 26],
  deception: ['Deception ', 27], history: ['History ', 28], insight: ['Insight', 29], intimidation: ['Intimidation', 30],
  investigation: ['Investigation ', 31], medicine: ['Medicine', 32], nature: ['Nature', 33], perception: ['Perception ', 34],
  performance: ['Performance', 35], persuasion: ['Persuasion', 36], religion: ['Religion', 37], 'sleight-of-hand': ['SleightofHand', 38],
  stealth: ['Stealth ', 39], survival: ['Survival', 40],
};
const WEAPONS = [['Wpn Name', 'Wpn1 AtkBonus', 'Wpn1 Damage'], ['Wpn Name 2', 'Wpn2 AtkBonus ', 'Wpn2 Damage '], ['Wpn Name 3', 'Wpn3 AtkBonus ', 'Wpn3 Damage ']];

// Spell page, top to bottom: the text lines for each level, its slot box and the "prepared" circles.
// Worked out from the positions of the fields on the sheet.
const SPELL_PAGE = {
  cantrips: { lines: [1014, 1016, 1017, 1018, 1019, 1020, 1021, 1022] },
  1: { slots: 19, lines: [1015, 1023, 1024, 1025, 1026, 1027, 1028, 1029, 1030, 1031, 1032, 1033] },
  2: { slots: 20, lines: [1046, 1034, 1035, 1036, 1037, 1038, 1039, 1040, 1041, 1042, 1043, 1044, 1045] },
  3: { slots: 21, lines: [1048, 1047, 1049, 1050, 1051, 1052, 1053, 1054, 1055, 1056, 1057, 1058, 1059] },
  4: { slots: 22, lines: [1061, 1060, 1062, 1063, 1064, 1065, 1066, 1067, 1068, 1069, 1070, 1071, 1072] },
  5: { slots: 23, lines: [1074, 1073, 1075, 1076, 1077, 1078, 1079, 1080, 1081] },
  6: { slots: 24, lines: [1083, 1082, 1084, 1085, 1086, 1087, 1088, 1089, 1090] },
  7: { slots: 25, lines: [1092, 1091, 1093, 1094, 1095, 1096, 1097, 1098, 1099] },
  8: { slots: 26, lines: [10101, 10100, 10102, 10103, 10104, 10105, 10106] },
  9: { slots: 27, lines: [10108, 10107, 10109, 101010, 101011, 101012, 101013] },
};
let preparedBoxes = null; // spell line → its circle, read from the PDF itself on first use

const skillBonus = (hero, skill) => hero.mods[data.rules.skills[skill]]
  + (hero.skills.includes(skill) ? hero.proficiency : 0) + (hero.expertise.includes(skill) ? hero.proficiency : 0);

const spellName = (id) => data.rules.spells[id]?.name ?? id;

// Is this the fillable sheet? Checked when the DM loads it.
export async function checkTemplate(bytes) {
  const { PDFDocument } = await loadPdfLib();
  const pdf = await PDFDocument.load(bytes, { ignoreEncryption: true });
  const names = new Set(pdf.getForm().getFields().map((f) => f.getName()));
  const needed = ['CharacterName', 'ClassLevel', 'STR', 'Wpn Name', 'Spells 1014', 'SlotsTotal 19'];
  const missing = needed.filter((n) => !names.has(n));
  if (missing.length) throw new Error('That PDF isn’t the fillable 5E character sheet (its form fields are missing).');
  return pdf.getPageCount();
}

// The circles sit just left of each spell line; match them by position.
// (Page 1's checkboxes are numbered 11–40; everything above is on the spell page.)
function findPreparedBoxes(form, PDFCheckBox) {
  const rect = (field) => field.acroField.getWidgets()[0]?.getRectangle();
  const boxes = form.getFields().filter((f) => f instanceof PDFCheckBox && Number(f.getName().match(/^Check Box (\d+)$/)?.[1]) > 40)
    .map((f) => ({ name: f.getName(), r: rect(f) })).filter((b) => b.r);
  const map = {};
  for (const { lines } of Object.values(SPELL_PAGE)) {
    for (const n of lines) {
      const field = form.getFieldMaybe(`Spells ${n}`);
      const r = field && rect(field);
      if (!r) continue;
      const mid = r.y + r.height / 2;
      const box = boxes.find((b) => Math.abs(b.r.y + b.r.height / 2 - mid) <= 5 && b.r.x + b.r.width <= r.x + 4 && r.x - (b.r.x + b.r.width) < 25);
      if (box) map[n] = box.name;
    }
  }
  return map;
}

export async function buildOfficialSheet(hero, templateBytes, { includePersonality = false } = {}) {
  const { PDFDocument, PDFCheckBox, StandardFonts } = await loadPdfLib();
  const pdf = await PDFDocument.load(templateBytes, { ignoreEncryption: true });
  const form = pdf.getForm();
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  const supported = new Set(font.getCharacterSet());

  // The standard PDF font has no ą, č or ė: keep the letter, drop the accent.
  const fit = (text) => [...String(text ?? '')].map((ch) => {
    if (supported.has(ch.codePointAt(0)) || ch === '\n') return ch;
    const bare = ch.normalize('NFD').replace(/[̀-ͯ]/g, '');
    return [...bare].every((c) => supported.has(c.codePointAt(0))) ? bare : ch === '−' ? '-' : '';
  }).join('');

  // The sheet leaves most text sizes on “auto”, which makes long boxes huge. Fix them at a readable size.
  const SIZES = { multiline: 8, 'Wpn Name': 9, 'Wpn Name 2': 9, 'Wpn Name 3': 9, 'Wpn1 Damage': 7, 'Wpn2 Damage ': 7, 'Wpn3 Damage ': 7 };
  const set = (name, value) => {
    const field = form.getFieldMaybe(name);
    if (!field || value === undefined || value === null || value === '') return;
    field.setText(fit(value));
    const size = SIZES[name] ?? (field.isMultiline() ? SIZES.multiline : null);
    if (!size) return;
    try {
      field.setFontSize(size);
    } catch {
      // Some boxes keep their text settings on the widget only; give the field its own.
      field.acroField.setDefaultAppearance(`/Helv ${size} Tf 0 g`);
    }
  };
  const tick = (name, on = true) => {
    if (!name) return;
    const field = form.getFieldMaybe(name);
    if (field && on) field.check();
  };

  /* Page 1 */
  set('CharacterName', hero.name);
  set('ClassLevel', `${hero.className} ${hero.level}${hero.subclassName && hero.level >= hero.subclassLevel ? ` (${hero.subclassName})` : ''}`);
  set('Background', hero.background.name);
  set('Race ', hero.raceName);
  set('ProfBonus', signed(hero.proficiency));
  set('AC', hero.armorClass);
  set('Initiative', signed(hero.mods.dex));
  set('Speed', `${hero.speed} ft`);
  set('HPMax', hero.hitPoints);
  set('HDTotal', `${hero.level}d${hero.hitDie}`);

  for (const a of ABILITIES) {
    set(SCORE[a], hero.scores[a]);
    set(MOD[a], signed(hero.mods[a]));
    const [field, box] = SAVE[a];
    const proficient = hero.saves.includes(a);
    set(field, signed(hero.mods[a] + (proficient ? hero.proficiency : 0)));
    tick(box, proficient);
  }
  for (const [skill, [field, box]] of Object.entries(SKILL)) {
    set(field, signed(skillBonus(hero, skill)));
    tick(`Check Box ${box}`, hero.skills.includes(skill));
  }
  set('Passive', 10 + skillBonus(hero, 'perception'));

  hero.attacks.slice(0, 3).forEach((attack, i) => {
    const [name, bonus, damage] = WEAPONS[i];
    set(name, attack.name);
    set(bonus, signed(attack.toHit));
    set(damage, `${attack.damage} ${attack.damageType}`);
  });
  const s = hero.spellcasting;
  const attackNotes = [
    ...hero.attacks.slice(3).map((a) => `${a.name}: ${signed(a.toHit)} to hit, ${a.damage} ${a.damageType}.`),
    ...hero.attacks.filter((a) => a.notes).map((a) => `${a.name}: ${a.notes}.`),
    s && `Spell attack ${signed(s.attackBonus)}, spell save DC ${s.saveDC} (${ABILITY_NAMES[s.ability]}).`,
    s?.cantrips?.length && `Cantrips: ${s.cantrips.map(spellName).join(', ')}.`,
  ].filter(Boolean);
  set('AttacksSpellcasting', attackNotes.join('\n'));

  const proficiencies = [
    ...(data.rules.classes[hero.classId]?.proficiencies ?? []),
  ];
  set('ProficienciesLang', [
    proficiencies.length && `Proficiencies: ${proficiencies.join(', ')}.`,
    hero.expertise.length && `Expertise: ${hero.expertise.map((k) => k.replace(/-/g, ' ')).join(', ')}.`,
    `Languages: ${hero.languages.join(', ')}.`,
  ].filter(Boolean).join('\n\n'));

  set('Equipment', [hero.armorName, ...hero.gear.split(/,\s*/), ...hero.attacks.map((a) => a.name)]
    .filter((item, i, all) => item && all.indexOf(item) === i).join('\n'));

  const traits = [
    ...(hero.raceTraits ?? []).map((t) => `${t.name ?? t} (${hero.raceName})`),
    hero.fightingStyle && `Fighting Style: ${hero.fightingStyle}`,
    ...hero.features.filter((f) => !/^ability score improvement/i.test(f.name)).map((f) => `${f.name} (level ${f.level})`),
    ...(hero.resources ?? []).map(([key, value]) => {
      const { label, value: amount } = describeResource(key, value);
      return amount ? `${label}: ${amount}` : label;
    }),
  ].filter(Boolean);
  // About 40 lines fit on page 1; the rest continue in the big box on page 2.
  const FIT = 40;
  set('Features and Traits', traits.length > FIT ? [...traits.slice(0, FIT - 1), '(continued on page 2)'].join('\n') : traits.join('\n'));
  if (traits.length > FIT) set('Feat+Traits', traits.slice(FIT - 1).join('\n'));

  // “Who they are” stays blank for the player to fill in, unless the DM asked for it.
  if (includePersonality) {
    set('PersonalityTraits ', [hero.quirk && `${hero.quirk}.`, hero.catchphrase].filter(Boolean).join('\n'));
    set('Ideals', hero.motivation && `${hero.name.split(' ')[0]} ${hero.motivation}.`);
    set('Bonds', hero.prompt);
    set('Flaws', hero.flaw && `${hero.flaw}.`);
  }

  /* Page 2 */
  set('CharacterName 2', hero.name);
  if (includePersonality) set('Backstory', `${hero.background.name}. ${hero.background.story}`);

  /* Page 3: spells (removed for heroes who don't cast) */
  if (s) {
    preparedBoxes ??= findPreparedBoxes(form, PDFCheckBox);
    set('Spellcasting Class 2', hero.className);
    set('SpellcastingAbility 2', ABILITY_NAMES[s.ability]);
    set('SpellSaveDC  2', s.saveDC); // two spaces, as on the sheet
    set('SpellAtkBonus 2', signed(s.attackBonus));
    const prepares = !s.knowsSpells;
    SPELL_PAGE.cantrips.lines.forEach((n, i) => set(`Spells ${n}`, s.cantrips[i] && spellName(s.cantrips[i])));
    for (const [level, total] of s.slots) {
      const block = SPELL_PAGE[level];
      if (!block) continue;
      set(`SlotsTotal ${block.slots}`, total);
      (s.byLevel[level] ?? []).slice(0, block.lines.length).forEach((id, i) => {
        const n = block.lines[i];
        set(`Spells ${n}`, spellName(id));
        if (prepares || s.alwaysPrepared?.includes(id)) tick(preparedBoxes[n]);
      });
    }
  } else if (pdf.getPageCount() >= 3) {
    pdf.removePage(2);
  }

  form.updateFieldAppearances(font);
  return new Blob([await pdf.save()], { type: 'application/pdf' });
}
