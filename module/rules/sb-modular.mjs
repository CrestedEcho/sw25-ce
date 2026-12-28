/** Stat-block libraries: loot references and owned spell/ability classification.
 * Helpers are pure; the Foundry UI owns document updates. No actor inventory or
 * compendium document is changed when authoring/rolling loot.
 */
import { parseLootRange } from "./sb-play.mjs";
import { nativeActivationLabel } from "./spell-activation.mjs";

export const LOOT_ITEM_TYPES = Object.freeze(["item", "consumable", "weapon", "armor", "accessory"]);
export const STATBLOCK_ABILITY_TYPES = Object.freeze([
  "combatability", "monsterability", "otherfeature", "raceability", "action",
  "enhancearts", "magicalsong", "ridingtrick", "alchemytech", "phasearea", "tactics",
  "infusion", "barbarousskill", "essenceweave",
]);
const TYPE_LABELS = {
  combatability: "Combat feat", monsterability: "Monster ability", raceability: "Racial ability",
  otherfeature: "Feature", action: "Action", enhancearts: "Enhancer", magicalsong: "Bard",
  ridingtrick: "Rider", alchemytech: "Alchemy", phasearea: "Geomancer", tactics: "Tactician",
  infusion: "Heritor", barbarousskill: "Barbarous ability", essenceweave: "Dark Hunter",
};
export const isStatBlockAbility = item => STATBLOCK_ABILITY_TYPES.includes(item?.type);
export const isLootItem = item => LOOT_ITEM_TYPES.includes(item?.type);
export function acceptsLibraryItem(kind, item) {
  if (kind === "loot") return isLootItem(item);
  if (kind === "spells") return item?.type === "spell";
  if (kind === "abilities") return isStatBlockAbility(item);
  return false;
}

export function abilityRows(items = [], gmMap = {}) {
  return Array.from(items).filter(isStatBlockAbility).map(i => {
    const id = i.id ?? i._id; const timing = nativeActivationLabel(i);
    return {
      id, name: i.name, img: i.img, kind: TYPE_LABELS[i.type] ?? i.type, timing,
      gmOnly: gmMap[id] !== false, passive: /passive/i.test(timing),
      // A PC feat item is a reference on an NPC/monster: it does not automatically
      // modify section stats. Never fabricate an attack or spend resources from it.
      caution: i.type === "combatability" ? "Reference feat. Apply its conditions and effects manually."
        : "Reference ability. Resolve its timing, cost and effects manually.",
    };
  });
}
export const lootArray = raw => structuredClone(Array.isArray(raw) ? raw : Object.values(raw ?? {}));
const trim = v => String(v ?? "").trim();
const money = v => v !== "" && v != null && Number.isFinite(Number(v)) && Number(v) >= 0 ? Number(v) : null;
const validBound = v => v != null && v !== "" && Number.isFinite(Number(v));

/** Strict authored range (legacy parsing stays available for existing data). */
export function authoredRange(text) {
  const value = trim(text).replace(/[～〜~–—]/g, "-").replace(/\s/g, "");
  if (!/^(?:always|自動|\d+(?:-\d+|\+|-|以上)?|-\d+)$/i.test(value)) return null;
  const r = parseLootRange(value, {});
  if (!r || (!r.always && (r.min > r.max || r.min < 0 && Number.isFinite(r.min) || r.max < 0))) return null;
  return {
    roll: r.always ? "Always" : value, always: r.always,
    min: Number.isFinite(r.min) ? r.min : null, max: Number.isFinite(r.max) ? r.max : null,
  };
}

/** Quantity is explicit per drop, not embedded in the legacy printed loot name.
 * Safe die syntax only, bounded integer coefficients; blank means keep old text.
 */
export function parseLootQuantity(value) {
  const q = trim(value).toLowerCase().replace(/\s+/g, "");
  if (!q) return { raw: "", kind: "legacy", value: 1 };
  if (/^\d{1,3}$/.test(q)) {
    const n = Number(q);
    return n >= 1 && n <= 999 ? { raw: q, kind: "fixed", value: n } : null;
  }
  const m = q.match(/^(\d{1,2})d(\d{1,3})?(?:([+-])(\d{1,3}))?$/);
  if (!m) return null;
  const dice = Number(m[1]), sides = Number(m[2] || 6), add = Number(m[4] || 0)*(m[3] === "-" ? -1 : 1);
  if (dice < 1 || dice > 20 || sides < 2 || sides > 100 || dice + add < 0) return null;
  const formula = `${dice}d${sides}${add ? (add > 0 ? "+" : "")+add : ""}`;
  return { raw: q, kind: "dice", formula };
}

