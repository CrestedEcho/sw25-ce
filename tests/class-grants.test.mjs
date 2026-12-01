import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import * as G from "../module/rules/class-grants.mjs";
import * as SK from "../module/rules/skill-checks.mjs";
import { classSkillsOf, CORE_CLASS_SKILLS } from "../module/rules/class-pick.mjs";
import { SKILL_CHECK_CATALOG as CAT } from "../module/data/skill-check-catalog.mjs";

const O = { catalog: CAT };
const st = (l) => G.buildGrantsState(l, O);
const apply = (l, a) => G.applyGrantsEdit(l, a, O);
const ids = (pkg) => G.packChecks(CAT, pkg);
const on = (p) => p.checks.filter((c) => c.on).map((c) => c.id);

test("packs offered come from PACKAGE_ABILITY / GROUP_ORDER; initiative is never a tickbox", () => {
  assert.deepEqual(G.PICKER_PACKS, [{ id: "technique", ability: "dex" }, { id: "movement", ability: "agi" }, { id: "observation", ability: "int" }, { id: "knowledge", ability: "int" }]);
  for (const p of G.PICKER_PACKS) { assert.ok(ids(p.id).length > 0, p.id); assert.ok(!ids(p.id).includes("initiative")); }
  assert.ok(ids("technique").includes("first-aid") && ids("technique").includes("conceal"));
});

test("empty / missing list: box off, nothing granted, can add", () => {
  for (const l of [undefined, null, []]) { const s = st(l); assert.equal(s.enabled, false); assert.deepEqual(s.packs, []); assert.deepEqual(s.granted, []); assert.equal(s.canAdd, true); }
});

test("ticking the box adds the first pack with every check ticked, in the format the sheet reads", () => {
  const list = apply([], { type: "toggle-box", on: true });
  assert.deepEqual(list, [{ package: "technique", checks: ids("technique") }]);
  const g = SK.grantsOf(list);
  assert.deepEqual(g.map((x) => x.id), ids("technique"));
  assert.ok(g.every((x) => x.package === "technique"));
  const s = st(list); assert.equal(s.enabled, true); assert.equal(on(s.packs[0]).length, ids("technique").length);
});

test("add pack: next unused pack, all ticked; add link disappears when all packs are used; dropdown excludes used packs", () => {
  let l = apply([], { type: "toggle-box", on: true });
  l = apply(l, { type: "add-pack" });
  assert.deepEqual(l.map((e) => e.package), ["technique", "movement"]);
  assert.deepEqual(l[1].checks, ids("movement"));
  l = apply(apply(l, { type: "add-pack" }), { type: "add-pack" });
  assert.deepEqual(l.map((e) => e.package), ["technique", "movement", "observation", "knowledge"]);
  const s = st(l); assert.equal(s.canAdd, false);
  assert.deepEqual(s.options[0], ["technique"]);
  assert.deepEqual(apply(l, { type: "add-pack" }), l); // nothing left to add
});

test("toggle a check: unticking removes it, ticking restores it, grants follow", () => {
  let l = apply([], { type: "toggle-box", on: true });
  l = apply(l, { type: "toggle-check", index: 0, id: "conceal", on: false });
  assert.ok(!l[0].checks.includes("conceal"));
  assert.ok(!SK.grantsOf(l).some((g) => g.id === "conceal"));
  assert.ok(SK.grantsOf(l).some((g) => g.id === "first-aid"));
  l = apply(l, { type: "toggle-check", index: 0, id: "conceal", on: true });
  assert.ok(l[0].checks.includes("conceal"));
  assert.deepEqual([...st(l).granted].sort(), [...ids("technique")].sort());
});

test("unticking every check keeps an empty pack block (so the UI does not vanish) that grants nothing", () => {
  let l = [{ package: "technique", checks: ["first-aid"] }];
  l = apply(l, { type: "toggle-check", index: 0, id: "first-aid", on: false });
  assert.deepEqual(l, [{ package: "technique", checks: [] }]);
  const s = st(l); assert.equal(s.enabled, true); assert.deepEqual(s.granted, []);
  assert.deepEqual(SK.grantsOf(l), []);
});

