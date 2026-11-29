import { lineHtml, onBookChange, rollOnTable, texts } from './book.js';
import { monstersInFight, renameFighter } from './run.js';
import { playRollSound } from './sound.js';
import { hostRoom } from './live.js';
import { keepScreenOn, onWakeChange, screenStaysOn } from './wake.js';
import { $, escapeHtml, loadScript, randomInt, storage } from './util.js';

// Live voting and crowd rolls. Phones join with the QR code and talk straight to this
// device (see live.js). Without phones the DM still has the applause meter and the
// simulated crowd, which need nothing from anyone.

// Vote presets live in the house book: “Question | option | option”.
const pollPresets = () => texts('show.votes').map((line) => {
  const [question, ...options] = line.split('|').map((part) => part.trim());
  return [question, options.filter(Boolean)];
});

let room = null; // the live room, started the first time the Crowd tab opens
let roomStatus = { online: false };
let liveState = { poll: null, call: null }; // what the DM is currently asking
let cheers = [];
let lastSimulated = null;

/* Shared helpers */

const loadQr = () => loadScript('js/vendor/qrcode.js', () => window.qrcode);

// Where phones go: the audience page next to this app, or one the DM has put online.
function joinPage() {
  const saved = storage.read('join-page', '');
  if (saved) return saved;
  if (/^https?:$/.test(location.protocol)) return new URL('join.html', location.href).href.replace(/[?#].*$/, '');
  return '';
}

async function renderQr() {
  const code = room?.code;
  const page = joinPage();
  $('#room-code').textContent = code ?? '·····';
  if (!page || !code || !roomStatus.online) {
    $('#crowd-join-url').textContent = '';
    $('#crowd-qr').innerHTML = `<p class="hint">${!page ? 'Add the address of your audience page to get a QR code.' : roomStatus.error ? 'No QR code until phones can reach this device.' : 'Starting…'}</p>`;
    return;
  }
  const link = `${page}?room=${code}`;
  $('#crowd-join-url').textContent = link;
  try {
    const qr = (await loadQr())(0, 'M');
    qr.addData(link);
    qr.make();
    $('#crowd-qr').innerHTML = qr.createSvgTag({ cellSize: 6, margin: 2, scalable: true, alt: `QR code for ${link}` });
  } catch {
    $('#crowd-qr').innerHTML = '<p class="hint">Couldn’t draw the QR code. Read out the link instead.</p>';
  }
}

const viewers = () => room?.phones() ?? [];
const answers = () => room?.answers() ?? []; // every phone that answered, connected right now or not

function stats(values) {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  return {
    count: values.length,
    average: (values.reduce((s, v) => s + v, 0) / values.length).toFixed(1),
    best: sorted.at(-1),
    worst: sorted[0],
  };
}

/* DM side */

function broadcast() {
  room?.broadcast(liveState);
}

function currentPollOptions() {
  return [...document.querySelectorAll('[data-poll-option]')].map((input) => input.value.trim()).filter(Boolean);
}

function startVote() {
  const options = currentPollOptions();
  if (options.length < 2) {
    $('#vote-results').innerHTML = '<p class="hint">Give the crowd at least two options.</p>';
    return;
  }
  liveState.poll = { id: `p${Date.now().toString(36)}`, question: $('#poll-question').value.trim() || 'What happens next?', options, open: true };
  cheers = options.map(() => 0);
  broadcast();
  renderVoteResults();
}

function closeVote() {
  if (!liveState.poll) return;
  liveState.poll.open = false;
  broadcast();
  renderVoteResults();
}

function phoneVotes() {
  const poll = liveState.poll;
  const counts = poll ? poll.options.map(() => 0) : [];
  for (const peer of answers()) {
    const vote = peer.vote;
    if (vote?.poll === poll?.id && Number.isInteger(vote.choice) && counts[vote.choice] !== undefined) counts[vote.choice] += 1;
  }
  return counts;
}

function renderVoteResults() {
  const poll = liveState.poll;
  const box = $('#vote-results');
  if (!poll) {
    box.innerHTML = '';
    return;
  }
  const phones = phoneVotes();
  const totals = poll.options.map((_, i) => phones[i] + (cheers[i] ?? 0));
  const top = Math.max(...totals);
  const sum = totals.reduce((s, v) => s + v, 0) || 1;
  box.innerHTML = `<p class="vote-question">${escapeHtml(poll.question)} <small>${poll.open ? 'voting open' : 'closed'}</small></p>
    <ul class="vote-bars">${poll.options.map((option, i) => `<li class="${totals[i] === top && top > 0 ? 'is-winning' : ''}">
      <div class="vote-bars__label"><strong>${escapeHtml(option)}</strong><span>${phones[i]} phone${phones[i] === 1 ? '' : 's'} · ${cheers[i]} cheer${cheers[i] === 1 ? '' : 's'}</span></div>
      <div class="vote-bars__track"><div style="width:${Math.round((totals[i] / sum) * 100)}%"></div></div>
      <button class="button button--small button--secondary" data-cheer="${i}">+ cheer</button>
    </li>`).join('')}</ul>
    <p class="hint">No phones? Point at each option and tap “+ cheer” for how loud the room gets.</p>
    ${renameOffer(top > 0 ? poll.options[totals.indexOf(top)] : null)}`;
}

// “What is the dragon actually made of?” The winning answer can rename a monster in the current fight.
function renameOffer(winner) {
  const monsters = monstersInFight();
  if (!winner || !monsters.length) return '';
  return `<div class="vote-rename">
    <label>Put the winner on the run sheet <select data-rename-target>${monsters.map((m) => `<option value="${m.id}">${escapeHtml(m.name)}</option>`).join('')}</select></label>
    <button class="button button--small" data-rename-winner="${escapeHtml(winner)}">Rename to “${escapeHtml(winner)}”</button>
  </div>`;
}

function startCrowdRoll() {
  const die = Number($('#crowd-die').value);
  liveState.call = { id: `r${Date.now().toString(36)}`, die, open: true };
  broadcast();
  renderCrowdRoll();
}

function stopCrowdRoll() {
  if (!liveState.call) return;
  liveState.call.open = false;
  broadcast();
  renderCrowdRoll();
}

function simulateRoom() {
  const size = Math.min(500, Math.max(1, Number($('#crowd-size').value) || 30));
  const die = Number($('#crowd-die').value);
  lastSimulated = { die, values: Array.from({ length: size }, () => 1 + randomInt(die)) };
  const s = stats(lastSimulated.values);
  playRollSound(die === 20 && s.best === 20 ? 20 : null);
  renderCrowdRoll();
}

function histogram(values, die) {
  if (die > 20) return '';
  const counts = Array.from({ length: die }, (_, i) => values.filter((v) => v === i + 1).length);
  const max = Math.max(...counts, 1);
  return `<div class="histogram" aria-hidden="true">${counts.map((c, i) => `<span style="--h:${Math.round((c / max) * 100)}%" title="${i + 1}: ${c}"><i>${i + 1}</i></span>`).join('')}</div>`;
}

function rollSummary(title, values, die) {
  const s = stats(values);
  if (!s) return `<p class="hint">${escapeHtml(title)}: no rolls yet.</p>`;
  return `<div class="roll-summary">
    <p class="roll-summary__title">${escapeHtml(title)}: ${s.count} roll${s.count === 1 ? '' : 's'} of a d${die}</p>
    <dl>
      <div><dt>Average</dt><dd>${s.average}</dd></div>
      <div><dt>Best</dt><dd class="${s.best === die ? 'is-crit' : ''}">${s.best}</dd></div>
      <div><dt>Worst</dt><dd class="${s.worst === 1 ? 'is-fumble' : ''}">${s.worst}</dd></div>
    </dl>
    ${histogram(values, die)}
  </div>`;
}

function renderCrowdRoll() {
  const call = liveState.call;
  let live = '';
  if (call) {
    const values = answers().map((p) => p.roll).filter((r) => r?.call === call.id && Number.isInteger(r.value) && r.value >= 1 && r.value <= call.die).map((r) => r.value);
    live = rollSummary(`From phones${call.open ? ' (still rolling)' : ''}`, values, call.die);
  }
  const simulated = lastSimulated ? rollSummary('The whole room (simulated)', lastSimulated.values, lastSimulated.die) : '';
  $('#crowd-roll-results').innerHTML = live + simulated;
}

function renderStatus() {
  const status = $('#crowd-status');
  if (!room) {
    status.textContent = 'Starting the room…';
  } else if (roomStatus.error || !roomStatus.online) {
    status.textContent = roomStatus.error ?? 'Waiting for the internet. Phones can join as soon as this device is online.';
  } else {
    const count = viewers().length;
    const awake = screenStaysOn() ? 'The screen stays on while this page is open.' : 'Keep this page open and the screen on.';
    status.textContent = `${count} ${count === 1 ? 'phone' : 'phones'} connected. ${awake}`;
  }
}

function refresh() {
  renderStatus();
  renderVoteResults();
  renderCrowdRoll();
}

async function startRoom() {
  if (room) return;
  try {
    keepScreenOn('room', true); // phones only work while this page is awake
    room = await hostRoom({
      onChange: refresh,
      onStatus: (status) => {
        roomStatus = status;
        renderStatus();
        renderQr();
      },
    });
    renderQr();
  } catch {
    roomStatus = { error: 'Couldn’t start the live room. Check the internet connection.' };
  }
  renderStatus();
}

function initHost() {
  const showPresets = () => {
    $('#poll-presets').innerHTML = pollPresets().map(([q], i) => `<button class="chip-button" data-preset="${i}">${escapeHtml(q)}</button>`).join('');
  };
  showPresets();
  onBookChange(showPresets);
  $('#poll-presets').addEventListener('click', (event) => {
    const button = event.target.closest('[data-preset]');
    if (!button) return;
    const [question, options] = pollPresets()[Number(button.dataset.preset)] ?? ['', []];
    $('#poll-question').value = question;
    document.querySelectorAll('[data-poll-option]').forEach((input, i) => (input.value = options[i] ?? ''));
  });

  $('#start-vote').addEventListener('click', startVote);
  $('#close-vote').addEventListener('click', closeVote);
  $('#vote-results').addEventListener('click', (event) => {
    const rename = event.target.closest('[data-rename-winner]');
    if (rename) {
      renameFighter($('[data-rename-target]').value, rename.dataset.renameWinner);
      rename.textContent = 'Renamed';
      return;
    }
    const button = event.target.closest('[data-cheer]');
    if (!button) return;
    cheers[Number(button.dataset.cheer)] += 1;
    renderVoteResults();
  });

  $('#start-crowd-roll').addEventListener('click', startCrowdRoll);
  $('#stop-crowd-roll').addEventListener('click', stopCrowdRoll);
  $('#simulate-crowd').addEventListener('click', simulateRoom);

  $('#crowd-wild-magic').addEventListener('click', () => {
    const result = rollOnTable('show.wildMagic');
    $('#crowd-wild-result').innerHTML = result ? `<strong>Wild magic ${result.value}:</strong> ${lineHtml(result)}` : 'The wild magic table is empty.';
  });

  $('#export-cards').addEventListener('click', async ({ currentTarget: button }) => {
    button.disabled = true;
    $('#cards-status').textContent = 'Building the cards…';
    const { exportCardsPdf } = await import('./cards-pdf.js');
    $('#cards-status').textContent = await exportCardsPdf();
    button.disabled = false;
  });

  const page = $('#join-page');
  page.value = storage.read('join-page', '');
  page.placeholder = joinPage() || 'https://your-site.netlify.app/join.html';
  page.addEventListener('change', () => {
    storage.write('join-page', page.value.trim());
    renderQr();
  });
  $('#new-room-code').addEventListener('click', () => room?.newCode());
}

/* Wiring */

export function initCrowd() {
  onWakeChange(renderStatus);
  initHost();
  renderStatus();
}

export function showCrowdTab() {
  startRoom();
  renderQr();
  renderStatus();
}
