/**
 * Pure helpers for the styled NPC / Monster stat-block sheet (no Foundry globals; unit-tested).
 * View model built from the derived sbView (prepareStatBlock) + raw system.sb (for edit values).
 */
const SYS = "sw25-ce";
export const ICON_ROOT = `systems/${SYS}/assets/icons`;
export const QUILL = `systems/${SYS}/assets/ui/override-quill.webp`;
import { parseMagicSkill } from "./sb-cast.mjs";
import { shardTip } from "./sb-shards.mjs";
import { resistLabel, resultLabel } from "./sb-skill.mjs";
import { fixedToDice, pairFixed, parseSbDamage, spellGmOnly, slugKey } from "./sb-play.mjs";
export const ARRAY_FIELDS = ["parts", "uniqueSkills", "loot", "classLevels", "relationships", "services"];

/** monsterType (book category, any case/spelling) -> `_type-<slug>` icon slug. */
const TYPE_SLUGS = { barbarous: "barbarous", animal: "animal", plant: "plant", undead: "undead", construct: "construct", golem: "golem",
  magitech: "magitech", mythicalbeast: "mythical", mythical: "mythical", daemon: "daemon", demon: "daemon", humanoid: "humanoid", fairy: "fairy", fae: "fairy" };
export function monsterTypeIcon(t) {
  const slug = TYPE_SLUGS[String(t ?? "").toLowerCase().replace(/[^a-z]/g, "")];
  return slug ? `${ICON_ROOT}/monsters/_type-${slug}.webp` : null;
}

/** Unique-skill tag glyphs (CR I p393); icon where the Artist set has one. Key "passive" kept for data; label is "Constant". */
export const SKILL_TAGS = {
  passive: { glyph: "◯", label: "Constant", tip: "Constant (always active)", icon: `${ICON_ROOT}/ui/tag-passive.webp` },
  major: { glyph: "►", label: "Major action", tip: "Major action", icon: `${ICON_ROOT}/ui/tag-major.webp` },
  minor: { glyph: "⏩", label: "Minor action", tip: "Minor action", icon: `${ICON_ROOT}/ui/tag-minor.webp` },
  prep: { glyph: "△", label: "Preparation", tip: "Preparation (before combat)", icon: `${ICON_ROOT}/ui/tag-prep.webp` },
  declared: { glyph: "🗨", label: "Declaration", tip: "Declaration (declared as part of the attack or action it modifies)", icon: `${ICON_ROOT}/ui/tag-declared.webp` },
};

const list = (v) => (Array.isArray(v) ? v.filter((x) => x !== "" && x != null).join(", ") : String(v ?? ""));
const dash = (v) => (v === null || v === undefined || v === "" ? "—" : v);

/** Keep identical capabilities accessible in calm and hostile play. */
export function sheetTabs(type, hostile) {
  const common = ["combat", "skills", "magic", "inventory", "effects"];
  if (type !== "npc") return [...common, "lore", "notes"];
  return hostile ? [...common, "person", "notes"] : ["person", ...common, "notes"];
}

/** Accent: NPC teal, monster + hostile NPC rust. */
export const accentFor = (type, hostile) => (type === "npc" && !hostile ? "teal" : "rust");

/** "Guard Captain, Harvesgard · Lv 6" / "Lv 1 · Barbarous". */
export function roleLine(type, sb) {
  if (type === "npc") return [[sb.title, sb.settlement || sb.faction].filter(Boolean).join(", "), `Lv ${sb.level ?? 1}`].filter(Boolean).join(" · ");
  return [`Lv ${sb.level ?? 1}`, sb.monsterType].filter(Boolean).join(" · ");
}

/** XP is informational only. A blank entry means no authored award; zero
 * is an intentional manual reward. Reject negative, fractional, or invalid
 * entries rather than coercing them to zero or replacing a saved reward.
 */
export function parseMonsterXpReward(input) {
  if (input == null || (typeof input === "string" && !input.trim())) return { valid: true, value: null };
  if (typeof input !== "number" && !(typeof input === "string" && /^\d+$/.test(input.trim()))) return { valid: false, value: null };
  const value = Number(input);
  return { valid: Number.isSafeInteger(value) && value >= 0, value: Number.isSafeInteger(value) && value >= 0 ? value : null };
}

