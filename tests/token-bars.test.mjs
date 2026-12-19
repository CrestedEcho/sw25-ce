import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
  cleanPartName,
  primaryPartIndex,
  syncStatBlockTokenBars,
  statBlockBarUpdate,
  buildMultiPartBars,
  barFillColor,
  TRACKABLE_ATTRIBUTES,
  shouldShowMpBars,
  isMpAttribute,
} from "../module/rules/token-bars.mjs";

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");

test("cleanPartName strips empty (None) suffixes", () => {
  assert.equal(cleanPartName("Body (None)"), "Body");
  assert.equal(cleanPartName("Head"), "Head");
  assert.equal(cleanPartName("  Wings (none)  "), "Wings");
});

test("single-part monster mirrors statblock HP/MP into system.hp and system.mp", () => {
  const sys = {
    hp: { value: 0, max: 0 },
    mp: { value: 0, max: 0 },
    sbView: { parts: [{ name: "Body (None)", hp: 16, hpValue: 12, mp: 10, mpValue: 7, isCore: true }] },
  };
  syncStatBlockTokenBars("monster", sys);
  assert.deepEqual(sys.hp, { value: 12, max: 16 });
  assert.deepEqual(sys.mp, { value: 7, max: 10 });
  assert.deepEqual(sys.partBars.p0, { hp: { value: 12, max: 16 }, mp: { value: 7, max: 10 } });
  // Single-part monster uses Foundry's standard 2 bars, not multi-part stack
  assert.equal(buildMultiPartBars({ type: "monster", system: sys }), null);
});

test("multi-part monster mirrors core part into hp/mp and stacks HP bars first, MP bars below", () => {
  const parts = [
    { name: "Body", hp: 50, hpValue: 44, mp: 0, mpValue: 0, isCore: false },
    { name: "Head", hp: 45, hpValue: 28, mp: 24, mpValue: 18, isCore: true },
    { name: "Wings (None)", hp: 35, hpValue: 0, mp: 12, mpValue: 6, isCore: false },
  ];
  const sys = { hp: { value: 0, max: 0 }, mp: { value: 0, max: 0 }, sbView: { parts } };
  syncStatBlockTokenBars("monster", sys);

  assert.equal(primaryPartIndex(parts), 1);
  assert.deepEqual(sys.hp, { value: 28, max: 45 });
  assert.deepEqual(sys.mp, { value: 18, max: 24 });
  assert.equal(sys.partBars.p2.hp.value, 0);
  assert.equal(sys.partBars.p2.hp.max, 35);

  const stack = buildMultiPartBars({ type: "monster", system: sys });
  // 3 HP bars first, then 2 MP bars (Body has mp=0 so no MP bar for Body)
  assert.equal(stack.length, 5);
  assert.deepEqual(
    stack.map((b) => `${b.kind}:${b.label}:${b.value}/${b.max}`),
    [
      "hp:Body:44/50",
      "hp:Head:28/45",
      "hp:Wings:0/35",
      "mp:Head:18/24",
      "mp:Wings:6/12",
    ],
  );
  assert.equal(stack[1].isCore, true);
  assert.equal(stack[2].disabled, true);
  assert.equal(stack[0].disabled, false);
});

test("statBlockBarUpdate routes hp/mp and partBars.pN edits back to system.sb.parts", () => {
  const rawParts = [
    { name: "Body", hp: 50, hpValue: 44, mp: 0, mpValue: 0, isCore: false },
    { name: "Head", hp: 45, hpValue: 28, mp: 24, mpValue: 18, isCore: true },
  ];
  const actor = {
    type: "monster",
    system: { sb: { parts: rawParts }, sbView: { parts: rawParts } },
  };

  // Delta damage on hp -> updates core part (Head, index 1)
  const dmg = statBlockBarUpdate(actor, "hp", -10, true);
  assert.equal(dmg["system.sb.parts"][1].hpValue, 18);
  assert.equal(dmg["system.sb.parts"][0].hpValue, 44);

  // Overheal clamps to max
  const heal = statBlockBarUpdate(actor, "hp", 100, true);
  assert.equal(heal["system.sb.parts"][1].hpValue, 45);

  // Negative HP allowed for SW2.5 death checks
  const overkill = statBlockBarUpdate(actor, "hp", -40, true);
  assert.equal(overkill["system.sb.parts"][1].hpValue, -12);

  // MP clamps to [0, max]
  const mpSpend = statBlockBarUpdate(actor, "mp", -30, true);
  assert.equal(mpSpend["system.sb.parts"][1].mpValue, 0);

  // Specific partBar attribute targets part 0
  const bodyHit = statBlockBarUpdate(actor, "partBars.p0.hp", 30, false);
  assert.equal(bodyHit["system.sb.parts"][0].hpValue, 30);
  assert.equal(bodyHit["system.sb.parts"][1].hpValue, 28);

  // Characters return null (handled by Foundry default)
  assert.equal(statBlockBarUpdate({ type: "character", system: {} }, "hp", -5, true), null);
});

