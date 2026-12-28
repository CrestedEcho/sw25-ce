import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { actorOriginId, actorOrigin, selfPoseMarker, pendingActorMarker, actorPosePlan, tokenPosePlan, orphanPosePlan, repairWorldTokenFlips, registerTokenFlipRepair } from "../module/rules/token-flip-repair.mjs";

const A = "a111111111111111", B = "b222222222222222", C = "c333333333333333", T = "t444444444444444";
const ORIGIN = `Compendium.sw25-compendium.sw-test-adventurers.Actor.${A}`;
const SYS = "sw25-ce";
const AP = "prototypeToken.flags.tokenflip.tokenfaces", AM = `prototypeToken.flags.${SYS}.tokenFlipSelf`;
const TP = "flags.tokenflip.tokenfaces", TM = `flags.${SYS}.tokenFlipSelf`;
const face = (id, actorId, options = {}) => ({ id, actorId, img: `${id}.webp`, autoFlip: 0, transition: "flip", custom: { keep: true }, ...options });
const idle = face("idleFaceUnique", A, { autoFlip: 2 });
const combat = face("combatFaceUnique", A, { autoFlip: 1 });
const unconscious = face("unconsciousFaceUnique", A);
const dead = face("deadFaceUnique", A);
const transform = face("beastForm", T);
const template = (faces, mark = null) => ({ name: "Test adventurer", texture: { src: "idleFaceUnique.webp" }, flags: { tokenflip: { tokenfaces: structuredClone(faces), currentId: idle.id, keep: { x: 10 } }, ...(mark ? { [SYS]: { tokenFlipSelf: structuredClone(mark), unrelated: true } } : {}), other: { keep: true } } });
const actor = (id, faces, opts = {}) => ({ _id: id, type: "character", prototypeToken: template(faces, opts.marker), _stats: opts.stats ?? { compendiumSource: ORIGIN }, ...(opts.extra ?? {}) });
const source = actor(A, [idle, combat, unconscious, dead, transform], { stats: {} });
const fixture = actor(B, [idle, combat, unconscious, dead, transform]);
const sources = [idle, combat, unconscious, dead].map(f => f.id);
const marker = { actorId: A, faceIds: sources };
const get = (o, p) => p.split(".").reduce((x,k) => x?.[k], o);
function patched(o, patch) { const out = structuredClone(o); for (const [p,v] of Object.entries(patch ?? {})) { const path = p.split("."), last = path.pop(); let dest = out; for (const k of path) dest = dest[k] ??= {}; dest[last] = structuredClone(v); } return out; }
const worldToken = (a, id = B, opt = {}) => ({ _id: "z555555555555555", actorId: id, actorLink: true, ...structuredClone(a.prototypeToken), ...opt });

test("origin parsing accepts real actor UUIDs, rejects embedded and non-actor documents", () => {
  assert.equal(actorOriginId(ORIGIN), A);
  assert.equal(actorOriginId(`Compendium.world.sw-actors.${A}`), A);
  assert.equal(actorOriginId(`Actor.${A}`), A);
  for (const u of [undefined, {}, 3, A, `Item.${A}`, `Actor.${A}.Item.${B}`, `Compendium.world.items.Item.${A}`, `Scene.${A}.Token.${B}.Actor.${C}`]) assert.equal(actorOriginId(u), null);
  assert.equal(actorOrigin(actor(C, [], { stats: { duplicateSource: `Actor.${B}`, compendiumSource: ORIGIN } })).id, B);
  assert.equal(actorOrigin(actor(C, [], { stats: { duplicateSource: `Actor.${C}`, compendiumSource: ORIGIN } })).id, A);
});

test("normal import with explicit author marker remaps all four self faces and preserves transform and flags", () => {
  const original = actor(B, [idle, combat, unconscious, dead, transform], { marker });
  const before = structuredClone(original);
  const plan = actorPosePlan(original);
  assert.equal(plan.changed, 4);
  assert.deepEqual(plan.patch[AP].map(f => f.actorId), [B,B,B,B,T]);
  const after = patched(original, plan.patch);
  assert.deepEqual(get(after, AM), { actorId: B, faceIds: sources, sourceActorId: A, sourceFaceIds: sources });
  assert.deepEqual(get(after, AP)[4], transform);
  assert.deepEqual(after.prototypeToken.flags.tokenflip.keep, { x: 10 });
  assert.equal(after.prototypeToken.flags.tokenflip.currentId, idle.id);
  assert.equal(after.prototypeToken.flags[SYS].unrelated, true);
  assert.equal(after.prototypeToken.texture.src, idle.img);
  assert.deepEqual(original, before, "pure planner does not mutate source");
  assert.deepEqual(actorPosePlan(after).patch, {}, "repeat does not write");
});