/** Core I pp384,387: bonus XP PER PC = monster level × total sections × 10.
 * All sections count when the monster is defeated, including grouped counts,
 * not merely sections reduced to 0 HP. Sword Shards never increase XP (p385).
 * A legacy stat block lacking authored parts may retain its declared count.
 * This is a suggestion only; no reward or player data is ever written here.
 */
export function monsterXpReward(view = {}, raw = {}, legacy = {}) {
  // Prepared views historically supply Lv1 even for an untouched blank actor.
  // A level explicitly authored in the stat block or meaningful older monster
  // data is the basis for a suggestion, not that fallback alone.
  const explicit = raw.level != null && String(raw.level).trim() !== "" && Number.isSafeInteger(Number(raw.level)) && Number(raw.level) >= 0;
  const legacyKnown = Number.isSafeInteger(Number(legacy.monlevel)) && Number(legacy.monlevel) >= 1 &&
    (Number(legacy.monlevel) > 1 || [legacy.type, legacy.part, legacy.loot, legacy.overview, legacy.hpbase, legacy.popularity].some(Boolean));
  const level = (explicit || legacyKnown || Number(view.level) > 1) && Number.isSafeInteger(Number(view.level)) && Number(view.level) >= 0
    ? (explicit && Number(raw.level) === 0 ? 0 : Number(view.level)) : null;
  const parts = Array.isArray(view.parts) ? view.parts : Object.values(view.parts ?? {});
  const count = parts.length ? parts.reduce((n,p)=>n+Math.max(1,Math.trunc(Number(p.count)||1)),0) : raw.partCount ?? view.partCount;
  const sections = Math.max(1, Number.isFinite(Number(count)) ? Math.trunc(Number(count)) : 1);
  const candidate = level == null ? null : level * sections * 10;
  const suggested = Number.isSafeInteger(candidate) ? candidate : null;
  const stored = parseMonsterXpReward(raw.xpReward);
  const isManual = stored.valid && stored.value !== null;
  return { suggested, hasSuggestion: suggested != null, sections, level, isManual, hasValue: isManual || suggested != null, value: isManual ? stored.value : "", display: isManual ? stored.value : suggested };
}
/** Build the template context. view = system.sbView, raw = system.sb source. */
export function statBlockDeathCheck(view, index) {
  const p = view.parts?.[index];
  const fixed = pairFixed(view.fortitude);
  return view.useDeathCheck && p?.hp > 0 && p.hpValue != null && Number.isFinite(Number(p.hpValue)) && Number(p.hpValue) <= 0 && fixed != null
    ? { tn: Math.abs(Math.trunc(Number(p.hpValue))), fortitude: fixed - 7 } : null;
}

