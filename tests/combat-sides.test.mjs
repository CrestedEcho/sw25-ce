import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import * as S from "../module/rules/combat-sides.mjs";

const P = S.PARTY, E = S.ENEMY;

test("sides: player-owned or friendly = Party; hostile, neutral and secret = Enemies", () => {
  assert.equal(S.sideOf({ playerOwned: true, disposition: -1 }), P);
  assert.equal(S.sideOf({ disposition: 1 }), P);
  assert.equal(S.sideOf({ disposition: -1 }), E);
  assert.equal(S.sideOf({ disposition: 0 }), E, "neutral joins the Enemies");
  assert.equal(S.sideOf({ disposition: -2 }), E);
  assert.equal(S.sideOf({}), E);
});

const roster = [
  { id: "g", side: E, name: "Goblin" }, { id: "a", side: P, name: "Aria" }, { id: "k", side: E, name: "Kobold" },
  { id: "d", side: P, name: "Dain" }, { id: "b", side: P, name: "Bram" },
];
test("sort: initiative winner on top, then manual order, then name", () => {
  assert.deepEqual(S.sortBySide(roster, P).map((e) => e.id), ["a", "b", "d", "g", "k"]);
  assert.deepEqual(S.sortBySide(roster, E).map((e) => e.id), ["g", "k", "a", "b", "d"]);
  const ordered = roster.map((e) => (e.id === "d" ? { ...e, order: 5 } : e.id === "a" ? { ...e, order: 20 } : e));
  assert.deepEqual(S.sortBySide(ordered, P).map((e) => e.id), ["d", "a", "b", "g", "k"], "manual order first, unordered after");
  assert.deepEqual(S.sortBySide(roster, "nonsense").map((e) => e.id)[0], "a", "unknown side falls back to Party on top");
});

const T = (ids, sides, done = []) => ids.map((id, i) => ({ id, side: sides[i], done: done.includes(id) }));
test("next turn: finish the acting side first (any order), then the other side, then the round ends", () => {
  const turns = T(["a", "c", "b", "d", "g", "h", "k"], [P, P, P, P, E, E, E]);
  assert.equal(S.nextTurnIndex(turns, 0), 1);
  // Bram (2) took the turn out of order; Aria and Cyra are done: Dain next, then nobody left in Party -> enemies
  const t2 = T(["a", "c", "b", "d", "g", "h", "k"], [P, P, P, P, E, E, E], ["a", "c"]);
  assert.equal(S.nextTurnIndex(t2, 2), 3);
  // Bram went first (nobody else done): after him go forward to Dain, then back to the skipped Aria before any enemy
  const t3 = T(["a", "c", "b", "d", "g", "h", "k"], [P, P, P, P, E, E, E], ["b", "d"]);
  assert.equal(S.nextTurnIndex(t3, 3), 0, "skipped party member acts before the enemies");
  const t4 = T(["a", "c", "b", "d", "g", "h", "k"], [P, P, P, P, E, E, E], ["a", "c", "b"]);
  assert.equal(S.nextTurnIndex(t4, 3), 4, "party done -> first enemy");
  const t5 = T(["a", "g", "h"], [P, E, E], ["a", "g"]);
  assert.equal(S.nextTurnIndex(t5, 2), -1, "everyone done -> round ends");
  const t6 = [{ id: "a", side: P, done: false }, { id: "b", side: P, done: false, defeated: true }, { id: "g", side: E, done: false }];
  assert.equal(S.nextTurnIndex(t6, 0, { skipDefeated: true }), 2);
  assert.equal(S.nextTurnIndex(t6, 0), 1);
});

test("group status, act-now and done flags", () => {
  const turns = T(["a", "c", "b", "d", "g", "h"], [P, P, P, P, E, E], ["a", "c"]);
  assert.deepEqual(S.groupStatus(turns, 2, 2), { party: { total: 4, done: 2, acting: true }, enemy: { total: 2, done: 0, acting: false } });
  assert.equal(S.groupStatus(turns, 0, 0).party.acting, false, "nobody acts before the combat starts");
  assert.equal(S.canTakeTurn(turns, 2, "d", 2), true);
  assert.equal(S.canTakeTurn(turns, 2, "a", 2), false, "already done");
  assert.equal(S.canTakeTurn(turns, 2, "g", 2), false, "other side is waiting");
  assert.equal(S.isDone(3, 3), true);
  assert.equal(S.isDone(2, 3), false, "last round's flag does not count");
  assert.equal(S.isDone(undefined, 1), false);
});

