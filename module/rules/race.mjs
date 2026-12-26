/**
 * ce.21 F1: Race items.
 * Dropping a race on a character sets the race name, fills the A-F creation dice FORMULAS (never rolls them),
 * adds the race's abilities as linked cards (enhanced Lv6/Lv11 cards stay inactive until that adventurer level),
 * and keeps languages / restricted classes as plain text. Dropping another race replaces everything the old one added;
 * deleting the race removes it. Players roll each score with the per-score buttons (or Roll all A-F); results post
 * to chat and fill that score. Manual entry is still possible in edit mode.
 */
export const ABIL_KEYS = ["dex", "agi", "str", "vit", "int", "mnd"];
export const ABIL_LETTERS = { dex: "A", agi: "B", str: "C", vit: "D", int: "E", mnd: "F" };
const FLAG = "sw25-ce";

/** "2d" -> "2d6", "1d+3" -> "1d6+3"; already-sized dice kept; blank stays blank. */
export function diceFormula(s) {
  const t = String(s ?? "").trim().toLowerCase().replace(/\s+/g, "");
  if (!t) return "";
  return t.replace(/(\d*)d(?!\d)/g, (_, n) => `${n || 1}d6`);
}

/** Linked entries of a race (racial abilities at level 1, enhanced ones at their level), cleaned up. */
export function raceLinks(sys = {}) {
  const norm = (list, def) => (Array.isArray(list) ? list : Object.values(list ?? {}))
    .filter((e) => e && (e.uuid || e.name))
    .map((e) => ({ uuid: e.uuid ?? "", name: e.name ?? "", level: Math.max(1, Number(e.level) || def), enhanced: def > 1 || Number(e.level) > 1 }));
  return [...norm(sys.abilities, 1), ...norm(sys.enhanced, 6)];
}

/** Starting gear/items granted by a race on drop (e.g. Diablo Core, Eye of Stone, Magitech Angel gear). */
export function raceStartingItems(sys = {}) {
  const list = Array.isArray(sys?.startingItems) ? sys.startingItems : Object.values(sys?.startingItems ?? {});
  return list
    .filter((e) => e && (e.uuid || e.name))
    .map((e) => ({ uuid: String(e.uuid ?? "").trim(), name: String(e.name ?? "").trim() }));
}

/** Actor update for a race drop: name and dice formulas only (scores are never touched). */
export function raceActorUpdate(race) {
  const u = { "system.race": race?.name ?? "" };
  const dice = race?.system?.dice ?? {};
  for (const k of ABIL_KEYS) u[`system.abilities.${k}.dice`] = String(dice[k] ?? "").trim();
  return u;
}
/** Actor update clearing what a race set (only if that race is still the one named). */
export function raceClearUpdate(actor, race) {
  if ((actor?.system?.race ?? "") !== (race?.name ?? "")) return null;
  const u = { "system.race": "" };
  for (const k of ABIL_KEYS) u[`system.abilities.${k}.dice`] = "";
  return u;
}

/** Item data for one linked card on the actor. `src` is the linked item's data or null (then a description-only card). */
export function raceCardData(src, link, raceId, raceName) {
  const base = src ? JSON.parse(JSON.stringify(src)) : { name: link.name || "Racial ability", type: "raceability", system: { description: "" } };
  delete base._id;
  base.system ??= {};
  if (base.type === "raceability" && !base.system.race) base.system.race = raceName ?? "";
  base.flags ??= {};
  base.flags[FLAG] = { ...(base.flags[FLAG] ?? {}), fromRace: raceId, raceLevel: link.level, ...(link.uuid ? { raceLink: link.uuid } : {}) };
  return base;
}

export const raceOf = (item) => item?.flags?.[FLAG]?.fromRace ?? item?.getFlag?.(FLAG, "fromRace") ?? null;
export const raceLevelOf = (item) => Number(item?.flags?.[FLAG]?.raceLevel ?? item?.getFlag?.(FLAG, "raceLevel")) || 1;
export const isRaceStartingItem = (item) => Boolean(item?.flags?.[FLAG]?.raceStartingItem ?? item?.getFlag?.(FLAG, "raceStartingItem"));

