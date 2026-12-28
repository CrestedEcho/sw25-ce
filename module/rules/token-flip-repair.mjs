/**
 * Token Flip uses a world Actor ID in each face, even for a mere change of pose.
 * Foundry assigns a new Actor ID on a normal compendium import or duplicate.
 * Only self poses are remapped: a real transformation to a different Actor is
 * not the same thing as a change of artwork. This is independent of the module
 * being active; flags may already exist on actors imported with it disabled.
 */
const SYS = "sw25-ce";
const FACE_PATH = "flags.tokenflip.tokenfaces";
const MARK_PATH = `flags.${SYS}.tokenFlipSelf`;
const isObject = (v) => v && typeof v === "object" && !Array.isArray(v);
const isId = (v) => typeof v === "string" && /^[A-Za-z0-9]{16}$/.test(v);
const faceId = (v) => typeof v === "string" && v.length > 0;
const idOf = (d) => d?._id ?? d?.id;
const snapshot = (d) => d?.toObject?.() ?? d;
const facesOf = (t) => Array.isArray(t?.flags?.tokenflip?.tokenfaces) ? t.flags.tokenflip.tokenfaces : [];
const sameFace = (a, b) => faceId(a?.id) && a.id === b?.id && typeof a.img === "string" && a.img.length > 0 && a.img === b.img;
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const uniqueFaces = (t) => {
  const faces = facesOf(t);
  const counts = new Map();
  for (const f of faces) if (faceId(f?.id)) counts.set(f.id, (counts.get(f.id) ?? 0) + 1);
  return faces.filter(f => isObject(f) && counts.get(f.id) === 1);
};

/** Only a top-level Actor UUID (or the pre-v11 Compendium Actor UUID form). */
export function actorOriginId(uuid) {
  if (typeof uuid !== "string") return null;
  const match = uuid.match(/^(?:Actor\.|Compendium\.[\w-]+\.[\w-]+\.(?:Actor\.)?)([A-Za-z0-9]{16})$/);
  return match?.[1] ?? null;
}

/** The immediate predecessor, NOT an accumulated ancestry of unrelated Actor IDs. */
export function actorOrigin(actor) {
  const stats = actor?._stats ?? {};
  const duplicate = actorOriginId(stats.duplicateSource) === idOf(actor) ? null : stats.duplicateSource;
  for (const uuid of [duplicate, stats.compendiumSource, actor?.flags?.core?.sourceId]) {
    const id = actorOriginId(uuid);
    if (id) return { id, uuid, compendium: uuid.startsWith("Compendium.") };
  }
  return null;
}

/** Authored marker is deliberately per-face; a face retargeted by a user is no longer marked self. */
export function selfPoseMarker(token) {
  const m = token?.flags?.[SYS]?.tokenFlipSelf;
  if (!isObject(m) || !isId(m.actorId) || !Array.isArray(m.faceIds) ||
      m.faceIds.some(id => !faceId(id)) || new Set(m.faceIds).size !== m.faceIds.length) return null;
  return m;
}

/**
 * Produce a prototype patch plus proven self-pose identities for use on placed tokens.
 * A trusted explicit marker wins. With legacy flags, a stale reference requires an
 * exact originating face and actor id (or the immediately pending creation workflow).
 * An ordinary self reference to the existing actor is safe to mark for future copies.
 */
