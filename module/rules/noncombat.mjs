/** Feats flagged nonCombat. Pure.
 * The feat sheet's "Non-combat feat" checkbox writes flags.sw25-ce.data.nonCombat; when that flag is explicitly a boolean it wins
 * (so unticking really clears a compendium feat's system.nonCombat). Otherwise system.nonCombat, otherwise false. */
export function isNonCombatFeat(item) {
  const f = item?.flags?.["sw25-ce"]?.data?.nonCombat;
  if (typeof f === "boolean") return f;
  const s = item?.system?.nonCombat;
  if (s !== undefined && s !== null) return !!s;
  return !!f;
}
export const nonCombatFeats = (list = []) => list.filter(isNonCombatFeat);
