// Fills the official 5E character sheet (the fillable PDF the DM loads in Settings) with a hero.
// The PDF stays the DM's own copy; this only writes into its form fields, which stay editable.
import { loadFont } from './pdf-fonts.js';
import { sheetValues } from './sheet-values.js';
import { loadScript } from './util.js';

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
  const v = sheetValues(hero, { includePersonality });

  // The standard PDF font has no ą, č or ė. If the hero needs letters like that, bring in a
  // font that has them (and the helper pdf-lib needs to embed it). Otherwise nothing extra loads.
  let font = await pdf.embedFont(StandardFonts.Helvetica);
  const standard = new Set(font.getCharacterSet());
  const needsMore = [...JSON.stringify(v)].some((ch) => /\p{L}/u.test(ch) && !standard.has(ch.codePointAt(0)));
  if (needsMore) {
    try {
      pdf.registerFontkit(await loadScript('js/vendor/fontkit.umd.min.js', () => window.fontkit));
      font = await pdf.embedFont(await loadFont('LiberationSans-Regular'), { subset: true });
    } catch {
      /* offline: fall back to dropping accents */
    }
  }
  const supported = new Set(font.getCharacterSet());

  // Anything the font still can't draw: keep the letter, drop the accent.
  const fit = (text) => [...String(text ?? '')].map((ch) => {
    if (supported.has(ch.codePointAt(0)) || ch === '\n') return ch;
    const bare = ch.normalize('NFD').replace(/[̀-ͯ]/g, '');
    return [...bare].every((c) => supported.has(c.codePointAt(0))) ? bare : ch === '−' ? '-' : '';
  }).join('');

  // The sheet leaves most text sizes on “auto”, which makes long boxes huge and gives armour class,
  // initiative and speed three different sizes. Fix them at readable, matching sizes.
  const SIZES = { multiline: 8, AC: 14, Initiative: 14, Speed: 14, 'Wpn Name': 9, 'Wpn Name 2': 9, 'Wpn Name 3': 9, 'Wpn1 Damage': 7, 'Wpn2 Damage ': 7, 'Wpn3 Damage ': 7 };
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
  set('CharacterName', v.name);
  set('ClassLevel', v.classLevel);
  set('Background', v.background);
  set('Race ', v.race);
  set('Alignment', v.alignment);
  set('ProfBonus', v.proficiency);
  set('AC', v.armorClass);
  set('Initiative', v.initiative);
  set('Speed', v.speed);
  set('HPMax', v.hitPointMax);
  set('HDTotal', v.hitDice);

  for (const a of v.abilities) {
    set(SCORE[a.key], a.score);
    set(MOD[a.key], a.mod);
    const [field, box] = SAVE[a.key];
    set(field, a.save);
    tick(box, a.saveProficient);
  }
  for (const skill of v.skills) {
    const [field, box] = SKILL[skill.key];
    set(field, skill.value);
    tick(`Check Box ${box}`, skill.proficient);
  }
  set('Passive', v.passivePerception);

  v.weapons.forEach((weapon, i) => {
    const [name, bonus, damage] = WEAPONS[i];
    set(name, weapon.name);
    set(bonus, weapon.bonus);
    set(damage, weapon.damage);
  });
  set('AttacksSpellcasting', v.attackNotes);
  set('ProficienciesLang', v.proficienciesText);
  set('Equipment', v.equipment.join('\n'));

  // About 40 lines fit on page 1; the rest continue in the big box on page 2.
  const FIT = 40;
  const traits = v.features;
  set('Features and Traits', traits.length > FIT ? [...traits.slice(0, FIT - 1), '(continued on page 2)'].join('\n') : traits.join('\n'));
  if (traits.length > FIT) set('Feat+Traits', traits.slice(FIT - 1).join('\n'));

  if (v.personality) {
    set('PersonalityTraits ', v.personality.traits);
    set('Ideals', v.personality.ideals);
    set('Bonds', v.personality.bonds);
    set('Flaws', v.personality.flaws);
  }

  /* Page 2 */
  set('CharacterName 2', v.name);
  if (v.personality) set('Backstory', v.personality.backstory);

  /* Page 3: spells (removed for heroes who don't cast) */
  if (v.spells) {
    preparedBoxes ??= findPreparedBoxes(form, PDFCheckBox);
    set('Spellcasting Class 2', v.spells.className);
    set('SpellcastingAbility 2', v.spells.ability);
    set('SpellSaveDC  2', v.spells.saveDC); // two spaces, as on the sheet
    set('SpellAtkBonus 2', v.spells.attack);
    SPELL_PAGE.cantrips.lines.forEach((n, i) => set(`Spells ${n}`, v.spells.cantrips[i]));
    for (const [level, { slots, spells }] of Object.entries(v.spells.levels)) {
      const block = SPELL_PAGE[level];
      if (!block) continue;
      set(`SlotsTotal ${block.slots}`, slots);
      spells.slice(0, block.lines.length).forEach((spell, i) => {
        const n = block.lines[i];
        set(`Spells ${n}`, spell.name);
        if (spell.prepared) tick(preparedBoxes[n]);
      });
    }
  } else if (pdf.getPageCount() >= 3) {
    pdf.removePage(2);
  }

  form.updateFieldAppearances(font);
  return new Blob([await pdf.save()], { type: 'application/pdf' });
}
