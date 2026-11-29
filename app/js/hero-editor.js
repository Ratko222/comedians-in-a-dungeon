// Edit anything on a hero. Generation is only a suggestion: every field here can be changed.
// Numbers that follow from others (modifiers, saves, skills, spell DC) recalculate when their
// source changes, unless they've been typed over directly.
import { data } from './data.js';
import { ABILITIES, ABILITY_NAMES, escapeHtml, signed } from './util.js';

const spellName = (id) => data.rules.spells[id]?.name ?? id;
const byName = new Map();
const spellId = (name) => {
  if (!byName.size) for (const [id, spell] of Object.entries(data.rules.spells)) byName.set(spell.name.toLowerCase(), id);
  return byName.get(name.trim().toLowerCase()) ?? name.trim();
};

// Keep the first version so “Back to the generated hero” can undo everything.
export function rememberGenerated(hero) {
  if (!hero.generated) {
    const { generated, ...rest } = hero;
    hero.generated = JSON.parse(JSON.stringify(rest));
  }
}

export function resetToGenerated(hero) {
  if (!hero.generated) return;
  const snapshot = JSON.parse(JSON.stringify(hero.generated));
  for (const key of Object.keys(hero)) if (key !== 'id') delete hero[key];
  Object.assign(hero, snapshot, { id: hero.id ?? snapshot.id });
}

export function refreshDerived(hero) {
  const o = (hero.overrides ??= {});
  for (const a of ABILITIES) hero.mods[a] = Math.floor((Number(hero.scores[a]) - 10) / 2);
  if (o.proficiency === undefined) hero.proficiency = 2 + Math.floor((Math.max(1, hero.level) - 1) / 4);
  const s = hero.spellcasting;
  if (s) {
    if (o.spellDC === undefined) s.saveDC = 8 + hero.proficiency + hero.mods[s.ability];
    if (o.spellAttack === undefined) s.attackBonus = hero.proficiency + hero.mods[s.ability];
  }
}

const lines = (text) => String(text).split('\n').map((l) => l.trim()).filter(Boolean);
const num = (value, fallback = 0) => (Number.isFinite(Number(value)) && value !== '' ? Number(value) : fallback);

// Apply one edited field to the hero. Keys look like "scores.str", "skill:arcana", "attack:2:name".
export function applyEdit(hero, key, value, checked) {
  rememberGenerated(hero);
  const o = (hero.overrides ??= {});
  const [kind, a, b] = key.split(':');
  const s = hero.spellcasting;

  switch (kind) {
    case 'name': case 'raceName': case 'className': case 'alignment': case 'armorName':
      hero[kind] = value.trim(); break;
    case 'subclassName': hero.subclassName = value.trim(); o.subclass = true; break;
    case 'level': hero.level = Math.min(20, Math.max(1, num(value, hero.level))); break;
    case 'armorClass': case 'hitPoints': case 'speed': case 'hitDie':
      hero[kind] = num(value, hero[kind]); break;
    case 'proficiency':
      if (value === '') delete o.proficiency;
      else { o.proficiency = true; hero.proficiency = num(value, hero.proficiency); }
      break;
    case 'initiative': case 'passive':
      if (value === '') delete o[kind]; else o[kind] = num(value, 0);
      break;
    case 'score': hero.scores[a] = Math.min(30, Math.max(1, num(value, hero.scores[a]))); break;
    case 'save':
      hero.saves = checked ? [...new Set([...hero.saves, a])] : hero.saves.filter((x) => x !== a);
      break;
    case 'skill':
      hero.skills = hero.skills.filter((x) => x !== a);
      hero.expertise = hero.expertise.filter((x) => x !== a);
      if (value !== 'none') hero.skills.push(a);
      if (value === 'expert') hero.expertise.push(a);
      break;
    case 'attack': {
      const attack = hero.attacks[Number(a)];
      if (!attack) break;
      if (b === 'toHit') attack.toHit = num(value, attack.toHit);
      else attack[b] = value.trim();
      break;
    }
    case 'addAttack': hero.attacks.push({ name: 'New attack', toHit: hero.proficiency, damage: '1d6', damageType: '', notes: '' }); break;
    case 'removeAttack': hero.attacks.splice(Number(a), 1); break;
    case 'languages': hero.languages = value.split(',').map((x) => x.trim()).filter(Boolean); break;
    case 'proficienciesText': hero.proficienciesText = value.trim(); break;
    case 'gear': hero.gear = lines(value).join(', '); break;
    case 'features': {
      const known = new Map(hero.features.map((f) => [f.name, f]));
      hero.features = lines(value).map((name) => known.get(name) ?? { level: '', id: null, name });
      break;
    }
    case 'raceTraits': hero.raceTraits = lines(value).map((name) => ({ name })); break;
    case 'who':
      if (a === 'background') hero.background.name = value.trim();
      else if (a === 'story') hero.background.story = value.trim();
      else hero[a] = value.trim();
      hero.showWhoTheyAre = true; // filled in by hand, so it shows on the sheet
      break;
    case 'spellAbility': if (s) s.ability = value; break;
    case 'spellDC':
      if (!s) break;
      if (value === '') delete o.spellDC; else { o.spellDC = true; s.saveDC = num(value, s.saveDC); }
      break;
    case 'spellAttack':
      if (!s) break;
      if (value === '') delete o.spellAttack; else { o.spellAttack = true; s.attackBonus = num(value, s.attackBonus); }
      break;
    case 'cantrips': if (s) s.cantrips = lines(value).map(spellId); break;
    case 'spells':
      if (!s) break;
      s.byLevel[a] = lines(value).map(spellId);
      if (!s.byLevel[a].length) delete s.byLevel[a];
      break;
    case 'slots': {
      if (!s) break;
      const total = num(value, 0);
      s.slots = s.slots.filter(([lvl]) => lvl !== Number(a));
      if (total > 0) s.slots.push([Number(a), total]);
      s.slots.sort((x, y) => x[0] - y[0]);
      break;
    }
    case 'addSpellcasting':
      delete o.noSpells;
      hero.spellcasting = { ability: 'int', saveDC: 0, attackBonus: 0, cantrips: [], byLevel: {}, slots: [], alwaysPrepared: [], count: 0, knowsSpells: true };
      break;
    case 'removeSpellcasting': hero.spellcasting = null; o.noSpells = true; break;
    default: return;
  }
  refreshDerived(hero);
}

