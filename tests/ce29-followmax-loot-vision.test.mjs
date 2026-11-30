import { test } from "node:test";
import assert from "node:assert/strict";
import { followMaxPatch, initialMaxUpdates } from "../module/rules/max-follow.mjs";
import { tokenDefaultsFor } from "../module/rules/token-link.mjs";
import { resolveKey, ACTOR_TARGETS, applyActorTargets } from "../module/rules/engine.mjs";

const src = (hp, mp) => ({ hp: { value: hp }, mp: { value: mp } });
const der = (hp, mp) => ({ hp: { max: hp }, mp: { max: mp } });

test("max up raises current by the same amount (HP and MP)", () => {
  const p = followMaxPatch(src(25, 25), der(58, 30), { hp: 53, mp: 25 });
  assert.equal(p["system.hp.value"], 30);
  assert.equal(p["system.mp.value"], 30);
  assert.equal(p["flags.sw25-ce.lastMax.hp"], 58);
  assert.equal(p["flags.sw25-ce.lastMax.mp"], 30);
});
test("stacking modifiers keeps following (25 -> 30 -> 33)", () => {
  let p = followMaxPatch(src(0, 25), der(10, 30), { hp: 10, mp: 25 });
  assert.equal(p["system.mp.value"], 30);
  p = followMaxPatch(src(0, 30), der(10, 33), { hp: 10, mp: 30 });
  assert.equal(p["system.mp.value"], 33);
});
test("wounded character: current rises by the delta, not to full", () => {
  const p = followMaxPatch(src(20, 5), der(58, 30), { hp: 53, mp: 25 });
  assert.equal(p["system.hp.value"], 25);
  assert.equal(p["system.mp.value"], 10);
});
test("max down caps current, and leaves lower current alone", () => {
  let p = followMaxPatch(src(58, 10), der(53, 25), { hp: 58, mp: 30 });
  assert.equal(p["system.hp.value"], 53);
  assert.equal(p["system.mp.value"], undefined);
  assert.equal(p["flags.sw25-ce.lastMax.mp"], 25);
});
test("no change -> null; first sighting only records", () => {
  assert.equal(followMaxPatch(src(10, 10), der(53, 25), { hp: 53, mp: 25 }), null);
  const p = followMaxPatch(src(10, 10), der(53, 25), undefined);
  assert.deepEqual(p, { "flags.sw25-ce.lastMax.hp": 53, "flags.sw25-ce.lastMax.mp": 25 });
});
test("applying the same patch twice is harmless (absolute values)", () => {
  const p = followMaxPatch(src(25, 25), der(58, 30), { hp: 53, mp: 25 });
  const again = followMaxPatch(src(p["system.hp.value"], p["system.mp.value"]), der(58, 30), { hp: 58, mp: 30 });
  assert.equal(again, null);
});
test("initialMaxUpdates records only characters without a stored max", () => {
  const u = initialMaxUpdates([
    { id: "a", type: "character", system: der(53, 25) },
    { id: "b", type: "character", system: der(40, 20), lastMax: { hp: 40, mp: 20 } },
    { id: "c", type: "monster", system: der(40, 20) },
  ]);
  assert.deepEqual(u, [{ _id: "a", "flags.sw25-ce.lastMax.hp": 53, "flags.sw25-ce.lastMax.mp": 25 }]);
});
test("new characters start with vision on; npcs/monsters unchanged", () => {
  assert.equal(tokenDefaultsFor("character", {})["prototypeToken.sight.enabled"], true);
  assert.equal(tokenDefaultsFor("character", { prototypeToken: { sight: { enabled: false } } })["prototypeToken.sight.enabled"], true);
  assert.equal(tokenDefaultsFor("npc", {})["prototypeToken.sight.enabled"], undefined);
  assert.equal(tokenDefaultsFor("monster", {})["prototypeToken.sight.enabled"], undefined);
});
test("loot.bonus rule key adds to the loot roll bonus", () => {
  assert.equal(ACTOR_TARGETS.loot, "lootbonus");
  assert.deepEqual(resolveKey("loot.bonus"), { target: "loot", kind: "actor" });
  const sys = { lootbonus: 1 };
  const active = [{ kind: "actor", target: "loot", mode: "add", value: 2, source: { name: "Treasure Hunt" } }];
  applyActorTargets(sys, active, {}, {}, ["loot"]);
  assert.equal(sys.lootbonus, 3);
});

import { readFileSync } from "node:fs";
test("character prep caps current HP/MP only after rules and overrides (MP override above base max)", () => {
  const src = readFileSync(new URL("../module/documents/actor.mjs", import.meta.url), "utf8");
  const start = src.indexOf("async _prepareCharacterData");
  const end = src.indexOf("async _prepareNpcData");
  const body = src.slice(start, end);
  const final = body.indexOf("sw25ApplyFinalTargets(this, systemData);");
  assert.ok(final > 0);
  assert.equal(body.slice(0, final).includes("systemData.mp.value = systemData.mp.max"), false);
  assert.ok(body.slice(final).includes("systemData.mp.value = systemData.mp.max"));
});