export function actorPosePlan(actor, { source = null, creation = false } = {}) {
  const id = idOf(actor);
  const token = actor?.prototypeToken;
  if (!isId(id) || !facesOf(token).length) return null;
  const origin = actorOrigin(actor);
  const marker = selfPoseMarker(token);
  const sourceFaces = idOf(source) === origin?.id ? uniqueFaces(source?.prototypeToken).filter(f => f.actorId === origin.id) : [];
  const sourced = f => sourceFaces.some(s => sameFace(f, s));
  const self = uniqueFaces(token).filter(f => {
    if (f.actorId === id) return true;
    if (marker) return marker.faceIds.includes(f.id) && f.actorId === marker.actorId;
    if (!origin || f.actorId !== origin.id) return false;
    return creation || sourced(f);
  });
  if (!self.length) return null;
  // A stale ID is retained as narrow provenance for tokens placed before the prototype repair.
  // Only the immediate stale source counted, not the IDs of every ancestor of a cloned Actor.
  const stale = [...new Set(self.map(f => f.actorId).filter(i => i !== id))];
  const previousId = stale.length === 1 ? stale[0] : stale.length ? null :
    marker?.actorId === id && isId(marker.sourceActorId) && marker.sourceActorId !== id ? marker.sourceActorId :
    !marker && origin?.id !== id && self.some(sourced) ? origin.id : null;
  const sourceFaceIds = previousId ? self.filter(f => f.actorId === previousId ||
    (marker?.sourceActorId === previousId && Array.isArray(marker.sourceFaceIds) && marker.sourceFaceIds.includes(f.id)) ||
    (!marker && sourced(f))).map(f => f.id) : [];
  const oldIds = new Set(sourceFaceIds);
  const nextMarker = { actorId: id, faceIds: self.map(f => f.id), ...(previousId ? { sourceActorId: previousId, sourceFaceIds } : {}) };
  const byId = new Map(self.map(f => [f.id, f]));
  const nextFaces = facesOf(token).map(f => byId.get(f?.id) === f && f.actorId !== id ? { ...f, actorId: id } : f);
  const changed = self.filter(f => f.actorId !== id).length;
  const patch = {};
  if (changed) patch[`prototypeToken.${FACE_PATH}`] = nextFaces;
  if (!same(marker, nextMarker)) patch[`prototypeToken.${MARK_PATH}`] = nextMarker;
  return { id, origin, previousId, self, oldIds, patch, changed };
}

/** Pre-create may not yet have a final ID. Preserve immediate import provenance without assuming it. */
export function pendingActorMarker(actor) {
  const token = actor?.prototypeToken;
  if (!facesOf(token).length || selfPoseMarker(token)) return null;
  const origin = actorOrigin(actor);
  // If Foundry supplied a source UUID, it identifies the document whose self poses were copied.
  // A raw creation ID alone is not proof of an import and may be provisional.
  const src = origin?.id;
  if (!src) return null;
  const self = uniqueFaces(token).filter(f => f.actorId === src);
  return self.length ? { actorId: src, faceIds: self.map(f => f.id) } : null;
}

/**
 * Existing token: its own marker is useful only if it belongs to the SAME actor family.
 * Exact face IDs and images guard legacy tokens, and an unrelated Actor transformation is
 * left alone even if it borrowed the original token's marker. No ActorDelta manipulation.
 */
export function tokenPosePlan(token, actorPlan, { orphan = false } = {}) {
  if (!actorPlan || !facesOf(token).length) return null;
  const { id, previousId, self, origin, oldIds } = actorPlan;
  const marker = selfPoseMarker(token);
  const known = new Set([id, previousId].filter(Boolean));
  if (!orphan && token.actorId !== id) return null;
  if (marker && !known.has(marker.actorId)) return null;
  const identified = uniqueFaces(token).filter(f => {
    if (!self.some(s => sameFace(f, s))) return false;
    if (f.actorId === id) return true;
    if (!known.has(f.actorId) || !oldIds.has(f.id)) return false;
    // Retargeting an explicitly marked face to a different Actor ends its self status.
    return !marker || (marker.actorId === f.actorId && marker.faceIds.includes(f.id));
  });
  if (!identified.length) return null;
  const current = identified.find(f => f.id === token.flags?.tokenflip?.currentId);
  if (orphan) {
    // Never guess which actor a token should represent. Require a missing compendium source,
    // the exact current self pose, and an independent matching world actor (chosen below).
    // Deleted world Actors (duplicateSource) are deliberately not revived or reassigned.
    if (!origin?.compendium || token.actorId !== origin.id || token.actorId !== previousId || !oldIds.has(current?.id) || !current ||
        ![id, token.actorId].includes(current.actorId)) return null;
  }
  const identifiedById = new Map(identified.map(f => [f.id, f]));
  const updated = facesOf(token).map(f => identifiedById.get(f?.id) === f && f.actorId !== id ? { ...f, actorId: id } : f);
  const changed = identified.filter(f => f.actorId !== id).length;
  const mark = { actorId: id, faceIds: identified.map(f => f.id), ...(previousId ? { sourceActorId: previousId, sourceFaceIds: identified.filter(f => oldIds.has(f.id)).map(f => f.id) } : {}) };
  const patch = {};
  if (changed) patch[FACE_PATH] = updated;
  if (!same(marker, mark)) patch[MARK_PATH] = mark;
  if (orphan) patch.actorId = id;
  return { patch, changed, id, orphan };
}

