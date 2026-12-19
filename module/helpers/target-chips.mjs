import { isSelfCheck, stripTargetUI } from "../rules/self-check.mjs";
import { isMultiPart, sbParts, partPickerHTML, canSeePartHp } from "../rules/part-pick.mjs";
// Target picker markup for chat cards: one chip per target (small token portrait + name).
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

/** @param {{name:string,img?:string}[]} targets */
export function targetChipsHtml(targets) {
  return (targets ?? []).map((t) => {
    const img = t.img ? `<img class="target-portrait" src="${esc(t.img)}" alt="">` : `<i class="target-portrait fa-solid fa-user"></i>`;
    return `<span class="target-chip">${img}<span class="target-chip-name">${esc(t.name)}</span></span>`;
  }).join("");
}

/** Token (canvas placeable) -> {name, img} */
export function tokenTargetInfo(token) {
  const d = token?.document ?? token;
  return { name: d?.name ?? "?", img: d?.texture?.src ?? d?.actor?.img ?? token?.actor?.img ?? "" };
}

/** Inner HTML of the target button (label + chips, or the empty state). */
export function targetButtonInner(chips, label = "Target:", empty = "No target. Select tokens on the map") {
  return `<span class="chat-target-label">${esc(label)}</span>`
    + (chips ? `<span class="targetname">${chips}</span>` : `<span class="targetname target-empty"><i class="fa-solid fa-crosshairs"></i> ${esc(empty)}</span>`);
}

export const NO_TOKENS_MSG = "Select tokens on the map first";

/**
 * Tokens an apply-to-target action hits: selected tokens (click / drag-box) first,
 * then the user's targets, else none. No dialog. Returns an array.
 */
export function resolveTargetTokens(g = globalThis.game, c = globalThis.canvas) {
  const controlled = [...(c?.tokens?.controlled ?? [])];
  const targets = [...(g?.user?.targets ?? [])];
  let priority = "selected";
  try { priority = g?.settings?.get?.(g?.system?.id ?? "sw25-ce", "targetPriority") || "selected"; } catch { /* setting not registered in tests */ }
  if (priority === "targeted") return targets.length ? targets : controlled;
  return controlled.length ? controlled : targets;
}

/** Same as resolveTargetTokens, but warns when nothing is selected or targeted. */
export function resolveTargetTokensOrWarn(g = globalThis.game, c = globalThis.canvas) {
  const tokens = resolveTargetTokens(g, c);
  if (!tokens.length) {
    const s = g?.i18n?.localize?.("SW25.Card.NoTokensWarn");
    globalThis.ui?.notifications?.warn(s && s !== "SW25.Card.NoTokensWarn" ? s : NO_TOKENS_MSG);
  }
  return tokens;
}

/** True when a check/power "apply" setting does something to targets ("on" or "custom"; "-" or empty = nothing). */
export function appliesToTargets(apply) { return apply === "on" || apply === "custom"; }
/**
 * Whether a card should show the live "Applies to" line, from its flags.sw25.
 * Plain checks (class x stat, Adventurer Level x stat, other checks with no apply/resist) only report
 * the roller's own result: no target line. Self checks never. Cards without check flags keep the line.
 */
export function cardUsesTargets(f) {
  if (!f) return true;
  if (f.selfCheck) return false;
  if (!("checktype" in f)) return true; // not a check card (power, attack, legacy): unchanged
  return appliesToTargets(f.apply) || !!f.resist;
}

