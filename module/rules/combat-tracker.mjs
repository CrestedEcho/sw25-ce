/**
 * sw25-ce side-based combat tracker (hooks + DOM only). It decorates Foundry's own CombatTracker through its render
 * hook and never replaces it: core turn/round arrows, the turn marker and highlight modules keep working because
 * combat.turn / combat.round stay authoritative. Pure logic lives in combat-sides.mjs.
 */
import * as CSD from "./combat-sides.mjs";
import { initiativeModel, rollInitiativeButton } from "../sheets/skill-check-ui.mjs";

const SYS = "sw25-ce";
const loc = (k, fb, data) => {
  const i = globalThis.game?.i18n;
  let t = i?.has?.(k) ? i.localize(k) : fb;
  if (data) t = String(t).replace(/\{(\w+)\}/g, (m, x) => data[x] ?? m);
  return t;
};
const esc = (s) => foundry.utils.escapeHTML?.(String(s ?? "")) ?? String(s ?? "").replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const K = "SW25.V2.SideCombat.";
const setting = (key, fb) => { try { return game.settings.get(SYS, key); } catch (e) { return fb; } };
const isActiveGM = () => game.user?.isGM && game.user.id === game.users.activeGM?.id;

/* ---------------- sides and entries ---------------- */

/** Party (player-owned or friendly token) or Enemy (hostile, neutral, secret). */
export function combatantSide(c) {
  const forced = c?.flags?.[SYS]?.side;
  if (forced === CSD.PARTY || forced === CSD.ENEMY) return forced;
  let playerOwned = false, disposition = null;
  try { playerOwned = !!c.actor?.hasPlayerOwner; } catch (e) { /* actors not ready */ }
  try { disposition = c.token?.disposition ?? null; } catch (e) { /* token not ready */ }
  return CSD.sideOf({ playerOwned, disposition });
}

/** combat.turns as plain entries for the pure helpers. doneId: treat this one as done too (it is ending its turn). */
export function turnEntries(combat, { doneId = null } = {}) {
  return (combat.turns ?? []).map((c) => ({
    id: c.id, side: combatantSide(c), name: c.name, defeated: !!c.isDefeated,
    done: c.id === doneId || CSD.isDone(c.flags?.[SYS]?.doneRound, combat.round),
  }));
}

export const combatMode = (combat) => CSD.normMode(combat?.flags?.[SYS]?.mode ?? setting("combatModeDefault", "simplified"));
const modeLabel = (m) => loc(`${K}Mode.${m}`, m);
const sideLabel = (s) => (s === CSD.ENEMY ? loc(`${K}Enemies`, "Enemies") : loc(`${K}Party`, "Party"));

/* ---------------- settings ---------------- */

export function registerCombatTrackerSettings() {
  game.settings.register(SYS, "combatModeDefault", {
    name: `${K}SettingMode`, hint: `${K}SettingModeHint`, scope: "world", config: true, type: String,
    choices: Object.fromEntries(CSD.MODES.map((m) => [m, `${K}Mode.${m}`])), default: "simplified",
  });
  game.settings.register(SYS, "combatNotice", {
    name: `${K}SettingNotice`, hint: `${K}SettingNoticeHint`, scope: "world", config: true, type: Boolean, default: true,
  });
  game.settings.register(SYS, "hideCombatNotice", {
    name: `${K}SettingHideNotice`, hint: `${K}SettingHideNoticeHint`, scope: "client", config: true, type: Boolean, default: false,
  });
}

/* ---------------- start-of-combat notice ---------------- */

