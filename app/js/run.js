import { draw, lineHtml, lines, onBookChange, rollOnTable, texts } from './book.js';
import { data, entryLink } from './data.js';
import { roll, rollAndShow } from './dice.js';
import { findEncounter } from './encounters.js';
import { party } from './party.js';
import { makeRidiculous } from './ridiculous.js';
import { playRollSound } from './sound.js';
import { $, escapeHtml, signed, storage } from './util.js';

// The DM's live state for a show: scenes, the current fight and the crowd's once-per-show calls.
const blank = () => ({ round: 1, active: 0, fighters: [], log: [], show: null, crowd20: false, crowd1: false, players: null });
let run = { ...blank(), ...storage.read('run', {}) };
const save = () => storage.write('run', run);

const DEFAULT_PLAYERS = [
  { name: 'Player 1', ac: 13, hp: 20, dexMod: 1 },
  { name: 'Player 2', ac: 14, hp: 24, dexMod: 2 },
  { name: 'Player 3', ac: 12, hp: 18, dexMod: 0 },
];

let uid = Date.now();
const newId = () => `f${(uid++).toString(36)}`;
const monsterById = (id) => data.rules.monsters.find((m) => m.id === id);
const fighter = (id) => run.fighters.find((f) => f.id === id);
const alive = (f) => f.hp > 0;
const rollD20 = (bonus) => roll(`1d20${signed(bonus)}`);

/* Setting up a fight */

function heroFighters() {
  if (party.length) {
    return party.map((hero) => ({
      side: 'hero', name: hero.name || hero.className, ac: hero.armorClass, hp: hero.hitPoints, maxHp: hero.hitPoints, dexMod: hero.overrides?.initiative ?? hero.mods.dex,
    }));
  }
  return (run.players ?? DEFAULT_PLAYERS).map((p) => ({ side: 'hero', name: p.name, ac: p.ac, hp: p.hp, maxHp: p.hp, dexMod: p.dexMod ?? 0 }));
}

function monsterFighters(encounter) {
  const list = [];
  for (const group of encounter.groups) {
    const m = group.monster;
    const display = group.display;
    for (let i = 0; i < group.count; i++) {
      const label = display?.name ?? m.name;
      list.push({
        side: 'monster', monsterId: m.id, realName: m.name,
        name: group.count > 1 ? `${label} ${i + 1}` : label,
        attackNames: display?.attacks ?? null,
        ac: m.ac, hp: m.hp, maxHp: m.hp, dexMod: m.dexMod,
      });
    }
  }
  return list;
}

export function startFight(encounter) {
  const fighters = [...heroFighters(), ...monsterFighters(encounter)].map((f) => ({
    id: newId(), conditions: [], ...f, init: rollD20(f.dexMod).total,
  }));
  fighters.sort((a, b) => b.init - a.init || b.dexMod - a.dexMod);
  Object.assign(run, { round: 1, active: 0, fighters, log: [{ text: `Initiative rolled. ${fighters[0].name} goes first.` }] });
  save();
  render();
}

/* Turns, damage, attacks */

function nextTurn(step = 1) {
  const count = run.fighters.length;
  if (!count) return;
  for (let tries = 0; tries < count; tries++) {
    let next = run.active + step;
    if (next >= count) { next = 0; run.round += 1; }
    if (next < 0) { next = count - 1; run.round = Math.max(1, run.round - 1); }
    run.active = next;
    if (alive(run.fighters[next]) || run.fighters[next].side === 'hero') break;
  }
  save();
  render();
}

function changeHp(id, amount) {
  const f = fighter(id);
  if (!f) return;
  f.hp = Math.max(0, Math.min(f.maxHp, f.hp + amount));
  save();
  render();
}

const critDice = (expression) => expression.replace(/(\d*)d(\d+)/g, (_, n, sides) => `${Number(n || 1) * 2}d${sides}`);

function rollDamage(parts, crit) {
  let total = 0;
  const pieces = [];
  for (const [dice, type] of parts) {
    const result = roll(crit ? critDice(dice) : dice);
    total += Math.max(0, result.total);
    pieces.push(`${result.total} ${type}`);
  }
  return { total, text: pieces.join(' + ') };
}

const attackLabel = (attacker, action) => attacker.attackNames?.[action.name] ?? action.name;

