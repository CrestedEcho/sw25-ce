/**
 * sw25-ce damage chat card: PURE helpers (unit-tested).
 * Crits chain more power-table rolls at the same Power; the bonus is added ONCE. A natural 2 on the
 * first roll = 0 damage. Defense is subtracted for physical damage only (magic / fixed skip it),
 * BEFORE the multiplier; fractions round up. ×−1 heals the amount (no Defense); ×0 does nothing.
 */
import { powerButtonHTML } from "./power-table-ui.mjs";
import { partPickerHTML, partsFromChoice, partDefense } from "./part-pick.mjs";
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const num = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);

export const MULTS = [
  { v: -1, label: "Heal", tip: "Heal this amount instead (no Defense)" },
  { v: 0, label: "×0", tip: "No effect" },
  { v: 0.25, label: "×¼", tip: "Quarter (rounded up)" },
  { v: 0.5, label: "×½", tip: "Half (rounded up), e.g. resisted" },
  { v: 1, label: "×1", tip: "Full" },
  { v: 2, label: "×2", tip: "Double" },
];
export const multLabel = (m) => MULTS.find((x) => x.v === Number(m))?.label ?? `×${m}`;
export const validMult = (m) => MULTS.some((x) => x.v === Number(m));

/**
 * rolls: [{ dice:[a,b], natural, value }] in order (first + crit rerolls). bonusParts: [{label,value}].
 * Returns { lines:[{label, value, note}], crits, fumble }.
 */
export function damageBreakdown({ rolls = [], bonusParts = [], bonus = 0, power = null, crit = null, half = false, fumble = false, rollLabel = null, criticalCount = null, powMod = null, halfPowMod = 0 } = {}) {
  const lines = [];
  rolls.forEach((r, i) => lines.push({ label: i === 0 ? (rollLabel ?? `Power ${r.power ?? power ?? "?"} roll`) : (r.power == null ? `Critical roll ${i}` : `Critical follow-up ${i} (Power ${r.power})`), dice: r.dice, natural: r.natural, modified: r.total, value: num(r.value), modifiers: r.modifiers, source: r.selectedSource, critical:r.critical }));
  if (fumble) return { lines, crits:0, fumble:true, crit };
  const shown = bonusParts.filter((p) => num(p.value) !== 0);
  // Source-provided parts are the base flat damage bonus. Separate the post-half bonus
  // rather than showing it among modifiers that are halved.
  const base = powMod == null ? num(bonus) : num(powMod);
  const sum = shown.reduce((a, p)=>a+num(p.value),0);
  for (const p of shown) lines.push({ label: p.label, value: num(p.value), bonus: true });
  if (base !== sum) lines.push({ label: "Other modifiers", value: base-sum, bonus: true });
  if (half) lines.push({ label: "Half power (rounded up)", value: Math.ceil((rolls.reduce((a,r)=>a+num(r.value),0)+base)/2) });
  if (powMod != null && num(halfPowMod)) lines.push({label: half ? "Bonus after halving" : "Extra bonus", value:num(halfPowMod), bonus:true});
  return { lines, crits: criticalCount ?? Math.max(0, rolls.length - 1), fumble: !!fumble, crit };
}

/** One apply row: amount, target Defense, kind, multiplier (+ revealed weak-point bonus) -> numbers + the plain-words text. */
export function applyRow(amount, defense, { kind = "physical", mult = 1, weak = 0 } = {}) {
  const base = Math.max(0, Math.floor(num(amount)));
  const m = validMult(mult) ? Number(mult) : 1;
  if (m === -1) return { base, defense: 0, after: base, mult: m, final: base, heal: true, text: `${base} → heal ${base}` };
  const def = kind === "physical" ? Math.max(0, Math.floor(num(defense))) : 0;
  const cut = Math.max(0, base - def);
  const w = kind !== "fixed" && cut > 0 ? Math.max(0, Math.floor(num(weak))) : 0;
  const after = cut + w;
  const final = m === 0 ? 0 : Math.ceil(after * m);
  let first = kind === "physical" ? `${base} damage − ${def} Defense = ${cut}` : `${base} damage`;
  if (w) first += ` + ${w} weak point = ${after}`;
  return { base, defense: def, after, mult: m, final, heal: false, text: `${first} ${multLabel(m)} → ${final}` };
}