/** Only uniquely recover an already-orphaned linked token, or one with no ActorDelta to lose. */
export function orphanPosePlan(token, actorPlans, existingActorIds) {
  if (!isId(token?.actorId) || (token.actorLink !== true && token.delta != null) || existingActorIds.has(token.actorId)) return null;
  const candidates = actorPlans.map(p => tokenPosePlan(token, p, { orphan: true })).filter(Boolean);
  return candidates.length === 1 ? candidates[0] : null;
}

/* Foundry glue. */
const worldActor = (a) => !!a && !a.inCompendium && !a.isToken;
const worldToken = (t) => !!t && !t.inCompendium && !t.parent?.inCompendium;
const activeGM = () => game.user?.isGM && game.user.id === game.users.activeGM?.id;
const canUpdate = (d, user = game.user) => d?.canUserModify?.(user, "update") ?? d?.isOwner ?? false;
const error = (what, err) => console.error(`sw25-ce | Token Flip repair: ${what}`, err);
const changed = (patch) => Object.keys(patch ?? {}).length > 0;
const OPTIONS = { sw25TokenFlipRepair: true };

async function originalActor(data) {
  const origin = actorOrigin(data);
  if (!origin) return null;
  try { return snapshot(await globalThis.fromUuid?.(origin.uuid)); }
  catch (err) { error(`could not inspect source ${origin.uuid}`, err); return null; }
}

async function planForActor(actor, creation = false) {
  const data = snapshot(actor);
  // Inspect the unmarked legacy predecessor, including when the prototype was already fixed
  // by hand but scene tokens still carry its old faces.
  const origin = actorOrigin(data);
  const needsSource = !creation && !selfPoseMarker(data?.prototypeToken) && origin && origin.id !== idOf(data);
  const source = needsSource ? await originalActor(data) : null;
  return actorPosePlan(snapshot(actor), { source, creation });
}

export async function repairActorTokenFlip(actor, { creation = false } = {}) {
  if (!worldActor(actor) || !canUpdate(actor)) return null;
  const plan = await planForActor(actor, creation);
  if (changed(plan?.patch)) await actor.update(plan.patch, OPTIONS);
  return plan;
}

