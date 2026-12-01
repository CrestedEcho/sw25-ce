/* sw25-ce class "Skill checks" picker. PURE: no Foundry globals, so it is unit-tested (tests/class-grants.test.mjs).
 * Edits the same list the character sheet reads (class-pick.mjs classSkillsOf -> skill-checks.mjs grantsOf):
 *   [{package:"technique", checks:["first-aid","conceal"]}, ...]
 * Only whole-pack entries ({package: <skill pack>, checks:[...]} with no limit) are managed here. Everything else is
 * carried through untouched: combat entries ({check:"accuracy"}), skipped packages (multi-section-checks), bare
 * single-check packages, entries with a limit, and excluded checks (initiative) inside a pack. Raw check strings with
 * suffixes ("disable-device*", "x(limit)") are kept as long as their id stays ticked.
 * Data-driven: the packs, abilities and checks come from PACKAGE_ABILITY and the shipped catalog, never class names. */
import { PACKAGE_ABILITY, GROUP_ORDER, EXCLUDE_CHECKS, parseCheckId, grantsOf } from "./skill-checks.mjs";

/** The skill packs the picker offers, in sheet order: [{id, ability}]. */
export const PICKER_PACKS = GROUP_ORDER.filter((p) => PACKAGE_ABILITY[p]).map((p) => ({ id: p, ability: PACKAGE_ABILITY[p] }));
const PACK_IDS = PICKER_PACKS.map((p) => p.id);

const clone = (v) => JSON.parse(JSON.stringify(v ?? null));
const asList = (l) => (Array.isArray(l) ? l : []);
const isManaged = (e) => !!e && typeof e === "object" && !e.check && PACK_IDS.includes(e.package) && Array.isArray(e.checks) && !e.limit;
const rawId = (raw) => parseCheckId(raw).id;

/** Ids of one pack in the catalog (minus excluded checks such as initiative), in catalog order. */
export function packChecks(catalog, pkg, { exclude = EXCLUDE_CHECKS } = {}) {
  return (catalog ?? []).filter((c) => c.group === pkg && !exclude.includes(c.id)).map((c) => c.id);
}

/** Checks a pack block shows: its catalog checks plus any extra (homebrew) ids already in the entry. */
function blockIds(entry, catalog, exclude) {
  const ids = packChecks(catalog, entry.package, { exclude });
  for (const raw of entry.checks) { const id = rawId(raw); if (id && !exclude.includes(id) && !ids.includes(id)) ids.push(id); }
  return ids;
}
const visibleCount = (entry, exclude) => entry.checks.filter((raw) => !exclude.includes(rawId(raw))).length;
/** An entry is shown as a pack block when it has visible checks, or has nothing at all (a freshly emptied pack). */
const isShown = (entry, exclude) => isManaged(entry) && (visibleCount(entry, exclude) > 0 || entry.checks.length === 0);

/** Picker state from a classSkills list (pass the EFFECTIVE list, i.e. classSkillsOf(item), so core classes show their grants). */
export function buildGrantsState(classSkills, { catalog = [], exclude = EXCLUDE_CHECKS } = {}) {
  const list = asList(classSkills);
  const packs = [];
  list.forEach((e, index) => {
    if (!isShown(e, exclude)) return;
    const have = new Set(e.checks.map(rawId));
    packs.push({ index, package: e.package, ability: PACKAGE_ABILITY[e.package], checks: blockIds(e, catalog, exclude).map((id) => ({ id, on: have.has(id) })) });
  });
  const used = new Set(packs.map((p) => p.package));
  const available = PACK_IDS.filter((p) => !used.has(p));
  return {
    enabled: packs.length > 0,
    packs,
    // packages a block may switch to: its own plus the unused ones
    options: packs.map((p) => PACK_IDS.filter((x) => x === p.package || !used.has(x))),
    canAdd: available.length > 0,
    granted: grantedIds(list, { exclude }),
  };
}

/** Distinct checks the class grants on the character sheet (for the read-only "Grants: ..." line), excluding combat/initiative. */
export function grantedIds(classSkills, { exclude = EXCLUDE_CHECKS } = {}) {
  const out = [];
  for (const g of grantsOf(asList(classSkills))) if (!exclude.includes(g.id) && !out.includes(g.id)) out.push(g.id);
  return out;
}

/** Rebuild an entry's check list for a package: keep hidden (excluded) raw strings, keep suffixed raws whose id is still wanted, append the rest. */
function rebuildChecks(oldChecks, wanted, order, exclude) {
  const want = new Set(wanted);
  const out = [];
  const seen = new Set();
  for (const raw of oldChecks) {
    const id = rawId(raw);
    if (exclude.includes(id)) out.push(raw);
    else if (want.has(id) && !seen.has(id)) { out.push(raw); seen.add(id); }
  }
  for (const id of order) if (want.has(id) && !seen.has(id)) { out.push(id); seen.add(id); }
  return out;
}

