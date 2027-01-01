import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { POWER_TABLE } from "../module/data/power-table.mjs";
import { journalRowFilled, powerLookup } from "../module/rules/power-lookup.mjs";

test("shipped Reference Data is an empty, structurally valid override grid and cannot mask the bundled power table", () => {
  const data = JSON.parse(readFileSync(new URL("../pack-src/reference/Reference_Data_iEpar2cktdcvUZNu.json", import.meta.url), "utf8"));
  const page = data.pages.find(p => p.name === "Reference Power Table");
  assert.ok(page, "Reference Power Table page must exist");
  const cells = [...page.text.content.matchAll(/<div class="pt-item"[^>]*>\s*<p[^>]*>(.*?)<\/p>\s*<\/div>/gs)].map(m => m[1].trim());
  assert.equal(cells.length, 101 * 11, "all 101 rows require 11 cells");
  const journal = {};
  for (let power = 0; power <= 100; power++) {
    const row = cells.slice(power * 11, (power + 1) * 11);
    assert.equal(row[0], String(power));
    assert.deepEqual(row.slice(1), Array(10).fill(""), `Power ${power}: packaged override cells must be blank`);
    journal[power] = row.slice(1).map(v => v === "" ? null : Number(v));
    assert.equal(journalRowFilled(journal[power]), false);
    for (let total = 3; total <= 12; total++) {
      assert.deepEqual(powerLookup(power, total, { journal }), { source: "bundled", value: POWER_TABLE[power][total - 3] });
    }
  }
  assert.deepEqual(POWER_TABLE[10], [1, 1, 2, 3, 3, 4, 5, 5, 6, 7]);
  assert.deepEqual(powerLookup(10, 2, { journal }), { source: "natural2", value: 0 });
  // Intentionally filled world journals remain supported.
  journal[10] = Array(10).fill(42);
  assert.deepEqual(powerLookup(10, 7, { journal }), { source: "journal", value: 42 });
});
