import {spellResolution} from "./spell-resolution.mjs";
import { itemPowerReferences, powerReferencesHTML } from "./item-power-reference.mjs";
import {nativeEffectTiming} from "./effect-clock.mjs";
import {spellRingFlags} from "./spell-tracking.mjs";
/* sw25-ce: spell list rows, description card, cast window and cast chat card (pure HTML builders, unit-tested).
 * Buttons on the cast card read the tokens selected/targeted at click time (live "Applies to:" line):
 *   data-sw25-magic-dmg / data-sw25-heal (existing handlers), data-sw25-status (Apply Effect, from spell data).
 */
import { spellMpValue, isVariableMpText } from "./spell-mp.mjs";
import { isHealSpell, hasPowerObject } from "./spell-power.mjs";
import { mpLine, shortLine } from "./spell-pay.mjs";
import { conditionFor } from "./conditions.mjs";
import { resistLabel } from "./resist-label.mjs";
import { powerButtonHTML } from "./power-table-ui.mjs";
import { itemTiming } from "../sheets/sheet-feedback.mjs";
import { spellActivation, deferredBulletEffect } from "./spell-activation.mjs";
import { GOD_RANKS, influenceSurcharge } from "./spell-cast.mjs";
import { spellLevelOf } from "./spell-school.mjs";

export const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const txt = (v) => (v == null || v === 0 || v === "0" ? "" : String(v).trim());
/** "-" / "—" are "nothing set" placeholders from prepareData, not values. */
const val = (v) => { const t = txt(v); return t === "-" || t === "—" ? "" : t; };

/** Friendly stat keys for spell effects -> ActiveEffect change keys (mode ADD). Unknown keys pass through as-is. */
export const EFFECT_KEYS = {
  accuracy: "system.attributes.efhitmod", evasion: "system.attributes.efdodgemod", damage: "system.attributes.efdmod",
  defense: "system.attributes.efppmod", fortitude: "system.effect.vitres", willpower: "system.effect.mndres", move: "system.attributes.move.efmovemod",
  dex: "system.abilities.dex.efvaluemodify", agi: "system.abilities.agi.efvaluemodify", str: "system.abilities.str.efvaluemodify",
  vit: "system.abilities.vit.efvaluemodify", int: "system.abilities.int.efvaluemodify", mnd: "system.abilities.mnd.efvaluemodify",
};
const STAT_WORDS = { accuracy: "Accuracy", evasion: "Evasion", damage: "Damage", defense: "Defense", fortitude: "Fortitude", willpower: "Willpower", move: "Movement", dex: "Dexterity", agi: "Agility", str: "Strength", vit: "Vitality", int: "Intelligence", mnd: "Spirit" };
const sign = (n) => (n > 0 ? `+${n}` : `${n}`);

/** Rounds from a spell time text: "(18 rounds)", "3 minutes" (x6), "10 seconds" (/10), "1 round". 0 when unknown/instant. */
export function roundsFromTime(time) {
  const t = String(time ?? "");
  let m = t.match(/(\d+)\s*rounds?/i); if (m) return Number(m[1]);
  m = t.match(/(\d+)\s*minutes?/i); if (m) return Number(m[1]) * 6;
  m = t.match(/(\d+)\s*seconds?/i); if (m) return Math.max(1, Math.round(Number(m[1]) / 10));
  return 0;
}

/** Effect carried by the spell (system.status), or null. Data-driven: nothing is hardcoded per spell.
 * { id (Foundry status id, optional), label, rounds, review, note, description, buff, changes:[{key, value}] } */