test("Keep Document IDs does not change actor references; self marker is stable", () => {
  const keep = actor(A, [idle, combat, unconscious, dead, transform], { marker });
  assert.deepEqual(actorPosePlan(keep).patch, {});
  const legacy = actor(A, [idle, combat, unconscious, dead, transform]);
  assert.equal(actorPosePlan(legacy).changed, 0);
  assert.deepEqual(actorPosePlan(legacy).patch[AM], marker);
});

test("preCreateActor can record legacy copied self faces before final Actor ID is assigned", () => {
  const pending = actor(null, [idle, combat, unconscious, dead, transform]);
  assert.deepEqual(pendingActorMarker(pending), marker);
  assert.equal(pendingActorMarker(actor(null, [idle, combat], { stats: {} })), null);
  assert.equal(pendingActorMarker(actor(null, [idle, combat], { marker })), null);
});

test("legacy source evidence is required on startup, missing random actor IDs are never guessed", () => {
  assert.equal(actorPosePlan(fixture), null);
  const plan = actorPosePlan(fixture, { source });
  assert.equal(plan.changed, 4);
  assert.deepEqual(plan.patch[AP].map(f => f.actorId), [B,B,B,B,T]);
  const changedImage = actor(B, [{ ...idle, img: "other.webp" }, combat, face("newly-created", A)]);
  assert.deepEqual(actorPosePlan(changedImage, { source }).patch[AP].map(f => f.actorId), [A,B,A]);
  assert.equal(actorPosePlan(actor(B, [face("unknown", C)]), { source }), null);
  assert.equal(actorPosePlan(fixture, { source: actor(C, [idle]) }), null);
});

test("duplicate uses immediate source ID even if original compendium ID is a different intentional transform", () => {
  const base = actor(B, [face("base", B), face("originalForm", A), transform], { marker: { actorId: B, faceIds: ["base"] } });
  const dup = actor(C, base.prototypeToken.flags.tokenflip.tokenfaces, { marker: selfPoseMarker(base.prototypeToken), stats: { duplicateSource: `Actor.${B}`, compendiumSource: ORIGIN } });
  const plan = actorPosePlan(dup, { source: base });
  assert.deepEqual(plan.patch[AP].map(f => f.actorId), [C,A,T]);
  const noMarker = actor(C, base.prototypeToken.flags.tokenflip.tokenfaces, { stats: dup._stats });
  assert.deepEqual(actorPosePlan(noMarker, { source: base }).patch[AP].map(f => f.actorId), [C,A,T]);
});

test("malformed flags, duplicate face IDs, and retargeted marked faces are untouched", () => {
  const d = actor(B, [idle, { ...idle, img: "same-id.webp" }, { ...combat, actorId: T }, null, 7, { id: "bad", actorId: A }, dead], { marker });
  const p = actorPosePlan(d);
  assert.equal(p.changed, 1);
  assert.deepEqual(p.patch[AP].slice(0,6), d.prototypeToken.flags.tokenflip.tokenfaces.slice(0,6));
  assert.equal(p.patch[AP][6].actorId, B);
  for (const invalid of [null, {}, "oops", { actorId: A, faceIds: [idle.id, idle.id] }]) {
    const bad = actor(B, [idle], { marker: invalid, stats: {} });
    assert.equal(actorPosePlan(bad), null);
  }
  assert.equal(actorPosePlan({ _id: B, prototypeToken: { flags: { tokenflip: { tokenfaces: {} } } } }), null);
});

