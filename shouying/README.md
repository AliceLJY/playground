# Firefly Catch (收萤)

[中文版](README_CN.md)

A few lantern rings hang over Lingnan rooftops at night while fireflies drift past. Tap a ring the moment a firefly is inside it to catch it; keep catching and the multiplier climbs from x2 to x9. A tap near the centre counts as a perfect catch and pays half again; the occasional gold firefly pays double and adds 3 seconds.

Red sparks drift into the rings too: when a ring turns red, leave it alone, or you get burned, lose time and break the combo. Tapping an empty ring also breaks the combo.

Five levels, freely chosen on the start screen, each with its own best score:

1. **Early night (初夜)**: slow fireflies, rings stay still, sparks only after 10 s.
2. **Evening breeze (晚风)**: faster, denser fireflies; sparks after 5 s.
3. **Drifting lanterns (游灯)**: smaller rings that drift; sparks from the start, a burn costs 4 s.
4. **Sudden rain (骤雨)**: fast, zigzagging fireflies, even smaller and faster-drifting rings, fewer gold ones.
5. **Thunder night (雷夜)**: fastest and densest, smallest rings; a spark costs 5 s and an empty tap costs 1 s.

Portrait phone, one thumb, readable with sound off (green ring: tap; red ring: don't); mouse works on desktop. Sound is a code-synthesised pentatonic scale, toggled at the top right.

## Run locally

```bash
cd shouying && python3 -m http.server 8971 --bind 127.0.0.1
```

Open `http://127.0.0.1:8971/`. Tests: `node --test tests/*.test.cjs`; browser check: `NODE_PATH="$(npm root -g)" node tools/browser-check.cjs <url> <out-dir>`. No build step; `index.html` and `src/` are published as they are.

Fixed views: `?view=hero`, `?view=stress`, `?view=over`. Spec in [SPEC.md](SPEC.md), verification notes in [VERIFICATION.md](VERIFICATION.md).

## Sources

- Tapping a dot as it reaches a circle, with a combo multiplier, is a common rhythm-tap mechanic; the idea came from a screen recording of a similar game a friend showed. The look, levels, tuning and code here are our own; nothing from that game is used.
- Rooftops, fireflies and rings are all drawn in code, no images; sounds are synthesised with Web Audio.

## Who it's for, AI assets

- Who it's for: someone with a minute to kill on their phone who likes timing games.
- AI assets: no AI-generated images, models, motion or sound; everything on screen is drawn in code. The code was written by a person together with AI.
