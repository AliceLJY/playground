import http from 'node:http';
import { readFile, writeFile, rename, mkdir, chmod, stat } from 'node:fs/promises';
import { createHash, timingSafeEqual } from 'node:crypto';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { collect } from './collectors.mjs';
import { STATUSES, iso, cleanText, cleanNotice, taskCategory, reduceMember, RateLimiter, appendNotice, beijingDay } from './core.mjs';
import { collectScene, reduceScene, applyMeeting, applyCall, sceneView, migrateScene, noteVisitor, noteTreat, noteMeet, noteQuota, noteGate, configureHistory } from './scene.mjs';
import { auditTail } from './makoto.mjs';
import { historyReader } from './history.mjs';
import { pruneRetiredState } from './retire.mjs';
import Core from '../office-core.js';
const MINUTE_MS = 60_000;

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PRIVATE = path.join(os.homedir(), '.config', 'ai-office');
const ASSETS = new Map([['/', ['index.html', 'text/html']], ['/index.html', ['index.html', 'text/html']], ['/office.js', ['office.js', 'text/javascript']], ['/office-core.js', ['office-core.js', 'text/javascript']], ['/style.css', ['style.css', 'text/css']], ['/demo-script.json', ['demo-script.json', 'application/json']]]);

// What a visitor may bring: the menu on the page, nothing free-form ever crosses the wire.
export const MEET_KINDS = ['pitch', 'research', 'learn', 'chat'];
export const TREAT_KINDS = ['milktea', 'coffee', 'cake', 'melon', 'dimsum'];

