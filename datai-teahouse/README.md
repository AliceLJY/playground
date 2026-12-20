# Shared Table · Teahouse Morning

A Guangzhou teahouse at morning service, seats are scarce, and the waiter puts you at a table that still has a chair: you share it with strangers, which Cantonese calls *daap toi*. Everyone has their own pot and two baskets, everyone reads their own paper, nobody has to talk. You can do only eight things: sit down, pour tea, tap two fingers in thanks, lift the pot lid, turn the page, pick a dumpling, call the waiter (唔該, *m̀h gōi*), leave. When a table is full, the next guest opens a new one.

Once seated the waiter asks which tea: pu-erh, chrysanthemum pu-erh, tieguanyin, shoumei or jasmine; the colour in the cups follows, the pot arrives with a big bowl, and the first pour is not drunk but used to rinse chopsticks, cups and plates in the bowl. Call the waiter and you get the order card: fourteen dim sum in five price tiers (small, medium, large, special, top), tick up to three, and the kitchen sends them out one by one over the next half minute. The cart is separate: when it stops by, ask for a basket and the auntie sets it down and stamps your card. Leaving is paying the bill: the tea charge plus each basket at its tier.

The morning passes: you come in at 7:00 and five real minutes later it is 11:00 and the hall closes, the light in the windows going from long warm slants to short white. Every half minute or so a dim sum cart stops at the table with three kinds, one to three pieces each, and the others reach for them too; whether and what you take is the one thing in this toy you have to compete for. Leaving gives you a bill card: how many you shared with, how long you sat, how many rounds you poured, what you took, how many times you thanked and were thanked. Long-press to save it.

It is the first thing in this playground with other people in it, with no account and no chat box. The others at your table come in three kinds: **replays of your own earlier visits** (the browser keeps your last 12 visits: how long you sat, when you poured and tapped; next time they are seated at the tables, labelled "you · yesterday", "you · 3 days ago"); **replays of other people who came recently** (when you leave, the timeline of what you did is left anonymously for later guests, and the 12 most recent are seated when you come in, labelled "someone · 2 days ago"; see "Traces across visitors" below); and **grey figures** (seated whenever fewer than two others are at your table, labelled "regular · not a person", never counted). The few people queueing at the door are drawn too, not real; the waiter leads one in every so often and another joins.

