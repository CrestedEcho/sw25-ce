// batch-38: monster/NPC sheet editing is obvious: boxed fields + placeholders in Edit mode, inline Lore description editor.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

const src = (p) => fs.readFileSync(new URL("../" + p, import.meta.url), "utf8");
const sheetHbs = src("templates/actor/actor-statblock-sheet.hbs");
const hbs = sheetHbs + src("templates/actor/sb/sb-description.hbs");
const sheet = src("module/sheets/statblock-sheet.mjs");
const css = src("css/sw25-statblock.css");
const en = JSON.parse(src("lang/en.json"));
const get = (k) => k.split(".").reduce((o, x) => o?.[x], en);

test("Person / Ecology tabs: pencil 'Edit description' only in Edit mode, framed box, empty-state text", () => {
  assert.equal((sheetHbs.match(/sb-description\.hbs/g) ?? []).length,2,"both mutually exclusive actor types share the description");
  assert.match(hbs, /\{\{#if \(or descriptionHTML editMode\)\}\}/, "play mode with no description shows nothing (as before)");
  assert.match(hbs, /\{\{#if editMode\}\}\{\{#unless descEditing\}\} <a class="sb-desc-edit" data-action="sb-desc-edit"/);
  assert.match(hbs, /sb-desc-view"\{\{#if editMode\}\} data-action="sb-desc-edit"/, "clicking the box opens the editor too");
  assert.match(hbs, /sb-desc-empty/);
  assert.match(hbs, /data-action="sb-desc-save"/); assert.match(hbs, /data-action="sb-desc-cancel"/);
});

test("Notes and GM secrets stay editable in Edit, with monster description single-owned by Ecology", () => {
  assert.doesNotMatch(hbs, /editor descriptionHTML target="system\.sb\.description"/, "no duplicate description editor in Notes");
  assert.match(hbs, /editor notesHTML target="system\.sb\.notes" button=editMode owner=owner editable=editMode/);
  assert.match(hbs, /\{\{#if isGM\}\}<h3>GM secrets<\/h3>/);
});

test("inline editor uses <prose-mirror> (HTMLProseMirrorElement) without a form name, saves system.sb.description", () => {
  assert.match(sheet, /_sbMountDesc\(root\)/);
  assert.match(sheet, /HTMLProseMirrorElement/);
  assert.match(sheet, /PM\.create\(\{ value, toggled: false, documentUUID: this\.actor\.uuid \}\)/);
  assert.match(sheet, /"system\.sb\.description": v/);
  assert.match(sheet, /if \(!base\.editMode\) this\._sbDescEdit = false;/, "leaving Edit mode closes the editor");
  assert.match(sheet, /this\._sbDescDraft = pm\.value/, "draft survives a re-render");
});

test("Edit mode boxes the Lore/Person fields; placeholders hidden in Play mode", () => {
  assert.match(css, /\.sb-mode-edit \.sb-grid \.sb-in:not\(:disabled\) \{ background:#fffaf0cc; border:1px solid #b99a64/);
  assert.match(css, /\.sb-mode-play \.sb-in::placeholder \{ color:transparent; \}/);
  for (const n of ["monsterType", "intelligence", "perception", "disposition", "source"]) assert.match(hbs, new RegExp(`name="system\\.sb\\.${n}" value="\\{\\{sb\\.${n}\\}\\}"`), n);
});

test("every SW25.SB.Desc / SW25.SB.Ph key used by the template is in lang/en.json", () => {
  const keys = [...hbs.matchAll(/localize ["'](SW25\.SB\.(?:Desc|Ph)\.\w+)["']/g)].map((m) => m[1]);
  assert.ok(keys.length >= 10);
  for (const k of keys) assert.equal(typeof get(k), "string", k);
});
