// Test-only hook: exposes app modules to the test suite as window.__t.
// tests/server.mjs adds it to index.html. It is never part of a build.
import { generateHero } from './hero.js';
import { roll } from './dice.js';
import { buildEncounter, xpMultiplier, XP_THRESHOLDS, findEncounter } from './encounters.js';
import { partySettings } from './party.js';
import { generatePlace } from './places.js';
import { data } from './data.js';
import { startFight } from './run.js';
import { makeRidiculous } from './ridiculous.js';
window.__t = { generateHero, roll, buildEncounter, xpMultiplier, XP_THRESHOLDS, partySettings, generatePlace, data, startFight, findEncounter, makeRidiculous };