function attackOnce(attacker, action, target) {
  const name = attackLabel(attacker, action);
  if (action.save) {
    const damage = action.damage ? rollDamage(action.damage, false) : null;
    const half = damage && action.save.half ? Math.floor(damage.total / 2) : 0;
    return {
      text: `${attacker.name} uses ${name}: DC ${action.save.dc} ${action.save.ability} save${damage ? `, ${damage.text}${action.save.half ? ` (half ${half})` : ''}` : ''}.`,
      targetId: target?.id, damage: damage?.total ?? 0, half, natural: null,
    };
  }
  const attack = rollD20(action.toHit);
  const hits = attack.natural === 20 || (attack.natural !== 1 && attack.total >= (target?.ac ?? 0));
  if (!hits) {
    return { text: `${attacker.name}’s ${name} misses ${target?.name ?? 'the target'} (${attack.total}${target ? ` vs AC ${target.ac}` : ''}).`, natural: attack.natural };
  }
  const damage = action.damage ? rollDamage(action.damage, attack.natural === 20) : null;
  const crit = attack.natural === 20 ? 'CRITS' : 'hits';
  const effect = damage ? ` for ${damage.text}` : '. Check the monster’s entry for what it does';
  return {
    text: `${attacker.name}’s ${name} ${crit} ${target?.name ?? 'the target'} (${attack.total}${target ? ` vs AC ${target.ac}` : ''})${effect}.`,
    targetId: target?.id, damage: damage?.total ?? 0, natural: attack.natural,
  };
}

function monsterAttack(attackerId, actionName, targetId) {
  const attacker = fighter(attackerId);
  const monster = monsterById(attacker?.monsterId);
  if (!monster) return;
  const target = fighter(targetId);
  if (!target || !alive(target)) return; // nobody left to hit
  const plan = actionName === '__multi'
    ? monster.multiattack.flatMap(({ name, count }) => Array(count).fill(monster.actions.find((a) => a.name === name)).filter(Boolean))
    : [monster.actions.find((a) => a.name === actionName)].filter(Boolean);
  if (!plan.length) return;

  const results = plan.map((action) => attackOnce(attacker, action, target));
  // Some multiattacks include an effect rather than an attack (a roper's Reel); name it so it isn't forgotten.
  if (actionName === '__multi') {
    const effects = monster.multiattack.filter(({ name }) => !monster.actions.some((a) => a.name === name)).map(({ name }) => name);
    if (effects.length) results.push({ text: `${attacker.name} also uses ${effects.join(' and ')}: check the monster’s entry for what it does.`, natural: null });
  }
  const natural = results.find((r) => r.natural === 20) ? 20 : results.every((r) => r.natural === 1) ? 1 : null;
  playRollSound(natural);
  run.log.unshift(...results.reverse().map((r) => ({ ...r, applied: false })));
  run.log = run.log.slice(0, 30);
  save();
  render();
}

// Keep the turn with whoever has it. Removing the person whose turn it is passes it to the next in line.
function removeFighter(id) {
  const index = run.fighters.findIndex((f) => f.id === id);
  if (index < 0) return;
  run.fighters.splice(index, 1);
  if (index < run.active) run.active -= 1;
  if (run.active >= run.fighters.length) run.active = 0;
  save();
  render();
}

function applyLog(index, half = false) {
  const entry = run.log[index];
  const target = fighter(entry?.targetId);
  if (!entry || !target || entry.applied) return;
  entry.applied = true;
  changeHp(target.id, -(half ? entry.half : entry.damage));
}

/* Quick tools */

// Verdicts for Ask the dice; the lines read out for each live in the house book.
const ORACLE = [
  { max: 1, verdict: 'Disaster' }, { max: 5, verdict: 'No, and…' }, { max: 9, verdict: 'No, but…' },
  { max: 14, verdict: 'Yes, but…' }, { max: 19, verdict: 'Yes' }, { max: 20, verdict: 'Yes, and…!' },
];

function showBanner(title, line, tone = '', lineMarkup = null) {
  const banner = $('#run-banner');
  banner.className = `run-banner ${tone}`;
  banner.innerHTML = `<strong>${escapeHtml(title)}</strong><span>${lineMarkup ?? escapeHtml(line)}</span>`;
}

function askTheDice() {
  const result = roll('1d20');
  playRollSound(result.natural);
  const band = ORACLE.findIndex((b) => result.total <= b.max);
  const line = draw(`show.oracle${band}`);
  showBanner(`${result.total}: ${ORACLE[band].verdict}`, line?.text ?? '', result.total >= 15 ? 'is-good' : result.total <= 5 ? 'is-bad' : '', line && lineHtml(line));
}

