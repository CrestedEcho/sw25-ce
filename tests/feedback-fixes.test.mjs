import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { resolveRaceLink } from "../module/rules/race.mjs";
import { resolveTargetTokens } from "../module/helpers/target-chips.mjs";

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");

test("resolveRaceLink falls back to matching compendium pack by ID when old system UUID fails", async () => {
  const realDoc = {
    _id: "abc123",
    name: "Monstrous Form",
    type: "raceability",
    system: { race: "Basilisk", description: "<p>Full rules text</p>" },
    toObject() { return { ...this }; },
  };
  const fakePack = {
    documentName: "Item",
    collection: "sw25-ce-content.sw25-races",
    metadata: { name: "sw25-races" },
    async getDocument(id) { return id === "abc123" ? realDoc : null; },
    async getIndex() { return []; },
  };
  const out = await resolveRaceLink(
    { uuid: "Compendium.sw25-ce.sw25-races.Item.abc123", name: "Monstrous Form" },
    "Basilisk",
    { resolve: async () => null, gameRef: { packs: [fakePack], items: [] } },
  );
  assert.equal(out.name, "Monstrous Form");
  assert.equal(out.system.description, "<p>Full rules text</p>");
});

test("resolveRaceLink falls back to pack index lookup by name + race when ID also changed", async () => {
  const realDoc = {
    _id: "new999",
    name: "Evil Eyes and Petrifying Gaze",
    type: "raceability",
    system: { race: "Basilisk", description: "<p>Petrify!</p>" },
    toObject() { return { ...this }; },
  };
  const fakePack = {
    documentName: "Item",
    collection: "sw25-ce-content.races",
    metadata: { name: "races" },
    async getDocument(id) { return id === "new999" ? realDoc : null; },
    async getIndex() {
      return [{ _id: "new999", name: "Evil Eyes and Petrifying Gaze", type: "raceability", system: { race: "Basilisk" } }];
    },
  };
  const out = await resolveRaceLink(
    { uuid: "Compendium.sw25-ce.sw25-races.Item.old111", name: "Evil Eyes and Petrifying Gaze" },
    "Basilisk",
    { resolve: async () => null, gameRef: { packs: [fakePack], items: [] } },
  );
  assert.equal(out.system.description, "<p>Petrify!</p>");
});

test("resolveTargetTokens respects client targetPriority setting", () => {
  const sel = [{ id: "S1" }];
  const tgt = [{ id: "T1" }];
  const canvas = { tokens: { controlled: sel } };

  const gSelected = {
    system: { id: "sw25-ce" },
    user: { targets: new Set(tgt) },
    settings: { get: () => "selected" },
  };
  assert.deepEqual(resolveTargetTokens(gSelected, canvas), sel);

  const gTargeted = {
    system: { id: "sw25-ce" },
    user: { targets: new Set(tgt) },
    settings: { get: () => "targeted" },
  };
  assert.deepEqual(resolveTargetTokens(gTargeted, canvas), tgt);

  // Falls back to selected when targeted is empty
  const gTargetedEmpty = {
    system: { id: "sw25-ce" },
    user: { targets: new Set() },
    settings: { get: () => "targeted" },
  };
  assert.deepEqual(resolveTargetTokens(gTargetedEmpty, canvas), sel);
});

test("item sheet header subtitle overview is line-clamped in CSS", () => {
  const css = fs.readFileSync(path.join(root, "css/sw25.css"), "utf8");
  assert.match(css, /\.sw25item\s+\.header__subtitle--overview\s*\{[^}]*-webkit-line-clamp:\s*2/);
});

test("SW25ItemSheet enriches system.description and system.appearance with TextEditor.enrichHTML", () => {
  const src = fs.readFileSync(new URL("../module/sheets/item-sheet.mjs", import.meta.url), "utf8");
  assert.match(src, /async _sw25GetData\(options\)/);
  assert.match(src, /TextEditor\?\.implementation/);
  assert.match(src, /context\.system\.description = await TE\.enrichHTML/);
  assert.match(src, /context\.system\.appearance = await TE\.enrichHTML/);
});
