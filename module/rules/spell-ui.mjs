/**
 * sw25-ce spell cast options dialog (MP cost): influence surcharge checkbox per cast and
 * Metamagic/Targets target count (MP x targets), with a live cost preview.
 * Returns { cost, label } or null when cancelled. Without applicable rules: no dialog.
 */
import * as SC from "./spell-cast.mjs";
import { deityFor } from "./god-resolver.mjs";

const esc = (s) => foundry.utils.escapeHTML?.(String(s ?? "")) ?? String(s ?? "");
/** Deity rank from the matching CE journal packs; unknown/manual ranks remain null. */
export async function godRank(slug) {
  return (await deityFor(slug))?.rank ?? null;
}

/** Context the dialog needs (pure data, separated for clarity). */
export async function castOptionsFor(actor, item) {
  const eng = actor?.system?._rules;
  if (!eng || item?.type !== "spell") return { surcharges: [], targets: null };
  const skill = item.system?.checkskill;
  const surcharges = [];
  for (const r of SC.surchargeRules(eng.active)) {
    if (skill && r.source && skill !== r.source) continue;
    const manual=String(r.choices.godRank??"").trim().toLowerCase();
    // An explicit recognized manual rank takes precedence. Invalid values do
    // not silently become a ranked deity with a zero surcharge.
    const rank=manual?(SC.GOD_RANKS.includes(manual)?manual:null):await godRank(r.choices.god);
    surcharges.push({ ...r, rank, mp: SC.influenceSurcharge(r, rank) });
  }
  return { surcharges: surcharges.filter((s) => s.mp > 0 || !s.rank), targets: SC.targetsRule(eng.active, { target: item.system?.target }) };
}

export async function spellCostOptions(actor, item, baseCost) {
  const base = Number(baseCost) || 0;
  const name = item?.name ?? "";
  const opt = await castOptionsFor(actor, item);
  if (!opt.surcharges.length && !opt.targets) return { cost: base, label: name };
  const sur = opt.surcharges[0];
  const tgt = opt.targets;
  const nTargets = game.user.targets?.size || 1;
  const ranks = !sur ? "" : `<option value="">Select rank…</option>`+SC.GOD_RANKS.map((r) => `<option value="${r}" ${r === sur.rank ? "selected" : ""}>${r} (+${SC.influenceSurcharge(sur, r)})</option>`).join("");
  const content = `<p><b>${esc(name)}</b> — MP ${base}</p>
    ${tgt ? `<label>Targets (${esc(tgt.source)}) <input type="number" name="targets" min="1" value="${nTargets}" style="width:48px"></label><br>` : ""}
    ${!sur ? "" : `<label><input type="checkbox" name="out"> Outside ${esc(sur.choices.god ?? "the god")}'s area of influence (${esc(sur.source)})</label>
    ${sur.rank ? `<input type="hidden" name="rank" value="${esc(sur.rank)}">` : `<br><label>Deity rank <select name="rank">${ranks}</select></label><br><label>Custom influence surcharge (MP; 0 allowed) <input type="number" name="influenceManual" min="0" step="1" placeholder="MP"></label>`}`}
    <p class="sw-cost-preview" style="font-weight:bold"></p>`;
  const read = (f) => {
    const influence=SC.resolveInfluenceSurcharge(sur,{outside:!!f.elements.out?.checked,rank:f.elements.rank?.value,manual:f.elements.influenceManual?.value});
    const targets = tgt?.multiplier ? Math.max(1, Math.floor(Number(f.elements.targets?.value) || 1)) : 1;
    return { base, targets, surcharge:influence.mp, valid:influence.valid, manual:influence.manual };
  };
  const res = await foundry.applications.api.DialogV2.prompt({
    window: { title: `${name}: MP cost` }, content,
    render: (_e, dlg) => {
      const f = dlg.element.querySelector("form");
      const upd = () => {const p=read(f);f.querySelector(".sw-cost-preview").textContent=p.valid?`MP ${SC.costLabel(p)}`:"Choose a deity rank or enter a non-negative whole MP surcharge.";};
      f.addEventListener("change", upd); f.addEventListener("input", upd); upd();
    },
    ok: { label: "Pay MP", callback: (_e,b)=>{const p=read(b.form);if(!p.valid){ui.notifications.warn("Choose a deity rank or enter a non-negative whole MP surcharge.");return null;}return p;} },
    rejectClose: false,
  }).catch(() => null);
  if (!res) return null;
  const total = SC.spellCostTotal(res);
  return { cost: total, label: total !== base||res.manual ? `${name} [${SC.costLabel(res)}${res.manual?" · manual influence surcharge":""}]` : name };
}
