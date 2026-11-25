import { $$, storage } from './util.js';

// All sounds are synthesised, so nothing extra downloads and they work offline.
let context = null;
let muted = storage.read('muted', false);

function audio() {
  const AudioContext = window.AudioContext ?? window.webkitAudioContext;
  if (!AudioContext) return null;
  context ??= new AudioContext();
  if (context.state === 'suspended') context.resume();
  return context;
}

function noiseBuffer(ctx, seconds) {
  const buffer = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * seconds), ctx.sampleRate);
  const samples = buffer.getChannelData(0);
  for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
  return buffer;
}

// A handful of short filtered clicks: dice bouncing on a table.
function clatter(ctx, start) {
  const hits = 5 + Math.floor(Math.random() * 3);
  let t = start;
  for (let i = 0; i < hits; i++) {
    const source = ctx.createBufferSource();
    source.buffer = noiseBuffer(ctx, 0.05);
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 1800 + Math.random() * 2200;
    filter.Q.value = 3;
    const gain = ctx.createGain();
    const level = 0.5 * (1 - i / (hits + 1));
    gain.gain.setValueAtTime(level, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.045);
    source.connect(filter).connect(gain).connect(ctx.destination);
    source.start(t);
    t += 0.035 + Math.random() * 0.07;
  }
  return t;
}

// A brassy note: sawtooth through a low-pass filter that opens like a mute coming off.
function brass(ctx, { freq, start, duration, level = 0.18, wah = false, vibrato = false }) {
  const osc = ctx.createOscillator();
  osc.type = 'sawtooth';
  osc.frequency.setValueAtTime(freq, start);
  if (vibrato) {
    const lfo = ctx.createOscillator();
    const depth = ctx.createGain();
    lfo.frequency.value = 5.5;
    depth.gain.value = freq * 0.03;
    lfo.connect(depth).connect(osc.frequency);
    lfo.start(start + 0.2);
    lfo.stop(start + duration);
    osc.frequency.linearRampToValueAtTime(freq * 0.94, start + duration);
  }
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.Q.value = 6;
  filter.frequency.setValueAtTime(wah ? 300 : 900, start);
  filter.frequency.linearRampToValueAtTime(wah ? 1400 : 2600, start + Math.min(0.15, duration / 2));
  if (wah) filter.frequency.linearRampToValueAtTime(400, start + duration);

  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.exponentialRampToValueAtTime(level, start + 0.04);
  gain.gain.setValueAtTime(level, start + duration * 0.7);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
  osc.connect(filter).connect(gain).connect(ctx.destination);
  osc.start(start);
  osc.stop(start + duration + 0.05);
}

// Wah, wah, wah, waaah.
function sadTrombone(ctx, start) {
  const notes = [[196.0, 0.38], [185.0, 0.38], [174.6, 0.38], [164.8, 1.3]];
  let t = start;
  notes.forEach(([freq, duration], i) => {
    brass(ctx, { freq, start: t, duration, wah: true, vibrato: i === notes.length - 1 });
    t += duration + 0.04;
  });
}

// Da-da-da-daaa, finishing on a major chord.
function fanfare(ctx, start) {
  const notes = [[392.0, 0.14], [392.0, 0.14], [392.0, 0.14], [523.3, 0.7]];
  let t = start;
  for (const [freq, duration] of notes) {
    brass(ctx, { freq, start: t, duration, level: 0.14 });
    t += duration + 0.03;
  }
  for (const freq of [523.3, 659.3, 784.0]) brass(ctx, { freq, start: t, duration: 1.1, level: 0.09 });
}

export function playRollSound(natural = null) {
  if (muted) return;
  try {
    const ctx = audio();
    if (!ctx) return;
    const end = clatter(ctx, ctx.currentTime + 0.01);
    if (natural === 1) sadTrombone(ctx, end + 0.1);
    if (natural === 20) fanfare(ctx, end + 0.1);
  } catch {
    /* sound is a nice-to-have */
  }
}

function renderToggles() {
  for (const button of $$('.sound-toggle')) {
    button.setAttribute('aria-pressed', String(!muted));
    button.title = muted ? 'Sound is off' : 'Sound is on';
    button.querySelector('span').textContent = muted ? 'Sound off' : 'Sound on';
  }
}

export function initSound() {
  document.addEventListener('click', (event) => {
    if (!event.target.closest('.sound-toggle')) return;
    muted = !muted;
    storage.write('muted', muted);
    renderToggles();
    if (!muted) playRollSound();
  });
  renderToggles();
}
