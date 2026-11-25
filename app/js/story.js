import { decorativeImage } from './art.js';
import { partyAnswer, previousShow, saveAnswers } from './archive.js';
import { draw, lineHtml, lines, texts } from './book.js';
import { showRunningOrder, terrains } from './content.js';
import { buildEncounter, renderEncounter, terrainOptions } from './encounters.js';
import { partySettings } from './party.js';
import { loadShow, packFight } from './run.js';
import { $, capitalize, escapeHtml, pick } from './util.js';

// Every piece of a story is a line drawn from the house book: { key, text }.
// `show(piece)` puts it on the page, tappable for Cut / Love.
const show = (piece, transform = (t) => t) => (piece ? lineHtml(piece, escapeHtml(transform(piece.text))) : '');
const plain = (piece) => piece?.text ?? '';
const local = (key, chance) => (lines(key).length && Math.random() < chance ? draw(key) : null);

function placeName(terrain) {
  return draw(`places.names.${terrain}`) ?? draw('places.names.urban');
}

// A title is a pattern with slots; each slot is its own line from the book.
function drawTitle(place) {
  const pattern = draw('story.titles');
  if (!pattern) return { parts: [{ text: 'An Adventure' }] };
  const parts = [];
  let rest = pattern.text;
  for (const match of pattern.text.matchAll(/\{(noun|adj|place)\}/g)) {
    const [before] = rest.split(match[0]);
    parts.push({ text: before });
    const piece = match[1] === 'noun' ? draw('story.titleNouns') : match[1] === 'adj' ? draw('story.titleAdjectives') : place;
    parts.push(piece ?? { text: '' });
    rest = rest.slice(before.length + match[0].length);
  }
  parts.push({ text: rest });
  return { pattern, parts };
}
// Titles always start with a capital, even when they open with a place (“the Tomb of…”).
const firstWord = (title) => title.parts.findIndex((p) => p.text.trim());
const titleText = (title) => capitalize(title.parts.map((p) => p.text).join(''));
const titleHtml = (title) => title.parts.map((p, i) => {
  const transform = i === firstWord(title) ? capitalize : (t) => t;
  return p.key ? show(p, transform) : escapeHtml(transform(p.text));
}).join('');

// Your own bar wins the tavern slot half the time, once you've added one.
function drawTavern() {
  const venue = local('local.venues', 0.5);
  if (venue) return { venue };
  return { adj: draw('places.tavernAdjectives'), noun: draw('places.tavernNouns') };
}
const tavernHtml = (t) => (t.venue ? show(t.venue) : `The ${show(t.adj)} ${show(t.noun)}`);
const tavernText = (t) => (t.venue ? t.venue.text : `The ${plain(t.adj)} ${plain(t.noun)}`);

// Each beat can be rerolled on its own.
const BEATS = {
  title: () => drawTitle(adventure.place),
  patron: () => local('local.regulars', 0.3) ?? draw('story.patrons'),
  goal: () => draw('story.goals'),
  villain: () => draw('story.villains'),
  motive: () => draw('story.motives'),
  complication: () => draw('story.complications'),
  twist: () => draw('story.twists'),
  reward: () => draw('story.rewards'),
  // A whole hand-written hook replaces patron + goal half the time, if the cast has written some.
  hook: () => local('story.hooks', 0.5),
};

let adventure = null;

function chooseTerrain() {
  const choice = $('#story-terrain').value;
  if (choice !== 'any') return choice;
  // Planar adventures are fun but shouldn't come up every other time.
  return pick(Object.keys(terrains).filter((t) => t !== 'planar' || Math.random() < 0.3));
}

function newAdventure() {
  const terrain = chooseTerrain();
  const party = partySettings();
  adventure = {
    id: `show-${Date.now().toString(36)}`,
    terrain,
    party,
    place: placeName(terrain),
    town: local('local.towns', 0.6),
    sight: draw(`places.sights.${terrain}`),
    tavern: drawTavern(),
    rumour: draw('places.rumours'),
    riff: [local('local.shops', 1), local('local.gags', 1)].filter(Boolean),
    roadFight: buildEncounter(terrain, 1, party),
    finalFight: buildEncounter(terrain, 3, party),
    answers: {},
  };
  for (const [beat, roll] of Object.entries(BEATS)) adventure[beat] = roll();
  render();
}

