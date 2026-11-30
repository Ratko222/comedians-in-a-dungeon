import { CLASS_PORTRAITS } from './art.js';
import { data } from './data.js';
import { unicodeFontsActive, useUnicodeFonts } from './pdf-fonts.js';
import { initiativeOf, passiveOf, showsWho, subclassLabel } from './sheet-values.js';
import { loadTemplate } from './template-store.js';
import { plainSpells } from './plain-spells.js';
import { ABILITIES, ABILITY_NAMES, assetUrl, describeResource, downloadFile, loadScript, ordinal, signed } from './util.js';

// A4 in millimetres.
export const PAGE = { width: 210, height: 297, margin: 12 };
const CONTENT_WIDTH = PAGE.width - PAGE.margin * 2;
const FOOTER_Y = PAGE.height - 8;

export const COLOR = {
  ink: [43, 27, 34],
  muted: [107, 84, 80],
  red: [184, 50, 46],
  logo: [232, 82, 74],
  maroon: [90, 31, 42],
  cream: [247, 227, 195],
  paper: [255, 247, 232],
  rule: [220, 196, 158],
  ember: [155, 74, 13],
  teal: [43, 111, 116],
  band: [51, 36, 74],
  bandEdge: [196, 98, 26],
};

// The PDF library is ~360 KB, so it only loads the first time someone exports.
export const loadJsPdf = () => loadScript('js/vendor/jspdf.umd.min.js', () => window.jspdf?.jsPDF);

// Portraits print about 46 mm tall, so 300 px is plenty and keeps the PDF small.
export async function imageAsPng(src, height = 300) {
  const image = new Image();
  image.src = assetUrl(src);
  await image.decode();
  const canvas = document.createElement('canvas');
  canvas.height = height;
  canvas.width = Math.round((image.naturalWidth / image.naturalHeight) * height);
  canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height);
  return { url: canvas.toDataURL('image/png'), ratio: image.naturalWidth / image.naturalHeight };
}

// The built-in PDF fonts only cover Windows-1252, so swap the few characters outside it.
// Text the PDF fonts can draw. With the Unicode fonts loaded, Lithuanian letters stay;
// without them, accents are dropped so the standard fonts don't print garbage.
const UNICODE_SAFE = /[^\x00-\xff\u0100-\u017f\u0218-\u021b\u02c6\u02c7\u02d8-\u02dd\u2010-\u2027\u2030\u2032\u2033\u2039\u203a\u20ac\u2122\u2190-\u2193\u2212]/g;
export const plain = (text) => {
  const s = String(text).replace(/−/g, '-').replace(/★/g, '*').replace(/[◆●]/g, '•');
  if (unicodeFontsActive()) return s.replace(UNICODE_SAFE, '');
  return s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').normalize('NFC').replace(/[^\x00-\xff€‚ƒ„…†‡ˆ‰Š‹ŒŽ‘’“”•–—˜™š›œžŸ]/g, '');
};

// A new A4 PDF with the Unicode fonts in place.
export async function newSheet() {
  const sheet = new SheetWriter(await loadJsPdf());
  await useUnicodeFonts(sheet.doc);
  return sheet;
}

export class SheetWriter {
  constructor(JsPdf) {
    this.doc = new JsPdf({ unit: 'mm', format: 'a4', compress: true });
    this.x = PAGE.margin;
    this.y = PAGE.margin;
    this.width = CONTENT_WIDTH;
    this.page = 1;
  }

  color(rgb, kind = 'text') {
    const [r, g, b] = rgb;
    if (kind === 'text') this.doc.setTextColor(r, g, b);
    if (kind === 'fill') this.doc.setFillColor(r, g, b);
    if (kind === 'draw') this.doc.setDrawColor(r, g, b);
  }

  font(family, style, size, rgb = COLOR.ink) {
    this.doc.setFont(family, style);
    this.doc.setFontSize(size);
    this.color(rgb);
  }

  text(value, x, y, options) {
    this.doc.text(plain(value), x, y, options);
  }

