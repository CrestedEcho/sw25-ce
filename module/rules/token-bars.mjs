import { canSeePartHp } from "./part-pick.mjs";
/**
 * sw25-ce: Token bar attributes & multi-part HP/MP bar layout (PURE, unit-tested).
 *
 * Monsters and NPCs use the stat block (system.sbView.parts) rather than the legacy
 * top-level system.hp / system.mp fields. This module:
 *  1. Mirrors the stat block's primary (core or first) part into system.hp / system.mp
 *     and every part into system.partBars.pN.{hp,mp} so Foundry's Token Configuration
 *     and native token bars show real values instead of 0 / 0.
 *  2. Routes Token HUD / modifyTokenAttribute edits back into system.sb.parts.
 *  3. Builds the ordered multi-part bar stack for canvas rendering: all HP bars first,
 *     all MP bars (for parts with max MP > 0) below them.
 */

const num = (v) => {
  if (v == null || v === "") return 0;
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
};

/** Strip empty "(None)" suffix from part names (e.g. "Body (None)" -> "Body"). */
export function cleanPartName(name) {
  return String(name ?? "").replace(/\s*\(\s*None\s*\)\s*$/i, "").trim();
}

/** Trackable attributes for Foundry's Token Configuration picker (hides dead legacy fields). */
export const TRACKABLE_ATTRIBUTES = {
  character: {
    bar: ["hp", "mp"],
    value: ["attributes.advlevel.value", "attributes.protectionpoint", "attributes.magicprotection", "money"],
  },
  npc: {
    bar: ["hp", "mp"],
    value: ["sb.level", "sb.initiative"],
  },
  monster: {
    bar: ["hp", "mp"],
    value: ["sb.level", "sb.initiative"],
  },
};

/** Index of the core part (first part with isCore), else 0, else -1 if no parts. */
export function primaryPartIndex(parts) {
  const list = Array.isArray(parts) ? parts : [];
  if (!list.length) return -1;
  const core = list.findIndex((p) => p?.isCore);
  return core >= 0 ? core : 0;
}

/**
 * Sync derived token-bar fields on actor.system after prepareDerivedData.
 * - Characters: ensures hp/mp value & max are finite numbers (template.json defaults "" break Foundry bars).
 * - Monsters / NPCs with a stat block: mirrors the primary part's HP & MP into system.hp / system.mp
 *   and exposes every part under system.partBars.p0 / p1 / ... for per-part bar selection.
 */
export function syncStatBlockTokenBars(actorType, systemData) {
  if (!systemData) return;

  if (actorType === "character") {
    if (systemData.hp) {
      systemData.hp.max = num(systemData.hp.max);
      systemData.hp.value = num(systemData.hp.value);
    }
    if (systemData.mp) {
      systemData.mp.max = num(systemData.mp.max);
      systemData.mp.value = num(systemData.mp.value);
    }
    return;
  }

  if (actorType !== "npc" && actorType !== "monster") return;
  const parts = systemData.sbView?.parts;
  if (!Array.isArray(parts) || !parts.length) return;

  const idx = primaryPartIndex(parts);
  const primary = parts[idx];

  systemData.hp = systemData.hp ?? {};
  systemData.hp.value = num(primary.hpValue ?? primary.hp);
  systemData.hp.max = num(primary.hp);

  systemData.mp = systemData.mp ?? {};
  systemData.mp.value = num(primary.mpValue ?? primary.mp);
  systemData.mp.max = num(primary.mp);

  const partBars = {};
  for (let i = 0; i < parts.length; i++) {
    const p = parts[i];
    partBars[`p${i}`] = {
      hp: { value: num(p.hpValue ?? p.hp), max: num(p.hp) },
      mp: { value: num(p.mpValue ?? p.mp), max: num(p.mp) },
    };
  }
  systemData.partBars = partBars;
}

/**
 * Resolve a Foundry modifyTokenAttribute call on a stat-block monster/NPC into a
 * `{ "system.sb.parts": [...] }` update patch, or null to fall back to Foundry's default.
 *
 * Accepts:
 *  - "hp" / "mp" (maps to primary part)
 *  - "partBars.p0.hp" / "partBars.p2.mp" (maps to specific part index)
 */