/** Idempotent GM-only sweep. Re-check at each world launch; writes only changed self poses. */
export async function repairWorldTokenFlips() {
  if (!activeGM()) return null;
  const plans = [];
  const existing = new Set(game.actors.map(a => a.id));
  let actors = 0, tokens = 0, orphans = 0, unresolved = 0;
  for (const a of game.actors) {
    if (!worldActor(a) || !facesOf(a.prototypeToken).length) continue;
    try {
      const plan = await repairActorTokenFlip(a);
      if (plan) {
        if (plan.changed) actors++;
        plans.push(plan);
      }
    } catch (err) { error(`actor ${a.name}`, err); }
  }
  const byActor = new Map(plans.map(p => [p.id, p]));
  for (const scene of game.scenes) for (const token of scene.tokens) {
    if (!worldToken(token)) continue;
    const data = snapshot(token);
    if (!facesOf(data).length) continue;
    const missingActor = isId(data.actorId) && !existing.has(data.actorId);
    const plan = missingActor ? orphanPosePlan(data, plans, existing) : tokenPosePlan(data, byActor.get(data.actorId));
    if (!changed(plan?.patch)) {
      if (missingActor) unresolved++;
      continue;
    }
    try {
      await token.update(plan.patch, OPTIONS);
      if (plan.changed || plan.orphan) tokens++;
      if (plan.orphan) orphans++;
    } catch (err) { error(`token ${scene.name}/${token.name}`, err); }
  }
  if (actors || tokens) ui.notifications.info(`Token Flip: repaired ${actors} actor prototype(s) and ${tokens} scene token(s)${orphans ? ` (${orphans} orphaned token(s) reconnected)` : ""}.`);
  if (unresolved) console.warn(`sw25-ce | Token Flip left ${unresolved} orphaned token(s) unchanged (ambiguous actor or unlinked token data).`);
  return { actors, tokens, orphans, unresolved };
}

/** Register during init, independent of scene canvas, reference journal and other optional modules. */
export function registerTokenFlipRepair() {
  Hooks.on("preCreateActor", (actor, data) => {
    if (!worldActor(actor)) return;
    const pending = snapshot(actor);
    const mark = pendingActorMarker(actorOrigin(pending) ? pending : { ...pending, _stats: data?._stats ?? pending._stats });
    if (mark) actor.updateSource({ [`prototypeToken.${MARK_PATH}`]: mark });
  });
  Hooks.on("createActor", async (actor, options, userId) => {
    if (!worldActor(actor) || options?.sw25TokenFlipRepair) return;
    // Post-create is broadcast. Let the requester write, falling back to active GM if that user cannot.
    const requester = game.users.get(userId);
    if (!(game.user.id === userId && canUpdate(actor)) && !(activeGM() && !canUpdate(actor, requester))) return;
    try { await repairActorTokenFlip(actor, { creation: true }); }
    catch (err) { error(`created actor ${actor.name}`, err); }
  });
  Hooks.on("preCreateToken", token => {
    if (!worldToken(token)) return;
    const data = snapshot(token);
    const actor = token.baseActor ?? game.actors.get(data.actorId);
    if (!worldActor(actor)) return;
    // At placement, the preCreateActor marker already provides the evidence even if the
    // createActor update is still in flight. Unmarked legacy tokens get an async verified pass.
    const plan = tokenPosePlan(data, actorPosePlan(snapshot(actor)));
    if (changed(plan?.patch)) token.updateSource(plan.patch);
  });
  Hooks.on("createToken", async (token, options, userId) => {
    if (!worldToken(token) || options?.sw25TokenFlipRepair || game.user.id !== userId || !canUpdate(token)) return;
    const data = snapshot(token);
    const actor = token.baseActor ?? game.actors.get(data.actorId);
    if (!worldActor(actor) || !facesOf(data).length) return;
    try {
      const actorPlan = await planForActor(actor);
      const plan = tokenPosePlan(snapshot(token), actorPlan);
      if (changed(plan?.patch)) await token.update(plan.patch, OPTIONS);
    } catch (err) { error(`created token ${token.name}`, err); }
  });
  Hooks.on("updateActor", async (actor, update, options, userId) => {
    if (!worldActor(actor) || options?.sw25TokenFlipRepair || game.user.id !== userId || !canUpdate(actor)) return;
    // In-place imports/replace workflows also copy prototype flags. Never react to unrelated updates.
    if (!Object.keys(update ?? {}).some(k => k === "prototypeToken" || k.startsWith("prototypeToken."))) return;
    try { await repairActorTokenFlip(actor); }
    catch (err) { error(`updated actor ${actor.name}`, err); }
  });
}