  wrap(value, width) {
    return this.doc.splitTextToSize(plain(value), width);
  }

  // Move to a fresh page when the next block won't fit. Later pages use the full width.
  ensureSpace(height) {
    if (this.y + height <= FOOTER_Y - 6) return;
    this.doc.addPage();
    this.page += 1;
    this.x = PAGE.margin;
    this.width = CONTENT_WIDTH;
    this.y = PAGE.margin + 4;
  }

  heading(title) {
    this.ensureSpace(14);
    this.font('times', 'bold', 13, COLOR.red);
    this.text(title, this.x, this.y + 4);
    // Hatched rule, echoing the logo's shadow lines.
    this.color(COLOR.rule, 'draw');
    this.doc.setLineWidth(0.2);
    for (let i = 0; i < 3; i++) this.doc.line(this.x, this.y + 6 + i * 0.7, this.x + this.width, this.y + 6 + i * 0.7);
    this.y += 10.5;
  }

  paragraph(value, { size = 8.5, style = 'normal', family = 'helvetica', rgb = COLOR.ink, gap = 1.5 } = {}) {
    this.font(family, style, size, rgb);
    const lineHeight = size * 0.42;
    for (const line of this.wrap(value, this.width)) {
      this.ensureSpace(lineHeight);
      this.text(line, this.x, this.y + lineHeight * 0.8);
      this.y += lineHeight;
    }
    this.y += gap;
  }

  box(x, y, w, h, fill = COLOR.paper) {
    this.color(fill, 'fill');
    this.color(COLOR.ink, 'draw');
    this.doc.setLineWidth(0.45);
    this.doc.roundedRect(x, y, w, h, 2, 2, 'FD');
  }
}

function drawHeader(sheet, hero, portrait, includePersonality = false) {
  const { doc } = sheet;
  sheet.color(COLOR.band, 'fill');
  doc.rect(0, 0, PAGE.width, 44, 'F');
  sheet.color(COLOR.bandEdge, 'fill');
  doc.rect(0, 44, PAGE.width, 1.2, 'F');

  let textX = PAGE.margin;
  if (portrait) {
    const height = 46;
    const width = height * portrait.ratio;
    doc.addImage(portrait.url, 'PNG', PAGE.margin - 2, 2, width, height);
    textX = PAGE.margin + width + 4;
  }

  sheet.font('helvetica', 'bold', 6.5, COLOR.cream);
  sheet.text('COMEDIANS IN A DUNGEON  ·  CHARACTER SHEET', PAGE.width - PAGE.margin, 8, { align: 'right' });

  // Name in logo red with a maroon drop shadow.
  const nameWidth = PAGE.width - PAGE.margin - textX;
  // Unnamed heroes get a line to write the name on.
  const nameLines = hero.name ? sheet.wrap(hero.name, nameWidth).slice(0, 2) : ['Name: ______________'];
  doc.setFont('times', 'bold');
  doc.setFontSize(nameLines.length > 1 ? 20 : 26);
  nameLines.forEach((line, i) => {
    const y = 21 + i * 8;
    sheet.color(COLOR.maroon);
    doc.text(line, textX + 0.7, y + 0.7);
    sheet.color(COLOR.logo);
    doc.text(line, textX, y);
  });

  const lineY = nameLines.length > 1 ? 36 : 30;
  const subclass = subclassLabel(hero) ? ` · ${subclassLabel(hero)}` : '';
  // Hand-edited names can be long: shrink each line until it fits the band.
  const fitLine = (text, style, size, min, y) => {
    sheet.font('helvetica', style, size, COLOR.cream);
    while (size > min && doc.getTextWidth(plain(text)) > nameWidth) doc.setFontSize((size -= 0.5));
    sheet.text(text, textX, y);
  };
  fitLine(`Level ${hero.level} ${hero.raceName} ${hero.className}${subclass}`, 'bold', 11, 7, lineY);

  const details = [`${hero.buildName} build`, includePersonality && `${hero.background.name} background`, hero.fightingStyle && `${hero.fightingStyle} style`, hero.alignment]
    .filter(Boolean)
    .join(' · ');
  fitLine(details, 'normal', 8, 6, lineY + 5.5);
}

