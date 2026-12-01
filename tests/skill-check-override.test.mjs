// batch-38: per-row Skill Checks override (saved on the character, never on the class item).
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import * as SK from "../module/rules/skill-checks.mjs";
import { SKILL_CHECK_CATALOG } from "../module/data/skill-check-catalog.mjs";

const classes = [
  { id: "fk", name: "Forest Keeper", level: 3, grants: [] },
  { id: "sc", name: "Scout", level: 4, grants: SK.grantsOf([{ package: "technique", checks: ["pickpocket"] }]) },
];
const abilities = { dex: { mod: 3 }, int: { mod: 2 } };
const build = (saved) => SK.buildSkillChecks({ catalog: SKILL_CHECK_CATALOG, classes, abilities, saved, advLevel: 2 });
const row = (m, id) => m.rows.find((r) => r.id === id);
const rd = (p) => fs.readFileSync(new URL("../" + p, import.meta.url), "utf8");

test("override ticked: row is granted by the chosen class, full class level + ability added", () => {
  const r = row(build({ "first-aid": { class: "fk", override: true } }), "first-aid");
  assert.equal(r.grants, true); assert.equal(r.override, true); assert.equal(r.byOverride, true);
  assert.equal(r.value, 3 + 3, "Forest Keeper 3 + dex 3");
  assert.equal(r.className, "Forest Keeper");
  assert.ok(r.options.find((o) => o.value === "fk").label.endsWith("✔"));
});

test("override off: same class, row not granted", () => {
  const r = row(build({ "first-aid": { class: "fk" } }), "first-aid");
  assert.equal(r.grants, false); assert.equal(r.override, false); assert.equal(r.canOverride, true);
  assert.ok(!r.options.find((o) => o.value === "fk").label.endsWith("✔"));
});

test("override on a check the class already grants keeps the data grant (byOverride false)", () => {
  const r = row(build({ pickpocket: { class: "sc", override: true } }), "pickpocket");
  assert.equal(r.grants, true); assert.equal(r.byOverride, false);
});

test("override is inactive (and disabled) for none and Adventurer", () => {
  for (const cls of [SK.NONE, SK.ADV]) {
    const r = row(build({ "first-aid": { class: cls, override: true } }), "first-aid");
    assert.equal(r.grants, false, cls); assert.equal(r.override, false, cls); assert.equal(r.canOverride, false, cls);
    assert.equal(r.overrideSaved, true, "saved tick is kept for when a class is picked again");
  }
});

test("override follows the class picked in the row", () => {
  const r = row(build({ "first-aid": { class: "sc", override: true } }), "first-aid");
  assert.equal(r.grants, true); assert.equal(r.className, "Scout"); assert.equal(r.value, 4 + 3);
});

test("sheet template, CSS and lang wire the override", () => {
  const hbs = rd("templates/actor/parts/actor-skillchecks.hbs");
  assert.match(hbs, /class="skc-ovr"/); assert.match(hbs, /ovrd/);
  assert.match(rd("module/sheets/skill-check-ui.mjs"), /"\.skc-ovr"/);
  assert.match(rd("css/sw25-sheet-v2.css"), /minmax\(80px,100px\) 22px/);
  const sc = JSON.parse(rd("lang/en.json")).SW25.V2.SkillChecks;
  for (const k of ["Override", "OverrideTip", "OverrideOff", "LegendOverride", "OverrideHint", "ByOverride"]) assert.ok(sc[k], k);
  assert.match(rd("templates/roll/skill-check-head.hbs"), /byOverride/);
});
