import { lines, texts } from './book.js';
import { COLOR, PAGE, SheetWriter, drawFooters, imageAsPng, loadJsPdf, saveFile } from './export-pdf.js';

const TONES = {
  gold: [232, 194, 58],
  red: [255, 107, 95],
  teal: [111, 182, 181],
  ember: [240, 160, 80],
  purple: [180, 150, 230],
};

// Eight cards to an A4 page, two across, with dashed cut lines between them.
const CARD = { width: 90, height: 64, gapX: 6, gapY: 4, top: 14 };

async function drawCard(sheet, card, x, y, art) {
  const { doc } = sheet;
  sheet.color(COLOR.band, 'fill');
  sheet.color(COLOR.ink, 'draw');
  doc.setLineWidth(0.5);
  doc.roundedRect(x, y, CARD.width, CARD.height, 3, 3, 'FD');

  const tone = TONES[card.tone] ?? TONES.gold;
  sheet.color(tone, 'fill');
  doc.rect(x + 3, y + 3, 1.6, CARD.height - 6, 'F');

  let textX = x + 8;
  if (art) {
    const width = Math.min(34, 44 * art.ratio);
    const height = width / art.ratio;
    doc.addImage(art.url, 'PNG', x + 6, y + CARD.height - height - 6, width, height);
    textX = x + 6 + width + 3;
  }

  const textWidth = x + CARD.width - 5 - textX;
  sheet.font('times', 'bold', 17, tone);
  sheet.text(card.title, textX, y + 12);
  sheet.font('helvetica', 'normal', 8.6, COLOR.cream);
  sheet.wrap(card.effect, textWidth).forEach((line, i) => sheet.text(line, textX, y + 19 + i * 3.9));
  sheet.font('helvetica', 'bold', 5.6, COLOR.cream);
  sheet.text('COMEDIANS IN A DUNGEON', x + CARD.width - 5, y + CARD.height - 4, { align: 'right' });
}

function cutLines(sheet) {
  const { doc } = sheet;
  sheet.color(COLOR.rule, 'draw');
  doc.setLineWidth(0.2);
  doc.setLineDashPattern([1.5, 1.5], 0);
  const left = PAGE.margin;
  const midX = left + CARD.width + CARD.gapX / 2;
  doc.line(midX, CARD.top - 4, midX, CARD.top + 4 * (CARD.height + CARD.gapY));
  for (let row = 1; row < 4; row++) {
    const y = CARD.top + row * (CARD.height + CARD.gapY) - CARD.gapY / 2;
    doc.line(left - 4, y, left + 2 * CARD.width + CARD.gapX + 4, y);
  }
  doc.setLineDashPattern([], 0);
}

// Cards live in the house book as “Title: what it does”. New ones borrow art and colour in turn.
const ART = ['jester_bard', 'wizard', 'bucket_paladin', 'goblin_thief', 'swamp_witch', 'owlbear', 'mimic_chest', 'mushroom_folk'];
const COLOURS = Object.keys(TONES);
function audienceCards() {
  return lines('show.cards').map((l, i) => {
    const split = l.text.indexOf(':');
    return {
      title: split > 0 ? l.text.slice(0, split).trim() : l.text,
      effect: split > 0 ? l.text.slice(split + 1).trim() : '',
      art: l.art ?? ART[i % ART.length],
      tone: l.colour ?? COLOURS[i % COLOURS.length],
    };
  });
}

export async function buildCardsPdf() {
  const cards = audienceCards();
  const wildMagic = texts('show.wildMagic');
  const JsPdf = await loadJsPdf();
  const sheet = new SheetWriter(JsPdf);
  sheet.doc.setProperties({ title: 'Audience cards', creator: 'Comedians in a Dungeon' });
  const art = Object.fromEntries(await Promise.all(
    [...new Set(cards.map((c) => c.art))].map(async (id) => [id, await imageAsPng(`assets/characters/${id}.webp`, 240).catch(() => null)]),
  ));

  // Eight cards to a page.
  for (const [n, card] of cards.entries()) {
    const i = n % 8;
    if (i === 0) {
      if (n > 0) sheet.doc.addPage();
      cutLines(sheet);
    }
    const x = PAGE.margin + (i % 2) * (CARD.width + CARD.gapX);
    const y = CARD.top + Math.floor(i / 2) * (CARD.height + CARD.gapY);
    await drawCard(sheet, card, x, y, art[card.art]);
  }

  // Page two: the table the DM reads from when someone plays Wild Magic.
  sheet.doc.addPage();
  Object.assign(sheet, { x: PAGE.margin, y: PAGE.margin, width: PAGE.width - PAGE.margin * 2 });
  sheet.heading(`Wild Magic (roll a d${wildMagic.length})`);
  wildMagic.forEach((effect, i) => {
    sheet.font('times', 'bold', 11, COLOR.red);
    sheet.text(String(i + 1), sheet.x + 6, sheet.y + 4, { align: 'right' });
    sheet.font('helvetica', 'normal', 9.5);
    sheet.text(effect, sheet.x + 10, sheet.y + 4);
    sheet.y += 6.2;
  });
  sheet.y += 4;
  sheet.paragraph('Print the card pages on card, cut along the dashed lines and hand them out before the show.', { size: 8, rgb: COLOR.muted });

  drawFooters(sheet);
  return sheet.doc.output('blob');
}

export async function exportCardsPdf() {
  try {
    saveFile('Comedians in a Dungeon - audience cards.pdf', await buildCardsPdf());
    return 'Cards saved.';
  } catch (error) {
    console.error(error);
    return 'Could not build the cards. Please try again.';
  }
}