export async function postCombatNotice(combat) {
  if (!setting("combatNotice", true)) return null;
  const mode = combat.flags?.[SYS]?.mode ? combatMode(combat) : CSD.normMode(setting("combatModeDefault", "simplified"));
  const where = combat.scene?.name ?? game.scenes?.viewed?.name ?? "";
  const counts = { party: 0, enemy: 0 };
  for (const c of combat.combatants) if (!c.hidden) counts[combatantSide(c)]++;
  const fl = (s) => CSD.frontlineMinimum(counts[s]);
  const second = mode === "advanced" ? loc(`${K}Notice.SecondAdvanced`, "Second preparation (Advanced): after Placement there is a second preparation.")
    : loc(`${K}Notice.SecondOptional`, "Second preparation (if the GM allows it): after Placement there can be a second preparation.");
  const content = `<div class="sw25-cn">
  <h3 class="sw25-cn-title"><i class="fa-solid fa-swords"></i> ${esc(loc(`${K}Notice.Title`, "Combat begins!"))}</h3>
  <div class="sw25-cn-sub">${esc([where, loc(`${K}ModeLabel`, "{mode} Combat", { mode: modeLabel(mode) })].filter(Boolean).join(" · "))}</div>
  <div class="sw25-cn-prep"><b>${esc(loc(`${K}Notice.Prep`, "Preparation phase"))}</b>
    <div>${esc(loc(`${K}Notice.PrepText`, "Declare buffs, stances and anything you do before the fight. The GM's side declares first, then the players."))}</div></div>
  <div class="sw25-cn-then">${esc(loc(`${K}Notice.Then`, "Then:"))}</div>
  <ol class="sw25-cn-steps">
    <li>${esc(loc(`${K}Notice.MK`, "Monster Knowledge"))}</li>
    <li>${esc(loc(`${K}Notice.Init`, "Initiative (locked for the whole combat)"))}</li>
    <li>${esc(loc(`${K}Notice.Place`, "Placement: the side that won initiative places first."))}
      <div class="sw25-cn-warn"><i class="fa-solid fa-triangle-exclamation"></i> ${esc(loc(`${K}Notice.Frontline`, "The other side must put at least half its numbers (rounded up, minimum 1) on the Frontline: Party {p}, Enemies {e}.", { p: fl("party"), e: fl("enemy") }))}</div></li>
  </ol>
  <div class="sw25-cn-second"><i>${esc(second)} ${esc(loc(`${K}Notice.OneTime`, "One-time effects go in the first or the second preparation, not both."))}</i></div>
  <label class="sw25-cn-hide"><input type="checkbox" class="sw25-cn-hide-box"> ${esc(loc(`${K}Notice.Hide`, "Don't show this notice again (just for me)"))}</label>
</div>`;
  return ChatMessage.create({ content, speaker: { alias: loc(`${K}Notice.Speaker`, "Combat") }, flags: { [SYS]: { combatNotice: combat.id } } });
}

function onRenderChat(message, el) {
  if (!message?.flags?.[SYS]?.combatNotice) return;
  const root = el instanceof HTMLElement ? el : el?.[0];
  if (!root) return;
  if (setting("hideCombatNotice", false)) { root.style.display = "none"; root.classList.add("sw25-cn-hidden"); return; }
  root.querySelector(".sw25-cn-hide-box")?.addEventListener("change", async (ev) => {
    if (!ev.currentTarget.checked) return;
    await game.settings.set(SYS, "hideCombatNotice", true);
    ui.notifications?.info(loc(`${K}Notice.Hidden`, "Combat notices hidden for you. Turn them back on in Configure Settings."));
    document.querySelectorAll(".chat-message").forEach((m) => { if (m.querySelector(".sw25-cn")) m.style.display = "none"; });
  });
}

/* ---------------- initiative (side lock) ---------------- */

/** Eligible PC: a player character whose Initiative check uses a class (the class is data-driven, not hardcoded). */
function eligiblePC(c) {
  const a = c.actor;
  if (!a || a.type !== "character" || combatantSide(c) !== CSD.PARTY) return false;
  try { return !!initiativeModel(a)?.className; } catch (e) { return false; }
}
function monsterValueOf(c) {
  if (c.initiative !== null && c.initiative !== undefined) return c.initiative;
  const sd = c.actor?.system ?? {};
  const v = Number(sd.sb?.initiative || sd.preemptive);
  return Number.isFinite(v) && v ? v : (Number(sd.initiativeFormula) || null);
}