test("set-package swaps the pack, ticks all of the new pack, refuses an already used one", () => {
  let l = [{ package: "technique", checks: ["first-aid"] }, { package: "observation", checks: ["search"] }];
  assert.deepEqual(apply(l, { type: "set-package", index: 0, package: "observation" }), l);
  const m = apply(l, { type: "set-package", index: 0, package: "movement" });
  assert.deepEqual(m[0], { package: "movement", checks: ids("movement") });
  assert.deepEqual(m[1], l[1]);
  assert.deepEqual(apply(l, { type: "set-package", index: 0, package: "bogus" }), l);
});

test("remove pack and untick box: only the managed packs go; combat, skipped, bare, limited entries stay", () => {
  const keep = [{ check: "accuracy", limit: ["melee"] }, { check: "evasion" }, { package: "multi-section-checks" }, { package: "insight" }, { package: "technique", checks: ["pickpocket"], limit: ["daemon"] }];
  const l = [keep[0], { package: "technique", checks: ["first-aid", "conceal"] }, keep[1], keep[2], { package: "knowledge", checks: ["weakness"] }, keep[3], keep[4]];
  assert.deepEqual(apply(l, { type: "toggle-box", on: false }), keep);
  assert.deepEqual(apply(l, { type: "remove-pack", index: 1 }), l.filter((_, i) => i !== 1));
  // unmanaged entries are never offered as a pack block
  assert.deepEqual(st(l).packs.map((p) => p.package), ["technique", "knowledge"]);
  assert.ok(st(l).granted.includes("insight"));
  // editing a pack leaves every other entry byte-for-byte
  const e = apply(l, { type: "toggle-check", index: 1, id: "conceal", on: false });
  assert.deepEqual(e.filter((_, i) => i !== 1), l.filter((_, i) => i !== 1));
});

test("raw check strings with suffixes survive edits while their id stays ticked", () => {
  const l = [{ package: "technique", checks: ["first-aid", "disable-device*", "set-trap(vs animals)"] }];
  const a = apply(l, { type: "toggle-check", index: 0, id: "conceal", on: true });
  assert.deepEqual(a[0].checks.slice(0, 3), ["first-aid", "disable-device*", "set-trap(vs animals)"]);
  assert.ok(a[0].checks.includes("conceal"));
  assert.deepEqual(on(st(l).packs[0]).sort(), ["disable-device", "first-aid", "set-trap"]);
  const b = apply(l, { type: "toggle-check", index: 0, id: "first-aid", on: false });
  assert.deepEqual(b[0].checks, ["disable-device*", "set-trap(vs animals)"]);
  // ticking an already ticked check does not duplicate or rewrite the raw string
  assert.deepEqual(apply(l, { type: "toggle-check", index: 0, id: "disable-device", on: true }), l);
  // the sheet still reads the natural marker
  assert.equal(SK.grantsOf(b).find((g) => g.id === "disable-device").natural, true);
});

test("hidden checks (initiative) are never shown, never dropped, never granted as a row", () => {
  const scout = [{ package: "movement", checks: ["initiative"] }];
  const s = st(scout); assert.equal(s.enabled, false); assert.deepEqual(s.granted, []);
  // ticking the box on such a class adds the first free pack and keeps the hidden entry as it was
  const t0 = apply(scout, { type: "toggle-box", on: true });
  assert.deepEqual(t0, [...scout, { package: "technique", checks: ids("technique") }]);
  // adding the very package that holds the hidden check extends that entry rather than duplicating the package
  const t = apply(scout, { type: "add-pack", package: "movement" });
  assert.equal(t.length, 1);
  assert.equal(t[0].package, "movement"); assert.ok(t[0].checks.includes("initiative"));
  assert.equal(t[0].checks.length, 1 + ids("movement").length);
  assert.equal(st(t).options[0].includes("technique"), true);
  // and unticking returns exactly the original
  assert.deepEqual(apply(t, { type: "toggle-box", on: false }), scout);
  assert.deepEqual(apply(t0, { type: "toggle-box", on: false }), scout);
  const bare = [{ package: "initiative" }];
  assert.deepEqual(apply(bare, { type: "toggle-box", on: false }), bare);
});

test("homebrew check ids already in a pack show as tickboxes; unticking drops them", () => {
  const l = [{ package: "technique", checks: ["first-aid", "my-new-check"] }];
  const p = st(l).packs[0];
  assert.ok(p.checks.some((c) => c.id === "my-new-check" && c.on));
  assert.deepEqual(apply(l, { type: "toggle-check", index: 0, id: "my-new-check", on: false })[0].checks, ["first-aid"]);
});

