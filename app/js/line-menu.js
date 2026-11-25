// Tap any line that came from the house book: Love it, Cut it, or jump to it in Settings.
// Cut lines stop coming up on this device; both are counted in Settings → Cut and Love.
import { mark, markOf, tableInfo } from './book.js';
import { editLine } from './settings.js';

let menu = null;
let target = null;
let openedAt = 0; // scroll position when the menu opened
let closing = null; // the short pause after Love / Cut, so the confirmation can be read

function build() {
  menu = document.createElement('div');
  menu.className = 'line-menu';
  menu.setAttribute('role', 'menu');
  menu.innerHTML = `<p class="line-menu__table"></p>
    <div class="line-menu__buttons">
      <button data-line-act="love" role="menuitem">♥ Love</button>
      <button data-line-act="cut" role="menuitem">✕ Cut</button>
      <button data-line-act="edit" role="menuitem">✎ Edit</button>
    </div>
    <p class="line-menu__done" aria-live="polite"></p>`;
  document.body.append(menu);
  menu.addEventListener('click', (event) => {
    const act = event.target.closest('[data-line-act]')?.dataset.lineAct;
    if (!act || !target) return;
    const { book: key, text } = target.dataset;
    if (act === 'edit') {
      close();
      editLine(key, text);
      return;
    }
    mark(key, text, act);
    if (act === 'cut') target.classList.add('is-cut');
    if (act === 'love') target.classList.add('is-loved');
    menu.querySelector('.line-menu__done').textContent = act === 'cut'
      ? 'Cut. It won’t come up again on this device.'
      : `Loved (${markOf(key, text).love}).`;
    clearTimeout(closing);
    closing = setTimeout(close, 1100);
  });
}

function open(line) {
  if (!menu) build();
  clearTimeout(closing);
  target = line;
  openedAt = scrollY;
  const { book: key, text } = line.dataset;
  menu.querySelector('.line-menu__table').textContent = tableInfo(key).label;
  menu.querySelector('.line-menu__done').textContent = '';
  menu.querySelector('[data-line-act="cut"]').disabled = Boolean(markOf(key, text).cut);
  menu.hidden = false;
  const rect = line.getBoundingClientRect();
  const width = menu.offsetWidth;
  menu.style.left = `${Math.min(Math.max(8, rect.left + rect.width / 2 - width / 2), innerWidth - width - 8)}px`;
  const below = rect.bottom + 8;
  menu.style.top = `${below + menu.offsetHeight < innerHeight ? below : Math.max(8, rect.top - menu.offsetHeight - 8)}px`;
  menu.querySelector('button').focus({ preventScroll: true });
}

function close() {
  if (menu) menu.hidden = true;
  target = null;
}

export function initLineMenu() {
  document.addEventListener('click', (event) => {
    const line = event.target.closest('.book-line');
    // Links inside a line (a monster name) still work as links.
    if (line && !event.target.closest('a')) {
      event.preventDefault();
      open(line);
    } else if (menu && !event.target.closest('.line-menu')) close();
  });
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') close();
    if ((event.key === 'Enter' || event.key === ' ') && event.target.classList?.contains('book-line')) {
      event.preventDefault();
      open(event.target);
    }
  });
  // Close on a real scroll, not the nudge a tap can cause.
  addEventListener('scroll', () => Math.abs(scrollY - openedAt) > 40 && close(), { passive: true });
}
