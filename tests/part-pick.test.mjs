import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { defaultPart, partIndex, partSelectHTML, partPickerHTML, partLabel, isMultiPart, partPicksFrom, pickFor, partDefense, partsFromChoice, partsFromControl, isAllChoice, canSeePartHp, ALL_PARTS } from "../module/rules/part-pick.mjs";
import { applyPanelHTML, applyRow } from "../module/rules/damage-card.mjs";
import { spellTargetMode } from "../module/rules/spell-card.mjs";

globalThis.foundry ??= { utils: { escapeHTML: (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c])) } };
globalThis.game ??= { i18n: { has: () => false } };
const { applyResultLines, applyWhisperRecipients, damageForPart } = await import("../module/rules/apply-damage.mjs");

const parts = [
  { name: "Head", isCore: false, hp: 20, hpValue: 12, defense: 3, evasion: { sv: 11 } },
  { name: "Body", isCore: true, hp: 40, hpValue: 40, defense: 6, evasion: { sv: 9 } },
  { name: "Tail", isCore: false, hp: 15, hpValue: 0, defense: 2 },
];
const src = (p) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");

test("default part: core when alive, else first part above 0 HP; valid preference wins", () => {
  assert.equal(defaultPart(parts), 1);
  const deadCore = parts.map((p, i) => (i === 1 ? { ...p, hpValue: 0 } : p));
  assert.equal(defaultPart(deadCore), 0);
  assert.equal(defaultPart(parts.map((p) => ({ ...p, hpValue: 0 }))), 1);
  assert.equal(defaultPart(parts, 2), 2);
  assert.equal(defaultPart(parts, "0"), 0);
  assert.equal(defaultPart(parts, 9), 1);
  assert.equal(defaultPart(parts, null), 1);
  assert.equal(partIndex([], 1), null);
});

test("picker lists names only by default; HP is opt-in for GM / owners at render time", () => {
  assert.equal(partLabel(parts[1]), "Body ★");
  assert.equal(partLabel(parts[1], { showHp: true }), "Body ★ (HP 40/40)");
  const player = partSelectHTML(parts, 0, { id: "tok1" });
  assert.match(player, /class="sw25-dc-part"/); assert.match(player, /data-id="tok1"/);
  assert.match(player, /<option value="0" selected>Head<\/option>/);
  assert.match(player, /Tail/);
  assert.doesNotMatch(player, /HP /);
  const gm = partSelectHTML(parts, 0, { id: "tok1", showHp: true });
  assert.match(gm, /<option value="0" selected>Head \(HP 12\/20\)<\/option>/);
  assert.match(gm, /Tail \(HP 0\/15\)/);
  assert.match(partSelectHTML(parts, null), /<option value="1" selected>Body ★/);
  assert.equal(partDefense(parts, 0), 3);
});

test("All parts option: select value 'all' expands to every part index", () => {
  assert.deepEqual(partsFromChoice(parts, ALL_PARTS), [0, 1, 2]);
  assert.deepEqual(partsFromChoice(parts, "all"), [0, 1, 2]);
  assert.deepEqual(partsFromChoice(parts, 0), [0]);
  assert.deepEqual(partsFromChoice(parts, "2"), [2]);
  assert.deepEqual(partsFromChoice(parts, [0, 2]), [0, 2]);
  assert.deepEqual(partsFromChoice(parts, null), [1]); // default core
  assert.deepEqual(partsFromChoice([], "all"), []);
  assert.equal(isAllChoice(parts, "all"), true);
  assert.equal(isAllChoice(parts, [0, 1, 2]), true);
  assert.equal(isAllChoice(parts, [0, 1]), false);
  const h = partPickerHTML(parts, "all", { id: "tok1", allLabel: "All parts" });
  assert.match(h, /class="sw25-dc-parts"/);
  assert.match(h, /data-id="tok1"/);
  assert.match(h, /<option value="all" selected>All parts<\/option>/);
  assert.doesNotMatch(h, /HP /);
  const one = partSelectHTML(parts, 0, { allOption: true });
  assert.match(one, /<option value="all">All parts<\/option>/);
  assert.match(one, /<option value="0" selected>Head<\/option>/);
});

