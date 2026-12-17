# Poke the Custard Bun (戳流沙包)

[中文版](README_CN.md)

A steamer of buns that all look the same, with a molten custard bun hiding among them. Reach in with a cat's paw and poke: the longer you hold, the deeper it goes. Let go, watch how the bun wobbles, and press 就它了 ("this one") when you are sure.

- **Plain** buns spring back and stop. **Red bean** keeps a dent. **Barbecue pork** shows reddish brown through the skin. **Set custard** shows yellow but does not wobble. **Soup** buns wobble but are not yellow. **Molten custard** is yellow and wobbles, slowest of all.
- A deeper poke shows colour and wobble more clearly, but the molten bun has the thinnest skin. It cracks just before it goes; hold any longer and it bursts, and the paw stays yellow for the rest of the run.
- Ten steamers, all open from the start; tap the steamer number at the top right to switch in the middle of a game. Each adds one thing: plain, red bean, set custard, soup, orders (serve what the ticket says), the calico (a paw sneaks in to steal a bun; tap it away), the turntable, the trolley (a bump drives a held paw deeper), thick skin (no colour to see), and everything at once.
- Three chances per run, with one given back after steamer five if you are short. If you run out, you can carry on from the same steamer. Cleared steamers are remembered in your own browser as a mark only; nothing is locked.

Portrait phone, one thumb, readable with the sound off. On Android phones that support vibration each filling shakes differently. On a computer, hold the mouse button.

The interface is in Chinese.

## Run locally

```bash
cd bun-poke && python3 -m http.server 8975 --bind 127.0.0.1
```

Open `http://127.0.0.1:8975/`. `?seed=n` fixes the deal and `?mute` turns the sound off.

- Rules and difficulty: `node --test tests/*.test.cjs`. `node tests/bots.cjs` prints how many chances nine kinds of simulated player lose on each steamer.
- Browser checks: `NODE_PATH="$(npm root -g)" node tools/browser-check.cjs http://127.0.0.1:8975/ <output-dir>` walks through every mechanic and takes screenshots; `node tools/realplay.cjs http://127.0.0.1:8975/` plays a whole run at normal speed and measures frame time.

The spec and what has been verified are in [SPEC.md](SPEC.md) (in Chinese). There is no build step; the files are published as they are.

## Who it's for, AI assets

- Who it's for: anyone who likes squishy stress toys, dim sum, or cats, and has two or three minutes to spare.
- AI assets: all six pictures were generated with Gemini (the steamer, the bun, the burst bun, the bun pulled in half, and two cat paws). The ginger paw was generated from a photo of the author's own cat; the calico paw from the calico art in this repository's cat-petting toy, which was itself made from the author's calico. The photos are not in the repository or the page. Dents, glow, cracks and splashes are computed in shaders and code, and the sound is synthesised with Web Audio with no audio files. The code was written by a person together with AI.
