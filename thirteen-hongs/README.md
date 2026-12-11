# Thirteen Hongs Waterfront

The foreign factories of Canton on the north bank of the Pearl River, around 1805: a row of Western-fronted trading houses, the open ground and flagstaffs before them, stone landing steps and a jetty, and a river busy with sampans, chop boats, flower boats and junks. Look from above, walk in at eye level, or follow a tea lighter, a porter, a hong merchant, a hawker, a sedan chair, an official, a monk, a boat family's sampan or a junk. The light can be switched between afternoon, dusk and night; after dark the factories and lanes light up.

[Open it](https://aliceljy.github.io/playground/thirteen-hongs/) · [WebGPU build](https://aliceljy.github.io/playground/thirteen-hongs/webgpu.html) (same scene on a WebGPU renderer; falls back to WebGL2 where WebGPU is missing)

## What is in it

- Thirteen factories in their documented order, with Old China Street and Hog Lane between them, both walkable.
- More than 630 people on desktop (about 200 on phones): porters, hong merchants, linguists, clerks, foreign traders, sailors, hawkers, boatwomen, officials and monks, each busy with something. Rounded bodies, bending elbows and knees, queues, real shadows. 29 boats and a two-bearer sedan chair circling the ground.
- Roof tiles, brick, planks and matting are computed in the shader. Faces, clothing and the packed-earth ground are painted on canvases at start-up (eight faces, eight garment cuts, picked per person); nothing is loaded from a file. A thin exponential haze fades the far bank, with three paling ridgelines to the north. On desktop the water mirrors the bank, boats and flags.
- Light and grading: the scene is drawn into an HDR buffer, then filmic tone mapping, bloom, a cool-shadow and warm-highlight split tone, a vignette and fine grain; desktop adds depth-based contact shading under eaves, at wall bases and around feet. Each time of day has its own light direction: the afternoon is a golden slanting sun with cloud shadows drifting over the ground; the dusk sun sits low in the west and throws long shadows; night is moonlight from the south-west with lit windows and lanterns, real point lights on the lanterns nearest the camera, and a pool of light on the ground under each lamp. Walls carry damp, streaks and blotches, tile ridges and brick joints catch raking light, and the sky has drifting clouds, a sun or moon, and stars at night.
- If the frame rate stays under 28 (24 on phones) the page drops contact shading, reflections, per-frame shadows and bloom in that order; shadows and reflections normally refresh on alternate frames. The WebGPU build has no contact shading, bloom or cloud shadows (of three.js's two stock post-processing nodes, one fails to compile against a multisampled depth buffer and the other is too slow); everything else matches.
- The shops along Old China Street each stock something different: a tea table, shelves of porcelain, bolts of silk, fans, export paintings, with trade names on the signboards.
- A set piece that plays every four minutes or so: a tea lighter comes alongside the jetty, the merchant and the supercargo check the weighing, five porters carry fifteen chests to the jetty head and hand them down one by one to a deckhand who stacks them, the sail goes up and the boat leaves for Whampoa. The bar at the bottom shows its progress; tap it to follow, and tap the speed button for four times speed.
- Water, crowd murmur, sculling, a gong, a temple bell and hawkers' calls shaped after Cantonese tone contours, all synthesised in the browser.

## Controls

Desktop: drag to look, WASD to walk, Shift to hurry, wheel to zoom. Phone: joystick at lower left, drag elsewhere to look, pinch to zoom; while walking, a dashed ring in the lower left marks where the joystick is, and it appears under the finger on press.

## What is documented and what is not

See [facts.md](facts.md) (in Chinese). The order of the factories, the two lanes, the six flags and the weighing and loading of tea have sources. Colours, bay counts, stalls, head counts and boat details are indicative only; this is not a reconstruction.

## Run and check locally

```
npm ci && node tools/build.mjs          # bundles dist/index.html (WebGL) and dist/webgpu.html
node --test tests/*.test.cjs            # 18 logic tests
node tools/serve.cjs . 8947
NODE_PATH="$(npm root -g)" node tools/shots.cjs http://127.0.0.1:8947/dist/index.html shots/x
NODE_PATH="$(npm root -g)" node tools/browser-check.cjs http://127.0.0.1:8947/dist/index.html shots/y
NODE_PATH="$(npm root -g)" node tools/look.cjs shots/look && tools/look-sheet.sh shots/look   # eight fixed cameras, for before/after comparison of the look
```

Spec and fixed camera views are in [SPEC.md](SPEC.md) (in Chinese).

## Who it's for, AI assets

For anyone curious about old Canton and export paintings with two or three minutes to wander. All code was written with AI assistance. There are no models, image files or audio files: every shape, flag, signboard and sound is generated in code at run time. Rendering uses Three.js (MIT).
