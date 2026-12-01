/* sw25-ce side-based combat helpers. PURE (no Foundry globals), unit-tested in tests/combat-sides.test.mjs.
 * Combat runs on Foundry's own turn order (combat.turn / combat.round stay authoritative); these helpers only
 * decide the ORDER of that list (by side, initiative winner on top), which combatants are done this round,
 * who acts next, and who won initiative.
 */
export const PARTY = "party";
export const ENEMY = "enemy";
export const MODES = ["simplified", "standard", "advanced"];
/** Foundry token dispositions (CONST.TOKEN_DISPOSITIONS): SECRET -2, HOSTILE -1, NEUTRAL 0, FRIENDLY 1. */
export const FRIENDLY = 1;

/** Party = owned by a player or a friendly token; everyone else (hostile, neutral, secret) is an Enemy. */
export function sideOf({ playerOwned = false, disposition = null } = {}) {
  return playerOwned || Number(disposition) === FRIENDLY ? PARTY : ENEMY;
}
export const otherSide = (s) => (s === PARTY ? ENEMY : PARTY);
export const normMode = (m) => (MODES.includes(String(m)) ? String(m) : "simplified");

/**
 * Turn order. entries: [{ id, side, order?, name? }]. The side that acts first goes on top; inside a side,
 * the manual order (drag) wins, then name, then id (stable, deterministic on every client).
 */
export function sortBySide(entries, first = PARTY) {
  const top = first === ENEMY ? ENEMY : PARTY;
  const rank = (e) => (e.side === top ? 0 : 1);
  const ord = (e) => (Number.isFinite(Number(e.order)) && e.order !== null && e.order !== "" ? Number(e.order) : Infinity);
  return [...entries].sort((a, b) => rank(a) - rank(b) || ord(a) - ord(b)
    || String(a.name ?? "").localeCompare(String(b.name ?? "")) || String(a.id).localeCompare(String(b.id)));
}

/** Done this round = combatant flag doneRound equals the current round. */
export const isDone = (doneRound, round) => Number(round) > 0 && Number(doneRound) === Number(round);

/**
 * Index of the next combatant to act, or -1 when everyone has acted (the round ends).
 * turns: [{ id, side, done, defeated? }] in tracker order; current: the current index.
 * The current combatant counts as done (it is ending its turn). Finish the acting side first
 * (forward, then any skipped member), then the other side from its top.
 */
export function nextTurnIndex(turns, current, { skipDefeated = false } = {}) {
  const cur = turns[current];
  const open = (t, i) => i !== current && !t.done && !(skipDefeated && t.defeated);
  const pick = (pred) => turns.findIndex((t, i) => open(t, i) && pred(t, i));
  if (!cur) { const i = pick(() => true); return i; }
  let i = pick((t, j) => t.side === cur.side && j > current);
  if (i < 0) i = pick((t) => t.side === cur.side);
  if (i < 0) i = pick((t) => t.side !== cur.side);
  return i;
}

/** Which side is acting now (side of the current combatant), or null before the combat starts. */
export function actingSide(turns, current, round) {
  if (!(Number(round) > 0)) return null;
  return turns[current]?.side ?? null;
}

/** Header badges: { party: { total, done, acting }, enemy: {...} }. */
export function groupStatus(turns, current, round) {
  const acting = actingSide(turns, current, round);
  const out = {};
  for (const s of [PARTY, ENEMY]) {
    const list = turns.filter((t) => t.side === s);
    out[s] = { total: list.length, done: list.filter((t) => t.done).length, acting: acting === s };
  }
  return out;
}

/** Can this combatant take the turn now (click "act now")? Same side as the acting one and not done yet. */
export function canTakeTurn(turns, current, id, round) {
  const t = turns.find((x) => x.id === id);
  if (!t || t.done || !(Number(round) > 0)) return false;
  const acting = actingSide(turns, current, round);
  return !acting || t.side === acting;
}