function drawVitals(sheet, hero) {
  const skillAbilities = data.rules.skills;
  const vitals = [
    ['Armor Class', hero.armorClass],
    ['Hit Points', hero.hitPoints],
    ['Initiative', signed(initiativeOf(hero))],
    ['Speed', `${hero.speed} ft.`],
    ['Proficiency', `+${hero.proficiency}`],
    ['Passive Perception', passiveOf(hero)],
  ];
  const gap = 3;
  const width = (CONTENT_WIDTH - gap * 5) / 6;
  const y = 51;
  vitals.forEach(([label, value], i) => {
    const x = PAGE.margin + i * (width + gap);
    sheet.box(x, y, width, 16);
    sheet.font('times', 'bold', 15);
    sheet.text(String(value), x + width / 2, y + 8.5, { align: 'center' });
    sheet.font('helvetica', 'normal', 6.5, COLOR.muted);
    sheet.text(label, x + width / 2, y + 13.2, { align: 'center' });
  });
}

function drawAbilities(sheet, hero) {
  const gap = 3;
  const width = (CONTENT_WIDTH - gap * 5) / 6;
  const y = 72;
  ABILITIES.forEach((ability, i) => {
    const x = PAGE.margin + i * (width + gap);
    const proficient = hero.saves.includes(ability);
    const save = hero.mods[ability] + (proficient ? hero.proficiency : 0);
    sheet.box(x, y, width, 23);
    sheet.font('helvetica', 'bold', 7, COLOR.muted);
    sheet.text(ability.toUpperCase(), x + width / 2, y + 4.8, { align: 'center' });
    sheet.font('times', 'bold', 17, COLOR.red);
    sheet.text(signed(hero.mods[ability]), x + width / 2, y + 12, { align: 'center' });
    sheet.font('helvetica', 'bold', 8.5);
    sheet.text(String(hero.scores[ability]), x + width / 2, y + 16.6, { align: 'center' });
    sheet.font('helvetica', 'normal', 6.5, proficient ? COLOR.red : COLOR.muted);
    sheet.text(`Save ${signed(save)}${proficient ? ' •' : ''}`, x + width / 2, y + 20.8, { align: 'center' });
  });
}

function drawSkills(sheet, hero) {
  const { doc } = sheet;
  const skillAbilities = data.rules.skills;
  sheet.heading('Skills');
  for (const skill of Object.keys(skillAbilities)) {
    const proficient = hero.skills.includes(skill);
    const expert = hero.expertise.includes(skill);
    const bonus = hero.mods[skillAbilities[skill]] + (proficient ? hero.proficiency : 0) + (expert ? hero.proficiency : 0);
    const y = sheet.y;

    sheet.color(COLOR.red, 'draw');
    sheet.color(COLOR.red, 'fill');
    doc.setLineWidth(0.3);
    doc.circle(sheet.x + 1.2, y + 1.9, 0.9, proficient ? 'FD' : 'S');

    sheet.font('helvetica', 'bold', 8.5);
    sheet.text(signed(bonus), sheet.x + 10, y + 3, { align: 'right' });
    const name = skill.replace(/-/g, ' ').replace(/\b(?!of\b)\w/g, (c) => c.toUpperCase());
    const label = name + (expert ? ' (expertise)' : '');
    sheet.font('helvetica', proficient ? 'bold' : 'normal', 8.5);
    sheet.text(label, sheet.x + 12.5, y + 3);
    sheet.font('helvetica', 'normal', 6.5, COLOR.muted);
    sheet.text(skillAbilities[skill].toUpperCase(), sheet.x + sheet.width, y + 3, { align: 'right' });
    sheet.y += 4.7;
  }
  sheet.y += 3;
}