const tabLabels = {combat: "Actions", skills: "Skills & Checks", magic: "Magic", inventory: "Loot & Inventory", effects: "Effects", person: "Person", lore: "Ecology", notes: "Notes"};
export function buildStatBlockContext({ type, view = {}, raw = {}, legacy = {}, isGM = false, img = "", classNames = {}, skillGmMap = {} }) {
  const hostile = type === "npc" && !!view.hostile;
  const locked = new Set(view.locked ?? []);
  const rawParts = Array.isArray(raw.parts) ? raw.parts : Object.values(raw.parts ?? {});
  // Sword Shards (derived): boost = {add, tip} on numbers raised by shards (shown purple, sw25-shard-boost).
  const sh = view.shards ?? { n: 0, parts: [] };
  const boost = (b) => (b && sh.n ? { add: b.add, tip: shardTip(b.base, b.add, sh.n) } : null);
  const num = (path, value, base, bst = null) => ({ path, value: dash(value), edit: locked.has(path) ? value : (bst ? bst.base : (base ?? value ?? "")), locked: locked.has(path), boost: boost(bst) });
  const pair = (path, p, rawP, bst = null) => (p ? { value: num(`${path}.value`, p.value, rawP?.value ?? p.value, bst?.value), fixed: p.fixed, fixedLocked: locked.has(`${path}.fixed`), fixedBoost: boost(bst?.fixed) } : null);
  const parts = (view.parts ?? []).map((p, i) => ({
    i, name: p.name, count: p.count, isCore: p.isCore, damage: p.damage ?? "",
    accuracy: pair(`parts.${i}.accuracy`, p.accuracy, rawParts[i]?.accuracy),
    evasion: pair(`parts.${i}.evasion`, p.evasion, rawParts[i]?.evasion),
    defense: num(`parts.${i}.defense`, p.defense, rawParts[i]?.defense),
    hp: num(`parts.${i}.hp`, p.hp, rawParts[i]?.hp, sh.parts?.[i]?.hp), hpValue: p.hpValue,
    mp: num(`parts.${i}.mp`, p.mp, rawParts[i]?.mp, sh.parts?.[i]?.mp), mpValue: p.mpValue,
    dead: p.hp > 0 && Number(p.hpValue) <= 0,
  }));
  // Magic Unique skills live in the Magic section (system.sb.magic); moved ones stay here for reference (Edit mode).
  const movedFrom = new Set((Array.isArray(raw.magic) ? raw.magic : Object.values(raw.magic ?? {})).map((e) => e?.from).filter(Boolean));
  const skills = (view.uniqueSkills ?? []).map((u, i) => ({
    i, name: u.name, part: u.part, description: u.description ?? "", castable: !!parseMagicSkill(u),
    inMagic: !!parseMagicSkill(u) && (!u.magicMoved || movedFrom.has(u.name)),
    tags: (u.tags ?? []).map((t) => ({ key: t, ...(SKILL_TAGS[t] ?? { glyph: "·", label: t, tip: t }) })),
    check: u.check && u.check.value != null && u.check.value !== "" ? `${u.check.value}(${u.check.fixed ?? Number(u.check.value) + 7})` : "",
    resist: u.resist ? `${resistLabel(u.resist)}${u.resistResult ? ` / ${resultLabel(u.resistResult)}` : ""}` : u.resistResult ? resultLabel(u.resistResult) : "",
    key: slugKey(u.name), gmOnly: spellGmOnly(skillGmMap, u.name),
  }));
  const loot = (view.loot ?? []).map((l, i) => ({ i, roll: l.always ? "Always" : l.roll, item: l.item, price: l.price, materialCard: l.materialCard ?? "", always: l.always, uuid: l.uuid ?? "" }));
  const tabs = sheetTabs(type, hostile);
  const mv = view.movement ?? {};
  const fmtMove = (v, m) => (v == null ? "—" : `${v}${m ? ` (${m})` : ""}`);
  const classLevels = (raw.classLevels ?? []).map((c) => `${classNames[c.classSlug] ?? (c.classSlug ? c.classSlug[0].toUpperCase() + c.classSlug.slice(1) : "?")} ${c.level ?? ""}`.trim());
  // HP/MP vitals rows (Person summary on calm NPCs; top of Combat on hostile NPCs + monsters), core part first.
  // Inputs carry data-sb-path (no form name) and write the same per-part values as the Parts table:
  // current -> parts.i.hpValue/mpValue; max -> parts.i.hp/mp, or its override when that value is locked (quill).
  const pct = (v, m) => (m > 0 ? Math.max(0, Math.min(100, Math.round((Number(v ?? m) / m) * 100))) : 0);
  const vitals = (view.parts ?? []).map((p, i) => ({
    i, name: p.name, isCore: !!p.isCore, count: p.count, repeatCount: p.count > 1, dead: parts[i].dead, deathCheck: statBlockDeathCheck(view, i),
    hp: p.hpValue ?? p.hp ?? "", hpMax: p.hp ?? "", hpPct: pct(p.hpValue, p.hp), hpLocked: locked.has(`parts.${i}.hp`), hpBoost: boost(sh.parts?.[i]?.hp),
    mp: p.mp ? (p.mpValue ?? p.mp) : "", mpMax: p.mp ?? "", mpPct: pct(p.mpValue, p.mp), mpLocked: locked.has(`parts.${i}.mp`), mpBoost: boost(sh.parts?.[i]?.mp),
  })).sort((x, y) => Number(y.isCore) - Number(x.isCore) || x.i - y.i);
  const multiPart = vitals.length > 1;
  const cp = vitals[0];
  const summary = type === "npc" && cp ? { level: view.level ?? "—", def: (view.parts ?? [])[cp.i]?.defense ?? "—", ...cp,
    hpPath: `system.sb.parts.${cp.i}.hpValue`, mpPath: `system.sb.parts.${cp.i}.mpValue` } : null;
  const showVitalsInCombat = true; // v3 final mockups: calm + hostile NPCs share one layout
  // Play mode (fixed button posts F; dice button rolls 2d6 + (F - 7)); Defense has no button.
  const chk = (label, p) => { const f = pairFixed(p); const d = fixedToDice(f); return d ? { label, ...d } : null; };
  const playParts = (view.parts ?? []).map((p, i) => ({
    i, name: p.name, isCore: !!p.isCore, count: p.count, repeatCount: p.count > 1, dead: parts[i].dead, defense: dash(p.defense),
    accuracy: chk(`${p.name}: Accuracy`, p.accuracy), evasion: chk(`${p.name}: Evasion`, p.evasion),
    damage: (() => { const d = parseSbDamage(p.damage); return d ? { label: `${p.name}: Damage`, text: p.damage, ...d } : (p.damage ? { label: `${p.name}: Damage`, text: p.damage, formula: null } : null); })(),
  }));
  const resBoost = (k) => { const b = sh[k]?.fixed ?? sh[k]?.value; return b ? { boost: boost(b) } : {}; };
  const resistances = [["Vitality Resistance", "fortitude"], ["Mental Resistance", "willpower"]].map(([l, k]) => { const c = chk(l, view[k]); return c ? { ...c, ...resBoost(k) } : null; }).filter(Boolean);
  const levelChecks = (view.uniqueSkills ?? []).map((u, i) => (u.check && !parseMagicSkill(u) ? { i, ...chk(u.name, u.check.fixed != null ? u.check : { value: u.check.value }) } : null)).filter((c) => c && c.formula);
  const casters = (view.uniqueSkills ?? []).map((u, i) => {
    const ms = parseMagicSkill(u); if (!ms) return null;
    const powerFixed = u.check ? pairFixed(u.check) : (ms.magicPower != null ? ms.magicPower + 7 : null);
    return { i, name: u.name, level: ms.level, schools: ms.schools, magicPower: powerFixed != null ? powerFixed - 7 : null,
      casting: powerFixed != null ? chk(`${u.name}: Casting Power`, { value: powerFixed - 7, fixed: powerFixed }) : null };
  }).filter(Boolean);
  return {
    playParts, resistances, levelChecks, casters,
    summary, summaryRows: summary ? [summary] : [], vitals, multiPart, showVitalsInCombat,
    type, isNPC: type === "npc", isMonster: type !== "npc", hostile, isGM,
    xpReward: monsterXpReward(view, raw, legacy),
    hostileToggle: type === "npc" ? hostile : !view.neutral, // monster theme stays rust regardless
    accent: accentFor(type, hostile), roleLine: roleLine(type, view),
    typeIcon: type === "npc" ? null : monsterTypeIcon(view.monsterType), portrait: img,
    tabs: tabs.map((t, n) => ({ key: t, label: tabLabels[t], first: n === 0 })), initialTab: tabs[0],
    quill: QUILL, sb: view, raw,
    shards: sh.n ? { n: sh.n, label: `Enhanced: ${sh.n} shard${sh.n === 1 ? "" : "s"}`,
      tip: `${sh.n} Sword Shard${sh.n === 1 ? "" : "s"}: +${sh.hp} max HP${sh.mp ? ` / +${sh.mp} max MP` : ""} per part, Fortitude & Willpower +${sh.res} (CRB I p.384)` } : null,
    stats: {
      level: num("level", view.level, raw.level), reputation: num("reputation", view.reputation, raw.reputation),
      weakness: num("weakness", view.weakness, raw.weakness), initiative: num("initiative", view.initiative, raw.initiative),
      soulscars: num("soulscars", view.soulscars, raw.soulscars), swordShards: num("swordShards", view.swordShards, raw.swordShards),
      fortitude: pair("fortitude", view.fortitude, raw.fortitude, sh.fortitude), willpower: pair("willpower", view.willpower, raw.willpower, sh.willpower),
      moveGround: num("movement.ground", mv.ground, raw.movement?.ground), moveOther: num("movement.other", mv.other, raw.movement?.other),
      movementText: `${fmtMove(mv.ground, mv.groundMode)} / ${fmtMove(mv.other, mv.otherMode)}`,
    },
    languages: list(view.languages), habitat: list(view.habitat), classLevels: classLevels.join(", "),
    parts, showSections: (view.partCount ?? 1) > 1, skills, loot,
    relationships: (raw.relationships ?? []).map((r, i) => ({ i, ...r })), services: (raw.services ?? []).map((s, i) => ({ i, ...s })),
    // NPC knowledge fields hidden when empty (spec §4)
    showIntel: type !== "npc" || !!view.intelligence, showPerception: type !== "npc" || !!view.perception, showSoulscars: type !== "npc" ? true : !!view.soulscars,
  };
}