test("core class with no flag: effective grants pre-fill the picker; first edit copies the whole list; unticking does not fall back again", () => {
  const sage = { name: "Sage", flags: { "sw25-ce": { slug: "sage" } } };
  const eff = classSkillsOf(sage);
  assert.deepEqual(eff, CORE_CLASS_SKILLS.sage);
  const s = st(eff); assert.equal(s.enabled, s.packs.length > 0);
  // a combat-only core class: picker is off, ticking adds a pack and keeps accuracy/evasion
  const fighter = classSkillsOf({ name: "Fighter", flags: { "sw25-ce": { slug: "fighter" } } });
  assert.equal(st(fighter).enabled, false);
  const ticked = apply(fighter, { type: "toggle-box", on: true });
  assert.deepEqual(ticked.slice(0, fighter.length), fighter);
  assert.equal(ticked.length, fighter.length + 1);
  // write it as the flag: the class now reads the flag, not the fallback
  const item = { name: "Fighter", flags: { "sw25-ce": { slug: "fighter", data: { classSkills: ticked } } } };
  assert.deepEqual(classSkillsOf(item), ticked);
  // unticking on a core class with check packs leaves only non-check entries, as a real (non-empty-or-empty) array
  const tactician = classSkillsOf({ name: "Tactician" });
  const off = apply(apply(tactician, { type: "toggle-box", on: true }), { type: "toggle-box", on: false });
  assert.deepEqual(off, tactician);
  const allOff = apply([{ package: "knowledge", checks: ["weakness"] }], { type: "toggle-box", on: false });
  assert.deepEqual(allOff, []);
  assert.ok(Array.isArray(classSkillsOf({ name: "Sage", flags: { "sw25-ce": { slug: "sage", data: { classSkills: allOff } } } })));
  assert.deepEqual(classSkillsOf({ name: "Sage", flags: { "sw25-ce": { slug: "sage", data: { classSkills: allOff } } } }), []);
});

test("input list is never mutated", () => {
  const l = [{ check: "evasion" }, { package: "technique", checks: ["first-aid"] }];
  const snap = JSON.stringify(l);
  for (const a of [{ type: "toggle-box", on: false }, { type: "add-pack" }, { type: "remove-pack", index: 1 }, { type: "set-package", index: 1, package: "movement" }, { type: "toggle-check", index: 1, id: "conceal", on: true }]) apply(l, a);
  assert.equal(JSON.stringify(l), snap);
});

test("the sheet turns the row green: a homebrew class built only through the picker grants those checks", () => {
  let l = apply([], { type: "toggle-box", on: true });
  for (const id of ids("technique")) if (!["first-aid", "conceal"].includes(id)) l = apply(l, { type: "toggle-check", index: 0, id, on: false });
  const classes = [{ id: "hb", name: "Homebrew", level: 3, grants: SK.grantsOf(l) }];
  const m = SK.buildSkillChecks({ catalog: CAT, classes, abilities: { dex: { mod: 3 } }, advLevel: 0 });
  const row = (id) => m.rows.find((r) => r.id === id);
  assert.equal(row("first-aid").grants, true); assert.equal(row("first-aid").selected, "hb"); assert.equal(row("first-aid").value, 6);
  assert.equal(row("conceal").grants, true);
  assert.equal(row("pickpocket").grants, false);
});

