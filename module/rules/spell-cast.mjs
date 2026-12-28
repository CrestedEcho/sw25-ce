/* sw25-ce spell casting options. PURE (no Foundry globals).
 * spell.mpSurcharge.outOfInfluence: +MP per cast outside the god's area of influence, by god rank
 *   (checkbox per cast in the MP cost dialog).
 * spell.extraTargets / spell.mpMultiplier (Metamagic/Targets): spells with Target 1 Character /
 *   1 Entire Character / 1 Character X / 1 Object / 1 Spell may take N targets for MP x N.
 * Total = base x targets + surcharge   (surcharge is per cast, not per target).
 */
export const GOD_RANKS = ["ancient", "major", "minor"];

/** Surcharge maps from active rules: [{ source, map:{ancient,major,minor}, choices }]. */
export function surchargeRules(active = []) {
  return active.filter((r) => r.kind === "spell" && r.target === "spell.mpSurcharge")
    .map((r) => ({ source: r.source?.name, map: typeof r.rawValue === "object" && r.rawValue ? r.rawValue : null, value: r.value, choices: r.source?.choices ?? {} }));
}
/** MP surcharge for one rule given the deity rank (a fixed numeric value wins). */
export function influenceSurcharge(rule, rank) {
  if (!rule) return 0;
  if (Number.isFinite(Number(rule.value)) && rule.value !== null && typeof rule.value !== "object") return Number(rule.value);
  const n = Number(rule.map?.[String(rank ?? "").toLowerCase()]);
  return Number.isFinite(n) ? n : 0;
}
/** Unverified gods require an explicit rank or non-negative integer
 * surcharge. A typed 0 is intentional; empty/invalid input is not zero.
 * Manual numeric values override the optional rank for unverified gods only.
 */
export function resolveInfluenceSurcharge(rule,{outside=false,rank=null,manual=null}={}) {
  const resolvedRank=rule?.rank||rank||null;
  if(!rule||!outside)return {mp:0,valid:true,rank:resolvedRank,manual:false};
  if(!rule.rank&&manual!=null&&String(manual).trim()!==""){
    const n=Number(manual);
    return {mp:Number.isSafeInteger(n)&&n>=0?n:0,valid:Number.isSafeInteger(n)&&n>=0,rank:null,manual:true};
  }
  const valid=GOD_RANKS.includes(resolvedRank);
  return {mp:valid?influenceSurcharge(rule,resolvedRank):0,valid,rank:resolvedRank,manual:false};
}
export function spellCostTotal({ base = 0, targets = 1, surcharge = 0 } = {}) {
  const b = Math.max(0, Number(base) || 0);
  const t = Math.max(1, Math.floor(Number(targets) || 1));
  return b * t + Math.max(0, Number(surcharge) || 0);
}
export function costLabel({ base = 0, targets = 1, surcharge = 0 } = {}) {
  const t = Math.max(1, Math.floor(Number(targets) || 1));
  const parts = [`${base}${t > 1 ? ` x${t}` : ""}`];
  if (surcharge) parts.push(`+${surcharge} outside influence`);
  return `${parts.join(" ")} = ${spellCostTotal({ base, targets, surcharge })}`;
}

/** Target text eligible for Metamagic/Targets (Caster / Touch / areas are not). */
export function singleTarget(target) {
  return /^\s*1\s+(entire\s+)?(character|object|spell)(\s+x)?\s*$/i.test(String(target ?? ""));
}
/** Extra-target rule applying to this spell: { source, multiplier:boolean } or null. */
export function targetsRule(active = [], spell = {}) {
  const ex = active.find((r) => r.kind === "spell" && r.target === "spell.extraTargets" && r.value !== false);
  if (!ex) return null;
  const preds = [].concat(ex.predicate ?? []).map(String);
  if (preds.includes("spell.target:single") && !singleTarget(spell.target)) return null;
  const mult = active.some((r) => r.kind === "spell" && r.target === "spell.mpMultiplier");
  return { source: ex.source?.name, multiplier: mult };
}