const reroll = (beat) => `<button class="reroll" data-beat="${beat}" title="Reroll this" aria-label="Reroll ${beat}">↻</button>`;

const isShowMode = () => $('#story-mode').value === 'show';

function render() {
  if (isShowMode()) renderShowPlan();
  else renderAdventure();
}

function hookHtml(a) {
  if (a.hook) return `<p>${show(a.hook)} ${reroll('hook')}</p>`;
  return `<p>At <strong>${tavernHtml(a.tavern)}</strong>${a.town ? ` in ${show(a.town)}` : ''}, the party is approached by ${show(a.patron)}, who needs them to <strong>${show(a.goal)}</strong>. ${reroll('goal')}</p>`;
}

/* The crowd's answers */

const prompts = () => texts('show.crowdPrompts');
const answerList = (a) => prompts().map((prompt) => ({ prompt, answer: a.answers[prompt] ?? '' }));

function lastTimeOn() {
  const last = previousShow(adventure.id);
  if (!last) return '';
  const date = new Date(last.date).toLocaleDateString(undefined, { day: 'numeric', month: 'long' });
  const bits = last.answers.slice(0, 4).map((a) => `${a.prompt.replace(/[?.]$/, '')}: ${a.answer}`);
  return `Last time on Comedians in a Dungeon (${date}): ${bits.join('; ')}.`;
}

function partyCallback(a) {
  const party = partyAnswer(answerList(a));
  return party ? `Callback: “What does ${party} sell now?”` : 'Callback: bring back the party name from the warm-up.';
}

// The one-hour bar show: the same adventure, laid out as a timed running order with crowd prompts.
function renderShowPlan() {
  const a = adventure;
  const promptList = prompts().map((prompt) => `<li>
      <label>${escapeHtml(prompt)}<input data-answer="${escapeHtml(prompt)}" value="${escapeHtml(a.answers[prompt] ?? '')}" placeholder="Crowd says…" autocomplete="off"></label>
    </li>`).join('');
  const callback = lastTimeOn();

  const beats = showRunningOrder.map((beat) => {
    let detail = '';
    if (beat.at === 0) {
      if (callback) detail += `<p class="callout">${escapeHtml(callback)}</p>`;
      if (a.riff.length) detail += `<p>Riff on: ${a.riff.map((r) => show(r)).join(' · ')}</p>`;
    }
    if (beat.kind === 'intro') detail = hookHtml(a);
    if (beat.kind === 'fight') detail = `<p>Crossing ${show(a.place)}, past ${show(a.sight)}.</p>${renderEncounter(a.roadFight, 'Road fight')}`;
    if (beat.kind === 'roleplay') detail = `<p>Complication: ${show(a.complication)}.</p>`;
    if (beat.kind === 'boss') detail = `<p>Behind it all: ${show(a.villain)}, driven by ${show(a.motive)}.</p>${renderEncounter(a.finalFight, 'Boss fight')}`;
    if (beat.kind === 'finale') detail = `<p>Turns out ${show(a.twist)}. Reward: ${show(a.reward)}.</p><p class="hint" data-party-callback>${escapeHtml(partyCallback(a))}</p>`;
    return `<li class="show-beat">
      <div class="show-beat__time"><strong>${beat.at}′</strong><small>${beat.minutes} min</small></div>
      <div><h4>${escapeHtml(beat.title)}</h4><p class="hint">${escapeHtml(beat.note)}</p>${detail}</div>
    </li>`;
  }).join('');

  $('#story-output').innerHTML = `<article class="panel adventure show-plan">
    <header class="adventure-header">
      <div>
        <h2 class="adventure-title">${titleHtml(a.title)} ${reroll('title')}</h2>
        <p class="adventure-logline">A one-hour show for ${a.party.size} players at level ${a.party.level}, set in <strong>${show(a.place)}</strong>.</p>
      </div>
      ${decorativeImage('serpent', 'adventure-header__art')}
    </header>
    <div class="show-plan__actions">
      <button class="button" id="send-to-run">Send to run sheet</button>
      <span class="hint">Type the crowd’s answers as you go. They’re kept for next time (Settings → Crowd answers).</span>
    </div>
    <h3>Ask the crowd</h3>
    <ol class="crowd-prompts">${promptList}</ol>
    <h3>Running order</h3>
    <ol class="show-beats">${beats}</ol>
  </article>`;
}