test("partsFromControl reads a select or a checkbox group (template-only swap)", () => {
  const sel = { matches: (s) => s === "select", tagName: "SELECT", value: "all", classList: { contains: () => false }, closest: () => sel, querySelectorAll: () => [], querySelector: () => null };
  assert.deepEqual(partsFromControl(sel, parts), [0, 1, 2]);
  const boxes = [{ value: "0" }, { value: "2" }];
  const group = {
    classList: { contains: (c) => c === "sw25-dc-parts" },
    closest: () => group,
    querySelector: (s) => (String(s).includes("checkbox") ? boxes[0] : null),
    querySelectorAll: (s) => (String(s).includes(":checked") ? boxes : []),
    matches: () => false,
  };
  assert.deepEqual(partsFromControl(group, parts), [0, 2]);
});

test("canSeePartHp: GM and owners only", () => {
  const gm = { isGM: true }; const player = { isGM: false, id: "u1" };
  const owned = { isOwner: true, testUserPermission: (u) => u.id === "u1" };
  const other = { isOwner: false, testUserPermission: () => false };
  assert.equal(canSeePartHp(gm, other), true);
  assert.equal(canSeePartHp(player, owned), true);
  assert.equal(canSeePartHp(player, other), false);
  assert.equal(canSeePartHp(null, owned), true); // current-user isOwner fallback
});

test("multi-part detection", () => {
  assert.equal(isMultiPart({ system: { sb: {}, sbView: { parts } } }), true);
  assert.equal(isMultiPart({ system: { sb: {}, sbView: { parts: [parts[0]] } } }), false);
  assert.equal(isMultiPart({ type: "character", system: {} }), false);
});

test("Evasion part picks are remembered per token / actor, later rolls win", () => {
  const picks = partPicksFrom([{ tokenId: "t1", actorId: "a1", part: 0 }, { tokenId: "t1", actorId: "a1", part: 2 }, { tokenId: "t9", actorId: "a9", part: null }]);
  assert.equal(pickFor(picks, { id: "t1" }), 2);
  assert.equal(pickFor(picks, { id: "other", actorId: "a1" }), 2);
  assert.equal(pickFor(picks, { id: "t9", actorId: "a9" }), null);
});

test("Apply panel: part picker only on multi-part rows; preview uses that part's Defense; no HP unless showHp", () => {
  const rows = [
    { id: "t1", name: "Drake", defense: partDefense(parts, 0), parts, part: 0 },
    { id: "t2", name: "Ellen", defense: 4 },
  ];
  const h = applyPanelHTML(10, rows, { kind: "physical" });
  assert.equal((h.match(/class="sw25-dc-part"/g) ?? []).length, 1);
  assert.match(h, /sw25-dc-parts/);
  assert.match(h, /10 damage − 3 Defense = 7 ×1 → 7/);
  assert.match(h, /10 damage − 4 Defense = 6/);
  assert.doesNotMatch(h, /HP /);
  const gm = applyPanelHTML(10, [{ ...rows[0], showHp: true }], { kind: "physical" });
  assert.match(gm, /Head \(HP 12\/20\)/);
  const h2 = applyPanelHTML(10, [{ ...rows[0], defense: partDefense(parts, 1), part: 1 }], { kind: "physical" });
  assert.match(h2, /10 damage − 6 Defense = 4/); assert.match(h2, /<option value="1" selected>/);
  assert.equal(applyRow(10, 6, { mult: -1 }).heal, true);
  const all = applyPanelHTML(10, [{ ...rows[0], part: "all" }], { kind: "physical" });
  assert.match(all, /<option value="all" selected>All parts<\/option>/);
  assert.match(all, /Head: 10 damage − 3 Defense = 7/);
  assert.match(all, /Body: 10 damage − 6 Defense = 4/);
  assert.match(all, /Tail: 10 damage − 2 Defense = 8/);
});