export function statusOf(sys = {}) {
  const s = sys?.status;
  if (!s || typeof s !== "object") return null;
  const id = String(s.id ?? "").trim(); const label = txt(s.label);
  const changes = (Array.isArray(s.changes) ? s.changes : []).map((c) => ({ key: String(c?.key ?? "").trim(), value: Number(c?.value) || 0 })).filter((c) => c.key && c.value);
  if (!id && !label && !changes.length) return null;
  return { id, label: label || conditionFor(id)?.name || (id ? id.charAt(0).toUpperCase() + id.slice(1) : "Effect"), rounds: Math.max(0, Math.floor(Number(s.rounds) || 0)) || roundsFromTime(sys.time),
    review: !!s.review, note: txt(s.note), description: txt(s.description), buff: !!s.buff, changes };
}
/** "Accuracy -2, Evasion -2" */
export function changesText(changes = []) {
  return changes.map((c) => `${STAT_WORDS[c.key] ?? c.key} ${sign(c.value)}`).join(", ");
}
/** ActiveEffect create data for a spell effect (pure). img = status icon or fallback. */
export function effectData(st, { img = null, origin = null, spell = "", combat = null, worldTime = null, part = null, duration = null, marker = false, ringEnabled = false, ringGMOnly = false, sourceName = "", sourceId = "" } = {}) {
  // Matching SW2.5 condition (by id, then by label e.g. "Petrifaction") -> statuses, so it shows on the token.
  const cond = marker?null:conditionFor(st.id) ?? conditionFor(st.label);
  const statuses = marker?[]:cond ? [cond.id] : (st.id ? [st.id] : []);
  img = img ?? cond?.icon ?? (st.buff ? "icons/svg/upgrade.svg" : "icons/svg/aura.svg");
  const timing=nativeEffectTiming(st.rounds?{units:"rounds",value:st.rounds,expiry:"turnStart"}:duration??{},combat,worldTime);
  const changes = (st.changes ?? []).map((c) => ({ key: EFFECT_KEYS[c.key] ?? c.key, mode: 2, value: String(c.value), priority: 20 }));
  const desc = [st.description, changesText(st.changes)].filter(Boolean).map(esc).join("<br>");
  const ring=spellRingFlags({}, {enabled:ringEnabled,label:cond?"":st.label,gmOnly:ringGMOnly});
  return { name: st.label || cond?.name || "Effect", img, statuses, changes, system:{changes:changes.map(c=>({key:c.key,type:"add",value:c.value,priority:c.priority}))}, description: desc ? `<p>${desc}</p>` : (cond ? `<p>${esc(cond.description)}</p>` : ""),
    ...timing, transfer:false, disabled:false, ...(origin ? { origin } : {}), flags: { "sw25-ce": { spellEffect: { spell, buff: !!st.buff, review: !!st.review, verified: /^Verified: /.test(st.note??""), ...(marker?{tracker:true,durationText:st.durationText??""}:{}), ...(Number.isInteger(part)?{part}:{}) }, appliedRestThrough:null },...(sourceId?{sw25:{sourceName,sourceId}}:{}),...(Object.keys(ring).length?{"status-effects-rings":ring}:{}) } };
}
/** Damage-type tags (poison, curse...) are labels, not statuses. */
export function tagsOf(sys = {}) {
  return (Array.isArray(sys?.tags) ? sys.tags : []).map((t) => txt(t)).filter(Boolean);
}

const RESIST_EN = { "SW25.Item.Decide": "Can't", "SW25.Item.Any": "Optional", "SW25.Item.None": "None", "SW25.Item.Disappear": "Negated", "SW25.Item.Halving": "Half", "SW25.Item.Shortening": "Temporary", "SW25.Resist.Check.Vitres": "Fortitude", "SW25.Resist.Check.Mndres": "Willpower", "SW25.Resist.Check.Dodge": "Evasion" };
/** Plain-word spell facts used by the list row, description card and cast card. */
export function spellInfo(item = {}) {
  const sys = item.system ?? {}; const data = item.flags?.["sw25-ce"]?.data ?? {};
  const resolution=spellResolution(item);
  const mp = spellMpValue(sys);
  const power = typeof sys.power === "object" && sys.power != null ? sys.power : typeof data.power === "object" && data.power != null ? data.power : null;
  const powerRate = resolution?resolution.mode==="power"?resolution.rate:resolution.mode==="deferred"?resolution.referencePower??null:null:power?.rate ?? power?.value ?? (sys.usepower ? sys.power : null);
  return {
    id: item.id ?? item._id, name: item.name ?? "", img: item.img ?? "", origin: item.uuid ?? "",
    school: txt(sys.typename) || txt(sys.type), level: txt(spellLevelOf(item, "")),
    mp: mp == null || mp === "" ? "" : Number(mp), mpText: txt(sys.mpcostText),
    // Imported spells keep their range only in flags.sw25-ce.data.rangeArea (system.range/rangeshape are empty).
    target: val(sys.target) || val(data.target) || "—",
    range: val(sys.range) || val(sys.rangeshape) || val(data.rangeArea) || val(data.range) || "—",
    duration: val(sys.time) || val(data.duration) || "—",
    // resistname is localized in prepareData; outside Foundry (tests, raw data) fall back to the English word map.
    resist: val(sys.resistname) || resistLabel(sys.resist, (k) => RESIST_EN[k] ?? k), element: val(sys.propname) || val(sys.element),
    description: sys.description ?? "", summary:data.summary??"", resolution, damage: resolution?resolution.mode==="power":hasPowerObject(sys),
    heal: resolution?resolution.kind==="heal":isHealSpell({ name: item.name, summary: data.summary ?? sys.summary, description: sys.description }),
    status: resolution?(resolution.effect?statusOf({status:resolution.effect}):resolution.authoredEffect?statusOf({...sys,time:val(sys.time)||val(data.duration)}):null):statusOf({...sys,time:val(sys.time)||val(data.duration)}), tags: tagsOf(sys), tagsReview: !!sys.tagsReview,
    activation: spellActivation(item), embeddedEffects: hasSpellEffects(item), deferredBullet: resolution?resolution.mode==="deferred":deferredBulletEffect(item), powerRate, powerRow:resolution?null:power?.table??null, powerReferences:itemPowerReferences(item),
  };
}
/**
 * Best-effort single vs area vs multi from the spell's free-text target / range fields
 * (system.target, flags.sw25-ce.data.target, range / rangeArea). There is no structured
 * target-type field, so this is a classifier on English (and similar) text, used later if
 * the card switches area spells from a dropdown to checkboxes. Returns "single" | "area" | "multi" | "unknown".
 */