test("reorder inside a side only", () => {
  const turns = T(["a", "c", "b", "g", "h"], [P, P, P, E, E]);
  assert.deepEqual(S.reorderSide(turns, "b", "a"), [{ id: "b", order: 10 }, { id: "a", order: 20 }, { id: "c", order: 30 }]);
  assert.deepEqual(S.reorderSide(turns, "a", null).map((x) => x.id), ["c", "b", "a"]);
  assert.deepEqual(S.reorderSide(turns, "a", "g"), [], "cannot drop into the other side");
});

test("initiative: any PC >= monster value wins; double 6 is just 12; double 1 always fails", () => {
  assert.equal(S.decideInitiative({ pcs: [{ name: "Cyra", total: 13, dice: [4, 3] }], monsterValue: 11 }).first, P);
  assert.equal(S.decideInitiative({ pcs: [{ total: 11, dice: [3, 2] }], monsterValue: 11 }).first, P, "tie goes to the Party");
  assert.equal(S.decideInitiative({ pcs: [{ total: 10, dice: [3, 2] }, { total: 12, dice: [5, 2] }], monsterValue: 12 }).first, P, "any PC");
  const six = S.decideInitiative({ pcs: [{ total: 12, dice: [6, 6] }], monsterValue: 14 });
  assert.equal(six.first, E, "double 6 is not an automatic success");
  const one = S.decideInitiative({ pcs: [{ total: 15, dice: [1, 1] }], monsterValue: 10 });
  assert.equal(one.first, E, "double 1 fails even when the total is high");
  assert.equal(one.reason, "fumble");
  assert.equal(S.decideInitiative({ pcs: [], monsterValue: 10 }).first, E, "no eligible PC roll -> enemies");
  assert.equal(S.decideInitiative({ pcs: [], monsterValue: null }).first, P, "no enemies -> Party");
  const best = S.decideInitiative({ pcs: [{ name: "A", total: 9 }, { name: "C", total: 13 }], monsterValue: 11 }).best;
  assert.equal(best.name, "C");
  assert.equal(S.monsterInitiative([11, null, 14, "", 9]), 14);
  assert.equal(S.monsterInitiative([null, undefined]), null);
});

test("placement: at least half (rounded up, min 1) on the Frontline; modes", () => {
  assert.deepEqual([0, 1, 2, 3, 4, 5].map(S.frontlineMinimum), [0, 1, 1, 2, 2, 3]);
  assert.equal(S.normMode("advanced"), "advanced");
  assert.equal(S.normMode("zzz"), "simplified");
});

test("tracker wiring: render-hook decoration, core classes kept, strings localized", () => {
  const src = (p) => fs.readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
  const tracker = src("module/rules/combat-tracker.mjs");
  const combat = src("module/documents/combat.mjs");
  assert.match(tracker, /Hooks\.on\("renderCombatTracker"/, "decorates the core tracker, never replaces it");
  assert.doesNotMatch(src("module/sw25.mjs"), /CONFIG\.ui\.combat\s*=/, "core CombatTracker class stays");
  for (const m of ["setupTurns", "nextTurn", "startCombat"]) assert.match(combat, new RegExp(`super\\.${m}\\(`), `${m} builds on core`);
  const en = JSON.parse(src("lang/en.json")).SW25.V2.SideCombat;
  for (const k of [...tracker.matchAll(/loc\(`\$\{K\}([\w.]+)`/g)].map((m) => m[1])) {
    const v = k.split(".").reduce((o, x) => o?.[x], en);
    assert.equal(typeof v, "string", `missing en string SW25.V2.SideCombat.${k}`);
  }
});
