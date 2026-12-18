// 2026-12-18: the black-box theatre's screen plays Alice's own shorts (silent teasers from her site's videos/preview/).
// It is the page's one outside file, so the guards matter more than the picture: never with reduced motion, in the MV
// or on the wallpaper; CORS-clean so the group photo still saves; allowed by both CSPs; one tap to the full films.
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const read=f=>fs.readFileSync(path.join(__dirname,'..',f),'utf8');
const js=read('office.js'),page=read('index.html'),server=read('server/office-server.mjs');

test('the theatre screen loads her teasers only when it should',()=>{
  const fn=js.slice(js.indexOf('function tvVideo('),js.indexOf('\n  }\n',js.indexOf('function tvVideo(')));
  assert.match(fn,/if \(calm\.matches \|\| mvMode \|\| wallMode\) \{ if \(tv\) tv\.v\.pause\(\); return null; \}/u);
  assert.ok(fn.indexOf('calm.matches')<fn.indexOf("createElement('video')"),'reduced-motion guard must come before any load');
  assert.match(fn,/v\.crossOrigin = 'anonymous'/u);
  assert.match(fn,/v\.muted = true/u);
  assert.match(fn,/addEventListener\('error', \(\) => \{ tv\.broken = true; \}\)/u);
  assert.match(js,/const TV_BASE = location\.hostname === 'aliceljy\.github\.io' \? '\/videos\/preview\/' : 'https:\/\/aliceljy\.github\.io\/videos\/preview\/'/u);
  const clips=JSON.parse(js.match(/const TV_CLIPS = (\[[^\]]+\])/u)[1].replace(/'/gu,'"'));
  assert.ok(clips.length>=4); for(const c of clips) assert.match(c,/^[a-z]+$/u);
  // the wall TV on the first screen and the theatre's film turn share one video; nothing is drawn until a frame is ready
  assert.match(js,/const wallFilm = tvVideo\(true\);\n\s+if \(wallFilm\) \{/u);
  assert.match(js,/film = tvVideo\(true\);\n\s+if \(film\) \{/u);
  assert.match(js,/ctx\.drawImage\(film,/u);
});

test('the teasers are allowed by both content security policies',()=>{
  assert.match(page,/media-src 'self' https:\/\/aliceljy\.github\.io;/u);
  assert.match(server,/media-src 'self' https:\/\/aliceljy\.github\.io;/u);
});

test('tapping the wall TV or the theatre goes to the video corner',()=>{
  assert.match(page,/<a id="hot-wall-tv" class="hotspot" href="https:\/\/aliceljy\.github\.io\/videos\/" target="_blank" rel="noopener" aria-label="[^"]+" hidden><\/a>/u);
  assert.match(js,/\['#hot-wall-tv',\{x:96,y:23,w:66,h:46\}\]/u);
  assert.match(page,/<a id="hot-tv" class="hotspot" href="https:\/\/aliceljy\.github\.io\/videos\/" target="_blank" rel="noopener" aria-label="[^"]+" hidden><\/a>/u);
  assert.match(js,/\['#hot-tv',C\.funOffsets && C\.funOffsets\.cinema && \{x:C\.funOffsets\.cinema\[0\]\+8,y:C\.funOffsets\.cinema\[1\]\+2,w:94,h:32\}\]/u);
});