function sendShowToRun() {
  const a = adventure;
  const answers = answerList(a).filter((x) => x.answer).map((x) => `${x.prompt.replace(/[?.]$/, '')}: ${x.answer}`);
  const callback = lastTimeOn();
  const beats = showRunningOrder.map((beat) => ({
    ...beat,
    note: [beat.note, beat.at === 0 && callback, beat.kind === 'finale' && partyCallback(a)].filter(Boolean).join(' '),
    fight: beat.kind === 'fight' && a.roadFight ? packFight(a.roadFight) : beat.kind === 'boss' && a.finalFight ? packFight(a.finalFight) : null,
  }));
  loadShow({ title: titleText(a.title), answers, beats });
  location.hash = 'run';
}

function renderAdventure() {
  const a = adventure;
  $('#story-output').innerHTML = `<article class="panel adventure">
    <header class="adventure-header">
      <div>
        <h2 class="adventure-title">${titleHtml(a.title)} ${reroll('title')}</h2>
        <p class="adventure-logline">A level-${a.party.level} adventure set in <strong>${show(a.place)}</strong> (${escapeHtml(terrains[a.terrain])}).</p>
      </div>
      ${decorativeImage('serpent', 'adventure-header__art')}
    </header>

    <div class="story-beats">
      <div class="beat">
        <h4>The hook ${reroll(a.hook ? 'hook' : 'patron')}</h4>
        ${hookHtml(a)}
        ${a.rumour ? `<p class="hint">Overheard at the bar: “${show(a.rumour)}”</p>` : ''}
      </div>
      <div class="beat">
        <h4>The bad guy ${reroll('villain')}</h4>
        <p>Behind it all is ${show(a.villain)}, driven by ${show(a.motive)}. ${reroll('motive')}</p>
      </div>
      <div class="beat">
        <h4>Complication ${reroll('complication')}</h4>
        <p>Along the way, ${show(a.complication)}.</p>
      </div>
      <div class="beat">
        <h4>The twist ${reroll('twist')}</h4>
        <p>Turns out ${show(a.twist)}.</p>
      </div>
      <div class="beat">
        <h4>Reward ${reroll('reward')}</h4>
        <p>${show(a.reward, capitalize)}.</p>
      </div>
    </div>

    <h3>Scene 1: on the road</h3>
    <p>The party crosses ${show(a.place)} and passes ${show(a.sight)}. Then trouble finds them.</p>
    ${renderEncounter(a.roadFight, 'Road encounter')}

    <h3>Scene 2: the showdown</h3>
    <p>The villain's lair. They've been expecting the party, and they've prepared a speech.</p>
    ${renderEncounter(a.finalFight, 'Final encounter')}
  </article>`;
}

export function initStory() {
  $('#story-terrain').innerHTML = terrainOptions();
  $('#new-story').addEventListener('click', newAdventure);
  $('#story-mode').addEventListener('change', () => adventure && render());
  $('#story-output').addEventListener('input', (event) => {
    const prompt = event.target.dataset.answer;
    if (prompt === undefined || !adventure) return;
    adventure.answers[prompt] = event.target.value;
    saveAnswers(adventure.id, titleText(adventure.title), answerList(adventure));
    const callback = $('[data-party-callback]');
    if (callback) callback.textContent = partyCallback(adventure);
  });
  $('#story-output').addEventListener('click', (event) => {
    if (event.target.id === 'send-to-run') sendShowToRun();
    const button = event.target.closest('[data-beat]');
    if (!button || !adventure) return;
    const beat = button.dataset.beat;
    // Rerolling the hook line can also swap back to the patron + goal sentence.
    if (beat === 'patron' || beat === 'hook') {
      adventure.hook = BEATS.hook();
      adventure.patron = BEATS.patron();
    }
    adventure[beat] = BEATS[beat]();
    render();
  });
  newAdventure();
}
