# Dried Fish Heist (偷鱼干)

[中文版](README_CN.md)

Grandma is drying fish on the rooftop and has nodded off. Reach in with a cat's paw, hold a fish to feel what is underneath, and once you know the trap, drag the fish home.

- **No trap**: just drag. **Bell**: drag slowly, because a tight string rings and the fish springs back. **Mousetrap**: whip the fish out in one go, or it snaps on your paw. **Rubber fish**: it squeaks, so let go. **Electric swatter**: wait for the red light to go off; touch it too early and the paw stays frizzy for the rest of the run. **Glue board**: pulling does nothing until you wiggle it loose from side to side.
- Noise adds up, and when it is full Grandma wakes. She goes 嗯……？ ("hm?") first, which is your cue to let go. If the paw is still on a fish when her eyes open, the slipper flies. The fewer fish are left, the lighter she sleeps.
- Once you have enough you can leave at any time with 溜！ ("scram"), or get greedy: extra fish are worth more.
- Nine trays, all open from the start; tap the tray number at the top right to switch in the middle of a game. Each adds one thing: free fish, bells, mousetraps, fast and slow together, rubber fish, the swatter, the glue board, light sleep (she also wakes on her own), and everything at once.
- Three chances per run. If you run out, you can carry on from the same tray. Cleared trays are remembered in your own browser as a mark only; nothing is locked.

Portrait phone, one thumb, readable with the sound off. On Android phones that support vibration each trap feels different. On a computer, hold and drag with the mouse.

The interface is in Chinese.

## Run locally

```bash
cd fish-heist && python3 -m http.server 8977 --bind 127.0.0.1
```

Open `http://127.0.0.1:8977/`. `?seed=n` fixes the deal and `?mute` turns the sound off.

- Rules and difficulty: `node --test tests/*.test.cjs`. `node tests/bots.cjs` prints how many chances seven kinds of simulated player lose on each tray.
- Browser checks: `NODE_PATH="$(npm root -g)" node tools/browser-check.cjs http://127.0.0.1:8977/ <output-dir>` walks through every trap and takes screenshots; `node tools/realplay.cjs http://127.0.0.1:8977/` plays a whole run at normal speed and measures frame time.

The spec and what has been verified are in [SPEC.md](SPEC.md) (in Chinese). There is no build step; the files are published as they are.

## Who it's for, AI assets

- Who it's for: anyone whose cat has ever stolen something, and anyone with two or three minutes who would like to be that cat.
- AI assets: all nine pictures were generated with Gemini (the rooftop asleep and awake, the fish, the mousetrap, the bell, the swatter, the slipper, and two cat paws). Grandma is not a real person. The ginger paw was generated from a photo of the author's own cat, and the frizzy one was edited from it; the photo is not in the repository or the page. The glue board, red light, sparks and strings are drawn in code, and the sound is synthesised with Web Audio with no audio files. The code was written by a person together with AI.
