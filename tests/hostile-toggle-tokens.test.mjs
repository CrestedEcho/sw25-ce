// Hostile toggle -> token disposition (batch 38). A placed UNLINKED token's sheet edits its ActorDelta, which fires
// updateActorDelta (not updateActor), and the old code also rewrote every token of the monster. These tests drive
// syncDisposition with fake Foundry globals.
import test from "node:test";
import assert from "node:assert/strict";
import { desiredDispositionKey, syncDisposition } from "../module/rules/statblock-ui.mjs";

globalThis.CONST = { TOKEN_DISPOSITIONS: { SECRET: -2, HOSTILE: -1, NEUTRAL: 0, FRIENDLY: 1 } };

function tok(id, actorId, { link, disp = -1, own = {}, sb = {} } = {}) {
  const t = { id, actorId, actorLink: link, disposition: disp, isOwner: true, delta: { _source: { system: { sb: own } } }, updates: [] };
  t.update = async (u) => { t.updates.push(u); Object.assign(t, u); };
  t.actor = { type: "monster", id: actorId, system: { sb: { ...sb, ...own } } };
  return t;
}
function world(type, sb, { fellow = false, proto = -1 } = {}) {
  const a = { id: "A1", type, isToken: false, system: { sb, fellow: { enabled: fellow } }, prototypeToken: { disposition: proto }, protoUpdates: [] };
  a.update = async (u) => { a.protoUpdates.push(u); a.prototypeToken.disposition = u["prototypeToken.disposition"]; };
  a.getActiveTokens = () => [];
  return a;
}

test("desiredDispositionKey: monster follows its toggle, NPC toggle rules win when toggled", () => {
  assert.equal(desiredDispositionKey({ type: "monster", sb: {} }), "HOSTILE");
  assert.equal(desiredDispositionKey({ type: "monster", sb: { neutral: true } }), "NEUTRAL");
  assert.equal(desiredDispositionKey({ type: "npc", sb: { hostile: true }, toggled: true }), "HOSTILE");
  assert.equal(desiredDispositionKey({ type: "npc", sb: { hostile: false }, fellow: true, toggled: true }), "FRIENDLY");
  assert.equal(desiredDispositionKey({ type: "npc", sb: { hostile: false, attitude: "neutral" }, toggled: true }), "NEUTRAL");
  assert.equal(desiredDispositionKey({ type: "npc", sb: { hostile: false, attitude: "neutral" } }), "NEUTRAL", "not toggled: attitude text");
});

test("placed UNLINKED token sheet: only that token changes, not the prototype or its siblings", async () => {
  const mine = tok("T1", "A1", { link: false, disp: -1 });
  const other = tok("T2", "A1", { link: false, disp: -1 });
  const actor = { id: "A1", type: "monster", isToken: true, token: mine, system: { sb: { neutral: true } }, update: async () => { throw new Error("must not update a synthetic actor"); } };
  globalThis.game = { scenes: [{ tokens: [mine, other] }] };
  await syncDisposition(actor, { toggled: true });
  assert.equal(mine.disposition, 0);
  assert.equal(other.disposition, -1, "sibling goblin untouched");
});

test("world monster sheet: prototype + linked + toggle-less unlinked tokens follow; own-toggle tokens are skipped", async () => {
  const a = world("monster", { neutral: true });
  const linked = tok("L", "A1", { link: true, disp: -1 });
  const plain = tok("P", "A1", { link: false, disp: -1 });
  const own = tok("O", "A1", { link: false, disp: -1, own: { neutral: false } });
  const stranger = tok("S", "ZZ", { link: true, disp: -1 });
  globalThis.game = { scenes: [{ tokens: [linked, plain, own, stranger] }] };
  await syncDisposition(a, { toggled: true });
  assert.equal(a.prototypeToken.disposition, 0);
  assert.equal(linked.disposition, 0);
  assert.equal(plain.disposition, 0);
  assert.equal(own.disposition, -1);
  assert.equal(stranger.disposition, -1);
});

test("NPC Hostile ON -> hostile token; OFF with Fellow -> friendly; no-op writes are skipped", async () => {
  const a = world("npc", { hostile: true }, { proto: 0 });
  const t = tok("N", "A1", { link: true, disp: 0 });
  globalThis.game = { scenes: [{ tokens: [t] }] };
  await syncDisposition(a, { toggled: true });
  assert.equal(t.disposition, -1); assert.equal(a.prototypeToken.disposition, -1);
  const n = t.updates.length;
  await syncDisposition(a, { toggled: true });
  assert.equal(t.updates.length, n, "second call writes nothing");
  a.system.sb.hostile = false; a.system.fellow.enabled = true;
  await syncDisposition(a, { toggled: true });
  assert.equal(t.disposition, 1);
});

test("read-only tokens are not written", async () => {
  const a = world("monster", { neutral: true });
  const t = tok("R", "A1", { link: true, disp: -1 }); t.isOwner = false;
  globalThis.game = { scenes: [{ tokens: [t] }] };
  await syncDisposition(a, { toggled: true });
  assert.equal(t.disposition, -1);
});
