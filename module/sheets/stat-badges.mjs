import { statIndicators } from "./sheet-feedback.mjs";

/** Render read-only signed modifiers on prepared character-sheet values. */
export function decorateStatIndicators(sheet,root) {
  const actor=sheet.actor;
  if(!root?.querySelectorAll||actor?.type!=="character")return;
  const stats=statIndicators(actor,sheet._sheetFeedbackContext??{});
  for(const row of root.querySelectorAll(".skc-row[data-check] .skc-roll"))
    row.dataset.swStat="check."+row.closest("[data-check]").dataset.check;
  // Classic fallback uses the same underlying sheet and native values.
  const legacyMap={Accuracy:"accuracy",DamagePCB:"damage",Evasion:"evasion",Defense:"defense",MagicDefense:"magicDefense",Fortitude:"fortitude",Willpower:"willpower",Move:"move"};
  if(!sheet.compactLayout) {
    for(const tile of root.querySelectorAll(".combat .stat")) {
      const label=tile.querySelector(".n")?.textContent?.trim()??"";
      for(const [key,name] of Object.entries(legacyMap))if(label.startsWith(game.i18n.localize("SW25.V2."+key)))tile.dataset.swStat=name;
    }
    for(const [key,loc] of [["dex","Dex"],["agi","Agi"],["str","Str"],["vit","Vit"],["int","Int"],["mnd","Mnd"]]){
      for(const ab of root.querySelectorAll(".ab"))if(ab.dataset.tooltip===game.i18n.localize("SW25.V2.Tip.Ab"+loc))ab.dataset.swStat="ability."+key;
    }
    root.querySelector(".bar.hp")?.setAttribute("data-sw-stat","hp.max");
    root.querySelector(".bar.mp")?.setAttribute("data-sw-stat","mp.max");
    root.querySelector(".sw-init")?.setAttribute("data-sw-stat","initiative");
  }
  const addBadge=(host,info,el=host)=>{
    if(!host||!info||host.querySelector(":scope > .sw-stat-change"))return;
    host.classList.add("sw-stat-adjusted","sw-stat-"+info.color);
    const span=document.createElement("small");span.className="sw-stat-change";
    const vital=el.matches(".bar.hp, .bar.mp");
    if(vital){
      span.classList.add("sw-vital-bonus");
      span.textContent=info.text;
      span.setAttribute("aria-label",`Maximum ${el.classList.contains("hp")?"HP":"MP"} modifier ${info.text}`);
    }else span.textContent="("+info.text+")";
    el.dataset.tooltip=escape(info.tip.replaceAll("\n"," · "));el.title=info.tip;
    host.append(span);
  };
  for(const el of root.querySelectorAll("[data-sw-stat]")) {
    const k=el.dataset.swStat,info=stats[k],target=el.querySelector(".v")??el.querySelector(":scope > span:not(.ico)")??el;
    if(info)addBadge(target,info,el);
    if(k==="damage"&&stats["damage.crit"]){
      const crit=stats["damage.crit"],host=document.createElement("span");host.className="sw-stat-crit";host.textContent="C "+crit.total;
      el.append(host);addBadge(host,crit);
    }
    if(k.startsWith("ability.")){
      const mod=stats["bonus."+k.slice(8)];if(mod)addBadge(el.querySelector(".b"),mod);
    }
  }
}