/** GM: roll for every eligible PC that has not rolled yet, take the highest enemy Initiative, lock the winning side. */
export async function rollSideInitiative(combat) {
  if (!game.user.isGM || !combat) return null;
  for (const c of combat.combatants) {
    if (!eligiblePC(c)) continue;
    if (c.initiative !== null && c.initiative !== undefined && Array.isArray(c.flags?.[SYS]?.initDice)) continue;
    await rollInitiativeButton(c.actor, { combat, combatant: c });
  }
  const enemyUpdates = [];
  const mvals = [];
  for (const c of combat.combatants) {
    if (combatantSide(c) !== CSD.ENEMY) continue;
    const v = monsterValueOf(c);
    mvals.push(v);
    if ((c.initiative === null || c.initiative === undefined) && v !== null) enemyUpdates.push({ _id: c.id, initiative: v });
  }
  if (enemyUpdates.length) await combat.updateEmbeddedDocuments("Combatant", enemyUpdates);
  const pcs = combat.combatants.filter(eligiblePC).filter((c) => c.initiative !== null && c.initiative !== undefined)
    .map((c) => ({ name: c.name, total: c.initiative, dice: c.flags?.[SYS]?.initDice }));
  const res = CSD.decideInitiative({ pcs, monsterValue: CSD.monsterInitiative(mvals) });
  await setFirstSide(combat, res.first, { best: res.best ? { name: res.best.name, total: res.best.total, fumble: res.best.fumble } : null, monster: res.monsterValue, reason: res.reason });
  const who = res.best ? `${esc(res.best.name)} ${res.best.total}${res.best.fumble ? ` (${esc(loc(`${K}Fumble`, "double 1"))})` : ""}` : esc(loc(`${K}NoPC`, "no eligible roll"));
  const vs = res.monsterValue === null ? esc(loc(`${K}NoEnemies`, "no enemies")) : `${esc(loc(`${K}Monsters`, "monsters"))} ${res.monsterValue}`;
  const content = `<div class="sw25-cn-init"><b>${esc(loc("SW25.V2.Initiative.Title", "Initiative"))}:</b> ${who} vs ${vs}. <b>${esc(loc(`${K}ActsFirst`, "{side} acts first", { side: sideLabel(res.first) }))}</b> ${esc(loc(`${K}WholeCombat`, "for this whole combat."))}</div>`;
  await ChatMessage.create({ content, speaker: { alias: loc(`${K}Notice.Speaker`, "Combat") } });
  return res;
}

/** Lock (or GM-override) the side that acts first. The combat re-sorts on every client. */
export async function setFirstSide(combat, first, extra = {}) {
  const cur = combat.flags?.[SYS]?.initiative ?? {};
  const keepId = combat.combatant?.id;
  await combat.update({ [`flags.${SYS}.initiative`]: { ...cur, ...extra, first, locked: true, override: !!extra.override } });
  await keepCurrent(combat, keepId);
}
export async function unlockInitiative(combat) {
  await combat.update({ [`flags.${SYS}.initiative`]: { first: CSD.PARTY, locked: false } });
}

/** After a re-sort, point combat.turn back at the combatant who was acting (GM only). */
async function keepCurrent(combat, id) {
  if (!id || !game.user.isGM || !(combat.round > 0)) return;
  combat.setupTurns();
  const idx = combat.turns.findIndex((t) => t.id === id);
  if (idx >= 0 && idx !== combat.turn) await combat.update({ turn: idx });
}

/* ---------------- act now / reorder (GM directly, players through the active GM) ---------------- */

async function gmAct(combat, id) {
  const entries = turnEntries(combat);
  if (!CSD.canTakeTurn(entries, combat.turn ?? 0, id, combat.round)) return false;
  const idx = combat.turns.findIndex((t) => t.id === id);
  if (idx < 0 || idx === combat.turn) return false;
  await combat.update({ turn: idx });
  return true;
}
async function gmMove(combat, dragId, targetId) {
  const keepId = combat.combatant?.id;
  const updates = CSD.reorderSide(turnEntries(combat), dragId, targetId)
    .map((u) => ({ _id: u.id, [`flags.${SYS}.order`]: u.order }));
  if (!updates.length) return false;
  await combat.updateEmbeddedDocuments("Combatant", updates);
  await keepCurrent(combat, keepId);
  return true;
}
async function request(combat, combatant, req) {
  if (game.user.isGM) return req.op === "act" ? gmAct(combat, combatant.id) : gmMove(combat, combatant.id, req.before ?? null);
  if (!game.users.activeGM) { ui.notifications?.warn(loc(`${K}NeedGM`, "A GM must be online for this.")); return false; }
  await combatant.setFlag(SYS, "req", { ...req, t: Date.now(), user: game.user.id });
  return true;
}
function onUpdateCombatant(combatant, changes) {
  const req = changes?.flags?.[SYS]?.req;
  if (!req || !isActiveGM()) return;
  const combat = combatant.parent;
  const user = game.users.get(req.user);
  if (!combat || !user || !combatant.testUserPermission(user, "OWNER")) return;
  if (req.op === "act") gmAct(combat, combatant.id);
  else if (req.op === "move") gmMove(combat, combatant.id, req.before ?? null);
}

/* ---------------- tracker decoration ---------------- */

const h = (html) => { const t = document.createElement("template"); t.innerHTML = html.trim(); return t.content.firstElementChild; };
const stop = (el) => ["pointerdown", "mousedown", "dblclick", "contextmenu"].forEach((e) => el.addEventListener(e, (ev) => ev.stopPropagation()));