function drawGear(sheet, hero) {
  sheet.heading('Gear');
  sheet.paragraph(`Armor: ${hero.armorName}`);
  sheet.paragraph(hero.gear);
  sheet.paragraph(`Hit dice: ${hero.level}d${hero.hitDie}`);
  sheet.heading('Languages');
  sheet.paragraph(hero.languages.join(', '));
}

function drawAttacks(sheet, hero) {
  sheet.heading('Attacks');
  const columns = { hit: sheet.x + sheet.width * 0.56, damage: sheet.x + sheet.width * 0.68 };
  sheet.font('helvetica', 'bold', 7, COLOR.muted);
  sheet.text('WEAPON', sheet.x, sheet.y + 2);
  sheet.text('HIT', columns.hit, sheet.y + 2);
  sheet.text('DAMAGE', columns.damage, sheet.y + 2);
  sheet.y += 4.5;

  for (const attack of hero.attacks) {
    sheet.ensureSpace(9);
    sheet.font('helvetica', 'bold', 9);
    sheet.text(attack.name, sheet.x, sheet.y + 3);
    sheet.text(signed(attack.toHit), columns.hit, sheet.y + 3);
    sheet.text(attack.damage, columns.damage, sheet.y + 3);
    sheet.font('helvetica', 'normal', 7, COLOR.muted);
    if (attack.notes) sheet.text(attack.notes, sheet.x, sheet.y + 6.5);
    sheet.text(attack.damageType, columns.damage, sheet.y + 6.5);
    sheet.color(COLOR.rule, 'draw');
    sheet.doc.setLineWidth(0.2);
    sheet.doc.line(sheet.x, sheet.y + 8.5, sheet.x + sheet.width, sheet.y + 8.5);
    sheet.y += 10;
  }

  if (hero.resources.length) {
    const describe = ([key, raw]) => {
      const { label, value } = describeResource(key, raw);
      return value ? `${label}: ${value}` : label;
    };
    sheet.y += 1;
    sheet.paragraph(hero.resources.map(describe).join('   ·   '), { size: 8, rgb: COLOR.teal, style: 'bold' });
  }
  sheet.y += 2;
}

function drawSpells(sheet, hero) {
  const s = hero.spellcasting;
  if (!s) return;
  const { doc } = sheet;
  const spells = data.rules.spells;
  sheet.heading(`Spellcasting (${ABILITY_NAMES[s.ability]})`);
  sheet.paragraph(`Save DC ${s.saveDC}   ·   Spell attack ${signed(s.attackBonus)}`, { size: 9, style: 'bold' });

  if (s.slots.length) {
    sheet.ensureSpace(6);
    const start = sheet.x + 11;
    let x = start;
    sheet.font('helvetica', 'bold', 7.5, COLOR.muted);
    sheet.text('SLOTS', sheet.x, sheet.y + 3);
    for (const [level, count] of s.slots) {
      if (x + 8.5 + count * 2.6 > sheet.x + sheet.width) {
        x = start;
        sheet.y += 4.5;
      }
      sheet.font('helvetica', 'bold', 7.5, COLOR.ember);
      sheet.text(ordinal(level), x, sheet.y + 3);
      x += 5.5;
      sheet.color(COLOR.teal, 'fill');
      sheet.color(COLOR.teal, 'draw');
      for (let i = 0; i < count; i++) doc.circle(x + i * 2.6 + 0.9, sheet.y + 2, 0.9, 'FD');
      x += count * 2.6 + 3;
    }
    sheet.y += 6;
  }

  const describe = (id) => {
    const spell = spells[id];
    if (!spell) return id; // typed in by hand
    const marks = [spell.concentration && 'C', spell.ritual && 'R'].filter(Boolean).join(',');
    return `${s.alwaysPrepared.includes(id) ? '*' : ''}${spell.name}${marks ? ` (${marks})` : ''}`;
  };
  const rows = [];
  if (s.cantrips.length) rows.push(['Cantrips', s.cantrips]);
  for (const level of Object.keys(s.byLevel).sort((a, b) => a - b)) rows.push([`${ordinal(Number(level))} level`, s.byLevel[level]]);

  for (const [label, ids] of rows) {
    const lines = sheet.wrap(ids.map(describe).join(', '), sheet.width - 18);
    sheet.ensureSpace(lines.length * 3.8 + 1);
    sheet.font('helvetica', 'bold', 7, COLOR.ember);
    sheet.text(label.toUpperCase(), sheet.x, sheet.y + 3);
    sheet.font('helvetica', 'normal', 8.5);
    lines.forEach((line, i) => sheet.text(line, sheet.x + 18, sheet.y + 3 + i * 3.8));
    sheet.y += lines.length * 3.8 + 1.5;
  }

  const notes = ['C = concentration, R = ritual'];
  if (s.alwaysPrepared.length) notes.push('* = always prepared');
  if (s.knowsSpells) notes.push(`knows ${s.count} spells`);
  else if (hero.classId === 'wizard') notes.push(`spellbook holds ${s.spellbookSize}, prepares ${s.count} a day`);
  else notes.push(`prepares ${s.count} a day`);
  sheet.paragraph(notes.join(' · '), { size: 7, rgb: COLOR.muted });
  sheet.y += 1;
}