export function statBlockBarUpdate(actor, attribute, value, isDelta = false) {
  if (!actor || (actor.type !== "npc" && actor.type !== "monster")) return null;
  const viewParts = actor.system?.sbView?.parts;
  const rawParts = actor.system?.sb?.parts;
  if (!Array.isArray(viewParts) || !viewParts.length || !Array.isArray(rawParts) || !rawParts.length) return null;

  let partIdx = -1;
  let pool = null;

  if (attribute === "hp" || attribute === "mp") {
    partIdx = primaryPartIndex(viewParts);
    pool = attribute;
  } else {
    const m = /^partBars\.p(\d+)\.(hp|mp)$/.exec(String(attribute ?? ""));
    if (m) {
      partIdx = Number(m[1]);
      pool = m[2];
    }
  }

  if (!pool || partIdx < 0 || partIdx >= rawParts.length || partIdx >= viewParts.length) return null;

  const vp = viewParts[partIdx];
  const valKey = pool === "mp" ? "mpValue" : "hpValue";
  const max = num(vp[pool]);
  const current = num(vp[valKey] ?? vp[pool]);
  const rawNext = isDelta ? current + num(value) : num(value);
  // MP clamps to [0, max]; HP clamps on top at max (SW2.5 allows negative HP for death checks)
  const next = pool === "mp" ? Math.max(0, Math.min(max, rawNext)) : Math.min(max, rawNext);

  const cloned = rawParts.map((p) => ({ ...p }));
  cloned[partIdx][valKey] = next;
  return { "system.sb.parts": cloned };
}

/**
 * Build the ordered list of stacked bars for a multi-part monster/NPC token.
 * Returns null for characters and 0/1-part creatures (they use Foundry's standard 2 bars).
 *
 * Order:
 *  1. All HP bars first (one per part, in stat-block order)
 *  2. All MP bars below them (only for parts with max MP > 0)
 */
/** Whether a given user should see MP bars on this actor's token (PCs always allowed; NPCs/monsters require GM, owner, or showEnemyMpBars). */
export function shouldShowMpBars(actor, user, { showEnemyMpBars = false } = {}) {
  if (!actor) return false;
  if (actor.type !== "npc" && actor.type !== "monster") return true;
  if (showEnemyMpBars) return true;
  return canSeePartHp(user, actor);
}

/** True when a token bar attribute path points to an MP pool. */
export function isMpAttribute(attr) {
  return /(?:^|\.)mp$/.test(String(attr ?? "").trim());
}

export function buildMultiPartBars(actor, { includeMp = true } = {}) {
  if (!actor || (actor.type !== "npc" && actor.type !== "monster")) return null;
  const parts = actor.system?.sbView?.parts;
  if (!Array.isArray(parts) || parts.length < 2) return null;

  const hpBars = [];
  const mpBars = [];

  for (let i = 0; i < parts.length; i++) {
    const p = parts[i];
    const label = cleanPartName(p.name) || `Part ${i + 1}`;
    const hpMax = num(p.hp);
    const hpVal = num(p.hpValue ?? p.hp);
    const mpMax = num(p.mp);
    const mpVal = num(p.mpValue ?? p.mp);
    const disabled = hpVal <= 0;

    hpBars.push({
      kind: "hp",
      index: i,
      label,
      value: hpVal,
      max: hpMax,
      ratio: hpMax > 0 ? Math.max(0, Math.min(1, hpVal / hpMax)) : 0,
      isCore: !!p.isCore,
      disabled,
    });

    if (includeMp && mpMax > 0) {
      mpBars.push({
        kind: "mp",
        index: i,
        label,
        value: mpVal,
        max: mpMax,
        ratio: Math.max(0, Math.min(1, mpVal / mpMax)),
        isCore: !!p.isCore,
        disabled,
      });
    }
  }

  return [...hpBars, ...mpBars];
}

/** Bar fill color hex (0xRRGGBB) for a bar entry. */
export function barFillColor(bar) {
  if (!bar || bar.max <= 0 || bar.value <= 0) return 0x17181d;
  if (bar.kind === "mp") return 0x388bfd;
  if (bar.ratio > 0.5) return 0x3fb950;
  if (bar.ratio > 0.25) return 0xd29922;
  return 0xda3633;
}