function onRenderTracker(app, html) {
  const root = html instanceof HTMLElement ? html : html?.[0];
  if (!root) return;
  root.querySelectorAll(".sw25-ct").forEach((e) => e.remove());
  const combat = app.viewed ?? game.combat;
  if (!combat) return;
  const firstRow = root.querySelector("li.combatant[data-combatant-id], [data-combatant-id]");
  const list = root.querySelector("ol.combat-tracker") ?? firstRow?.parentElement;
  if (!list) return;
  const gm = game.user.isGM;
  const round = combat.round ?? 0;
  const entries = turnEntries(combat);
  const turn = combat.turn ?? 0;
  const byId = new Map(entries.map((e) => [e.id, e]));
  const rows = [...list.querySelectorAll("[data-combatant-id]")];
  const shown = entries.filter((e) => rows.some((r) => r.dataset.combatantId === e.id));
  const status = CSD.groupStatus(shown, shown.findIndex((e) => e.id === combat.combatant?.id), round);
  const started = round > 0;
  const nextIdx = started ? CSD.nextTurnIndex(entries, turn, { skipDefeated: !!combat.settings?.skipDefeated }) : -1;
  const nextId = nextIdx >= 0 ? entries[nextIdx].id : null;
  const ini = combat.flags?.[SYS]?.initiative ?? {};
  const first = ini.first ?? CSD.PARTY;
  const mode = combatMode(combat);

  // banner: ROUND N + mode, lock line, GM initiative controls
  const modeCtl = gm
    ? `<select class="sw25-ct-mode" title="${esc(loc(`${K}ModeTip`, "Combat type (label only)"))}">${CSD.MODES.map((m) => `<option value="${m}"${m === mode ? " selected" : ""}>${esc(loc(`${K}ModeLabel`, "{mode} Combat", { mode: modeLabel(m) }))}</option>`).join("")}</select>`
    : `<div class="sw25-ct-modelabel">${esc(loc(`${K}ModeLabel`, "{mode} Combat", { mode: modeLabel(mode) }))}</div>`;
  const lockText = ini.locked
    ? `<i class="fa-solid fa-lock"></i> <b>${esc(loc(`${K}ActsFirst`, "{side} acts first", { side: sideLabel(first) }))}</b> ${esc(loc(`${K}EveryRound`, "every round."))}${ini.override ? ` <span class="sw25-ct-ovr">(${esc(loc(`${K}Override`, "GM override"))})</span>` : ""}`
    : `<i class="fa-solid fa-lock-open"></i> ${esc(loc(`${K}NotLocked`, "Initiative not rolled yet: Party shown on top."))}`;
  const gmBtns = gm ? `<span class="sw25-ct-gm">
      ${ini.locked ? "" : `<button type="button" class="sw25-ct-roll" title="${esc(loc(`${K}RollTip`, "Roll Initiative for the Party and lock the side that acts first"))}"><i class="fa-solid fa-dice"></i> ${esc(loc(`${K}Roll`, "Roll Initiative"))}</button>`}
      <button type="button" class="sw25-ct-swap" title="${esc(loc(`${K}SwapTip`, "GM override: swap which side acts first"))}"><i class="fa-solid fa-right-left"></i></button>
      ${ini.locked ? `<button type="button" class="sw25-ct-unlock" title="${esc(loc(`${K}UnlockTip`, "Unlock initiative (roll again)"))}"><i class="fa-solid fa-lock-open"></i></button>` : ""}
    </span>` : "";
  const banner = h(`<div class="sw25-ct sw25-ct-banner">
    <div class="sw25-ct-round">${started ? esc(loc(`${K}Round`, "Round {n}", { n: round })) : esc(loc(`${K}NotStarted`, "Not started"))}</div>
    ${modeCtl}
    <div class="sw25-ct-lock${ini.locked ? " locked" : ""}">${lockText}${gmBtns}</div>
  </div>`);
  list.before(banner);
  stop(banner);
  banner.querySelector(".sw25-ct-mode")?.addEventListener("change", (ev) => { ev.stopPropagation(); combat.setFlag(SYS, "mode", CSD.normMode(ev.currentTarget.value)); });
  banner.querySelector(".sw25-ct-roll")?.addEventListener("click", (ev) => { ev.preventDefault(); ev.stopPropagation(); rollSideInitiative(combat); });
  banner.querySelector(".sw25-ct-swap")?.addEventListener("click", (ev) => { ev.preventDefault(); ev.stopPropagation(); setFirstSide(combat, CSD.otherSide(first), { override: true }); });
  banner.querySelector(".sw25-ct-unlock")?.addEventListener("click", (ev) => { ev.preventDefault(); ev.stopPropagation(); unlockInitiative(combat); });

  // rows: side classes, done tick, NEXT tag, act-now button, drag inside a side
  let seen = null, groupCount = 0;
  for (const li of rows) {
    const e = byId.get(li.dataset.combatantId);
    if (!e) continue;
    const c = combat.combatants.get(e.id);
    li.classList.remove("sw25-side-party", "sw25-side-enemy", "sw25-done", "sw25-next");
    li.classList.add(`sw25-side-${e.side}`);
    if (e.done) li.classList.add("sw25-done");
    if (e.id === nextId) li.classList.add("sw25-next");
    if (e.side !== seen) {
      if (groupCount++) li.before(h(`<li class="sw25-ct sw25-ct-vs" aria-hidden="true"><span>VS</span></li>`));
      const st = status[e.side];
      const badge = st.acting ? loc(`${K}Acting`, "Acting · {done} of {total} done", { done: st.done, total: st.total }) : (started ? loc(`${K}Waiting`, "Waiting") : loc(`${K}Count`, "{total}", { total: st.total }));
      li.before(h(`<li class="sw25-ct sw25-ct-group sw25-ct-group-${e.side}${st.acting ? " acting" : ""}"><span>${esc(sideLabel(e.side))}</span><span class="sw25-ct-badge">${esc(badge)}</span></li>`));
      seen = e.side;
    }
    const nameEl = li.querySelector(".token-name") ?? li;
    if (e.id === nextId) nameEl.append(h(`<span class="sw25-ct sw25-ct-nexttag">${esc(loc(`${K}Next`, "Next"))}</span>`));
    if (e.done) nameEl.append(h(`<span class="sw25-ct sw25-ct-done" title="${esc(loc(`${K}DoneTip`, "Done this round"))}"><i class="fa-solid fa-check"></i></span>`));
    const mine = gm || !!c?.isOwner;
    if (started && mine && e.id !== combat.combatant?.id && CSD.canTakeTurn(entries, turn, e.id, round)) {
      const b = h(`<button type="button" class="sw25-ct sw25-ct-act" title="${esc(loc(`${K}ActTip`, "Take the turn now (any order inside your side)"))}"><i class="fa-solid fa-play"></i></button>`);
      stop(b);
      b.addEventListener("click", (ev) => { ev.preventDefault(); ev.stopPropagation(); request(combat, c, { op: "act" }); });
      nameEl.append(b);
    }
    if (mine) {
      li.setAttribute("draggable", "true");
      li.addEventListener("dragstart", (ev) => { ev.dataTransfer?.setData("text/sw25-combatant", e.id); ev.dataTransfer && (ev.dataTransfer.effectAllowed = "move"); });
    }
    li.addEventListener("dragover", (ev) => { if ([...(ev.dataTransfer?.types ?? [])].includes("text/sw25-combatant")) { ev.preventDefault(); li.classList.add("sw25-drop"); } });
    li.addEventListener("dragleave", () => li.classList.remove("sw25-drop"));
    li.addEventListener("drop", (ev) => {
      li.classList.remove("sw25-drop");
      const dragId = ev.dataTransfer?.getData("text/sw25-combatant");
      if (!dragId) return;
      ev.preventDefault(); ev.stopPropagation();
      const d = byId.get(dragId);
      if (!d || dragId === e.id) return;
      if (d.side !== e.side) { ui.notifications?.warn(loc(`${K}SameSide`, "You can only reorder inside a side.")); return; }
      request(combat, combat.combatants.get(dragId), { op: "move", before: e.id });
    });
  }
}

export function registerCombatTracker() {
  registerCombatTrackerSettings();
  Hooks.on("renderCombatTracker", (app, html) => { try { onRenderTracker(app, html); } catch (e) { console.warn("sw25 | combat tracker", e); } });
  Hooks.on("renderChatMessageHTML", (message, el) => { try { onRenderChat(message, el); } catch (e) { console.warn("sw25 | combat notice", e); } });
  Hooks.on("updateCombatant", (combatant, changes) => { try { onUpdateCombatant(combatant, changes); } catch (e) { console.warn("sw25 | combat request", e); } });
  Hooks.on("preCreateCombat", (combat) => {
    if (combat.flags?.[SYS]?.mode) return;
    try { combat.updateSource({ [`flags.${SYS}.mode`]: CSD.normMode(setting("combatModeDefault", "simplified")) }); } catch (e) { /* default from setting */ }
  });
}
