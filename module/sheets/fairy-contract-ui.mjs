// Foundry-only UI for the purely tested fairy-contract rules.
import { fairyTamerLevel, fairyState, pickPattern, toggleDraftElement, renewFairyContract, fairyEligibility, ELEMENTS } from "../rules/fairy-contract.mjs";
const SYS="sw25-ce";
const safe=v=>foundry.utils.escapeHTML(String(v??""));
const save=(actor,state)=>actor.update({[`flags.${SYS}.fairyContract`]:state});
export function bindFairyContractUI(sheet,html){
  const actor=sheet.actor;
  if(!actor?.isOwner)return;
  html.on("click",".sw-fairy-pattern",async ev=>{
    ev.preventDefault();const result=pickPattern(fairyState(actor),Number(ev.currentTarget.dataset.pattern),fairyTamerLevel(actor));
    if(!result)return ui.notifications.warn("That contract pattern is not available at this Fairy Tamer level.");
    return save(actor,result);
  });
  html.on("click",".sw-fairy-element-toggle",async ev=>{
    ev.preventDefault();const result=toggleDraftElement(fairyState(actor),ev.currentTarget.dataset.element);
    if(!result)return ui.notifications.info("Deselect one of the draft elements first, or choose another pattern.");
    return save(actor,result);
  });
  html.on("change",".sw-fairy-gem-grade, .sw-fairy-holder",async ev=>{
    const el=ev.currentTarget,k=el.dataset.element;if(!ELEMENTS.some(e=>e.key===k))return;
    const state=fairyState(actor),old=state.gems[k]??{},value=el.value;
    const next={...old,[el.classList.contains("sw-fairy-gem-grade")?"tier":"holder"]:el.classList.contains("sw-fairy-gem-grade")?Number(value):value,confirmed:false};
    return save(actor,{...state,gems:{...state.gems,[k]:next}});
  });
  html.on("click",".sw-fairy-gem-confirm",async ev=>{
    ev.preventDefault();const k=ev.currentTarget.dataset.element;if(!ELEMENTS.some(e=>e.key===k))return;
    const state=fairyState(actor),old=state.gems[k]??{};
    if(!old.tier||!old.holder)return ui.notifications.warn("Select the gem’s purchased level tier and its equipped holder first.");
    if(!old.confirmed){
      const ok=await foundry.applications.api.DialogV2.confirm({window:{title:`Confirm ${ELEMENTS.find(e=>e.key===k).name} Gem`},content:"<p>Confirm this is your own purchased gem of the indicated grade, assigned to the displayed equipped accessory or holder. Generic inventory records do not store gem colors or native equipment state. This records your manual equipment verification; no gem is created, no Gamel is spent, and no MP is spent.</p>",rejectClose:false}).catch(()=>false);
      if(!ok||!actor.isOwner)return;
      const live=fairyState(actor);const now=live.gems[k]??{};
      if(now.tier!==old.tier||now.holder!==old.holder)return ui.notifications.warn("Gem selection changed. Confirm again.");
      return save(actor,{...live,gems:{...live.gems,[k]:{...now,confirmed:true}}});
    }
    return save(actor,{...state,gems:{...state.gems,[k]:{...old,confirmed:false}}});
  });
  html.on("click",".sw-fairy-renew",async ev=>{
    ev.preventDefault();const state=fairyState(actor),level=fairyTamerLevel(actor),plan=renewFairyContract(state,level);
    if(!plan)return ui.notifications.warn("Select the exact number of elements allowed by the pattern.");
    const yes=await foundry.applications.api.DialogV2.confirm({window:{title:"Renew daily Fairy Contract"},content:`<p>Confirm the new day’s contract at 6:00 a.m. (sunrise), or a GM-approved correction. The new contract becomes active only when you confirm.</p><p><strong>${safe(state.draftElements.map(k=>ELEMENTS.find(e=>e.key===k)?.name).join(", "))}</strong></p><p>The game clock does not automatically reset or switch contracts. Renewing does not consume MP, buy gems or replenish resources.</p>`,rejectClose:false}).catch(()=>false);
    if(!yes||!actor.isOwner)return;
    const latest=fairyState(actor);if(latest.draftElements.join(",")!==state.draftElements.join(",")||latest.draftPattern!==state.draftPattern)return ui.notifications.warn("Draft changed. Renew again.");
    const updated=renewFairyContract(latest,fairyTamerLevel(actor),{worldTime:game.time?.worldTime??null});
    if(!updated)return ui.notifications.warn("Contract is no longer valid at the current level.");
    const values=Object.fromEntries(Object.entries(updated.attributes).map(([k,v])=>[`system.attributes.fairy.${k}`,v]));
    return actor.update({...values,[`flags.${SYS}.fairyContract`]:updated.state});
  });
}
/** Evaluate before opening the MP window and recheck before payment.
 * A GM must explicitly approve the deviation for this one cast; a player may
 * always use Post for reference, but cannot silently spend MP on ineligible magic. */
export async function authorizeFairyCast(actor,item,prior=null){
  const eligibility=fairyEligibility(actor,item);
  if(!eligibility.applicable||eligibility.ok){
    if(eligibility.reviewHigherRank&&!prior?.reviewHigherRank)ui.notifications.info("Focused typed rank exceeds the class-level gem tier. Verify the GM’s interpretation before casting.");
    return {ok:true,override:false,reviewHigherRank:eligibility.reviewHigherRank};
  }
  const key=eligibility.reasons.join("|");
  if(prior?.override&&prior.key===key&&game.user?.isGM)return prior;
  if(!game.user?.isGM){ui.notifications.warn(`${item.name}: ${eligibility.reasons.join(" · ")}. Post remains available without spending MP.`);return {ok:false};}
  const yes=await foundry.applications.api.DialogV2.confirm({window:{title:"GM Fairy Magic override"},content:`<p>${safe(item.name)} does not meet the recorded contract and equipment rules:</p><ul>${eligibility.reasons.map(x=>`<li>${safe(x)}</li>`).join("")}</ul><p>Continue for this cast only? Normal MP payment will still apply. The actor’s contract and equipment records will not change.</p>`,rejectClose:false}).catch(()=>false);
  return {ok:!!yes,override:!!yes,key};
}
