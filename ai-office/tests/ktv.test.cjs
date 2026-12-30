// 2026-12-30: the K 房 plays Alice's songs. Two things must not slip: a song she has not published yet getting into the
// list, and the audio being fetched before anyone asks for it.
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const read=f=>fs.readFileSync(path.join(__dirname,'..',f),'utf8');
const js=read('office.js'),page=read('index.html'),server=read('server/office-server.mjs');
const start=js.indexOf('const SONGS = ['),block=js.slice(start,js.indexOf(']];',start)+3);
const songs=new Function(`${block} return SONGS;`)();

test('the song list holds published songs only, each with a file name, a title, a line and a length',()=>{
  // Add a slug here only after the song is out on at least one of her channels.
  const PUBLISHED=['yuyange','yuyan','huanzhao','chiyibu','chunshan','toudaitang','buxiang'];
  assert.deepEqual(songs.map(s=>s[0]).sort(),[...PUBLISHED].sort());
  for(const s of songs){assert.equal(s.length,4);assert.ok(s[1]&&s[2]);assert.match(s[3],/^\d:\d\d$/u);}
});

test('songs come from her own site, which both content security policies already allow',()=>{
  assert.match(js,/const SONG_BASE = location\.hostname === 'aliceljy\.xyz' \? '\/songs\/' : 'https:\/\/aliceljy\.xyz\/songs\/'/u);
  for(const src of [page,server]) assert.match(src,/media-src 'self' https:\/\/aliceljy\.xyz;/u);
});

test('nothing is loaded until a song is tapped, and it can always be stopped',()=>{
  assert.match(page,/<audio id="song" preload="none"><\/audio>/u);
  assert.equal(js.split('song.src=').length,2,'only playSong sets the source');
  assert.match(js,/songNow\.addEventListener\('click',\(\)=>stopSong\(\)\)/u);
  assert.match(js,/song\.addEventListener\('ended',\(\)=>stopSong\(\)\)/u);
});

test('the K 房 hotspot sits on the room in every layout and is hidden in the MV and on the wallpaper',()=>{
  assert.match(js,/\['#hot-ktv',C\.funOffsets && C\.funOffsets\.ktv && \{x:C\.funOffsets\.ktv\[0\]\+2,y:C\.funOffsets\.ktv\[1\]\+2,w:106,h:48\}\]/u);
  assert.match(page,/<button id="hot-ktv" class="hotspot" type="button" aria-label="[^"]+" aria-expanded="false" aria-controls="jukebox" hidden><\/button>/u);
  assert.match(read('style.css'),/body\.mv \.song-now,body\.wall \.song-now\{display:none!important\}/u);
});
