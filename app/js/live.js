// Phones talk straight to the DM's browser over WebRTC (PeerJS). The free PeerJS broker
// only introduces them; votes and rolls never pass through a server we run.
// No accounts: anyone with the room code can join.
import { loadScript, storage } from './util.js';

const PREFIX = 'comedians-in-a-dungeon-';
const CODE_LETTERS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; // no 0/O or 1/I/L to misread
const DICE = [4, 6, 8, 10, 12, 20, 100];
const HEARTBEAT = 5000; // phones say hello this often…
const QUIET_AFTER = 16000; // …and count as away after this long without one

const loadPeer = () => loadScript('js/vendor/peerjs.min.js', () => window.peerjs?.Peer);
// The public PeerJS broker by default; set window.CID_PEER_SERVER to use your own.
const brokerOptions = () => window.CID_PEER_SERVER ?? {};

export function newRoomCode() {
  const bytes = crypto.getRandomValues(new Uint8Array(5));
  return [...bytes].map((b) => CODE_LETTERS[b % CODE_LETTERS.length]).join('');
}

export const cleanCode = (text) => String(text ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8);

// Messages come from other people's phones, so only well-formed ones get through.
export function readState(data) {
  const poll = data?.poll && Array.isArray(data.poll.options)
    ? { id: String(data.poll.id), question: String(data.poll.question ?? '').slice(0, 200), options: data.poll.options.slice(0, 6).map((o) => String(o).slice(0, 80)), open: Boolean(data.poll.open) }
    : null;
  const call = data?.call && DICE.includes(data.call.die)
    ? { id: String(data.call.id), die: data.call.die, open: Boolean(data.call.open) }
    : null;
  return { poll, call };
}

function readAnswer(data) {
  if (data?.type === 'vote' && Number.isInteger(data.choice) && data.choice >= 0 && data.choice < 6) {
    return { vote: { poll: String(data.poll), choice: data.choice } };
  }
  if (data?.type === 'roll' && Number.isInteger(data.value) && data.value >= 1 && data.value <= 100) {
    return { roll: { call: String(data.call), value: data.value } };
  }
  return null;
}

/* DM side: one room per device, same code every show unless it's taken. */
export async function hostRoom({ onChange, onStatus }) {
  const Peer = await loadPeer();
  // One entry per phone (its device id), kept for the whole show. A phone can have several
  // connections at once (a reconnect overlapping the old one, a second tab); its vote counts once.
  const phones = new Map(); // device → { conns: Set, seen, vote, roll }
  let state = { poll: null, call: null };
  let code = storage.read('room-code') || newRoomCode();
  let peer = null;

  const send = (conn) => conn.open && conn.send({ type: 'state', ...state });
  const deviceOf = (conn) => {
    const device = conn.metadata?.device;
    return typeof device === 'string' && /^[\w-]{6,40}$/.test(device) ? device : conn.peer;
  };

  // Any sign of life brings a phone back, even one we'd stopped counting.
  function heardFrom(conn) {
    const device = deviceOf(conn);
    const phone = phones.get(device) ?? { conns: new Set() };
    phone.conns.add(conn);
    phone.seen = Date.now();
    phones.set(device, phone);
    return phone;
  }

  function open() {
    const current = new Peer(PREFIX + code, brokerOptions());
    peer = current;
    const stale = () => current !== peer; // events from a room we've since replaced

    current.on('open', () => {
      if (stale()) return;
      storage.write('room-code', code);
      onStatus({ code, online: true });
    });
    current.on('connection', (conn) => {
      conn.on('open', () => {
        if (stale()) return conn.close();
        heardFrom(conn);
        send(conn);
        onChange();
      });
      conn.on('data', (data) => {
        if (stale()) return;
        const answer = readAnswer(data);
        Object.assign(heardFrom(conn), answer);
        onChange();
      });
      conn.on('close', () => {
        // Only this connection is gone; a newer one from the same phone may already be open.
        phones.get(deviceOf(conn))?.conns.delete(conn);
        if (!stale()) onChange();
      });
    });
    current.on('disconnected', () => {
      if (stale() || current.destroyed) return;
      onStatus({ code, online: false });
      setTimeout(() => !stale() && !current.destroyed && current.reconnect(), 2000);
    });
    current.on('error', (error) => {
      if (stale()) return;
      if (error.type === 'unavailable-id') {
        // Another tab or device already hosts this code: take a fresh one.
        current.destroy();
        code = newRoomCode();
        open();
      } else if (['network', 'server-error', 'socket-error', 'socket-closed', 'browser-incompatible'].includes(error.type)) {
        onStatus({ code, online: false, error: 'Can’t reach the PeerJS service, so phones can’t join from here. Check the internet connection.' });
      }
    });
  }
  open();

  // Phones that have gone quiet stop counting as connected, but keep their votes.
  setInterval(onChange, HEARTBEAT);
  const live = (phone) => Date.now() - phone.seen < QUIET_AFTER && [...phone.conns].some((c) => c.open);

  return {
    get code() { return code; },
    phones: () => [...phones.values()].filter(live),
    answers: () => [...phones.values()],
    broadcast(next) {
      state = next;
      for (const phone of phones.values()) phone.conns.forEach(send);
    },
    newCode() {
      const old = peer;
      phones.clear();
      code = newRoomCode();
      open(); // replaces `peer` first, so the old room's closing events are ignored
      old.destroy();
      onChange();
    },
  };
}

/* Audience side */
export async function joinRoom(code, { onState, onStatus }) {
  const Peer = await loadPeer();
  const peer = new Peer(brokerOptions());
  let conn = null;
  // The same id in every tab of this browser, so a phone's vote counts once.
  const device = storage.read('device') ?? `d${newRoomCode()}${newRoomCode()}`;
  storage.write('device', device);
  let last = []; // this phone's answers, re-sent after a reconnect

  let waiting = null;
  function connect() {
    conn = peer.connect(PREFIX + code, { reliable: true, metadata: { device } });
    // The broker doesn't always say when a room doesn't exist, so give up waiting after a bit.
    clearTimeout(waiting);
    waiting = setTimeout(() => !conn.open && onStatus('no-room'), 6000);
    conn.on('open', () => {
      clearTimeout(waiting);
      onStatus('connected');
      last.forEach((message) => conn.send(message));
    });
    conn.on('data', (data) => data?.type === 'state' && onState(readState(data)));
    conn.on('close', retry);
    conn.on('error', retry);
  }

  let retrying = null;
  function retry() {
    onStatus('reconnecting');
    clearTimeout(retrying);
    retrying = setTimeout(() => (peer.disconnected ? peer.reconnect() : connect()), 3000);
  }

  peer.on('open', connect);
  setInterval(() => conn?.open && conn.send({ type: 'hello' }), HEARTBEAT);
  // Coming back from a locked screen: say hello and re-send answers straight away.
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'visible') return;
    if (conn?.open) last.forEach((message) => conn.send(message));
    else retry();
  });
  peer.on('disconnected', retry);
  peer.on('error', (error) => {
    onStatus(error.type === 'peer-unavailable' ? 'no-room' : 'reconnecting');
    retry();
  });

  return {
    send(message) {
      last = [...last.filter((m) => m.type !== message.type), message];
      if (conn?.open) conn.send(message);
    },
  };
}
