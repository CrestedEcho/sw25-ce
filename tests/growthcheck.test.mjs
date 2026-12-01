import test from "node:test";
import assert from "node:assert/strict";
import {
  buildGrowthChoices,
  createGrowthChoiceCoordinator,
  electGrowthCoordinator,
  growthCardState,
  readGrowth,
  userMayChooseGrowth,
  growthChoiceIsSelectable,
  submitGrowthChoiceRequest,
} from "../module/helpers/growthcheck.mjs";

function makeHarness({ failActorUpdate = false } = {}) {
  const record = {
    rollId: "roll-1",
    actorUuid: "Actor.actor-1",
    candidates: [
      { ability: "dex", startingGrowth: 2 },
      { ability: "agi", startingGrowth: 4 },
    ],
    selected: null,
    status: "pending",
  };
  const actor = {
    system: { abilities: { dex: { valuegrowth: 2 }, agi: { valuegrowth: 4 } } },
    async update(changes) {
      if (failActorUpdate) throw new Error("simulated actor update failure");
      const [path, value] = Object.entries(changes)[0];
      const ability = path.split(".")[2];
      this.system.abilities[ability].valuegrowth = value;
      return this;
    },
  };
  const message = {
    author: { id: "user-1" },
    flags: { "sw25-ce": { growth: record } },
    async setFlag(scope, key, value) {
      assert.equal(scope, "sw25-ce");
      assert.equal(key, "growth");
      Object.assign(record, value);
      return this;
    },
  };
  const handle = createGrowthChoiceCoordinator({
    getMessage: async (id) => (id === "message-1" ? message : null),
    getActor: async (uuid) => (uuid === record.actorUuid ? actor : null),
    authorize: () => true,
  });
  const request = (ability, startingGrowth, rollId = "roll-1") => ({
    messageId: "message-1",
    rollId,
    ability,
    startingGrowth,
    userId: "user-1",
  });
  return { record, actor, message, handle, request };
}

test("a persisted claim stays disabled when the same card is rendered again", () => {
  let growth = {
    rollId: "roll-1",
    candidates: [{ ability: "dex", startingGrowth: 2 }, { ability: "agi", startingGrowth: 4 }],
    selected: null,
    status: "pending",
  };
  const message = {
    getFlag: () => growth,
    setFlag: (value) => { growth = value; },
  };

  assert.equal(growthChoiceIsSelectable(message.getFlag(), "dex", 2), true);
  message.setFlag({ ...growth, selected: "dex", status: "applied" });

  // A later render reads the persisted message state and disables both choices.
  assert.equal(growthChoiceIsSelectable(message.getFlag(), "dex", 2), false);
  assert.equal(growthChoiceIsSelectable(message.getFlag(), "agi", 4), false);
});

test("separate growth rolls maintain independent claim states", async () => {
  const first = makeHarness();
  const second = makeHarness();
  second.record.rollId = "roll-2";
  second.record.actorUuid = "Actor.actor-1";
  const messages = new Map([
    ["message-1", first.message],
    ["message-2", second.message],
  ]);
  const actors = new Map([
    ["Actor.actor-1", first.actor],
  ]);
  const handle = createGrowthChoiceCoordinator({
    getMessage: async (id) => messages.get(id),
    getActor: async (uuid) => actors.get(uuid),
    authorize: () => true,
  });

  const firstResult = await handle({ ...first.request("dex", 2), messageId: "message-1" });
  const secondResult = await handle({ ...second.request("dex", 2, "roll-2"), messageId: "message-2" });

  assert.equal(firstResult.ok, true);
  assert.equal(secondResult.ok, true);
  assert.equal(first.record.selected, "dex");
  assert.equal(second.record.selected, "dex");
  assert.equal(first.actor.system.abilities.dex.valuegrowth, 4);
});

test("invalid and stale ability requests are rejected without an increase", async () => {
  const invalid = makeHarness();
  const invalidResult = await invalid.handle(invalid.request("str", 0));
  assert.equal(invalidResult.reason, "invalid-choice");
  assert.equal(invalid.record.selected, null);
  assert.equal(invalid.actor.system.abilities.dex.valuegrowth, 2);

  const stale = makeHarness();
  stale.actor.system.abilities.dex.valuegrowth = 3;
  const staleResult = await stale.handle(stale.request("dex", 3));
  assert.equal(staleResult.reason, "stale-choice");
  assert.equal(stale.record.status, "pending");
  assert.equal(stale.record.selected, null);
  assert.equal(stale.actor.system.abilities.dex.valuegrowth, 3);
});

test("competing requests are serialized and only the first valid choice succeeds", async () => {
  const { handle, request, record, actor } = makeHarness();
  const results = await Promise.all([
    handle(request("dex", 2)),
    handle(request("agi", 4)),
  ]);

  assert.equal(results.filter((result) => result.ok).length, 1);
  assert.equal(record.status, "applied");
  assert.ok(["dex", "agi"].includes(record.selected));
  assert.equal(actor.system.abilities.dex.valuegrowth + actor.system.abilities.agi.valuegrowth, 7);
});