/** Item data for one starting item granted by a race. Returns null if the source item could not be resolved. */
export function raceStartingItemData(src, link, raceId) {
  if (!src) return null;
  const base = JSON.parse(JSON.stringify(src));
  delete base._id;
  base.flags ??= {};
  base.flags[FLAG] = { ...(base.flags[FLAG] ?? {}), fromRace: raceId, raceStartingItem: true, ...(link?.uuid ? { raceLink: link.uuid } : {}) };
  return base;
}
/** Ids of cards a given race added. */
export function raceCardIds(items, raceId) {
  return [...(items ?? [])].filter((i) => raceId && raceOf(i) === raceId).map((i) => i.id ?? i._id);
}
/** An enhanced card is active once adventurer level reaches its level (a blank level counts as 1). */
export function raceCardActive(item, adv) {
  return raceLevelOf(item) <= Math.max(1, Number(adv) || 0);
}

/**
 * Fallback resolver for a racial ability link when its stored UUID fails to resolve
 * (e.g. pack moved from `sw25-ce` to `sw25-ce-content` or a world compendium).
 * Checks matching Item compendiums by document ID first, then by name (+ race), then world items.
 */
export async function resolveRaceLink(link, raceName = "", { resolve = (u) => globalThis.fromUuid?.(u), gameRef = globalThis.game } = {}) {
  if (link?.uuid) {
    try {
      const doc = await resolve(link.uuid);
      if (doc) return doc.toObject?.() ?? doc;
    } catch { /* fall through to pack/name lookup */ }
  }
  const m = /^Compendium\.[^.]+\.([^.]+)\.Item\.([^.]+)$/.exec(String(link?.uuid ?? ""));
  const wantPack = m?.[1]?.toLowerCase() ?? "";
  const wantId = m?.[2] ?? "";
  const wantName = String(link?.name ?? "").trim().toLowerCase();
  const wantRace = String(raceName ?? "").trim().toLowerCase();

  const packs = [...(gameRef?.packs ?? [])].filter((pk) => pk?.documentName === "Item");
  // Prioritize packs whose name matches the UUID's pack name, then any pack with "race" in its id/name
  const ranked = [
    ...packs.filter((pk) => wantPack && String(pk.metadata?.name ?? "").toLowerCase() === wantPack),
    ...packs.filter((pk) => (!wantPack || String(pk.metadata?.name ?? "").toLowerCase() !== wantPack) && /race/i.test(`${pk.collection ?? ""} ${pk.metadata?.name ?? ""}`)),
  ];

  for (const pk of ranked) {
    try {
      if (wantId) {
        const byId = await pk.getDocument?.(wantId);
        if (byId) return byId.toObject?.() ?? byId;
      }
      if (wantName) {
        const idx = (await pk.getIndex?.({ fields: ["type", "system.race"] })) ?? pk.index ?? [];
        const entries = [...idx].filter((e) => String(e?.name ?? "").trim().toLowerCase() === wantName);
        const pick = entries.find((e) => wantRace && String(e?.system?.race ?? "").trim().toLowerCase() === wantRace)
          ?? entries.find((e) => e?.type === "raceability")
          ?? entries[0];
        if (pick?._id) {
          const doc = await pk.getDocument?.(pick._id);
          if (doc) return doc.toObject?.() ?? doc;
        }
      }
    } catch { /* keep searching */ }
  }

  if (wantName && gameRef?.items) {
    const items = [...gameRef.items].filter((i) => i?.type === "raceability" && String(i.name ?? "").trim().toLowerCase() === wantName);
    const pick = items.find((i) => wantRace && String(i.system?.race ?? "").trim().toLowerCase() === wantRace) ?? items[0];
    if (pick) return pick.toObject?.() ?? pick;
  }
  return null;
}

