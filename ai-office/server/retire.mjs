import Core from '../office-core.js';

// A colleague who leaves the roster (Dots, 2026-12) still sits in today's state file and in old daily history files:
// their timeline rows, their name in a hand-off event, a snack in their name. The strict schemas reject any id that is
// not on the roster, so without this the office would not start and those days would not replay.
// Only ids listed in config.retired are cut. Any other id that is not on the roster (a typo in the config, a desk
// commented out by mistake) is left alone, so the strict checks still stop the office and the data is kept.
// An entry is cut only if it was valid while the retired colleague was still on the roster: a record that is broken
// for another reason stays as it is and still fails the strict check. Everything left then goes through the same
// strict checks as before. The functions return how many things were cut, never what: the caller logs the number only.

const object = v => v !== null && typeof v === 'object' && !Array.isArray(v);
const goneSet = retired => new Set(Array.isArray(retired) ? retired : []);
// The roster as it was before they left: enough for the event and history schemas, which only look at ids.
const withRetired = (roster, gone) => [...roster, ...[...gone].filter(id => !roster.some(a => a.id === id)).map(id => ({ id }))];

// One event: an event about a retired colleague alone goes; one that also names others keeps the others, as long as
// the event still makes sense without them (a hand-off needs two people, so a hand-off to Dots goes whole).
export function pruneEvents(events, roster, retired) {
  const gone = goneSet(retired);
  if (!Array.isArray(events) || !gone.size) return { events, removed: 0 };
  const before = withRetired(roster, gone);
  let removed = 0;
  const out = [];
  for (const e of events) {
    if (!object(e)) { out.push(e); continue; }
    const strayId = e.id !== undefined && gone.has(e.id);
    const strayIds = Array.isArray(e.ids) && e.ids.some(id => gone.has(id));
    if (!strayId && !strayIds) { out.push(e); continue; }
    // Broken before they left (three people in a hand-off, a bad time): not ours to repair, the strict check decides.
    try { Core.validateSceneFields({ roster: before, events: [e] }); } catch { out.push(e); continue; }
    removed++;
    if (strayId) continue;
    const kept = e.ids.filter(id => !gone.has(id));
    if (!kept.length) continue;
    const next = { ...e, ids: kept };
    try { Core.validateSceneFields({ roster, events: [next] }); out.push(next); } catch { /* no longer a valid event: dropped */ }
  }
  return { events: out, removed };
}

function pruneTimeline(timeline, gone) {
  if (!Array.isArray(timeline)) return { timeline, removed: 0 };
  const out = timeline.filter(e => !object(e) || !gone.has(e.id));
  return { timeline: out, removed: timeline.length - out.length };
}

// The private state file, as loadState returns it. Mutates in place; returns the count.
export function pruneRetiredState(state, roster, retired) {
  const gone = goneSet(retired);
  if (!gone.size) return 0;
  let removed = 0;
  const dropKeys = obj => { if (!object(obj)) return; for (const id of Object.keys(obj)) if (gone.has(id)) { delete obj[id]; removed++; } };
  const keep = list => { if (!Array.isArray(list)) return list; const out = list.filter(id => !gone.has(id)); removed += list.length - out.length; return out; };
  dropKeys(state.members);
  dropKeys(state.quota);
  const scene = state.scene;
  if (!object(scene)) return removed;
  const t = pruneTimeline(scene.timeline, gone); scene.timeline = t.timeline; removed += t.removed;
  dropKeys(scene.timelineLast);
  const ev = pruneEvents(scene.events, roster, retired); scene.events = ev.events; removed += ev.removed;
  scene.dispatched = keep(scene.dispatched);
  if (object(scene.gate) && gone.has(scene.gate.id)) { scene.gate = null; removed++; }
  if (object(scene.snack) && gone.has(scene.snack.id)) { scene.snack = null; removed++; }
  dropKeys(scene.snackAtById);
  dropKeys(scene.gateBlocked);
  if (object(scene.supper) && Array.isArray(scene.supper.ids)) {
    scene.supper.ids = keep(scene.supper.ids);
    if (!scene.supper.ids.length) scene.supper = null;
  }
  for (const kind of ['huddle', 'review']) {
    const m = scene[kind];
    if (!object(m) || !Array.isArray(m.members)) continue;
    m.members = keep(m.members);
    if (!m.members.length) scene[kind] = null;
  }
  if (object(scene.windows)) for (const w of Object.values(scene.windows)) if (object(w) && Array.isArray(w.engines)) w.engines = keep(w.engines);
  if (object(scene.ring) && scene.ring.with !== undefined && scene.ring.with !== null && gone.has(scene.ring.with)) { scene.ring = null; removed++; }
  return removed;
}

// One parsed daily history file, before validateHistory. Returns a pruned copy and the count; stats stay as they were.
// A day that would not have passed even with them still on the roster is returned untouched, so it still fails closed.
export function pruneRetiredHistory(data, roster, retired, day = data?.day) {
  const gone = goneSet(retired);
  if (!object(data) || !gone.size) return { data, removed: 0 };
  try { Core.validateHistory(data, withRetired(roster, gone), day); } catch { return { data, removed: 0 }; }
  const ev = pruneEvents(data.events, roster, retired);
  const out = { ...data, events: ev.events };
  let removed = ev.removed;
  if (data.timeline !== undefined) { const t = pruneTimeline(data.timeline, gone); out.timeline = t.timeline; removed += t.removed; }
  return { data: out, removed };
}
