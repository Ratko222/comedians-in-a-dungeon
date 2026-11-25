import { decorativeImage } from './art.js';
import { playRollSound } from './sound.js';
import { $, $$, escapeHtml, randomInt, signed, storage } from './util.js';

const MAX_DICE = 100;
const MAX_SIDES = 1000;
const HISTORY_LENGTH = 40;
const TERM = /[+-]?(?:\d*d\d+(?:k[hl]\d+)?|\d+)/g;
const EXPRESSION = /^[+-]?(\d*d\d+(k[hl]\d+)?|\d+)([+-](\d*d\d+(k[hl]\d+)?|\d+))*$/;

let d20Mode = ''; // '', 'adv' or 'dis'
let history = storage.read('roll-history', []);
let toastTimer;

const rollDie = (sides) => 1 + randomInt(sides);

/**
 * Roll a dice expression such as "2d6+3", "d20" or "4d6kh3".
 * Returns null for anything unreadable or absurdly large.
 * `mode` applies advantage/disadvantage to a single d20.
 */
export function roll(expression, mode = '') {
  const source = String(expression).replace(/\s+/g, '').replace(/−/g, '-').toLowerCase().replace(/d%/g, 'd100');
  if (!EXPRESSION.test(source)) return null;

  let total = 0;
  let natural = null;
  const parts = [];

  for (const term of source.match(TERM)) {
    const sign = term.startsWith('-') ? -1 : 1;
    const body = term.replace(/^[+-]/, '');
    const dice = body.match(/^(\d*)d(\d+)(?:k([hl])(\d+))?$/);
    const joiner = sign < 0 ? '− ' : parts.length ? '+ ' : '';

    if (!dice) {
      total += sign * Number(body);
      parts.push(`${sign < 0 ? '− ' : '+ '}${body}`);
      continue;
    }

    const count = Number(dice[1] || 1);
    const sides = Number(dice[2]);
    if (!count || !sides || count > MAX_DICE || sides > MAX_SIDES) return null;

    let rolls = Array.from({ length: count }, () => rollDie(sides));
    let kept = rolls.map((_, i) => i);
    const singleD20 = sides === 20 && count === 1;

    if (singleD20 && (mode === 'adv' || mode === 'dis')) {
      rolls = [rolls[0], rollDie(20)];
      const firstWins = mode === 'adv' ? rolls[0] >= rolls[1] : rolls[0] <= rolls[1];
      kept = [firstWins ? 0 : 1];
    } else if (dice[3]) {
      const keepHighest = dice[3] === 'h';
      const order = kept.sort((a, b) => (keepHighest ? rolls[b] - rolls[a] : rolls[a] - rolls[b]));
      kept = order.slice(0, Math.min(Number(dice[4]), count));
    }

    if (singleD20) natural = rolls[kept[0]];
    total += sign * kept.reduce((s, i) => s + rolls[i], 0);
    const shown = rolls.map((value, i) => (kept.includes(i) ? value : `<s>${value}</s>`));
    parts.push(`${joiner}[${shown.join(', ')}]`);
  }

  return { expression: source, total, detail: parts.join(' '), natural, mode };
}

const involvesD20 = (expression) => /(^|[+-])1?d20([+-]|$)/.test(String(expression).replace(/\s/g, ''));
const outcomeClass = (natural) => (natural === 20 ? 'is-crit' : natural === 1 ? 'is-fumble' : '');

// The jester celebrates a natural 20; the wizard panics on a natural 1.
const outcomeArt = (natural) => (natural === 20 ? 'jester_bard' : natural === 1 ? 'wizard' : null);

function showToast(html, className = '') {
  const toast = $('#roll-toast');
  toast.innerHTML = html;
  toast.className = `roll-toast is-visible ${className}`;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (toast.className = 'roll-toast'), 4200);
}

// Roll, announce the result and record it. Used by every tappable number in the app.
export function rollAndShow(expression, label = '') {
  const result = roll(expression, involvesD20(expression) ? d20Mode : '');
  if (!result) {
    showToast(`<strong>Can't roll “${escapeHtml(expression)}”.</strong> Try 2d6+3, d20 or 4d6kh3 (up to 100 dice, d1000).`);
    return null;
  }

  const outcome = outcomeClass(result.natural);
  const note = result.natural === 20 ? 'Natural 20!' : result.natural === 1 ? 'Natural 1. Oof.' : '';
  const modeNote = result.mode ? ` <em>(${result.mode === 'adv' ? 'advantage' : 'disadvantage'})</em>` : '';

  const art = outcomeArt(result.natural);
  showToast(
    `${art ? decorativeImage(art, 'roll-toast__art') : ''}
     <span class="roll-toast__label">${escapeHtml(label || result.expression)}${modeNote}</span>
     <span class="roll-toast__total">${result.total}</span>
     <span class="roll-toast__detail">${escapeHtml(result.expression)} → ${result.detail}${note ? ` · <strong>${note}</strong>` : ''}</span>`,
    `${outcome}${art ? ' roll-toast--with-art' : ''}`,
  );

  playRollSound(result.natural);
  history.unshift({ label, expression: result.expression, total: result.total, detail: result.detail, outcome, mode: result.mode });
  history = history.slice(0, HISTORY_LENGTH);
  storage.write('roll-history', history);
  renderHistory();
  return result;
}

