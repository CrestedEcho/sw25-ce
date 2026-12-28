// Power Roll

import { rpt } from "../sw25.mjs";
import { powerRollRow } from "../rules/power-lookup.mjs";
import { effectiveCritValue } from "../rules/crit-value.mjs";

/**
 * Powertable index
 */
export const PT = {
  POWER: 0,
  CVALUE: 1,
  TABLE_2: 2,
  TABLE_3: 3,
  TABLE_4: 4,
  TABLE_5: 5,
  TABLE_6: 6,
  TABLE_7: 7,
  TABLE_8: 8,
  TABLE_9: 9,
  TABLE_10: 10,
  TABLE_11: 11,
  TABLE_12: 12,
  POWMOD: 13,
  HALFPOW: 14,
  HALFPOWMOD: 15,
  LETHALTECH: 16,
  CRITICALRAY: 17,
  PHARMTOOL: 18,
  POWUP: 19,
  POWTABLEMOD: 20,
};

/**
 * A serializable Power roll plan. The Power table, modifiers and crit threshold are captured at
 * declaration/first damage roll; changes to the actor or journal cannot change a chain in flight.
 * Only the actual dice of the currently requested step are evaluated.
 */
const n = (v) => Number.isFinite(Number(v)) ? Number(v) : 0;
export function createPowerChain(formula, powertable, journal = rpt, sources = {}) {
  const pt = [...powertable];
  const table = powerRollRow(pt, { journal });
  const rows = { [table.power]: table };
  const powup = n(pt[PT.POWUP]);
  // Snapshot the possible changed Power rows too. No random rolls here.
  if (powup) for (let power=0;power<=100;power++) {
    if(rows[power])continue;
    const row=powerRollRow(pt,{journal,extraPower:power-n(pt[PT.POWER])-n(pt[PT.POWTABLEMOD])});
    rows[power]=row;
  }
  return {
    version: 1, formula: String(formula || "2d6"), pt, rows, power: table.power,
    critThreshold: effectiveCritValue(pt[PT.CVALUE], !!n(pt[PT.HALFPOW])),
    pending: true, rolls: [], sources,
  };
}

/** Pure deterministic single step. Never mutates chain or silently rolls extra dice. */
export function advancePowerChain(chain, rolledDice) {
  if (chain?.version !== 1 || !chain.pending) throw new Error("This Power roll has already finished.");
  const i = chain.rolls.length;
  const pt = chain.pt;
  const rolled = rolledDice.map(Number);
  if (rolled.length !== 2 || rolled.some((v) => !Number.isInteger(v) || v < 1 || v > 6)) throw new Error("Power rolls require two d6.");
  const dice = [...rolled];
  const modifiers = [];
  const pharmTool = n(pt[PT.PHARMTOOL]);
  if (!i && pharmTool) {
    dice[0] = pharmTool;
    modifiers.push({label: "Pharmacy tool (die replacement)", from: rolled[0], to: pharmTool});
  }
  const natural = dice.reduce((a,b)=>a+b,0);
  let total = natural;
  if (natural !== 2) {
    const lethalTech = n(pt[PT.LETHALTECH]);
    if (lethalTech && natural !== 12) {
      total += lethalTech;
      const parts=chain.sources?.powerRollParts??[];
      modifiers.push(...(parts.length&&parts.reduce((sum,p)=>sum+n(p.value),0)===lethalTech ? parts : [{label:"Lethal Technique / dice modifier",value:lethalTech}]));
    }
    const criticalRay = pt[PT.CRITICALRAY] || 0;
    if (!i && criticalRay) {
      if (/^f\d+$/.test(String(criticalRay))) {
        const to = Number(String(criticalRay).slice(1));
        modifiers.push({label: "Critical Ray (first roll, set total)", from: total, to});
        total = to;
      } else if (n(criticalRay)) {
        total += n(criticalRay);
        const parts=chain.sources?.criticalRayParts??[];
        modifiers.push(...(parts.length&&parts.reduce((sum,p)=>sum+n(p.value),0)===n(criticalRay) ? parts.map(p=>({...p,label:`${p.label} (first roll)`})) : [{label:"Critical Ray (first roll)",value:n(criticalRay)}]));
      }
    }
    const clamped = Math.max(3, Math.min(12, total));
    if (clamped !== total) modifiers.push({label:"Power table bounds", from:total, to:clamped});
    total = clamped;
  }
  const wanted = Math.max(0, Math.min(100, Math.floor(n(pt[PT.POWER]) + n(pt[PT.POWTABLEMOD]) + n(pt[PT.POWUP])*i)));
  const row = chain.rows[wanted];
  if (!row) throw new Error("Missing Power table snapshot.");
  const critical = natural !== 2 && chain.critThreshold <= 12 && total >= chain.critThreshold;
  const step = {
    dice, rolled, natural, total, power: row.power, value: natural === 2 ? 0 : row.row[total-3],
    row: row.row, source: row.source, selectedSource: natural === 2 ? "natural2" : row.sources[total-3],
    critical, modifiers,
    rateModifiers:[{label:"Power rating modifier",value:n(pt[PT.POWTABLEMOD])},{label:"Power increase after critical",value:n(pt[PT.POWUP])*i}].filter(p=>p.value),
  };
  return { ...chain, rolls: [...chain.rolls, step], pending: critical };
}