test("linked and unlinked existing tokens get only exact stale self face references repaired", () => {
  const plan = actorPosePlan(fixture, { source });
  for (const link of [true,false]) {
    const old = worldToken(fixture, B, { actorLink: link, delta: link ? null : { system: { hp: { value: 4 } }, items: [{ _id: T, name: "Potion" }] } });
    const change = tokenPosePlan(old, plan);
    assert.equal(change.changed, 4);
    const updated = patched(old, change.patch);
    assert.deepEqual(get(updated, TP).map(f => f.actorId), [B,B,B,B,T]);
    assert.deepEqual(updated.delta, old.delta);
    assert.equal(updated.actorLink, old.actorLink);
    assert.equal(updated.actorId, B);
    assert.equal(updated.flags.tokenflip.currentId, old.flags.tokenflip.currentId);
    assert.deepEqual(tokenPosePlan(updated, actorPosePlan(patched(fixture, plan.patch))).patch, {});
  }
});

test("copied marker and matching face IDs do not retarget a token already transformed into another real Actor", () => {
  const orig = actor(B, [idle, combat, transform], { marker });
  const alternative = actor(T, [face("monsterFace", T)], { stats: {} });
  const transformed = worldToken(orig, T);
  assert.equal(tokenPosePlan(transformed, actorPosePlan(alternative)), null);
  assert.equal(tokenPosePlan(transformed, actorPosePlan(orig)), null);
});

test("legacy token customized face or explicitly retargeted face isn't overwritten", () => {
  const plan = actorPosePlan(fixture, { source });
  const modified = worldToken(fixture, B);
  modified.flags.tokenflip.tokenfaces[1].img = "new-pose.webp";
  const p = tokenPosePlan(modified, plan);
  assert.deepEqual(p.patch[TP].map(f => f.actorId), [B,A,B,B,T]);
  const fixed = patched(worldToken(fixture), tokenPosePlan(worldToken(fixture), plan).patch);
  fixed.flags.tokenflip.tokenfaces[1].actorId = A;
  // Marker expected B; the user specifically changed this face to A. Don't treat that as stale.
  const retargeted = tokenPosePlan(fixed, actorPosePlan(patched(fixture, plan.patch)));
  assert.equal(retargeted.changed, 0);
  assert.equal(retargeted.patch[TP], undefined);
});

test("already-fixed prototype still has narrow old-face provenance for previously placed tokens", () => {
  const fixedWithoutMarker = actor(B, [face(idle.id, B), face(combat.id, B), face("new-pose", B)]);
  const plan = actorPosePlan(fixedWithoutMarker, { source });
  assert.deepEqual(plan.patch[AM].sourceFaceIds, [idle.id, combat.id]);
  const token = worldToken(actor(B, [idle, combat, face("new-pose", A)]));
  const after = patched(fixedWithoutMarker, plan.patch);
  assert.deepEqual(tokenPosePlan(token, actorPosePlan(after)).patch[TP].map(f => f.actorId), [B,B,A]);
});

test("recover an orphan only when its missing compendium actor has exactly one proven replacement and matching current pose", () => {
  const plan = actorPosePlan(fixture, { source });
  const orphan = worldToken(fixture, A);
  orphan.flags.tokenflip.currentId = combat.id;
  const recovered = orphanPosePlan(orphan, [plan], new Set([B,T]));
  assert.equal(recovered.patch.actorId, B);
  assert.equal(recovered.changed, 4);
  assert.equal(orphanPosePlan(orphan, [plan], new Set([A,B,T])), null, "already valid world Actor not relinked");
  assert.equal(orphanPosePlan(orphan, [plan, actorPosePlan(actor(C, [idle,combat,unconscious,dead,transform]), { source })], new Set([B,C,T])), null);
  const unlinked = { ...orphan, actorLink: false, delta: { system: { hp: { value: 4 } } } };
  assert.equal(orphanPosePlan(unlinked, [plan], new Set([B,T])), null, "do not risk losing synthetic combat state");
  assert.equal(orphanPosePlan({ ...unlinked, delta: null }, [plan], new Set([B,T])).patch.actorId, B);
  const unrelated = structuredClone(orphan); unrelated.flags.tokenflip.currentId = transform.id;
  assert.equal(orphanPosePlan(unrelated, [plan], new Set([B,T])), null);
  const duplicate = actor(B, [idle,combat], { stats: { duplicateSource: `Actor.${A}` }, marker: { actorId: A, faceIds: [idle.id,combat.id] } });
  assert.equal(orphanPosePlan(orphan, [actorPosePlan(duplicate)], new Set([B,T])), null, "do not revive deleted world actor");
});

