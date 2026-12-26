// ce.24: blank race values / A–F scores were added as text in class skill bases ("" + 9 + 0 -> "90").
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { abNum, abilityTotal, abilityMod } from "../module/rules/ability-num.mjs";

test("abNum turns blank, null, undefined and junk into 0 and keeps numbers", () => {
  for (const v of ["", null, undefined, "abc", NaN, Infinity]) assert.equal(abNum(v), 0);
  assert.equal(abNum(9), 9);
  assert.equal(abNum("12"), 12);
  assert.equal(abNum(-2), -2);
});

test("fresh-character ability sum stays numeric (template.json defaults + rolled A–F)", () => {
  const tpl = JSON.parse(fs.readFileSync(new URL("../template.json", import.meta.url)));
  const ab = structuredClone(tpl.Actor.templates?.base?.abilities ?? tpl.Actor.character?.abilities ??
    Object.values(tpl.Actor.templates ?? {}).find((t) => t.abilities)?.abilities);
  assert.ok(ab?.dex, "template.json has character abilities");
  assert.equal(ab.dex.racevalue, "", "new characters start with a blank race value");
  ab.dex.valuebase = 9; // A rolled through the race dice button (actor.update), Technique still blank
  const parts = ["racevalue", "valuebase", "valuegrowth", "valuemodify", "efvaluemodify"];
  const fixed = parts.reduce((s, k) => s + abNum(ab.dex[k]), 0);
  assert.equal(Math.floor(fixed / 6), 1);
  assert.equal(ab.dex.racevalue + 9 + 0 + 0 + 0, "9000", "the old raw sum joined text: base 1500 instead of 1");
});

test("item.mjs and actor.mjs never add raw ability parts", () => {
  for (const f of ["module/documents/item.mjs", "module/documents/actor.mjs"]) {
    const src = fs.readFileSync(new URL(`../${f}`, import.meta.url), "utf8");
    const lines = src.split("\n");
    lines.forEach((line, i) => {
      if (/\.racevalue = /.test(line)) return; // agi/vit/mnd share Technique/Body/Mind (copy, not arithmetic)
      if (/key: "system\.abilities/.test(line)) return; // effect key table
      const re = /(\w+Data|systemData)\.abilities\??\.\w+\??\.(racevalue|valuebase|valuegrowth|valuemodify|efvaluemodify)\b/g;
      for (const m of line.matchAll(re)) {
        const before = line.slice(0, m.index);
        assert.ok(/(abNum|Number)\($/.test(before), `${f}:${i + 1} adds ${m[0]} without abNum(): ${line.trim()}`);
      }
    });
    assert.match(src, /import \{[^}]*\babNum\b[^}]*\} from "\.\.\/rules\/ability-num\.mjs";/);
  }
});

test("abilityTotal/abilityMod reflect Active Effect and Rule Engine +1 INT (17 -> 18 raises mod +2 -> +3)", () => {
  const actorData = {
    abilities: {
      int: { racevalue: 10, valuebase: 7, valuegrowth: 0, valuemodify: 0, efvaluemodify: 0, efmodify: 0, value: 17, mod: 2 },
    },
  };
  assert.equal(abilityTotal(actorData, "int"), 17);
  assert.equal(abilityMod(actorData, "int"), 2);

  // Case 1: Active Effect adds +1 to efvaluemodify (e.g. equipped +1 INT item)
  actorData.abilities.int.efvaluemodify = 1;
  assert.equal(abilityTotal(actorData, "int"), 18);
  assert.equal(abilityMod(actorData, "int"), 3);

  // Case 2: Rule Engine adds +1 directly to abilities.int.value after actor ability prep
  actorData.abilities.int.efvaluemodify = 0;
  actorData.abilities.int.value = 18;
  actorData._abilitiesPrepared = true;
  assert.equal(abilityTotal(actorData, "int"), 18);
  assert.equal(abilityMod(actorData, "int"), 3);
  // Dedicated caster gear (+2 INT) stacks on top of finalized INT 18 -> floor(20/6) = 3; at INT 16 -> floor(18/6) = 3
  actorData.abilities.int.value = 16;
  assert.equal(abilityMod(actorData, "int"), 2);
  assert.equal(abilityMod(actorData, "int", 2), 3);
});

test("actor.mjs re-prepares embedded skill/check/roll items after sw25ApplyAbilityTargets so Magic Power uses final INT", () => {
  const src = fs.readFileSync(new URL("../module/documents/actor.mjs", import.meta.url), "utf8");
  const applyIdx = src.indexOf("sw25ApplyAbilityTargets(systemData);");
  const reprepIdx = src.indexOf("item._prepareSkillData(item, this)");
  const scbaseIdx = src.indexOf("systemData.scbase = item.system.skillbase.invoke;");
  assert.ok(applyIdx > 0 && reprepIdx > applyIdx && scbaseIdx > reprepIdx,
    "actor.mjs must re-run _prepareSkillData after sw25ApplyAbilityTargets and before reading skillbase.invoke");
});
