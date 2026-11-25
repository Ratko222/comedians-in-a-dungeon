// First-run guide: a welcome card, then pop-ups that point at each tool.
// Skipping the tour leaves one short tip per tab, shown the first time that tab opens.
import { $, escapeHtml, storage } from './util.js';

const STEPS = [
  { tab: 'run', target: '#tab-bar', title: 'Everything lives up here',
    text: 'Each tab is one tool. The bar stays pinned at the top while you scroll.' },
  { tab: 'hero', target: '#roll-hero', title: 'Roll a hero',
    text: 'A ready-to-play character with spells that suit the class. Tick “Add personality” if you want a backstory too.' },
  { tab: 'hero', target: '#hero-sheet .ability', title: 'Tap any number in a box',
    text: 'Every boxed number is a dice roll: checks, saves, attacks, damage. The result pops up at the bottom.' },
  { tab: 'hero', target: '#export-pdf', title: 'Print it for a comedian',
    text: 'Export PDF makes a plain-English sheet with a cheat strip, so someone who has never played can join in.' },
  { tab: 'encounter', target: '#build-encounter', title: 'Build a fight',
    text: 'Pick party size, level and difficulty. You get monsters, tactics and loot that fit.' },
  { tab: 'encounter', target: '#encounter-output .run-fight', title: 'Send it to the run sheet',
    text: '“Run this fight” rolls initiative and opens the Run tab. “Make it ridiculous” renames a monster for laughs.' },
  { tab: 'run', target: '#run-sheet', title: 'Your run sheet',
    text: 'Initiative order, tap-to-change HP, conditions linked to the rules and one-tap monster attacks. Built for your phone in a dark bar.' },
  { tab: 'run', target: '#run-tools', title: 'Quick calls',
    text: 'Ask the dice yes-or-no, roll wild magic, and spend the crowd’s 20 and 1 when the audience shouts.' },
  { tab: 'story', target: '#story-mode', title: 'Plan the show',
    text: 'Choose “One-hour bar show” for three scenes with timings and crowd-work prompts, then send it to Run.' },
  { tab: 'crowd', target: '#tab-crowd .panel', title: 'Bring in the room',
    text: 'Audience votes, crowd rolls, an applause meter and printable audience cards.' },
  { tab: 'dice', target: '#dice-tray', title: 'All the dice',
    text: 'Tap a die to roll it. How many, modifier, advantage and disadvantage sit just above.' },
  { tab: 'search', target: '#search-input', title: 'Look anything up',
    text: 'Every spell, monster, item and rule from the SRD. On a keyboard, press / to jump here.' },
  { tab: null, target: '#settings-button', title: 'Make the lines yours',
    text: 'Every joke and table line lives in Settings: edit them, add your bar and city, mark lines Bar only, and share them with the cast. Tap any generated line to Love or Cut it.' },
  { tab: null, target: '#help-button', title: 'That’s it',
    text: 'Tap ? any time to take this tour again. Have a good show!' },
];

let active = null; // { steps, index, onDone }
let layer = null;

const seenTabs = () => storage.read('tips-seen', []);

function buildLayer() {
  layer = document.createElement('div');
  layer.className = 'tour';
  layer.innerHTML = `
    <div class="tour__veil"></div>
    <div class="tour__ring" hidden></div>
    <div class="tour__card" role="dialog" aria-modal="true" aria-labelledby="tour-title" tabindex="-1">
      <span class="tour__arrow"></span>
      <p class="tour__count"></p>
      <h2 class="tour__title" id="tour-title"></h2>
      <p class="tour__text"></p>
      <div class="tour__actions">
        <button class="text-button tour__skip">Skip tour</button>
        <span class="tour__nav">
          <button class="button button--secondary button--small tour__back">Back</button>
          <button class="button button--small tour__next">Next</button>
        </span>
      </div>
    </div>`;
  document.body.append(layer);
  layer.querySelector('.tour__next').addEventListener('click', () => go(1));
  layer.querySelector('.tour__back').addEventListener('click', () => go(-1));
  layer.querySelector('.tour__skip').addEventListener('click', () => finish(true));
  layer.querySelector('.tour__veil').addEventListener('click', () => layer.querySelector('.tour__card').focus());
  addEventListener('resize', place);
  addEventListener('scroll', place, { passive: true });
  document.addEventListener('keydown', (event) => {
    if (!active) return;
    if (event.key === 'Escape') finish(true);
    if (event.key === 'ArrowRight') go(1);
    if (event.key === 'ArrowLeft') go(-1);
  });
}

function open(steps, onDone) {
  if (!layer) buildLayer();
  active = { steps, index: 0, onDone };
  layer.classList.add('is-open');
  show();
}

function go(delta) {
  const next = active.index + delta;
  if (next < 0) return;
  if (next >= active.steps.length) return finish(false);
  active.index = next;
  show();
}

function finish(skipped) {
  if (!active) return;
  const { onDone } = active;
  active = null;
  layer.classList.remove('is-open');
  onDone?.(skipped);
}

