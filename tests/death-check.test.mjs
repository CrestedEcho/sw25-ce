import test from "node:test";
import assert from "node:assert/strict";
import { deathCheckState, evaluateDeathCheck, fortitudeBonus } from "../module/rules/death-check.mjs";

const makePC = (hp, { toFellow = false, fortItem = 5 } = {}) => ({
  type: "character",
  system: {
    toFellow,
    hp: { value: hp, max: 18 },
    attributes: { advlevel: { value: 3 } },
    abilities: { vit: { value: 12, advbase: 2 } },
    effect: { vitres: 0 },
  },
  items: fortItem != null ? [{ type: "check", name: "Fortitude", system: { checkbase: fortItem } }] : [],
});

test("deathCheckState hides button when HP > 0 or Fellow, shows with TN = |HP| when HP <= 0", () => {
  assert.equal(deathCheckState(makePC(10)).show, false);
  assert.equal(deathCheckState(makePC(1)).show, false);
  assert.equal(deathCheckState(makePC(-5, { toFellow: true })).show, false);
  assert.equal(deathCheckState({ type: "monster", system: { hp: { value: -5 } } }).show, false);

  const atZero = deathCheckState(makePC(0));
  assert.deepEqual(atZero, { show: true, tn: 0, fortitude: 5 });

  const downed = deathCheckState(makePC(-13));
  assert.deepEqual(downed, { show: true, tn: 13, fortitude: 5 });
});

test("fortitudeBonus falls back to advlevel + vit mod + effect when no ResVit item exists", () => {
  assert.equal(fortitudeBonus(makePC(-4, { fortItem: null })), 5);
});

test("evaluateDeathCheck handles normal pass/fail, double-1 auto-fail, and double-6 auto-success", () => {
  assert.equal(evaluateDeathCheck([4, 4], 5, 13).outcome, "success"); // 8+5=13 >= 13
  assert.equal(evaluateDeathCheck([4, 3], 5, 13).outcome, "fail");    // 7+5=12 < 13
  assert.equal(evaluateDeathCheck([1, 1], 20, 0).outcome, "auto-fail");
  assert.equal(evaluateDeathCheck([6, 6], 0, 30).outcome, "auto-success");
});
