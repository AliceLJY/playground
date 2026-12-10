# Rain Spider

A rainy night in a block of old Guangzhou arcade houses. You start under the arcade and the walkway will not end: you walk the same stretch again and again. Each stretch either looks exactly as it should, or one thing is off — the ceiling tube is red, a shutter is half up, there is a slipper on the floor that was not there, eight eyes catch the light under a shutter. Something off: turn back. Nothing off: walk on. Six right calls in a row and you come out on the street corner; one wrong call and you are back at the start, and the screen tells you what you missed (or that nothing had changed). Walk out without a single miss and the herbal-tea uncle slips you a bottle of red tincture: one more life.

On the street corner, something is coming out of the fog: a huntsman spider the width of the road. Tap it and a slipper flies at it. Each hit pushes it back a little; twenty hits and it retreats into the fog. Let it reach you and it lunges, which costs a life.

Act two moves to a second-floor balcony across the street. The spider crawls along the opposite eave, drops on a silk thread and swings while it lowers itself to your eye level. The slipper takes a moment to fly over and does not follow it, so you aim where the swing will be. Sixteen hits snap the thread and it falls back onto the street; your remaining lives carry over.

Act three is on the rooftop: it has climbed up and hides behind the laundry on the poles. The city glow is behind the washing, so whatever stands behind a piece shows through. Tap the piece it is behind and a slipper goes through the cloth into it; find it six times and it jumps off the roof. Each round has a clock: run out and it bursts out at you. A wrong piece takes time off the clock and startles it into another piece, so tapping at random does not help. What gives it away gets harder: first its shadow with all its legs, then the other pieces show shadows too (a hanger, a pot, a bucket, a broom), and last there is no shadow at all: its piece hangs still while the wind moves the others, and a few leg tips show under the hem.

