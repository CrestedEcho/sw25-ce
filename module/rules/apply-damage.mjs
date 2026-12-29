/* sw25-ce: apply a damage card to the tokens targeted at click time (spell and weapon cards share this). Foundry-side. */
import { applySbCost } from "./sb-cast.mjs";
import { resolveTargetTokens, NO_TOKENS_MSG } from "../helpers/target-chips.mjs";
import { damageTaken, healedHP } from "./spell-power.mjs";
import { partIndex, partsFromChoice, isMultiPart, sbParts, defaultPart, partPicksFromRoot } from "./part-pick.mjs";
const esc = (s) => foundry.utils.escapeHTML(String(s ?? ""));
const titleOf = (kind) => (kind === "heal" ? "Healing applied" : kind === "mp-damage" ? "MP damage applied" : kind === "physical" ? "Physical damage applied" : kind === "fixed" ? "Fixed damage applied" : "Magic damage applied");

/** Public chat line has no remaining HP. GM / owner whisper has the exact "−N → HP X" result. */
export function applyResultLines({ name, partName, amount, heal = false, pool = "hp", after, error = null }) {
  const tag = partName ? ` (${partName})` : "";
  const who = `${esc(name)}${esc(tag)}`;
  if (error) return { publicLine: `${who}: ${esc(error)}`, gmLine: `${who}: ${esc(error)}` };
  const P = pool === "mp" ? "MP" : "HP";
  return {
    publicLine: `${who}: ${heal ? "healed" : "damage applied"}`,
    gmLine: `${who}: ${heal ? "+" : "−"}${Math.max(0, Math.floor(Number(amount) || 0))} → ${P} ${after}`,
  };
}
/** Users who may see remaining HP: GMs and owners of the affected actors. */
export function applyWhisperRecipients(actors, users = globalThis.game?.users) {
  const ids = [];
  for (const u of users ?? []) {
    if (u.isGM || (actors ?? []).some((a) => (typeof a.testUserPermission === "function" ? a.testUserPermission(u, "OWNER") : false))) {
      if (u.id && !ids.includes(u.id)) ids.push(u.id);
    }
  }
  return ids;
}
export async function postApplyResults(kind, results, actors) {
  const publicLines = results.map((r) => r.publicLine);
  const gmLines = results.map((r) => r.gmLine);
  if (!publicLines.length) return;
  const title = titleOf(kind);
  await ChatMessage.create({ content: `<div class="sw25-spelldmg sw25-apply-public"><b>${esc(title)}</b><br>${publicLines.join("<br>")}</div>` });
  const recips = applyWhisperRecipients(actors);
  if (recips.length && gmLines.some((g, i) => g !== publicLines[i])) {
    await ChatMessage.create({ content: `<div class="sw25-spelldmg sw25-apply-gm"><b>${esc(title)}</b><br>${gmLines.join("<br>")}</div>`, whisper: recips });
  }
}

/** Click handler: owned targets are applied here; the rest go to the GM over the "system.sw25-ce" socket.
 * `opts.root` is the chat card element, used to read per-target part pickers filled at render time. */