export function spellTargetMode(target, range = "") {
  const t = `${target ?? ""} ${range ?? ""}`.toLowerCase().replace(/[—–]/g, "-").trim();
  if (!t || t === "-") return "unknown";
  if (/\bradius\b|\bareae?\b|\bareas\b|\bsphere\b|\bline\b|\bexplosion\b|\bblast\b/.test(t)) return "area";
  if (/\bany number\b|\bmultiple\b|\ball (allies|characters|targets|enemies|creatures)\b/.test(t)) return "multi";
  const n = t.match(/\b(\d+)\s+characters?\b/);
  if (n && Number(n[1]) > 1) return "multi";
  if (/\b1 (?:entire )?character\b|\bone (?:entire )?character\b|\bcaster\b|\b1 target\b|\btouch\b/.test(t)) return "single";
  return "unknown";
}
/** Short line under the name in the list: "Truespeech · Lv1 · resist: Half". */
export function subLine(info) {
  return [info.school, info.level ? `Lv${info.level}` : "", info.activation?.label, info.resist ? `resist: ${info.resist}` : "", info.status ? `can cause ${info.status.label}` : ""].filter(Boolean).join(" · ");
}

/** Chat card when the spell NAME is clicked: description only, MP is never touched. */
export function descCardHTML(info) {
  return `<div class="sw25-spellcard sw25-spelldesc">${headerHTML(info, subLine(info))}${tagsHTML(info)}${powerReferencesHTML(info.powerReferences??[{power:info.powerRate,row:info.powerRow,source:info.powerRow?"item":null}],{existingContent:info.description,description:info.resolution? "":info.description})}<div class="sw25-sc-desc">${info.description || "<i>No description.</i>"}</div></div>`;
}
function headerHTML(info, sub) {
  return `<header class="sw25-sc-head">${info.img ? `<img src="${esc(info.img)}" width="36" height="36">` : ""}<div><b class="sw25-sc-name">${esc(info.name)}</b>${sub ? `<div class="sw25-sc-sub">${esc(sub)}</div>` : ""}</div></header>`;
}
function tagsHTML(info, mode = null) {
  const t = [["Activation", mode?.label ?? info.activation?.label], ["Check rule", info.activation?.checkOverride ? "Custom check rule" : ""], ["Preparation time", info.activation?.preparation], ["Target", info.target], ["Range", info.range], ["Duration", info.duration], ["Resist", info.resist], ...(info.tags ?? []).map((g) => [`Type${info.tagsReview ? " (unreviewed guess)" : ""}`, g])].filter(([, v]) => v && v !== "—");
  return t.length ? `<div class="sw25-sc-tags">${t.map(([k, v]) => `<span class="sw25-sc-tag" data-tooltip="${esc(k)}">${esc(v)}</span>`).join("")}</div>` : "";
}