function rollWildMagic() {
  const result = rollOnTable('show.wildMagic');
  if (!result) return showBanner('Wild magic', 'The wild magic table is empty. Add lines in Settings.');
  playRollSound(null);
  showBanner(`Wild magic: ${result.value} of ${result.size}`, result.text, 'is-wild', lineHtml(result));
}

// “Roll for it”: a d20 decides an absurd fact, the line says how to read the number.
function renderRollForIt() {
  const box = $('#roll-for-it');
  const list = texts('show.rollForIt');
  box.innerHTML = list.length
    ? `<span class="roll-for-it__label">Roll for it:</span>${list.map((text) => `<button class="chip-button" data-roll-for="${escapeHtml(text)}">${escapeHtml(text.split(':')[0])}</button>`).join('')}`
    : '';
}

function rollForIt(text) {
  const result = roll('1d20');
  playRollSound(result.natural);
  showBanner(`d20: ${result.total}`, text, result.natural === 20 ? 'is-good' : result.natural === 1 ? 'is-bad' : '', lineHtml({ key: 'show.rollForIt', text }));
}

// The DM's own lines and the running gags, one tap away.
function renderLines() {
  const box = $('#run-lines');
  const mine = lines('show.dmLines');
  const gags = lines('local.gags');
  box.hidden = !mine.length && !gags.length;
  const list = (key, items) => items.map((l) => `<li>${lineHtml({ key, text: l.text })}${l.by ? ` <small>${escapeHtml(l.by)}</small>` : ''}</li>`).join('');
  box.innerHTML = `<summary>Your lines and running gags</summary>
    ${mine.length ? `<h4>DM’s lines</h4><ul>${list('show.dmLines', mine)}</ul>` : ''}
    ${gags.length ? `<h4>Running gags</h4><ul>${list('local.gags', gags)}</ul>` : ''}`;
}

/* Show plan */

// A fight saved with the show plan, so it survives a reload.
export const packFight = (encounter) => ({
  groups: encounter.groups.map((g) => ({ monsterId: g.monster.id, count: g.count, display: g.display ?? null })),
});

const unpackFight = (fight) => ({
  groups: fight.groups.map((g) => ({ monster: monsterById(g.monsterId), count: g.count, display: g.display })).filter((g) => g.monster),
});

export function loadShow(plan) {
  run.show = { ...plan, startedAt: null, done: [] };
  save();
  render();
}

const clock = (ms) => {
  const seconds = Math.max(0, Math.floor(ms / 1000));
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
};

function renderShow() {
  const show = run.show;
  if (!show) {
    return `<section class="run-section"><h3>Tonight’s show</h3>
      <p class="hint">Plan a show in the Story tab (choose “One-hour bar show”) and send it here. Or build any encounter and press “Run this fight”.</p></section>`;
  }
  const elapsed = show.startedAt ? Date.now() - show.startedAt : 0;
  const minute = elapsed / 60000;
  const beats = show.beats.map((beat, i) => {
    const current = show.startedAt && minute >= beat.at && minute < beat.at + beat.minutes;
    const done = show.done.includes(i);
    return `<li class="beat-row${current ? ' is-now' : ''}${done ? ' is-done' : ''}">
      <label><input type="checkbox" data-beat-done="${i}"${done ? ' checked' : ''}> <span class="beat-row__time">${beat.at}′</span> <strong>${escapeHtml(beat.title)}</strong></label>
      <p>${escapeHtml(beat.note)}</p>
      ${beat.fight ? `<button class="button button--small" data-show-fight="${i}">Start this fight</button>` : ''}
    </li>`;
  }).join('');
  return `<section class="run-section">
    <div class="run-section__head">
      <h3>${escapeHtml(show.title)}</h3>
      <span class="show-clock" id="show-clock">${clock(elapsed)}</span>
      <button class="button button--small" id="show-timer">${show.startedAt ? 'Restart clock' : 'Start the show'}</button>
    </div>
    ${show.answers?.length ? `<p class="hint">${show.answers.map(escapeHtml).join(' · ')}</p>` : ''}
    <ol class="beat-list">${beats}</ol>
  </section>`;
}

/* Fight rendering */

const conditionList = () => data.entries.filter((e) => e.category === 'conditions');

