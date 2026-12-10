# Rain Spider

A rainy night on an empty arcade street in old Guangzhou. Something is coming out of the fog: a huntsman spider the width of the road. Tap it and a slipper flies at it. Each hit pushes it back a little; twenty hits and it retreats into the fog. Let it reach you and it lunges, which costs one of your three lives.

Act two moves to a second-floor balcony across the street. The spider crawls along the opposite eave, drops on a silk thread and swings while it lowers itself to your eye level. The slipper takes a moment to fly over and does not follow it, so you aim where the swing will be. Sixteen hits snap the thread and it falls back onto the street; your remaining lives carry over from act one.

**[Play online](https://aliceljy.github.io/playground/rain-spider/)**

A sample, made to see whether a 2D web game built from AI-generated stills can keep the look of a film concept frame. A full game, both acts, takes about a minute. It plays on phones (portrait), unfolded foldables and desktop.

## Controls

- Tap or click where the spider is. A tap made while the arm is still recovering is kept and thrown as soon as it can be.
- It sometimes skitters sideways; a slipper already in the air then misses, and the screen says 躲开了 ("dodged").
- The 声音 ("sound") button at the upper right switches sound on and off.
- 直接玩第二幕 ("play act two") on the title screen, and 只打第二幕 ("act two only") on the end screen, start straight on the balcony.

## How it is built

- Every picture is generated: two street plates and two balcony plates (portrait and landscape each), the spider walking, lunging and hanging, and the slipper. The balcony plates were made with the street plate as the reference, so both acts look like the same street. The spider and slipper were made on a flat green screen and keyed by `tools/prep_assets.py`, which also grades the spider for night light.
- The rules live in `src/core.js` (act one) and `src/act2.js` (act two) with no drawing code, so they run in Node. Act one: distance in metres, a pinhole camera, the body as an ellipse, sideways wander and skitters, lunge and recovery. Act two: a pendulum whose thread lengthens, a swing capped to the screen width, slippers that land where you tapped after 0.3 s.
- Drawing uses a 2D canvas. The walk is the still cut into vertical strips whose outer strips (the legs) lift in turn. Rain, splashes, lamp glow and flicker, fog, lightning, the wet-road reflection and grain are drawn in code; sound is synthesised with WebAudio.
- Tests: `node --test tests/*.test.cjs` plays whole acts with autopilots (idle, precise, leading, ordinary, sloppy) and checks both sides of the difficulty, and that leading the swing pays. `tools/browser-check.cjs` taps through both acts in a phone-sized browser.
- Fixed views: `?view=far`, `?view=hero`, `?view=hit`, `?view=lunge`, `?view=won`; act two `?view=a2crawl`, `?view=a2hang`, `?view=a2hit`, `?view=a2lunge`, `?view=a2won`. Hooks: `window.__PLAYTEST__`, `window.__rainSpider`.

## Run locally

```bash
python3 -m http.server 8765
# open http://127.0.0.1:8765/rain-spider/
```

## Who it's for, AI assets

- Who it's for: Anyone curious whether a phone game made from AI pictures can look like a film still; Guangzhou folks will recognise the arcade street and the slipper.
- AI assets: The street and balcony plates, the three spider poses and the slipper in `assets/` were generated with Gemini; rain, fog, lights, reflections, effects and sound are code; code written through human–AI collaboration.

© AliceLJY (GitHub @AliceLJY). Terms are in the repository [`LICENSE`](../LICENSE).
