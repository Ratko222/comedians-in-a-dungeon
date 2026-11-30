// The audience page. Phones open join.html?room=CODE from the DM's QR code.
import { countVisit } from './analytics.js';
import { cleanCode, joinRoom } from './live.js';
import { playRollSound } from './sound.js';
import { escapeHtml } from './util.js';

const $ = (selector) => document.querySelector(selector);
const art = (id) => `<img class="join-art" src="assets/characters/${id}.webp" alt="">`;
const rollDie = (sides) => 1 + (crypto.getRandomValues(new Uint32Array(1))[0] % sides);

let room = null;
let state = { poll: null, call: null };
let myVote = null;
let myRoll = null;
let status = 'connecting';

const STATUS_TEXT = {
  connecting: 'Connecting to the show…',
  connected: 'You’re in',
  reconnecting: 'Reconnecting…',
  'no-room': 'Can’t find that room yet. Check the code, and that the DM’s page is open.',
};

function render() {
  const line = $('#join-status');
  line.textContent = STATUS_TEXT[status];
  line.classList.toggle('is-live', status === 'connected');

  const { poll, call } = state;
  let html = '';
  if (call?.open) {
    const mine = myRoll?.call === call.id ? myRoll.value : null;
    html += `<section class="join-card">
      <h2>Everyone roll a d${call.die}!</h2>
      ${mine === null
        ? `<button class="join-button" data-roll>Roll the d${call.die}</button>`
        : `${mine === call.die ? art('jester_bard') : mine === 1 ? art('wizard') : ''}
           <p class="join-result${mine === call.die ? ' is-crit' : ''}">${mine}</p><p>Sent to the DM.</p>`}
    </section>`;
  }
  if (poll) {
    const chosen = myVote?.poll === poll.id ? myVote.choice : null;
    html += `<section class="join-card">
      <h2>${escapeHtml(poll.question)}</h2>
      <div class="join-options">${poll.options.map((option, i) => `<button class="join-option" data-vote="${i}" aria-pressed="${chosen === i}"${poll.open ? '' : ' disabled'}>${escapeHtml(option)}</button>`).join('')}</div>
      <p>${poll.open ? (chosen === null ? 'Tap your answer.' : 'Vote sent. You can change it until voting closes.') : 'Voting has closed.'}</p>
    </section>`;
  }
  if (!html && status === 'connected') {
    html = `<section class="join-card">${art('mushroom_folk')}<h2>Waiting for the DM…</h2>
      <p>Votes and dice rolls pop up here during the show. Keep this page open.</p></section>`;
  }
  $('#join-cards').innerHTML = html;
}

$('#join-cards').addEventListener('click', (event) => {
  if (event.target.closest('[data-roll]') && state.call?.open) {
    const value = rollDie(state.call.die);
    myRoll = { call: state.call.id, value };
    playRollSound(state.call.die === 20 ? value : null);
    room?.send({ type: 'roll', call: state.call.id, value });
  }
  const option = event.target.closest('[data-vote]');
  if (option && state.poll?.open) {
    myVote = { poll: state.poll.id, choice: Number(option.dataset.vote) };
    room?.send({ type: 'vote', ...myVote });
  }
  render();
});

async function join(code) {
  history.replaceState(null, '', `?room=${code}`);
  $('#join-code').hidden = true;
  status = 'connecting';
  render();
  try {
    room = await joinRoom(code, {
      onState: (next) => { state = next; render(); },
      onStatus: (next) => { status = next; render(); },
    });
  } catch {
    status = 'reconnecting';
    render();
  }
}

const code = cleanCode(new URLSearchParams(location.search).get('room'));
countVisit('/join');
if (code) {
  join(code);
} else {
  $('#join-status').textContent = '';
  $('#join-code').hidden = false;
  $('#join-code').addEventListener('submit', (event) => {
    event.preventDefault();
    const typed = cleanCode($('#room-input').value);
    if (typed) join(typed);
  });
}