/**
 * Turn flat form data into an actor update:
 * - `system.sb.<arr>.<i>.<k>` keys are folded into whole arrays (Foundry would otherwise turn them into objects);
 * - numeric fields whose path is locked write `system.sb.overrides.<path>.value` instead of the base value.
 */
export function foldSubmitData(flat, raw = {}, lockedPaths = []) {
  const out = {}; const arrays = {}; const locked = new Set(lockedPaths);
  for (const [k, v] of Object.entries(flat)) {
    // The XP field is a nullable manual reward, not a derived stat override.
    if (k === "system.sb.xpReward") {
      const parsed = parseMonsterXpReward(v);
      if (parsed.valid) out[k] = parsed.value;
      continue;
    }
    const m = k.match(/^system\.sb\.([A-Za-z]+)\.(\d+)\.(.+)$/);
    if (m && ARRAY_FIELDS.includes(m[1])) {
      const [, field, idx, sub] = m; const path = `${field}.${idx}.${sub}`;
      if (locked.has(path)) { out[`system.sb.overrides.${path}.value`] = v; continue; }
      arrays[field] ??= structuredClone(Array.isArray(raw[field]) ? raw[field] : Object.values(raw[field] ?? {}));
      const row = (arrays[field][Number(idx)] ??= {});
      setPath(row, sub, sub === "tags" && typeof v === "string" ? v.split(/[,\s]+/).filter(Boolean) : v);
      continue;
    }
    const s = k.match(/^system\.sb\.(.+)$/);
    if (s && locked.has(s[1])) { out[`system.sb.overrides.${s[1]}.value`] = v; continue; }
    out[k] = v;
  }
  for (const [f, a] of Object.entries(arrays)) out[`system.sb.${f}`] = a;
  return out;
}
function setPath(o, p, v) { const ks = p.split("."); let a = o; for (const k of ks.slice(0, -1)) { if (a[k] == null || typeof a[k] !== "object") a[k] = {}; a = a[k]; } a[ks.at(-1)] = v; }

/** New blank rows for "+" buttons. */
export const NEW_ROWS = {
  parts: () => ({ name: "New part", count: 1, accuracy: { value: 0 }, damage: "2d", evasion: { value: 0 }, defense: 0, hp: 10, hpValue: null, mp: null, mpValue: null, isCore: false }),
  uniqueSkills: () => ({ name: "New skill", tags: ["passive"], description: "" }),
  loot: () => ({ roll: "2-7", min: 2, max: 7, always: false, item: "", price: null, materialCard: null }),
  relationships: () => ({ name: "", relation: "" }),
  services: () => ({ name: "", price: null, notes: "" }),
  classLevels: () => ({ classSlug: "", level: 1 }),
};
