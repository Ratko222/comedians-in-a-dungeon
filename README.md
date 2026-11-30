# Comedians in a Dungeon

Companion app for **Comedians in a Dungeon**, a live comedy D&D show: comedians play, a DM runs the game, and the audience shouts, votes and rolls along.

**Live app:** https://ratko222.github.io/comedians-in-a-dungeon/

## What it does

| Tab | For |
| --- | --- |
| **Run** | The DM's phone during the show: initiative, tap-to-change HP, conditions, one-tap monster attacks, legendary actions, monster spell slots, undo, Ask the dice, wild magic, Roll for it, the show clock, a show recap to post afterwards |
| **Search** | Every spell, monster, item and rule from the D&D 5e SRD |
| **Hero** | Ready-to-play characters you can edit and level up, exported as a classic 5E character sheet, a plain-English sheet for comedians who have never played, or the official 5E sheet filled in |
| **Encounters** | Fights balanced for the party, with a “Make it ridiculous” reflavour |
| **Story** | Adventure outlines and a one-hour bar-show plan with crowd prompts |
| **Places** | Taverns, towns, dungeons, wilderness and NPCs |
| **Dice** | Every die, advantage and disadvantage, any expression (`2d6+3`, `4d6kh3`, `d%`) |
| **Crowd** | QR code for audience phones, live votes, crowd rolls, applause meter, printable audience cards |
| **Settings** (gear) | The house book: every line the app uses, editable per device and shareable with the cast. Back up a device to one file and restore it on another |

Audience phones join by scanning the QR code (or typing the room code at `join.html`). They connect straight to the DM's device over WebRTC with [PeerJS](https://peerjs.com/): no accounts, no server of our own.

## Run it locally

No build step is needed to develop: the app is plain ES modules.

```sh
npm start            # serves app/ at http://localhost:8000
```

## Build

```sh
npm install
npm run build        # dist/: minified, cache-safe file names, service worker for offline use
npm run offline      # dist-offline/comedians-in-a-dungeon.html: one file, works with no internet
```

## Tests

```sh
npm install
npx playwright install chromium
npm test             # end-to-end checks in a real browser: rules, dice, hero editor, PDFs, run sheet, backup, live room
```

The live-room test runs its own PeerJS broker, so it needs no internet. The official-sheet test only runs if you point `CID_OFFICIAL_PDF` at your copy of the sheet. GitHub Actions runs the tests on every push and pull request, and only publishes when they pass.

Pushing to `main` tests and builds `dist/` and publishes it to GitHub Pages (`.github/workflows/pages.yml`). Any other static host works too: upload the contents of `dist/`.

## The official character sheet

Export can fill in the official fillable 5E character sheet (`5E_CharacterSheet_Fillable.pdf` from Wizards of the Coast). That PDF only allows copying for personal use, so it is not included here: load your own copy once in Settings → Character sheet. It is kept in that browser only, and Export PDF on the Hero tab then fills its form fields (stats, saves, skills, attacks, proficiencies, features and the spell page). The fields stay editable.

## Editing the lines

Every joke, name and table line lives in [`app/data/house.json`](app/data/house.json), the *house book*. Each line can carry:

- `by`: who wrote it (initials, “Show 1”)
- `tone: "bar"`: only used when Settings → Tone is set to Bar
- `cut`: why it was cut (it stays in the file so it can be restored)
- `was`: what it said before an edit

Three ways to change them:

1. **On a device:** Settings → Lines. Changes stay on that device; export a file to share them.
2. **For the whole cast:** keep a Google Sheet with columns `table, text, by, tone, cut`, publish it as CSV (File → Share → Publish to web), and paste the address into Settings → Shared list. Every device taps Refresh.
3. **For everyone, permanently:** edit `app/data/house.json` and push.

Tapping any generated line in the app offers Love / Cut / Edit. Settings collects what was loved and cut during shows, and keeps the crowd's answers from each show for “Last time on…” callbacks.

## Project layout

```
app/                 the app (open app/index.html through a local server)
  index.html         DM's app
  join.html          audience phone page
  js/                modules (main.js is the entry point)
  data/              rules.json, compendium-*.json (SRD), house.json (the house book)
  assets/            art and icons
tools/               build scripts
tests/               end-to-end tests (Playwright)
```

## Visit counts

The published site counts visits, installs (visits from the installed app show as `/ (installed app)`, plus an `install` event) and downloads (`download-sheet-classic`, `download-audience-cards`, `download-recap` and so on) with [GoatCounter](https://www.goatcounter.com). It sets no cookies and never sends file or hero names. Counts only come from `ratko222.github.io`: local copies, tests and the offline file send nothing, and anyone can switch counting off in Settings → Visit counts. The dashboard is at https://comedians-in-a-dungeon.goatcounter.com; to use your own, change `SITE` and `HOSTS` in `app/js/analytics.js`.

## Licence

The app's code and the house book are released under the [MIT License](LICENSE).
The SRD rules data and the bundled libraries keep their own licences, listed below and in [NOTICE.md](NOTICE.md).

## Credits

- Rules content is from the **System Reference Document 5.1** by Wizards of the Coast LLC, licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/legalcode). Structured data comes from [5e-bits/5e-database](https://github.com/5e-bits/5e-database) (MIT).
- [jsPDF](https://github.com/parallax/jsPDF) (MIT), [pdf-lib](https://github.com/Hopding/pdf-lib) (MIT), [qrcode-generator](https://github.com/kazuhikoarase/qrcode-generator) (MIT) and [PeerJS](https://github.com/peers/peerjs) (MIT) are included in `app/js/vendor/`.
