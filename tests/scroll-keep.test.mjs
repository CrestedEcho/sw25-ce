// Regression: editing any field re-rendered the character sheet and it jumped back to the top.
// The old save/restore looked for [data-scrollable] elements that no template had, and ran from
// an async render() override that did not wait for the V1 render to finish.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { SHEET_SCROLL_SELECTORS, captureScroll, restoreScroll, hasScroll } from "../module/sheets/scroll-keep.mjs";

const fakeRoot = (map) => ({ querySelectorAll: (sel) => map[sel] ?? [] });
const el = (top = 0, left = 0) => ({ scrollTop: top, scrollLeft: left });

test("selectors cover the real scroll containers of the sheet templates", () => {
  for (const sel of [".sw25v2-form", ".eqc-main", ".sw-equipcard", ".sheet-body"]) assert.ok(SHEET_SCROLL_SELECTORS.includes(sel), sel);
  const pc = readFileSync(new URL("../templates/actor/actor-character-sheet.hbs", import.meta.url), "utf8");
  const eqc = readFileSync(new URL("../templates/actor/parts/actor-equipcard.hbs", import.meta.url), "utf8");
  assert.match(pc, /class="[^"]*sw25v2-form/);
  assert.match(pc, /class="eqc-main"/);
  assert.match(eqc, /class="sw-equipcard"/);
});

test("capture then restore puts every region back on the new elements", () => {
  const before = fakeRoot({ ".eqc-main": [el(640)], ".sw-equipcard": [el(120)], ".sw25v2-form": [el(0)] });
  const snap = captureScroll(before, [".eqc-main", ".sw-equipcard", ".sw25v2-form"]);
  assert.ok(hasScroll(snap));
  const main = el(), card = el(), form = el();
  const after = fakeRoot({ ".eqc-main": [main], ".sw-equipcard": [card], ".sw25v2-form": [form] });
  assert.equal(restoreScroll(after, snap), 2);
  assert.equal(main.scrollTop, 640);
  assert.equal(card.scrollTop, 120);
  assert.equal(form.scrollTop, 0);
  assert.equal(restoreScroll(after, snap), 0, "second pass is a no-op");
});

test("no element or empty snapshot is safe", () => {
  assert.deepEqual(captureScroll(undefined), {});
  assert.equal(hasScroll(captureScroll(fakeRoot({}))), false);
  assert.equal(restoreScroll(undefined, { ".x": [{ top: 5 }] }), 0);
});

test("actor sheet wires the helpers into the V1 render and drops the dead data-scrollable code", () => {
  const src = readFileSync(new URL("../module/sheets/actor-sheet.mjs", import.meta.url), "utf8");
  assert.match(src, /scrollY: \[\.\.\.SHEET_SCROLL_SELECTORS\]/);
  assert.match(src, /captureScroll\(this\.element\?\.\[0\]\)[\s\S]{0,120}super\._render/);
  assert.doesNotMatch(src, /data-scrollable/);
  assert.doesNotMatch(src, /async render\(force/);
});
