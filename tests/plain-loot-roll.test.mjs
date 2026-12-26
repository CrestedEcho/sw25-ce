import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { lootRollBonus, lootDiceFormula, rollPlainLoot } from "../module/helpers/lootroll.mjs";
import { applyActorTargets } from "../module/rules/engine.mjs";

test("prepared loot bonus is authoritative (including zero and negative); no double-counting", () => {
  const system = { lootmod: 1, eflootmod: 2, lootbonus: 3 };
  applyActorTargets(system, [{ kind: "actor", target: "loot", mode: "add", value: 2, source: { name: "Treasure Hunt" } }], {}, {}, ["loot"]);
  assert.equal(lootRollBonus(system), 5);
  assert.equal(lootDiceFormula(system), "2d6+5");
  assert.equal(lootDiceFormula({ ...system, lootbonus: 0 }), "2d6");
  assert.equal(lootDiceFormula({ ...system, lootbonus: -2 }), "2d6-2");
  assert.equal(lootDiceFormula({ lootbonus: "4" }), "2d6+4");
});

test("old actors fall back to manual/effect bonus and missing or malformed values are safe", () => {
  assert.equal(lootDiceFormula({ lootmod: "-1", eflootmod: "3" }), "2d6+2");
  assert.equal(lootDiceFormula({ lootbonus: null, lootmod: -2, eflootmod: 1 }), "2d6-1");
  assert.equal(lootDiceFormula({ lootmod: "bad", eflootmod: Infinity }), "2d6");
  assert.equal(lootDiceFormula(), "2d6");
});

test("plain loot entry point posts one read-only dice message for the sheet actor, preserving roll mode and sound", async () => {
  const keys = ["Roll", "ChatMessage", "foundry", "game", "CONFIG", "sw25RollMode", "canvas"];
  const descriptors = new Map(keys.map(k => [k, Object.getOwnPropertyDescriptor(globalThis, k)]));
  try {
    const rollData = { actorLevel: 3 };
    // No target selection, inventory operation, or loot table access is permitted.
    const system = Object.freeze({ lootbonus: 4, lootmod: 1, eflootmod: 1, get loot() { assert.fail("looked up a loot table"); } });
    const actor = Object.freeze({ name: "Adventurer", id: "pc", system, getRollData: () => rollData });
    Object.defineProperty(globalThis, "canvas", { configurable: true, get() { assert.fail("read canvas"); } });
    let evaluations = 0;
    let posted = 0;
    globalThis.Roll = class {
      constructor(formula, data) { this.formula = formula; assert.equal(formula, "2d6+4"); assert.equal(data, rollData); }
      async evaluate() { evaluations++; this.total = 11; return this; }
      async getTooltip() { return "<div>3 + 4</div>"; }
    };
    globalThis.CONFIG = { sounds: { dice: "sounds/dice.wav" } };
    globalThis.sw25RollMode = () => "blindroll";
    globalThis.game = { i18n: { localize: (key) => { assert.equal(key, "SW25.V2.RollLoot"); return "Roll Loot"; } } };
    globalThis.foundry = { applications: { handlebars: { renderTemplate: async (path, data) => {
      assert.equal(path, "systems/sw25-ce/templates/roll/loot-roll.hbs");
      assert.deepEqual(data, { formula: "2d6+4", tooltip: "<div>3 + 4</div>", total: 11 });
      return "Rendered plain loot result: 2d6+4 = 11";
    } } } };
    globalThis.ChatMessage = {
      getSpeaker: ({ actor: a }) => { assert.equal(a, actor); return { alias: a.name, actor: a.id }; },
      applyRollMode: (data, mode) => { assert.equal(mode, "blindroll"); data.whisper = ["gm"]; data.blind = true; },
      create: async data => { posted++; return data; }
    };
    const out = await rollPlainLoot(actor);
    assert.equal(evaluations, 1);
    assert.equal(posted, 1);
    assert.equal(out.rolls[0].total, 11);
    assert.equal(out.speaker.actor, "pc");
    assert.equal(out.flavor, "Roll Loot");
    assert.equal(out.sound, "sounds/dice.wav");
    assert.equal(out.blind, true);
    assert.deepEqual(out.whisper, ["gm"]);
    assert.deepEqual(out.flags.sw25, { selfCheck: true, apply: "-" });
  } finally {
    for (const [k, desc] of descriptors) { if (desc) Object.defineProperty(globalThis, k, desc); else delete globalThis[k]; }
  }
});

test("Combat tab provides an editable plain Roll Loot button linked only to its own actor", () => {
  const sheet = readFileSync(new URL("../templates/actor/actor-character-sheet.hbs", import.meta.url), "utf8");
  const combat = sheet.slice(sheet.indexOf('data-tab="combat">', sheet.indexOf('class="sheet-body')), sheet.indexOf('data-tab="classes">', sheet.indexOf('class="sheet-body')));
  assert.match(combat, /<button type="button" class="chip sw25-plain-loot"[^>]*>.*SW25\.V2\.RollLoot.*lootRollBonus/);
  const src = readFileSync(new URL("../module/sheets/actor-sheet.mjs", import.meta.url), "utf8");
  assert.match(src, /context\.lootRollBonus = lootRollBonus\(this\.actor\.system\)/);
  assert.match(src, /html\.on\("click", "\.sw25-plain-loot", \(ev\) => \{ ev\.preventDefault\(\); return rollPlainLoot\(this\.actor\); \}\)/);
  const card = readFileSync(new URL("../templates/roll/loot-roll.hbs", import.meta.url), "utf8");
  assert.match(card, /dice-formula.*\{\{formula\}\}/);
  assert.match(card, /\{\{\{tooltip\}\}\}/);
  assert.match(card, /dice-total.*\{\{total\}\}/);
  assert.doesNotMatch(card, /button|target|chatLootItem|table/i);
});
