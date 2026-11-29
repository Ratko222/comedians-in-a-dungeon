async () => {
const t = window.__t, out = {}, R = t.data.rules;
const valid = ['d20','1d20','2d6+3','2d6 + 3','1d20-2','4d6kh3','2d20kl1','8d6','1d100','3','1d4+1d6+2','1d20−1','D20','100d6'];
const invalid = ['', 'abc', 'd', '2d', '1d0', '1d20++2', '2x6', '1d6*2', '0d6', '1000d6', '101d6', '1d5000'];
out.validRejected = valid.filter(e => !t.roll(e));
out.invalidAccepted = invalid.filter(e => t.roll(e));
const dist = (e, mode, N = 20000) => { let s = 0, mn = 1e9, mx = -1e9; for (let i = 0; i < N; i++) { const r = t.roll(e, mode).total; s += r; mn = Math.min(mn, r); mx = Math.max(mx, r) } return `mean ${(s / N).toFixed(2)} range ${mn}-${mx}` };
out.dist = {d20: dist('1d20'), adv: dist('1d20', 'adv'), dis: dist('1d20', 'dis'), '4d6kh3': dist('4d6kh3'), '2d6+3': dist('2d6+3')};
let natWrong = 0; for (let i = 0; i < 3000; i++) { const r = t.roll('1d20+5'); if (r.natural === 20 && r.total !== 25) natWrong++ }
out.nat20Wrong = natWrong; out.natOn2d20 = t.roll('2d20').natural;
const enc = {}, bad = [];
for (const size of [1, 2, 3, 4, 5, 6, 8]) for (let level = 1; level <= 20; level++) for (let d = 0; d < 4; d++) for (const env of ['any', 'forest', 'swamp', 'arctic', 'desert', 'urban', 'planar', 'coast', 'grassland', 'cave', 'mountain', 'dungeon']) {
  const e = t.buildEncounter(env, d, {size, level});
  if (!e) { bad.push(`null ${size}x${level} ${d} ${env}`); continue; }
  const raw = e.groups.reduce((s, g) => s + g.monster.xp * g.count, 0), n = e.groups.reduce((s, g) => s + g.count, 0);
  if (raw !== e.baseXP || Math.abs(raw * t.xpMultiplier(n, size) - e.adjustedXP) > 0.01) bad.push('xp mismatch');
  const want = ['Easy', 'Medium', 'Hard', 'Deadly'][d];
  enc[want] ??= {hit: 0, tot: 0}; enc[want].tot++; if (e.difficulty === want) enc[want].hit++;
  if (env !== 'any' && e.groups.some(g => !g.monster.terrain.includes(env))) bad.push('off-terrain');
  if (n > 10) bad.push('too many');
}
out.encounterAccuracy = Object.fromEntries(Object.entries(enc).map(([k, v]) => [k, (100 * v.hit / v.tot).toFixed(1) + '%']));
out.encounterBad = [...new Set(bad)].slice(0, 10);
out.mult = [[1,4],[2,4],[3,4],[7,4],[11,4],[15,4],[1,2],[1,6],[3,6]].map(([n, s]) => `${n}/${s}:x${t.xpMultiplier(n, s)}`).join(' ');
const setv = (s, l) => { document.querySelector('#party-size').value = s; document.querySelector('#party-level').value = l; return t.partySettings(); };
out.partyInputs = [['', ''], ['0', '0'], ['-3', '5'], ['50', '3'], ['4', '25'], ['4', '-1'], ['2.5', '3.7']].map(([s, l]) => `"${s}","${l}" => ${JSON.stringify(setv(s, l))}`);
document.querySelector('#party-size').value = ''; document.querySelector('#party-level').value = '';
let dupReg = 0; for (let i = 0; i < 300; i++) { const box = document.createElement('div'); box.innerHTML = t.generatePlace('tavern'); const p = [...box.querySelectorAll('p')].find((el) => el.textContent.startsWith('Regulars:')); if (!p) continue; const parts = p.textContent.replace(/^Regulars:\s*/, '').replace(/\.$/, '').split('; and '); if (parts.length === 2 && parts[0].trim() === parts[1].trim()) dupReg++ }
out.tavernSameRegularTwice = dupReg;
let dupNpc = 0; for (let i = 0; i < 300; i++) { const names = [...t.generatePlace('npcs').matchAll(/<li><strong>(.*?)<\/strong>/g)].map(x => x[1]); if (names.length !== 5 || new Set(names).size !== 5) dupNpc++ }
out.npcDupes = dupNpc;
let placeBad = []; for (const k of ['tavern','town','dungeon','wilderness','npcs']) for (let i = 0; i < 50; i++) { const h = t.generatePlace(k); if (/undefined|NaN|null/.test(h)) placeBad.push(k) }
out.placeBad = [...new Set(placeBad)];
let storyBad = 0; for (let i = 0; i < 100; i++) { document.querySelector('#new-story').click(); if (/undefined|NaN|null/.test(document.querySelector('#story-output').textContent)) storyBad++ }
out.storyBad = storyBad;
return out;
}
