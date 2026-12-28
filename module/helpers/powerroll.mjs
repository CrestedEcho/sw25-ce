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
 * Execute a custom roll and return the result.
 */
export async function powerRoll(formula, powertable) {
  // Never mutate the source item or turn missing row cells into explicit zeroes.
  powertable = [...powertable];
  const n = (v) => Number.isFinite(Number(v)) ? Number(v) : 0;
  const originalRow = powerRollRow(powertable, { journal: rpt });
  let powerResult = 0;
  let rollCount = 0;
  let fumble = 0;
  const power = originalRow.power;
  let cValue = effectiveCritValue(powertable[PT.CVALUE], !!n(powertable[PT.HALFPOW]));
  // Keep the original sentinel for existing legacy card controls, but expose the actual threshold.
  const critThreshold = cValue;
  if (cValue > 12) cValue = 100;

  const powMod = n(powertable[PT.POWMOD]);
  const halfPow = n(powertable[PT.HALFPOW]);
  const halfPowMod = n(powertable[PT.HALFPOWMOD]);
  const lethalTech = n(powertable[PT.LETHALTECH]);
  const criticalRay = powertable[PT.CRITICALRAY] || 0;
  const pharmTool = n(powertable[PT.PHARMTOOL]);
  const powup = n(powertable[PT.POWUP]);
  const fakeDiceResults = [];
  const eachPowerResult = [];
  const powerRolls = [];

  // A natural double one is determined before modifiers. Pharmacy equipment replaces one die,
  // rather than rolling that die; only the resulting actual dice count as the natural roll.
  for (;;) {
    const result = new Roll(formula);
    await result.evaluate();
    const diceResults = result.terms[0].results.map(d => Number(d.result));
    if (!rollCount && pharmTool) diceResults[0] = pharmTool;
    const natural = diceResults.reduce((a,b)=>a+b,0);
    fakeDiceResults.push(...diceResults);
    let total = natural;
    if (natural !== 2) {
      total += lethalTech;
      if (!rollCount && criticalRay) {
        total = /^f\d+$/.test(String(criticalRay)) ? Number(String(criticalRay).slice(1)) : total + n(criticalRay);
      }
      total = Math.max(3, Math.min(12, total));
    }
    const row = rollCount && powup ? powerRollRow(powertable, {journal:rpt,extraPower:powup*rollCount}) : originalRow;
    const ptv = natural === 2 ? 0 : row.row[total-3];
    if (natural !== 2 && row.sources[total-3] == null) globalThis.ui?.notifications?.warn(`SW2.5: no power table row for Power ${row.power}.`);
    if (!rollCount && natural === 2) fumble = 1;
    powerResult += ptv;
    eachPowerResult.push(ptv);
    powerRolls.push({dice:diceResults,natural,total,power:row.power,value:ptv,row:row.row,source:row.source});
    // A critical follow-up double one stops the chain, with previous damage retained and NO fumble XP.
    if (natural === 2 || total < cValue) break;
    rollCount++;
  }

  let diceNumber = (rollCount + 1) * 2;
  let fakeResult = new Roll(diceNumber + "d6");
  await fakeResult.evaluate();
  for (let i = 0; i < fakeDiceResults.length; i++) {
    fakeResult.terms[0].results[i].result = fakeDiceResults[i];
  }

  // Foundry caches total on evaluated Roll; keep it aligned with the actual displayed dice.
  if ("_total" in fakeResult) fakeResult._total = fakeDiceResults.reduce((a,b)=>a+b,0);
  let rawPowerResult = powerResult;
  powerResult += powMod;
  if (halfPow == 1) powerResult = Math.ceil(powerResult / 2) + halfPowMod;
  if (halfPow == 0) powerResult = Number(powerResult) + Number(halfPowMod);

  if (fumble == 1) powerResult = 0;

  return {
    powerResult,
    rollCount,
    fumble,
    fakeResult,
    eachPowerResult,
    rawPowerResult,
    power,
    cValue,
    critThreshold,
    fumbleXP: fumble ? 50 : 0,
    powerRolls,
    powMod,
    halfPow,
    halfPowMod,
    lethalTech,
    criticalRay,
    pharmTool,
    powup,
  };
}