export function lootFromItem(item) {
  if (!isLootItem(item)) return null;
  // Compendium loot names often include ", 150G" or repeated quantity prose;
  // keep the document itself intact and treat price/quantity as encounter data.
  const price = money(item.system?.price);
  return { roll: "Always", min: null, max: null, always: true,
    item: trim(item.name), price, materialCard: trim(item.flags?.["sw25-ce"]?.data?.materialCard), uuid: item.uuid ?? "", img: item.img ?? "", quantity: "1" };
}
export function editLootRow(previous = {}, fields = {}) {
  const item = trim(fields.item ?? previous.item);
  const priceText = trim(fields.price ?? previous.price);
  const qty = parseLootQuantity(fields.quantity ?? previous.quantity);
  const range = authoredRange(fields.roll ?? previous.roll);
  if (!item) return { ok: false, reason: "Enter a loot name." };
  if (!range) return { ok: false, reason: "Enter Always, 2–6, 7+, or an exact roll." };
  if (priceText && money(priceText) == null) return { ok: false, reason: "Enter a nonnegative unit price." };
  if (!qty) return { ok: false, reason: "Quantity must be a positive integer or a small dice expression (e.g. 1d, 2d6+1)." };
  return { ok: true, row: {
    ...previous, ...range, item, price: money(priceText), materialCard: trim(fields.materialCard ?? previous.materialCard),
    quantity: qty.raw,
  } };
}

/** Use explicit authored range and quantity on new rows, and never overwrite or
 * infer quantity from older names (e.g. 'Gem x 1d'). */
export function lootRowView(row, index, resolved = null) {
  // Own explicit range is shown as authored. Legacy flags/fields remain valid.
  const r = effectiveRange(row);
  const range = r?.always ? "Always" : trim(row.roll) || [row.min, row.max].filter(validBound).join("–");
  const qty = parseLootQuantity(row.quantity);
  return {
    ...row, i: index, range: range || "—", quantityLabel: qty?.raw || "As listed",
    name: row.item || "Unnamed loot", priceLabel: row.price == null || row.price === "" ? "—" : `${row.price} G`,
    uuid: resolved?.uuid ?? row.uuid ?? "", img: resolved?.img ?? row.img ?? "icons/svg/item-bag.svg",
    missingSource: !!row.uuid && !resolved, linked: !!resolved,
  };
}

/** Preserve old loot rows including legacy fields, however explicit authored
 * records use their textual range rather than a stale numeric fallback. */
function effectiveRange(r) {
  const fallback = {...r};
  if (!validBound(r.min)) delete fallback.min;
  if (!validBound(r.max)) delete fallback.max;
  return r.quantity !== undefined ? authoredRange(r.roll) ?? parseLootRange(r.roll, fallback) : parseLootRange(r.roll, fallback);
}
export function lootRowsForRoll(rows, total) {
  return lootArray(rows).flatMap(r => {
    const rg = effectiveRange(r);
    return rg && (rg.always || (total >= (rg.min ?? -Infinity) && total <= (rg.max ?? Infinity))) ? [{...r,always:rg.always}] : [];
  });
}

export function embeddedCopySource(item) {
  const data = structuredClone(item.toObject ? item.toObject() : item);
  delete data._id; delete data.id; delete data.uuid; delete data.folder; delete data.sort;
  // Embedded reference items must never silently grant PC passive transfer effects.
  // Preserve the effect templates for inspection / explicit spell application.
  if (Array.isArray(data.effects)) data.effects = data.effects.map(e => e.transfer ? {...e,transfer:false} : e);
  if (item.uuid?.startsWith("Compendium.")) {
    data.flags ??= {};
    data.flags.core = { ...(data.flags.core ?? {}), sourceId: item.uuid };
    data._stats = { ...(data._stats ?? {}), compendiumSource: item.uuid };
  }
  return data;
}
export const existingAbilityCopy = (items, source) => Array.from(items).find(i =>
  i.type === source.type && (i.name === source.name || (source.uuid && (i._stats?.compendiumSource ?? i.flags?.core?.sourceId) === source.uuid)));

/** Preferred installed spell packs preserve world's curated copy then module
 * catalog, falling back to the historical system pack. Other spell packs can
 * still be searched by the explicit Item picker; don't pull unrelated packs. */
export function preferredSpellPacks(packs, systemId = "sw25-ce") {
  const wanted = ["world.sw-spells", systemId.endsWith("-test") ? "sw25-compendium-test.sw-spells" : "sw25-compendium.sw-spells", `${systemId}.sw25-spells`];
  const all = Array.from(packs?.values?.() ?? packs ?? []);
  return wanted.map(key => all.find(p => (p.collection ?? p.metadata?.id) === key && p.visible !== false)).filter(Boolean);
}

export function itemPackEntries(packs) {
  return Array.from(packs?.values?.() ?? packs ?? []).filter(p => p.visible !== false && (p.documentName ?? p.metadata?.type) === "Item");
}