/**
 * Cast chat card. cast = { total, formula, dice? }, damage = rollSpellDamage result or null, pay = payPlan, opts = { actorName, costNote }.
 * Returns { html, whisperDefault } — spells with no damage/healing roll keep the old roll-mode default (GM whisper).
 */
export function castCardHTML(info, { cast = null, damage = null, mode = null, pay = null, actorName = "", costNote = "" } = {}) {
  const sub = [actorName, costNote].filter(Boolean).join(" · ");
  const rows = [];
  if (cast) rows.push(rollRow(cast.automatic ? "Automatic activation" : "Casting roll", cast.automatic?"No casting check required":cast.formula, cast.automatic?"":cast.total, cast.automatic?"":cast.note));
  const btns = [];
  if (damage && !damage.fumble && !cast?.fumble && !info.deferredBullet) {
    const kind = info.heal ? "Healing" : "Damage";
    rows.push(rollRow(`${kind}${info.element ? ` (${info.element})` : ""}`, `Power ${damage.rate ?? "?"} · rolls ${(damage.rolls ?? []).join(" → ")}${damage.crits ? ` (crit ×${damage.crits})` : ""} · table ${damage.table} + Magic Power ${damage.magicPower}`, damage.total, null, powerButtonHTML(damage.rate,{row:damage.powerRow,source:damage.powerSource,highlight:damage.rolls?.at(-1)})));
    if (info.heal) btns.push(`<button type="button" class="sw25-sc-btn heal" data-sw25-heal="${damage.total}" data-tooltip="Heals the tokens shown on the Applies to line (capped at max HP).">Apply Healing ${damage.total}</button>`);
    else {
      btns.push(`<button type="button" class="sw25-sc-btn dmg" data-sw25-magic-dmg="${damage.total}" data-tooltip="Magic damage: Defense is not subtracted. Hits the tokens shown on the Applies to line.">Apply Damage ${damage.total}</button>`);
      if (/half/i.test(info.resist)) btns.push(`<button type="button" class="sw25-sc-btn alt" data-sw25-magic-dmg="${damage.half}" data-tooltip="Use this for targets that resisted: half damage, rounded up.">Apply Half ${damage.half} (resisted)</button>`);
    }
  } else if (damage?.fumble && !info.deferredBullet) rows.push(`<div class="sw25-sc-roll fumble">${esc(info.heal ? "Healing" : "Damage")}: rolled ${damage.rolls?.[0]}: automatic failure (0; +50 XP). ${powerButtonHTML(damage.rate,{row:damage.powerRow,source:damage.powerSource,highlight:2})}</div>`);
  if (info.deferredBullet && !cast?.fumble) rows.push(`<div class="sw25-sc-roll">Bullet prepared. Resolve the gun's Accuracy check, then the bullet's damage or effect on a successful hit. ${powerButtonHTML(info.powerRate,{row:info.powerRow,source:info.powerRow?"item":null})}</div>`);
  if (!info.status && !info.deferredBullet && !damage && !cast?.fumble) rows.push(`<div class="sw25-sc-roll">${info.embeddedEffects ? "Use the item’s configured effect button." : "No automated effect is configured. Resolve the listed effect manually."}</div>`);
  if (info.status && !cast?.fumble && !info.deferredBullet) btns.push(statusButtonHTML({...info.status,spell:info.name,origin:info.origin}));
  const pl = pay ? `<div class="sw25-sc-mp" data-tooltip="Where the MP for this cast came from.">${esc(mpLine(pay))}</div>` : "";
  const sl = pay && shortLine(pay) ? `<div class="sw25-sc-short">⚠ ${esc(shortLine(pay))}</div>` : "";
  const live = btns.length ? `<div class="sw25-live-targets" data-tooltip="The buttons below affect these tokens: whatever you have selected or targeted when you click."></div>` : "";
  const desc = info.description ? `<details class="sw25-sc-more"><summary>Description</summary><div class="sw25-sc-desc">${info.description}</div></details>` : "";
  const html = `<div class="sw25-spellcard sw25-spellcast">${headerHTML(info, sub)}${tagsHTML(info, mode)}${pl}${sl}${powerReferencesHTML(info.powerReferences??[],{direct:false,existingContent:rows.join(""),description:info.resolution?"":info.description})}${rows.join("")}${live}${btns.length ? `<div class="sw25-sc-btns">${btns.join("")}</div>` : ""}${desc}</div>`;
  return { html, whisperDefault: !damage };
}
function rollRow(label, formula, total, note, reference = "") {
  return `<div class="sw25-sc-roll"><div><b>${esc(label)}</b>${formula ? `<div class="sw25-sc-f">${esc(formula)}</div>` : ""}${note ? `<div class="sw25-sc-f">${esc(note)}</div>` : ""}${reference}</div><div class="sw25-sc-total">${esc(total)}</div></div>`;
}
export function statusButtonHTML(st) {
  if (!st) return "";
  const what = [st.description, changesText(st.changes)].filter(Boolean).join(" · ");
  const verb = st.buff ? "Apply Buff" : "Apply Effect";
  const tip = `${st.buff ? "Adds this buff to" : "Adds this effect to"} the tokens on the Applies to line${st.rounds ? ` for ${st.rounds} rounds` : ""}.${what ? ` ${what}.` : ""}${st.buff ? "" : " Skip it for targets that resisted."}${st.review ? " Manual review required before application." : ""}`;
  return `<button type="button" class="sw25-sc-btn status${st.buff ? " buff" : ""}" data-sw25-status="${esc(st.id)}" data-sw25-effect="${esc(JSON.stringify(st))}" data-label="${esc(st.label)}" data-rounds="${st.rounds}" data-tooltip="${esc(tip)}">${verb}: ${esc(st.label)}${st.rounds ? ` (${st.rounds} rd)` : ""}${st.review ? ` <span class="sw25-sc-unrev">review</span>` : ""}</button>`;
}

