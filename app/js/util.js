import { countEvent } from './analytics.js';

export const $ = (selector, root = document) => root.querySelector(selector);

// The offline single-file build embeds images and data in window.__OFFLINE__.
export const assetUrl = (path) => window.__OFFLINE__?.assets?.[path] ?? path;

// Binary to base64, in chunks (big files overflow a single String.fromCharCode call).
export function bufferToBase64(buffer) {
  const bytes = new Uint8Array(buffer);
  let text = '';
  for (let i = 0; i < bytes.length; i += 0x8000) text += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(text);
}

// Hand the viewer a file (PDFs, exports).
/** Saves a file. `kind` names it for the download counts (never the file name, which can hold a hero's name). */
export function downloadFile(name, blob, kind = null) {
  if (kind) countEvent(`download-${kind}`, `Download: ${kind}`);
  const url = URL.createObjectURL(blob);
  const link = Object.assign(document.createElement('a'), { href: url, download: name });
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

// Big third-party libraries load on first use. The offline build has them inline already.
const scripts = new Map();
export function loadScript(src, ready) {
  if (ready()) return Promise.resolve(ready());
  if (!scripts.has(src)) {
    scripts.set(src, new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = src;
      script.onload = () => resolve(ready());
      script.onerror = () => {
        scripts.delete(src);
        reject(new Error(`Could not load ${src}`));
      };
      document.head.append(script);
    }));
  }
  return scripts.get(src);
}
export const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];

const HTML_ESCAPES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const escapeHtml = (value) => String(value ?? '').replace(/[&<>"']/g, (ch) => HTML_ESCAPES[ch]);

export const randomInt = (max) => Math.floor(Math.random() * max);
export const pick = (list) => list[randomInt(list.length)];

export function shuffle(list) {
  const copy = [...list];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export const clamp = (value, min, max) => Math.min(max, Math.max(min, Math.round(value)));
export const signed = (n) => (n >= 0 ? `+${n}` : String(n));
export const ordinal = (n) => n + ({ 1: 'st', 2: 'nd', 3: 'rd' }[n] ?? 'th');
export const capitalize = (text) => text.charAt(0).toUpperCase() + text.slice(1);
export const sum = (list, value = (x) => x) => list.reduce((total, item) => total + value(item), 0);

export const ABILITIES = ['str', 'dex', 'con', 'int', 'wis', 'cha'];
export const ABILITY_NAMES = {
  str: 'Strength', dex: 'Dexterity', con: 'Constitution', int: 'Intelligence', wis: 'Wisdom', cha: 'Charisma',
};
export const abilityModifier = (score) => Math.floor((score - 10) / 2);

const FRACTIONAL_CR = { 0.125: '1/8', 0.25: '1/4', 0.5: '1/2' };
export const formatCR = (cr) => FRACTIONAL_CR[cr] ?? String(cr);
export function parseCR(text) {
  const [top, bottom] = String(text).split('/');
  return bottom ? top / bottom : Number(top);
}

// localStorage can be missing or throw (private mode, sandboxed frames); the app works without it.
export const storage = {
  read(key, fallback) {
    try {
      const raw = localStorage.getItem(`cid:${key}`);
      return raw ? JSON.parse(raw) : fallback;
    } catch {
      return fallback;
    }
  },
  write(key, value) {
    try {
      localStorage.setItem(`cid:${key}`, JSON.stringify(value));
    } catch {
      /* not persisted */
    }
  },
};

// Class resources come from the SRD as e.g. { rage_count: 3, wild_shape_max_cr: 0.5, wild_shape_swim: true }.
const RESOURCE_LABELS = {
  wild_shape_max_cr: 'Wild Shape max CR',
  wild_shape_swim: 'Wild Shape can swim',
  wild_shape_fly: 'Wild Shape can fly',
};

export function describeResource(key, value) {
  const label = RESOURCE_LABELS[key] ?? capitalize(key.replace(/_/g, ' '));
  if (value === true) return { label, value: '' };
  return { label, value: key.endsWith('_cr') ? formatCR(value) : String(value) };
}
