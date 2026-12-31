# Sunlit Paper House

[中文](README_CN.md)

The new face of the [pixel office](../ai-office/) and the front door of Alice's site: a four-storey Guangzhou arcade house in cut paper, sliced open. Swimming and vegetables on the roof, work on the third floor, singing on the second, morning tea downstairs. Alice's nine AI teammates live here with her and two cats. Who is busy and who is resting comes from the same live feed as the old office; when the feed cannot be reached it plays a fictional day and says so.

- Hold the steaming bamboo basket on the ground floor and drag it up. Whoever you bring it to gets dim sum. You can also lift it by blowing at the phone, which needs the microphone; nothing requires it.
- When CC hands work to another AI, the basket flies up on its own, opens beside whoever got the job, and a winged har gow hops out. It follows the office's real hand-off signal, waits until they are seated, stays silent, and does not count as dim sum you sent. You can still catch it in mid-air.
- Visitors walk in as paper people in straw hats; the one marked 「你」 is you. Dim sum you deliver also reaches the pixel office, once a minute.
- Four small signs are doors: the pixel office, the games, the 3D exhibits and the short films.
- Tap someone to see their name and what they are doing.
- The button at the top right plays Alice's songs. They load only when tapped, from her own site.
- Day, dusk and night follow Beijing time. Add `?at=20:30` to see that hour, `?demo=1` to force the demo.

A link ending in `#ktv` opens the song list. `?wall=1` is the desktop wallpaper: it fills a landscape screen, has no buttons, does not count as a visitor and stays at 20 frames a second or less.

## Files

`index.html`, `styles.css`, `js/`, `assets/`. There is no build step; any static server will do. `js/config.js` holds floors, seats and the song list; `js/state.js` reads the feed and the clock; `js/characters.js` draws and walks the people; `js/steamer-toy.js` is the basket. Tests: `node --test tests/*.test.cjs` in this directory.

## Who it's for, AI assets

Anyone curious about what this crew of AIs is up to today, for a minute or two on a phone. The art direction, the three backdrops, the characters, the code and the basket toy were designed and made by Gemini (in Antigravity). The idea of blowing a basket upstairs came from Muse. Claude Code reviewed and published it. No third-party images are used.
