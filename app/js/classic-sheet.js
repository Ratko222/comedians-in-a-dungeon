// The default export: a character sheet in the classic 5E layout, drawn by the app, so it works
// on any device with nothing to load. (The official Wizards PDF can still be filled in instead;
// see official-sheet.js.) A4, in millimetres. Three pages: the sheet, appearance and backstory,
// and spells for heroes who cast.
import { COLOR, loadJsPdf, plain, SheetWriter } from './export-pdf.js';
import { sheetValues } from './sheet-values.js';

const INK = [35, 30, 35];
const LINE = [70, 64, 70];
const LABEL = [110, 100, 100];
const FILL = [244, 240, 236];

export async function buildClassicSheet(hero, { includePersonality = false } = {}) {
  const sheet = new SheetWriter(await loadJsPdf());
  const doc = sheet.doc;
  const v = sheetValues(hero, { includePersonality });

  /* Drawing helpers */
  const stroke = (width = 0.3, rgb = LINE) => {
    doc.setLineWidth(width);
    doc.setDrawColor(...rgb);
  };
  const box = (x, y, w, h, { r = 2, fill = null, width = 0.35 } = {}) => {
    stroke(width);
    if (fill) doc.setFillColor(...fill);
    doc.roundedRect(x, y, w, h, r, r, fill ? 'FD' : 'S');
  };
  const label = (text, x, y, { align = 'center', size = 5.2, rgb = LABEL } = {}) => {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(size);
    doc.setTextColor(...rgb);
    doc.text(plain(text).toUpperCase(), x, y, { align, charSpace: 0.15 });
  };
  // One line of text, shrunk until it fits the width.
  const value = (text, x, y, { size = 10, min = 6, width = 50, align = 'left', style = 'normal', family = 'helvetica' } = {}) => {
    if (!text) return;
    doc.setFont(family, style);
    let s = size;
    doc.setFontSize(s);
    while (s > min && doc.getTextWidth(plain(text)) > width) doc.setFontSize((s -= 0.5));
    doc.setTextColor(...INK);
    doc.text(plain(text), x, y, { align });
  };
  // Wrapped text inside a box. Returns the lines that didn't fit.
  const block = (text, x, y, w, h, { size = 7.5, min = 6.5 } = {}) => {
    if (!text) return [];
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(...INK);
    let s = size;
    let lines;
    for (;;) {
      doc.setFontSize(s);
      lines = String(text).split('\n').flatMap((para) => (para ? doc.splitTextToSize(plain(para), w) : ['']));
      if (lines.length * s * 0.42 <= h || s <= min) break;
      s -= 0.5;
    }
    const fit = Math.floor(h / (s * 0.42));
    doc.text(lines.slice(0, fit), x, y + s * 0.35, { lineHeightFactor: 1.18 });
    return lines.slice(fit);
  };
  const circle = (x, y, filled) => {
    stroke(0.25);
    doc.setFillColor(...INK);
    doc.circle(x, y, 1.25, filled ? 'FD' : 'S');
  };
  const line = (x1, y, x2) => {
    stroke(0.2, [150, 140, 140]);
    doc.line(x1, y, x2, y);
  };

  // The name banner and the details grid at the top of pages 1 and 2.
  function header(cells, brand) {
    label(brand, 10, 10.5, { align: 'left', size: 6, rgb: COLOR.red });
    box(10, 14, 64, 18, { r: 3 });
    value(v.name, 13, 24.5, { size: 14, width: 58, style: 'bold', family: 'times' });
    line(13, 26.5, 71);
    label('Character name', 13, 30, { align: 'left' });
    box(78, 12, 122, 22, { r: 3 });
    cells.forEach(([title, text], i) => {
      const cx = 81 + (i % 3) * 39.7;
      const cy = i < 3 ? 19.5 : 29;
      value(text, cx, cy, { size: 9, width: 36 });
      line(cx, cy + 1.3, cx + 36);
      label(title, cx, cy + 4, { align: 'left', size: 4.8 });
    });
  }

  /* Page 1 */
  header([['Class & level', v.classLevel], ['Background', v.background], ['Player name', ''],
    ['Race', v.race], ['Alignment', v.alignment], ['Experience points', '']], 'Comedians in a Dungeon · Character sheet');

  // Ability scores
  v.abilities.forEach((a, i) => {
    const y = 38 + i * 30.5;
    box(10, y, 22, 28);
    label(a.name, 21, y + 4.2, { size: 5 });
    value(a.score, 21, y + 15.5, { size: 20, align: 'center', width: 18 });
    box(15, y + 19.5, 12, 6.5, { r: 3.2, fill: [255, 255, 255] });
    value(a.mod, 21, y + 24.2, { size: 9.5, align: 'center', width: 10 });
  });

  // Inspiration and proficiency bonus
  box(35, 38, 9, 8, { r: 1.5 });
  box(45, 39, 35, 6, { r: 1.5 });
  label('Inspiration', 62.5, 43);
  box(35, 48, 9, 8, { r: 4 });
  value(v.proficiency, 39.5, 53.4, { size: 9.5, align: 'center', width: 8 });
  box(45, 49, 35, 6, { r: 1.5 });
  label('Proficiency bonus', 62.5, 53);

  // Saving throws
  box(35, 58, 45, 39);
  v.abilities.forEach((a, i) => {
    const y = 63.5 + i * 5.2;
    circle(38.5, y - 1, a.saveProficient);
    value(a.save, 44.5, y, { size: 7.5, align: 'center', width: 7 });
    line(41.5, y + 0.8, 47.5);
    value(a.name, 49, y, { size: 7, width: 30 });
  });
  label('Saving throws', 57.5, 95);

  // Skills
  box(35, 100, 45, 117);
  v.skills.forEach((skill, i) => {
    const y = 105.5 + i * 6;
    circle(38.5, y - 1, skill.proficient);
    if (skill.expert) circle(38.5, y - 1, true);
    value(skill.value, 44.5, y, { size: 7.5, align: 'center', width: 7 });
    line(41.5, y + 0.8, 47.5);
    value(skill.label, 49, y, { size: 7, width: 22 });
    doc.setTextColor(...LABEL);
    doc.setFontSize(5.5);
    doc.text(`(${skill.ability})`, 79, y, { align: 'right' });
  });
  label('Skills', 57.5, 215);

  // Passive perception and other proficiencies
  box(10, 221, 10, 8, { r: 2 });
  value(v.passivePerception, 15, 226.6, { size: 9.5, align: 'center', width: 8 });
  box(21, 222, 59, 6, { r: 1.5 });
  label('Passive wisdom (perception)', 50.5, 226);
  box(10, 232, 70, 55);
  block(v.proficienciesText, 13, 235, 64, 46);
  label('Other proficiencies & languages', 45, 285);

  // Armour class, initiative, speed
  // All three share one size: the biggest at which every value fits its box.
  const combat = [['Armor class', v.armorClass], ['Initiative', v.initiative], ['Speed', v.speed]];
  doc.setFont('helvetica', 'normal');
  let combatSize = 16;
  const widest = () => Math.max(...combat.map(([, text]) => doc.setFontSize(combatSize).getTextWidth(plain(text))));
  while (combatSize > 8 && widest() > 15) combatSize -= 0.5;
  combat.forEach(([title, text], i) => {
    const x = 84 + i * 20;
    box(x, 38, 18, 20, { r: i === 0 ? 5 : 2 });
    value(text, x + 9, 50, { size: combatSize, min: combatSize, align: 'center', width: 16 });
    label(title, x + 9, 55.5, { size: 4.6 });
  });

  // Hit points
  box(84, 61, 58, 28);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6);
  doc.setTextColor(...LABEL);
  doc.text('Hit Point Maximum', 87, 66);
  value(v.hitPointMax, 139, 66.3, { size: 9, align: 'right', width: 20 });
  line(108, 67, 139);
  label('Current hit points', 113, 87);
  box(84, 91, 58, 18);
  label('Temporary hit points', 113, 107);

  // Hit dice and death saves
  box(84, 112, 28, 22);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6);
  doc.setTextColor(...LABEL);
  doc.text('Total', 86.5, 117);
  value(v.hitDice, 93, 117.2, { size: 8, width: 17 });
  line(92, 118, 110);
  label('Hit dice', 98, 132);
  box(114, 112, 28, 22);
  [['Successes', 118.5], ['Failures', 125]].forEach(([title, y]) => {
    label(title, 128, y, { align: 'right', size: 4.4 });
    [131, 134.5, 138].forEach((cx) => circle(cx, y - 0.9, false));
  });
  label('Death saves', 128, 132);

  // Attacks and spellcasting
  box(84, 137, 58, 76);
  label('Name', 86, 141, { align: 'left', size: 4.6 });
  label('Atk', 116, 141, { size: 4.6 });
  label('Damage/type', 122.5, 141, { align: 'left', size: 4.6 });
  for (let i = 0; i < 3; i++) {
    const y = 142.5 + i * 6.5;
    box(86, y, 24, 5.5, { r: 1, fill: FILL, width: 0.2 });
    box(111, y, 10, 5.5, { r: 1, fill: FILL, width: 0.2 });
    box(122, y, 18, 5.5, { r: 1, fill: FILL, width: 0.2 });
    const weapon = v.weapons[i];
    if (weapon) {
      value(weapon.name, 87, y + 3.9, { size: 7.5, width: 22 });
      value(weapon.bonus, 116, y + 3.9, { size: 7.5, align: 'center', width: 9 });
      value(weapon.damage, 123, y + 3.9, { size: 6.5, min: 5, width: 16.5 });
    }
  }
  block(v.attackNotes, 87, 163, 52, 45);
  label('Attacks & spellcasting', 113, 211);

  // Equipment, with the coin column
  box(84, 216, 58, 71);
  ['CP', 'SP', 'EP', 'GP', 'PP'].forEach((coin, i) => {
    const y = 219 + i * 11;
    box(86, y, 11, 9, { r: 2 });
    label(coin, 91.5, y + 3, { size: 4.6 });
  });
  block(v.equipment.join('\n'), 100, 219, 40, 62);
  label('Equipment', 113, 285);

  // Personality, ideals, bonds, flaws
  const p = v.personality ?? {};
  [['Personality traits', p.traits, 38, 22], ['Ideals', p.ideals, 62, 17], ['Bonds', p.bonds, 81, 17], ['Flaws', p.flaws, 100, 17]]
    .forEach(([title, text, y, h]) => {
      box(146, y, 54, h);
      block(text, 149, y + 2.5, 48, h - 7);
      label(title, 173, y + h - 1.8);
    });

  // Features and traits; whatever doesn't fit continues on page 2
  box(146, 121, 54, 166);
  const overflow = block(v.features.join('\n'), 149, 124, 48, 157);
  label('Features & traits', 173, 285);

  /* Page 2 */
  doc.addPage();
  header([['Age', ''], ['Height', ''], ['Weight', ''], ['Eyes', ''], ['Skin', ''], ['Hair', '']], 'Comedians in a Dungeon · Character sheet');
  box(10, 38, 93, 75);
  label('Character appearance', 56.5, 111);
  box(107, 38, 93, 75);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6);
  doc.setTextColor(...LABEL);
  doc.text('Name', 151, 44);
  line(158, 44.5, 197);
  box(176, 48, 21, 21, { r: 2 });
  doc.text('Symbol', 186.5, 73, { align: 'center' });
  label('Allies & organizations', 153.5, 111);
  box(10, 117, 93, 170);
  block(p.backstory, 13, 120, 87, 160);
  label('Character backstory', 56.5, 285);
  box(107, 117, 93, 92);
  block(overflow.join('\n'), 110, 120, 87, 83);
  label('Additional features & traits', 153.5, 207);
  box(107, 213, 93, 74);
  label('Treasure', 153.5, 285);

  /* Page 3: spells */
  if (v.spells) {
    doc.addPage();
    const sp = v.spells;
    label('Comedians in a Dungeon · Spells', 10, 10.5, { align: 'left', size: 6, rgb: COLOR.red });
    box(10, 14, 64, 18, { r: 3 });
    value(sp.className, 13, 24.5, { size: 13, width: 58, style: 'bold', family: 'times' });
    line(13, 26.5, 71);
    label('Spellcasting class', 13, 30, { align: 'left' });
    label('A filled circle means the spell is prepared', 10, 36.3, { align: 'left', size: 4.6 });
    box(78, 12, 122, 22, { r: 3 });
    [['Spellcasting ability', sp.ability], ['Spell save DC', sp.saveDC], ['Spell attack bonus', sp.attack]].forEach(([title, text], i) => {
      const cx = 98 + i * 39.7;
      box(cx - 16, 15, 32, 11, { r: 3 });
      value(text, cx, 22.5, { size: text.length > 3 ? 10 : 14, align: 'center', width: 29 });
      label(title, cx, 30.5, { size: 4.8 });
    });

    // Columns of spell levels, the same counts of lines as the classic sheet.
    const COLUMNS = [[[0, 8], [1, 12], [2, 13]], [[3, 13], [4, 13], [5, 9]], [[6, 9], [7, 9], [8, 7], [9, 7]]];
    COLUMNS.forEach((column, c) => {
      const x = 10 + c * 65;
      let y = 38;
      for (const [level, count] of column) {
        const info = level === 0 ? null : sp.levels[level];
        box(x, y, 60, 9, { r: 2, fill: FILL });
        box(x + 1.5, y + 1, 7, 7, { r: 1.5, fill: [255, 255, 255] });
        value(String(level), x + 5, y + 6.3, { size: 10, align: 'center', width: 6 });
        if (level === 0) {
          label('Cantrips', x + 34, y + 5.6, { size: 6 });
        } else {
          label('Slots total', x + 18.5, y + 3.2, { size: 3.8 });
          box(x + 11, y + 4, 15, 4.3, { r: 1, fill: [255, 255, 255], width: 0.2 });
          value(info?.slots ?? '', x + 18.5, y + 7.3, { size: 7.5, align: 'center', width: 13 });
          label('Slots expended', x + 42.5, y + 3.2, { size: 3.8 });
          box(x + 28, y + 4, 30, 4.3, { r: 1, fill: [255, 255, 255], width: 0.2 });
        }
        y += 12;
        const names = level === 0 ? sp.cantrips : info?.spells ?? [];
        for (let i = 0; i < count; i++) {
          const spell = names[i];
          if (level > 0) circle(x + 2.5, y - 1, Boolean(spell?.prepared));
          line(x + (level > 0 ? 5 : 1.5), y + 0.6, x + 59);
          if (spell) value(typeof spell === 'string' ? spell : spell.name, x + (level > 0 ? 5.5 : 2), y - 0.2, { size: 7.5, width: 52 });
          y += 5.1;
        }
        y += 3;
      }
    });
  }

  // A one-line footer below the boxes (the shared footer's rule would cut through them).
  const pages = doc.getNumberOfPages();
  for (let page = 1; page <= pages; page++) {
    doc.setPage(page);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(5.5);
    doc.setTextColor(...LABEL);
    doc.text('Comedians in a Dungeon companion app · Rules content from the SRD 5.1 by Wizards of the Coast LLC, CC BY 4.0', 10, 292);
    doc.text(`${page} / ${pages}`, 200, 292, { align: 'right' });
  }
  return doc.output('blob');
}
