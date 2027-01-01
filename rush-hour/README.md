# Rush Hour, Employee Edition

A one-thumb portrait phone game. You leave home at 08:12 with three breakfasts and must clock in by nine: slide away from backpacks as their owners turn round, grab the shared bike whose saddle is stuck at the bottom, guess which lift lands first, then storm up twenty-eight floors. Every time somebody blocks you a grievance star lights up, and breakfast is your health; the lotus-wrapped sticky rice always goes last. A run takes one to two minutes and all three levels are open from the start. The game's text is in Chinese.

- Spec, numbers and acceptance list (Chinese): [SPEC.md](SPEC.md)
- Rules (no canvas, run in Node): `src/rules.js`. Drawing: `src/paint.js`, `src/places.js`, `src/hud.js`. Sound: `src/sound.js`. Page layer: `src/main.js`
- Watch it play itself: `?demo=1`
- Record frame by frame: open `?demo=1&manual=1` in a 1080×1920 viewport and call `__rush.frame(i, 30)` for i = 0, 1, 2… until it returns `done: true`
- Tests, in this folder: `node --test tests/*.test.cjs`
- Simulated players: `node tools/autoplay.cjs`
- Real-browser check: `NODE_PATH="$(npm root -g)" node tools/browser-check.cjs <url-of-this-folder/> <out-dir>`
- Single file: `node tools/build-single.cjs`

## Who it's for, AI assets

- Who it's for: anyone who has been squeezed, overtaken and then told the meeting moved online.
- AI assets: no AI-generated images, models, motion or audio; everything is drawn and synthesised in code. The code was written by a person working with AI.
