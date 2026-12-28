/**
 * sw25-ce per-weapon attack numbers (PURE, unit-tested). Used by the character sheet's Weapons list
 * cards and by the item-id attack / damage cards.
 *
 * Battle data: { acc, power, crit, bonus, formula, pt, accParts, dmgParts }
 *   acc   = Accuracy modifier (the check is 2d6 + acc)
 *   power / crit / bonus = Power table rate, crit threshold, flat bonus damage
 *   pt    = power table array for powerRoll (bonus lives in pt[POWMOD] + pt[HALFPOWMOD])
 */
import { formatDamage } from "./damage-display.mjs";
import { powerRollRow } from "./power-lookup.mjs";
import { explainedRollParts } from "./roll-sources.mjs";
import { effectiveCritValue } from "./crit-value.mjs";
import { stanceView } from "./weapon-grip.mjs";

export const PTI = { POWER: 0, CVALUE: 1, POWMOD: 13, HALFPOW: 14, HALFPOWMOD: 15, LETHALTECH: 16, CRITICALRAY: 17 };
const n = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);
const blankCrit = (c) => c == null || c === "" || !Number.isFinite(Number(c));

/** Copy of a weapon's power table, padded to 21 entries. */
function tableOf(wsys) {
  const pt = Array.isArray(wsys?.powertable) ? [...wsys.powertable] : [];
  while (pt.length < 21) pt.push(0);
  if (pt[PTI.POWER] == null || pt[PTI.POWER] === "") pt[PTI.POWER] = wsys?.power ?? 0;
  return pt;
}

/** Guns and explicitly magic-only weapon effects use magic damage, not physical Critical Ray. */
export function weaponDamageKind(wsys={}) {
  if(String(wsys.category??"").toLowerCase()==="gun"||(wsys.applypower==="custom"&&wsys.pwmdbt&&!wsys.pwpdbt))return "magic";
  if(wsys.applypower==="custom"&&wsys.pwcdbt&&!wsys.pwpdbt&&!wsys.pwmdbt)return "fixed";
  return "physical";
}
/**
 * Character weapon: same numbers the Accuracy / Damage tiles use for the selected weapon,
 * for ANY weapon. extras = { acc, dmg } from class/feat rules (weapon.accuracy / weapon.extraDamage),
 * accDelta = actor-wide Accuracy rule adjustments.
 */