function show() {
  const { steps, index } = active;
  const step = steps[index];
  if (step.tab && location.hash !== `#${step.tab}`) {
    // Draw this step once the new tab is on screen.
    addEventListener('hashchange', () => requestAnimationFrame(show), { once: true });
    location.hash = step.tab;
    return;
  }

  const card = layer.querySelector('.tour__card');
  const single = steps.length === 1;
  layer.querySelector('.tour__count').textContent = single ? 'Tip' : `${index + 1} of ${steps.length}`;
  layer.querySelector('.tour__title').textContent = step.title;
  layer.querySelector('.tour__text').textContent = step.text;
  layer.querySelector('.tour__back').hidden = single || index === 0;
  layer.querySelector('.tour__skip').hidden = single || index === steps.length - 1;
  layer.querySelector('.tour__next').textContent = single ? 'Got it' : index === steps.length - 1 ? 'Done' : 'Next';

  // Wait for the tab to render, then bring the target into view.
  requestAnimationFrame(() => {
    const target = $(step.target);
    if (target) {
      const rect = target.getBoundingClientRect();
      const bar = $('.appbar')?.offsetHeight ?? 0;
      const roomBelow = 230;
      if (rect.top < bar + 12 || rect.bottom > innerHeight - roomBelow) {
        scrollTo({ top: scrollY + rect.top - bar - 24, behavior: 'instant' });
      }
    }
    place();
    card.focus({ preventScroll: true });
  });
}

function place() {
  if (!active) return;
  const step = active.steps[active.index];
  const target = $(step.target);
  const ring = layer.querySelector('.tour__ring');
  const card = layer.querySelector('.tour__card');
  const arrow = layer.querySelector('.tour__arrow');
  const margin = 12;

  if (!target || !target.getClientRects().length) {
    ring.hidden = true;
    card.dataset.side = 'center';
    card.style.left = `${Math.max(margin, (innerWidth - card.offsetWidth) / 2)}px`;
    card.style.top = `${Math.max(margin, (innerHeight - card.offsetHeight) / 2)}px`;
    return;
  }

  const rect = target.getBoundingClientRect();
  const pad = 6;
  const box = {
    left: Math.max(4, rect.left - pad),
    top: Math.max(4, rect.top - pad),
    right: Math.min(innerWidth - 4, rect.right + pad),
    bottom: Math.min(innerHeight - 4, rect.bottom + pad),
  };
  ring.hidden = false;
  Object.assign(ring.style, {
    left: `${box.left}px`, top: `${box.top}px`,
    width: `${box.right - box.left}px`, height: `${box.bottom - box.top}px`,
  });

  const below = innerHeight - box.bottom;
  const side = below >= card.offsetHeight + 20 || below > box.top ? 'below' : 'above';
  const top = side === 'below' ? box.bottom + 14 : box.top - card.offsetHeight - 14;
  const centre = (box.left + box.right) / 2;
  const left = Math.min(Math.max(margin, centre - card.offsetWidth / 2), innerWidth - card.offsetWidth - margin);
  card.dataset.side = side;
  card.style.left = `${left}px`;
  card.style.top = `${Math.min(Math.max(margin, top), innerHeight - card.offsetHeight - margin)}px`;
  arrow.style.left = `${Math.min(Math.max(18, centre - left), card.offsetWidth - 18)}px`;
}

function welcome() {
  const dialog = document.createElement('div');
  dialog.className = 'tour-welcome';
  dialog.innerHTML = `
    <div class="tour-welcome__card" role="dialog" aria-modal="true" aria-labelledby="welcome-title">
      <img src="${escapeHtml($('.masthead__art img')?.currentSrc || '')}" alt="">
      <div class="tour-welcome__body">
        <h2 id="welcome-title">Welcome to the dungeon</h2>
        <p>Heroes, fights, show plans, dice and crowd games for a live comedy D&amp;D night. Want a one-minute tour of where everything is?</p>
        <div class="tour-welcome__actions">
          <button class="button" data-choice="tour">Show me around</button>
          <button class="button button--secondary" data-choice="skip">I’ll explore myself</button>
        </div>
      </div>
    </div>`;
  document.body.append(dialog);
  dialog.querySelector('[data-choice="tour"]').focus();
  dialog.addEventListener('click', (event) => {
    const choice = event.target.closest('[data-choice]')?.dataset.choice;
    if (!choice) return;
    dialog.remove();
    if (choice === 'tour') startTour();
    else {
      storage.write('tour', 'skipped');
      tipFor(currentTab());
    }
  });
}

function currentTab() {
  return location.hash.slice(1) || 'run';
}

function startTour() {
  open(STEPS, (skipped) => {
    storage.write('tour', skipped ? 'skipped' : 'done');
    if (skipped) tipFor(currentTab());
  });
}

// One tip per tab, once, for people who skipped the tour.
function tipFor(tab) {
  if (active || storage.read('tour') !== 'skipped') return;
  const seen = seenTabs();
  if (seen.includes(tab)) return;
  const step = STEPS.find((s) => s.tab === tab && s.target !== '#tab-bar');
  if (!step) return;
  storage.write('tips-seen', [...seen, tab]);
  setTimeout(() => open([{ ...step, tab: null }]), 350);
}

export function initTour() {
  $('#help-button').addEventListener('click', startTour);
  addEventListener('hashchange', () => tipFor(currentTab()));
  if (storage.read('tour')) return;
  setTimeout(welcome, 600);
}