test("actor update failure leaves the saved claim locked and visible as failed", async () => {
  const { handle, request, record, actor } = makeHarness({ failActorUpdate: true });
  const result = await handle(request("dex", 2));

  assert.equal(result.reason, "actor-update-failed");
  assert.equal(record.selected, "dex");
  assert.equal(record.status, "failed");
  assert.equal(record.failure, "actor-update-failed");
  assert.equal(actor.system.abilities.dex.valuegrowth, 2);
  assert.equal((await handle(request("agi", 4))).reason, "already-claimed");
});

test("a choice request fails safely when no active GM coordinator exists", () => {
  let emitted = false;
  let notice = "";
  const sent = submitGrowthChoiceRequest({
    activeGMs: [{ id: "gm-offline", isGM: true, active: false }],
    request: { method: "growthChoice" },
    emit: () => { emitted = true; },
    notify: (message) => { notice = message; },
  });

  assert.equal(sent, false);
  assert.equal(emitted, false);
  assert.match(notice, /No active GM/);
});

// --- ce.31: scope/socket fix, permissions, doubles, card state ---

test("growth is read from the sw25-ce scope, with legacy flags.sw25 as a raw fallback", () => {
  const current = { rollId: "new" };
  const legacy = { rollId: "old" };
  assert.equal(readGrowth({ flags: { "sw25-ce": { growth: current } } }), current);
  assert.equal(readGrowth({ flags: { sw25: { growth: legacy } } }), legacy);
  assert.equal(readGrowth({ flags: { "sw25-ce": { growth: current }, sw25: { growth: legacy } } }), current);
  assert.equal(readGrowth({ flags: {} }), null);
  assert.equal(readGrowth(null), null);
});

test("a legacy card (flags.sw25 only) can still be claimed, and the claim is written to sw25-ce", async () => {
  const h = makeHarness();
  const written = [];
  h.message.flags = { sw25: { growth: h.record } };
  h.message.setFlag = async (scope, key, value) => {
    written.push(scope);
    h.message.flags["sw25-ce"] = { growth: { ...value } };
    return h.message;
  };
  const result = await h.handle(h.request("dex", 2));
  assert.equal(result.ok, true);
  assert.ok(written.every((s) => s === "sw25-ce"));
  assert.equal(readGrowth(h.message).status, "applied");
  assert.equal((await h.handle(h.request("agi", 4))).reason, "already-claimed");
});

test("only the GM or an owner of the rolled actor may choose growth", () => {
  const owners = new Set(["player-a"]);
  const actor = { testUserPermission: (user, level) => level === 3 && owners.has(user.id) };
  assert.equal(userMayChooseGrowth({ id: "gm", isGM: true }, actor), true);
  assert.equal(userMayChooseGrowth({ id: "player-a", isGM: false }, actor), true);
  assert.equal(userMayChooseGrowth({ id: "player-b", isGM: false }, actor), false);
  assert.equal(userMayChooseGrowth(undefined, actor), false);
  assert.equal(userMayChooseGrowth({ id: "gm", isGM: true }, null), false);
  assert.equal(userMayChooseGrowth({ id: "player-a" }, {}), false);
});

test("the coordinator rejects a choice from a user who does not own the actor", async () => {
  const h = makeHarness();
  const owners = new Set(["user-1"]);
  h.actor.testUserPermission = (user, level) => level === 3 && owners.has(user.id);
  const users = new Map([["user-1", { id: "user-1" }], ["user-2", { id: "user-2" }], ["gm", { id: "gm", isGM: true }]]);
  const handle = createGrowthChoiceCoordinator({
    getMessage: async () => h.message,
    getActor: async () => h.actor,
    authorize: (request, message, actor) => userMayChooseGrowth(users.get(request.userId), actor),
  });
  const denied = await handle({ ...h.request("dex", 2), userId: "user-2" });
  assert.equal(denied.reason, "not-authorized");
  assert.equal(h.record.status, "pending");
  assert.equal(h.actor.system.abilities.dex.valuegrowth, 2);

  const gm = await handle({ ...h.request("dex", 2), userId: "gm" });
  assert.equal(gm.ok, true);
  assert.equal(h.record.selected, "dex");
  // The owner clicking afterwards cannot add a second increase.
  assert.equal((await handle({ ...h.request("agi", 4), userId: "user-1" })).reason, "already-claimed");
  assert.equal(h.actor.system.abilities.agi.valuegrowth, 4);
});