function fighterRow(f, index) {
  const monster = f.side === 'monster' ? monsterById(f.monsterId) : null;
  const percent = Math.round((f.hp / f.maxHp) * 100);
  const targets = run.fighters.filter((t) => t.side !== f.side && alive(t));
  const defaultTarget = targets[0]?.id ?? '';
  const conditionOptions = conditionList().filter((c) => !f.conditions.includes(c.id))
    .map((c) => `<option value="${c.id}">${escapeHtml(c.name)}</option>`).join('');
  const conditions = f.conditions.map((id) => {
    const entry = data.byKey.get(`conditions--${id}`);
    return `<span class="condition">${entryLink('conditions', id, entry?.name ?? id)}<button data-uncondition="${f.id}" data-condition="${id}" aria-label="Remove ${escapeHtml(entry?.name ?? id)}">×</button></span>`;
  }).join('');

  let attacks = '';
  if (monster?.actions?.length && alive(f) && !targets.length) {
    attacks = `<div class="fighter__attacks"><p class="hint">No one left standing to attack.</p></div>`;
  } else if (monster?.actions?.length && alive(f)) {
    const buttons = monster.actions.map((a) => {
      const label = attackLabel(f, a);
      const detail = a.save ? `DC ${a.save.dc}` : signed(a.toHit);
      return `<button class="attack-button" data-attack="${f.id}" data-action="${escapeHtml(a.name)}">${escapeHtml(label)} <small>${detail}${a.recharge ? ` · ${a.recharge}–6` : ''}</small></button>`;
    }).join('');
    const multi = monster.multiattack ? `<button class="attack-button attack-button--multi" data-attack="${f.id}" data-action="__multi">All attacks</button>` : '';
    attacks = `<div class="fighter__attacks">
      <label class="target-select">Target <select data-target-for="${f.id}">${targets.map((t) => `<option value="${t.id}"${t.id === (f.targetId ?? defaultTarget) ? ' selected' : ''}>${escapeHtml(t.name)}</option>`).join('')}</select></label>
      ${multi}${buttons}
      <button class="text-button" data-silly="${f.id}">${f.attackNames ? 'Make it normal' : 'Make it ridiculous'}</button>
    </div>`;
  }

  return `<li class="fighter fighter--${f.side}${index === run.active ? ' is-active' : ''}${alive(f) ? '' : ' is-down'}">
    <input class="fighter__init" type="number" value="${f.init}" data-init="${f.id}" aria-label="Initiative for ${escapeHtml(f.name)}">
    <div class="fighter__main">
      <div class="fighter__top">
        <span class="fighter__name" data-rename="${f.id}" role="button" tabindex="0" title="Rename">${escapeHtml(f.name)}</span>
        <span class="fighter__ac">AC ${f.ac}</span>
        ${f.realName && f.realName !== f.name.replace(/ \d+$/, '') ? `<small class="fighter__real">${entryLink('monsters', f.monsterId, f.realName)}</small>` : ''}
        <button class="close-button fighter__remove" data-remove-fighter="${f.id}" aria-label="Remove ${escapeHtml(f.name)}">×</button>
      </div>
      <div class="hp" aria-label="${f.hp} of ${f.maxHp} hit points">
        <div class="hp__bar" style="width:${percent}%"></div>
        <span class="hp__text">${alive(f) ? `${f.hp} / ${f.maxHp} HP` : f.side === 'hero' ? 'Down! Death saves' : 'Defeated'}</span>
      </div>
      <div class="hp-buttons">
        <button data-hp="${f.id}" data-amount="-5">−5</button>
        <button data-hp="${f.id}" data-amount="-1">−1</button>
        <input type="number" inputmode="numeric" placeholder="dmg" data-hp-input="${f.id}" aria-label="Damage to ${escapeHtml(f.name)}">
        <button data-hp="${f.id}" data-amount="1">+1</button>
        <button data-hp="${f.id}" data-amount="5">+5</button>
      </div>
      <div class="conditions">${conditions}
        <select data-condition-for="${f.id}" aria-label="Add a condition to ${escapeHtml(f.name)}"><option value="">+ condition</option>${conditionOptions}</select>
      </div>
      ${attacks}
    </div>
  </li>`;
}

function renderLog() {
  if (!run.log.length) return '';
  const items = run.log.slice(0, 8).map((entry, i) => {
    const target = fighter(entry.targetId);
    const canApply = target && entry.damage > 0 && !entry.applied;
    return `<li class="${entry.natural === 20 ? 'is-crit' : ''}">${escapeHtml(entry.text)}
      ${canApply ? `<button class="button button--small" data-apply="${i}">Apply ${entry.damage}</button>` : ''}
      ${canApply && entry.half ? `<button class="button button--small button--secondary" data-apply-half="${i}">Half (${entry.half})</button>` : ''}
      ${entry.applied ? '<small>applied</small>' : ''}</li>`;
  }).join('');
  return `<ul class="run-log">${items}</ul>`;
}

