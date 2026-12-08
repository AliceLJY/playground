# Cats don't want a bath

[中文版](README_CN.md)

First pick a cat: Sanhua the calico and Xiaoju the ginger (both drawn from the author's own cats), a cow cat, a black cat, a Li Hua tabby, a British Shorthair in blue and one in golden shaded, an American Shorthair and a Ragdoll. Each has her own temper: Xiaoju is so sweet she never hisses, only gives a sad little "mew" when you get her face; the Li Hua explodes at the slightest thing; the Ragdoll is easygoing but has the most fur, and looks the skinniest when wet. "换猫" (swap cat) in the top right switches any time. Mid-bath it asks once before swapping to another cat, so a stray tap does not throw the bath away.

Your cat, Sanhua or otherwise, sits in a wooden tub with water up to her belly and a face that says "no". She has just crawled out from under the bed and is grey with dust. Wash her clean and sweet-smelling in four steps; the toolbar at the bottom unlocks them one by one:

1. **Wet**: wherever the shower hits, the fur goes flat; she gets thinner and darker.
2. **Lather**: rub the bath puff on wet fur and foam builds up; the dust goes into the foam, which turns grey-brown. Dry fur won't lather.
3. **Rinse**: the foam slides down her body in sheets and floats off in the tub, the water turns murky, and clean shiny fur shows underneath.
4. **Dry**: patch by patch the flattened wet fur fluffs back, until she is clean, dry and her normal size again.

Once a step is about 85–90% done, the last bits fill in on their own, so you never hunt for a missed spot.

She is not happy about any of this:

- **Don't spray her face.** She hisses at once. Point the dryer at her face and her eyes go round.
- Keep spraying or blowing and she gets crosser; "Sanhua's patience" in the top left drops. First airplane ears and a glare, then she stands up in the tub to get away, then a violent shake that throws water all over your screen.
- **Don't leave her wet.** Stop for 20 seconds after soaking her and she gets cold: a big "achoo!", a shiver, and a little less patience. Leave her longer and she sneezes again.
- **A chin scratch calms her.** Rub the puff under her chin and on her cheeks and she squints and purrs. A back scrub in the foam helps too.

The end card shows how long it took, how many times she hissed (小橘 never hisses, so her tile counts the times her face got wet instead) and how many times she shook water at you (and how many times she sneezed, if you left her wet too long); you can wash her again.

Made for a phone held upright, one thumb, sound off (her face changes, and the speech bubbles say it). Water, scrubbing, bubbles popping, the dryer, the purr and the sneeze are synthesised in code; the hiss and the meows are real cat recordings. On Android the phone buzzes when she hisses, when she shakes, when she sneezes and when a step is done.

Keyboard: 1–4 pick a step, Space makes one stroke on her.

## How it works

The cat is two full-body pictures with the same framing, dry (before the dust) and soaked, plus five heads with different faces (the usual sulk, airplane ears, hissing, blissful, startled). A 48×60 grid over the picture holds wetness, foam, how dirty the foam is, dust and fluff for each cell; a finger only changes cells near it. Whenever the grid changes, Canvas 2D mixes the three pictures cell by cell — dry × "not wet or dried again", soaked × "wet" — with smooth interpolation, so the edges are soft. The soaked picture is thinner, so wet patches pull the outline in and dried patches bring it back. Dust and foam are code-drawn textures laid over the fur through the same grid. The head is drawn on top and swapped by mood.

The tub, water, bathroom, shower, bath puff, dryer and every splash are drawn in code. No third-party libraries, no build step.

## Run locally

```bash
cd sanhua-bath && python3 -m http.server 8973 --bind 127.0.0.1
```

Open `http://127.0.0.1:8973/`. Tests: `node --test tests/*.test.cjs`. Browser check: `NODE_PATH="$(npm root -g)" node tools/browser-check.cjs <out-dir>`. The layers are cut from the generated green-screen pictures and aligned by the head with `tools/prep_assets.py` (Pillow + numpy).

Pick a cat: `?cat=sanhua|xiaoju|nainiu|heimao|lihua|lanmao|jinjian|meiduan|budou`. Camera views: `?view=dusty` (just opened), `wet`, `foam`, `rinse`, `fluffy`, `done`, `hiss`, `shake`, `annoyed`, `sneeze` (left wet too long). `?seed=n` gives her a different coat of dust. Spec in [SPEC.md](SPEC.md) (Chinese), verification in [VERIFICATION.md](VERIFICATION.md) (Chinese).

## Who it's for, AI assets

- Who it's for: anyone who has bathed a cat, been hissed at and had water shaken all over them; and anyone who can't stop watching cat-bath videos.
- AI assets: the cat pictures are AI-generated. The full-body bases of Sanhua and Xiaoju were made by Gemini from photos of the author's own cats; the cow cat, black cat, Li Hua, the blue British Shorthair and the Ragdoll were made by Gemini from a description of the coat (using Sanhua's picture only as a layout reference), and the golden British Shorthair and the American Shorthair by Grok, which repainted Sanhua's picture from a description of the coat; no photos of other people's cats were used; the soaked versions and the faces were edited from each base by Grok (a blown-dry version was made too; it only sets how far the drying reaches and is not drawn). The original photos are not in the repo or the page. Dust, foam, tub, water, bathroom, tools and splashes are drawn in code; water, scrubbing, dryer and purr sounds are synthesised. The hiss and meows are not AI-generated: they are the same public-domain / CC0 cat recordings from Wikimedia Commons used in [lumao](../lumao/) (sources in its README), four of them. The code was written by a person working with AI.