/** Cast window body. ctx = { info, base, mp, mpMax, targets:{source,multiplier}|null, sur:{label,mp}|null, stones:makoInfo[], limit, nTargets }. */
export function castWindowHTML(ctx) {
  const { info, base = 0, mp = 0, mpMax = 0, targets = null, sur = null, stones = [], limit = 1, nTargets = 1, poolLabel = "Your MP", spendLabel = "Spend my MP", allowNoMP = false, extraHTML = "" } = ctx;
  const step = (name, label, hint, value, min, tip) => `<div class="sw25-cw-row" data-tooltip="${esc(tip)}"><div><b>${esc(label)}</b><div class="sw25-cw-hint">${esc(hint)}</div></div>`
    + `<button type="button" class="sw25-cw-step" data-step="${name}" data-d="-1" aria-label="Less">−</button><input type="number" name="${name}" value="${value}" min="${min}" class="sw25-cw-num"><button type="button" class="sw25-cw-step" data-step="${name}" data-d="1" aria-label="More">+</button></div>`;
  const noMP = !allowNoMP && Number(mpMax) <= 0;
  let h = `<div class="sw25-castwin"><div class="sw25-cw-title">${info.img ? `<img src="${esc(info.img)}" width="32" height="32">` : ""}<div><b>Cast ${esc(info.name)}</b><div class="sw25-cw-hint">Listed cost ${esc(info.mpText || `${base} MP`)} · ${esc(info.target)} · ${esc(info.range)}</div></div></div>`;
  if(info.resolution&&isVariableMpText(info.mpText))h+=`<div class="sw25-cw-hint">Check the listed additional costs; adjust MP and pay any required materials or stones separately.</div>`;
  if (info.activation) {
    const modes=info.activation.modes;
    h += `<label class="sw25-cw-row"><div><b>Activation</b><div class="sw25-cw-hint">${info.activation.review ? "Confirm special timing and whether a check is required." : "Choose how this spell is cast."}</div></div><select name="activation">${modes.map(m=>`<option value="${esc(m.id)}">${esc(m.label)} · ${m.check ? "Casting check" : "No casting check"}</option>`).join("")}</select></label>`;
    if(info.activation.preparation) h += `<div class="sw25-cw-hint">Preparation: ${esc(info.activation.preparation)}</div>`;
  }
  if (targets) h += step("targets", "Number of targets", `${targets.source ?? "Metamagic: Targets"}: ×${base} MP per target`, Math.max(1, nTargets), 1, "Cast on more than one target. Each target costs the full MP again.");
  h += step("meta", "Metamagic (cost ×)", "Distance, time, etc.: each step multiplies the cost", 1, 1, "Metamagic makes the spell bigger. Set how many times the MP cost is paid (1 = normal).");
  if (sur) {
    h += `<label class="sw25-cw-row" data-tooltip="Divine magic outside your god's area costs extra."><div><b>Outside the god's influence</b><div class="sw25-cw-hint">${esc(sur.label)}: ${sur.rank?`+${sur.mp} MP`:"Choose a rank or enter a custom surcharge if outside influence."}</div></div><input type="checkbox" name="out"></label>`;
    if(!sur.rank)h+=`<label class="sw25-cw-row"><div><b>Deity rank (manual)</b><div class="sw25-cw-hint">No verified rank available from the deity journal.</div></div><select name="influenceRank"><option value="">Select rank…</option>${GOD_RANKS.map(r=>`<option value="${esc(r)}">${esc(r)} (+${influenceSurcharge(sur,r)} MP)</option>`).join("")}</select></label><label class="sw25-cw-row"><div><b>Custom influence surcharge</b><div class="sw25-cw-hint">Optional MP override instead of rank, including 0. Leave blank to use selected rank.</div></div><input type="number" name="influenceManual" min="0" step="1" placeholder="MP" class="sw25-cw-num"></label>`;
  }
  h += extraHTML;
  h += step("adjust", "Adjust cost by hand", "For GM rulings, discounts or extra costs", 0, -999, "Add or remove MP from the final cost.");
  h += `<div class="sw25-cw-total"><span>Final cost: <b class="sw25-cw-cost">${base}</b> MP</span><span>${esc(poolLabel)}: <b class="sw25-cw-pool">${mp} / ${mpMax}</b></span></div>`;
  h += `<div class="sw25-cw-pay"><div class="sw25-cw-paytitle">Pay with</div>`;
  h += `<label class="sw25-cw-opt" data-tooltip="${noMP ? "This character has no MP of their own (e.g. Grassrunner): use Mako Stones." : "MP is only taken when you press Cast."}"><input type="checkbox" name="spendMP" ${noMP ? "disabled" : "checked"}> ${esc(spendLabel)}${noMP ? " (no MP: stones only)" : ""}</label>`;
  if (stones.length) {
    h += `<div class="sw25-cw-hint">Mako Stones: pick up to ${limit} (a stone pays first, your MP pays the rest)</div>`;
    h += stones.map((s, i) => `<label class="sw25-cw-opt" data-tooltip="${esc(s.name)}: ${s.value}/${s.max} points left${s.qty > 1 ? ` · ×${s.qty} in the stack` : ""}${s.daily ? " · refills daily" : ""}"><input type="checkbox" name="stone" value="${esc(s.id)}" ${noMP && i === 0 ? "checked" : ""}> ${esc(s.name)} <span class="sw25-cw-hint">${s.value}/${s.max} pts${s.qty > 1 ? ` ×${s.qty}` : ""}${s.daily ? " · daily" : ""}</span></label>`).join("");
  }
  h += `</div><div class="sw25-cw-plan"></div><div class="sw25-cw-warn" hidden></div></div>`;
  return h;
}

