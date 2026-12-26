import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { SW25_LANGUAGES, languageCreation, languageOptions } from "../module/rules/languages.mjs";
import { actorLanguageOptions, addLanguage } from "../module/sheets/language-ui.mjs";

const language = (name, conversation = true, reading = false) => ({ name, type: "language", system: { conversation, reading } });
test("canonical dropdown options include class/race languages and support existing names without rewriting", () => {
  const world = [language("Harves Dialect"), language("Elven"), { name: "Armor", type: "armor" }];
  const owned = [language("Harves Dialect"), language("Homebrew Script"), language("Elven")];
  const before = structuredClone([world, owned]);
  const options = languageOptions(world, owned);
  assert.ok(SW25_LANGUAGES.length >= 30);
  for (const expected of ["Trade Common", "Regional Dialect", "Elvish", "Dwarven", "Magitech", "Arcana", "Ancient Celestial", "Sylvan", "Daemonic", "Dragonic", "Barbaric", "Youma", "Lykant", "Shadow", "Soleilian", "Harves Dialect", "Elven", "Homebrew Script"]) {
    assert.ok(options.includes(expected), expected);
  }
  assert.equal(options.filter((n) => n === "Harves Dialect").length, 1);
  assert.ok(!options.includes("Armor"));
  assert.deepEqual([world, owned], before);
});

test("creation plans retain typed homebrew, exact proficiency modes, and reject duplicate or empty names", () => {
  assert.deepEqual(languageCreation({ name: "Elvish", conversation: true, reading: false }).data,
    { type: "language", name: "Elvish", system: { conversation: true, reading: false } });
  assert.deepEqual(languageCreation({ name: "  Moon-sign Script  ", reading: true }).data,
    { type: "language", name: "Moon-sign Script", system: { conversation: false, reading: true } });
  assert.deepEqual(languageCreation({ name: "Arcana", conversation: true, reading: true }).data,
    { type: "language", name: "Arcana", system: { conversation: true, reading: true } });
  const old = [language("Elvish")]; const before = structuredClone(old);
  assert.equal(languageCreation({ name: "elvish", reading: true }, old).reason, "alreadyKnown");
  assert.deepEqual(old, before);
  assert.equal(languageCreation({ name: " ", reading: true }).reason, "missingName");
  assert.equal(languageCreation({ name: "Sylvan" }).reason, "missingProficiency");
});

test("Foundry UI entry addLanguage calls only native embedded Item creation; no writes on cancellation, duplicate, or no permission", async () => {
  const warn = [], writes = [], old = language("Ancient Celestial", false, true);
  const actor = { isOwner: true, items: [old], createEmbeddedDocuments: async (type, data) => {
    writes.push({ type, data }); actor.items.push(...data); return data;
  } };
  const before = structuredClone(old);
  const original = [globalThis.game, globalThis.foundry, globalThis.ui];
  let result = { name: "Tavern Cant", conversation: true, reading: true }, opens = 0;
  globalThis.game = { items: [language("World Dialect"), { ...language("Hidden Script"), visible: false }], i18n: { localize: (s) => s } };
  globalThis.ui = { notifications: { warn: (s) => warn.push(s) } };
  globalThis.foundry = { applications: { api: { DialogV2: { wait: async (config) => {
    opens++;
    assert.match(config.content, /<select[^>]+name="preset"/);
    assert.match(config.content, /list="sw25-lang-\d+-names"/);
    assert.match(config.content, /name="languageName"/);
    assert.match(config.content, /name="conversation"/);
    assert.match(config.content, /name="reading"/);
    assert.match(config.content, /World Dialect/);
    assert.doesNotMatch(config.content, /Hidden Script/);
    // Exercise the native dropdown's change and the type-in field's input handlers.
    const events = {};
    const preset = { value: "", options: [{ value: "" }, { value: "Arcana" }], addEventListener: (type, fn) => (events.preset = fn) };
    const input = { value: "", addEventListener: (type, fn) => (events.input = fn) };
    const form = { elements: { preset, languageName: input } };
    config.render(null, { element: { querySelector: () => form } });
    preset.value = "Arcana"; events.preset(); assert.equal(input.value, "Arcana");
    input.value = "Homebrew Script"; events.input(); assert.equal(preset.value, "");
    input.value = "Arcana"; events.input(); assert.equal(preset.value, "Arcana");
    // Exercise the actual DialogV2 confirmation callback with form fields.
    if (!result) return config.buttons.find((b) => b.action === "cancel").callback();
    return config.buttons.find((b) => b.action === "add").callback(null, { form: { elements: {
      languageName: { value: result.name }, conversation: { checked: result.conversation }, reading: { checked: result.reading }
    } } });
  } } } } };
  try {
    assert.ok(actorLanguageOptions(actor).includes("World Dialect"));
    assert.ok(!actorLanguageOptions(actor).includes("Hidden Script"));
    const created = await addLanguage(actor);
    assert.deepEqual(created, { type: "language", name: "Tavern Cant", system: { conversation: true, reading: true } });
    assert.deepEqual(writes, [{ type: "Item", data: [created] }]);
    result = { name: "Ancient Celestial", conversation: true, reading: true };
    assert.equal(await addLanguage(actor), null);
    assert.equal(warn.at(-1), "SW25.Item.Language.AlreadyKnown");
    assert.deepEqual(old, before);
    assert.equal(writes.length, 1);
    result = null;
    assert.equal(await addLanguage(actor), null);
    assert.equal(writes.length, 1);
    actor.isOwner = false;
    assert.equal(await addLanguage(actor), null);
    assert.equal(opens, 3);
  } finally {
    [globalThis.game, globalThis.foundry, globalThis.ui] = original;
  }
});

test("Bio item-create route and item sheet editing keep native language Item schema and checkbox handlers", () => {
  const source = (p) => readFileSync(new URL(p, import.meta.url), "utf8");
  assert.match(source("../module/sheets/actor-sheet.mjs"), /type === "language" && this\.actor\.type === "character"\) return addLanguage\(this\.actor\)/);
  assert.match(source("../templates/actor/parts/actor-languages.hbs"), /item-create[^>]+data-type='language'/);
  assert.match(source("../templates/actor/parts/actor-languages.hbs"), /class="cv-change"/);
  assert.match(source("../templates/actor/parts/actor-languages.hbs"), /class="rd-change"/);
  assert.match(source("../templates/item/item-language-sheet.hbs"), /name="name"[^>]+list="/);
  assert.match(source("../templates/item/item-language-sheet.hbs"), /name="system.conversation"/);
  assert.match(source("../templates/item/item-language-sheet.hbs"), /name="system.reading"/);
  assert.match(source("../module/documents/actor.mjs"), /systemData\.attributes\.languages\.conv\.push/);
  assert.match(source("../module/documents/actor.mjs"), /systemData\.attributes\.languages\.read\.push/);
  for (const file of ["en", "ja", "ko"]) {
    const l = JSON.parse(source("../lang/" + file + ".json")).SW25.Item.Language;
    assert.ok(l.AddLanguage && l.ChoosePreset && l.AlreadyKnown);
  }
});
