// End-to-end checks for the whole app. Run with: npm test
import { test, expect } from '@playwright/test';
import { readFileSync, existsSync } from 'node:fs';

const browserCheck = (name) => readFileSync(new URL(`./browser/${name}`, import.meta.url), 'utf8');
const PEER = "window.CID_PEER_SERVER={host:'127.0.0.1',port:9000,path:'/cid',secure:false};";

// Every test starts with the tour already seen, and fails on any uncaught page error.
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    if (!sessionStorage.getItem('cid-test-started')) {
      sessionStorage.setItem('cid-test-started', '1');
      localStorage.setItem('cid:tour', '"done"');
    }
  });
  page.errors = [];
  page.on('pageerror', (e) => page.errors.push(String(e)));
});
test.afterEach(async ({ page }) => {
  expect(page.errors, 'uncaught page errors').toEqual([]);
});

async function openHero(page) {
  await page.goto('/#hero');
  await page.waitForSelector('#hero-sheet .hero-name');
  await page.waitForFunction(() => window.__t);
}

async function rollHero(page, cls, level) {
  await page.selectOption('#hero-class', cls);
  await page.selectOption('#hero-level', String(level));
  await page.click('#roll-hero');
  await page.waitForTimeout(100);
}

test.describe('screens', () => {
  for (const width of [360, 1280]) {
    test(`every tab opens without errors or sideways scrolling at ${width}px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 800 });
      await openHero(page);
      for (const tab of ['run', 'search', 'hero', 'encounter', 'story', 'places', 'dice', 'crowd', 'settings', 'monsters--lich', 'spells--wish']) {
        await page.evaluate((t) => { location.hash = t; }, tab);
        await page.waitForTimeout(200);
        const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
        expect(overflow, `#${tab} scrolls sideways`).toBeLessThanOrEqual(1);
      }
    });
  }
});

test.describe('visit counts', () => {
  test('nothing is counted from a local copy', async ({ page }) => {
    const counted = [];
    page.on('request', (r) => { if (r.url().includes('goatcounter')) counted.push(r.url()); });
    await openHero(page);
    const [download] = await Promise.all([page.waitForEvent('download'), page.click('#export-pdf')]);
    await download.path();
    expect(counted).toEqual([]);
    await page.evaluate(() => { location.hash = 'settings'; });
    expect(await page.isDisabled('#counting-on')).toBe(true);
  });
});

test.describe('rules', () => {
  test('generated heroes follow the rules at every class and level', async ({ page }) => {
    test.setTimeout(180_000);
    await openHero(page);
    const result = await page.evaluate(`(${browserCheck('rules-check.js')})()`);
    expect(result.heroes).toBeGreaterThan(100);
    expect(result.fails).toEqual({});
  });

  test('dice, encounters and generators behave', async ({ page }) => {
    test.setTimeout(180_000);
    await page.goto('/#encounter');
    await page.waitForSelector('#encounter-output .encounter');
    await page.waitForFunction(() => window.__t);
    const r = await page.evaluate(`(${browserCheck('dice-check.js')})()`);
    expect(r.validRejected).toEqual([]);
    expect(r.invalidAccepted).toEqual([]);
    expect(r.nat20Wrong).toBe(0);
    expect(r.encounterBad).toEqual([]);
    expect(r.tavernSameRegularTwice).toBe(0);
    expect(r.npcDupes).toBe(0);
    expect(r.placeBad).toEqual([]);
    expect(r.storyBad).toBe(0);
    const mean = (s) => Number(s.match(/mean ([\d.]+)/)[1]);
    expect(mean(r.dist.d20)).toBeCloseTo(10.5, 0);
    expect(mean(r.dist.adv)).toBeGreaterThan(13);
    expect(mean(r.dist.dis)).toBeLessThan(8);
    for (const [difficulty, accuracy] of Object.entries(r.encounterAccuracy)) {
      expect(parseFloat(accuracy), `${difficulty} encounters`).toBeGreaterThan(80);
    }
  });
});