function renderFight() {
  if (!run.fighters.length) {
    return `<section class="run-section"><h3>Fight</h3><p class="hint">No fight running. Press “Run this fight” on any encounter, or add fighters below.</p>${addForm()}</section>`;
  }
  const current = run.fighters[run.active];
  return `<section class="run-section">
    <div class="turn-bar">
      <span class="turn-bar__round">Round ${run.round}</span>
      <span class="turn-bar__now">${escapeHtml(current?.name ?? '')}’s turn</span>
      <button class="button button--secondary" id="prev-turn" aria-label="Previous turn">◀</button>
      <button class="button" id="next-turn">Next turn ▶</button>
    </div>
    ${renderLog()}
    <ol class="fighter-list">${run.fighters.map(fighterRow).join('')}</ol>
    ${addForm()}
    <button class="text-button" id="end-fight">End fight</button>
  </section>`;
}

function addForm() {
  const monsters = data.rules.monsters.map((m) => `<option value="${escapeHtml(m.name)}">`).join('');
  return `<details class="add-fighter">
    <summary>Add someone</summary>
    <form id="add-fighter-form" class="add-fighter__form">
      <input name="name" placeholder="Name or monster" list="monster-names" required aria-label="Name or monster">
      <input name="ac" type="number" placeholder="AC" aria-label="Armor class">
      <input name="hp" type="number" placeholder="HP" aria-label="Hit points">
      <input name="init" type="number" placeholder="Init" aria-label="Initiative">
      <button class="button button--small">Add</button>
    </form>
    <datalist id="monster-names">${monsters}</datalist>
    <p class="hint">Type a monster’s name to use its stats and attacks, or any name for a player.</p>
  </details>`;
}

export function render() {
  const root = $('#run-sheet');
  if (!root) return;
  root.innerHTML = renderShow() + renderFight();
}

function addFighter(form) {
  const values = Object.fromEntries(new FormData(form));
  const monster = data.rules.monsters.find((m) => m.name.toLowerCase() === values.name.trim().toLowerCase());
  const base = monster
    ? { side: 'monster', monsterId: monster.id, realName: monster.name, name: monster.name, ac: monster.ac, hp: monster.hp, dexMod: monster.dexMod }
    : { side: 'hero', name: values.name.trim(), ac: Number(values.ac) || 12, hp: Number(values.hp) || 20, dexMod: 0 };
  if (values.ac) base.ac = Number(values.ac);
  if (values.hp) base.hp = Number(values.hp);
  const entry = { id: newId(), conditions: [], ...base, maxHp: base.hp, init: values.init ? Number(values.init) : rollD20(base.dexMod).total };
  const activeId = run.fighters[run.active]?.id;
  run.fighters.push(entry);
  run.fighters.sort((a, b) => b.init - a.init);
  run.active = Math.max(0, run.fighters.findIndex((f) => f.id === activeId));
  save();
  render();
}

// Used by the crowd vote: the room decides what the monster really is.
export const monstersInFight = () => run.fighters.filter((f) => f.side === 'monster').map((f) => ({ id: f.id, name: f.name }));

export function renameFighter(id, name) {
  const f = fighter(id);
  if (!f || !name.trim()) return;
  f.name = name.trim();
  save();
  render();
}

function startRename(element) {
  const f = fighter(element.dataset.rename);
  if (!f) return;
  const input = document.createElement('input');
  input.className = 'fighter__rename';
  input.value = f.name;
  input.setAttribute('aria-label', 'New name');
  element.replaceWith(input);
  input.focus();
  input.select();
  const finish = () => {
    f.name = input.value.trim() || f.name;
    save();
    render();
  };
  input.addEventListener('keydown', (event) => { if (event.key === 'Enter') finish(); if (event.key === 'Escape') render(); });
  input.addEventListener('blur', finish, { once: true });
}