test("render: editable shows box, packs, tickboxes, remove and add; read-only shows the Grants line", () => {
  const labels = { box: "Grants skill checks", pick: "— pick —", pack: "Skill pack", remove: "remove", add: "add another skill pack", grants: "Grants", none: "no skill checks",
    packName: (id) => `${id} (${SK.PACKAGE_ABILITY[id]})`, check: (id) => SK.checkLabel(id) };
  const off = G.renderGrantsHtml(st([]), labels);
  assert.match(off, /data-act="box"(?![^>]*checked)/); assert.match(off, /sw-grants-off/); assert.doesNotMatch(off, /data-act="check"/);
  const l = [{ package: "technique", checks: ["first-aid", "conceal"] }];
  const html = G.renderGrantsHtml(st(l), labels);
  assert.match(html, /data-act="box" checked/);
  assert.match(html, /data-act="package" data-index="0"/);
  assert.equal((html.match(/data-act="check"/g) ?? []).length, ids("technique").length);
  assert.match(html, /data-id="first-aid" checked/); assert.match(html, /data-id="pickpocket" >/);
  assert.match(html, /data-act="remove"/); assert.match(html, /data-act="add"/);
  const ro = G.renderGrantsHtml(st(l), labels, { editable: false });
  assert.match(ro, /<b>Grants:<\/b> First Aid, Conceal/); assert.doesNotMatch(ro, /<input|<select/);
  assert.match(G.renderGrantsHtml(st([]), labels, { editable: false }), /no skill checks/);
  // labels are escaped
  assert.doesNotMatch(G.renderGrantsHtml(st([]), { ...labels, box: "<script>" }), /<script>/);
});

test("class sheet template + editor wiring: section exists, localized, no class names in the new module", () => {
  const hbs = fs.readFileSync(new URL("../templates/item/item-skill-sheet.hbs", import.meta.url), "utf8");
  assert.match(hbs, /class="sw-skillgrants"/); assert.match(hbs, /sw-grants-body/);
  const ui = fs.readFileSync(new URL("../module/rules/sheet-ui.mjs", import.meta.url), "utf8");
  assert.match(ui, /wireClassGrants\(app, item, gh\)/); assert.match(ui, /flags\.\$\{SYS\}\.data\.classSkills/);
  const lang = JSON.parse(fs.readFileSync(new URL("../lang/en.json", import.meta.url), "utf8"));
  for (const k of ["Title", "Box", "Pick", "Pack", "Remove", "Add", "Grants", "None"]) assert.ok(lang.SW25.V2.ClassGrants[k], k);
  const src = fs.readFileSync(new URL("../module/rules/class-grants.mjs", import.meta.url), "utf8");
  assert.doesNotMatch(src, /scout|ranger|sage|fighter|tactician|rider|bard/i);
});

test("Non-combat feat checkbox: flag wins when explicit, so unticking really clears a system value", async () => {
  const { isNonCombatFeat } = await import("../module/rules/noncombat.mjs");
  const f = (system, flag) => ({ system, flags: { "sw25-ce": { data: flag === undefined ? {} : { nonCombat: flag } } } });
  assert.equal(isNonCombatFeat(f({}, undefined)), false);            // homebrew feat, untouched
  assert.equal(isNonCombatFeat(f({}, true)), true);                  // ticked on a homebrew feat
  assert.equal(isNonCombatFeat(f({ nonCombat: true }, undefined)), true);   // compendium feat keeps its mark
  assert.equal(isNonCombatFeat(f({ nonCombat: true }, false)), false);      // unticked: cleared although system says true
  assert.equal(isNonCombatFeat(f({ nonCombat: false }, true)), true);
  assert.equal(isNonCombatFeat({}), false); assert.equal(isNonCombatFeat(null), false);
  const hbs = fs.readFileSync(new URL("../templates/item/item-combatability-sheet.hbs", import.meta.url), "utf8");
  assert.match(hbs, /\{\{#if editable\}\}[\s\S]*name="flags\.sw25-ce\.data\.nonCombat"[\s\S]*data-dtype="Boolean"/);
  const lang = JSON.parse(fs.readFileSync(new URL("../lang/en.json", import.meta.url), "utf8"));
  assert.ok(lang.SW25.Item.Combatability.NonCombat);
});

test("Skill Checks list CSS: names never ellipsised, class dropdown shrinks first, narrow sheets go single column", () => {
  const css = fs.readFileSync(new URL("../css/sw25-sheet-v2.css", import.meta.url), "utf8");
  const name = css.match(/\.skc-row \.skc-name\{([^}]*)\}/)[1];
  assert.doesNotMatch(name, /ellipsis|overflow:hidden/); assert.match(name, /max-content/);
  assert.match(css, /select\.skc-class\{[^}]*min-width:0/);
  assert.match(css, /@container skcg \(max-width:\d+px\)\{[^}]*grid-template-columns:1fr/);
  assert.match(css, /\.sw-skc:not\(\.sw-advrolls\) \.skc-row\{grid-template-columns:minmax\(max-content,1fr\) minmax\(80px,100px\)/);
});