export function validateConfig(config) {
  if (!config || !Array.isArray(config.roster) || config.roster.length < 1 || config.roster.length > 11) throw new Error('Config must define 1 to 11 roles');
  if (config.historyDir !== undefined && (typeof config.historyDir !== 'string' || !config.historyDir.trim())) throw new Error('Invalid history directory');
  if (config.radarLedgers !== undefined && (!Array.isArray(config.radarLedgers) || config.radarLedgers.length > 8 || config.radarLedgers.some(p => typeof p !== 'string' || !p.trim()))) throw new Error('Invalid radar ledgers');
  if (config.makotoAudit !== undefined && config.makotoAudit !== null && typeof config.makotoAudit !== 'string') throw new Error('Invalid audit path');
  const ids = new Set(), desks = new Set();
  for (const a of config.roster) {
    if (!/^[a-z][a-z0-9_-]{0,31}$/.test(a.id) || ['constructor', 'prototype', '__proto__'].includes(a.id) || ids.has(a.id)) throw new Error('Invalid or duplicate role id');
    ids.add(a.id);
    if (typeof a.name !== 'string' || !a.name.trim() || a.name.length > 24 || typeof a.role !== 'string' || a.role.length > 32 || !/^#[0-9a-f]{6}$/i.test(a.color)) throw new Error('Invalid role presentation');
    if (!['cc', 'codex', 'launchd', 'etwin', 'artifacts', 'statusfiles', 'push', 'courier', 'github'].includes(a.source?.type)) throw new Error('Invalid role source');
    if (a.source.type === 'github') {
      const g = a.source;
      if (!/^[A-Za-z0-9](?:[A-Za-z0-9-]{0,37}[A-Za-z0-9])?$/.test(g.user || '')) throw new Error('Invalid GitHub user');
      if (g.branchPrefix !== undefined && !/^[A-Za-z0-9._-]+\/[A-Za-z0-9._-]*$/.test(g.branchPrefix)) throw new Error('Invalid branch prefix');
      if (g.command !== undefined && !(Array.isArray(g.command) && g.command.length >= 1 && g.command.length <= 8 && g.command.every(c => typeof c === 'string' && c && !/[\0\n]/.test(c)) && path.isAbsolute(g.command[0]))) throw new Error('Invalid GitHub command');
      if (g.intervalMs !== undefined && !(Number.isInteger(g.intervalMs) && g.intervalMs >= 120_000 && g.intervalMs <= 3_600_000)) throw new Error('Invalid GitHub interval');
      if (g.busyMinutes !== undefined && !(Number.isInteger(g.busyMinutes) && g.busyMinutes >= 3 && g.busyMinutes <= 120)) throw new Error('Invalid busy minutes');
      if (g.waitLabel !== undefined && (typeof g.waitLabel !== 'string' || Array.from(g.waitLabel).length > 16)) throw new Error('Invalid wait label');
    }
    if (a.source?.type === 'artifacts' && a.source.directories !== undefined && (!Array.isArray(a.source.directories) || !a.source.directories.length || a.source.directories.some(d => typeof d?.path !== 'string'))) throw new Error('Invalid directories');
    // Looks follow the person, not the desk: `look` (0–11, default the desk number) picks the hair, colours and accessory,
    // so two colleagues can swap desks without swapping faces.
    if (a.look !== undefined && (!Number.isInteger(a.look) || a.look < 0 || a.look > 11)) throw new Error('Invalid look');
    // What "away" means for this desk, in the drawer: a box asleep in the cloud is not the same as a mirror that only syncs every two hours.
    if (a.awayPost !== undefined && a.awayPost !== 'kitchen') throw new Error('Invalid away post');
    if (a.awayLabel !== undefined && (typeof a.awayLabel !== 'string' || !a.awayLabel.trim() || Array.from(a.awayLabel).length > 16)) throw new Error('Invalid away label');
    if (a.desk !== undefined && (!Number.isInteger(a.desk) || a.desk < 0 || a.desk > 10 || desks.has(a.desk))) throw new Error('Invalid desk'); if (a.desk !== undefined) desks.add(a.desk);
  }
  // Who has left (["dots"]): only these ids are cut from saved state and old days. Never someone still on the roster.
  if (config.retired !== undefined && !(Array.isArray(config.retired) && config.retired.length <= 32 && new Set(config.retired).size === config.retired.length
    && config.retired.every(id => typeof id === 'string' && /^[a-z][a-z0-9_-]{0,31}$/.test(id) && !['constructor', 'prototype', '__proto__'].includes(id) && !ids.has(id)))) throw new Error('Invalid retired list');
  return config;
}

// Where guests came from, by Beijing day: { '2026-11-05': { xhs: 12, x: 3 } }. Private: never in either snapshot,
// the page shows nothing about it. Kept for 90 days; an unknown label is counted as 'other'.
const SOURCES = new Set(['xhs', 'wechat', 'x', 'youtube', 'weibo', 'douyin', 'bilibili', 'github', 'search', 'qq', 'direct', 'other']);
function cleanSources(raw) {
  const out = {};
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
  for (const day of Object.keys(raw).filter(d => /^\d{4}-\d{2}-\d{2}$/.test(d)).sort().slice(-90)) {
    const row = raw[day]; if (!row || typeof row !== 'object') continue;
    out[day] = Object.fromEntries(Object.entries(row).filter(([k, v]) => SOURCES.has(k) && Number.isInteger(v) && v >= 0 && v <= 1e9));
  }
  return out;
}
function noteSource(state, label, now) {
  const src = SOURCES.has(label) ? label : 'other', day = beijingDay(now);
  state.sources = state.sources || {}; const row = state.sources[day] = state.sources[day] || {};
  row[src] = (row[src] || 0) + 1;
  const days = Object.keys(state.sources).sort(); while (days.length > 90) delete state.sources[days.shift()];
  // New visits per Beijing hour, so a burst can be matched to the time a link went out. Same 90 days, never published.
  const hour = new Date(now + 8 * 3600_000).getUTCHours();
  state.visitHours = state.visitHours || {}; const hrs = state.visitHours[day] = state.visitHours[day] || Array(24).fill(0);
  hrs[hour] += 1;
  const hd = Object.keys(state.visitHours).sort(); while (hd.length > 90) delete state.visitHours[hd.shift()];
}

async function loadState(file, now = Date.now()) {
  try {
    const data = JSON.parse(await readFile(file, 'utf8'));
    if (data.version !== 1 || !data.members || !Array.isArray(data.notices)) throw new Error();
    data.notices = data.notices.filter(n => typeof n.text === 'string' && Number.isFinite(Date.parse(n.at))).slice(-20).map(n => ({ at: n.at, text: cleanNotice(n.text) }));
    data.visitorsTotal = Number.isInteger(data.visitorsTotal) && data.visitorsTotal >= 0 ? data.visitorsTotal : 0;
    data.sources = cleanSources(data.sources);
    data.visitHours = Object.fromEntries(Object.entries(data.visitHours && typeof data.visitHours === 'object' ? data.visitHours : {}).filter(([d, h]) => /^\d{4}-\d{2}-\d{2}$/.test(d) && Array.isArray(h) && h.length === 24 && h.every(n => Number.isInteger(n) && n >= 0)).sort().slice(-90));
    data.treats = (Array.isArray(data.treats) ? data.treats : []).filter(t => TREAT_KINDS.includes(t?.kind) && Number.isFinite(Date.parse(t.at))).slice(-50).map(t => ({ kind: t.kind, at: t.at }));
    data.meets = (Array.isArray(data.meets) ? data.meets : []).filter(t => MEET_KINDS.includes(t?.kind) && typeof t.at === 'string' && Number.isFinite(Date.parse(t.at))).slice(-50).map(t => ({ kind: t.kind, at: t.at }));
    const day = beijingDay(now);
    if (data.meetDay !== day || !data.meetCounts || typeof data.meetCounts !== 'object' || Array.isArray(data.meetCounts)) {
      data.meetDay = day; data.meetCounts = {};
      for (const m of data.meets) if (beijingDay(Date.parse(m.at)) === day) data.meetCounts[m.kind] = (data.meetCounts[m.kind] || 0) + 1;
    } else data.meetCounts = Object.fromEntries(Object.entries(data.meetCounts).filter(([k,v]) => MEET_KINDS.includes(k) && Number.isInteger(v) && v >= 0 && v <= 1e9));
    data.scene = migrateScene(data, now);
    return data;
  } catch (e) {
    if (e.code === 'ENOENT') { const data = { version: 1, members: {}, notices: [], visitorsTotal: 0, sources: {}, treats: [], meets: [], meetDay: beijingDay(now), meetCounts: {} }; data.scene = migrateScene(data, now); return data; }
    throw new Error('Private state is unreadable or invalid; preserve it and repair before restart');
  }
}

export async function createOffice({ config, token, botKeys: botKeys_ = {}, stateFile, clock = Date.now, collector = collect, sceneCollector = collectScene, backfill = null }) {
  validateConfig(config);
  if (typeof token !== 'string' || token.trim().length < 24) throw new Error('Missing or invalid private token');
  const expected = createHash('sha256').update(`Bearer ${token.trim()}`).digest();
  // Per-bot keys for the public guest report path: a key moves only that one desk, nothing else. Cosmetic by design.
  // A bot that cannot keep a secret (an agent with no credential store) may be marked "open" by the owner: its desk
  // takes reports with no key. The harm is bounded the same way a leaked key would be: that one desk, five words,
  // rate limited. Everything else still needs its key or the private token.
  const botKeys = new Map();
  for (const [id, key] of Object.entries(botKeys_ || {})) {
    if (!config.roster.some(a => a.id === id)) throw new Error(`Unknown bot in keys: ${id}`);
    if (key === 'open') { botKeys.set(id, 'open'); continue; }
    if (typeof key !== 'string' || key.trim().length < 24) throw new Error(`Invalid bot key for ${id}`);
    botKeys.set(id, createHash('sha256').update(key.trim()).digest());
  }
  const log = (msg) => console.error(`${new Date().toISOString()} ${msg}`);
  const state = await loadState(stateFile, clock());
  // Someone who left the roster (Dots, 2026-12) still sits in the saved state: cut only the entries of ids listed in
  // config.retired, then check the rest as strictly as ever. Any other unknown id still stops the office. Only the number goes to the log.
  const retired = pruneRetiredState(state, config.roster, config.retired);
  if (retired) log(`state: pruned ${retired} entries for roles no longer on the roster`);
  // Apply the same strict public schemas to persisted extensions before any projection.
  Core.validateSceneFields({ roster: config.roster, scene: { ...Core.emptyScene(), gate: state.scene.gate }, stats: state.scene.stats });
  Core.validateHistory({ day: state.scene.stats.day, events: [], stats: { today: state.scene.stats.today }, ...(state.scene.timeline !== undefined ? { timeline: state.scene.timeline } : {}), ...(state.scene.timelineTruncated !== undefined ? { timelineTruncated: state.scene.timelineTruncated } : {}) }, config.roster);
  const historyDir = config.historyDir || path.join(path.dirname(stateFile), 'history');
  configureHistory(state.scene, historyDir);
  const history = historyReader(historyDir, config.roster, log, config.retired || []), audit = auditTail(config.makotoAudit);
  state.scene.timelineNeedsSnapshot = true;
  // Restart never turns already-present ledger rows into a new issue.
  delete state.scene.radarSeen;
  let radarBaseline = true;
  const rosterIds = new Set(config.roster.map(a => a.id));
  state.quota = Object.fromEntries(Object.entries(state.quota || {}).filter(([id, until]) => rosterIds.has(id) && Number.isFinite(until) && until > clock()));
  function observeMembers(before, now) {
    const transitions = [...rosterIds].map(id => ({ id, before: before[id] || {}, after: state.members[id] || {} })).filter(t => t.before.status !== t.after.status);
    for (const {id, after} of transitions) if (after.status === 'busy' && state.quota[id]) { delete state.quota[id]; noteQuota(state.scene, id, true, now); }
    for (const [id, until] of Object.entries(state.quota)) if (until <= now) delete state.quota[id];
    state.scene = reduceScene(state.scene, { transitions, members: Object.fromEntries([...rosterIds].map(id => [id, state.members[id] || { status: 'unknown' }])) }, now);
  }
  // Counts from the session records before the office could see (tools/backfill-scene.mjs): added to the live totals.
  const before = backfill && typeof backfill === 'object' ? { since: /^\d{4}-\d{2}-\d{2}$/.test(backfill.since) ? backfill.since : null, meetings: Number.isInteger(backfill.meetingsTotal) ? backfill.meetingsTotal : 0, handoffs: Number.isInteger(backfill.handoffsTotal) ? backfill.handoffsTotal : 0, calls: Number.isInteger(backfill.callsTotal) ? backfill.callsTotal : 0 } : null;
  const limiter = new RateLimiter();
  // People looking at the public page: each page keeps a random tag for its tab and says hello every ten seconds;
  // a tag silent for 45 s has left. Only a count ever leaves the server. Capped so a flood cannot grow memory.
  const VISIT_TTL = 45_000, VISIT_CAP = 200;
  const visitors = new Map();
  // A tab hidden in a desktop browser has its timer slowed to once a minute, so its hello arrives after the 45 s above
  // and it would enter the book again every minute. The book therefore counts a tag again only after 30 min of silence.
  const VISIT_AGAIN = 30 * 60_000, COUNTED_CAP = 5000;
  const counted = new Map();
  function countedRecently(tag, now) {
    for (const [t, at] of counted) { if (now - at > VISIT_AGAIN || counted.size > COUNTED_CAP) counted.delete(t); else break; }
    const was = counted.has(tag) && now - counted.get(tag) <= VISIT_AGAIN;
    counted.delete(tag); counted.set(tag, now);
    return was;
  }
  function visitorCount(now) {
    for (const [tag, at] of visitors) if (now - at > VISIT_TTL) visitors.delete(tag);
    return visitors.size;
  }
  let writes = Promise.resolve(), polling = false, updatedAt = iso(clock());
  // The page files' newest mtime, refreshed each poll: a page that has been open for days (the desktop wallpaper) reloads
  // itself when this changes, instead of running yesterday's script against today's feed.
  let build = '';
  async function readBuild() {
    try { build = String(Math.max(...await Promise.all([...new Set([...ASSETS.values()].map(v => v[0]))].map(async f => (await stat(path.join(ROOT, f))).mtimeMs)))); } catch { /* keep the last one */ }
  }

  function persist() {
    const body = JSON.stringify(state);
    const job = writes.catch(() => {}).then(async () => {
      await mkdir(path.dirname(stateFile), { recursive: true, mode: 0o700 });
      const tmp = stateFile + '.tmp';
      await writeFile(tmp, body, { mode: 0o600 });
      await chmod(tmp, 0o600);
      await rename(tmp, stateFile);
    });
    writes = job;
    return job;
  }

  function snapshot() {
    return { updatedAt, roster: config.roster.map(a => {
      const m = state.members[a.id] || {};
      return { id: a.id, ...(a.awayPost !== undefined ? { awayPost: a.awayPost } : {}), ...(a.desk !== undefined ? { desk: a.desk } : {}), ...(a.awayLabel ? { awayLabel: cleanText(a.awayLabel, 16) } : {}), ...(a.look !== undefined ? { look: a.look } : {}), ...(a.source?.type === 'courier' ? { courier: true } : {}), name: cleanText(a.name, 24), role: cleanText(a.role, 32), color: a.color, status: STATUSES.includes(m.status) ? m.status : 'unknown', statusSince: m.statusSince || updatedAt, badge: cleanText(m.badge || '', 16), workedToday: Number.isFinite(m.workedMs) && m.workedDay === beijingDay(clock()) ? Math.round(m.workedMs) : 0 };
    }), quota: Object.fromEntries(Object.entries(state.quota).filter(([,until]) => until > clock()).map(([id,until]) => [id,iso(until)])), notices: state.notices.map(n => ({ ...n })), demo: false, ...(build ? { build } : {}), visitors: visitorCount(clock()), visitorsTotal: state.visitorsTotal || 0, treats: (state.treats || []).slice(-10), treatsToday: treatsToday(), meets: state.meets.slice(-10), meetsToday: meetsToday(), ...sceneSnapshot() };
  }
  function sceneSnapshot() {
    const view = sceneView(state.scene, rosterIds, clock());
    view.stats.visitorsTotal = state.visitorsTotal || 0;
    if (before) {
      view.stats.meetingsTotal += before.meetings; view.stats.handoffsTotal += before.handoffs; view.stats.callsTotal += before.calls;
      if (before.since && before.since < view.stats.since) view.stats.since = before.since;
    }
    return view;
  }
  function treatsToday() {
    const day = beijingDay(clock()), counts = {};
    for (const t of state.treats || []) if (beijingDay(Date.parse(t.at)) === day) counts[t.kind] = (counts[t.kind] || 0) + 1;
    return counts;
  }
  function meetsToday() {
    return state.meetDay === beijingDay(clock()) ? { ...state.meetCounts } : {};
  }
  const meetBy = new Map(); // ephemeral tags only; never persist an identity or IP
  const treatBy = new Map(); // visitor tag -> last treat time: one a minute each

  const COLLECT_TIMEOUT = 10_000, SUSPEND_AFTER_TIMEOUT = 30 * 60_000;
  const suspended = new Map(), gateBy = new Map();
  async function auditOnce(start = false) {
    let timer;
    try { return await Promise.race([start ? audit.start() : audit.read(), new Promise(resolve => { timer = setTimeout(() => { log('audit collector timed out'); resolve([]); }, COLLECT_TIMEOUT); })]); }
    finally { clearTimeout(timer); }
  }
  await auditOnce(true);
  // The room's own signals (wrappers in ps, df, the backup log) share the same rule: never let one hang the tick.
  async function sceneOnce() {
    let timer;
    try {
      return await Promise.race([sceneCollector({ roster: rosterIds, ...(config.scene || {}), ...(config.radarLedgers !== undefined ? { radarLedgers: config.radarLedgers } : {}) }, clock()), new Promise((_, reject) => { timer = setTimeout(() => reject(new Error('timeout')), COLLECT_TIMEOUT); })]);
    } catch (e) { if (e?.message === 'timeout') log('scene collector timed out'); return {}; }
    finally { clearTimeout(timer); }
  }
  async function poll({ save = true } = {}) {
    if (polling) return;
    polling = true;
    try {
      // A collector cannot overwrite a push arriving while it is reading the OS.
      const results = await Promise.all(config.roster.map(async a => {
        // A collector that never returns (a TCC-blocked open on a protected folder hangs forever under launchd)
        // must not freeze every other desk: race it against a timeout, then leave that source alone for a while,
        // since each hung read also pins one of libuv's few worker threads.
        if ((suspended.get(a.id) || 0) > clock()) return { error: true };
        let timer;
        const started = clock(), work = collector(a.source, state.members[a.id] || {}, { now: started, log });
        try {
          return await Promise.race([
            work,
            new Promise((_, reject) => { timer = setTimeout(() => reject(new Error('timeout')), COLLECT_TIMEOUT); })
          ]);
        } catch (e) {
          if (e?.message === 'timeout') {
            suspended.set(a.id, clock() + SUSPEND_AFTER_TIMEOUT); log(`collector ${a.id} timed out after ${COLLECT_TIMEOUT} ms; suspended for ${SUSPEND_AFTER_TIMEOUT / 60000} min`);
            // Slow is not hung: a read that does come back frees its worker thread, so the desk is polled again at once
            // (Grok Bot showed 信号不明 for 30 min twice on 11-01 after single timeouts). A real TCC hang never settles.
            work.finally(() => { suspended.delete(a.id); log(`collector ${a.id} came back after ${clock() - started} ms; resumed`); }).catch(() => {});
          }
          return { error: true };
        } finally { clearTimeout(timer); }
      }));
      const sceneSignal = await sceneOnce(), blocks = await auditOnce(); await readBuild();
      const now = clock();
      if (Number.isInteger(sceneSignal.radarCount)) {
        sceneSignal.radarBaseline = radarBaseline; radarBaseline = false;
      }
      state.scene = reduceScene(state.scene, sceneSignal, now);
      if (rosterIds.has('cc')) for (const at of blocks) noteGate(state.scene, 'cc', false, beijingDay(at) === beijingDay(now) && at <= now ? at : now);
      const beforeMembers = { ...state.members };
      config.roster.forEach((a, i) => {
        const prev = state.members[a.id] || {};
        const signal = results[i];
        state.members[a.id] = reduceMember(a.source, signal, { ...prev, memory: { ...prev.memory, ...signal?.memory } }, now);
      });
      observeMembers(beforeMembers, now);
      updatedAt = iso(now);
      if (save) await persist();
    } finally { polling = false; }
  }

  const reply = (res, code, value, extra = {}) => {
    res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...(code === 429 ? { 'Retry-After': '2' } : {}), ...extra });
    res.end(JSON.stringify(value));
  };
  // The guest view: the same desks and statuses, no board and no badge text, readable from the public page's origin
  // only. It is what a path-limited public proxy (tailscale funnel /office -> /guest) exposes; nothing else is reachable.
  // 2026-12-20 the public page moved from GitHub Pages to Cloudflare (play.aliceljy.xyz); the old origin stays while it redirects.
  const GUEST_ORIGINS = new Set(['https://play.aliceljy.xyz', 'https://aliceljy.github.io']);
  function guestSnapshot() {
    // The public feed is the show, not a log: times are rounded to the minute so nobody can read a work diary
    // off it with a script; the board and badge text stay private.
    const full = snapshot(), minute = ms => Math.floor(ms / 60_000) * 60_000;
    for (const kind of ['souvenir', 'radar', 'gate']) if (full.scene[kind]) full.scene[kind].at = iso(minute(Date.parse(full.scene[kind].at)));
    for (const e of full.events) if (e.kind === 'gate') e.at = iso(minute(Date.parse(e.at)));
    if (full.scene.snack) full.scene.snack.at = iso(minute(Date.parse(full.scene.snack.at)));
    if (full.scene.supper) full.scene.supper.at = iso(minute(Date.parse(full.scene.supper.at)));
    if (full.scene.meeting?.roundAt) full.scene.meeting.roundAt = iso(minute(Date.parse(full.scene.meeting.roundAt)));
    delete full.build; // the public page is served from elsewhere; its own files are not these
    // The board's notes stay private; how many came in today is not, and the wall board pins that many.
    const noticesToday = full.notices.filter(n => beijingDay(Date.parse(n.at)) === beijingDay(clock())).length;
    return { ...full, roster: full.roster.map(a => ({ ...a, badge: '', statusSince: iso(minute(Date.parse(a.statusSince))), workedToday: minute(a.workedToday) })), notices: [], noticesToday, guest: true };
  }
  // Everything under /guest/ sits on the public internet through the funnel: a per-address budget keeps one
  // script from turning the machine into a free ping target. The page itself needs 12 requests a minute per tab.
  const GUEST_LIMIT = 120, GUEST_WINDOW = 60_000, guestHits = new Map();
  function guestAllowed(req, now) {
    // The funnel sets X-Forwarded-For; the last entry is the one the proxy itself appended.
    const forwarded = String(req.headers['x-forwarded-for'] || '').split(',').map(s => s.trim()).filter(Boolean);
    const ip = forwarded.at(-1) || req.socket?.remoteAddress || 'unknown';
    for (const [k, rec] of guestHits) if (now - rec.start > GUEST_WINDOW * 2) guestHits.delete(k);
    if (guestHits.size > 10_000) guestHits.clear();
    let rec = guestHits.get(ip);
    if (!rec || now - rec.start > GUEST_WINDOW) { rec = { start: now, n: 0 }; guestHits.set(ip, rec); }
    rec.n++;
    return rec.n <= GUEST_LIMIT ? null : Math.ceil((GUEST_WINDOW - (now - rec.start)) / 1000);
  }
  const server = http.createServer(async (req, res) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('Content-Security-Policy', "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data: blob:; media-src 'self' https://aliceljy.xyz; connect-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'");
    try {
      const rawPath = req.url.split('?')[0];
      if (rawPath.startsWith('/guest/')) {
        res.setHeader('Vary', 'Origin');
        if (GUEST_ORIGINS.has(req.headers.origin)) res.setHeader('Access-Control-Allow-Origin', req.headers.origin);
      }
      if (/\.\.|%2e|%2f|%5c|\\/i.test(rawPath)) return reply(res, 404, { error: 'Not found' });
      const url = new URL(req.url, 'http://127.0.0.1:3091');
      if (req.method === 'GET' && url.pathname === '/api/state') return reply(res, 200, snapshot());
      if (url.pathname.startsWith('/guest/') && url.pathname !== '/guest/meet') {
        const retry = guestAllowed(req, clock());
        if (retry !== null) { req.resume(); return reply(res, 429, { error: 'Rate limited' }, { 'Retry-After': String(retry), 'Cache-Control': 'no-store' }); }
      }
      const historyPath = url.pathname.match(/^(\/guest)?\/api\/history(?:\/(.*))?$/);
      if (req.method === 'GET' && historyPath) {
        if (url.search) return reply(res, 404, { error: 'Not found' });
        const value = historyPath[2] === undefined ? { days: await history.list() } : await history.get(historyPath[2], !!historyPath[1]);
        return reply(res, value ? 200 : 404, value || { error: 'Not found' });
      }
      if (req.method === 'GET' && url.pathname === '/guest/api/state') {
        const origin = req.headers.origin;
        return reply(res, 200, guestSnapshot(), { Vary: 'Origin', ...(GUEST_ORIGINS.has(origin) ? { 'Access-Control-Allow-Origin': origin } : {}) });
      }
      if (req.method === 'OPTIONS' && ['/guest/treat', '/guest/meet'].includes(url.pathname)) {
        const origin = req.headers.origin;
        if (!GUEST_ORIGINS.has(origin)) return reply(res, 404, { error: 'Not found' });
        res.writeHead(204, { 'Access-Control-Allow-Origin': origin, 'Access-Control-Allow-Methods': 'POST', 'Access-Control-Allow-Headers': 'content-type', 'Access-Control-Max-Age': '600', Vary: 'Origin' }); res.end(); return;
      }
      if (req.method === 'GET' && url.pathname === '/guest/visit') {
        const origin = req.headers.origin, tag = url.searchParams.get('v') || '';
        const cors = { Vary: 'Origin', 'Cache-Control': 'no-store', ...(GUEST_ORIGINS.has(origin) ? { 'Access-Control-Allow-Origin': origin } : {}) };
        if (!/^[a-f0-9]{16,32}$/.test(tag)) return reply(res, 400, { error: 'Invalid visitor tag' }, cors);
        const now = clock();
        if (!limiter.take(`visit:${tag}`, now)) return reply(res, 429, { error: 'Rate limited' }, cors);
        visitorCount(now);
        // A tag heard for the first time is one more guest in the book, kept across restarts; a tab that goes quiet
        // for 30 min and comes back counts again (it is a new visit). Shorter gaps only re-enter the room.
        if (!visitors.has(tag) && visitors.size < VISIT_CAP) {
          visitors.set(tag, now);
          if (!countedRecently(tag, now)) { state.visitorsTotal = (state.visitorsTotal || 0) + 1; noteVisitor(state.scene, now); noteSource(state, url.searchParams.get('s') || 'direct', now); await persist(); }
        } else if (visitors.has(tag)) { visitors.set(tag, now); countedRecently(tag, now); }
        return reply(res, 200, { ok: true, visitors: visitors.size, visitorsTotal: state.visitorsTotal || 0 }, cors);
      }
      if (req.method === 'POST' && url.pathname === '/guest/meet') {
        const origin = req.headers.origin;
        const cors = { Vary: 'Origin', ...(GUEST_ORIGINS.has(origin) ? { 'Access-Control-Allow-Origin': origin } : {}) };
        if (req.headers.authorization !== undefined || req.headers['x-office-key'] !== undefined || url.search) { req.resume(); return reply(res, 400, { error: 'No credentials or query accepted' }, cors); }
        if (Number(req.headers['content-length']) > 256) { req.resume(); return reply(res, 400, { error: 'Body too large' }, cors); }
        let size = 0, parts = [];
        for await (const part of req) { size += part.length; if (size > 256) { reply(res, 400, { error: 'Body too large' }, cors); return; } parts.push(part); }
        let data;
        try { data = JSON.parse(Buffer.concat(parts).toString('utf8')); } catch { return reply(res, 400, { error: 'Invalid JSON' }, cors); }
        if (!data || Array.isArray(data) || typeof data !== 'object' || Object.keys(data).some(k => !['kind','v'].includes(k)) || !MEET_KINDS.includes(data.kind) || typeof data.v !== 'string' || !/^[a-f0-9]{16,32}$/.test(data.v)) return reply(res, 400, { error: 'Invalid meet' }, cors);
        const now = clock(), gap = 5 * MINUTE_MS;
        for (const [tag, at] of meetBy) if (now - at >= gap) { meetBy.delete(tag); limiter.actors.delete(`meet:${tag}`); }
        if (meetBy.has(data.v)) return reply(res, 429, { error: 'One reception every five minutes' }, { ...cors, 'Retry-After': String(Math.ceil((gap - (now - meetBy.get(data.v))) / 1000)) });
        if (!limiter.take(`meet:${data.v}`, now)) return reply(res, 429, { error: 'Rate limited' }, cors);
        meetBy.set(data.v, now);
        // Millisecond timestamp is also the public dedupe key; keep simultaneous requests distinct.
        const at = Math.max(now, Date.parse(state.meets.at(-1)?.at) + 1 || now);
        const entry = { kind: data.kind, at: iso(at) };
        state.meets = [...state.meets, entry].slice(-50);
        if (state.meetDay !== beijingDay(now)) { state.meetDay = beijingDay(now); state.meetCounts = {}; }
        state.meetCounts[data.kind] = (state.meetCounts[data.kind] || 0) + 1;
        noteMeet(state.scene, now);
        updatedAt = iso(now); await persist();
        return reply(res, 200, { ok: true, at: entry.at }, cors);
      }
      if (req.method === 'POST' && url.pathname === '/guest/treat') {
        const origin = req.headers.origin;
        const cors = { Vary: 'Origin', 'Cache-Control': 'no-store', ...(GUEST_ORIGINS.has(origin) ? { 'Access-Control-Allow-Origin': origin } : {}) };
        if (Number(req.headers['content-length']) > 256) { req.resume(); return reply(res, 413, { error: 'Body too large' }, cors); }
        let size = 0, parts = [];
        for await (const part of req) { size += part.length; if (size > 256) { reply(res, 413, { error: 'Body too large' }, cors); return; } parts.push(part); }
        let data;
        try { data = JSON.parse(Buffer.concat(parts).toString('utf8')); } catch { return reply(res, 400, { error: 'Invalid JSON' }, cors); }
        if (!data || typeof data !== 'object' || !TREAT_KINDS.includes(data.kind) || !/^[a-f0-9]{16,32}$/.test(String(data.v || ''))) return reply(res, 400, { error: 'Invalid treat' }, cors);
        const now = clock();
        for (const [tag, at] of treatBy) if (now - at > 10 * MINUTE_MS) treatBy.delete(tag);
        if (treatBy.has(data.v) && now - treatBy.get(data.v) < MINUTE_MS) return reply(res, 429, { error: 'One a minute, thank you' }, { ...cors, 'Retry-After': String(Math.ceil((MINUTE_MS - (now - treatBy.get(data.v))) / 1000)) });
        if (!limiter.take('treat', now)) return reply(res, 429, { error: 'Rate limited' }, cors);
        treatBy.set(data.v, now);
        const entry = { kind: data.kind, at: iso(now) };
        state.treats = [...(state.treats || []), entry].slice(-50); noteTreat(state.scene, data.kind, now);
        updatedAt = iso(now); await persist();
        return reply(res, 200, { ok: true, at: entry.at }, cors);
      }
      const guestReport = req.method === 'POST' && url.pathname.match(/^\/guest\/report\/([a-z][a-z0-9_-]{0,31})$/);
      if (guestReport) {
        const id = guestReport[1], keyHash = botKeys.get(id);
        const got = createHash('sha256').update(String(req.headers['x-office-key'] || '').trim()).digest();
        if (!keyHash || (keyHash !== 'open' && !timingSafeEqual(keyHash, got))) { req.resume(); return reply(res, 403, { error: 'Forbidden' }); }
        if (!/^application\/json(?:;|$)/i.test(req.headers['content-type'] || '')) { req.resume(); return reply(res, 415, { error: 'JSON required' }); }
        if (Number(req.headers['content-length']) > 1024) { req.resume(); return reply(res, 413, { error: 'Body too large' }); }
        let size = 0, parts = [];
        for await (const part of req) { size += part.length; if (size > 1024) { reply(res, 413, { error: 'Body too large' }); return; } parts.push(part); }
        let data;
        try { data = JSON.parse(Buffer.concat(parts).toString('utf8')); } catch { return reply(res, 400, { error: 'Invalid JSON' }); }
        const allowed = ['busy', 'waiting', 'done', 'idle', 'away'];
        if (!data || typeof data !== 'object' || !allowed.includes(data.status) || data.task != null && typeof data.task !== 'string') return reply(res, 400, { error: 'Invalid report' });
        const now = clock();
        if (!limiter.take(id, now)) return reply(res, 429, { error: 'Rate limited' });
        const beforeMembers = { ...state.members };
        const prev = state.members[id] || {};
        state.members[id] = { ...prev, status: data.status, statusSince: prev.status === data.status ? prev.statusSince : iso(now), lastSignalAt: now, push: { at: now, status: data.status, summary: taskCategory(data.task) } };
        observeMembers(beforeMembers, now);
        updatedAt = iso(now); await persist();
        return reply(res, 200, { ok: true });
      }
      if (url.pathname.startsWith('/guest/')) return reply(res, 404, { error: 'Not found' });
      if (req.method === 'POST' && ['/api/report', '/api/notice', '/api/meeting', '/api/call', '/api/quota', '/api/gate'].includes(url.pathname)) {
        const got = createHash('sha256').update(req.headers.authorization || '').digest();
        if (!timingSafeEqual(expected, got)) { req.resume(); return reply(res, 401, { error: 'Unauthorized' }); }
        if (!/^application\/json(?:;|$)/i.test(req.headers['content-type'] || '')) { req.resume(); return reply(res, 415, { error: 'JSON required' }); }
        if (Number(req.headers['content-length']) > 4096) { req.resume(); return reply(res, 413, { error: 'Body too large' }); }
        let size = 0, parts = [];
        for await (const part of req) {
          size += part.length;
          if (size > 4096) { reply(res, 413, { error: 'Body too large' }); return; }
          parts.push(part);
        }
        let data;
        try { data = JSON.parse(Buffer.concat(parts).toString('utf8')); } catch { return reply(res, 400, { error: 'Invalid JSON' }); }
        if (!data || typeof data !== 'object' || Array.isArray(data)) return reply(res, 400, { error: 'Invalid object' });
        const now = clock();
        if (url.pathname === '/api/gate') {
          if (Object.keys(data).sort().join(',') !== 'id,ok' || !rosterIds.has(data.id) || typeof data.ok !== 'boolean') return reply(res, 400, { error: 'Invalid gate' });
          if (gateBy.has(data.id) && now - gateBy.get(data.id) < 30000) return reply(res, 200, { ok: true });
          if (!limiter.take('gate:' + data.id, now)) return reply(res, 429, { error: 'Rate limited' });
          gateBy.set(data.id, now); noteGate(state.scene, data.id, data.ok, now);
        } else if (url.pathname === '/api/quota') {
          if (Object.keys(data).some(k => !['id','minutes','clear'].includes(k)) || !rosterIds.has(data.id) || (data.clear !== undefined && typeof data.clear !== 'boolean') || (data.minutes !== undefined && (!Number.isInteger(data.minutes) || data.minutes < 1 || data.minutes > 300))) return reply(res, 400, { error: 'Invalid quota' });
          if (!limiter.take('quota:' + data.id, now)) return reply(res, 429, { error: 'Rate limited' });
          if (data.clear === true) delete state.quota[data.id];
          else state.quota[data.id] = now + (data.minutes ?? 60) * MINUTE_MS;
          noteQuota(state.scene, data.id, data.clear === true, now);
        } else if (url.pathname === '/api/report') {
          const actor = config.roster.find(a => a.id === data.id);
          if (!actor || !STATUSES.includes(data.status) || data.summary != null && typeof data.summary !== 'string') return reply(res, 400, { error: 'Invalid report' });
          if (!limiter.take(actor.id, now)) return reply(res, 429, { error: 'Rate limited' });
          const beforeMembers = { ...state.members };
          const prev = state.members[actor.id] || {};
          state.members[actor.id] = { ...prev, status: data.status, statusSince: prev.status === data.status ? prev.statusSince : iso(now), lastSignalAt: now, push: { at: now, status: data.status, summary: taskCategory(data.summary) } };
          observeMembers(beforeMembers, now);
        } else if (url.pathname === '/api/meeting' || url.pathname === '/api/call') {
          // CC announcing a mutual review (start / round with the tally / end) or a consult-gpt call (start / end).
          const states = url.pathname === '/api/meeting' ? ['start', 'round', 'end'] : ['start', 'end'];
          if (!states.includes(data.state)) return reply(res, 400, { error: 'Invalid state' });
          if (!limiter.take(url.pathname, now)) return reply(res, 429, { error: 'Rate limited' });
          state.scene = url.pathname === '/api/meeting' ? applyMeeting(state.scene, data, now) : applyCall(state.scene, data, now);
        } else {
          if (typeof data.text !== 'string' || !cleanNotice(data.text)) return reply(res, 400, { error: 'Empty notice' });
          const courier = config.roster.find(a => a.source.type === 'courier')?.id || '$notice';
          if (!limiter.take(courier, now)) return reply(res, 429, { error: 'Rate limited' });
          state.notices = appendNotice(state.notices, data.text, now);
        }
        updatedAt = iso(now);
        await persist();
        return reply(res, 200, { ok: true });
      }
      const asset = ASSETS.get(url.pathname);
      if ((req.method === 'GET' || req.method === 'HEAD') && asset) {
        const body = await readFile(path.join(ROOT, asset[0]));
        res.writeHead(200, { 'Content-Type': `${asset[1]}; charset=utf-8`, 'Content-Length': body.length, 'Cache-Control': 'no-cache' });
        return res.end(req.method === 'HEAD' ? undefined : body);
      }
      return reply(res, 404, { error: 'Not found' });
    } catch { if (!res.headersSent) reply(res, 500, { error: 'Request could not be completed' }); else res.end(); }
  });
  server.requestTimeout = 5000;
  server.headersTimeout = 5000;
  server.timeout = 5000;
  return { server, poll, snapshot, flush: () => writes };
}