/** Spell list row helper for the sheet (precomputed, so the template stays simple). */
/** Spell has Active Effects to hand out (sheet context gives an array, a live Item a Collection). */
export function hasSpellEffects(item) {
  const e = item?.effects;
  return !!e && (Array.isArray(e) ? e.length : (e.size ?? 0)) > 0;
}
/** Spell carries an Item Macro (Item Macro module: flags.itemacro.macro.command). */
export function hasItemMacro(item) {
  return !!String(item?.flags?.itemacro?.macro?.command ?? "").trim();
}

export function rowData(item) {
  const i = spellInfo(item);
  const timing=itemTiming(item);
  return { sub: subLine(i), shortSub: [i.school,i.level?`Lv${i.level}`:"",i.status?`can cause ${i.status.label}`:""].filter(Boolean).join(" · "), timing:timing.label,timingTip:timing.tip,checkHint:timing.checkHint,resist:i.resist||"—", mp: isVariableMpText(i.mpText) ? i.mpText : i.mp === "" ? (i.mpText || "—") : `${i.mp} MP`, target: i.target, range: i.range, duration: i.duration, hasStatus: !!i.status,
    hasEffects: hasSpellEffects(item), hasMacro: hasItemMacro(item), hasPower:i.powerRate!=null&&i.powerRate!=="" };
}