function drawFeatures(sheet, hero) {
  sheet.heading('Features & traits');
  const columnWidth = (sheet.width - 6) / 2;
  const half = Math.ceil(hero.features.length / 2);
  const startY = sheet.y;
  let tallest = 0;

  [hero.features.slice(0, half), hero.features.slice(half)].forEach((column, c) => {
    let y = startY;
    for (const feature of column) {
      const x = sheet.x + c * (columnWidth + 6);
      const label = feature.fromSubclass ? `${feature.name} (${hero.subclassName})` : feature.name;
      const lines = sheet.wrap(label, columnWidth - 7);
      sheet.font('helvetica', 'bold', 7, COLOR.muted);
      sheet.text(String(feature.level), x, y + 3);
      sheet.font('helvetica', 'normal', 8.5);
      lines.forEach((line, i) => sheet.text(line, x + 6, y + 3 + i * 3.6));
      y += lines.length * 3.6 + 1;
    }
    tallest = Math.max(tallest, y - startY);
  });
  sheet.y += tallest + 2;

  const traits = hero.raceTraits.length ? hero.raceTraits.map((t) => t.name).join(', ') : '+1 to every ability score';
  sheet.paragraph(`${hero.raceName} traits: ${traits}.`, { size: 8 });
  if (hero.improvements.length) sheet.paragraph(`Ability Score Improvements: ${hero.improvements.map((a) => a.toUpperCase()).join(', ')}.`, { size: 8 });
  if (!hero.subclass && hero.subclassLevel) sheet.paragraph(`Chooses ${hero.subclassName} at level ${hero.subclassLevel}.`, { size: 8 });
}

function drawPersonality(sheet, hero) {
  sheet.heading('Who they are');
  const text = { family: 'times', size: 10 };
  sheet.paragraph(`${hero.background.name}. ${hero.background.story}`, text);
  if (hero.motivation) sheet.paragraph(`Adventures because ${hero.name?.trim().split(' ')[0] || 'this hero'} ${hero.motivation}.`, text);
  const traits = [hero.quirk && `Quirk: ${hero.quirk}.`, hero.flaw && `Flaw: ${hero.flaw}.`].filter(Boolean).join(' ');
  if (traits) sheet.paragraph(traits, text);
  if (hero.catchphrase) sheet.paragraph(hero.catchphrase, { family: 'times', style: 'italic', size: 13, rgb: COLOR.ember });
  if (hero.prompt) sheet.paragraph(hero.prompt, { family: 'times', style: 'italic', size: 11, rgb: COLOR.ember });
}