// A button that rolls when tapped.
export function rollButton(expression, label = '', text = expression) {
  return `<button class="roll" data-roll="${escapeHtml(expression)}" data-label="${escapeHtml(label)}" title="Roll ${escapeHtml(expression)}">${escapeHtml(text)}</button>`;
}

// Turn "2d6 + 3" and "+5 to hit" inside rules text into roll buttons.
export function linkDiceInText(root, context) {
  const pattern = /([+-]\d+) to hit|\b(\d*d(?:4|6|8|10|12|20|100))(\s?[+−-]\s?\d+)?\b/g;
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const textNodes = [];
  while (walker.nextNode()) textNodes.push(walker.currentNode);

  for (const node of textNodes) {
    if (node.parentElement.closest('a, button')) continue;
    const text = node.nodeValue;
    const matches = [...text.matchAll(pattern)];
    if (!matches.length) continue;

    const fragment = document.createDocumentFragment();
    let last = 0;
    for (const match of matches) {
      fragment.append(text.slice(last, match.index));
      const button = document.createElement('button');
      button.className = 'roll';
      button.textContent = match[0];
      if (match[1]) {
        button.dataset.roll = `1d20${match[1]}`;
        button.dataset.label = `${context} attack`;
      } else {
        button.dataset.roll = match[2] + (match[3] ?? '').replace(/\s/g, '').replace('−', '-');
        button.dataset.label = context;
      }
      fragment.append(button);
      last = match.index + match[0].length;
    }
    fragment.append(text.slice(last));
    node.replaceWith(fragment);
  }
}

function renderHistory() {
  const list = $('#roll-history');
  if (!list) return;
  if (!history.length) {
    list.innerHTML = '<li class="empty-state">No rolls yet. Tap a die.</li>';
    return;
  }
  list.innerHTML = history
    .map(
      (item) => `<li class="${item.outcome}">
        <strong>${item.total}</strong>
        <span>${escapeHtml(item.label || item.expression)}${item.mode ? ` <em>${item.mode}</em>` : ''}</span>
        <small>${escapeHtml(item.expression)} → ${item.detail}</small>
      </li>`,
    )
    .join('');
}

function showBigResult(result) {
  if (!result) return;
  const art = outcomeArt(result.natural);
  $('#roll-result').innerHTML = `
    ${art ? decorativeImage(art, `roll-result__art roll-result__art--${art}`) : ''}
    <div class="roll-total ${outcomeClass(result.natural)}">${result.total}</div>
    <p class="hint">${escapeHtml(result.expression)} → ${result.detail}</p>`;
}

// Dice tray art, drawn on a 100×100 grid. Each die is a set of faces; shade lightens (+) or
// darkens (−) a face so the die reads as a solid with light from the top left.
const D10_FACES = [
  ['50,4 50,40 30,54 8,44', 0], ['50,4 92,44 70,54 50,40', -1], ['30,54 50,40 70,54 50,96', 1],
  ['8,44 30,54 50,96', -1], ['92,44 50,96 70,54', -2],
];
const DICE = {
  4: { outline: '50,6 94,88 6,88', faces: [['50,6 50,62 6,88', 1], ['50,6 94,88 50,62', -1], ['6,88 50,62 94,88', -2]], label: [34, 62, '4', 15] },
  6: { outline: '50,6 90,26 90,74 50,94 10,74 10,26',
    faces: [['50,6 90,26 50,46 10,26', 1], ['10,26 50,46 50,94 10,74', 0], ['50,46 90,26 90,74 50,94', -1]],
    pips: [[50, 26], [19, 44], [30, 60], [41, 76], [62, 74], [78, 46]],
  },
  8: { outline: '50,4 90,50 50,96 10,50',
    faces: [['50,4 36,50 10,50', 0], ['50,4 64,50 36,50', 1], ['50,4 90,50 64,50', -1],
      ['10,50 36,50 50,96', -1], ['36,50 64,50 50,96', 0], ['64,50 90,50 50,96', -2]],
    label: [50, 43, '8', 17],
  },
  10: { outline: '50,4 92,44 50,96 8,44', faces: D10_FACES, label: [50, 70, '10', 15] },
  12: { outline: '50,4 93,35 77,90 23,90 7,35',
    faces: [['50,26 72,42 64,68 36,68 28,42', 1], ['50,4 93,35 72,42 50,26', 0], ['93,35 77,90 64,68 72,42', -1],
      ['77,90 23,90 36,68 64,68', -2], ['23,90 7,35 28,42 36,68', -1], ['7,35 50,4 50,26 28,42', 1]],
    label: [50, 55, '12', 16],
  },
  20: { outline: '50,4 91,27 91,73 50,96 9,73 9,27',
    faces: [['50,26 74,66 26,66', 1], ['50,4 91,27 50,26', 0], ['50,4 50,26 9,27', 1], ['9,27 50,26 26,66', 0],
      ['91,27 74,66 50,26', -1], ['9,27 26,66 9,73', -1], ['91,27 91,73 74,66', -2], ['9,73 26,66 50,96', -1],
      ['91,73 50,96 74,66', -2], ['26,66 74,66 50,96', 0]],
    label: [50, 58, '20', 14],
  },
  100: { pair: true },
};

