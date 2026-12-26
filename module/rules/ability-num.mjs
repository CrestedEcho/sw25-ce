/**
 * sw25-ce: ability parts as numbers. New characters start with blank ("") race values (Technique/Body/Mind) and
 * A–F scores from template.json; adding those raw joined them as text ("" + 9 + 0 -> "90"), so class skill bases
 * came out in the hundreds or thousands until the sheet was saved. Blank, null or invalid counts as 0.
 */
export function abNum(v) {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
}

const RACE_KEY = { dex: "dex", agi: "dex", str: "str", vit: "str", int: "int", mnd: "int" };

/**
 * Effective total ability score for key ("dex".."mnd").
 * Once SW25Actor._prepareCharacterData has applied Active Effects and Rule Engine ability targets
 * (systemData._abilitiesPrepared === true), returns the finalized abilities[key].value; otherwise sums the raw parts.
 */
export function abilityTotal(actorData, key) {
  const ab = actorData?.abilities?.[key];
  if (!ab) return 0;
  if (actorData?._abilitiesPrepared && Number.isFinite(Number(ab.value))) {
    return Number(ab.value);
  }
  const raceKey = RACE_KEY[key] ?? key;
  return (
    abNum(actorData?.abilities?.[raceKey]?.racevalue) +
    abNum(ab.valuebase) +
    abNum(ab.valuegrowth) +
    abNum(ab.valuemodify) +
    abNum(ab.efvaluemodify)
  );
}

/** Effective ability modifier for key ("dex".."mnd"), with optional extra score (e.g. +2 for dedicated gear). */
export function abilityMod(actorData, key, extraScore = 0) {
  const ab = actorData?.abilities?.[key];
  if (!ab) return 0;
  return Math.floor((abilityTotal(actorData, key) + abNum(extraScore)) / 6) + abNum(ab.efmodify);
}