export async function applyDamageToTargets(amount, kind = "magic", opts = {}) {
  const tokens = resolveTargetTokens().filter((t) => t.actor);
  if (!tokens.length) return ui.notifications.warn(NO_TOKENS_MSG);
  const picks = partPicksFromRoot(opts.root, tokens);
  const mine = tokens.filter((t) => t.actor.isOwner); const remote = tokens.filter((t) => !t.actor.isOwner);
  if (remote.length) {
    if (!game.users.some((u) => u.isGM && u.active)) ui.notifications.warn("No GM is connected to apply damage to targets you don't own.");
    else {
      const partPicks = Object.fromEntries(remote.map((t) => [t.id, picks[t.id]]).filter(([, v]) => v != null && v !== ""));
      game.socket.emit("system.sw25-ce", { method: "applyDamage", amount: Number(amount) || 0, kind, targetTokens: remote.map((t) => t.id), partPicks });
    }
  }
  if (mine.length) return applyDamageToTokenList(mine, amount, kind, picks);
}
/** GM side of the socket (and local owners). */
export async function applyDamageToTokenIds(ids, amount, kind, partPicks = {}) {
  const tokens = (ids ?? []).map((id) => canvas.tokens.get(id)).filter((t) => t?.actor);
  if (tokens.length) return applyDamageToTokenList(tokens, amount, kind, partPicks);
}
/** Already-final? No: this path still subtracts Defense / adds weak point per part. */
export function damageForPart(actor, amount, kind, part = null) {
  const base = Math.max(0, Number(amount) || 0);
  if (kind === "heal") return { amount: base, heal: true, defense: 0 };
  const defense = kind === "physical" ? targetDefense(actor, part) : 0;
  if (actor?.type === "character") {
    const dmg = kind === "fixed" ? base : damageTaken(base, { kind, defense, weakPoint: "", revealed: false });
    return { amount: dmg, heal: false, defense };
  }
  if (actor?.system?.sb) {
    const weakPoint = actor.system?.sb?.weakPoint ?? ""; const revealed = actor.system?.sb?.weaknessRevealed === true;
    const dmg = kind === "fixed" ? base : damageTaken(base, { kind, defense, weakPoint, revealed });
    return { amount: dmg, heal: false, defense };
  }
  return { amount: 0, heal: false, defense: 0 };
}
function chosenParts(actor, choice) {
  if (!isMultiPart(actor)) return [null];
  const parts = sbParts(actor);
  return partsFromChoice(parts, choice ?? defaultPart(parts));
}
export async function applyDamageToTokenList(tokens, amount, kind, partPicks = {}) {
  const results = []; const actors = [];
  for (const t of tokens) {
    const a = t.actor; if (!a) continue; actors.push(a);
    const ids = chosenParts(a, partPicks[t.id] ?? partPicks[`actor:${a.id}`]);
    const hits = ids.map((part) => { const d = damageForPart(a, amount, kind, part); return { part, amount: d.amount, heal: kind === "heal", pool: "hp" }; });
    const out = await applyHitsToActor(a, hits, { pool: "hp" });
    results.push(...out.results);
  }
  return postApplyResults(kind, results, actors);
}
/** @deprecated actors-only entry (no token ids): uses the default / core part unless `partPicks` is keyed by actor:<id>. */
export async function applyDamageToActors(targets, amount, kind, partPicks = {}) {
  const results = []; const actors = [];
  for (const a of targets ?? []) {
    if (!a) continue; actors.push(a);
    const ids = chosenParts(a, partPicks[`actor:${a.id}`] ?? partPicks[a.id]);
    const hits = ids.map((part) => { const d = damageForPart(a, amount, kind, part); return { part, amount: d.amount, heal: kind === "heal", pool: "hp" }; });
    const out = await applyHitsToActor(a, hits, { pool: "hp" });
    results.push(...out.results);
  }
  return postApplyResults(kind, results, actors);
}

function partName(view, i, multi) {
  return multi && view[i] ? (view[i].name || "Part") : null;
}

/**
 * Apply already-final amounts to one or more parts (each entry is its own damage / heal, with that part's
 * protection already applied by the caller). One actor update. Returns { results: [{publicLine, gmLine}] }.
 * hits: [{ part, amount, heal?, pool? }]
 */