/** Same calculation as the legacy result, also exposes the initial strike for resisted spells.
 * Bonuses are calculated only once, after summing the table values (not once per critical).
 */
export function summarizePowerChain(chain) {
  const pt = chain.pt;
  const powerRolls = chain.rolls;
  const fumble = powerRolls[0]?.natural === 2 ? 1 : 0;
  const rawPowerResult = powerRolls.reduce((a, r)=>a+r.value,0);
  const powMod = n(pt[PT.POWMOD]), halfPow = n(pt[PT.HALFPOW]), halfPowMod = n(pt[PT.HALFPOWMOD]);
  const total = value => fumble ? 0 : (halfPow === 1 ? Math.ceil((value + powMod) / 2) : value + powMod) + halfPowMod;
  const firstPower = powerRolls[0]?.value ?? 0;
  return {
    powerResult: total(rawPowerResult), firstPower, firstTotal: total(firstPower),
    rollCount: powerRolls.filter(r=>r.critical).length, fumble, pending: chain.pending,
    eachPowerResult: powerRolls.map(r=>r.value), rawPowerResult,
    power: chain.power, cValue: chain.critThreshold > 12 ? 100 : chain.critThreshold,
    critThreshold: chain.critThreshold, fumbleXP: fumble ? 50 : 0, powerRolls,
    powMod, halfPow, halfPowMod, lethalTech:n(pt[PT.LETHALTECH]), criticalRay:pt[PT.CRITICALRAY] || 0,
    pharmTool:n(pt[PT.PHARMTOOL]), powup:n(pt[PT.POWUP]), powerModifier:n(pt[PT.POWTABLEMOD]),
  };
}

export async function continuePowerChain(chain) {
  if (!chain?.pending) throw new Error("This Power roll has already finished.");
  const roll = await new Roll(chain.formula).evaluate();
  const raw = roll.terms[0].results.map(d=>Number(d.result));
  const next = advancePowerChain(chain, raw);
  const step = next.rolls.at(-1);
  if (step.natural !== 2 && step.selectedSource == null) globalThis.ui?.notifications?.warn(`SW2.5: no power table row for Power ${step.power}.`);
  // Display the dice actually used, including an explicit pharmacy die substitution.
  if (step.dice[0] !== raw[0]) {
    roll.terms[0].results[0].result = step.dice[0];
    if ("_total" in roll) roll._total = step.natural;
  }
  return {chain:next, roll, result:summarizePowerChain(next)};
}
export async function startPowerChain(formula, pt, sources = {}) {
  return continuePowerChain(createPowerChain(formula, pt, rpt, sources));
}

/** Legacy API, maintained for existing macro/item/consumable routes and tests.
 * New interactive chat-card flows use startPowerChain/continuePowerChain, never this loop.
 */
export async function powerRoll(formula, pt) {
  let out = await startPowerChain(formula, pt);
  while (out.chain.pending) out = await continuePowerChain(out.chain);
  const all = out.chain.rolls.flatMap(r=>r.dice);
  const fakeResult = new Roll(all.length + "d6");
  await fakeResult.evaluate();
  for (let i = 0; i < all.length; i++) fakeResult.terms[0].results[i].result = all[i];
  if ("_total" in fakeResult) fakeResult._total = all.reduce((a,b)=>a+b,0);
  return { ...out.result, fakeResult };
}