// Mock the public Foundry v14 hook interfaces, Documents and collections (not a real Foundry runtime).
function mockDoc(data, extra = {}) {
  let src = structuredClone(data);
  const writes = [];
  return Object.assign({ get id() { return src._id; }, get name() { return src.name; }, get prototypeToken() { return src.prototypeToken; }, isOwner: true, toObject: () => structuredClone(src), updateSource(p) { src = patched(src,p); writes.push({ p, kind: "local" }); }, async update(p, options) { src = patched(src,p); writes.push({ p, options, kind: "persist" }); }, writes }, extra);
}
function mockCollection(docs) { return Object.assign([...docs], { get: id => docs.find(d => d.id === id) }); }
function mockWorld(actors, scenes = [], isGM = true) {
  const user = { id: "gm", isGM };
  globalThis.game = { user, actors: mockCollection(actors), scenes, users: Object.assign(mockCollection([user]), { activeGM: { id: "gm" } }) };
  globalThis.ui = { notifications: { info: () => {} } };
  globalThis.fromUuid = async uuid => uuid === ORIGIN ? source : null;
  const hooks = {};
  globalThis.Hooks = { on: (n, fn) => hooks[n] = fn, once: (n, fn) => hooks[n] = fn };
  return hooks;
}
test("registers public hooks and runs actual import and preCreateToken handlers without touching compendiums", async () => {
  const a = mockDoc(fixture), comp = mockDoc(fixture, { inCompendium: true });
  const hooks = mockWorld([a]);
  registerTokenFlipRepair();
  hooks.preCreateActor(a, fixture);
  assert.deepEqual(get(a.toObject(), AM), marker);
  // Token placed immediately, before createActor's persistence, sees the provisional marker.
  const t = mockDoc(worldToken(fixture), { baseActor: a });
  hooks.preCreateToken(t);
  assert.deepEqual(get(t.toObject(), TP).map(f => f.actorId), [B,B,B,B,T]);
  await hooks.createActor(a, {}, "gm");
  assert.deepEqual(get(a.toObject(), AP).map(f => f.actorId), [B,B,B,B,T]);
  await hooks.createActor(comp, {}, "gm");
  assert.equal(comp.writes.length, 0);
  assert.equal(a.writes.filter(w => w.kind === "persist").length, 1);
});

test("legacy token placement and in-place import repair use actual registered update handlers", async () => {
  const a = mockDoc(fixture);
  const t = mockDoc(worldToken(fixture), { baseActor: a });
  const hooks = mockWorld([a]); registerTokenFlipRepair();
  await hooks.createToken(t, {}, "gm");
  assert.deepEqual(get(t.toObject(), TP).map(f => f.actorId), [B,B,B,B,T]);
  await hooks.updateActor(a, { prototypeToken: fixture.prototypeToken }, {}, "gm");
  assert.deepEqual(get(a.toObject(), AP).map(f => f.actorId), [B,B,B,B,T]);
  assert.equal(a.writes.filter(w => w.kind === "persist").length, 1);
});

test("active-GM sweep repairs pre-existing actor, linked and unlinked tokens; no repeat writes, no player-side sweep", async () => {
  const a = mockDoc(fixture);
  const linked = mockDoc(worldToken(fixture));
  const unlinked = mockDoc(worldToken(fixture, B, { actorLink: false, delta: { system: { hp: { value: 3 } } } }));
  const orphan = mockDoc(worldToken(fixture, A));
  mockWorld([a], [{ name: "Test", tokens: [linked, unlinked, orphan] }]);
  assert.deepEqual(await repairWorldTokenFlips(), { actors: 1, tokens: 3, orphans: 1, unresolved: 0 });
  assert.deepEqual(unlinked.toObject().delta, { system: { hp: { value: 3 } } });
  assert.equal(orphan.toObject().actorId, B);
  assert.deepEqual(await repairWorldTokenFlips(), { actors: 0, tokens: 0, orphans: 0, unresolved: 0 });
  assert.deepEqual([a, linked, unlinked, orphan].map(d=>d.writes.length), [1,1,1,1]);
  mockWorld([a], [], false);
  assert.equal(await repairWorldTokenFlips(), null);
});

test("registration happens at init, before optional reference journal ready logic", () => {
  const sw = fs.readFileSync(new URL("../module/sw25.mjs", import.meta.url), "utf8");
  assert.match(sw, /registerTokenFlipRepair\(\);/);
});