**[Play online](https://aliceljy.github.io/playground/rain-spider/)**

A sample, made to see whether a 2D web game built from AI-generated stills can keep the look of a film concept frame. The arcade takes one to two minutes, the three fights about two. It plays on phones (portrait), unfolded foldables and desktop.

## Controls

The arcade:

- Desktop: move the mouse (or A / D, ← / →) to look around; W or ↑ walks on, S or ↓ turns back.
- Phone: drag a finger to look around; tap the arrow on the floor to walk on, or the "something's off, turn back" button at the bottom.
- The lamps under the title count your right calls in a row. On a phone you see about a third of the stretch at a time, so some odd things only show if you look round.

Fighting:

- Tap or click where the spider is. A tap made while the arm is still recovering is kept and thrown as soon as it can be.
- It sometimes skitters sideways; a slipper already in the air then misses, and the screen says "dodged".
- On the rooftop, tap a piece of laundry to throw at it. The bar at the top is the round's clock, the lamps below count your finds. An upright phone hangs four pieces, wider screens five.
- The sound button at the upper right switches sound on and off.
- "Skip the arcade, straight to the fights", "play act two" and "play act three" on the title screen, and "act two only" and "act three only" on the end screen.

## Spec (one page)

- In one line: you learn what one stretch of arcade looks like, then catch what is off about it, again and again, until you are out; then you drive the thing that is behind it back into the fog. Main aesthetics: discovery (the arcade) and challenge (the fights). Where it is played: a phone, mostly with the sound off, one hand, about three minutes. It is an arc, not a loop: the check is whether a stranger gets out of the arcade on a first visit and can say what was off.
- Why the arcade loop: the six-place walk before it (26118df) passed the playground fun check on clarity but failed on decisions: every exit was free and every pick-up was free, so "take everything" was always right and the places were scenery. Here every step is a call with information behind it, looking around is the main action, and knowing what a Guangzhou arcade looks like helps. The anomaly-hunt loop is a genre mechanic (walk on if nothing is off, turn back if something is, a wrong call resets); nothing else of any particular game is used.
- Rules (`src/corridor.js`): six right calls in a row to get out; the first stretch, and the stretch after every reset, is plain; afterwards a stretch is odd half the time, never more than two plain or three odd in a row; tiers are about what an upright phone shows: tiers 1 and 2 are on screen from where you stand (tier 1 big and bright), tier 3 is off to one side and needs a look round; the first call gets tier 1, the second and third tiers 1–2, then any; no odd thing repeats within one walk-out and unseen ones come first; a clean walk-out adds a life, up to four.
- Fifteen odd things. Tier 1: the ceiling tube red, the tactile strip red, an egg sac at a pillar's foot. Tier 2: the far end gone dark, a spider hanging at the far end, a slipper on the floor, rain falling upward, the walkway mirrored. Tier 3 (look round): a shutter half up, the meter box stuffed with silk, a red sheet on a pillar, eight eyes under a shutter, the street lamp cold blue, a palm-sized huntsman on a pillar, threads between two pillars. Drawn in code over the still: the walkway mirrored, the ceiling tube red, a spider hanging at the far end, rain falling upward, a slipper on the floor, the street lamp turned cold blue, the yellow tactile strip turned red, the far end gone dark, threads across the gap between two pillars, eight eyes under a shutter. Cut from edited copies of the still: a shutter half up, the meter box open and stuffed with silk, an egg sac at a pillar's foot, a red sheet on a pillar, a palm-sized real huntsman on a pillar.
- How the edited ones are kept honest: Gemini was asked to change one thing and keep the rest (the local-edit template from the prompt library), and `tools/make_patches.py` keeps only what really changed: the difference to the original is blurred, thresholded, limited to a box, and saved as a small RGBA patch the game draws over the untouched still. Outside the patch the picture is the original, so the player never sees a difference that is not the intended one.
- Acts one and two: unchanged from 26118df (`src/core.js`, `src/act2.js`).
- Act three (`src/act3.js`): six finds to win; four or five pieces a round (four at most on an upright phone); clocks of 5.6, 5.2, 5.2, 4.8, 4.8 and 4.4 s; a wrong piece costs 1.5 s and it moves to another piece (never the one it left); rounds 1–2 show its shadow with legs, rounds 3–4 add decoy shadows behind two or three other pieces, rounds 5–6 show no shadow, only its piece hanging still and leg tips under the hem; running out of clock costs a life, and lives carry over from act two.
- Honest about act three: the autopilots show that tapping at random or in a hurry loses (one to three wins in ten), while looking until you see it wins about nine in ten; but guessing in the last second and never guessing come out about even, so this act is a timed hunt that rewards a good eye, not a risk-versus-reward choice. How long a player takes to see each kind of tell is an assumption (0.5, 1.6 and 2.6 s), not a measurement.

## Checks (all automated)

1. Rules (`tests/corridor.test.cjs`, 300 seeds): the first stretch is always plain and a perfect eye gets out in exactly six calls with a fourth life; a wrong call resets to zero, the next stretch is plain, and the message names what was missed (saying which side and that you must turn, for tier 3) or says nothing had changed; the first three calls only bring things in view on a phone without turning; never more than two plain or three odd stretches in a row, and early odd ones are tier 1–2; all fifteen odd things turn up and none repeats within one walk-out; a player who spots tier 1/2/3 things 95/80/60% of the time and imagines one 6% of the time gets out in at least 90% of runs with a mean of 7–20 calls and makes mistakes in 30–95% of runs; walking straight on never gets out, nor does turning back every time.
2. Fights (`tests/core.test.cjs`, `tests/act2.test.cjs`): as before — both sides of the difficulty, leading the swing pays, lives carry over. Act three (`tests/act3.test.cjs`, 200 seeds): doing nothing loses to three bites; a perfect eye finds it six times unbitten; an ordinary player wins at least 85%, a shaky one 40–85% and is really bitten; random and hurried tapping win at most 25%, far behind looking first; tells get harder in the order shadow, decoys, stillness; a wrong piece costs clock and it moves, never back to the piece it left; it bursts out only when the clock runs out; lives carry over. Calibrated against six broken rule sets (no move after a miss, a very long clock, tells that never get harder, no clock cost for a miss, allowed to stay put, never bursting out); each turns tests red.
3. Browser (`tools/browser-check.cjs`, phone 390×844): the rule is on screen at the start; dragging turns the view; turning back on a plain stretch is wrong and says so, with a big word in the middle; walking on shows the stretch number big; walking past an odd thing resets and names it; turning back at an odd thing counts; six right calls start the street fight; both fights; the end card counts misses in the arcade; again restarts the arcade; a clean keyboard-only walk brings four lives; on a phone without turning, each of the eight things the first three calls can bring changes at least 150 px in view; for each of the fifteen odd things, the fixed view differs from the plain view near where it is, the five patches change nothing outside their box, and the rain really goes up; act two leads into act three with the lives carried over, a wrong piece on the roof says it moved, six finds win and the end card counts misses on the roof; on a phone all three tells show (the same fixed view drawn with and without what shows through the cloth: only its piece changes in the first rounds, its piece and at least two decoys in the middle, and in the last only leg tips under its hem), and this item turns red when the shadow is drawn fully transparent; the skip-to-fights path, act three from the cover, act two from the cover, cover buttons on a 390×664 phone, frame time, no page errors.
4. After the first playtest ("walking on never goes anywhere, it keeps saying I got it wrong"): a tier-1 shutter needed a look round on a phone and the mirrored walkway is hard to see in the middle of a portrait screen, so walking straight on was judged wrong. Reproduced by counting changed pixels on a phone without turning (the shutter: 0), then re-tiered; the two new rule tests turn red on the old rules. The rule tests were also calibrated against broken rules — first stretch odd, long plain runs allowed, the miss message without the name, no tier ramp, no clean-run bonus, almost every stretch odd, the reset stretch odd — and each turns at least one test red. The pixel check turns red when the patches are drawn 3% off.
5. Not covered: a real phone in the hand, sound, and whether a stranger finds the tier-3 ones fair; those need a person.

## How it is built

- Every picture is generated: the arcade and street-corner stills, two street plates and two balcony plates (portrait and landscape each), the spider walking, lunging and hanging, the slipper, and five edited copies of the arcade still for the odd things. The spider and slipper were made on a flat green screen and keyed by `tools/prep_assets.py`, which also grades the spider for night light.
- The rules live in `src/corridor.js` (the arcade loop), `src/core.js` (act one) and `src/act2.js` (act two), with no drawing code, so they run in Node.
- Drawing uses a 2D canvas. Rain, splashes, lamp glow and flicker, fog, lightning, the wet-road reflection, grain and the code-drawn odd things are drawn in code; sound is synthesised with WebAudio.
- Fixed views: the rooftop `?view=a3shadow`, `?view=a3legs`, `?view=a3still`, `?view=a3hit`, `?view=a3lunge`, `?view=a3won` (add `&ghost=0` to hide what shows through the cloth, for checks only); the arcade `?view=c-first`, `?view=c-plain`, `?view=c-wrong`, and `?view=c-<odd>` for each odd thing (`mirror`, `redtube`, `shutter`, `hang`, `rainup`, `slipper`, `lampblue`, `meterbox`, `eggsac`, `redpaper`, `tactile`, `darkend`, `silk`, `eyes`, `smallspider`; it turns to face it, add `&look=0.5` to choose); fights `?view=far`, `?view=hero`, `?view=hit`, `?view=lunge`, `?view=won`; act two `?view=a2crawl`, `?view=a2hang`, `?view=a2hit`, `?view=a2lunge`, `?view=a2won`. Hooks: `window.__PLAYTEST__`, `window.__rainSpider`.

## Run locally

```bash
python3 -m http.server 8765
# open http://127.0.0.1:8765/rain-spider/
node --test tests/*.test.cjs
NODE_PATH="$(npm root -g)" node tools/browser-check.cjs http://127.0.0.1:8765/rain-spider/ /tmp/rain-spider-check
```

## Who it's for, AI assets

- Who it's for: Anyone curious whether a phone game made from AI pictures can look like a film still; Guangzhou folks will recognise the arcade and the slipper, and have an edge in spotting what is off.
- AI assets: The arcade and street-corner stills, the street, balcony and rooftop plates, the six pieces of laundry (one green-screen sheet split by `tools/prep_roof.py`), the three spider poses, the slipper and the five edited arcade stills in `assets/` were generated with Gemini; rain, fog, lights, reflections, the code-drawn odd things, the laundry swaying, the backlight and shadows, effects and sound are code; code written through human–AI collaboration.

© AliceLJY (GitHub @AliceLJY). Terms are in the repository [`LICENSE`](../LICENSE).
