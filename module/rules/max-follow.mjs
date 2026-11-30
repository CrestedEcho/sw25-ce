// Current HP/MP follow their max (character sheets).
//
// When max HP or max MP goes up (a modifier, an Active Effect, a feat or item rule, a level-up), current goes up
// by the same amount. When max goes down, current is capped at the new max (as before). The last max seen is
// stored on the actor (flags.sw25-ce.lastMax) so every change is counted once, whoever's client sees it.
// The first time an actor is seen, the max is only recorded; current is left alone.

export const FOLLOW_KEYS = Object.freeze(["hp", "mp"]);
const num = (v) => (v === null || v === undefined || v === "" || Number.isNaN(Number(v)) ? null : Number(v));

/**
 * The actor update needed after max HP/MP changed, or null when nothing changes.
 * @param {object} source   actor._source.system (stored values: hp.value, mp.value)
 * @param {object} derived  actor.system after prepareData (hp.max, mp.max)
 * @param {object} lastMax  flags["sw25-ce"].lastMax ({hp, mp}) or undefined
 * @returns {object|null} flat update
 */
export function followMaxPatch(source, derived, lastMax) {
  const patch = {};
  for (const k of FOLLOW_KEYS) {
    const max = num(derived?.[k]?.max);
    if (max === null) continue;
    const prev = num(lastMax?.[k]);
    if (prev !== max) patch[`flags.sw25-ce.lastMax.${k}`] = max;
    if (prev === null || prev === max) continue;
    const cur = num(source?.[k]?.value) ?? 0;
    let next = cur;
    if (max > prev) next = Math.min(cur + (max - prev), max);
    else if (cur > max) next = max;
    if (next !== cur) patch[`system.${k}.value`] = next;
  }
  return Object.keys(patch).length ? patch : null;
}

/* ------------------------------------------------------------------ */
/* Foundry glue                                                        */
/* ------------------------------------------------------------------ */
const pending = new Map();

/** Check one actor (debounced so an item drop that changes several things counts once). */
export function queueMaxFollow(actor) {
  if (!actor || actor.type !== "character" || !actor.id) return;
  const key = actor.uuid;
  clearTimeout(pending.get(key));
  pending.set(key, setTimeout(async () => {
    pending.delete(key);
    try {
      const patch = followMaxPatch(actor._source?.system, actor.system, actor.flags?.["sw25-ce"]?.lastMax);
      if (patch) await actor.update(patch, { sw25MaxFollow: true });
    } catch (err) { console.error("sw25-ce | HP/MP follow failed", err); }
  }, 50));
}

const actorOf = (doc) => {
  const p = doc?.parent;
  if (p?.documentName === "Actor") return p;
  if (p?.documentName === "Item" && p.parent?.documentName === "Actor") return p.parent;
  return null;
};

/** Only the user who made the change writes the follow-up, so it is never applied twice. */
export function registerMaxFollowHooks() {
  Hooks.on("createActor", (actor, options, userId) => {
    if (userId === game.user.id && actor.type === "character") queueMaxFollow(actor);
  });
  Hooks.on("updateActor", (actor, changes, options, userId) => {
    if (userId !== game.user.id || options?.sw25MaxFollow) return;
    queueMaxFollow(actor);
  });
  for (const ev of ["createItem", "updateItem", "deleteItem", "createActiveEffect", "updateActiveEffect", "deleteActiveEffect"]) {
    Hooks.on(ev, (doc, ...rest) => {
      const userId = rest[rest.length - 1];
      if (userId !== game.user.id) return;
      const actor = actorOf(doc);
      if (actor) queueMaxFollow(actor);
    });
  }
}

/** Characters with no recorded max yet: [{id, update}] to record their current max without touching HP/MP. */
export function initialMaxUpdates(actors) {
  const out = [];
  for (const a of actors ?? []) {
    if (a?.type !== "character" || a.lastMax) continue;
    const update = {};
    for (const k of FOLLOW_KEYS) { const m = num(a.system?.[k]?.max); if (m !== null) update[`flags.sw25-ce.lastMax.${k}`] = m; }
    if (Object.keys(update).length) out.push({ _id: a.id, ...update });
  }
  return out;
}

/** Ready hook (active GM only): record the max of every character that has none yet, so the next change counts. */
export async function recordInitialMax() {
  if (!game.user.isGM || game.user.id !== game.users.activeGM?.id) return;
  const plain = game.actors.map((a) => ({ id: a.id, type: a.type, system: a.system, lastMax: a.flags?.["sw25-ce"]?.lastMax }));
  const updates = initialMaxUpdates(plain);
  if (updates.length) await Actor.updateDocuments(updates, { sw25MaxFollow: true });
}
