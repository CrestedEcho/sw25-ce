/* Shared effective critical threshold. Core I p.137: all modifiers applied first, floor 8; 13+ never crits. */
export function effectiveCritValue(value = 10, half = false) {
  const base = Number(value) || 10;
  return half ? Math.max(13, base) : Math.max(8, base);
}
export function weaponCritValue(cvalue, efcmod = 0, classMod = 0) {
  const base = Number(cvalue) || 10;
  return Math.max(8, base + (Number(efcmod) || 0) + (Number(classMod) || 0));
}

/** Scoped class/declared-feat modifiers on the attack class actually used by the weapon. */
export function weaponClassCritMod(rules, checkskill) {
  const name = String(checkskill ?? "");
  return (rules?.classes ?? []).reduce((sum, entry)=>sum + ((!entry.scope||entry.scope.includes(name.toLowerCase().replace(/\s+/g,"-")))&&(!entry.attackOnly || (name && name === entry.name)) ? Number(entry.critMod)||0 : 0),0);
}