const SHADES = { 2: '#fff6', 1: '#ffffff38', '-1': '#0000002e', '-2': '#00000055' };

function drawFaces({ outline, faces, label, pips }) {
  return `
    ${faces.map(([points]) => `<polygon class="die__face" points="${points}"/>`).join('')}
    ${faces.filter(([, shade]) => shade).map(([points, shade]) => `<polygon points="${points}" fill="${SHADES[shade]}"/>`).join('')}
    <g class="die__grain">${faces.map(([points]) => `<polygon points="${points}"/>`).join('')}</g>
    <g class="die__grain die__grain--light">${faces.map(([points]) => `<polygon points="${points}"/>`).join('')}</g>
    ${faces.map(([points]) => `<polygon class="die__edge" points="${points}"/>`).join('')}
    ${pips ? pips.map(([x, y]) => `<circle class="die__pip" cx="${x}" cy="${y}" r="4.2"/>`).join('') : ''}
    ${label ? `<text class="die__number" x="${label[0]}" y="${label[1]}" font-size="${label[3]}">${label[2]}</text>` : ''}
    <polygon class="die__outline" points="${outline}"/>`;
}

function dieArt(sides) {
  const die = DICE[sides];
  if (die.pair) {
    const tens = { ...DICE[10], label: [50, 70, '00', 15] };
    return `<g transform="translate(-14 6) scale(.72)">${drawFaces(tens)}</g><g transform="translate(42 6) scale(.72)">${drawFaces(DICE[10])}</g>`;
  }
  return drawFaces(die);
}

// Shared by every die: a fine speckle, like resin dice.
const DIE_DEFS = `<svg class="die-defs" width="0" height="0" aria-hidden="true"><defs>
  <filter id="die-grain" x="0" y="0" width="1" height="1">
    <feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" seed="4" result="noise"/>
    <feColorMatrix in="noise" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 3 -1.55" result="speckle"/>
    <feComposite in="speckle" in2="SourceGraphic" operator="in"/>
  </filter>
  <filter id="die-flecks" x="0" y="0" width="1" height="1">
    <feTurbulence type="fractalNoise" baseFrequency="1.6" numOctaves="1" seed="11" result="noise"/>
    <feColorMatrix in="noise" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 6 -3.7" result="fleck"/>
    <feComposite in="fleck" in2="SourceGraphic" operator="in"/>
  </filter>
  <linearGradient id="die-shine" x1="0" y1="0" x2="1" y2="1">
    <stop offset="0" stop-color="#fff" stop-opacity=".35"/><stop offset=".45" stop-color="#fff" stop-opacity="0"/>
  </linearGradient>
</defs></svg>`;

export function initDice() {
  document.addEventListener('click', (event) => {
    const button = event.target.closest('[data-roll]');
    if (!button) return;
    event.preventDefault();
    rollAndShow(button.dataset.roll, button.dataset.label);
  });

  const tray = $('#dice-tray');
  tray.innerHTML =
    DIE_DEFS +
    Object.keys(DICE)
      .map(
        (sides) => `<button class="die-button" data-sides="${sides}" aria-label="Roll d${sides}">
        <svg viewBox="0 0 100 100" aria-hidden="true">${dieArt(sides)}</svg><span>d${sides}</span>
      </button>`,
      )
      .join('');

  tray.addEventListener('click', (event) => {
    const button = event.target.closest('.die-button');
    if (!button) return;
    const count = Number($('#dice-count').value) || 1;
    const modifier = Number($('#dice-modifier').value) || 0;
    button.classList.remove('is-spinning');
    void button.offsetWidth; // restart the animation
    button.classList.add('is-spinning');
    showBigResult(rollAndShow(`${count}d${button.dataset.sides}${modifier ? signed(modifier) : ''}`));
  });

  for (const button of $$('#d20-mode button')) {
    button.addEventListener('click', () => {
      d20Mode = button.dataset.mode;
      for (const other of $$('#d20-mode button')) other.setAttribute('aria-pressed', other === button);
    });
  }

  $('#roll-form').addEventListener('submit', (event) => {
    event.preventDefault();
    showBigResult(rollAndShow($('#dice-expression').value.trim()));
  });

  $('#roll-abilities').addEventListener('click', () => {
    const scores = Array.from({ length: 6 }, () => roll('4d6kh3'));
    playRollSound();
    const total = scores.reduce((s, r) => s + r.total, 0);
    $('#roll-result').innerHTML = `
      <div class="ability-roll">${scores.map((r) => `<span><strong>${r.total}</strong><small>${r.detail}</small></span>`).join('')}</div>
      <p class="hint">Ability scores, 4d6 drop the lowest. Total ${total}.</p>`;
  });

  $('#clear-history').addEventListener('click', () => {
    history = [];
    storage.write('roll-history', history);
    renderHistory();
  });

  renderHistory();
}
