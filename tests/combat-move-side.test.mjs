// batch-38: move combatants between Party and Enemies (manual side stored on the combatant, cleared by "Back to token side").
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import * as S from "../module/rules/combat-sides.mjs";

const P = S.PARTY, E = S.ENEMY;
const src = (p) => fs.readFileSync(new URL("../" + p, import.meta.url), "utf8");
const turns = [
  { id: "a", side: P }, { id: "b", side: P }, { id: "c", side: P },
  { id: "x", side: E }, { id: "y", side: E },
];

test("moveToSide: PC to Enemies in front of a target sets the manual side", () => {
  const r = S.moveToSide(turns, "a", { side: E, before: "y", natural: P });
  assert.equal(r.flag, E);
  assert.deepEqual(r.orders.map((o) => o.id), ["x", "a", "y"]);
  assert.deepEqual(r.orders.map((o) => o.order), [10, 20, 30]);
});

test("moveToSide: no target -> end of the side; unknown target -> end", () => {
  assert.deepEqual(S.moveToSide(turns, "b", { side: E, natural: P }).orders.map((o) => o.id), ["x", "y", "b"]);
  assert.deepEqual(S.moveToSide(turns, "b", { side: E, before: "zz", natural: P }).orders.map((o) => o.id), ["x", "y", "b"]);
});

test("moveToSide: moving back to the token's own side clears the manual side", () => {
  const moved = turns.map((t) => (t.id === "a" ? { ...t, side: E } : t));
  const r = S.moveToSide(moved, "a", { side: P, before: "b", natural: P });
  assert.equal(r.flag, null);
  assert.deepEqual(r.orders.map((o) => o.id), ["a", "b", "c"]);
});

test("moveToSide: a neutral/hostile token moved to the Party (ally fight) sticks as Party", () => {
  assert.equal(S.moveToSide(turns, "x", { side: P, natural: E }).flag, P);
});

test("moveToSide: bad input does nothing", () => {
  assert.deepEqual(S.moveToSide(turns, "nope", { side: E }).orders, []);
  assert.deepEqual(S.moveToSide(turns, "a", { side: "middle" }).orders, []);
});

test("forcedSide only accepts the two sides", () => {
  assert.equal(S.forcedSide(P), P); assert.equal(S.forcedSide(E), E);
  assert.equal(S.forcedSide(null), null); assert.equal(S.forcedSide("x"), null);
});

test("a hand-set side drives the turn order", () => {
  const order = S.sortBySide([{ id: "pc", side: E, name: "PC" }, { id: "g", side: E, name: "Goblin" }, { id: "i", side: P, name: "Ilse" }], P);
  assert.deepEqual(order.map((e) => e.id), ["i", "g", "pc"]);
});

test("tracker wiring: side requests through the active GM, PCs on Enemies roll their own, menu + lang", () => {
  const t = src("module/rules/combat-tracker.mjs");
  assert.match(t, /op: "side"/);
  assert.match(t, /\["act", "move", "side"\]\.includes\(req\.op\)/, "players' side moves go through the active GM");
  assert.match(t, /testUserPermission\(user, "OWNER"\)/, "owner check kept");
  assert.match(t, /ownRollPC\(c\)/);
  assert.match(t, /Hooks\.on\("getCombatantContextOptions"/);
  assert.doesNotMatch(t, /You can only reorder inside a side/);
  const en = JSON.parse(src("lang/en.json")).SW25.V2.SideCombat;
  for (const k of ["MoveTo", "Moved", "MovedTip", "DropHere", "MoveParty", "MoveEnemies", "BackToToken"]) assert.ok(en[k], k);
  assert.match(src("css/sw25.css"), /\.sw25-ct-dropzone/);
});
