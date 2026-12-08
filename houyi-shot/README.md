# Jiaozhen Myths · Hou Yi Shoots the Sun (game)

Ten suns hang in the sky and Little Coal draws the bow for Hou Yi. Three levels, each one bumps into a real reason why you cannot shoot down the Sun: the arrow never leaves Earth; aiming straight at the Sun makes you miss; and getting close takes Venus gravity assists, the way the Parker Solar Probe did it.

It is the game version of the short video *Jiaozhen Myths 01 · Hou Yi*, using that episode's sourced numbers.

## One-page spec

- **Experience**: drag back from Little Coal and let go to fire, then run into three counter-intuitive results yourself. Main aesthetics are challenge and discovery (MDA). Most visitors play on a phone, muted, for three to five minutes.
- **One input**: drag and release. The shot goes opposite to the drag, and a longer drag means more speed. At each Venus flyby you drag an aim point to pass in front of or behind Venus, and choose how close.
- **Arc, not loop**: one run through three levels plus a verdict page. The check is whether a first-time player finishes and can retell the three facts. Level 3 can be replayed for stars.
- **Knowledge must bear load**: the three rules live in [knowledge.json](knowledge.json), each with statement, simplification, common misconception, source, mechanic and verification. The tests pit an informed autoplayer against one that follows the recorded misconception, on the same seeds, and the gap must show; a control that only changes seeds must show almost no gap. The idea comes from the `groundTruth` check in [HKUDS/Game-Anything](https://github.com/HKUDS/Game-Anything) (MIT). Only the criterion was borrowed; nothing was installed.
- **Palette** (sRGB): space `#081d2c → #102348`; sun `#fff7dc → #ffc857 → #ff8f4a`; caption pill `rgba(6,20,40,.72)`; gold `#ffd98a`, cyan `#8fd8e6`, right-answer green `#7be0a0`, wrong-answer coral `#ff7a6b`. Same look as the video.
- **Layout**: logical canvas 1080×1920 portrait, scaled to fit. Level 1 pins the launch point near y≈1250 and fits the trajectory into y 380–1250. Levels 2 and 3 put the Sun at (540, 820) and Earth 460 px below; distance is drawn on a square-root scale (solar surface at 50 px).
- **Performance**: plain Canvas 2D, no WebGL.

### Acceptance

| # | Item | Where | Threshold |
|---|---|---|---|
| 1 | Bow shot straight up reaches about 510 m, at 45° lands about 1 km away | `tests/physics.test.cjs` | 0.49–0.53 km; 0.9–1.1 km |
| 2 | Escape speed 11.19 km/s; 11.1 falls back, 11.3 escapes | same | exact |
| 3 | The god-bow hits the Sun when fired against Earth's motion, and leaves the solar system when aimed at the Sun | same | exact |
| 4 | Passing in front of Venus lowers perihelion every time, passing behind raises it; perfect play reaches 5.5–6.1 million km | same | first five flybys |
| 5 | Ablation: informed pass rates ≥0.95/0.95/0.9; without K1 or K2 the matching level drops to 0, without K3 level 3 drops below 0.2; removing one rule leaves the other levels alone | same, 300 runs each | as listed |
| 6 | Control: seeds only, gap ≤0.05 per level (≤0.08 for the K3-misconception group) | same | as listed |
| 7 | First minute: after tapping Start, the first drag fires a shot without reading anything | `tools/browser-check.cjs` | all three viewports |
| 8 | Every button sits fully inside the phone viewport and is at least 36 CSS px tall | same (390×664, 412×700, 1280×800) | all |
| 9 | Real taps play through all three levels for two stars or more and reach the verdict page, with no page errors | same | all |
| 10 | The level 1 result card reports both peak height and landing distance; the bow's limit is computed, so it never contradicts the line above | `tests/text-l1.test.cjs` | 24 angle and power combinations |
| 11 | Wrapping: no line starts with punctuation, numbers stay with their units | `tests/text-wrap.test.cjs` (fake glyph widths, 8 to 26 em) | all |
| 12 | When level 3 ends before the seventh flyby, the result card counts the flybys that happened | `tests/text-l3.test.cjs` | 1 to 7 |
| 13 | Result cards and the Venus close-up never cover the "Earth carries you this way" label (it is skipped when they would) | `tools/browser-check.cjs` via `window.__houyi_layout` | four spots, three viewports |
| 14 | Venus close-up: a press outside the panel does not spend a flyby; the caption says to hold and drag the yellow dot and that passing in front slows you (consistent with K3); the dot is at least 20 px in radius with an outline | `tools/browser-check.cjs`, `tests/text-flyby.test.cjs` | three viewports |
| 15 | At least 20 logical px between a result card and the button under it; proper names (Venus, Parker probe, escape velocity and so on) are never split across lines | `tools/browser-check.cjs`, `tests/text-wrap.test.cjs` | all |

## Run locally

```bash
cd playground && python3 -m http.server 8765 --bind 127.0.0.1
```

Open `http://127.0.0.1:8765/houyi-shot/`. Tests: `node --test tests/*.test.cjs` in this folder. Browser check: `NODE_PATH="$(npm root -g)" node tools/browser-check.cjs http://127.0.0.1:8765/houyi-shot/ <shots-dir>`.

Fixed views: `?view=l1`, `l2`, `l3`, `flyby` (first Venus flyby of level 3), `end`. Playtest hook `window.__PLAYTEST__`, plus `window.__houyi.fire(speed, angle)` and `pass(side, altitude)`.

## What is simplified

- Level 1: planar two-body gravity, inverse square, no air drag, no Earth rotation.
- Levels 2 and 3: planar heliocentric two-body, Earth and Venus on circular orbits. Leaving Earth simply adds the excess speed to Earth's orbital velocity. A Venus flyby only rotates the relative velocity (patched conics), and Venus is assumed to be back at the crossing point each time (Parker achieved this with precise timing).
- The level 2 god-bow (32 km/s) and the level 3 budget (12.5 km/s) are game values, not Parker's real launch figures. Under these simplifications, seven perfect front-side flybys reach about 6.0 million km, close to Parker's 6.1 million km.
- Solar-system distances are drawn on a square-root scale, so orbits do not look like textbook ellipses.

## Who it's for, AI assets

- Who it's for: people who watched the Jiaozhen Myths video and want to try it themselves; anyone who has asked "why not just throw the trash into the Sun".
- AI assets: the three Little Coal pose SVGs are the author's own character art; the Sun, Earth, Venus, starfield and arrow are drawn in code; there is no sound. Game design, physics and code were done by a person working with AI.
