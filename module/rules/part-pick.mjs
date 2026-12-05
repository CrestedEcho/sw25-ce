/**
 * sw25-ce: part picker for multi-part stat blocks (PURE, unit-tested).
 * Used by the damage card Apply panel (which part takes the damage / heal), spell/legacy Apply
 * buttons (same control, filled at render time), and the attack card's Evasion button (which part dodges).
 * Parts come from actor.system.sbView.parts.
 *
 * The apply helper takes a LIST of part indexes so a later checkbox UI is a template-only change:
 * partsFromControl() already reads either a <select> (including "All parts") or a checkbox group.
 *
 * HP (current/max) is never baked into a stored chat message. Labels are built at render time per
 * viewer: names only for players, HP included for the GM and the monster's owners (showHp).
 */
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const num = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);
const hpOf = (p) => num(p?.hpValue ?? p?.hp);

/** Sentinel value for "every part" in a <select>. */
export const ALL_PARTS = "all";

/** Parts of an actor's stat block view ([] for PCs / single-part blocks still return their one part). */
export const sbParts = (actor) => actor?.system?.sbView?.parts ?? [];
/** True when the actor is a stat block with more than one part. */
export const isMultiPart = (actor) => !!actor?.system?.sb && sbParts(actor).length > 1;

/**
 * Index to pre-select: `preferred` when it is a valid index; else the core part if it is above 0 HP;
 * else the first part above 0 HP; else the core part (or 0).
 */
export function defaultPart(parts, preferred = null) {
  const list = parts ?? []; if (!list.length) return 0;
  if (preferred === ALL_PARTS || preferred === "all") return defaultPart(list, null);
  if (Array.isArray(preferred)) return defaultPart(list, preferred[0]);
  const p = preferred == null || preferred === "" ? NaN : Number(preferred);
  if (Number.isInteger(p) && p >= 0 && p < list.length) return p;
  const core = Math.max(0, list.findIndex((x) => x?.isCore));
  if (hpOf(list[core]) > 0) return core;
  const alive = list.findIndex((x) => hpOf(x) > 0);
  return alive >= 0 ? alive : core;
}
/** Clamp a stored choice to a valid part index (null when there are no parts). */
export function partIndex(parts, choice) {
  const list = parts ?? []; if (!list.length) return null;
  return defaultPart(list, choice);
}
/** "Head ★" or, when showHp, "Head ★ (HP 12/20)". Default is names only so HP cannot leak into stored HTML. */
export const partLabel = (p, { showHp = false } = {}) => {
  const name = `${p?.name || "Part"}${p?.isCore ? " ★" : ""}`;
  return showHp ? `${name} (HP ${hpOf(p)}/${num(p?.hp)})` : name;
};
/** True for the GM, or a user who owns the actor (the monster's owners). Everyone else must not see HP. */
export function canSeePartHp(user, actor) {
  if (user?.isGM) return true;
  if (actor && typeof actor.testUserPermission === "function" && user && actor.testUserPermission(user, "OWNER")) return true;
  if (actor?.isOwner && (user == null || user === globalThis.game?.user)) return true;
  return false;
}
/** True when the UI choice means every part. */
export function isAllChoice(parts, choice) {
  if (choice === ALL_PARTS || choice === "all") return true;
  const list = parts ?? [];
  return Array.isArray(choice) && list.length > 1 && choice.length === list.length && list.every((_, i) => choice.includes(i));
}
/**
 * Turn a picker value into a list of part indexes (damage / resistance applied separately per index).
 * Accepts "all", a single index, or an array of indexes.
 */
export function partsFromChoice(parts, choice) {
  const list = parts ?? [];
  if (!list.length) return [];
  if (choice === ALL_PARTS || choice === "all") return list.map((_, i) => i);
  if (Array.isArray(choice)) {
    const out = [];
    for (const c of choice) {
      if (c === ALL_PARTS || c === "all") return list.map((_, i) => i);
      const i = Number(c);
      if (Number.isInteger(i) && i >= 0 && i < list.length && !out.includes(i)) out.push(i);
    }
    return out.length ? out : [defaultPart(list)];
  }
  if (choice == null || choice === "") return [defaultPart(list)];
  const i = Number(choice);
  if (Number.isInteger(i) && i >= 0 && i < list.length) return [i];
  return [defaultPart(list)];
}
/**
 * Read the chosen part indexes from a live control. Understands a <select> (value is an index or "all")
 * or a checkbox group (input[name=part] / .sw25-dc-part checkboxes inside .sw25-dc-parts).
 * Swapping the dropdown for checkboxes is a template-only change if the group keeps this markup contract.
 */