export function modifierSteps(steps=[]) {
  return steps.flatMap((r,i)=> i>0 && n(r.value)!==n(steps[i-1].value) ? [{label:r.source ? `${r.source} (${r.label})`:r.label,value:n(r.value)-n(steps[i-1].value)}]:[]);
}
export function pcWeaponBattle(wsys = {}, sd = {}, { extraAcc = 0, extraDmg = 0, extraPowerRoll = 0, accDelta = 0, accParts = null, dmgParts = null, powerRollParts = null, effects = {}, why = {} } = {}) {
  const pt = tableOf(wsys);
  pt[PTI.POWMOD] = n(pt[PTI.POWMOD]) + n(extraDmg);
  pt[PTI.LETHALTECH] = n(pt[PTI.LETHALTECH]) + n(sd.lt) + n(sd.attributes?.ltmod) + n(extraPowerRoll);
  const kind=weaponDamageKind(wsys);
  if(kind==="physical"&&!/^f\d+$/.test(String(pt[PTI.CRITICALRAY])))
    pt[PTI.CRITICALRAY] = n(pt[PTI.CRITICALRAY]) + n(sd.cr) + n(sd.attributes?.crmod);
  else if(kind!=="physical")pt[PTI.CRITICALRAY]=0;
  const crit = effectiveCritValue(blankCrit(wsys.totalcvalue) ? (blankCrit(pt[PTI.CVALUE]) ? wsys.cvalue : pt[PTI.CVALUE]) : wsys.totalcvalue, !!n(pt[PTI.HALFPOW]));
  // The card's displayed threshold and actual roll array must never disagree.
  pt[PTI.CVALUE] = crit;
  const rules = n(extraAcc) + n(accDelta);
  const manual = (k,label)=>({label:why[k]?`${label}: ${why[k]}`:label,value:n(sd.attributes?.[k])});
  const sourceParts = (parts, labels)=>parts.flatMap(p=>labels[p.label] ? explainedRollParts(p.value,p.label,effects[labels[p.label]]) : [p]);
  const allEffects={parts:[...(effects["system.effect.allsc"]?.parts??[]),...(effects["system.effect.allac"]?.parts??[])],unknown:!!(effects["system.effect.allsc"]?.unknown||effects["system.effect.allac"]?.unknown)};
  const accBase=sourceParts((wsys._accParts??[]).flatMap(p=>p.label==="Effects on all checks"?explainedRollParts(p.value,p.label,allEffects):[p]),{"Accuracy effects":"system.attributes.efhitmod"});
  const dmgBase=sourceParts((wsys._dmgParts??[]).filter(p=>p.label!=="Half-power bonus"),{"Damage effects":"system.attributes.efdmod"});
  const critBase = n(wsys.cvalue) || 10;
  const critParts = [{label:"Weapon critical threshold",value:critBase}, ...explainedRollParts(sd.effect?.efcvalue,"Critical threshold effects",effects["system.effect.efcvalue"]),...(sd.classRules?.classes??[]).filter(e=>!e.attackOnly||e.name===wsys.checkskill).filter(e=>n(e.critMod)).map(e=>({label:e.name,value:n(e.critMod)}))];
  const critRest=crit-critParts.reduce((a,p)=>a+n(p.value),0);
  if(critRest)critParts.push({label:"Threshold bounds or other modifiers",value:critRest});
  const lethalParts=[{label:"Weapon dice modifier",value:n(wsys.powertable?.[PTI.LETHALTECH])},...explainedRollParts(sd.lt,"Lethal Technique",effects["system.lt"]),manual("ltmod","Manual dice modifier"),...(powerRollParts??(extraPowerRoll?[{label:"Declared feat dice modifier",value:n(extraPowerRoll)}]:[]))].filter(p=>p.value);
  const rayParts=[{label:"Weapon Critical Ray",value:n(wsys.powertable?.[PTI.CRITICALRAY])},...explainedRollParts(sd.cr,"Critical Ray",effects["system.cr"]),manual("crmod","Manual first-roll modifier")].filter(p=>p.value);
  return {
    acc: n(wsys.checkbase) + rules,
    power: powerRollRow(pt).power, crit,
    bonus: n(pt[PTI.POWMOD]) + n(pt[PTI.HALFPOWMOD]),
    formula: wsys.powerformula || "2d6", pt,
    accParts: [...accBase, ...(accParts??[{label:"Class / feat rules",value:rules}])],
    dmgParts: [...dmgBase, ...(dmgParts??[{label:"Class / feat rules",value:n(extraDmg)}])],
    kind, critParts, powerRollParts:lethalParts, criticalRayParts:kind==="physical"?rayParts:[],

  };
}

/** Card row for the character Weapons list. */
export function weaponCardRow(item, b, extra = {}) {
  const s = item.system ?? {};
  return {
    id: item.id ?? item._id, name: item.name, img: item.img && !/mystery-man|item-bag/.test(item.img) ? item.img : "systems/sw25-ce/assets/icons/weapon.svg",
    sub: [s.showskill || s.checkskill, s.category, s.usage, s.range ? `Range ${s.range}` : ""].filter(Boolean).join(" · "),
    equipped: !!s.equip, cls: s.showskill || s.checkskill || "—",
    acc: b?.acc == null ? "—" : String(b.acc),
    dmg: formatDamage(b?.power, b?.crit, n(b?.bonus)), power: b?.power ?? "—", crit: b?.crit ?? "—", bonus: n(b?.bonus),
    powerPt: b?.pt ?? [], range: s.range || "", stance: stanceView(s, extra.gripLabel), ...extra,
  };
}