export function drawFooters(sheet) {
  const { doc } = sheet;
  const total = doc.getNumberOfPages();
  const date = new Date().toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
  for (let page = 1; page <= total; page++) {
    doc.setPage(page);
    sheet.color(COLOR.rule, 'draw');
    doc.setLineWidth(0.3);
    doc.line(PAGE.margin, FOOTER_Y - 3, PAGE.width - PAGE.margin, FOOTER_Y - 3);
    sheet.font('helvetica', 'normal', 6.5, COLOR.muted);
    sheet.text(`Comedians in a Dungeon companion app · ${date} · Rules content from the SRD 5.1 by Wizards of the Coast LLC, CC BY 4.0`, PAGE.margin, FOOTER_Y);
    sheet.text(`${page} / ${total}`, PAGE.width - PAGE.margin, FOOTER_Y, { align: 'right' });
  }
}

/* The player sheet: the same hero, explained for someone who has never played. */

const ABILITY_WORDS = { str: 'strong', dex: 'quick', con: 'tough', int: 'clever', wis: 'sharp-eyed', cha: 'charming' };

function plainSpell(id) {
  return plainSpells[id] ?? data.rules.spells[id]?.summary ?? '';
}

function skillBonus(hero, skill) {
  const ability = data.rules.skills[skill];
  return hero.mods[ability] + (hero.skills.includes(skill) ? hero.proficiency : 0) + (hero.expertise.includes(skill) ? hero.proficiency : 0);
}

function drawHowToPlay(sheet, hero) {
  const { doc } = sheet;
  const y = 51;
  sheet.box(PAGE.margin, y, CONTENT_WIDTH, 26, COLOR.paper);
  sheet.font('times', 'bold', 12, COLOR.red);
  sheet.text('How to play, in thirty seconds', PAGE.margin + 4, y + 6);
  sheet.font('helvetica', 'normal', 8.5);
  const lines = sheet.wrap(
    'The DM describes what is happening. You say what your character does, in character if you like. ' +
    'When the DM says “roll”, roll the 20-sided die and add the number this sheet gives you. High is good. ' +
    'A 20 is amazing. A 1 is a disaster (that is the fun part). You never need to know the rules: just ask.',
    CONTENT_WIDTH - 8,
  );
  lines.forEach((line, i) => sheet.text(line, PAGE.margin + 4, y + 10.5 + i * 3.6));

  const order = [...ABILITIES].sort((a, b) => hero.mods[b] - hero.mods[a]);
  const summary = `You’re ${ABILITY_WORDS[order[0]]} and ${ABILITY_WORDS[order[1]]}, but not very ${ABILITY_WORDS[order[5]]}.`;
  sheet.font('helvetica', 'bold', 8.5, COLOR.teal);
  sheet.text(summary, PAGE.margin + 4, y + 10.5 + lines.length * 3.6 + 1.2);
  doc.setLineWidth(0.45);
}

function drawPlainVitals(sheet, hero) {
  const items = [
    ['Hit points', String(hero.hitPoints), 'how much damage you can take'],
    ['Armour', String(hero.armorClass), 'how hard you are to hit'],
    ['Speed', `${hero.speed} ft`, 'how far you move in a turn'],
  ];
  const gap = 3;
  const width = (CONTENT_WIDTH - gap * 2) / 3;
  const y = 81;
  items.forEach(([label, value, hint], i) => {
    const x = PAGE.margin + i * (width + gap);
    sheet.box(x, y, width, 14);
    sheet.font('times', 'bold', 16);
    sheet.text(value, x + 4, y + 9.5);
    sheet.font('helvetica', 'bold', 8.5);
    sheet.text(label, x + 21, y + 6.3);
    sheet.font('helvetica', 'normal', 6.5, COLOR.muted);
    sheet.text(hint, x + 21, y + 10.5, { maxWidth: width - 23 });
  });
}