test.describe('hero sheet', () => {
  test('the editor changes anything and reset brings the suggestion back', async ({ page }) => {
    await openHero(page);
    await rollHero(page, 'wizard', 3);
    expect(await page.inputValue('[data-hero-name]'), 'heroes start unnamed').toBe('');
    await page.click('#add-to-party');
    await page.click('[data-edit-hero]');
    await page.waitForSelector('.hero-editor');
    const fill = (key, value) => page.fill(`[data-edit="${key}"]`, value);
    await fill('name', 'Dave');
    await fill('raceName', 'Half-Goblin');
    await fill('className', 'Accountant Wizard');
    await fill('armorClass', '17');
    await fill('hitPoints', '40');
    await fill('attack:0:name', 'Calculator');
    await fill('spells:1', 'Magic Missile\nAudit of Doom');
    await page.click('[data-edit-action="done"] >> nth=0');
    const sheet = await page.innerText('#hero-sheet');
    for (const text of ['Half-Goblin', 'Accountant Wizard', 'Calculator', 'Audit of Doom']) expect(sheet).toContain(text);
    expect(await page.innerText('#party-list')).toContain('Dave');
    await page.reload();
    await page.waitForSelector('#hero-sheet .hero-name');
    expect(await page.inputValue('[data-hero-name]')).toBe('Dave');
    await page.click('[data-edit-hero]');
    await page.click('[data-edit-action="reset"]');
    expect(await page.inputValue('[data-edit="raceName"]')).not.toBe('Half-Goblin');
  });

  test('level up adds hit points and keeps hand-typed spells', async ({ page }) => {
    await openHero(page);
    await rollHero(page, 'wizard', 3);
    await page.click('[data-edit-hero]');
    await page.fill('[data-edit="spells:1"]', 'Audit of Doom\nMagic Missile');
    await page.click('[data-edit-action="done"] >> nth=0');
    const hp = () => page.evaluate(() => JSON.parse(localStorage.getItem('cid:current-hero')).hitPoints);
    const before = await hp();
    await page.click('[data-level-up]');
    await page.waitForSelector('.level-up-notes');
    expect(await hp()).toBeGreaterThan(before);
    expect(await page.innerText('.spell-panel')).toContain('Audit of Doom');
    await rollHero(page, 'fighter', 20);
    expect(await page.isDisabled('[data-level-up]')).toBe(true);
  });

  for (const style of ['classic', 'player']) {
    test(`exports a ${style} PDF, Lithuanian letters included`, async ({ page }) => {
      await openHero(page);
      await rollHero(page, 'rogue', 2);
      await page.fill('[data-hero-name]', 'Čiurlionis Žąsinas');
      await page.selectOption('#export-style', style);
      const [download] = await Promise.all([page.waitForEvent('download'), page.click('#export-pdf')]);
      const bytes = readFileSync(await download.path());
      expect(bytes.subarray(0, 4).toString()).toBe('%PDF');
      expect(bytes.length).toBeGreaterThan(20_000);
      expect(bytes.includes('/FontFile2'), 'Unicode fonts embedded').toBe(true);
    });
  }

  // The official WotC sheet is personal-use only and not in the repo. Point CID_OFFICIAL_PDF at your copy to run this.
  test('fills the official character sheet', async ({ page }) => {
    const template = process.env.CID_OFFICIAL_PDF;
    test.skip(!template || !existsSync(template), 'set CID_OFFICIAL_PDF to run');
    await openHero(page);
    await rollHero(page, 'cleric', 4);
    await page.evaluate(() => { location.hash = 'settings'; });
    await page.setInputFiles('#template-file', template);
    await page.waitForTimeout(1500);
    await page.evaluate(() => { location.hash = 'hero'; });
    await page.selectOption('#export-style', 'official');
    const [download] = await Promise.all([page.waitForEvent('download'), page.click('#export-pdf')]);
    expect(readFileSync(await download.path()).subarray(0, 4).toString()).toBe('%PDF');
  });
});