export async function applyHitsToActor(a, hits, { pool = "hp" } = {}) {
  const list = (hits ?? []).map((h) => ({ part: Number.isInteger(h.part) ? h.part : (h.part === 0 ? 0 : null), amount: Math.max(0, Math.floor(Number(h.amount) || 0)), heal: !!h.heal, pool: h.pool === "mp" ? "mp" : pool }));
  const results = [];
  if (!list.length) return { results };
  if (a.type === "character") {
    // PCs have one HP / MP pool: apply sequentially (multi-part does not apply).
    for (const h of list) {
      const key = h.pool === "mp" ? "mp" : "hp"; const cur = Number(a.system[key]?.value) || 0; const max = Number(a.system[key]?.max) || 0;
      const after = h.heal ? healedHP(cur, h.amount, max) : key === "mp" ? Math.max(0, cur - h.amount) : cur - h.amount;
      await a.update({ [`system.${key}.value`]: after });
      results.push(applyResultLines({ name: a.name, amount: h.heal ? (after - cur) : h.amount, heal: h.heal, pool: key, after }));
    }
    return { results };
  }
  if (!a.system?.sb) {
    const line = applyResultLines({ name: a.name, error: `unsupported actor type ${a.type}` });
    return { results: [line] };
  }
  const raw = a._source.system?.sb ?? {};
  let parts = structuredClone(Array.isArray(raw.parts) ? raw.parts : Object.values(raw.parts ?? {}));
  const view = a.system.sbView?.parts ?? [];
  const multi = view.length > 1;
  let changed = false;
  for (const h of list) {
    const ci = h.part == null ? Math.max(0, view.findIndex((p) => p.isCore)) : (partIndex(view, h.part) ?? 0);
    const tag = partName(view, ci, multi && h.part != null);
    if (!parts[ci]) { results.push(applyResultLines({ name: a.name, error: "no parts" })); continue; }
    if (h.heal && h.pool === "hp") {
      const v = view[ci] ?? {}; const before = Number(parts[ci].hpValue ?? v.hpValue ?? v.hp ?? 0); const after = healedHP(before, h.amount, v.hp);
      parts[ci].hpValue = after; changed = true;
      results.push(applyResultLines({ name: a.name, partName: tag, amount: after - before, heal: true, pool: "hp", after }));
      continue;
    }
    if (h.heal) {
      const v = view[ci] ?? {}; const cur = Number(parts[ci].mpValue ?? v.mpValue ?? v.mp ?? 0); const after = Math.min(Number(v.mp) || 0, cur + h.amount);
      parts[ci].mpValue = Math.max(cur, after); changed = true;
      results.push(applyResultLines({ name: a.name, partName: tag, amount: Math.max(0, after - cur), heal: true, pool: "mp", after: Math.max(cur, after) }));
      continue;
    }
    const out = applySbCost(parts, view, h.pool === "mp" ? { mp: h.amount, hp: 0, partIndex: ci } : { mp: 0, hp: h.amount, partIndex: ci });
    if (out.index < 0) { results.push(applyResultLines({ name: a.name, error: "no parts" })); continue; }
    parts = out.parts; changed = true;
    results.push(applyResultLines({ name: a.name, partName: tag, amount: h.amount, heal: false, pool: h.pool, after: h.pool === "mp" ? out.mpAfter : out.hpAfter }));
  }
  if (changed) await a.update({ "system.sb.parts": parts });
  return { results };
}

async function healActor(a, amount, part = null) {
  const out = await applyHitsToActor(a, [{ part, amount, heal: true, pool: "hp" }], { pool: "hp" });
  return out.results[0]?.gmLine ?? out.results[0]?.publicLine ?? "";
}

/** Legacy damage-card buttons (Physical / Magic / Fixed / Heal HP) on a stat-block actor: same HP path as Apply. */
export const LEGACY_KIND = { buttonpd: "physical", buttonmd: "magic", buttoncd: "fixed", buttonhr: "heal" };
export async function applyLegacyToStatBlock(token, amount, buttonType, { root } = {}) {
  const kind = LEGACY_KIND[buttonType]; const a = token?.actor;
  if (!kind) return ui.notifications.warn(`${a?.name ?? "Target"}: stat blocks have no MP pool to restore here; use the stat-block sheet.`);
  const picks = root && token ? partPicksFromRoot(root, [token]) : {};
  if (a.isOwner) return applyDamageToTokenList([token], amount, kind, picks);
  if (!game.users.some((u) => u.isGM && u.active)) return ui.notifications.warn("No GM is connected to apply damage to targets you don't own.");
  game.socket.emit("system.sw25-ce", { method: "applyDamage", amount: Number(amount) || 0, kind, targetTokens: [token.id], partPicks: picks });
}