const sourceLabel = s => ({item:"Item table",journal:"World reference",bundled:"Bundled table",mixed:"Mixed reference",natural2:"No lookup (natural 2)"}[s] ?? "Missing table row");
const signed = v => num(v) < 0 ? `−${Math.abs(num(v))}` : `+${num(v)}`;

/** Visible per-roll timeline; used by attack, spell and technique cards.
 * A pending chain has exactly one next action and never an Apply button.
 */
export function powerChainHTML(chain, { button = true } = {}) {
  if (!chain?.rolls?.length) return "";
  let subtotal = 0;
  const critCount = chain.rolls.filter(r=>r.critical).length;
  const steps = chain.rolls.map((r,i)=>{
    subtotal += num(r.value);
    const labels = [...(r.modifiers??[]),...(r.rateModifiers??[])].map(m=>`<span>${esc(m.label)}: ${m.value!=null ? signed(m.value) : `${esc(m.from)} → ${esc(m.to)}`}</span>`).join("");
    const end = r.natural===2
      ? (i ? '<strong class="sw25-chain-stop">Double 1 · chain ended, previous damage retained</strong>' : '<strong class="sw25-chain-stop">Fumble · no damage (+50 XP)</strong>')
      : r.critical ? `<strong class="sw25-chain-crit">CRITICAL ×${chain.rolls.slice(0,i+1).filter(x=>x.critical).length}!</strong>` : "";
    return `<div class="sw25-chain-step ${r.critical?"critical":""}"><div class="sw25-chain-step-title"><b>${i ? `Follow-up ${i}` : "First roll"}</b><span class="sw25-chain-dice">${r.dice.map(d=>`<span>${esc(d)}</span>`).join("")}</span><span> = ${esc(r.natural)}${r.total!==r.natural?` → ${esc(r.total)}`:""}</span><b class="sw25-chain-gain">${signed(r.value)}</b></div><div class="sw25-chain-step-meta">Power ${esc(r.power)} · ${esc(sourceLabel(r.selectedSource??r.source))} · running table total: ${subtotal}</div>${labels?`<div class="sw25-chain-mods">${labels}</div>`:""}${end}</div>`;
  }).join("");
  return `<div class="sw25-power-chain" data-chain-pending="${!!chain.pending}">${steps}${chain.pending ? `<div class="sw25-chain-banner level-${Math.min(critCount,3)}" role="status"><b>CRITICAL${critCount>1?` CHAIN ×${critCount}`:""}!</b><small>Keep rolling; table damage accumulates. Flat bonus applies once.</small></div>${button?`<button type="button" class="sw25-chain-next" data-chain-step="${chain.rolls.length}"><i class="fas fa-dice"></i> Roll again</button>`:""}` : '<div class="sw25-chain-complete">Power roll complete.</div>'}</div>`;
}

/** Damage card body (state = { name, img, total, label, formula, breakdown, fumble }). Apply panel is filled live. */
export function damageCardHTML(s) {
  const bd = s.breakdown?.lines ?? [];
  const li = bd.map((l) => `<li><span>${esc(l.label)}${l.dice ? ` <small>(${l.dice.join(" + ")} = ${l.natural}${l.modified!=null&&l.modified!==l.natural?` → ${l.modified}`:""})</small>` : ""}</span><b>${l.value == null ? "" : l.bonus ? (l.value < 0 ? `− ${-l.value}` : `+ ${l.value}`) : l.value}</b></li>`).join("");
  const crits = !s.chain && s.breakdown?.crits ? ` <span class="sw25-ac-nat crit">${s.breakdown.crits} critical${s.breakdown.crits > 1 ? "s" : ""}</span>` : "";
  const fum = s.fumble ? ` <span class="sw25-ac-nat fail">Fumble: natural 2, automatic failure, 0 damage · +50 XP</span>` : "";
  const critParts=(s.critParts??[]).map(p=>`<li><span>${esc(p.label)} (critical threshold)</span><b>${signed(p.value)}</b></li>`).join("");
  const refs = (s.powerReferences??[]).map(r=>powerButtonHTML(r.power,{row:r.row,source:r.source,highlight:r.total})).join(" ");
  return `<div class="sw25-ac sw25-dc" data-sw25-dc>`
    + `<header class="sw25-ac-head">${s.img ? `<img src="${esc(s.img)}" alt="">` : ""}<div><b>${esc(s.name)}</b><small>Damage ${esc(s.label ?? "")}</small></div></header>`
    + `<div class="sw25-ac-row"><div class="sw25-ac-res"><span class="sw25-ac-total big">${esc(s.total)}</span>${s.chain?.pending ? " <small>Running damage (not final)</small>" : ""}${crits}${fum}`
    + `${s.chain ? powerChainHTML(s.chain) : ""}<details class="sw25-ac-bd"><summary>${esc(s.formula ?? "")}</summary>${refs}<ul>${critParts}${li}<li class="tot"><span>Total</span><b>${esc(s.total)}</b></li></ul></details></div></div>`
    + (s.fumble || s.chain?.pending ? "" : s.applied ? `<div class="sw25-chain-complete">${s.applied==="submitted"?"Damage submitted to GM for remaining targets.":"Damage already applied."}</div>` : `<details class="sw25-dc-apply" open><summary><i class="fas fa-heart-crack"></i> Apply</summary><div class="sw25-dc-panel"></div></details>`)
    + `</div>`;
}