**[Play online](https://play.aliceljy.xyz/datai-teahouse/)** (the page is in Chinese)

## Controls

- You arrive standing; the top bar says which table has a chair. Press 落座 (sit) or tap the scene. The waiter then asks which tea; five chips appear under the top bar and the pot comes three seconds after you choose.
- 唔該 (call the waiter): without tea chosen it repeats the tea question; otherwise it hands you the order card, fourteen items with pictures and tier prices, tick up to three and 落单 (place the order). The first arrives in 18–30 s, the rest every 12–25 s; an empty basket is cleared after six seconds.
- 斟茶 (pour): the first pour rinses and does not count as a round; after that each press pours a round for the table and the pot drops a notch. People at the table tap back.
- 叩指 (finger tap): available only for 8 seconds after someone pours for you (the button lights up). Two fingers knocked twice on the table is how Guangzhou thanks a pour.
- 揭盖 (lift the lid): resting the lid on the pot's rim is the signal for more hot water; the waiter refills a few seconds later.
- 翻报纸 (turn the page), 夹一件 (pick one): everyone reads their own paper; picking takes a piece from a basket on your table, and each kind is drawn so you can tell it on the plate. No basket, nothing to pick.
- The cart: when it stops at the table, three kinds with the baskets left appear under the top bar; tap one and the auntie sets the whole basket on your table and stamps the card. The others ask too, the counts really drop, and the cart leaves after nine seconds. The cart carries only the eight commonest kinds; the other six (sticky rice in lotus leaf, turnip cake, salted-egg custard bun, beef balls, spring rolls, fried glutinous dumplings) have to be ordered.
- Morning runs 7:00 to 11:00 in five real minutes. In the last quarter hour the light turns white, the birdcage comes down and the waiter starts clearing; if you are still seated at closing you are shown out and the bill says so.
- 離席 (leave): the bill comes up first (long-press to save): companions, time sat, tea charge, each basket with its tier, baskets and pieces, manners, total; 再开一市 (open another morning) takes you back to the door, with the hall rearranged from the new history so you watch "you · just now" sit down.
- Keys 1–8 are the eight buttons (7 calls the waiter, 8 leaves), M mutes. Phone portrait first, desktop works too.

## Spec

- One sentence: share a table with strangers at a teahouse without talking and without awkwardness, using the gestures the teahouse already has to say "I am here, so are you".
- Main aesthetics: fellowship (silent co-presence) and sensation (morning light and sound); secondary: expression (manners).
- Venue: phone held upright, usually muted, one hand, three to five minutes. So every action changes the picture, and all buttons are visible without scrolling at 390×664.
- A loop, each turn of which has an arc: one morning is five minutes, closing is the end, the bill is the record; each visit the table is different because your last self is there. Checked by "did the second visit show the first one", "does a full table open a new one" and "is there something on the cart worth competing for", not by a completion rate.
- A small decision every 20–40 seconds: the cart comes every 30–42 s and stays 9 s with three kinds of 1–3 baskets, and about six in ten grey figures ask for one within 1.5–6 s; a whole morning carries 24–60 baskets. The order card takes three items at a time. The pot is empty after four rounds and refills 3.5 s after the lid is lifted.
- What a real teahouse has and this page has too: the tea charge and choosing tea, rinsing with the first pour, the five-tier order card with its stamps, the cart, the two-finger thanks, the lid for more water, sharing a table without talking, the bill. Prices are rough 2020s mid-range Guangzhou numbers (small 12, medium 16, large 20, special 24, top 28 yuan, tea 6), not any one house's list.
- Seating, four rules: four to a table; a newcomer joins the fullest table with a free chair; ties go to the lowest table number; when every table is full, open the lowest unused number; when the last guest leaves, the table is removed. Replayed visitors and you go through the same rules, visitors seated in the order they originally arrived, then you.
- Colours (sRGB): wood `#6b4a2b`, cloth `#efe6d2`, window glass `#3f8f7a` `#c7532f` `#d9a441` `#4a6fa5`, bamboo `#c9a063`, tea `#b8762a`, you `#c7532f`, grey figures `#9a948c` at 60%.
- Framing: the back wall takes only the top 22% of the canvas (the windows are background, not a stage; the author asked for a bigger table after the third playtest), the near table sits 56% down the floor and may reach 94% of the width, keeping 50 px for the people and labels at either side; pot, cups, baskets and dim sum scale with the table, people by half as much; you always sit front left; on a short landscape canvas the table shrinks so the front row stays on screen.
- Performance: Canvas 2D, no images or font files, roughly a hundred primitives a frame.
- Sound: all Web Audio, created on first touch, each sound detuned ±6% per play. Pouring is band-passed noise swept 420→1300 Hz over 1.3 s with a rising sine, the finger tap two 1.75 kHz triangle hits of 70 ms, the lid a 2.65 kHz porcelain ring, the paper two high-passed noise bursts, the room pink noise low-passed at 320 Hz, very quiet.

## Traces across visitors

Everyone only ever sees their own table; the other tables in the hall show just a number and heads. Nobody has to be online at the same time: when you leave, "at which second you did which action" is left behind, and later guests have those traces seated in the hall by the same table rules, so whoever lands at your table pours, taps and reaches for the cart at the pace they did then.

- Service: a Cloudflare Worker with one KV namespace (`worker/`). `POST /trace` takes `{v:1, dur, acts:[[seconds, action code], …]}`, at most 2 KB, `dur` ≤ 1800 s, ≤ 200 actions in non-decreasing time, only the eight player action codes; the server rebuilds the object from a whitelist, drops every other field (names, text, a forged timestamp), records its own arrival time, and lets it expire after seven days; the reply carries the key and a private ticket `t`. `PUT /trace/<k>` with `{t, v, dur, acts}` replaces that one trace with a fuller one when the ticket matches and it is within 3 hours of the first post (arrival time unchanged); `GET` never returns tickets. `GET /traces?n=12` returns the newest n (at most 12), newest first, cached for 30 s. Six posts per address per hour. Only `https://play.aliceljy.xyz` (and, while the old address redirects, `https://aliceljy.github.io`) is allowed. There is no delete endpoint: without identity there is no way to prove a trace is yours; they expire after seven days.
- Page: with `TRACE_ENDPOINT` in `src/game.js` set to `null` nothing changes and no request is made. With an address, coming in asks for the newest 12 and waits at most 3 s; meanwhile the waiter says "busy · one moment, finding you a seat" and the sit button is greyed, and on timeout the hall is set from local visits only. Leaving uploads only after at least 5 s seated; switching away or closing the page while seated counts as leaving and uploads once (on phones that is often all a closing tab gets), and coming back then leaving leaves no second trace: the local copy is replaced, and the page uses the ticket from that first upload to send `PUT /trace/<k>`, swapping the same trace on the service for the full visit. After changing `src/`, bump the `?v=` on the script tags in index.html: Pages lets browsers cache for 10 minutes, so otherwise a new page can run an old script. The service returns a key for each upload; the browser keeps them and recognises its own traces when they come back, labelled "you", not "someone".
- Not done: online counts, live positions, any text.
- Status: deployed on 2026-11-03 at `https://tea.aliceljy.xyz` (a domain of the author's own). The default `workers.dev` address was unreachable from mainland China (Globalping, eight probes across the three carriers: seven poisoned DNS answers, one refused); on the own domain six of eight probes on the same carriers connect (China Telecom and China Mobile all, China Unicom one of three) in 0.8–2.3 s, so the door waits at most 3 s; visitors who cannot connect see only their own replays after that.
- Deploy: `bash worker/deploy.sh` (the first run authorises Cloudflare in the browser, creates the KV namespace, deploys and writes the address to `worker/.deployed-url`, which is not committed); then put the address into `TRACE_ENDPOINT`.

## Acceptance

| # | Item | How | Result (2026-10-31) |
|---|---|---|---|
| 1 | The four seating rules | `tests/core.test.cjs` 1a–1d | pass |
| 2 | Visit record round trip, bad data dropped, at most 12 kept | `tests/core.test.cjs` | pass |
| 3 | Replays and the player share the seating rules: 6 visits → table 1 full, you join table 2 | Node test + `?view=busy` read through the hook | pass |
| 4 | Four viewports: all 8 buttons fully visible, hit at their centre, no overlap, page not scrollable | `tools/browser-check.cjs` (390×664, 412×700, 844×340, 1280×720) | 12 of 12 pass |
| 5 | An action changes the picture within 100 ms and names a sound | browser check presses pour and reads `frameStamp` and `lastSound` | pass |
| 6 | No history: two grey figures and a 1 / 4 badge; two or more replays: no grey figures | Node test + `?view=first` / `?view=full` | pass |
| 7 | No local paths in published files; the only address the page may contain is `TRACE_ENDPOINT` (only `https://tea.aliceljy.xyz` or a workers.dev address; it is `https://tea.aliceljy.xyz` now); requests happen only in two functions in game.js (fetch the newest; leave a trace or complete it with the ticket — three fetch calls), both skip when the address is empty, none sends cookies | `tests/publish.test.cjs`, calibrated against four known-bad edits (another address, guard removed, cookies sent, an extra outside request), each turns one test red | pass |
| 17 | Trace service: whatever the page packs is accepted; extra fields dropped, nine bad shapes 400, over 2 KB 413, other origins 403; six per address per hour; GET newest first, capped at 12; fetched traces are seated as other people, your own recognised | `tests/traces.test.cjs` (fake KV) | pass |
| 18 | In the browser: waiting at the door with the sit button grey → 9 remote traces arrive, three tables, you at table 3, labelled "someone" → seated, a replay moves at your table, the queue has moved → leaving uploads only v/dur/acts and keeps the key → next visit shows your own as "you · just now"; with no reply the hall opens after 3 s | `tools/traces-check.cjs` (fake address answered by Playwright) | pass |
| 19 | Queue at the door: one person per table in the hall (1–4), one led in every 14–24 s, stops 45 s before closing; visible on portrait, landscape and desktop | `tests/traces.test.cjs` + `?view=crowd&door=1` screenshots | pass; screenshots read by the author |
| 20 | The red "thank you" stamp on the bill sits beside the total and never covers a line of text; every line stays on the paper and no two lines overlap (five tallies: none, a typical visit, a long one, nine kinds of dim sum, all fourteen; a long dim sum line splits in two, then drops the tier words, and with all fourteen ends in "…and N kinds" in the picture) | `tools/bill-check.cjs` (reads the drawn text boxes and the stamp corners from the canvas calls) | pass (2026-11-25; red before the fix: the stamp covered the end of the courtesy line) |
| 14 | Order card: fourteen distinct items in five tiers, prices rising by tier, every cart kind on the card; five teas with five colours | `tests/core.test.cjs` | pass |
| 15 | Ordering: at most three per card, first out in 18–30 s then every 12–25 s, reproducible; in the browser the five tea chips are tappable, the card shows fourteen pictured items fully on screen, a fourth tick is refused, the order queues three, one arrives within 32 s, and picking updates plate, basket and bill together | `tests/core.test.cjs` + browser `?view=first&ask=1` | pass |
| 16 | The dim sum can be told apart: fourteen drawings (translucent crescent har gow, yellow siu mai with an orange top, split char siu bao, three-toed chicken feet…) shared by cart, baskets, plates, card and bill | a person reads `*-order.png` and `*-served.png` | author read them; no stranger yet |
| 8 | It reads as a teahouse: stained-glass windows, steamer, cups, newspaper, ceiling fan | a person reads the screenshots | author read all four viewports; no stranger yet |
| 9 | Nothing borrowed from the temple site: no temple words, the verbs are the teahouse's own | `tests/publish.test.cjs` | pass |
| 10 | Opening with real input: sit → choose pu-erh → pot arrives → rinse → pour → page → call the waiter, tick two, order → wait for the cart, take a basket → pick one → kitchen delivers → pour until empty → lid → refill → leave, bill → another morning → sit again and see "you · just now" → it pours → tap | `tools/walkthrough.cjs` (390×664, real clicks) | 20 of 20 pass |
| 11 | The clock: 7:00 at the door, 9:00 halfway, pinned at 11:00 after closing | `tests/core.test.cjs` | pass |
| 12 | Cart schedule: first at 10–15 s, every 30–42 s, none in the last 40 s, three distinct kinds of 1–3 each; taking from an empty slot returns false; grey figures compete about six times in ten | `tests/core.test.cjs` + browser `?view=first&t=14` shows three chips, tapping one puts a piece on the plate | pass |
| 13 | Bill: six lines, tea charge plus baskets by tier, duration and basket formatting; at closing the bill appears, the 再开一市 button is fully visible, and the clock is back at 7:00 at the door | `tests/core.test.cjs` + browser `?view=first&t=301` | pass |

Not tried on a real phone, and nobody has listened to the sounds yet: they were written to the spec above and the browser check only confirms that each action triggers its sound; how they feel is for a playtest.

## Fixed views

| URL | State |
|---|---|
| `?view=first` | no history: you open table 1 alone, two grey figures keep you company |
| `?view=busy` | 6 synthetic visits: table 1 full, you join table 2 (3 / 4) |
| `?view=full` | 3 synthetic visits: table 1 at 4 / 4, no grey figures |
| `?view=crowd` | 10 synthetic other people: three tables at 4 / 4 / 3, three queueing at the door |
| `&t=<seconds>` | advance the timeline to t and freeze (`t=14` has the cart at the table; `t=301` is closing time with the bill) |
| `&door=1` | stay standing at the door |
| `&mute=1`, `&seed=<n>` | mute; seed for the grey figures' routine |
| `&ask=1`, `&tea=<key>` | fixed views choose pu-erh for you; `ask=1` keeps the tea question open, `tea=tgy` picks tieguanyin (puer / jupu / tgy / shoumei / jasmine) |

With a `view` parameter the page neither reads nor writes localStorage. Hooks: `window.__datai` (`act(code)`, `snapshot()`, `pause()`, `step(ms)`, `chooseTea(key)`, `order([kinds])`) and the shared `window.__PLAYTEST__`.

## Running locally

```bash
cd datai-teahouse && python3 -m http.server 8793 --bind 127.0.0.1
```

Open `http://127.0.0.1:8793/`. Tests: `node --test tests/*.test.cjs`. Browser check: `NODE_PATH="$(npm root -g)" node tools/browser-check.cjs http://127.0.0.1:8793/ check-out`. Opening walkthrough: `node tools/walkthrough.cjs <url> <out>`. No build step.

## How it was made, what was borrowed

- The seating rules (open a new table when full, join the fullest open table, ties to the lowest number, remove empty tables) and "seat labelled figures when nobody is there" are lifted from how a Korean online temple site runs its halls: a nightclub would rather pack one booth than half-fill two. Only the rules were taken; names, copy, verbs and pictures are the teahouse's own, and where that site needs a server running day and night, this needs none.
- "Feeling of other people" and "real-time sync" are two different things: nobody has to be online right now, the trace you left last time is the other person. It worked locally first; then the traces went onto a Worker so later guests can see them (see "Traces across visitors"). Not real-time: with few visitors a live hall is mostly empty, a replayed one always has someone sitting.
- The queue at the door is drawn: a real teahouse at morning service always has people waiting with a number slip, so this one does too, but the player is never made to wait more than 3 s for the service.
- The manners are real: two fingers for a pour, the lid on the rim for water, a shared table with no obligation to chat, and a cart you have to be quick for.
- The second playtest said: can't tell what the dishes are, can I call a waiter to order, the closer to a real teahouse the better. So the fourteen kinds are each drawn their own way and the same drawing is used on the cart, in the baskets, on the plate and on the card; an eighth verb, calling the waiter, brings choosing tea, rinsing with the first pour, the five-tier order card, kitchen deliveries, clearing empties and a priced bill. All of it is what a real teahouse already does, not invented mechanics.
- The first playtest came back "monotonous": seven buttons, pressed once each in two minutes, then nothing new. Against the eight questions in AGENTS.md the missing pieces were decisions, an ending and a venue that takes part, hence the cart (a small recurring decision), the morning arc (five minutes a sitting, the hall closes) and the bill (a record of the visit). No buttons were added.

## Files

- `index.html`: page and buttons.
- `src/core.js`: seating, visit records and replay, grey-figure fill, seeded random; shared by browser and Node.
- `src/game.js`: drawing, action state machine, synthesised sound, local storage, fixed views, hooks.
- `tests/core.test.cjs`, `tests/publish.test.cjs`, `tests/traces.test.cjs`: rules, publish scan, trace service, `node --test tests/*.test.cjs`.
- `worker/`: the trace service (`index.js`, `wrangler.toml`, `deploy.sh`). Not published with the page.
- `tools/traces-check.cjs`: browser check for traces, runs before and after deployment.
- `tools/bill-check.cjs`: the bill stamp must not cover any text.
- `tools/browser-check.cjs`, `tools/walkthrough.cjs`: four-viewport browser check (plus the cart and the closing bill) and the opening walkthrough with real input.
- `tools/demo.cjs`, `tools/demo-music.py`: the portrait demo film (real clicks through one morning, game time stepped per frame, signature card at the end) and its synthesised score cued from the game's sound log; usage at the top of each file.

## Copyright

Like the rest of the repository, all rights reserved (see [`LICENSE`](../LICENSE)), © 我的AI小木屋 (My AI Cabin) · 小试AI. Borrow the ideas freely (silent co-presence at a shared teahouse table; nobody has to be online, the trace is the other person), but the code, drawings, text and sounds here may not be copied or put into another app or product without my written permission.

## Who it's for, AI assets

- Who opens it: people who grew up on morning tea and know what the finger tap and the lifted lid mean; and people curious how a web page can have other people in it without anyone speaking.
- AI assets: no AI-generated images, models or sounds. Everything on screen is drawn by code and every sound is synthesised; the code and text were made by a person working with AI.