test("character syncStatBlockTokenBars coerces empty template strings to finite numbers", () => {
  const sys = { hp: { value: "", max: 24 }, mp: { value: "", max: 18 } };
  syncStatBlockTokenBars("character", sys);
  assert.equal(sys.hp.value, 0);
  assert.equal(sys.hp.max, 24);
  assert.equal(sys.mp.value, 0);
  assert.equal(sys.mp.max, 18);
});

test("barFillColor chooses green/amber/red for HP and blue for MP", () => {
  assert.equal(barFillColor({ kind: "hp", value: 40, max: 50, ratio: 0.8 }), 0x3fb950);
  assert.equal(barFillColor({ kind: "hp", value: 20, max: 50, ratio: 0.4 }), 0xd29922);
  assert.equal(barFillColor({ kind: "hp", value: 5, max: 50, ratio: 0.1 }), 0xda3633);
  assert.equal(barFillColor({ kind: "hp", value: 0, max: 50, ratio: 0 }), 0x17181d);
  assert.equal(barFillColor({ kind: "mp", value: 10, max: 20, ratio: 0.5 }), 0x388bfd);
});

test("TRACKABLE_ATTRIBUTES and system wiring are registered", () => {
  assert.deepEqual(TRACKABLE_ATTRIBUTES.monster.bar, ["hp", "mp"]);
  assert.deepEqual(TRACKABLE_ATTRIBUTES.npc.bar, ["hp", "mp"]);
  assert.deepEqual(TRACKABLE_ATTRIBUTES.character.bar, ["hp", "mp"]);

  const sw25 = fs.readFileSync(path.join(root, "module/sw25.mjs"), "utf8");
  assert.match(sw25, /CONFIG\.Token\.objectClass\s*=\s*SW25Token/);
  assert.match(sw25, /CONFIG\.Actor\.trackableAttributes\s*=\s*TRACKABLE_ATTRIBUTES/);
  assert.match(sw25, /Hooks\.on\("updateActorDelta"/);

  const actor = fs.readFileSync(path.join(root, "module/documents/actor.mjs"), "utf8");
  assert.match(actor, /syncStatBlockTokenBars\(/);
  assert.match(actor, /async modifyTokenAttribute\(/);
});

test("enemy MP bars are hidden from non-GM/non-owner players by default unless showEnemyMpBars is enabled", () => {
  const gm = { isGM: true };
  const player = { isGM: false };
  const enemy = {
    type: "monster",
    isOwner: false,
    system: {
      sbView: {
        parts: [
          { name: "Front (Core)", isCore: true, hp: 40, hpValue: 30, mp: 20, mpValue: 15 },
          { name: "Rear", isCore: false, hp: 30, hpValue: 30, mp: 10, mpValue: 10 },
        ],
      },
    },
  };
  const pc = { type: "character", isOwner: false };

  assert.equal(shouldShowMpBars(enemy, player), false, "player cannot see enemy MP bars by default");
  assert.equal(shouldShowMpBars(enemy, gm), true, "GM sees enemy MP bars");
  assert.equal(shouldShowMpBars({ ...enemy, testUserPermission: () => true }, player), true, "owner sees MP bars");
  assert.equal(shouldShowMpBars(enemy, player, { showEnemyMpBars: true }), true, "world setting enables player MP bars");
  assert.equal(shouldShowMpBars(pc, player), true, "PC MP bars are unaffected by enemy-MP toggle");

  const playerBars = buildMultiPartBars(enemy, { includeMp: false });
  assert.equal(playerBars.length, 2, "only HP bars shown when includeMp is false");
  assert.ok(playerBars.every((b) => b.kind === "hp"));

  assert.equal(isMpAttribute("mp"), true);
  assert.equal(isMpAttribute("partBars.p1.mp"), true);
  assert.equal(isMpAttribute("hp"), false);
  assert.equal(isMpAttribute("partBars.p0.hp"), false);
});