/**
 * Resolve a race startingItem link by UUID, falling back to Item compendiums (matching pack name first, then any Item pack)
 * and world items by ID or exact name so starting gear survives pack renames.
 */
export async function resolveStartingItem(link, { resolve = (u) => globalThis.fromUuid?.(u), gameRef = globalThis.game } = {}) {
  if (link?.uuid) {
    try {
      const doc = await resolve(link.uuid);
      if (doc) return doc.toObject?.() ?? doc;
    } catch { /* fall through to pack/name lookup */ }
  }
  const m = /^Compendium\.[^.]+\.([^.]+)\.Item\.([^.]+)$/.exec(String(link?.uuid ?? ""));
  const wantPack = m?.[1]?.toLowerCase() ?? "";
  const wantId = m?.[2] ?? "";
  const wantName = String(link?.name ?? "").trim().toLowerCase();

  const packs = [...(gameRef?.packs ?? [])].filter((pk) => pk?.documentName === "Item");
  const ranked = [
    ...packs.filter((pk) => wantPack && String(pk.metadata?.name ?? "").toLowerCase() === wantPack),
    ...packs.filter((pk) => !wantPack || String(pk.metadata?.name ?? "").toLowerCase() !== wantPack),
  ];

  for (const pk of ranked) {
    try {
      if (wantId) {
        const byId = await pk.getDocument?.(wantId);
        if (byId) return byId.toObject?.() ?? byId;
      }
      if (wantName) {
        const idx = (await pk.getIndex?.({ fields: ["type"] })) ?? pk.index ?? [];
        const pick = [...idx].find((e) => String(e?.name ?? "").trim().toLowerCase() === wantName);
        if (pick?._id) {
          const doc = await pk.getDocument?.(pick._id);
          if (doc) return doc.toObject?.() ?? doc;
        }
      }
    } catch { /* keep searching */ }
  }

  if (wantName && gameRef?.items) {
    const pick = [...gameRef.items].find((i) => String(i?.name ?? "").trim().toLowerCase() === wantName);
    if (pick) return pick.toObject?.() ?? pick;
  }
  return null;
}

/** Apply a race that is now owned by `actor`: replace any other race (and its cards), set name + dice, add cards. */
export async function applyRace(actor, race, { resolve = (u) => globalThis.fromUuid?.(u), gameRef = globalThis.game } = {}) {
  const others = actor.items.filter((i) => i.type === "race" && i.id !== race.id);
  const del = [...others.map((o) => o.id), ...others.flatMap((o) => raceCardIds(actor.items, o.id)), ...raceCardIds(actor.items, race.id)];
  if (del.length) await actor.deleteEmbeddedDocuments("Item", del, { sw25RaceSwap: true });
  await actor.update(raceActorUpdate(race));
  const cards = [];
  for (const link of raceLinks(race.system)) {
    const src = await resolveRaceLink(link, race.name, { resolve, gameRef });
    cards.push(raceCardData(src, link, race.id, race.name));
  }
  for (const entry of raceStartingItems(race.system)) {
    const src = await resolveStartingItem(entry, { resolve, gameRef });
    const data = raceStartingItemData(src, entry, race.id);
    if (data) cards.push(data);
    else console.warn?.(`sw25-ce | race starting item not found: ${entry.name || entry.uuid}`);
  }
  if (cards.length) await actor.createEmbeddedDocuments("Item", cards, { sw25RaceCards: true });
  return cards.length;
}
/** The race was deleted: remove its cards and clear the name / dice it set. */
export async function removeRace(actor, race) {
  const ids = raceCardIds(actor.items, race.id).filter((id) => actor.items.get(id));
  if (ids.length) await actor.deleteEmbeddedDocuments("Item", ids, { sw25RaceSwap: true });
  const u = raceClearUpdate(actor, race);
  if (u) await actor.update(u);
}

