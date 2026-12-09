# Xiaoju at 4 AM

[中文版](README_CN.md)

It is a little after four in the morning and Xiaoju, the ginger cat, is standing next to your face, meowing louder each time. Get up, go to the dark kitchen and pour kibble into the bowl with one thumb: the more you tip the bag, the faster it pours and the wider it scatters; pour too slowly and Xiaoju yowls harder, and when he is really hungry he stands up and paws at the bag. Halfway through, Sanhua, the calico asleep on the sofa, smells the food and comes in (if the noise wakes her she comes sooner, and already cross), and a second bowl goes down for her: now both bowls have to reach the line. Sanhua stretches on the sofa first, and her bowl goes down right away, so you can pour some in before she arrives. Whichever cat has less goes after the other one's bowl; as the temper meter rises, the one pushed aside hisses, then arches its back with its fur up, then swats, and when tempers run out the two of them leap at each other and tumble, the bowls go flying and the round is lost. Tap a cat to stroke it and it calms down for a while. Fill both bowls and they eat side by side, then Xiaoju comes back to rub against you and Sanhua licks out what Xiaoju left, while you go back to bed.

This is the first toy in the playground made with Unity, and an experiment: build a game in Unity, export it for the web from the command line, drop it into this repo, and play it in a phone browser.

## How to play

- **Press in the dashed box below the bowl and drag down** to tip the bag and pour; the further you drag, the faster it pours and the wider it scatters. Let go and the bag stands back up.
- **Press and drag sideways** to move the bag. The mouth faces left and kibble leaves it moving down and to the left, so hold the bag above and to the right of the bowl.
- While your thumb is down, a dotted arc shows where the kibble will land, ending in a ring: green in the bowl, orange on the red mat, red on the floor. The more you tip, the bigger the ring.
- When Xiaoju comes over to rub your leg the bag shakes; better to stop pouring for a moment.
- **Tapping a cat strokes it** (tap on the cat, not in the dashed box); the bag stands up while your hand is busy. Stroke Xiaoju when he is pawing the bag and he sits back down; stroke whichever cat is raiding the other's bowl and it goes back to its own bowl and leaves the other alone for a few seconds. Sanhua has a temper: stroke her again too soon and she hisses at you.
- Once Sanhua is in, moving the bag left carries it back over her bowl (the pink-rimmed one) and moving it right brings it back over Xiaoju's. The second bar at the top changes from "Sanhua asleep" to "temper", and the bottom left shows both bowls.
- Every so often Xiaoju trots round to the right of the bowl, stares into it, and a second or so later sticks his head in to sniff. Stop pouring (or pour only into the front left of the bowl): kibble that lands on his head bounces out onto the floor and makes him jump and yowl at you, and the landing ring turns purple when it is over his head.
- Keyboard: ← → move the bag, hold ↓ or Space to tip it.
- The two bars at the top show how loudly Xiaoju is yowling and how close Sanhua is to waking (after she comes in, how close the two are to a fight). Bottom left is the kibble in the bowl, bottom right is how much you spilled.

Made for a phone held upright, one thumb, sound off: Xiaoju's meows come with an open-mouth face and a speech bubble, each kibble that lands on the floor sends out a ring, and Sanhua's "Zzz" turns into "...?" and then a hiss.

## How it is made

