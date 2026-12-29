import {featPredecessors,previousFeatHTML} from "../rules/feat-predecessors.mjs";
import { recoveryKind } from "../rules/recovery-info.mjs";
import { itemPowerReferencesHTML } from "../rules/item-power-reference.mjs";
import { declareSlugsFor } from "../rules/ability-use.mjs";
import { isDeclared } from "../rules/combat-state.mjs";
import { setDeclare } from "../rules/combat-ui.mjs";
/** Compact player sheet presentation shortcuts; all resolution goes through CE's existing handlers. */
import { activeEffectBadges, featureAvailability } from "./sheet-feedback.mjs";
import { decorateStatIndicators } from "./stat-badges.mjs";
import { compactModel, favoriteChange, actorPinKey } from "./compact-model.mjs";
import { decorateCompactRows } from "./compact-row-controls.mjs";
export { decorateCompactRows } from "./compact-row-controls.mjs";
import { actorClasses, rollSkillCheck } from "./skill-check-ui.mjs";
import { PACKAGE_ABILITY } from "../rules/skill-checks.mjs";
import { attackWithWeapon } from "../rules/attack-flow.mjs";
import { postSpellDescription, castSpellFlow } from "../rules/spell-flow.mjs";
import { postTechnique } from "../rules/technique-ui.mjs";
import { useConsumable } from "../ce7/equipcard.mjs";
const SYS="sw25-ce", sym=(n)=>Number.isFinite(Number(n))?(Number(n)>=0?"+":"")+Number(n):"—";
const i18n=(k,d)=>game.i18n.has?.(k)?game.i18n.localize(k):d;
const titles={weapons:"Equipped weapons & attacks",features:"Combat feats & features",consumables:"Recovery & items",magic:"Magic & techniques"};
export function prepareCompactContext(sheet,context) {
  const actor=sheet.actor,classes=actorClasses(actor);
  const pins=game.user.getFlag(SYS,"compactPins")?.[actorPinKey(actor.uuid)];
  const weaponSlots={};
  for(const slot of [...(context.equipCard?.left??[]),...(context.equipCard?.right??[]),...(context.equipCard?.bottom??[])])if(slot.item?.id&&["mainHand","offHand"].includes(slot.key))weaponSlots[slot.item.id]=slot.key==="mainHand"?"Main hand":"Off hand";
  const model=compactModel(actor.items,context.weaponCards,context.skillChecks,pins,{weaponSlots,advLevel:actor.system.attributes?.advlevel?.value,declare:actor.getFlag(SYS,"declare"),
    initiative:context.initiativeInfo,loot:context.lootRollBonus,evasion:actor.system.dodgebase,
    fortitude:context.contentItem?.vitRes?.system?.checkbase,willpower:context.contentItem?.mndRes?.system?.checkbase
  });
  const pkgs=Object.entries(PACKAGE_ABILITY).map(([key,ability])=>{
    const candidates=classes.filter(c=>c.level>0&&c.grants.some(g=>g.package===key));
    const cls=candidates[0], bonus=Number(actor.system.abilities?.[ability]?.mod)||0;
    return {key,label:i18n("SW25.V2.SkillChecks.Group."+key,key[0].toUpperCase()+key.slice(1)),value:cls?sym(cls.level+bonus):"—",tip:cls?cls.name+" "+cls.level+" + "+ability.toUpperCase()+" "+bonus+" (base package; individual modifiers appear in Skills)":"No class grants this package"};
  });
  const matrix=classes.filter(c=>c.level>0&&c.grants.some(g=>Object.hasOwn(PACKAGE_ABILITY,g.package))).map(c=>({name:c.name,level:c.level,values:Object.entries(PACKAGE_ABILITY).map(([key,a])=>c.grants.some(g=>g.package===key)?sym(c.level+(Number(actor.system.abilities?.[a]?.mod)||0)):"—")}));
  const activeEffects=activeEffectBadges(actor,{combat:game.combat?.started?game.combat:null,worldTime:game.time?.worldTime??0});
  context.compact={...model,classes:classes.filter(c=>c.level>0),packages:pkgs,matrix,groups:model.groups.map(g=>({...g,title:titles[g.key]})),activeEffects,favoritesOpen:sheet.favoritesOpen, fumbleXP:Math.max(0,Number(actor.system.attributes?.fumble)||0)*50,arrange:!!sheet._compactArrange,search:sheet._compactSearch??{},filter:sheet._compactFilter??{}};
  sheet._compactModel=model;
}
const findKey=(sheet,key)=>sheet._compactModel?.rows.find(x=>x.key===key);
const escape=val=>foundry.utils.escapeHTML(String(val??""));
async function reference(actor,item) {
  if(recoveryKind(item)){const {postRecoveryItem}=await import("../rules/recovery-flow.mjs");return postRecoveryItem(actor,item);}
  const desc=await foundry.applications.ux.TextEditor.implementation.enrichHTML(item.system?.description??"",{relativeTo:item});
  return ChatMessage.create({speaker:ChatMessage.getSpeaker({actor}),content:'<div class="sw25-item-reference"><b>'+escape(item.name)+'</b><p>Reference only — no resources spent.</p>'+desc+itemPowerReferencesHTML(item,{existingContent:desc})+previousFeatHTML(await featPredecessors(item))+'</div>',rollMode:globalThis.sw25RollMode?.()});
}
/** Use the current actor/item on every click, never stale computed preview data. */
export async function runCompactShortcut(sheet,key,action) {
  if(!sheet.isEditable||!sheet.actor?.isOwner)return;
  const row=findKey(sheet,key),actor=sheet.actor;
  if(!row)return;
  if(row.route==="check") return rollSkillCheck(actor,row.id,{combat:!!row.combat});
  const quick={initiative:".sw-cp-init",loot:".sw25-plain-loot",evasion:".sw-cp-evasion",fortitude:".sw-cp-fortitude .rollable",willpower:".sw-cp-willpower .rollable"};
  if(quick[row.route]){sheet.element?.[0]?.querySelector(quick[row.route])?.click();return;}
  const item=actor.items.get(row.id);if(!item)return;
  if(action==="open"||row.route==="open")return item.sheet.render(true);
  const available=featureAvailability(item,actor.items,actor.system.attributes?.advlevel?.value);
  if(!available.eligible)return ui.notifications.warn(available.reason);
  if(action==="declare"){const slugs=declareSlugsFor(item);if(slugs.length)return setDeclare(actor,slugs,!isDeclared(actor.getFlag(SYS,"declare"),slugs));return;}
  if(action==="reference")return item.type==="spell"?postSpellDescription(actor,item):reference(actor,item);
  if(row.route==="spell")return action==="cast"?castSpellFlow(actor,item):postSpellDescription(actor,item);
  if(row.route==="weapon")return attackWithWeapon(actor,item,action==="damage"?"damage":"attack");
  if(row.route==="technique")return postTechnique(actor,item);
  if(row.route==="consumable")return useConsumable(actor,item);
  return item.roll();
}
function applyFilter(sheet,root,tab) {
  const pane=root.querySelector('.sw-cp-main .tab[data-tab="'+tab+'"]');if(!pane)return;
  const query=String(sheet._compactSearch?.[tab]??"").trim().toLowerCase(),filter=sheet._compactFilter?.[tab]??"all";
  const items=tab==="skills"?pane.querySelectorAll(".sw-skc .skc-row[data-check]"):tab==="combat"?pane.querySelectorAll(".sw-cp-action-list .sw-cp-action"):tab==="magic"?pane.querySelectorAll(".sw-cp-magic-content li.item[data-item-id]"):[];
  for(const row of items)row.classList.toggle("sw-cp-search-hide",!!query&&!row.textContent.toLowerCase().includes(query));
  if(tab==="skills")for(const group of pane.querySelectorAll(".skc-group"))group.classList.toggle("sw-cp-filter-hide",filter!=="all"&&group.dataset.package!==filter);
  if(tab==="combat")for(const group of pane.querySelectorAll(".sw-cp-action-list"))group.classList.toggle("sw-cp-filter-hide",filter!=="all"&&group.dataset.group!==filter);
  for(const btn of pane.querySelectorAll("[data-compact-filter]"))btn.classList.toggle("active",btn.dataset.compactFilter===filter);
}
/** Preserve row controls and columns while opening a full-width sibling panel. */
export function toggleCompactDescription(sheet,button) {
  const panel=button.closest(".sw-cp-action")?.querySelector(":scope > .sw-cp-desc");
  if(!panel)return;
  const expanded=button.getAttribute("aria-expanded")!=="true";
  button.setAttribute("aria-expanded",String(expanded));panel.hidden=!expanded;
  (sheet._sw25Adv??={})[button.dataset.cpDetail]=expanded;
}
export function bindCompactListeners(sheet,html) {
  const root=html?.[0]??html;
  if(!root?.querySelector(".sw-compact"))return;
  decorateCompactRows(sheet,root);
  html.on("click","[data-cp-detail]",ev=>{ev.preventDefault();ev.stopPropagation();toggleCompactDescription(sheet,ev.currentTarget);});
  html.on("click","[data-compact-run]",async ev=>{ev.preventDefault();ev.stopPropagation();const b=ev.currentTarget;if(b.disabled)return;b.disabled=true;try{await runCompactShortcut(sheet,b.dataset.compactRun,b.dataset.compactAction);}finally{b.disabled=b.getAttribute("aria-disabled")==="true";}});
  html.on("click","[data-fav-key]",async ev=>{
    ev.preventDefault();ev.stopPropagation();const b=ev.currentTarget,key=b.dataset.favKey,op=b.dataset.favOp??"toggle";
    const user=game.user,k=actorPinKey(sheet.actor.uuid);
    const all={...(user.getFlag(SYS,"compactPins")??{})},model=sheet._compactModel;
    all[k]=favoriteChange(Array.isArray(all[k])?all[k]:model.pins,key,op,model.rows.map(r=>r.key));
    await user.setFlag(SYS,"compactPins",all);sheet.render(false);
  });
  html.on("click","[data-compact-arrange]",ev=>{ev.preventDefault();sheet._compactArrange=!sheet._compactArrange;root.querySelector(".sw-cp-favorites")?.classList.toggle("arranging",sheet._compactArrange);});
  html.on("input","[data-compact-search]",ev=>{const tab=ev.currentTarget.dataset.compactSearch;(sheet._compactSearch??={})[tab]=ev.currentTarget.value;applyFilter(sheet,root,tab);});
  html.on("click","[data-compact-filter]",ev=>{ev.preventDefault();const tab=ev.currentTarget.closest(".tab")?.dataset.tab;if(!tab)return;(sheet._compactFilter??={})[tab]=ev.currentTarget.dataset.compactFilter;applyFilter(sheet,root,tab);});
  html.on("click","[data-open-package]",ev=>{ev.preventDefault();(sheet._compactFilter??={}).skills=ev.currentTarget.dataset.openPackage;sheet._tabs?.[0]?.activate?.("skills");applyFilter(sheet,root,"skills");});
  for(const tab of ["combat","skills","magic"])applyFilter(sheet,root,tab);
}