function drawCheatStrip(sheet, hero) {
  const best = [...hero.attacks].sort((a, b) => b.toHit - a.toHit)[0];
  const save = (a) => hero.mods[a] + (hero.saves.includes(a) ? hero.proficiency : 0);
  const cells = [
    ['Who goes first', 'Initiative', initiativeOf(hero)],
    best && [`Hit with your ${best.name.replace(/ \(.*\)$/, '')}`, `then ${best.damage} damage`, best.toHit],
    ['Dodge something', 'Dexterity save', save('dex')],
    ['Shrug off magic', 'Wisdom save', save('wis')],
    ['Notice things', 'Perception', skillBonus(hero, 'perception')],
    ['Talk your way in', 'Persuasion', skillBonus(hero, 'persuasion')],
    ['Lie through your teeth', 'Deception', skillBonus(hero, 'deception')],
    ['Sneak about', 'Stealth', skillBonus(hero, 'stealth')],
  ].filter(Boolean);

  sheet.heading('When the DM says “roll”');
  const columns = 4;
  const gap = 3;
  const width = (CONTENT_WIDTH - gap * (columns - 1)) / columns;
  const height = 17;
  cells.forEach(([label, detail, bonus], i) => {
    const x = PAGE.margin + (i % columns) * (width + gap);
    const y = sheet.y + Math.floor(i / columns) * (height + gap);
    sheet.box(x, y, width, height);
    sheet.font('helvetica', 'bold', 8);
    sheet.text(label, x + 3, y + 5, { maxWidth: width - 6 });
    sheet.font('times', 'bold', 15, COLOR.red);
    sheet.text(`d20 ${signed(bonus)}`, x + 3, y + 12);
    sheet.font('helvetica', 'normal', 6.5, COLOR.muted);
    sheet.text(detail, x + 3, y + 15.2, { maxWidth: width - 6 });
  });
  sheet.y += Math.ceil(cells.length / columns) * (height + gap) + 2;
}

function drawThingsYouCanDo(sheet, hero) {
  sheet.heading('Things you can do');
  const line = (label, text) => {
    sheet.font('helvetica', 'bold', 9);
    const labelWidth = sheet.doc.getTextWidth(plain(`${label}  `));
    const rest = sheet.wrap(text, sheet.width - labelWidth - 4);
    sheet.ensureSpace(rest.length * 3.8 + 1.5);
    sheet.text(`• ${label}`, sheet.x, sheet.y + 3);
    sheet.font('helvetica', 'normal', 9);
    rest.forEach((part, i) => sheet.text(part, sheet.x + labelWidth + 4, sheet.y + 3 + i * 3.8));
    sheet.y += rest.length * 3.8 + 1.5;
  };

  for (const attack of hero.attacks) {
    line(attack.name, `Roll d20 ${signed(attack.toHit)} to hit, then ${attack.damage} for damage.`);
  }

  const s = hero.spellcasting;
  if (s) {
    if (s.cantrips.length) {
      sheet.font('helvetica', 'bold', 8, COLOR.ember);
      sheet.ensureSpace(6);
      sheet.text('MAGIC YOU CAN DO ANY TIME', sheet.x, sheet.y + 4);
      sheet.y += 6;
      for (const id of s.cantrips) line(data.rules.spells[id]?.name ?? id, plainSpell(id));
    }
    const leveled = Object.values(s.byLevel).flat();
    if (leveled.length) {
      const slots = s.slots.reduce((total, [, count]) => total + count, 0);
      sheet.font('helvetica', 'bold', 8, COLOR.ember);
      sheet.ensureSpace(6);
      sheet.text(`BIG MAGIC: ${slots} CAST${slots === 1 ? '' : 'S'} A DAY BETWEEN THEM`, sheet.x, sheet.y + 4);
      sheet.y += 6;
      for (const id of leveled) line(data.rules.spells[id]?.name ?? id, plainSpell(id));
    }
  }

  if (hero.resources.length) {
    const resources = hero.resources.map(([key, raw]) => {
      const { label, value } = describeResource(key, raw);
      return value ? `${label}: ${value}` : label;
    });
    sheet.y += 1;
    sheet.paragraph(resources.join('   ·   '), { size: 8.5, style: 'bold', rgb: COLOR.teal });
  }

  const tricks = hero.features.filter((f) => !/^spellcasting|ability score/i.test(f.name)).map((f) => f.name);
  if (tricks.length) {
    sheet.y += 1;
    sheet.paragraph(`Special tricks (ask the DM what they do): ${tricks.join(', ')}.`, { size: 8, rgb: COLOR.muted });
  }
}

