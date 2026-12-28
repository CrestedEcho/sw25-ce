/** Writer spell `school` -> legacy spell item `system.type` (the sheet's Magic-tab bucket). Class names and
 * school names both work, so "Deep Magic"/"wizard" and "Arcane"/"bibliomancer" land in the right section. */
export const SPELL_TYPES = Object.freeze(["sorcerer", "conjurer", "wizard", "priest", "magitech", "fairy", "druid", "daemon", "abyssal", "bibliomancer"]);
export const SCHOOL_TO_TYPE = Object.freeze({
  truespeech: "sorcerer", sorcery: "sorcerer", spiritualism: "conjurer", conjury: "conjurer", divine: "priest", magitech: "magitech",
  fairy: "fairy", nature: "druid", summoning: "daemon", abyssal: "abyssal", abyss: "abyssal", demon: "abyssal", arcane: "bibliomancer",
  "deep-magic": "wizard", deepmagic: "wizard", wizardry: "wizard",
  sorcerer: "sorcerer", conjurer: "conjurer", wizard: "wizard", priest: "priest", "fairy-tamer": "fairy", fairytamer: "fairy",
  druid: "druid", daemon: "daemon", daemonologist: "daemon", abyssal: "abyssal", bibliomancer: "bibliomancer", bibliomancy: "bibliomancer",
});
const norm = (s) => String(s ?? "").trim().toLowerCase().replace(/[\s_]+/g, "-");
/** Bucket name for a school/type string ("" when unknown). */
export const schoolType = (s) => SCHOOL_TO_TYPE[norm(s)] ?? "";
/** Bucket for a spell item: explicit system.type wins (aliases allowed), else derived from the Writer school in flags.
 * Unknown values are returned as-is so the sheet's catch-all "Other spells" section can show them. */
export function spellTypeOf(item) {
  const t = item?.system?.type;
  if (t && !["-","—"].includes(String(t).trim())) return schoolType(t) || String(t);
  const school = item?.system?.school || item?.flags?.["sw25-ce"]?.data?.school || item?.flags?.["sw25-ce"]?.school || "";
  return schoolType(school);
}
/** True when a spell has no known Magic-tab section (shown under "Other spells"). */
export const isOtherSpell = (item) => !SPELL_TYPES.includes(spellTypeOf(item));

const TYPE_TO_SCHOOL = Object.freeze({
  sorcerer:"truespeech", conjurer:"spiritualism", wizard:"wizardry", priest:"divine", magitech:"magitech",
  fairy:"fairy", druid:"nature", daemon:"summoning", abyssal:"abyssal", bibliomancer:"arcane",
});
const canonicalKey = v => {
  const k=norm(v);
  return TYPE_TO_SCHOOL[schoolType(k)] ?? (k === "wizardry" ? k : "");
};
/** Canonical magic-profile school shared by pack and owned spell lists.
 * Match the native Magic tab's explicit type first. Missing/blank legacy
 * buckets can use a school field or Writer metadata; explicit unknown values
 * stay unknown rather than silently acquiring an unrelated catalog school. */
export function canonicalSpellSchool(item) {
  const s=item?.system??{}, f=item?.flags?.["sw25-ce"]??{};
  const native=norm(s.type);
  if(native && native!=="-" && native!=="—") return canonicalKey(native)||native;
  for(const candidate of [s.school,f.data?.school,f.school]) {
    const k=norm(candidate);
    if(k&&k!=="-"&&k!=="—") return canonicalKey(k)||k;
  }
  return "";
}
/** Native levels are editable rules data, including a deliberate homebrew 1.
 * Writer metadata is a fallback only when native data is genuinely absent.
 * The testing release repairs known catalog placeholders at build time. */
export function spellLevelOf(item, fallback=0) {
  const s=item?.system??{};
  for(const v of [s.level,item?.flags?.["sw25-ce"]?.data?.level]) {
    if(v!==""&&v!=null&&Number.isInteger(Number(v))&&Number(v)>=0) return Number(v);
  }
  return fallback;
}