/** Per-part apply preview (Defense / resistance separately). hits = [{ i, defense, weak }]. */
function rowPreviews(amount, r, kind, mult) {
  const ids = r.parts?.length > 1 ? partsFromChoice(r.parts, r.part) : [null];
  return ids.map((i) => {
    const hit = r.hits?.find((h) => h.i === i);
    const def = i == null ? r.defense : (hit?.defense ?? partDefense(r.parts, i));
    const weak = i == null ? (r.weak?.[kind] ?? 0) : (hit?.weak?.[kind] ?? r.weak?.[kind] ?? 0);
    const a = applyRow(amount, def, { kind, mult, weak });
    return { i, name: i == null ? null : (r.parts[i]?.name || "Part"), ...a };
  });
}

/** Apply panel inner HTML. rows = [{ id, name, img, defense, parts?, part?, showHp?, hits? }] (parts: multi-part stat block -> part picker); opts = { kind, pool, mults: {id: m} }.
 * Part labels include HP only when row.showHp is true (set at render time for the GM / owners). */
export function applyPanelHTML(amount, rows, { kind = "physical", pool = "hp", mults = {}, empty = "Select tokens on the map (or set your character) to apply.", allLabel = "All parts" } = {}) {
  const opt = `<div class="sw25-dc-opts" data-tooltip="Damage type and pool">`
    + ["physical", "magic", "fixed"].map((k) => `<label><input type="radio" name="kind" value="${k}" ${k === kind ? "checked" : ""}> ${k[0].toUpperCase() + k.slice(1)}</label>`).join("")
    + ` · ` + ["hp", "mp"].map((p) => `<label><input type="radio" name="pool" value="${p}" ${p === pool ? "checked" : ""}> ${p.toUpperCase()}</label>`).join("") + `</div>`;
  if (!rows.length) return opt + `<div class="sw25-ac-hint">${esc(empty)}</div>`;
  const body = rows.map((r) => {
    const m = mults[r.id] ?? 1; const previews = rowPreviews(amount, r, kind, m); const a = previews[0] ?? applyRow(amount, r.defense, { kind, mult: m, weak: r.weak?.[kind] ?? 0 });
    const text = previews.length > 1 ? previews.map((p) => `${p.name}: ${p.text}`).join("; ") : a.text;
    const final = previews.length > 1
      ? previews.map((p) => `${p.heal ? "+" : p.final ? "−" : ""}${p.final}`).join(" / ")
      : `${a.heal ? "+" : a.final ? "−" : ""}${a.final}`;
    const sel = MULTS.map((x) => `<button type="button" class="sw25-dc-m ${x.v === a.mult ? "on" : ""}" data-id="${esc(r.id)}" data-m="${x.v}" data-tooltip="${esc(x.tip)}">${x.label}</button>`).join("");
    const picker = r.parts?.length > 1 ? partPickerHTML(r.parts, r.part, { id: r.id, showHp: !!r.showHp, allOption: true, allLabel: r.allLabel ?? allLabel }) : "";
    return `<div class="sw25-dc-target" data-id="${esc(r.id)}">${r.img ? `<img src="${esc(r.img)}" alt="">` : ""}<div class="sw25-dc-tinfo"><b>${esc(r.name)}</b>${picker}<small>${esc(text)}</small><div class="sw25-dc-mults">${sel}</div></div>`
      + `<span class="sw25-dc-final ${a.heal ? "heal" : ""}">${final}</span></div>`;
  }).join("");
  return opt + body + `<button type="button" class="sw25-dc-go"><i class="fas fa-check"></i> Apply</button>`;
}