/* The form */

const field = (label, key, val, { type = 'text', wide = false, hint = '', attrs = '' } = {}) => `
  <label class="edit-field${wide ? ' edit-field--wide' : ''}">${escapeHtml(label)}
    <input type="${type}" data-edit="${key}" value="${escapeHtml(val ?? '')}" ${attrs}>
    ${hint ? `<small>${escapeHtml(hint)}</small>` : ''}
  </label>`;
const area = (label, key, val, { rows = 4, hint = '' } = {}) => `
  <label class="edit-field edit-field--wide">${escapeHtml(label)}
    <textarea data-edit="${key}" rows="${rows}">${escapeHtml(val ?? '')}</textarea>
    ${hint ? `<small>${escapeHtml(hint)}</small>` : ''}
  </label>`;

export function renderEditor(hero, { proficienciesDefault = '' } = {}) {
  const o = hero.overrides ?? {};
  const s = hero.spellcasting;
  const initiative = o.initiative ?? hero.mods.dex;
  const skillValue = (skill) => (hero.expertise.includes(skill) ? 'expert' : hero.skills.includes(skill) ? 'prof' : 'none');

  const abilities = ABILITIES.map((a) => `
    <div class="edit-ability">
      <label>${ABILITY_NAMES[a]}<input type="number" min="1" max="30" data-edit="score:${a}" value="${hero.scores[a]}"></label>
      <span class="edit-ability__mod">${signed(hero.mods[a])}</span>
      <label class="edit-check"><input type="checkbox" data-edit="save:${a}"${hero.saves.includes(a) ? ' checked' : ''}> Save proficiency</label>
    </div>`).join('');

  const skills = Object.keys(data.rules.skills).map((skill) => `
    <label class="edit-skill">${escapeHtml(skill.replace(/-/g, ' '))}
      <select data-edit="skill:${skill}">
        <option value="none"${skillValue(skill) === 'none' ? ' selected' : ''}>—</option>
        <option value="prof"${skillValue(skill) === 'prof' ? ' selected' : ''}>Proficient</option>
        <option value="expert"${skillValue(skill) === 'expert' ? ' selected' : ''}>Expertise</option>
      </select>
    </label>`).join('');

  const attacks = hero.attacks.map((attack, i) => `
    <div class="edit-attack">
      ${field('Name', `attack:${i}:name`, attack.name)}
      ${field('To hit', `attack:${i}:toHit`, attack.toHit, { type: 'number' })}
      ${field('Damage', `attack:${i}:damage`, attack.damage)}
      ${field('Type', `attack:${i}:damageType`, attack.damageType)}
      ${field('Notes', `attack:${i}:notes`, attack.notes)}
      <button class="text-button" data-edit-action="removeAttack:${i}" aria-label="Remove ${escapeHtml(attack.name)}">Remove</button>
    </div>`).join('');

  const spellLevels = s ? Array.from({ length: 9 }, (_, i) => i + 1).map((level) => `
    <div class="edit-spell-level">
      <h5>Level ${level}</h5>
      ${field('Slots', `slots:${level}`, s.slots.find(([l]) => l === level)?.[1] ?? '', { type: 'number', attrs: 'min="0" max="9"' })}
      ${area('Spells (one per line)', `spells:${level}`, (s.byLevel[level] ?? []).map(spellName).join('\n'), { rows: 3 })}
    </div>`).join('') : '';

  return `<div class="hero-editor">
    <div class="hero-editor__bar panel">
      <div><h2 class="hero-editor__title">Edit hero</h2>
        <p class="hint">Change anything. Modifiers, saves, skills and spell DC follow the numbers they come from, unless you type over them. Changes save as you go.</p></div>
      <div class="button-row">
        <button class="button" data-edit-action="done">Done</button>
        <button class="text-button" data-edit-action="reset"${hero.generated ? '' : ' disabled'}>Back to the generated hero</button>
      </div>
    </div>

    <section class="panel"><h3>The basics</h3>
      <div class="edit-grid">
        ${field('Name', 'name', hero.name, { attrs: 'placeholder="Name your hero"' })}
        ${field('Race', 'raceName', hero.raceName)}
        ${field('Class', 'className', hero.className)}
        ${field('Subclass', 'subclassName', hero.subclassName)}
        ${field('Level', 'level', hero.level, { type: 'number', attrs: 'min="1" max="20"' })}
        ${field('Alignment', 'alignment', hero.alignment, { attrs: 'placeholder="e.g. Chaotic good"' })}
      </div>
    </section>

    <section class="panel"><h3>Combat</h3>
      <div class="edit-grid">
        ${field('Armour class', 'armorClass', hero.armorClass, { type: 'number' })}
        ${field('Hit points', 'hitPoints', hero.hitPoints, { type: 'number' })}
        ${field('Speed (ft)', 'speed', hero.speed, { type: 'number' })}
        ${field('Proficiency bonus', 'proficiency', o.proficiency ? hero.proficiency : '', { type: 'number', attrs: `placeholder="${hero.proficiency} (from level)"` })}
        ${field('Initiative', 'initiative', o.initiative ?? '', { type: 'number', attrs: `placeholder="${signed(initiative)} (Dex)"` })}
        ${field('Passive Perception', 'passive', o.passive ?? '', { type: 'number', attrs: 'placeholder="from Perception"' })}
        ${field('Hit die (d…)', 'hitDie', hero.hitDie, { type: 'number' })}
        ${field('Armour', 'armorName', hero.armorName)}
      </div>
    </section>

    <section class="panel"><h3>Abilities and saving throws</h3>
      <div class="edit-abilities">${abilities}</div>
    </section>

    <section class="panel"><h3>Skills</h3>
      <div class="edit-skills">${skills}</div>
    </section>

    <section class="panel"><h3>Attacks</h3>
      ${attacks || '<p class="hint">No attacks.</p>'}
      <button class="button button--secondary button--small" data-edit-action="addAttack">+ Add an attack</button>
    </section>

    <section class="panel"><h3>Spells</h3>
      ${s ? `<div class="edit-grid">
          <label class="edit-field">Spellcasting ability
            <select data-edit="spellAbility">${ABILITIES.map((a) => `<option value="${a}"${s.ability === a ? ' selected' : ''}>${ABILITY_NAMES[a]}</option>`).join('')}</select>
          </label>
          ${field('Spell save DC', 'spellDC', o.spellDC ? s.saveDC : '', { type: 'number', attrs: `placeholder="${s.saveDC} (worked out)"` })}
          ${field('Spell attack bonus', 'spellAttack', o.spellAttack ? s.attackBonus : '', { type: 'number', attrs: `placeholder="${signed(s.attackBonus)} (worked out)"` })}
        </div>
        ${area('Cantrips (one per line)', 'cantrips', s.cantrips.map(spellName).join('\n'), { rows: 3, hint: 'Any name works; spells from the rules get their details linked.' })}
        <div class="edit-spell-levels">${spellLevels}</div>
        <button class="text-button" data-edit-action="removeSpellcasting">Remove spellcasting</button>`
    : '<button class="button button--secondary button--small" data-edit-action="addSpellcasting">+ Add spellcasting</button>'}
    </section>

    <section class="panel"><h3>Equipment, proficiencies and languages</h3>
      ${area('Equipment (one item per line)', 'gear', hero.gear.split(/,\s*/).join('\n'), { rows: 4 })}
      ${field('Languages (comma separated)', 'languages', hero.languages.join(', '), { wide: true })}
      ${area('Other proficiencies', 'proficienciesText', hero.proficienciesText ?? proficienciesDefault, { rows: 3, hint: 'Armour, weapons, tools.' })}
    </section>

    <section class="panel"><h3>Features and traits</h3>
      ${area('Features (one per line)', 'features', hero.features.map((f) => f.name).join('\n'), { rows: 8 })}
      ${area('Racial traits (one per line)', 'raceTraits', hero.raceTraits.map((t) => t.name ?? t).join('\n'), { rows: 3 })}
    </section>

    <section class="panel"><h3>Who they are</h3>
      <p class="hint">Anything you write here shows on the sheet, even with “Who they are” unticked.</p>
      <div class="edit-grid">
        ${field('Background', 'who:background', hero.background.name)}
      </div>
      ${area('Background story', 'who:story', hero.background.story, { rows: 2 })}
      ${area('Adventures because…', 'who:motivation', hero.motivation, { rows: 2 })}
      ${area('Quirk (personality trait)', 'who:quirk', hero.quirk, { rows: 2 })}
      ${area('Flaw', 'who:flaw', hero.flaw, { rows: 2 })}
      ${area('Catchphrase', 'who:catchphrase', hero.catchphrase, { rows: 2 })}
      ${area('Bond / question for the player', 'who:prompt', hero.prompt, { rows: 2 })}
    </section>

    <div class="button-row hero-editor__end"><button class="button" data-edit-action="done">Done</button></div>
  </div>`;
}
