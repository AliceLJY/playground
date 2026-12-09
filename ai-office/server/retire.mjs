import Core from '../office-core.js';

// A colleague who leaves the roster (Dots, 2026-12) still sits in today's state file and in old daily history files:
// their timeline rows, their name in a hand-off event, a snack in their name. The strict schemas reject any id that is
// not on the roster, so without this the office would not start and those days would not replay. These functions cut
// only what belongs to ids that are no longer on the roster; everything else then goes through the same strict checks.
// They return how many things were cut, never what: the caller logs the number only.

const object = v => v !== null && typeof v === 'object' && !Array.isArray(v);

// One event: an event about a retired colleague alone goes; one that also names others keeps the others, as long as
// the event still makes sense without them (a hand-off needs two people, so a hand-off to Dots goes whole).
export function pruneEvents(events, roster) {
  if (!Array.isArray(events)) return { events, removed: 0 };
  const ids = new Set(roster.map(a => a.id));
  let removed = 0;
  const out = [];
  for (const e of events) {
    if (!object(e)) { out.push(e); continue; }
    const strayId = e.id !== undefined && !ids.has(e.id);
    const strayIds = Array.isArray(e.ids) && e.ids.some(id => !ids.has(id));
    if (!strayId && !strayIds) { out.push(e); continue; }
    removed++;
    if (strayId) continue;
    const kept = e.ids.filter(id => ids.has(id));
    if (!kept.length) continue;
    const next = { ...e, ids: kept };
    try { Core.validateSceneFields({ roster, events: [next] }); out.push(next); } catch { /* no longer a valid event: dropped */ }
  }
  return { events: out, removed };
}

function pruneTimeline(timeline, ids) {
  if (!Array.isArray(timeline)) return { timeline, removed: 0 };
  const out = timeline.filter(e => !object(e) || ids.has(e.id));
  return { timeline: out, removed: timeline.length - out.length };
}

// The private state file, as loadState returns it. Mutates in place; returns the count.
export function pruneRetiredState(state, roster) {
  const ids = new Set(roster.map(a => a.id));
  let removed = 0;
  const dropKeys = obj => { if (!object(obj)) return; for (const id of Object.keys(obj)) if (!ids.has(id)) { delete obj[id]; removed++; } };
  const keep = list => { if (!Array.isArray(list)) return list; const out = list.filter(id => ids.has(id)); removed += list.length - out.length; return out; };
  dropKeys(state.members);
  dropKeys(state.quota);
  const scene = state.scene;
  if (!object(scene)) return removed;
  const t = pruneTimeline(scene.timeline, ids); scene.timeline = t.timeline; removed += t.removed;
  dropKeys(scene.timelineLast);
  const ev = pruneEvents(scene.events, roster); scene.events = ev.events; removed += ev.removed;
  scene.dispatched = keep(scene.dispatched);
  if (object(scene.gate) && !ids.has(scene.gate.id)) { scene.gate = null; removed++; }
  if (object(scene.snack) && !ids.has(scene.snack.id)) { scene.snack = null; removed++; }
  dropKeys(scene.snackAtById);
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
  if (object(scene.ring) && scene.ring.with !== undefined && scene.ring.with !== null && !ids.has(scene.ring.with)) { scene.ring = null; removed++; }
  return removed;
}

// One parsed daily history file, before validateHistory. Returns a pruned copy and the count; stats stay as they were.
export function pruneRetiredHistory(data, roster) {
  if (!object(data)) return { data, removed: 0 };
  const ids = new Set(roster.map(a => a.id));
  const ev = pruneEvents(data.events, roster);
  const out = { ...data, events: ev.events };
  let removed = ev.removed;
  if (data.timeline !== undefined) { const t = pruneTimeline(data.timeline, ids); out.timeline = t.timeline; removed += t.removed; }
  return { data: out, removed };
}
