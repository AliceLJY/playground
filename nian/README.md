# Nian, three levels (年兽三关)

[中文版](README_CN.md)

Scare off the Nian, the beast of Chinese New Year folklore, in three short levels played back to back. Each level uses one thing the Nian is said to fear:

1. **Noise (怕响)**: firecrackers fall in time with a gong-and-drum part; tap anywhere as each reaches the gold line. The big ones marked 仓 are the heavy "cang" gong and score double; a combo lifts the multiplier to x2 and x3. A stray tap or a missed note breaks the combo.
2. **Red (怕红)**: press on the lower half of the screen and flick red paper up at the Nian. Its moves follow the music: on the big gong it flinches, on the small gong it turns, and after a cymbal roll it dashes for one beat. Hitting the lantern costs points.
3. **Fire (怕火)**: drag anywhere and the torch follows. When the small gong sounds a red band starts to light; a beat and a half later the gong lands and the claw (a column) or sweep (a row) strikes. Rocks fall with the cymbals. Three lives; red envelopes add points.

Each level runs a little over 30 seconds with a short card between levels. The last screen shows each level's score and the total, with a 再来 (again) button.

Everything on screen is drawn in code: a Spring Festival night with stars, far fireworks, curved rooftops and red lanterns; one teal, gold-maned, one-horned Nian in all three levels (it squeezes its eyes shut when hit and scowls when it attacks); firecrackers, red paper squares marked 福, a torch, claw marks, rocks and red envelopes. A one-line hint at the top says how to play the level. Portrait phone, one thumb, better with sound on. All drums and gongs are synthesised with Web Audio; nothing is loaded from outside the page. It also plays on a phone held sideways and on a desktop (click, flick and drag with the mouse), with the field as a strip in the middle, edged by a thin border. When the page goes to the background or the sound is interrupted, the level stops and waits; tap once to go on.

## Run locally

```bash
cd nian && python3 -m http.server 8973 --bind 127.0.0.1
```

Open `http://127.0.0.1:8973/`. Tests: `node --test tests/*.test.cjs`. Browser check: `NODE_PATH="$(npm root -g)" node tools/browser-check.cjs <url> <out-dir>` (plays all three levels with real touch and mouse input in four viewports and measures frame time with the CPU slowed down, about seven minutes; its two home page lines need the server started at the repository root and the URL ending in `/nian/`). The whole game is one `index.html` with no build step; it is published as it is. Spec in [SPEC.md](SPEC.md), verification notes in [VERIFICATION.md](VERIFICATION.md).

## Sources

- That the Nian fears noise, the colour red and fire is New Year folklore; each level takes one.
- The gong-and-drum part is our own, using the names of Peking opera percussion strokes (cang, tai, cai); it does not copy any existing pattern.
- Everything on screen is drawn in code, no images; sound is synthesised with Web Audio.

## Who it's for, AI assets

- Who it's for: someone scrolling on their phone around New Year with a minute and a half to kill.
- AI assets: no AI-generated images, models, motion or sound; picture and percussion are generated in code. The code was written by a person together with AI.