export function initRun() {
  const root = $('#run-sheet');
  $('#roll-for-it').addEventListener('click', (event) => {
    const button = event.target.closest('[data-roll-for]');
    if (button) rollForIt(button.dataset.rollFor);
  });
  renderRollForIt();
  renderLines();
  onBookChange(() => {
    renderRollForIt();
    renderLines();
  });

  $('#run-tools').addEventListener('click', (event) => {
    const button = event.target.closest('button');
    if (!button) return;
    if (button.id === 'ask-dice') askTheDice();
    if (button.id === 'wild-magic') rollWildMagic();
    if (button.id === 'run-d20') rollAndShow('1d20', 'DM d20');
    if (button.dataset.crowd) {
      const key = button.dataset.crowd;
      run[key] = !run[key];
      save();
      renderCrowdCalls();
    }
  });

  document.addEventListener('click', (event) => {
    const runButton = event.target.closest('.run-fight');
    if (!runButton) return;
    const encounter = findEncounter(runButton.dataset.encounter);
    if (!encounter) return;
    startFight(encounter);
    location.hash = 'run';
  });

  root.addEventListener('click', (event) => {
    const t = event.target.closest('button, [data-rename]');
    if (!t) return;
    const d = t.dataset;
    if (t.id === 'next-turn') nextTurn(1);
    else if (t.id === 'prev-turn') nextTurn(-1);
    else if (t.id === 'end-fight') { Object.assign(run, { fighters: [], log: [], round: 1, active: 0 }); save(); render(); }
    else if (t.id === 'show-timer') { run.show.startedAt = Date.now(); save(); render(); }
    else if (d.showFight) startFight(unpackFight(run.show.beats[Number(d.showFight)].fight));
    else if (d.hp) changeHp(d.hp, Number(d.amount));
    else if (d.attack) monsterAttack(d.attack, d.action, root.querySelector(`[data-target-for="${d.attack}"]`)?.value);
    else if (d.apply) applyLog(Number(d.apply));
    else if (d.applyHalf) applyLog(Number(d.applyHalf), true);
    else if (d.removeFighter) removeFighter(d.removeFighter);
    else if (d.uncondition) { const f = fighter(d.uncondition); f.conditions = f.conditions.filter((c) => c !== d.condition); save(); render(); }
    else if (d.silly) {
      const f = fighter(d.silly);
      const monster = monsterById(f.monsterId);
      if (f.attackNames) { f.name = f.realName; f.attackNames = null; }
      else { const silly = makeRidiculous(monster); f.name = silly.name; f.attackNames = silly.attacks; }
      save();
      render();
    } else if (d.rename) startRename(t);
  });

  root.addEventListener('keydown', (event) => {
    if (event.target.dataset.rename && event.key === 'Enter') startRename(event.target);
    if (event.target.dataset.hpInput && event.key === 'Enter') {
      const amount = Number(event.target.value);
      if (amount) changeHp(event.target.dataset.hpInput, -amount);
    }
  });

  root.addEventListener('change', (event) => {
    const t = event.target;
    const d = t.dataset;
    if (d.init) {
      const f = fighter(d.init);
      const activeId = run.fighters[run.active]?.id;
      f.init = Number(t.value) || 0;
      run.fighters.sort((a, b) => b.init - a.init);
      run.active = run.fighters.findIndex((x) => x.id === activeId);
      save();
      render();
    } else if (d.conditionFor && t.value) {
      fighter(d.conditionFor).conditions.push(t.value);
      save();
      render();
    } else if (d.targetFor) {
      fighter(d.targetFor).targetId = t.value;
      save();
    } else if (d.beatDone) {
      const i = Number(d.beatDone);
      run.show.done = t.checked ? [...run.show.done, i] : run.show.done.filter((x) => x !== i);
      save();
      render();
    } else if (d.hpInput) {
      const amount = Number(t.value);
      if (amount) changeHp(d.hpInput, -amount);
    }
  });

  root.addEventListener('submit', (event) => {
    if (event.target.id !== 'add-fighter-form') return;
    event.preventDefault();
    addFighter(event.target);
  });

  // Keep the show clock ticking while the Run tab is open.
  setInterval(() => {
    const el = $('#show-clock');
    if (!el || !run.show?.startedAt || $('#tab-run').hidden) return;
    el.textContent = clock(Date.now() - run.show.startedAt);
  }, 1000);

  renderCrowdCalls();
  render();
}

function renderCrowdCalls() {
  for (const button of document.querySelectorAll('[data-crowd]')) {
    const used = run[button.dataset.crowd];
    button.setAttribute('aria-pressed', String(used));
    button.querySelector('small').textContent = used ? 'used' : 'unused';
  }
}
