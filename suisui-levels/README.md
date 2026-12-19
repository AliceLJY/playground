# Suisui Ping'an · Level Run

Twelve levels from the eighth day of the twelfth lunar month to New Year's Eve, each a kind of year-end chore: spring-cleaning clutter, report pages, New Year parcels, stacks of dishes, relatives' prying questions floating up as bubbles. Tap to smash, swipe to slice through, hold to charge and let go to blow a patch away. After each level pick one of three power-ups, so you smash harder as you go; levels 6 and 11 bring a big thing you have to keep hitting; the last level is a giant red paper slip with the worry you typed at the start, and smashing it says "碎碎平安". No failing, no timer, and every level is open from the start.

It is separate from [Suisui](../suisui/), the live multiplayer room: the break engine and the material-to-break table are copied from there, and nothing in `suisui/` is changed.

- Spec, level table, where the numbers come from, acceptance list: [SPEC.md](SPEC.md) (Chinese)
- Rules (no DOM, runs in Node): `src/core.js`; drawing: `src/draw.js`; page: `src/game.js`; sound copied from `suisui/src/sound.js`
- Bot play for tuning: `node tools/autoplay.cjs --seeds 20` (`--powers none` to see it without power-ups)
- Tests: `node --test tests/*.test.cjs` in this folder
- Browser check: `NODE_PATH="$(npm root -g)" node tools/browser-check.cjs <url-of-this-folder/> <out-dir>`
- Single file: `node tools/build-single.cjs`
- Third party: `vendor/dissolve-atlas.js` (MIT), see [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)

## Who it's for, AI assets

- Who it's for: anyone being chased by a pile of year-end tasks who wants two minutes of smashing on their phone.
- AI assets: no AI-generated images, models, motion or sound; every picture is drawn in code and every sound is synthesised in code; the code was written by a person working with AI.