/** Target Defense (physical) for the damage card: PC protection points, stat block part Defense (core part unless `part` is given). */
export function targetDefense(a, part = null) {
  if (!a) return 0;
  if (a.type === "character") return Number(a.system.attributes?.protectionpoint) || 0;
  const vp = a.system?.sbView?.parts ?? []; const i = part == null ? Math.max(0, vp.findIndex((p) => p.isCore)) : (partIndex(vp, part) ?? 0);
  return Number(vp[i]?.defense) || 0;
}
/** Revealed weak-point bonus per kind for a full `amount` (0 when not revealed / none). */
export function weakBonus(a, amount, defense) {
  const weakPoint = a?.system?.sb?.weakPoint ?? ""; const revealed = a?.system?.sb?.weaknessRevealed === true;
  if (!weakPoint || !revealed) return { physical: 0, magic: 0, fixed: 0 };
  const base = Math.max(0, Number(amount) || 0); const cut = Math.max(0, base - (Number(defense) || 0));
  return {
    physical: Math.max(0, damageTaken(base, { kind: "physical", defense, weakPoint, revealed }) - cut),
    magic: Math.max(0, damageTaken(base, { kind: "magic", defense: 0, weakPoint, revealed }) - base),
    fixed: 0,
  };
}
/**
 * Damage card Apply: write an already-final amount (Defense, weak point and multiplier done) to HP or MP.
 * heal = restore. `parts` (preferred) is a list of part indexes; `part` is a single index for older callers.
 * Applies the same already-final amount to each listed part. Returns the GM-facing chat line (first hit)
 * for older callers; also { results }.
 */
export async function applyFinalToActor(a, amount, { pool = "hp", heal = false, part = null, parts = null } = {}) {
  const ids = Array.isArray(parts) ? parts : (part != null || part === 0 ? [part] : [part]);
  const hits = (ids.length ? ids : [null]).map((p) => ({ part: p, amount, heal, pool }));
  const out = await applyHitsToActor(a, hits, { pool });
  out.toString = () => out.results[0]?.gmLine ?? "";
  return out.results[0]?.gmLine ?? out;
}
/** Post the result card for damage-card applies. Public content has no remaining HP; pass gmLines to whisper. */
export const appliedCard = (title, lines, { gmLines = null, actors = [] } = {}) => {
  if (!lines?.length) return;
  const results = lines.map((p, i) => ({ publicLine: p, gmLine: gmLines?.[i] ?? p }));
  return postApplyResults(title === "Healing applied" ? "heal" : "magic", results, actors);
};
/** GM socket side: [{tokenId, actorId, amount, pool, heal, part?, parts?}] */
export async function applyFinalRemote(list, title = "Damage applied") {
  const results = []; const actors = [];
  for (const x of list ?? []) {
    const a = (x.tokenId && canvas.tokens.get(x.tokenId)?.actor) || (x.actorId && game.actors.get(x.actorId));
    if (!a) continue; actors.push(a);
    const ids = Array.isArray(x.parts) ? x.parts : (Number.isInteger(x.part) || x.part === 0 ? [x.part] : [null]);
    const out = await applyHitsToActor(a, ids.map((part) => ({ part, amount: x.amount, heal: !!x.heal, pool: x.pool === "mp" ? "mp" : "hp" })), { pool: x.pool === "mp" ? "mp" : "hp" });
    results.push(...out.results);
  }
  const kind = list?.some((x) => x.heal) && list.every((x) => x.heal) ? "heal" : "physical";
  if (results.length) return postApplyResults(kind, results, actors);
}