- Unity 6000.3.30f1, built-in render pipeline, Web platform (WebGL 2). The whole scene is built in code at runtime from primitives and generated meshes (the bowl is a lathe, kibble are noisy little polyhedra, the bag and furniture are rounded boxes); the floorboards, plaid pyjamas, quilt, bag print and ripples are textures drawn in code.
- Every piece of kibble is a PhysX rigid body that bounces, rolls and jumps out of the bowl. Physics is stepped by script at 1/60 s, so tests can fast-forward synchronously.
- Xiaoju and Sanhua reuse the layers from [Fur All Over My Hand](../lumao/) as camera-facing cards; changing expression only replaces the head region.
- Walking, the arched-back hiss, paw swats, the two-cat tussle and Sanhua's wake-up stretch are animation frames (round 4): each action is a Grok image-to-video clip started from the cats' standing layers, keyed, registered to the standing pose and loop-cut with the video2dsprite tool from [agent-sprite-forge](https://github.com/0x0funky/agent-sprite-forge), then packed into atlases (colour as JPEG, alpha as greyscale PNG, decoded at runtime). Walking advances frames by distance walked, one cycle per measured stride, so the paws do not slide. The still cat layers are decoded the same way now, which saves more than 2 MB of download.
- The Chinese interface (bars, speech bubbles, hints, result cards) is HTML laid over the canvas: showing Chinese inside Unity's web player would mean shipping a font of several MB, while HTML uses the phone's own fonts. Unity hands the page its state and the screen positions of both cats' heads every frame.
- Unity's own compression is switched off (GitHub Pages gzips the files itself) and build files are named by content hash.

The Unity project itself (with a Library folder of several GB) is not in this repo; it lives on the author's external drive. `unity/` is a read-only mirror of the C# sources, shaders, web template and build script, overwritten on every build. `index.html` and `Build/` are the build output and are published as they are.

## Run locally

```bash
cd xiaoju-4am && python3 -m http.server 8981 --bind 127.0.0.1
```

Open `http://127.0.0.1:8981/`. Build-output check: `node --test tests/*.test.cjs`. Browser acceptance: `NODE_PATH="$(npm root -g)" node tools/browser-check.cjs <output-dir>` (add `--chrome` to use the local Chrome with a real GPU).

Fixed views: `?view=hero` (opening, Xiaoju mid-meow), `pour` (pouring), `eat` (after a win, both cats eating), `wake` / `fight` (the cats fighting, bowls knocked over), `end` (result card), `arrive` (Sanhua has just reached her bowl), `duo` (pouring with both bowls down), `steal` (Sanhua raiding Xiaoju's bowl), `steal2` (Xiaoju raiding Sanhua's bowl), `paw` (Xiaoju pawing the bag), `pet` (stroking Xiaoju). `?seed=n` changes the seed, `?auto=good|hand|reckless|slow` lets the autopilot play in real time, `?dbg=1` shows frame rate and renderer. Spec in [SPEC.md](SPEC.md) (Chinese), verification notes in [VERIFICATION.md](VERIFICATION.md) (Chinese). Round 4 adds `stretch` (Sanhua's wake-up stretch), `walk` / `shwalk` (Xiaoju / Sanhua walking), `stage1` / `stage2` / `stage3` (temper low: hiss / mid: arched back / high: paw swats), `tussle` (the two cats tumbling) and `flee` (Xiaoju running off after the fight).

## Who it's for, AI assets

- Who it's for: cat people, especially anyone who has been woken at 4 AM by a cat standing on their face, poured kibble in the dark and tried not to wake the other cat.
- AI assets: the Xiaoju and Sanhua layers come from [Fur All Over My Hand](../lumao/) and are AI-generated; the round-4 animation frames (both cats walking, hissing with an arched back, swatting, the two-cat tussle, Sanhua's stretch) are Grok image-to-video clips started from those layers and keyed and packed locally; the sources and prompts are kept on the author's machine in `art-r4/` (Xiaoju by Codex and Sanhua by Gemini from photos of the author's own cats, expressions by Grok editing only the head; details in that README). The head-down eating pose (also used when he sniffs the bowl) was redrawn on 2026-12-09 by Gemini on the web, using the lumao Xiaoju standing pose as the reference image, on a green background cut out locally; the same day, in the third round, three more were made the same way: Sanhua eating and Sanhua swatting and hissing (reference: the lumao Sanhua standing pose), and Xiaoju standing up to paw the bag (reference: the lumao Xiaoju standing pose). The meows and the hiss are not AI-generated: they are the public-domain / CC0 cat recordings from Wikimedia Commons already used in lumao. The room, furniture, person, bowl, kibble and bag are primitives and generated meshes, textures are drawn in code, and the kibble clatter, bag rustle, purr, crunching and the bonk of kibble on his head are synthesised in code. Gameplay and code were made by a person working with AI (this version's spec, Unity code, web interface and tests were written by Claude Code; only "woken by Xiaoju at a little after four asking for food" and "more interaction between you and the cats and between the cats, like fighting over food" are the author's own ideas, the rest are AI proposals waiting for the author to play and revise).