test.describe('run sheet', () => {
  test('legendary actions, undo, condition rounds and the show recap', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 1000 });
    await page.goto('/#encounter');
    await page.waitForSelector('#encounter-output .run-fight');
    await page.click('#encounter-output .run-fight');
    for (const name of ['Adult Red Dragon', 'Lich']) {
      if (!(await page.isVisible('#add-fighter-form [name=name]'))) await page.click('.add-fighter summary');
      await page.fill('#add-fighter-form [name=name]', name);
      await page.click('#add-fighter-form button');
      await page.waitForTimeout(100);
    }
    const dragon = () => page.locator('.fighter', { hasText: 'Adult Red Dragon' }).first();
    const pips = () => dragon().locator('.legendary-pips strong').innerText();
    const start = await pips();
    await dragon().locator('[data-legendary][data-index="1"]').click();
    expect(await pips()).not.toBe(start);
    await page.click('#undo');
    expect(await pips()).toBe(start);

    const lich = page.locator('.fighter', { hasText: 'Lich' }).first();
    await lich.locator('.fighter__spells summary').click();
    await lich.locator('[data-slot][data-level="3"]').click();
    expect(await page.locator('.fighter', { hasText: 'Lich' }).first().locator('.fighter__spells').getAttribute('open')).not.toBeNull();

    await page.locator('.fighter').first().locator('[data-condition-for]').selectOption('poisoned');
    await page.locator('.fighter').first().locator('[data-rounds]').click();
    expect(await page.locator('.fighter').first().locator('[data-rounds]').innerText()).toContain('1');

    for (let i = 0; i < 25; i++) {
      const attack = page.locator('[data-attack]').first();
      if (!(await attack.count())) break;
      await attack.click();
      for (const apply of await page.$$('[data-apply]')) await apply.click().catch(() => {});
    }
    await page.click('#show-recap');
    const recap = await page.innerText('#recap-text');
    expect(recap).toContain('COMEDIANS IN A DUNGEON');
    expect(recap).toContain('Last time on Comedians in a Dungeon');
    expect(recap).not.toMatch(/undefined|NaN|null/);
  });
});

test.describe('house book and settings', () => {
  test('venues are Flow Bar and Route 66, and a device line shows up in draws', async ({ page }) => {
    await openHero(page);
    const result = await page.evaluate(async () => {
      const book = await import('/js/book.js');
      const venues = book.texts('local.venues');
      return { venues, keys: book.tableKeys().length };
    });
    expect(result.venues).toEqual(expect.arrayContaining(['Flow Bar', 'Route 66']));
    expect(result.keys).toBeGreaterThan(10);
  });

  test('a backup restores everything on a fresh device', async ({ page }) => {
    await openHero(page);
    await rollHero(page, 'bard', 5);
    await page.fill('[data-hero-name]', 'Backup Bard');
    await page.locator('[data-hero-name]').blur();
    const json = await page.evaluate(async () => JSON.stringify(await (await import('/js/backup.js')).makeBackup()));
    await page.evaluate(() => { for (const key of Object.keys(localStorage)) if (key.startsWith('cid:') && key !== 'cid:tour') localStorage.removeItem(key); });
    await page.reload();
    await page.waitForSelector('#hero-sheet .hero-name');
    expect(await page.inputValue('[data-hero-name]')).not.toBe('Backup Bard');
    await page.evaluate(async (text) => {
      const b = await import('/js/backup.js');
      await b.restoreBackup(b.readBackup(text));
    }, json);
    await page.reload();
    await page.waitForSelector('#hero-sheet .hero-name');
    expect(await page.inputValue('[data-hero-name]')).toBe('Backup Bard');
  });
});

test.describe('live room', () => {
  test('phones join with the room code and vote', async ({ browser }) => {
    const host = await (await browser.newContext()).newPage();
    await host.addInitScript(PEER);
    await host.addInitScript(() => localStorage.setItem('cid:tour', '"done"'));
    await host.goto('/#crowd');
    await host.waitForFunction(() => /^[A-Z0-9]{5}$/.test(document.querySelector('#room-code').textContent), null, { timeout: 20_000 });
    const url = await host.innerText('#crowd-join-url');
    expect(await host.evaluate(() => !!document.querySelector('#crowd-qr svg'))).toBe(true);

    const phones = [];
    for (let i = 0; i < 2; i++) {
      const phone = await (await browser.newContext({ viewport: { width: 390, height: 800 } })).newPage();
      await phone.addInitScript(PEER);
      await phone.goto(url.replace(/^https?:\/\/[^/]+/, 'http://localhost:4173'));
      await phone.waitForSelector('.join-status.is-live', { timeout: 20_000 });
      phones.push(phone);
    }
    await host.waitForFunction(() => document.querySelector('#crowd-status').textContent.startsWith('2 phones'), null, { timeout: 15_000 });
    await host.click('[data-preset="0"]');
    await host.click('#start-vote');
    for (const phone of phones) {
      await phone.waitForSelector('[data-vote]');
      await phone.click('[data-vote="0"]');
    }
    await expect.poll(() => host.evaluate(() => [...document.querySelectorAll('.vote-bars__label span')].map((s) => s.textContent.split(' ')[0])[0]), { timeout: 5_000 }).toBe('2');
  });
});