test("apply result lines: public has no remaining HP; GM line has the exact result", () => {
  const r = applyResultLines({ name: "Drake", partName: "Head", amount: 9, after: 31 });
  assert.equal(r.publicLine, "Drake (Head): damage applied");
  assert.equal(r.gmLine, "Drake (Head): −9 → HP 31");
  assert.doesNotMatch(r.publicLine, /HP /);
  const h = applyResultLines({ name: "Drake", partName: "Body", amount: 8, heal: true, after: 40 });
  assert.equal(h.publicLine, "Drake (Body): healed");
  assert.equal(h.gmLine, "Drake (Body): +8 → HP 40");
  const rec = applyWhisperRecipients(
    [{ testUserPermission: (u) => u.id === "owner" }],
    [{ id: "gm", isGM: true }, { id: "owner", isGM: false }, { id: "p", isGM: false }],
  );
  assert.deepEqual(rec, ["gm", "owner"]);
});

test("damageForPart uses that part's Defense for physical damage", () => {
  const actor = { type: "monster", system: { sb: {}, sbView: { parts } } };
  assert.equal(damageForPart(actor, 10, "physical", 0).amount, 7);
  assert.equal(damageForPart(actor, 10, "physical", 1).amount, 4);
  assert.equal(damageForPart(actor, 10, "magic", 0).amount, 10);
  assert.equal(damageForPart(actor, 10, "heal", 0).heal, true);
});

test("spell target text can be classified as single / area / multi (free-text field, no structured type)", () => {
  assert.equal(spellTargetMode("1 character"), "single");
  assert.equal(spellTargetMode("Caster"), "single");
  assert.equal(spellTargetMode("1 area", "30m / 5m radius"), "area");
  assert.equal(spellTargetMode("Any number of areas"), "area");
  assert.equal(spellTargetMode("3 characters"), "multi");
  assert.equal(spellTargetMode("All allies"), "multi");
  assert.equal(spellTargetMode("—"), "unknown");
  assert.equal(spellTargetMode(""), "unknown");
});

test("wiring: part lists flow through Defense, local apply, heal, GM socket and the Evasion roll; HP is render-time only", () => {
  const af = src("module/rules/attack-flow.mjs");
  assert.match(af, /targetDefense\(r\.actor, part\)/);
  assert.match(af, /applyHitsToActor\(r\.actor, mine/);
  assert.match(af, /heal: a\.heal, part, parts: \[part\]/); // remote list, per part
  assert.match(af, /uiFor\(msg\)\.parts\[i\.dataset\.id\] = v/);
  assert.match(af, /evasionFor\(actor, part\)/);
  assert.match(af, /tokenId: token\?\.id \?\? null, part \}/);
  assert.match(af, /partPicks: evasionPartPicks\(cardId\)/);
  assert.match(af, /canSeePartHp\(game\.user, r\.actor\)/);
  assert.match(af, /allOption: false/); // evasion dialog is one part
  const ad = src("module/rules/apply-damage.mjs");
  assert.match(ad, /export function targetDefense\(a, part = null\)/);
  assert.match(ad, /applyHitsToActor/);
  assert.match(ad, /partsFromChoice/);
  assert.match(ad, /whisper: recips/);
  assert.doesNotMatch(ad, /→ HP \$\{/);
  const tc = src("module/helpers/target-chips.mjs");
  assert.match(tc, /appendPartPicks/);
  assert.match(tc, /canSeePartHp/);
  const ev = JSON.parse(src("lang/en.json"));
  assert.equal(ev.SW25.Card.AllParts, "All parts");
  assert.equal(ev.SW25.Card.PartPickTip, "Which part this applies to");
});
