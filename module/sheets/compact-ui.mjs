/** Compact player sheet presentation shortcuts; all resolution goes through CE's existing handlers. */
import { compactModel, favoriteChange, actorPinKey, techniqueSummary, TECHNIQUE_KINDS } from "./compact-model.mjs";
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
  const model=compactModel(actor.items,context.weaponCards,context.skillChecks,pins,{weaponSlots,
    initiative:context.initiativeInfo,loot:context.lootRollBonus,evasion:actor.system.dodgebase,
    fortitude:context.contentItem?.vitRes?.system?.checkbase,willpower:context.contentItem?.mndRes?.system?.checkbase
  });
  const pkgs=Object.entries(PACKAGE_ABILITY).map(([key,ability])=>{
    const candidates=classes.filter(c=>c.level>0&&c.grants.some(g=>g.package===key));
    const cls=candidates[0], bonus=Number(actor.system.abilities?.[ability]?.mod)||0;
    return {key,label:i18n("SW25.V2.SkillChecks.Group."+key,key[0].toUpperCase()+key.slice(1)),value:cls?sym(cls.level+bonus):"—",tip:cls?cls.name+" "+cls.level+" + "+ability.toUpperCase()+" "+bonus+" (base package; individual modifiers appear in Skills)":"No class grants this package"};
  });
  const matrix=classes.filter(c=>c.level>0&&c.grants.some(g=>Object.hasOwn(PACKAGE_ABILITY,g.package))).map(c=>({name:c.name,level:c.level,values:Object.entries(PACKAGE_ABILITY).map(([key,a])=>c.grants.some(g=>g.package===key)?sym(c.level+(Number(actor.system.abilities?.[a]?.mod)||0)):"—")}));
  const activeEffects=Array.from(actor.effects??[]).filter(e=>!e.disabled&&!e.isSuppressed).map(e=>({name:e.name,img:e.img??e.icon}));
  context.compact={...model,classes:classes.filter(c=>c.level>0),packages:pkgs,matrix,groups:model.groups.map(g=>({...g,title:titles[g.key]})),activeEffects,arrange:!!sheet._compactArrange,search:sheet._compactSearch??{},filter:sheet._compactFilter??{}};
  sheet._compactModel=model;
}
const findKey=(sheet,key)=>sheet._compactModel?.rows.find(x=>x.key===key);
const escape=val=>foundry.utils.escapeHTML(String(val??""));
async function reference(actor,item) {
  const desc=await foundry.applications.ux.TextEditor.implementation.enrichHTML(item.system?.description??"",{relativeTo:item});
  return ChatMessage.create({speaker:ChatMessage.getSpeaker({actor}),content:'<div class="sw25-item-reference"><b>'+escape(item.name)+'</b><p>Reference only — no resources spent.</p>'+desc+'</div>',rollMode:globalThis.sw25RollMode?.()});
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
  if(action==="reference")return item.type==="spell"?postSpellDescription(actor,item):reference(actor,item);
  if(row.route==="spell")return action==="cast"?castSpellFlow(actor,item):postSpellDescription(actor,item);
  if(row.route==="weapon")return attackWithWeapon(actor,item,action==="damage"?"damage":"attack");
  if(row.route==="technique")return postTechnique(actor,item);
  if(row.route==="consumable")return useConsumable(actor,item);
  return item.roll();
}
function pinButton(key,pinned) {
  const button=document.createElement("button");
  button.type="button";button.className="sw-cp-pin"+(pinned?" pinned":"");button.dataset.favKey=key;button.dataset.favOp="toggle";
  button.textContent=pinned?"★":"☆";button.title=pinned?"Remove from favorites":"Pin to favorites";button.setAttribute("aria-label",button.title);button.setAttribute("aria-pressed",String(pinned));return button;
}
/** On legacy partials insert only a star, no new direct roll controls. Existing
 * technique, casting, inventory, class and skill listeners remain unchanged. */
export function decorateCompactRows(sheet,root) {
  const pins=new Set(sheet._compactModel?.pins??[]),known=new Set(sheet._compactModel?.rows.map(r=>r.key)??[]);
  for(const row of root.querySelectorAll(".sw-cp-main li.item[data-item-id], .sw-cp-main .ce7-row[data-item-id], .sw-cp-main .ce7-feat-slot[data-item-id]")){
    const key="item:"+row.dataset.itemId;
    if(!known.has(key)||row.querySelector(".sw-cp-pin")||row.closest(".sw-cp-action-list"))continue;
    const end=row.querySelector(".sw25-sr-actions, .item-controls, .sw25-wc-btns, .item-name")??row;
    end.append(pinButton(key,pins.has(key)));
    const item=sheet.actor.items.get(row.dataset.itemId);
    if(item?.type==="spell"&&!row.querySelector(".sw-cp-spell-post")){
      const button=document.createElement("button");button.type="button";button.className="sw-cp-spell-post";
      button.dataset.compactRun=key;button.textContent="Post";button.title="Post spell description; no MP spent";
      end.prepend(button);
    }
    // Technique hook adds its own native Post and expand controls. Display the costs as
    // inert informational text (hide the old resource-spending controls as before).
    if(TECHNIQUE_KINDS.has(item?.type)&&!row.querySelector(".sw-cp-tech-info")){
      const name=row.querySelector(".item-name");
      if(name){const el=document.createElement("small");el.className="sw-cp-tech-info";el.textContent=techniqueSummary(item);name.append(el);}
    }
  }
  for(const row of root.querySelectorAll(".sw-cp-main .skc-row[data-check]")){
    const key="check:"+row.dataset.check;
    if(!known.has(key)||row.querySelector(".sw-cp-pin"))continue;
    const end=row.querySelector(".skc-rolls")??row;end.append(pinButton(key,pins.has(key)));
  }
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
export function bindCompactListeners(sheet,html) {
  const root=html?.[0]??html;
  if(!root?.querySelector(".sw-compact"))return;
  decorateCompactRows(sheet,root);
  html.on("click","[data-compact-run]",async ev=>{ev.preventDefault();ev.stopPropagation();const b=ev.currentTarget;if(b.disabled)return;b.disabled=true;try{await runCompactShortcut(sheet,b.dataset.compactRun,b.dataset.compactAction);}finally{b.disabled=false;}});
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