async function main() {
  if (process.argv.slice(2).some(a => a !== '--once')) throw new Error('Usage: node server/office-server.mjs [--once]');
  const configFile = path.join(PRIVATE, 'config.json'), tokenFile = path.join(PRIVATE, 'token');
  for (const file of [configFile, tokenFile]) {
    if ((await stat(file)).mode & 0o077) throw new Error('Private config and token must have mode 600');
  }
  let backfill = null;
  try { backfill = JSON.parse(await readFile(path.join(PRIVATE, 'backfill.json'), 'utf8')); } catch (e) { if (e.code !== 'ENOENT') console.error('Office backfill unreadable; totals start from zero'); }
  let botKeys = {};
  try { botKeys = JSON.parse(await readFile(path.join(PRIVATE, 'botkeys.json'), 'utf8')); } catch (e) { if (e.code !== 'ENOENT') throw e; }
  const office = await createOffice({ config: JSON.parse(await readFile(configFile, 'utf8')), token: await readFile(tokenFile, 'utf8'), botKeys, backfill, stateFile: path.join(PRIVATE, 'state.json') });
  if (process.argv.includes('--once')) {
    await office.poll({ save: false });
    process.stdout.write(JSON.stringify(office.snapshot()) + '\n'); return;
  }
  // Acquire the listening port before writing shared state: a second instance must not overwrite it.
  await new Promise((resolve, reject) => {
    office.server.once('error', reject);
    office.server.listen(3091, '127.0.0.1', resolve);
  });
  try { await office.poll(); } catch (error) { office.server.close(); throw error; }
  console.error('Office listening on http://127.0.0.1:3091');
  const interval = setInterval(() => office.poll().catch(() => console.error('Office state could not be saved')), 10_000);
  interval.unref();
  for (const sig of ['SIGINT', 'SIGTERM']) process.once(sig, () => {
    clearInterval(interval);
    office.server.close(async () => { await office.flush().catch(() => {}); });
    office.server.closeIdleConnections();
  });
}
if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) main().catch(() => { console.error('Office startup failed: check private config, token permissions, and state file'); process.exitCode = 1; });