export const LIVE_LABEL = "Applies to:";
export const LIVE_EMPTY = "your selected tokens (select or target tokens on the map, then click Apply)";
/** Inner HTML of the live "Applies to" line: chips for what a click would hit right now. */
export function liveTargetsInner(tokens, label = LIVE_LABEL, empty = LIVE_EMPTY) {
  const chips = targetChipsHtml((tokens ?? []).map(tokenTargetInfo));
  return `<span class="chat-target-label">${esc(label)}</span>`
    + (chips ? `<span class="targetname">${chips}</span>` : `<span class="targetname target-empty"><i class="fa-solid fa-crosshairs"></i> ${esc(empty)}</span>`);
}
/** Cards whose Apply buttons change HP/MP should show a part picker per multi-part target. */
export function cardHasHpApply(root) {
  return !!root?.querySelector?.("[data-sw25-heal], [data-sw25-magic-dmg], .sw-attack-apply, [data-buttontype='buttonpd'], [data-buttontype='buttonmd'], [data-buttontype='buttoncd'], [data-buttontype='buttonhr']");
}
function readSavedPicks(el) {
  const out = { ...(el._sw25PartPicks ?? {}) };
  for (const node of el.querySelectorAll?.("select.sw25-dc-part, .sw25-dc-parts") ?? []) {
    const sel = node.matches?.("select") ? node : node.querySelector?.("select.sw25-dc-part");
    const id = node.dataset?.id || sel?.dataset?.id;
    if (id && sel) out[id] = sel.value;
  }
  el._sw25PartPicks = out;
  return out;
}
function allPartsLabel() {
  const i = globalThis.game?.i18n;
  return i?.has?.("SW25.Card.AllParts") ? i.localize("SW25.Card.AllParts") : "All parts";
}
/** Append a part dropdown (same control as the attack damage card) for each multi-part target. HP labels only for the GM / owners. */
export function appendPartPicks(el, tokens, saved = {}) {
  const multi = (tokens ?? []).filter((t) => isMultiPart(t?.actor));
  if (!multi.length) return 0;
  const many = multi.length > 1;
  for (const t of multi) {
    const parts = sbParts(t.actor);
    const choice = saved[t.id] ?? saved[`actor:${t.actor.id}`];
    const showHp = canSeePartHp(globalThis.game?.user, t.actor);
    const name = many ? `<span class="sw25-dc-part-name">${esc(t.document?.name ?? t.actor?.name ?? "")}</span> ` : "";
    el.insertAdjacentHTML("beforeend", `${name}${partPickerHTML(parts, choice, { id: t.id, showHp, allOption: true, allLabel: allPartsLabel() })}`);
  }
  return multi.length;
}
/** Refresh every live-targets line under `root` (chat log or one message). Part pickers are re-rendered at view time so HP never lives in the stored message. */
export function refreshLiveTargets(root = globalThis.document) {
  const els = root?.querySelectorAll?.(".sw25-live-targets") ?? [];
  if (!els.length) return 0;
  const tokens = resolveTargetTokens();
  const html = liveTargetsInner(tokens);
  els.forEach((el) => {
    const saved = readSavedPicks(el);
    el.innerHTML = html;
    const card = el.closest?.(".sw25-spellcard, .sw25-sbcast, .sw25-spelldmg, .chat-message, .message, [data-message-id]") ?? el.parentElement;
    if (cardHasHpApply(card ?? el) || cardHasHpApply(el.parentElement)) appendPartPicks(el, tokens, saved);
  });
  return els.length;
}
/** Hooks: fill on render, update when the user selects or targets tokens. */
export function registerLiveTargets() {
  const H = globalThis.Hooks;
  H.on("renderChatMessageHTML", (msg, el) => {
    const root = el?.[0] ?? el;
    // Willpower / Fortitude / Evasion: the roller's own check, never any target line.
    if (msg?.flags?.sw25?.selfCheck || isSelfCheck(msg?.flavor)) { stripTargetUI(root); return; }
    // Plain checks with nothing to apply (e.g. Artificer + Dexterity): no target line, so the
    // current target's chip can never be mistaken for the roller.
    if (!cardUsesTargets(msg?.flags?.sw25)) { root?.querySelectorAll?.(".sw25-live-targets").forEach((el) => el.remove()); return; }
    // Legacy cards: hide the old "choose target" button, show the live line instead.
    root?.querySelectorAll?.('button.chat-target[data-buttontype="target-select"]').forEach((b) => {
      const d = document.createElement("div"); d.className = "sw25-live-targets"; b.replaceWith(d);
    });
    refreshLiveTargets(root);
  });
  let t = null;
  const later = () => { clearTimeout(t); t = setTimeout(() => refreshLiveTargets(), 50); };
  H.on("controlToken", later); H.on("targetToken", later);
}