async function buildPlayerPdf(hero, { includePersonality }) {
  const portrait = await imageAsPng(`assets/characters/${CLASS_PORTRAITS[hero.classId]}.webp`).catch(() => null);
  const sheet = await newSheet();
  sheet.doc.setProperties({ title: `${hero.name || `Level ${hero.level} ${hero.className}`} — player sheet`, creator: 'Comedians in a Dungeon' });
  drawHeader(sheet, hero, portrait, includePersonality);
  drawHowToPlay(sheet, hero);
  drawPlainVitals(sheet, hero);
  Object.assign(sheet, { x: PAGE.margin, y: 100, width: CONTENT_WIDTH });
  drawCheatStrip(sheet, hero);
  drawThingsYouCanDo(sheet, hero);
  if (includePersonality) drawPersonality(sheet, hero);
  drawFooters(sheet);
  return sheet.doc.output('blob');
}

export async function buildHeroPdf(hero, { includePersonality = false, style = 'player' } = {}) {
  if (style === 'player') return buildPlayerPdf(hero, { includePersonality });
  const portrait = await imageAsPng(`assets/characters/${CLASS_PORTRAITS[hero.classId]}.webp`).catch(() => null);
  const sheet = await newSheet();
  sheet.doc.setProperties({ title: `${hero.name} — ${hero.className} ${hero.level}`, creator: 'Comedians in a Dungeon' });

  drawHeader(sheet, hero, portrait, includePersonality);
  drawVitals(sheet, hero);
  drawAbilities(sheet, hero);

  // Two columns: skills and gear on the left, everything else on the right.
  const top = 102;
  const leftWidth = 58;
  Object.assign(sheet, { x: PAGE.margin, y: top, width: leftWidth });
  drawSkills(sheet, hero);
  drawGear(sheet, hero);

  sheet.doc.setPage(1);
  sheet.page = 1;
  Object.assign(sheet, { x: PAGE.margin + leftWidth + 8, y: top, width: CONTENT_WIDTH - leftWidth - 8 });
  drawAttacks(sheet, hero);
  drawSpells(sheet, hero);
  drawFeatures(sheet, hero);
  if (includePersonality) drawPersonality(sheet, hero);

  drawFooters(sheet);
  return sheet.doc.output('blob');
}

const fileName = (hero, style) => `${hero.name ? `${hero.name} - ` : ''}Level ${hero.level} ${hero.className}${style === 'player' ? ' (player sheet)' : ''}.pdf`.replace(/[\\/:*?"<>|]/g, '');

export const saveFile = downloadFile;

// Returns a short status line for the UI.
export async function exportHeroPdf(hero, rawOptions) {
  const options = { ...rawOptions, includePersonality: showsWho(hero, rawOptions?.includePersonality) };
  try {
    if (options?.style === 'official') {
      const template = await loadTemplate();
      if (!template) return 'Load the official sheet PDF in Settings → Character sheet first.';
      const { buildOfficialSheet } = await import('./official-sheet.js');
      saveFile(fileName(hero, 'official'), await buildOfficialSheet(hero, template.bytes, options), 'sheet-official');
      return 'PDF saved.';
    }
    if (options?.style === 'player') {
      saveFile(fileName(hero, 'player'), await buildHeroPdf(hero, options), 'sheet-player');
      return 'PDF saved.';
    }
    const { buildClassicSheet } = await import('./classic-sheet.js');
    saveFile(fileName(hero, 'classic'), await buildClassicSheet(hero, options), 'sheet-classic');
    return 'PDF saved.';
  } catch (error) {
    console.error(error);
    return 'Could not build the PDF. Please try again.';
  }
}
