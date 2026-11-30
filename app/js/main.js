import { countVisit } from './analytics.js';
import { CAST, characterImage } from './art.js';
import { refreshSharedIfDue } from './book.js';
import { initCrowd, showCrowdTab } from './crowd.js';
import { data, loadData, loadEntryText } from './data.js';
import { initDice } from './dice.js';
import { initEncounters } from './encounters.js';
import { initHero } from './hero.js';
import { initInstall } from './install.js';
import { initLineMenu } from './line-menu.js';
import { onPartyChange, updatePartyPlaceholders } from './party.js';
import { initPlaces } from './places.js';
import { initRun, render as renderRun } from './run.js';
import { initSearch, showEntry, showSearchHome } from './search.js';
import { initSettings, renderSettings } from './settings.js';
import { initSound } from './sound.js';
import { initTour } from './tour.js';
import { keepScreenOn } from './wake.js';
import { watchForUpdates } from './updates.js';
import { initStory } from './story.js';
import { $, $$ } from './util.js';

const TABS = ['run', 'search', 'hero', 'encounter', 'story', 'places', 'dice', 'crowd', 'settings'];

function showTab(name) {
  for (const tab of TABS) $(`#tab-${tab}`).hidden = tab !== name;
  for (const button of $$('#tab-bar [data-tab]')) button.setAttribute('aria-current', button.dataset.tab === name);
  document.body.classList.toggle('is-running', name === 'run');
  keepScreenOn('run sheet', name === 'run'); // no dimming mid-fight
  if (name === 'crowd') showCrowdTab();
  if (name === 'run') renderRun();
  if (name === 'settings') renderSettings();

  // Keep the chosen tab visible in the scrolling tab row, and start the new tool at its top.
  $('#tab-bar [aria-current="true"]')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  const bannerBottom = $('.masthead').offsetHeight;
  if (window.scrollY > bannerBottom) window.scrollTo({ top: bannerBottom });
}

// #spells--fireball opens an entry; #hero, #dice etc. open a tool.
function route() {
  const hash = decodeURIComponent(location.hash.slice(1));
  const entry = data.byKey.get(hash);
  if (entry) {
    showTab('search');
    showEntry(entry);
    return;
  }
  const tab = TABS.includes(hash) ? hash : 'search';
  showTab(tab);
  if (tab === 'search') showSearchHome();
}

function renderCastParade() {
  $('#cast-parade').innerHTML = CAST.map((id) => `<li>${characterImage(id)}</li>`).join('');
}

async function start() {
  renderCastParade();
  initSound();
  initDice();
  $('#tab-bar').addEventListener('click', (event) => {
    const button = event.target.closest('[data-tab]');
    if (button) location.hash = button.dataset.tab;
  });

  try {
    await loadData();
  } catch (error) {
    console.error(error);
    $('#entry').innerHTML = '<p class="hint">Could not load the rules data. Try reloading the page.</p>';
    return;
  }

  initSearch();
  initHero();
  initEncounters();
  initStory();
  initPlaces();
  initRun();
  initCrowd();
  initInstall();
  countVisit('/');
  initSettings();
  initLineMenu();
  refreshSharedIfDue();
  updatePartyPlaceholders();
  onPartyChange(updatePartyPlaceholders);

  window.addEventListener('hashchange', route);
  route();
  initTour();
  watchForUpdates();

  // Fetch the full rules text once the page is usable.
  (window.requestIdleCallback ?? setTimeout)(() => loadEntryText());
}

start();