export function partsFromControl(el, parts) {
  if (!el) return [];
  const root = el.classList?.contains?.("sw25-dc-parts") ? el : (el.closest?.(".sw25-dc-parts") ?? el);
  const hasBoxes = !!root.querySelector?.('input[type="checkbox"][name="part"], input[type="checkbox"].sw25-dc-part');
  if (hasBoxes) {
    const boxes = [...(root.querySelectorAll?.('input[type="checkbox"][name="part"]:checked, input[type="checkbox"].sw25-dc-part:checked') ?? [])];
    return partsFromChoice(parts, boxes.map((b) => b.value));
  }
  const sel = (root.matches?.("select") || root.tagName === "SELECT") ? root : root.querySelector?.("select.sw25-dc-part, select[name='part']");
  if (sel) return partsFromChoice(parts, sel.value);
  return [];
}
/** <select> for one Apply row (or the Evasion dialog with name="part"). allOption adds "All parts". */
export function partSelectHTML(parts, selected, { id = "", cls = "sw25-dc-part", name = "part", showHp = false, allOption = false, allLabel = "All parts", tip = "Which part this applies to" } = {}) {
  const list = parts ?? [];
  const all = !!allOption && list.length > 1;
  const selAll = all && isAllChoice(list, selected);
  const sel = selAll ? -1 : defaultPart(list, Array.isArray(selected) ? selected[0] : selected);
  let opts = "";
  if (all) opts += `<option value="${ALL_PARTS}"${selAll ? " selected" : ""}>${esc(allLabel)}</option>`;
  opts += list.map((p, i) => `<option value="${i}"${(!selAll && i === sel) ? " selected" : ""}>${esc(partLabel(p, { showHp }))}</option>`).join("");
  return `<select class="${esc(cls)}" name="${esc(name)}"${id ? ` data-id="${esc(id)}"` : ""} data-tooltip="${esc(tip)}">${opts}</select>`;
}
/** Wrapper around the dropdown so a checkbox list can replace the inner control later without changing callers. */
export function partPickerHTML(parts, selected, opts = {}) {
  const id = opts.id ? ` data-id="${esc(opts.id)}"` : "";
  return `<div class="sw25-dc-parts"${id}>${partSelectHTML(parts, selected, { allOption: true, ...opts })}</div>`;
}
/** Part Defense (physical damage). */
export const partDefense = (parts, i) => num((parts ?? [])[i]?.defense);
/**
 * Part choices remembered from Evasion rolls on an attack card: [{tokenId, actorId, part}] (oldest first)
 * -> { [tokenId or "actor-<id>"]: part, ["actor:<id>"]: part }. Later rolls win.
 */
export function partPicksFrom(evasions) {
  const out = {};
  for (const e of evasions ?? []) {
    if (e?.part == null || !Number.isInteger(Number(e.part))) continue;
    if (e.tokenId) out[e.tokenId] = Number(e.part);
    if (e.actorId) { out[`actor:${e.actorId}`] = Number(e.part); out[`actor-${e.actorId}`] = Number(e.part); }
  }
  return out;
}
/** Look up a remembered pick for an Apply row ({id, actorId}). */
export const pickFor = (picks, row) => picks?.[row?.id] ?? (row?.actorId ? picks?.[`actor:${row.actorId}`] : undefined) ?? null;

/**
 * Read live part-picker values from a card root (spell / legacy / damage card).
 * Returns { [tokenId]: "all" | number } for each .sw25-dc-part / .sw25-dc-parts[data-id].
 */
export function partPicksFromRoot(root, tokens = []) {
  const out = {};
  if (!root?.querySelector) return out;
  for (const t of tokens) {
    const id = t?.id; if (!id) continue;
    const wrap = root.querySelector(`.sw25-dc-parts[data-id="${cssAttr(id)}"]`);
    const sel = wrap?.querySelector?.("select.sw25-dc-part") ?? root.querySelector(`select.sw25-dc-part[data-id="${cssAttr(id)}"]`);
    if (wrap && wrap.querySelector?.('input[type="checkbox"][name="part"], input[type="checkbox"].sw25-dc-part')) {
      out[id] = partsFromControl(wrap, sbParts(t.actor));
    } else if (sel) out[id] = sel.value === ALL_PARTS ? ALL_PARTS : Number(sel.value);
  }
  return out;
}
const cssAttr = (s) => String(s ?? "").replace(/\\/g, "\\\\").replace(/"/g, '\\"');
