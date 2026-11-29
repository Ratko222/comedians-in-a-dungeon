async () => {
const t = window.__t, R = t.data.rules;
const FULL = [[2],[3],[4,2],[4,3],[4,3,2],[4,3,3],[4,3,3,1],[4,3,3,2],[4,3,3,3,1],[4,3,3,3,2],[4,3,3,3,2,1],[4,3,3,3,2,1],[4,3,3,3,2,1,1],[4,3,3,3,2,1,1],[4,3,3,3,2,1,1,1],[4,3,3,3,2,1,1,1],[4,3,3,3,2,1,1,1,1],[4,3,3,3,3,1,1,1,1],[4,3,3,3,3,2,1,1,1],[4,3,3,3,3,2,2,1,1]];
const HALF = [[],[2],[3],[3],[4,2],[4,2],[4,3],[4,3],[4,3,2],[4,3,2],[4,3,3],[4,3,3],[4,3,3,1],[4,3,3,1],[4,3,3,2],[4,3,3,2],[4,3,3,3,1],[4,3,3,3,1],[4,3,3,3,2],[4,3,3,3,2]];
const WARLOCK_SLOTS = l => l === 1 ? [1,1] : l < 11 ? [2, Math.ceil(l/2)] : l < 17 ? [3,5] : [4,5];
const CANTRIPS = {bard:2, cleric:3, druid:2, sorcerer:4, warlock:2, wizard:3};
const KNOWN = {bard:[4,5,6,7,8,9,10,11,12,14,15,15,16,18,19,19,20,22,22,22], sorcerer:[2,3,4,5,6,7,8,9,10,11,12,12,13,13,14,14,15,15,15,15],
  warlock:[2,3,4,5,6,7,8,9,10,10,11,11,12,12,13,13,14,14,15,15], ranger:[0,2,3,3,4,4,5,5,6,6,7,7,8,8,9,9,10,10,11,11]};
const ASI = {fighter:[4,6,8,12,14,16,19], rogue:[4,8,10,12,16,19]};
const SAVES = {barbarian:['str','con'],bard:['dex','cha'],cleric:['wis','cha'],druid:['int','wis'],fighter:['str','con'],monk:['str','dex'],paladin:['wis','cha'],ranger:['str','dex'],rogue:['dex','int'],sorcerer:['con','cha'],warlock:['wis','cha'],wizard:['int','wis']};
const HD = {barbarian:12,fighter:10,paladin:10,ranger:10,bard:8,cleric:8,druid:8,monk:8,rogue:8,warlock:8,sorcerer:6,wizard:6};
const SKILLN = {bard:3,ranger:3,rogue:4};
const MONK = [0,10,10,10,10,15,15,15,15,20,20,20,20,25,25,25,25,30,30,30];
const md = s => Math.floor((s-10)/2);
const fails = {}, add = (k, ex) => { (fails[k] ??= {n:0, ex:[]}).n++; if (fails[k].ex.length < 3) fails[k].ex.push(ex); };
let n = 0;
for (const cls of Object.keys(R.classes)) for (let L = 1; L <= 20; L++) for (const mode of ['classic','chaos']) for (const stats of ['array','roll']) for (let rep = 0; rep < 3; rep++) {
  const h = t.generateHero({classChoice: cls, levelChoice: String(L), mode, scoreMethod: stats}); n++;
  const tag = `${cls} L${L} ${mode}/${stats}`;
  const raceSpeed = R.races.find(r => r.id === h.raceId).speed;
  if (h.proficiency !== Math.ceil(L/4)+1) add('proficiency bonus', `${tag}: ${h.proficiency}`);
  if (JSON.stringify([...h.saves].sort()) !== JSON.stringify([...SAVES[cls]].sort())) add('saving throws', tag);
  for (const a of ['str','dex','con','int','wis','cha']) { if (h.scores[a] > 20) add('score over 20', `${tag}: ${a}=${h.scores[a]}`); if (h.mods[a] !== md(h.scores[a])) add('modifier math', tag); }
  const asiLevels = (ASI[cls] || [4,8,12,16,19]).filter(x => x <= L).length;
  if (h.improvements.length !== asiLevels && Object.values(h.scores).some(v => v < 20)) add('ASI count', `${tag}: got ${h.improvements.length}, expected ${asiLevels}`);
  const con = h.mods.con, hd = HD[cls];
  let hp = hd + con + (L-1)*(hd/2+1+con); if (h.raceId === 'hill-dwarf') hp += L; if (h.classId === 'sorcerer') hp += L; // Draconic Resilience
  if (h.hitPoints !== Math.max(hp, L)) add('hit points', `${tag}: ${h.hitPoints} vs ${hp}`);
  const exp = (SKILLN[cls] || 2) + 2 + (h.raceId === 'half-elf' ? 2 : 0);
  const traitSk = (h.raceTraits.some(x => x.id==='keen-senses') ? 1 : 0) + (h.raceTraits.some(x => x.id==='menacing') ? 1 : 0);
  if (h.skills.length < exp || h.skills.length > exp + traitSk) add('skill count', `${tag}: ${h.skills.length} expected ${exp}(+${traitSk})`);
  if (h.armorClass < 5 || h.armorClass > 22) add('AC out of range', `${tag}: ${h.armorClass}`);
  if (cls === 'barbarian' && h.armorClass !== 10 + h.mods.dex + h.mods.con) add('barbarian AC', tag);
  if (cls === 'monk' && h.armorClass !== 10 + h.mods.dex + h.mods.wis) add('monk AC', tag);
  for (const a of h.attacks) { if (!/^\d+d\d+([+-]\d+)?$/.test(a.damage)) add('damage format', `${tag}: ${a.name} ${a.damage}`); if (Number.isNaN(a.toHit)) add('attack NaN', tag); }
  if (cls === 'monk' && h.speed !== raceSpeed + MONK[L-1]) add('monk speed', `${tag}: ${h.speed}`);
  if (cls === 'barbarian' && h.speed !== raceSpeed + (L >= 5 ? 10 : 0)) add('barbarian speed', `${tag}: ${h.speed}`);
  if (!['monk','barbarian'].includes(cls) && h.speed !== raceSpeed) add('speed changed', tag);
  const caster = ['bard','cleric','druid','sorcerer','wizard'].includes(cls), half = ['paladin','ranger'].includes(cls);
  const S = h.spellcasting;
  if ((caster || cls === 'warlock' || (half && L >= 2)) && !S) add('missing spellcasting', tag);
  if (((!caster && !half && cls !== 'warlock') || (half && L < 2)) && S) add('unexpected spellcasting', tag);
  if (S) {
    const slots = S.slots.map(s => s[1]);
    if (caster && JSON.stringify(slots) !== JSON.stringify(FULL[L-1])) add('full-caster slots', `${tag}: ${slots}`);
    if (half && JSON.stringify(slots) !== JSON.stringify(HALF[L-1])) add('half-caster slots', `${tag}: ${slots}`);
    if (cls === 'warlock') { const [c, lv] = WARLOCK_SLOTS(L); if (S.slots.length !== 1 || S.slots[0][0] !== lv || S.slots[0][1] !== c) add('warlock slots', tag); }
    const maxL = Math.max(0, ...S.slots.map(s => s[0]));
    if (CANTRIPS[cls] != null) { const want = CANTRIPS[cls] + (L >= 4) + (L >= 10); if (S.cantrips.length !== want) add('cantrip count', `${tag}: ${S.cantrips.length} vs ${want}`); }
    if (new Set(S.cantrips).size !== S.cantrips.length) add('duplicate cantrip', tag);
    const leveled = Object.values(S.byLevel).flat();
    if (new Set(leveled).size !== leveled.length) add('duplicate spell', tag);
    const nonAlways = leveled.filter(i => !S.alwaysPrepared.includes(i));
    let want = KNOWN[cls] ? KNOWN[cls][L-1] : cls === 'paladin' ? Math.max(1, h.mods.cha + Math.floor(L/2)) : Math.max(1, h.mods[S.ability] + L);
    if (S.count !== want) add('spells known/prepared formula', `${tag}: ${S.count} vs ${want}`);
    if (nonAlways.length !== want) add('chosen spell count', `${tag}: ${nonAlways.length} vs ${want}`);
    if (cls === 'druid' && S.alwaysPrepared.length > 10) add('druid has too many circle spells', `${tag}: ${S.alwaysPrepared.length}`);
    for (const i of leveled) { const sp = R.spells[i]; if (!sp) { add('unknown spell', i); continue; }
      if (sp.level > maxL) add('spell above max slot', `${tag}: ${sp.name}`); if (sp.level === 0) add('cantrip in leveled list', tag);
      if (!sp.classes.includes(cls) && !R.classes[cls].subclass.spells.some(x => x.spell === i)) add('spell not on class list', `${tag}: ${sp.name}`); }
    for (const i of S.cantrips) if (!R.spells[i] || R.spells[i].level !== 0 || !R.spells[i].classes.includes(cls)) add('bad cantrip', `${tag}: ${i}`);
    if (S.saveDC !== 8 + h.proficiency + h.mods[S.ability]) add('save DC', tag);
    if (cls !== 'warlock' && maxL >= 2 && !S.byLevel[maxL]) add('no spell of highest slot level', `${tag}: max ${maxL}`);
  }
  if (cls === 'warlock' && !(S && S.cantrips.includes('eldritch-blast')) && h.attacks.some(a => /Eldritch/.test(a.name))) add('EB attack without cantrip', tag);
  if (cls === 'druid' && h.attacks.some(a => a.name === 'Quarterstaff' && a.damage.startsWith('1d8')) && !(S && S.cantrips.includes('shillelagh'))) add('Shillelagh dmg without cantrip', tag);
  const fn = h.features.map(f => f.name); if (!fn.length) add('no features', tag); if (new Set(fn).size !== fn.length) add('duplicate features', tag);
  const subLv = {barbarian:3,bard:3,cleric:1,druid:2,fighter:3,monk:3,paladin:3,ranger:3,rogue:3,sorcerer:1,warlock:1,wizard:2}[cls];
  if (!!h.subclass !== (L >= subLv)) add('subclass timing', tag);
  if (/undefined|NaN/.test(JSON.stringify(h))) add('undefined/NaN in hero', tag);
}
return {heroes: n, fails};
}