/** Upgrade actual roll/ability text with signed changes and prevent level-locked
 * cards from accidentally invoking the old delegated handlers. Details remain readable. */
export function decorateSheetFeedback(sheet,html) {
  const root=html?.[0]??html, actor=sheet.actor;
  if(!root?.querySelectorAll||actor?.type!=="character")return;
  decorateStatIndicators(sheet,root);
  // Keep the actual character feat/racial rows visible. Each locked control retains
  // a textual reason; capture before jQuery or a later technique hook can execute.
  const currentLock=id=>featureAvailability(actor.items.get(id),actor.items,actor.system.attributes?.advlevel?.value);
  const actions=".sw-declare,.ce7-roll,.rollable,.powerrollable,.applyeffect,.execitemmacro,.sw-use,.sw-tech-post,.sw-tech-reference,.sw-tech-name,.sw25-spell-cast,.sw25-spell-name,[data-compact-run]:not([data-compact-action=open]),.mpcost,.hpcost";
  for(const row of root.querySelectorAll("[data-item-id]")){
    const item=actor.items.get(row.dataset.itemId);if(!item||!["combatability","raceability"].includes(item.type))continue;
    const lock=currentLock(row.dataset.itemId);if(lock.eligible)continue;
    row.classList.add("sw-feature-locked");
    if(!row.querySelector(".sw-cp-locked")){
      const place=row.querySelector(".item-name,.ce7-feat-show,.ce7-feat-slot .nm")??row;
      const label=document.createElement("small");label.className="sw-cp-locked";label.textContent="🔒 "+lock.reason;place.append(label);
    }
    for(const b of row.querySelectorAll(actions)){
      b.setAttribute("aria-disabled","true");b.title=lock.reason;b.dataset.tooltip=lock.reason;
      if(b.tagName==="BUTTON")b.disabled=true;
    }
  }
  const prevent=event=>{
    if(event.type==="keydown"&&!["Enter"," "].includes(event.key))return;
    const action=event.target.closest?.(actions);if(!action)return;
    const id=action.closest("[data-item-id]")?.dataset.itemId;
    if(!id||currentLock(id).eligible)return;
    event.preventDefault();event.stopImmediatePropagation();
    ui.notifications?.warn(currentLock(id).reason);
  };
  root.addEventListener("click",prevent,true);
  root.addEventListener("keydown",prevent,true);
}