/** New manual order values for one side after dragging `dragId` in front of `targetId` (or to the end when null). */
export function reorderSide(turns, dragId, targetId) {
  const drag = turns.find((t) => t.id === dragId);
  if (!drag) return [];
  if (targetId) { const tgt = turns.find((t) => t.id === targetId); if (!tgt || tgt.side !== drag.side) return []; }
  const ids = turns.filter((t) => t.side === drag.side && t.id !== dragId).map((t) => t.id);
  const at = targetId ? ids.indexOf(targetId) : ids.length;
  ids.splice(at < 0 ? ids.length : at, 0, dragId);
  return ids.map((id, i) => ({ id, order: (i + 1) * 10 }));
}

/**
 * batch-38: move a combatant to a side (it may already be on it), placed in front of `before` (an id on that side) or
 * at the end when `before` is null / not on that side. `natural` is the side its token disposition gives.
 * Returns { flag, orders }: flag = side to store on the combatant (null = follow the token again, when the target IS
 * the natural side), orders = new manual order values for the whole target side (drag included).
 */
export function moveToSide(turns, dragId, { side, before = null, natural = null } = {}) {
  const drag = turns.find((t) => t.id === dragId);
  if (!drag || (side !== PARTY && side !== ENEMY)) return { flag: undefined, orders: [] };
  const ids = turns.filter((t) => t.side === side && t.id !== dragId).map((t) => t.id);
  const at = before ? ids.indexOf(before) : -1;
  ids.splice(at < 0 ? ids.length : at, 0, dragId);
  return { flag: side === natural ? null : side, orders: ids.map((id, i) => ({ id, order: (i + 1) * 10 })) };
}

/** Side forced by hand (combatant flag) or null when the combatant follows its token. */
export const forcedSide = (flag) => (flag === PARTY || flag === ENEMY ? flag : null);

/** A natural 2d6 result: double 1 = automatic failure; double 6 is just 12 (no automatic success for initiative). */
export function initiativeOutcome(total, dice = null) {
  const d = Array.isArray(dice) ? dice.map(Number) : [];
  const fumble = d.length === 2 && d[0] === 1 && d[1] === 1;
  return { total: Number(total) || 0, fumble };
}

/**
 * Who acts first. pcs: [{ name, total, dice? }] (initiative rolls of eligible PCs); monsterValue: the highest
 * Initiative among the enemies (null when there are no enemies). Any PC result >= the monster value (that is not
 * a double 1) means the Party goes first. No PC roll at all: the enemies go first.
 */
export function decideInitiative({ pcs = [], monsterValue = null } = {}) {
  const rolls = pcs.map((p) => ({ name: p.name ?? "", ...initiativeOutcome(p.total, p.dice) }));
  const ok = rolls.filter((r) => !r.fumble);
  const best = ok.length ? ok.reduce((a, b) => (b.total > a.total ? b : a)) : (rolls[0] ?? null);
  if (monsterValue === null || monsterValue === undefined || monsterValue === "") return { first: PARTY, best, monsterValue: null, reason: "noEnemies" };
  const mv = Number(monsterValue) || 0;
  if (!rolls.length) return { first: ENEMY, best: null, monsterValue: mv, reason: "noRoll" };
  const win = ok.some((r) => r.total >= mv);
  return { first: win ? PARTY : ENEMY, best, monsterValue: mv, reason: win ? "success" : (ok.length ? "fail" : "fumble") };
}

/** Highest Initiative among enemies; null when none of them has a value. */
export function monsterInitiative(values) {
  const v = values.map((x) => (x === null || x === undefined || x === "" ? NaN : Number(x))).filter(Number.isFinite);
  return v.length ? Math.max(...v) : null;
}

/** Placement note: the side that did not win must put at least half its numbers (rounded up, min 1) on the Frontline. */
export function frontlineMinimum(count) {
  const n = Math.max(0, Math.floor(Number(count) || 0));
  return n ? Math.max(1, Math.ceil(n / 2)) : 0;
}