/** Roll one creation score (player-initiated): post to chat, fill that score's A-F value. */
export async function rollAbilityScore(actor, key, { RollCls = globalThis.Roll, Chat = globalThis.ChatMessage } = {}) {
  const ab = actor?.system?.abilities?.[key];
  const formula = diceFormula(ab?.dice);
  if (!formula) return null;
  const roll = await new RollCls(formula).evaluate();
  await roll.toMessage({ speaker: Chat?.getSpeaker?.({ actor }), flavor: `${actor.name}: creation roll ${ABIL_LETTERS[key]} (${ab.dice})` });
  await actor.update({ [`system.abilities.${key}.valuebase`]: roll.total });
  return roll.total;
}
export async function rollAllScores(actor, opts) {
  const out = {};
  for (const k of ABIL_KEYS) if (diceFormula(actor?.system?.abilities?.[k]?.dice)) out[k] = await rollAbilityScore(actor, k, opts);
  return out;
}

export function registerRaceHooks() {
  Hooks.on("createItem", (item, options, userId) => {
    if (item.type !== "race" || options?.sw25SkipRaceApply || userId !== game.user.id || item.parent?.documentName !== "Actor") return;
    applyRace(item.parent, item).catch((e) => { console.error("sw25-ce | race drop failed", e); ui.notifications?.error(`SW2.5: race drop failed: ${e.message}`); });
  });
  Hooks.on("deleteItem", (item, options, userId) => {
    if (item.type !== "race" || options?.sw25RaceSwap || userId !== game.user.id || item.parent?.documentName !== "Actor") return;
    removeRace(item.parent, item).catch((e) => console.error("sw25-ce | race removal failed", e));
  });
}

/** Race item sheet view data. */
export function raceSheetData(sys = {}) {
  const labels = { dex: "Dex", agi: "Agi", str: "Str", vit: "Vit", int: "Int", mnd: "Mnd" };
  const list = (l) => (Array.isArray(l) ? l : Object.values(l ?? {})).map((e, idx) => ({ ...e, idx }));
  return {
    raceDice: ABIL_KEYS.map((key) => ({ key, letter: ABIL_LETTERS[key], label: labels[key], value: sys.dice?.[key] ?? "" })),
    raceAbilities: list(sys.abilities),
    raceEnhanced: list(sys.enhanced),
    raceStartingItems: list(sys.startingItems),
    racePortraits: racePortraits(sys),
  };
}
/** Default portrait paths a race bundle points at: assets/sw25-content/races/<slug>-m.webp / -f.webp. */
export const RACE_PORTRAIT_DIR = "assets/sw25-content/races";
export const racePortraitPath = (slug, sex) => (slug ? `${RACE_PORTRAIT_DIR}/${slug}-${sex === "female" ? "f" : "m"}.webp` : "");
/** Up to two example portraits (male, female; either optional). Blank paths are left out; a missing file is hidden by the sheet. */
export function racePortraits(sys = {}) {
  const p = sys.portraits ?? {};
  return [["male", "SW25.RaceItem.Male"], ["female", "SW25.RaceItem.Female"]]
    .map(([key, label]) => ({ key, label, src: String(p[key] ?? "").trim() }))
    .filter((x) => x.src);
}
/** Hide portraits whose file is missing (graceful fallback): marks the frame .missing so CSS shows a placeholder. */
export function hideMissingPortraits(root) {
  const el = root?.[0] ?? root; if (!el?.querySelectorAll) return;
  for (const img of el.querySelectorAll(".sw-race-portrait img")) {
    const miss = () => img.closest(".sw-race-portrait")?.classList.add("missing");
    if (img.complete && img.naturalWidth === 0) miss(); else img.addEventListener("error", miss, { once: true });
  }
}
/** New list after linking a dropped item (no duplicates by uuid). Enhanced links default to level 6. */
export function addRaceLink(list, { uuid, name }, which = "abilities") {
  const cur = Array.isArray(list) ? [...list] : Object.values(list ?? {});
  if (!uuid || cur.some((e) => e.uuid === uuid)) return cur;
  const next = which === "enhanced" ? (cur.some((e) => Number(e.level) === 6) ? 11 : 6) : 1;
  cur.push({ uuid, name: name ?? "", level: next });
  return cur;
}