test("the same claim cannot be applied twice by a double click", async () => {
  const { handle, request, actor } = makeHarness();
  const [a, b] = await Promise.all([handle(request("dex", 2)), handle(request("dex", 2))]);
  assert.deepEqual([a.ok, b.ok].sort(), [false, true]);
  assert.equal(actor.system.abilities.dex.valuegrowth, 3);
});

test("growth choices map die faces to abilities; doubles give a single choice", () => {
  const abilities = {
    dex: { value: 14, valuegrowth: 1 }, agi: { value: 11, valuegrowth: 0 }, str: { value: 9, valuegrowth: 0 },
    vit: { value: 17, valuegrowth: 2 }, int: { value: 12, valuegrowth: 0 }, mnd: { value: 10, valuegrowth: 0 },
  };
  const two = buildGrowthChoices(1, 4, abilities);
  assert.deepEqual(two.map((c) => c.ability), ["dex", "vit"]);
  assert.deepEqual(two[0], { ability: "dex", die: 1, startingGrowth: 1, value: 14, mod: 2, after: 15, afterMod: 2, bonusUp: false });
  assert.deepEqual(two[1], { ability: "vit", die: 4, startingGrowth: 2, value: 17, mod: 2, after: 18, afterMod: 3, bonusUp: true });

  const doubles = buildGrowthChoices(1, 1, abilities);
  assert.equal(doubles.length, 1);
  assert.equal(doubles[0].ability, "dex");

  assert.deepEqual(buildGrowthChoices(1, 2, abilities).concat(buildGrowthChoices(3, 5, abilities), buildGrowthChoices(6, 6, abilities)).map((c) => c.ability),
    ["dex", "agi", "str", "int", "mnd"]);
});

test("the coordinator is the active GM with the lowest id", () => {
  const users = [
    { id: "b-gm", isGM: true, active: true },
    { id: "a-gm", isGM: true, active: false },
    { id: "c-gm", isGM: true, active: true },
    { id: "a-player", isGM: false, active: true },
  ];
  assert.equal(electGrowthCoordinator(users).id, "b-gm");
  assert.equal(electGrowthCoordinator([{ id: "p", isGM: false, active: true }]), null);
});

test("when the clicking user is the coordinator GM the choice is handled locally, not emitted", () => {
  const gm = { id: "gm-1", isGM: true, active: true };
  let emitted = null; let local = null;
  const ok = submitGrowthChoiceRequest({
    activeGMs: [gm], currentUserId: "gm-1", request: { method: "growthChoice" },
    emit: (d) => { emitted = d; }, handleLocally: (d) => { local = d; }, notify: () => {},
  });
  assert.equal(ok, true);
  assert.equal(emitted, null);
  assert.equal(local.coordinatorId, "gm-1");

  let emitted2 = null; let local2 = null;
  submitGrowthChoiceRequest({
    activeGMs: [gm], currentUserId: "player-1", request: { method: "growthChoice" },
    emit: (d) => { emitted2 = d; }, handleLocally: (d) => { local2 = d; }, notify: () => {},
  });
  assert.equal(local2, null);
  assert.equal(emitted2.coordinatorId, "gm-1");
});

test("card state: non-owners see disabled choices; after applying, chosen is ticked, the other dimmed, all locked", () => {
  const growth = {
    rollId: "r", status: "pending", selected: null,
    candidates: [
      { ability: "dex", startingGrowth: 1, value: 14, mod: 2, after: 15, afterMod: 2 },
      { ability: "vit", startingGrowth: 2, value: 17, mod: 2, after: 18, afterMod: 3 },
    ],
  };
  const name = (k) => ({ dex: "Dexterity", vit: "Vitality" })[k];
  const owner = growthCardState(growth, { canChoose: true, name });
  assert.deepEqual(owner.buttons.map((b) => b.selectable), [true, true]);
  assert.equal(owner.locked, false);
  assert.deepEqual(owner.status, []);

  const other = growthCardState(growth, { canChoose: false, name });
  assert.deepEqual(other.buttons.map((b) => b.selectable), [false, false]);

  const applied = growthCardState({ ...growth, status: "applied", selected: "vit", appliedValue: 18 }, { canChoose: true, name });
  assert.equal(applied.locked, true);
  assert.deepEqual(applied.buttons.map((b) => [b.selectable, b.chosen, b.dimmed]), [[false, false, true], [false, true, false]]);
  assert.deepEqual(applied.status, [
    { key: "SW25.Growth.StatusRaised", data: { ability: "Vitality", value: 18 } },
    { key: "SW25.Growth.StatusBonusUp", data: { bonus: 3 } },
  ]);

  const noBonus = growthCardState({ ...growth, status: "applied", selected: "dex", appliedValue: 15 }, { name });
  assert.equal(noBonus.status.length, 1);

  const failed = growthCardState({ ...growth, status: "failed", selected: "dex" }, { canChoose: true, name });
  assert.equal(failed.statusKind, "failed");
  assert.equal(failed.locked, true);
});