/**
 * Apply one picker action to a classSkills list and return the NEW list (the input is not changed).
 * actions: {type:"toggle-box", on} | {type:"add-pack", package?} | {type:"remove-pack", index} |
 *          {type:"set-package", index, package} | {type:"toggle-check", index, id, on}
 * `index` is the entry's position in the list (as given by buildGrantsState).
 */
export function applyGrantsEdit(classSkills, action, { catalog = [], exclude = EXCLUDE_CHECKS } = {}) {
  const list = clone(asList(classSkills));
  const strip = (i) => { // drop a pack's visible checks; keep the entry only if hidden checks remain
    const e = list[i];
    e.checks = rebuildChecks(e.checks, [], [], exclude);
    if (e.checks.length === 0) list.splice(i, 1);
  };
  switch (action?.type) {
    case "toggle-box": {
      if (!action.on) {
        for (let i = list.length - 1; i >= 0; i--) if (isShown(list[i], exclude)) strip(i);
        return list;
      }
      return list.some((e) => isShown(e, exclude)) ? list : addPack(list, null, catalog, exclude);
    }
    case "add-pack": return addPack(list, action.package ?? null, catalog, exclude);
    case "remove-pack": {
      if (isShown(list[action.index], exclude)) strip(action.index);
      return list;
    }
    case "set-package": {
      const e = list[action.index];
      if (!isShown(e, exclude) || !PACK_IDS.includes(action.package) || action.package === e.package) return list;
      if (list.some((o, i) => i !== action.index && isShown(o, exclude) && o.package === action.package)) return list;
      const ids = packChecks(catalog, action.package, { exclude });
      e.package = action.package;
      e.checks = rebuildChecks(e.checks, ids, ids, exclude); // a new pack starts with all of its checks ticked
      return list;
    }
    case "toggle-check": {
      const e = list[action.index];
      if (!isShown(e, exclude) || exclude.includes(action.id)) return list;
      const ids = blockIds(e, catalog, exclude);
      const on = new Set(e.checks.map(rawId));
      if (action.on) on.add(action.id); else on.delete(action.id);
      e.checks = rebuildChecks(e.checks, ids.filter((id) => on.has(id)), ids, exclude);
      return list;
    }
    default: return list;
  }
}

function addPack(list, pkg, catalog, exclude) {
  const used = new Set(list.filter((e) => isShown(e, exclude)).map((e) => e.package));
  const p = pkg ?? PACK_IDS.find((x) => !used.has(x));
  if (!p || !PACK_IDS.includes(p) || used.has(p)) return list;
  const ids = packChecks(catalog, p, { exclude });
  // a package entry that only holds hidden checks (e.g. initiative) is extended rather than duplicated
  const hidden = list.find((e) => isManaged(e) && e.package === p && !isShown(e, exclude));
  if (hidden) hidden.checks = rebuildChecks(hidden.checks, ids, ids, exclude);
  else list.push({ package: p, checks: ids });
  return list;
}

const escHtml = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

/**
 * HTML for the class sheet's "Skill checks" section (pure string; the sheet wires the data-act attributes).
 * labels: { box, pick, pack, remove, add, grants, none, packName(pkgId), check(id) }. Not editable -> one read-only line.
 */
export function renderGrantsHtml(state, labels, { editable = true } = {}) {
  const e = escHtml;
  if (!editable) {
    const names = state.granted.map((id) => e(labels.check(id))).join(", ");
    return `<p class="sw-grants-line"><b>${e(labels.grants)}:</b> ${names || `<i>${e(labels.none)}</i>`}</p>`;
  }
  let h = `<label class="sw-grants-box"><input type="checkbox" data-act="box" ${state.enabled ? "checked" : ""}> ${e(labels.box)}</label>`;
  if (!state.enabled) {
    h += `<div class="sw-grants-off"><select disabled><option>${e(labels.pick)}</option></select></div>`;
    return h;
  }
  state.packs.forEach((p, n) => {
    const opts = state.options[n].map((id) => `<option value="${e(id)}" ${id === p.package ? "selected" : ""}>${e(labels.packName(id))}</option>`).join("");
    const cbs = p.checks.map((c) => `<label class="sw-grants-check"><input type="checkbox" data-act="check" data-index="${p.index}" data-id="${e(c.id)}" ${c.on ? "checked" : ""}> ${e(labels.check(c.id))}</label>`).join("");
    h += `<div class="sw-grants-pack"><div class="sw-grants-head"><b>${e(labels.pack)}</b> <select data-act="package" data-index="${p.index}">${opts}</select>`
      + `<a class="sw-grants-remove" data-act="remove" data-index="${p.index}">&#10005; ${e(labels.remove)}</a></div><div class="sw-grants-checks">${cbs}</div></div>`;
  });
  if (state.canAdd) h += `<a class="sw-grants-add" data-act="add">+ ${e(labels.add)}</a>`;
  return h;
}
