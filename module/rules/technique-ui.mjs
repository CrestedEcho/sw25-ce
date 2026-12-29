import { itemPowerReferencesHTML } from "./item-power-reference.mjs";
import { classCompanionDefinition } from "./companion-links.mjs";
import { registerCompanionRequests } from "../sheets/companion-ui.mjs";
import { arrangeTechniqueRow } from "../sheets/technique-table.mjs";
/** Foundry glue for the shared Techniques Engine. All actions re-resolve the actor/item,
 * validate ownership and current resources, and work from a persisted per-chat-card state.
 * Existing PC spell/weapon and belt flows are unchanged.
 */
import * as T from "./techniques.mjs";
import {nativeEffectTiming} from "./effect-clock.mjs";
import { techniqueEffectData, techniqueEffect, replacementEffects, expiredTechniqueEffects, remainingSeconds, changesSummary } from "./technique-effects.mjs";
import { applyHitsToActor } from "./apply-damage.mjs";
import { magicDamageTaken } from "./spell-power.mjs";
import { powerChainHTML } from "./damage-card.mjs";
import { checkPartsFor, breakdownHTML, criticalPartsFor } from "./roll-breakdown.mjs";
import { resistanceMode, renderResistancePanel, outcomeForTarget, tokenForTarget, linkedResistance } from "./resistance-flow.mjs";
import { powerButtonHTML, referenceRow } from "./power-table-ui.mjs";
import { rollMessageData, currentRollMode, rollModeFields } from "./dice-fx.mjs";
import { usableStones, makoLimit, stoneAfterPay } from "./spell-pay.mjs";
import { slotsArray, toggleBeltSlot } from "../ce7/belt-logic.mjs";
import { resolveTargetTokensOrWarn } from "../helpers/target-chips.mjs";
const SYS=T.SYS, n=v=>Number(v)||0;
const safe=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const stateOf=a=>T.techniqueState(a.flags?.[SYS]?.techniqueState);
const now=()=>n(game.time?.worldTime);
const combatOf=()=>game.combat?.started?game.combat:null;
const combatData=c=>c?{id:c.id,round:c.round,turn:c.turn,started:c.started,combatant:c.combatant,current:c.current}:null;
const owner=(a)=>!!a?.isOwner;
const gm=()=>!!game.user?.isGM&&game.user?.id===game.users?.activeGM?.id;
const alert=s=>ui.notifications.warn(s);
const setting=(k,f)=>{try{return game.settings.get(SYS,k)??f;}catch{return f;}};
const currentColor=(actor,type)=> {
  const pref=actor.flags?.[SYS]?.techniqueStyle??{};
  const c=pref.colors?.[type];return pref.compact?"#7a1f1f":/^#[0-9a-f]{6}$/i.test(c??"")?c:T.TECHNIQUE_CLASSES[type]?.color??"#7a1f1f";
};
const states=new Set(), actorLocks=new Set();
const cards=(m)=>m?.flags?.[SYS]?.techniqueCard??null;
const speaker=a=>ChatMessage.getSpeaker({actor:a});
const postLog=(a,s,message=null)=>ChatMessage.create({speaker:speaker(a),content:`<div class="sw25-tech-log">${safe(s)}</div>`,...(message?.whisper?.length?{whisper:Array.from(message.whisper).map(u=>u.id??u)}:{})});
const normalizedRollMode=()=>["publicroll","gmroll","blindroll","selfroll"].includes(currentRollMode())?currentRollMode():"publicroll";
const cardCanEdit=(m,a)=>owner(a)&&(game.user.isGM||m.isOwner);
async function actorFromCard(card) {
  try { const a=await fromUuid(card.actorUuid); return a?.documentName==="Actor"?a:a?.actor??null; } catch{return null;}
}
async function docs(card) {
  const a=await actorFromCard(card),i=a?.items.get(card?.itemId);
  return a&&i&&T.isTechnique(i)?{actor:a,item:i}:null;
}
async function resources(actor,p) {
  if(!p?.ok)throw Error(p?.reason??"Invalid resource adjustment.");
  if(p.updates.length) await actor.updateEmbeddedDocuments("Item",p.updates);
  if(p.creates.length) await actor.createEmbeddedDocuments("Item",p.creates);
}
async function adjustResource(actor,selector,value) {
  if(!owner(actor))return;
  const p=T.resourceSetPlan(actor.items,selector,value);
  if(!p.ok)return alert(p.reason);
  await resources(actor,p);
  if(p.lines.length)await postLog(actor,`Manual adjustment: ${p.lines.join("; ")}`);
}
function allActors() {
  // Linked and synthetic actors can share an id; uuid is the correct identity.
  const seen=new Set(), list=[];
  for(const a of [...(game.actors??[]),...(canvas?.tokens?.placeables??[]).map(t=>t.actor)]){
    if(!a||seen.has(a.uuid??a.id))continue; seen.add(a.uuid??a.id); list.push(a);
  }
  return list;
}
async function removeEffects(a,fn) {
  const ids=Array.from(a.effects??[]).filter(e=>{const m=techniqueEffect(e);return m&&fn(m,e);}).map(e=>e.id);
  if(ids.length&&owner(a)) await a.deleteEmbeddedDocuments("ActiveEffect",ids);
  return ids.length;
}
async function stopSustained(actor, {remote=true,condition=null}={}) {
  const source=actor.uuid??`Actor.${actor.id}`;
  const filter=m=>m.source===source&&(condition==="aspect"?m.type==="phasearea":condition?m.condition===condition:m.sustained);
  for(const a of allActors()) if(owner(a))await removeEffects(a,filter);
  // Other owners' effects are cleaned by the Active GM updateActor hook, not arbitrary socket effect data.
}
async function setState(actor,partial) {if(owner(actor))return actor.setFlag(SYS,"techniqueState",{...stateOf(actor),...partial});}
async function takePayment(actor,payment) {
  if(!payment?.stones?.length)return;
  for(const stone of payment.stones){
    const it=actor.items.get(stone.id);if(!it)throw Error("Mako stone no longer exists.");
    const op=stoneAfterPay(it,stone.pay);
    if(op.delete){
      const b=toggleBeltSlot(slotsArray(actor.system.belt?.slots),it.id,false,6);
      if(b.changed) await actor.update({"system.belt.slots":b.slots});
      await it.delete();
    }else if(op.update) await it.update(op.update);
  }
}
async function setCard(msg,data){return msg.setFlag(SYS,"techniqueCard",data);}
async function enrich(item) {
  try{return await foundry.applications.ux.TextEditor.implementation.enrichHTML(item.system?.description??"",{relativeTo:item});}
  catch{return safe(item.system?.description??"");}
}
function heading(item,actor) {
  const cl=T.TECHNIQUE_CLASSES[item.type],s=item.system??{},meta=T.descriptionFor(item);
  const timing=[s.main?"Major":null,s.aux?"Minor":null,s.constant?"Passive":null,s.decla?"Declared":null,s.prep?"Preparation":null].filter(Boolean).join(" / ");
  const duration=s.time??(meta.duration?.sustained?"While sustained":meta.duration?.rounds?`${meta.duration.rounds} rounds`:"");
  return `<div class="sw-tech-card-head" style="--sw-tech-color:${currentColor(actor,item.type)}"><img src="${safe(item.img||"icons/svg/aura.svg")}" alt=""><div><strong>${safe(item.name)}</strong><small>${safe(cl.title)} · ${safe(timing||"Timing not specified")}</small></div></div><div class="sw-tech-tags"><span>${safe(meta.target==="self"?"Self":s.target||"Select eligible targets")}</span>${duration?`<span>${safe(duration)}</span>`:""}</div>`;
}
export async function postTechnique(actor,item,{reference=false}={}) {
  if(!actor||!T.isTechnique(item))return;
  if(!owner(actor))return alert("Only the actor's owner or GM may use a technique.");
  const meta=T.descriptionFor(item);
  const mode=normalizedRollMode();
  const options=reference?null:await activationOptions(item,actor);
  if(!reference&&!options)return null;
  const card={version:2,options,visibility:mode,actorUuid:actor.uuid??`Actor.${actor.id}`,itemId:item.id,stage:"posted",author:game.user.id,sceneId:canvas.scene?.id??null,targets:[]};
  const data={speaker:speaker(actor),content:`<div class="sw25 sw-tech-chat">${heading(item,actor)}${itemPowerReferencesHTML(item,{direct:reference})}<details class="sw-tech-details"><summary>Technique details</summary>${await enrich(item)}</details><div class="sw-tech-actions"></div>${reference?'<p class="hint">Reference only — no resources spent.</p>':""}${meta.manual?`<details class="sw-tech-manual"><summary>Manual guidance</summary><div class="sw-tech-review">${safe(meta.manual)}</div></details>`:""}</div>`,flags:reference?{}:{[SYS]:{techniqueCard:card}}};
  // A description preview can be shown privately to the author. Blind resolution itself is blocked; never disclose blind dice.
  const f=rollModeFields(mode==="blindroll"?"gmroll":mode,{selfId:game.user.id,gmIds:Array.from(game.users??[]).filter(u=>u.isGM).map(u=>u.id)});
  if(f.whisper.length)data.whisper=f.whisper;
  return ChatMessage.create(data);
}
function activationControls(item,actor) {
  const s=item.system??{}, meta=T.descriptionFor(item),opt=T.resolveOptions(item,stateOf(actor),actor.items);
  let out="";
  if(opt.mp) {
    out+=`<small>Cost ${opt.mp} MP (${n(actor.system?.mp?.value)} available)</small>`;
    const stones=usableStones(actor.items);
    if(stones.length)out+=`<details><summary>Optional Mako Stones (max ${makoLimit(actor.system?._rules?.active)})</summary>${stones.map(m=>`<label class="sw-tech-opt"><input type="checkbox" data-tech-stone="${safe(m.id)}"> ${safe(m.name)} (${m.value} MP)</label>`).join("")}</details>`;
  }
  if(opt.hp||opt.hpRoll)out+=`<small>HP cost: ${safe(s.hpcost??s.basehpcost)}${opt.hpRoll?" (rolled on activation)":""}</small>`;
  if(item.type==="magicalsong") {
    const bits=T.RHYTHM.map(({key,label})=>s.type==="final"?`${label} −${n(s[key+"cost"])}`:`${label} +${n(s[key+"get"])}${n(s[key+"add"])?` (+${n(s[key+"add"])} flourish)`:""}`).filter(x=>!/ [−+]0$/.test(x));
    out+=`<small>${bits.map(safe).join(" · ")}${s.type==="song"&&n(s.singpoint)?` · Flourish ${n(s.singpoint)}`:""}</small>`;
  }
  if(item.type==="alchemytech"){
    out+=`<label class="sw-tech-opt">Action <select data-tech-action><option value="major">Major / Evocation</option>${opt.canMinor?'<option value="minor">Minor</option>':""}${opt.canPrep?'<option value="prep">Preparation</option>':""}</select></label><label class="sw-tech-opt">Rank <select data-tech-rank>${T.RANKS.map(r=>`<option value="${r}" ${r==="a"?"selected":""}>${r.toUpperCase()} · ${Object.keys(opt.cards).map(c=>`${safe(c)} ${T.resourceValue(actor.items,T.cardSelector(c,r))}`).join(", ")}</option>`).join("")}</select></label>`;
  }
  if(item.type==="phasearea"&&opt.qi){
    const min=Math.max(1,opt.qi.min),max=Math.max(min,opt.qi.max);
    out+=`<label class="sw-tech-opt">${safe(T.resourceLabel(opt.qi.selector))} to spend <input data-tech-qi type="number" min="${min}" max="${max}" value="${min}"></label><small>Available: ${T.resourceValue(actor.items,opt.qi.selector)}. Adjudicate random eligible target.</small>`;
  }
  if(item.type==="tactics")out+=`<small>Rank ${n(s.rank)} · Edge +${n(s.get)} / −${n(s.cost)} (current ${T.resourceValue(actor.items,T.edgeSelector())})</small>`;
  if(["ridingtrick","infusion","phasearea","magicalsong","alchemytech","tactics","essenceweave"].includes(item.type))out+=`<label class="sw-tech-opt"><input data-tech-confirm type="checkbox"> Confirm prerequisites, equipment, action timing and eligibility</label>`;
  if(game.user.isGM) out+=`<label class="sw-tech-opt"><input data-tech-override type="checkbox"> GM adjudication (ignore contextual progression restrictions only)</label>`;
  if(meta.powerResult){
    const rate=Number(s.power?.table?s.power.rate:meta.powerRate??s.power?.rate??s.power);
    if(Number.isInteger(rate)&&rate>=0&&rate<=100){
      const row=Array.isArray(s.power?.table)?{row:s.power.table,source:"item"}:referenceRow(rate,game.sw25?.referencePowerTable??{});
      out+=`<div>${powerButtonHTML(rate,row)}</div>`;
    }
  }
  return out;
}
/** A single explicit button describes what the player is actually doing. */
export function techniqueActivationPresentation(item,options={},actor=null){
  const check=T.techniqueCheck(item,options,actor);
  if(check?.fixed!=null)return {label:"Use fixed success value",note:`Fixed success value: ${check.fixed} · no check roll`};
  if(check)return {label:item.type==="magicalsong"&&item.system?.type==="final"?"Roll Finale Performance":"Roll "+check.name,note:"Check required"};
  const cost=T.resolveOptions(item,stateOf(actor??{}),actor?.items??[]).hpRoll;
  if(cost)return {label:"Roll HP cost & activate",note:"No technique check required"};
  const labels={alchemytech:"Activate evocation",phasearea:"Register Aspect",tactics:"Activate stratagem"};
  return {label:labels[item.type]??"Activate technique",note:"No check required"};
}
async function activationOptions(item,actor) {
  const content=`<div class="sw-tech-activation">${heading(item,actor)}<p>Choose costs and timing before posting. No resources are spent until you resolve the resulting chat card.</p>${activationControls(item,actor)}</div>`;
  return foundry.applications.api.DialogV2.prompt({window:{title:`Prepare ${item.name}`},content,ok:{label:"Post to chat",callback:(_e,b)=>chooseOptions(b.form,item)},rejectClose:false}).catch(()=>null);
}
function activationSummary(options,actor) {
  if(!options)return "";
  const parts=[options.action&&`Action: ${options.action}`,options.rank&&`Rank: ${options.rank.toUpperCase()}`,options.qi&&`Qi: ${options.qi}`,options.stones?.length&&`Mako: ${options.stones.map(id=>actor.items.get(id)?.name??"unavailable").join(", ")}`,options.override&&"GM adjudication"].filter(Boolean);
  return parts.join(" · ");
}
function resultHTML(c) {
  const r=c.result??{},checks=(c.lines??[]).map(x=>`<div>${safe(x)}</div>`).join("");
  const values=changesSummary(r.changes);
  const instant=r.instant??{};
  const healing=[instant.hp?`Restore ${instant.hp} HP`:null,instant.mp?`Restore ${instant.mp} MP`:null,instant.mpDrain?`Drain ${instant.mpDrain} MP`:null,instant.damage?`Fixed damage ${instant.damage}`:null,instant.magicDamage?`Magic damage ${instant.magicDamage}`:null].filter(Boolean).join(" · ");
  const w=(c.warnings??[]).map(x=>`<div>${safe(x)}</div>`).join("");
  return `<div class="sw-tech-result">${r.check?`<b>${safe(r.check.name??"Check")}: ${safe(r.check.total)}${r.check.failed?" — natural 2 failure (+50 XP)":""}</b><br>`:""}${c.power?`<b>Power result ${safe(c.power.total)} ${c.power.fumble?"(fumble · +50 XP)":""}</b> ${powerButtonHTML(c.power.rate,{row:c.power.powerRow,source:c.power.powerSource,highlight:c.power.rolls?.at(-1)})}<br>`:""}${r.check&&!r.check.fixed?breakdownHTML(r.check):""}${checks}${values?`<div>${safe(values)}</div>`:""}${healing?`<strong>${safe(healing)}</strong>`:""}</div>${w?`<div class="sw-tech-review">${w}</div>`:""}`;
}
const techniquePowerStarted=c=>!!c.chain||Object.values(c.powerByTarget??{}).some(p=>p.chain);
const techniqueLocked=c=>{const r=c.result??{},res=resistanceMode(r.resistance);return r.target!=="self"&&(res.required||res.optional||!!r.powerResult&&c.damageMode==="individual");};
const techniqueTargetKey=t=>t.tokenId==null?"caster":t.tokenId+":"+(t.part??"actor");
const techniquePowerFor=(c,t)=>c.damageMode==="individual"?(c.powerByTarget?.[techniqueTargetKey(t)]??{}):{chain:c.chain,power:c.power};
function techniqueTargets(message,c,actor){
  if(c.result?.target==="self")return [{actor,tokenId:null,part:null,outcome:"full",name:actor.name}];
  if(!techniqueLocked(c)||!c.targets?.length||c.sceneId!==(canvas.scene?.id??null))return null;
  const out=[],seen=new Set();
  for(const t of c.targets){
    const token=tokenForTarget(c,t),outcome=outcomeForTarget(message,c,t,c.result.resistance,techniqueCast(c.result));
    if(!token||!outcome||outcome==="manual")return null;
    const key=(token.actor.uuid??token.actor.id)+":"+(t.part??"actor");if(seen.has(key))continue;seen.add(key);
    out.push({...t,actor:token.actor,outcome});
  }
  return out;
}
function techniquePowerComplete(c,targets){
  if(!c.result?.powerResult)return true;
  if(c.damageMode!=="individual")return !!(c.power&&!c.chain?.pending&&!c.power.fumble);
  return !!targets&&targets.filter(t=>t.outcome!=="skip").every(t=>{const p=techniquePowerFor(c,t);return p.chain&&!p.chain.pending&&p.power;});
}
export async function renderCard(message,el) {
  const card=cards(message); if(!card||message.isContentVisible===false||message.blind)return;
  const box=el.querySelector?.(".sw-tech-actions"); if(!box)return;
  const d=await docs(card);
  if(!d){box.innerHTML="<small>Original actor or technique unavailable. Manual review.</small>";return;}
  const {actor,item}=d, can=cardCanEdit(message,actor);
  box.innerHTML="";
  // Legacy cards had a permanent "Posted only" hint even after resources
  // were spent. The current stage owns that note instead.
  const legacyHint=box.parentElement?.querySelector?.(":scope > p.hint");
  if(legacyHint?.textContent.trim()==="Posted only — no resources spent.")legacyHint.hidden=true;
  const summary=activationSummary(card.options,actor);
  const summaryHTML=summary?`<small>${safe(summary)}</small>`:"";
  if(card.stage==="posted"){
    const action=card.options?techniqueActivationPresentation(item,card.options,actor):{label:"Choose activation options",note:"Choose action timing and costs."};
    box.insertAdjacentHTML("beforeend",`${summaryHTML}<small class="sw-tech-check-note">${safe(action.note)}</small>${can?`<button type="button" data-tech-resolve>${safe(action.label)}</button>`:"<small>Source owner uses the technique.</small>"}<small>No resources spent yet.</small>`);
    box.querySelector("[data-tech-resolve]")?.addEventListener("click",()=>resolveCard(message));
  } else if(card.stage==="resolving"||card.stage==="applying"||card.stage==="rolling-power"){
    box.insertAdjacentHTML("beforeend",`<p>${card.stage==="resolving"?"Resolving resources and rolls…":card.stage==="rolling-power"?"Rolling power…":"Applying to targets…"} Do not repeat the action.</p>`);
  } else if(card.stage==="error") {
    box.insertAdjacentHTML("beforeend",`<p>${safe(card.error??"Manual review needed. Check resources/effects before creating a new card.")}</p>`);
  } else {
    const r=card.result??{};
    box.insertAdjacentHTML("beforeend",`${summaryHTML}${resultHTML(card)}`);
    if(card.stage==="applied")box.insertAdjacentHTML("beforeend",`<small>Completed: ${safe((card.applied??[]).join(", ")||"no eligible recipients")}.${card.skipped?` ${card.skipped} skipped/negated.`:""} No repeat application.</small>`);
    else if(card.stage==="registered")box.insertAdjacentHTML("beforeend","<small>Aspect registered. At the end of the Geomancer’s turn resolve the active Aspect group against one randomly determined eligible target. Qi is not spent again.</small>");
    else if(r.failed || !r.allowEffect) box.insertAdjacentHTML("beforeend","<small>Manual adjudication only. No automatic effect.</small>");
    else {
      const requiresTargets=techniqueLocked(card);
      if(requiresTargets){
        const section=document.createElement("div");box.append(section);
        renderResistancePanel(section,message,card,{raw:r.resistance,cast:techniqueCast(r),canEdit:can&&!techniquePowerStarted(card),max:item.type==="alchemytech"?1:r.targetMax??50,updateTargets:async targets=>{
          const live=cards(message);if(live.stage!=="resolved"||states.has(message.id)||techniquePowerStarted(live)||live.targets?.some(t=>linkedResistance(message,live,t)))return;
          await setCard(message,{...live,targets,sceneId:canvas.scene?.id??null});
        }});
      }
      if(r.powerResult&&card.damageMode==="individual"){
        const list=techniqueTargets(message,card,actor);
        if(!list){box.insertAdjacentHTML("beforeend","<small>Lock eligible recipients and complete resistance before rolling Power.</small>");return;}
        box.insertAdjacentHTML("beforeend","<p><b>Individual Power roll per target</b></p>");
        for(const target of list.filter(x=>x.outcome!=="skip")){
          const line=document.createElement("section"),p=techniquePowerFor(card,target),half=target.outcome==="half";
          line.className="sw25-spell-power-target";
          line.innerHTML=`<strong>${safe(target.name)}${half?" · resisted (half, no criticals)":""}</strong>`;
          if(!p.chain){if(can)line.insertAdjacentHTML("beforeend",'<button type="button" data-tech-power>Roll Power</button>');}
          else{
            line.insertAdjacentHTML("beforeend",powerChainHTML(p.chain,{button:can}));
            line.insertAdjacentHTML("beforeend",`<p>${p.power?.fumble?"Fumble · +50 XP":`<b>${p.chain.pending?"Running":"Final"} total: ${safe(half?Math.ceil(p.power.firstTotal/2):p.power.total)}</b>`}</p><details><summary>Power modifiers &amp; critical threshold ${safe(p.chain.critThreshold)}</summary>${[...(card.powerParts??[]),...(card.criticalParts??[])].map(p=>`<div>${safe(p.label)}: ${safe(p.value)}</div>`).join("")}</details>`);
          }
          line.querySelector("[data-tech-power],.sw25-chain-next")?.addEventListener("click",()=>resolveTechniquePower(message,p.chain?.rolls?.length??0,techniqueTargetKey(target)));box.append(line);
        }
        if(!techniquePowerComplete(card,list))return;
      }else if(r.powerResult&&(!card.power||card.chain)){
        if(!card.chain&&can)box.insertAdjacentHTML("beforeend",'<button type="button" data-tech-power>Roll Power (legacy shared)</button>');
        if(card.chain){
          box.insertAdjacentHTML("beforeend",powerChainHTML(card.chain,{button:can}));
          if(card.power?.fumble){box.insertAdjacentHTML("beforeend","<small>Power roll fumble · +50 XP. No successful effect.</small>");return;}
        }
        box.querySelector("[data-tech-power],.sw25-chain-next")?.addEventListener("click",()=>resolveTechniquePower(message,card.chain?.rolls?.length??0));
        if(!card.chain||card.chain.pending)return;
      }
      if(!can)return;
      const hasInstant=Object.values(r.instant??{}).some(v=>typeof v==="number"&&v>0), eligible=(r.changes?.length||r.duration?.sustained||r.duration?.condition||r.duration?.rounds||r.duration?.seconds||hasInstant||r.powerResult||r.pendingEdge||r.pendingTactics);
      if(eligible){
        const ready=!requiresTargets||techniqueTargets(message,card,actor)!=null;
        box.insertAdjacentHTML("beforeend",`${ready?`${!requiresTargets&&r.target!=="self"?'<small>Select eligible target tokens.</small>':""}<button type="button" data-tech-apply>${r.target==="self"?"Apply to self":"Apply to Targets"}</button>`:'<small>Complete the selected targets’ resistance decisions.</small>'}`);
        box.querySelector("[data-tech-apply]")?.addEventListener("click",()=>requestApply(message));
      }else box.insertAdjacentHTML("beforeend","<small>No structured numerical effect. Resolve the remaining details manually.</small>");
    }
  }
}
function chooseOptions(box,item) {
  const cl=T.TECHNIQUE_CLASSES[item.type],needs=!!box.querySelector("[data-tech-confirm]");
  const confirmed=!!box.querySelector("[data-tech-confirm]")?.checked;
  const o={action:box.querySelector("[data-tech-action]")?.value,rank:box.querySelector("[data-tech-rank]")?.value,qi:box.querySelector("[data-tech-qi]")?.value,
    stones:Array.from(box.querySelectorAll("[data-tech-stone]:checked")).map(e=>e.dataset.techStone),confirmed,override:game.user.isGM&&!!box.querySelector("[data-tech-override]")?.checked};
  if(needs&&!confirmed&&!o.override){alert(`Confirm ${cl?.name??"technique"} prerequisites and timing.`);return null;}
  return o;
}
function techniqueCast(r){
  if(r.check)return {...r.check,automatic:false};
  return {total:0,automatic:true};
}
function techniquePt(actor,item){
  const meta=T.descriptionFor(item),s=item.system??{},tag=meta.powerResult;
  if(!tag)return null;
  const rate=Number(s.power?.table?s.power.rate:meta.powerRate??s.power?.rate??s.power);
  if(!Number.isInteger(rate)||rate<0||rate>100)throw Error("Power rate is not valid; resolve power manually.");
  const pt=Array.isArray(s.powertable)?[...s.powertable]:Array(21).fill(0);pt[0]=rate;
  const delta=Number.isFinite(Number(s.totalcvalue))&&Number.isFinite(Number(s.cvalue))?Number(s.totalcvalue)-Number(s.cvalue):0;
  pt[1]=tag==="hp"||tag==="mp"?13:(Number(meta.critical??s.powerCrit??s.cvalue)||10)+delta;
  for(let i=0;i<10;i++)pt[3+i]=s.power?.table?.[i]??s["pt"+(i+3)]??null;
  pt[13]=item.type==="magicalsong"?T.bardicPower(actor,item):n(s.powerbase);
  return pt;
}
export async function resolveTechniquePower(message,expectedStep=null,targetKey=null){
  let c=cards(message);const d=c&&await docs(c);c=cards(message);
  if(!c||c.stage!=="resolved"||!d||!cardCanEdit(message,d.actor)||c.result?.failed||!c.result?.powerResult||states.has(message.id))return;
  const individual=c.damageMode==="individual", list=individual?techniqueTargets(message,c,d.actor):null;
  const target=individual?list?.find(t=>techniqueTargetKey(t)===targetKey&&t.outcome!=="skip"):null;
  if(individual&&!target)return alert("Lock eligible recipients and resolve resistance first.");
  const prior=techniquePowerFor(c,target),half=target?.outcome==="half";
  if(prior.chain&&!prior.chain.pending||expectedStep!=null&&expectedStep!==(prior.chain?.rolls?.length??0))return;
  states.add(message.id);
  try{
    await setCard(message,{...c,stage:"rolling-power"});
    const pt=[...(c.powerPt??techniquePt(d.actor,d.item))];
    if(half)pt[1]=Math.max(13,pt[1]);
    const {startPowerChain,continuePowerChain}=await import("../helpers/powerroll.mjs");
    const {chain,roll,result}=prior.chain?await continuePowerChain(prior.chain):await startPowerChain("2d6",pt);
    const power={total:result.powerResult,firstTotal:result.firstTotal,rolls:result.powerRolls.map(r=>r.total),fumble:!!result.fumble,rate:result.power,table:result.rawPowerResult,powerRow:result.powerRolls.at(-1)?.row,powerSource:result.powerRolls.at(-1)?.source};
    const out=individual?{...c,powerByTarget:{...c.powerByTarget,[techniqueTargetKey(target)]:{chain,power}},stage:"resolved"}:{...c,chain,power,stage:"resolved",result:techniqueResultWithPower(c.result,power)};
    await setCard(message,out);
    await ChatMessage.create({speaker:speaker(d.actor),content:`<div class="sw25 sw-tech-roll"><b>${safe(d.item.name)}${target?` · ${safe(target.name)}`:""}: Power roll ${chain.rolls.length}${chain.pending?" · CRITICAL!":""}</b><br>Table value ${safe(result.powerRolls.at(-1)?.value)} · Running total ${safe(half?Math.ceil(power.firstTotal/2):power.total)}</div>`,rolls:[roll],sound:globalThis.CONFIG?.sounds?.dice??"sounds/dice.wav",whisper:Array.from(message.whisper??[]).map(u=>u.id??u)});
  }catch(e){await setCard(message,{...c,stage:"error",error:"Power roll interrupted: "+e.message}).catch(()=>{});alert("Technique power roll interrupted. Review the result.");}
  finally{states.delete(message.id);}
}
function techniqueResultWithPower(r,power){
  if(!power)return r;
  const result={...r,instant:{...r.instant}};
  if(power.fumble)result.failed=true;
  else if(r.powerResult==="hp")result.instant.hp=Math.max(0,n(power.total));
  else if(r.powerResult==="mp")result.instant.mp=Math.max(0,n(power.total));
  else if(r.powerResult==="magicDamage"){result.instant.magicDamage=Math.max(0,n(power.total));result.instant.firstMagicDamage=Math.max(0,n(power.firstTotal));}
  return result;
}
export async function resolveCard(message) {
  const c=cards(message);if(!c||c.stage!=="posted"||states.has(message.id))return;
  const d=await docs(c);if(!d||!cardCanEdit(message,d.actor))return;
  const {actor,item}=d, source=actor.uuid??actor.id;
  const mode=normalizedRollMode();
  if(mode==="blindroll"||c.visibility==="blindroll")return alert("Interactive technique cards cannot reveal blind rolls. Ask the GM for a manual blind check, or repost using an intentionally non-blind roll mode.");
  if(c.visibility&&c.visibility!==mode)return alert("Roll visibility changed after posting this card. Repost before resolving to keep the result in the intended audience.");
  if(actorLocks.has(source))return alert("Another technique is resolving for this actor.");
  // Existing v1 cards only: prompt once instead of accepting controls from chat HTML.
  const opts=c.options??await activationOptions(item,actor);if(!opts)return;
  const options={...opts,override:!!opts.override&&game.user.isGM};
  if(cards(message)?.stage!=="posted"||states.has(message.id)||actorLocks.has(source))return;
  states.add(message.id);actorLocks.add(source);
  try {
    const actual=cards(message);if(actual.stage!=="posted")return;
    // Preflight every cost before rolling (mock check only, no mutation).
    const checkDef=T.techniqueCheck(item,options,actor), cost=T.resolveOptions(item,stateOf(actor),actor.items).hpRoll;
    const pre=T.resolutionPlan({actor,item,options,check:checkDef?{total:0,natural:3,failed:false}:null,hpRoll:cost?1:null,worldTime:now(),combat:combatData(combatOf())});
    if(!pre.ok)return alert(pre.reason);
    await setCard(message,{...c,version:2,options,stage:"resolving"});
    const rolls=[];let check=null,hpRoll=null,power=null;
    if(checkDef?.fixed!=null){check={name:checkDef.name,total:checkDef.fixed,natural:null,failed:false,fixed:true};}
    else if(checkDef){const r=await new Roll(checkDef.formula).evaluate();rolls.push(r);const dice=r.dice?.[0]?.total??null;check={name:checkDef.name,total:r.total,natural:dice,dice:r.dice?.[0]?.results?.filter(x=>x.active!==false).map(x=>x.result)??[],parts:checkPartsFor(actor,item,checkDef.base),failed:dice===2};}
    if(cost&&!checkDef?.hpFromCheck){const r=await new Roll(cost.formula).evaluate();rolls.push(r);const dice=r.dice?.[0]?.results??[];hpRoll=dice.length>=2&&dice.every(x=>x.result===1)?0:r.total;}
    // Never spend if cost check fails, or if item changed since card creation.
    const plan=T.resolutionPlan({actor,item,options,check,hpRoll,worldTime:now(),combat:combatData(combatOf())});
    if(!plan.ok){await setCard(message,c);return alert(plan.reason);}
    const powerPt=!plan.result.failed&&plan.result.powerResult?techniquePt(actor,item):null;
    // State update before changing resources: repeated Resolve is blocked. A partial write error is
    // terminal for this card and explicitly asks GM to reconcile rather than silently paying twice.
    if(Object.keys(plan.patch).length)await actor.update(plan.patch);
    await takePayment(actor,plan.payment);
    await resources(actor,plan.resources);
    if(item.type==="magicalsong") {await stopSustained(actor);if(plan.state.sustained)plan.state.sustained.cardId=message.id;}
    if(item.type==="phasearea")plan.result.targetMax=1;
    await actor.setFlag(SYS,"techniqueState",plan.state);
    const out={...c,version:2,options,stage:item.type==="phasearea"?"registered":"resolved",result:plan.result,lines:plan.lines,warnings:plan.warnings,powerPt,powerParts:powerPt?checkPartsFor(actor,item,powerPt[13],{power:true}):[],criticalParts:powerPt?criticalPartsFor(actor,item,powerPt[1],["hp","mp"].includes(plan.result.powerResult)):[],power:null,chain:null,damageMode:"individual",powerByTarget:{}};
    await setCard(message,out);
    if(rolls.length){
      // Use existing native dice presentation; results are attached to a separate roll message.
      const rdata=rollMessageData({speaker:speaker(actor),content:`<div class="sw25 sw-tech-roll"><b>${safe(item.name)}</b>${resultHTML(out)}</div>`,rolls});
      await ChatMessage.create(rdata);
    }
  }catch(e){
    console.error("sw25-ce technique resolve",e);
    if(cards(message)?.stage==="resolving")await setCard(message,{...c,stage:"error",error:`Resolution interrupted: ${e.message}. Review resources; do not repeat this card.`}).catch(()=>{});
    alert("Technique resolution interrupted. Review current item and resource values.");
  }finally{states.delete(message.id);actorLocks.delete(source);}
}
function targetCandidates(actor,r) {
  if(r.target==="self")return [{actor,tokenId:null}];
  return resolveTargetTokensOrWarn().filter(t=>t.actor).map(t=>({actor:t.actor,tokenId:t.id}));
}
async function selectApplication(candidates,r) {
  if(!candidates.length)return null;
  const max=r.targetMax??null;
  const mode=resistanceMode(r.resistance).kind;
  if(max&&candidates.length>max)return alert(`Maximum ${max} eligible target(s).`),null;
  const details=candidates.map((t,i)=>{
    const a=t.actor,p=a.system?.sbView?.parts??[], choose=p.length>1;
    // Selected targets are explicitly adjudicated: no forced resistance outcomes.
    return `<div class="sw-tech-target">${safe(a.name)}${choose?`<label>Section <select name="p-${i}">${p.map((x,j)=>`<option value="${j}">${safe(x.name||"Section "+(j+1))}</option>`).join("")}</select></label>`:""}<label>Outcome <select name="o-${i}"><option value="full">Full / eligible</option>${mode==="halving"&&(r.instant?.damage||r.instant?.magicDamage)?'<option value="half">Half damage (resisted)</option>':""}${mode==="shortening"&&(r.duration?.rounds||r.duration?.seconds)?'<option value="temporary">Temporary (resisted: 1 round)</option>':""}<option value="skip">Negated / skip</option></select></label></div>`;
  }).join("");
  if(r.target==="self"&&candidates[0].actor.type==="character"&&!r.condition)return [{tokenId:null,part:null,outcome:"full"}];
  return foundry.applications.api.DialogV2.prompt({window:{title:"Apply technique: confirm eligibility / resistance"},content:`<p>${["minor","prep"].includes(r.action)&&(!r.check||r.check.total===0)&&["disappear","shortening","halving"].includes(mode)?"A resisting target automatically succeeds versus a Minor or Preparation Action Evocation. Choose the resisted outcome if the target resists.":"Review the target’s resistance and eligibility before applying."}</p>`+details,ok:{label:"Apply results",callback:(_e,b)=>candidates.map((t,i)=>({tokenId:t.tokenId,part:b.form.elements[`p-${i}`]?Number(b.form.elements[`p-${i}`].value):null,outcome:b.form.elements[`o-${i}`]?.value??"skip"}))},rejectClose:false}).catch(()=>null);
}
export async function requestApply(message) {
  const c=cards(message);if(!c||c.stage!=="resolved"||states.has(message.id))return;
  const d=await docs(c);if(!d||!cardCanEdit(message,d.actor))return;
  if(c.result?.failed||!c.result?.allowEffect)return;
  const list=(c.targets?.length?[]:targetCandidates(d.actor,c.result)).filter(t=>!(d.item.type==="tactics"&&d.item.system?.type==="drum"&&c.result.target!=="self"&&t.actor.uuid===d.actor.uuid));
  const r={...c.result,targetMax:d.item.type==="alchemytech"?1:c.result.targetMax};
  if(r.powerResult&&!techniquePowerComplete(c,techniqueTargets(message,c,d.actor)))return alert("Resolve each affected target Power roll first.");
  const locked=techniqueLocked(c);
  const chosen=locked?techniqueTargets(message,c,d.actor):list;
  if(locked&&(!chosen?.length||chosen.some(t=>!t.actor||!t.outcome)))return alert("Lock targets and resolve their resistance first.");
  const picks=locked?chosen.map(({tokenId,part,outcome})=>({tokenId,part,outcome})):await selectApplication(chosen,r);
  if(!picks?.length)return;
  if(picks.every(p=>p.outcome==="skip")&&!locked)return alert("No eligible target selected; effects remain unapplied.");
  if(chosen.some(x=>!owner(x.actor))){
    if(!game.users?.activeGM)return alert("No GM connected. Select your own tokens or ask the GM to apply the card.");
    states.add(message.id);
    try{
      // The active GM re-reads the resolved card and item and derives the actual effect.
      game.socket.emit("system.sw25-ce",{method:"techniqueApply",messageId:message.id,userId:game.user.id,sceneId:canvas.scene?.id??null,picks});
      ui.notifications.info("Application requested from GM. Effects are not applied until the chat card confirms recipients.");
    }finally{states.delete(message.id);}
  }else await applyCard(message,picks);
}
async function applyOne(actor,item,r,p,cardId,combat){
  const a=p.actor,part=p.part;
      // All numeric data comes from the resolved card; unsupported conditional values are text review.
      const hasDuration=!!r.duration&&(r.duration.rounds||r.duration.seconds||r.duration.sustained||r.duration.condition);
      if(p.outcome!=="half"&&!r.noEffect&&hasDuration&&(r.changes?.length||r.manual||r.duration.sustained||r.duration.condition)){
        const eff=techniqueEffectData({actor,item,result:r,part,combat,worldTime:now(),cardId,outcome:p.outcome,targetType:a.type,ringEnabled:game.modules?.get("status-effects-rings")?.active===true,ringColor:actor.flags?.[SYS]?.techniqueStyle?.colors?.[item.type]});
        const replacements=replacementEffects(a.effects,eff);
        if(replacements.length){
          await replacements[0].update(eff);
          if(replacements.length>1)await a.deleteEmbeddedDocuments("ActiveEffect",replacements.slice(1).map(e=>e.id));
        }else await a.createEmbeddedDocuments("ActiveEffect",[eff]);
      }
      const i=r.instant??{};
      const maxMP=a.type==="character"?n(a.system.mp?.max):n(a.system.sbView?.parts?.[part??0]?.mp);
      const mp=Math.min(n(i.mp),i.mpCapFraction?Math.floor(maxMP*i.mpCapFraction):Infinity);
      const amount=n(i.damage)+n(i.magicDamage);
      const adjusted=p.outcome==="half"?Math.ceil((i.firstMagicDamage??amount)/2):amount;
      const damage=i.magicDamage?magicDamageTaken(adjusted,a.system.sbView?.weakPoint,a.system.sbView?.weaknessRevealed):adjusted;
      const hits=[];
      if(i.hp)hits.push({part,amount:n(i.hp),heal:true});
      if(mp)hits.push({part,amount:mp,heal:true,pool:"mp"});
      if(i.mpDrain)hits.push({part,amount:n(i.mpDrain),heal:false,pool:"mp"});
      if(damage)hits.push({part,amount:damage});
      if(hits.length)await applyHitsToActor(a,hits);

}
export async function applyCard(message,picks,{remote=false,userId=null}={}) {
  const c=cards(message);if(!c||c.stage!=="resolved"||c.result?.failed||!c.result?.allowEffect||states.has(message.id))return;
  const d=await docs(c);if(!d||(!remote&&!cardCanEdit(message,d.actor)))return;
  if(remote){
    if(!gm())return;
    const requester=game.users.get(userId),author=game.users.get(c.author),documentAuthor=message.author?.id??(typeof message.author==="string"?message.author:null)??message.user?.id??message._source?.author??message._source?.user;
    // GM derives all effects from the authoritative resolved card. Remote callers
    // must be the posting actor owner (or GM) and the card author must match the chat document.
    if(!requester||!author||documentAuthor!==c.author)return;
    if(!requester.isGM&&requester.id!==c.author)return;
    if(!author.isGM&&!d.actor.testUserPermission(author,"OWNER"))return;
    if(!requester.isGM&&!d.actor.testUserPermission(requester,"OWNER"))return;
  }
  const {actor,item}=d,r=c.result, max=Math.min(item.type==="alchemytech"?1:r.targetMax??50,50);
  if(r.powerResult&&!techniquePowerComplete(c,techniqueTargets(message,c,d.actor)))return alert("Power roll not resolved.");
  const res=resistanceMode(r.resistance),locked=techniqueLocked(c);
  if(locked){
    if(c.sceneId!==(canvas.scene?.id??null)||!c.targets?.length)return alert("Requested scene or targets unavailable.");
    const recorded=c.targets.map(t=>({tokenId:t.tokenId,part:t.part,outcome:outcomeForTarget(message,c,t,r.resistance,techniqueCast(r))}));
    if(recorded.some(t=>!t.outcome||t.outcome==="manual")||recorded.length!==picks?.length||recorded.some(t=>!picks.some(p=>p.tokenId===t.tokenId&&p.part===t.part&&p.outcome===t.outcome)))return alert("Resistance outcomes changed or are incomplete.");
    picks=recorded;
  }
  if(!Array.isArray(picks)||picks.length>max)return alert("Invalid target count.");
  const chosen=[], seen=new Set();
  for(const p of picks) {
    if(!["full","half","temporary","skip"].includes(p?.outcome))continue;
    if(p.outcome==="half"&&res.kind!=="halving"||p.outcome==="temporary"&&res.kind!=="shortening")return alert("Invalid resistance outcome for this technique.");
    const a=r.target==="self"?actor:locked?tokenForTarget(c,c.targets.find(t=>t.tokenId===p.tokenId&&t.part===p.part))?.actor:canvas.tokens.get(p.tokenId)?.actor;
    if(!a||!owner(a))return alert("A target cannot be resolved or edited.");
    if(item.type==="tactics"&&item.system?.type==="drum"&&r.target!=="self"&&a.uuid===actor.uuid)continue;
    const key=(a.uuid??a.id)+":"+(p.part??"actor"); if(seen.has(key))continue;seen.add(key);
    if(p.outcome==="skip")continue;
    const parts=a.system?.sbView?.parts??[];
    if(parts.length>1&&(!Number.isInteger(p.part)||!parts[p.part]))return alert("Choose a valid target part first.");
    chosen.push({actor:a,tokenId:p.tokenId,rawPart:p.part,part:parts.length>1?p.part:parts.length===1?0:null,outcome:p.outcome});
  }
  if(!chosen.length&&!locked)return alert("No eligible target selected; effects remain unapplied.");
  states.add(message.id);
  const names=[];
  try{
    if(cards(message)?.stage!=="resolved")return;
    await setCard(message,{...c,stage:"applying"});
    for(const p of chosen){
      const per=c.damageMode==="individual"&&r.powerResult?techniquePowerFor(c,{tokenId:p.tokenId,part:p.rawPart}).power:null;
      if(per?.fumble)continue;
      await applyOne(actor,item,techniqueResultWithPower(r,per),p,message.id,combatData(combatOf()));
      names.push(p.actor.name+(p.part!=null&&p.actor.system?.sbView?.parts?.length>1?` (${p.actor.system.sbView.parts[p.part]?.name})`:""));
    }
    if(names.length&&r.pendingEdge){const plan=T.resourcePlan(actor.items,[{selector:T.edgeSelector(),delta:r.pendingEdge}]);await resources(actor,plan);if(plan.lines.length)await postLog(actor,plan.lines.join("; "),message);}
    if(names.length&&r.pendingTactics)await setState(actor,{tactics:r.pendingTactics,pendingTactics:null});
    await setCard(message,{...c,stage:"applied",applied:names,skipped:seen.size-chosen.length});
    await postLog(actor,`${item.name}: applied to ${names.join(", ")||"no eligible target"}.`,message);
  } catch(e){
    console.error("sw25-ce technique apply",e);
    await setCard(message,{...c,stage:"error",error:`Application interrupted after ${names.join(", ")||"no confirmed targets"}. Review affected actors; do not repeat this card.`}).catch(()=>{});
    alert("Application interrupted. Review target effects and HP/MP.");
  } finally {states.delete(message.id);}
}
export async function handleTechniqueSocket(data) {
  if(!gm())return;
  if(data?.method==="techniqueApply"){const msg=game.messages.get(data.messageId);if(!msg)return;if(cards(msg)?.result?.target!=="self"&&data.sceneId!==(canvas.scene?.id??null))return alert("Technique application needs the GM to be viewing the requester’s scene.");await applyCard(msg,data.picks,{remote:true,userId:data.userId});}
  if(["techniqueAspectApply","techniqueAspectRandom","techniqueAspectCancel"].includes(data?.method)){
    const msg=game.messages.get(data.messageId), c=aspectData(msg), a=c&&await currentAspectActor(c),u=game.users.get(data.userId);
    if(!a||!u||(!u.isGM&&!a.testUserPermission(u,"OWNER")))return;
    if(data.method==="techniqueAspectApply")await applyAspectCard(msg,{remote:true});
    if(data.method==="techniqueAspectRandom"&&c.stage==="posted"&&Array.isArray(data.ids))await rollAspectTarget(msg,a,Array.from(new Set(data.ids.slice(0,100))));
    if(data.method==="techniqueAspectCancel"&&["posted","targeted"].includes(c.stage))await aspectSet(msg,{...c,stage:"cancelled"});
  }
}
// Manual lifecycle controls and hooks (the existing rest UI invokes onTechniqueRest).
export async function resetTechniques(actor,scope,{confirm=true}={}) {
  if(!owner(actor))return null;
  const plan=T.resetPreview(actor,scope);
  if(confirm){
    const yes=await foundry.applications.api.DialogV2.confirm({window:{title:"Reset technique resources"},content:`<p>Review what will change:</p><ul>${plan.lines.map(x=>`<li>${safe(x)}</li>`).join("")||"<li>No resource changes</li>"}</ul><p>HP, MP and material card inventory are not refilled by this reset.</p>`,rejectClose:false}).catch(()=>false);
    if(!yes)return null;
  }
  await resources(actor,plan.resources);
  await actor.setFlag(SYS,"techniqueState",plan.state);
  if(["battle","rhythm","sleep"].includes(scope))await stopSustained(actor);
  if(plan.lines.length)await postLog(actor,`Technique reset (${scope}): ${plan.lines.join("; ")}`);
  return plan;
}
export async function onTechniqueRest(actor,hours) {
  if(!owner(actor))return [];
  // Existing recovery applies HP/MP independently. Rest's elapsed time expires only effects on the sleeping actor.
  const ids=[],durationUpdates=[];
  for(const e of Array.from(actor.effects??[])){
    const m=techniqueEffect(e),remaining=m&&remainingSeconds(m,combatData(combatOf()),now());
    if(remaining==null)continue;
    if(remaining<=hours*3600)ids.push(e.id);
    else{
      // Sleep is actor-local, not a world calendar advancement. A monotonic virtual
      // floor avoids counting the same hours twice when the GM later advances time.
      const floor=Math.max(n(m.virtualTimeFloor),now())+hours*3600;
      const timing=nativeEffectTiming({units:"seconds",value:remaining-hours*3600},null,now());
      durationUpdates.push({_id:e.id,...timing,[`flags.${SYS}.techniqueEffect`]:{...m,virtualTimeFloor:floor,combatId:null,rounds:null}});
    }
  }
  if(ids.length)await actor.deleteEmbeddedDocuments("ActiveEffect",ids);
  if(durationUpdates.length)await actor.updateEmbeddedDocuments("ActiveEffect",durationUpdates);
  const st=stateOf(actor),preview=T.resetPreview(actor,"sleep");
  const needsReset=preview.resources.lines.length||st.sustained||st.geograph||st.tactics;
  const plan=needsReset?await resetTechniques(actor,"sleep",{confirm:true}):null;
  return [...(plan?.lines??[]),...(ids.length?[`${ids.length} timed technique effects expired during sleep.`]:[]),...(durationUpdates.length?[`${durationUpdates.length} technique durations shortened by ${hours} hours.`]:[])];
}
async function expireAll(combat=null) {
  if(!gm())return;
  for(const a of allActors()){
    const expired=expiredTechniqueEffects(a.effects,{combat:combatData(combat),worldTime:now()});
    if(expired.length){await a.deleteEmbeddedDocuments("ActiveEffect",expired.map(e=>e.id));}
  }
}
async function gainQi(actor,{count=1,lastRound=null,worldTime=now()}={}) {
  if(!owner(actor))return;
  const state=stateOf(actor),g=state.geograph;if(!g)return;
  if(lastRound&&g.lastRound===lastRound)return;
  const moves=T.QI.map(x=>{const selector=T.qiSelector(x.key);return{selector,delta:Math.max(0,Math.min(count,n(g.caps?.[x.key])-T.resourceValue(actor.items,selector)))}}),p=T.resourcePlan(actor.items,moves);
  if(!p.ok)return;
  await resources(actor,p);
  await setState(actor,{geograph:{...g,lastRound:lastRound??g.lastRound,lastWorldTick:worldTime}});
}
async function deployGeograph(actor) {
  const g=stateOf(actor).geograph,caps=g?.caps??{ten:1,chi:1,jin:1};
  const p=await foundry.applications.api.DialogV2.prompt({window:{title:"Deploy Geograph — enter item Qi caps"},content:`<p>Enter the three storage limits of the equipped Geograph (check its item/rules).</p>${T.QI.map(x=>`<label class="sw-tech-opt">${safe(x.label)} <input name="${x.key}" type="number" min="0" max="99" value="${n(caps[x.key])}"></label>`).join("")}`,ok:{label:"Deploy",callback:(_e,b)=>Object.fromEntries(T.QI.map(x=>[x.key,Math.min(99,Math.max(0,Math.floor(n(b.form.elements[x.key].value))))]))},rejectClose:false}).catch(()=>null);
  if(p){await setState(actor,{geograph:{caps:p,lastWorldTick:now(),lastRound:null}});if(combatOf())await gainQi(actor,{count:1,lastRound:T.roundKey(combatOf())});await postLog(actor,"Geograph deployed; Qi gathering enabled.");}
}
async function chooseMount(actor) {
  const old=stateOf(actor).mounted;
  const a=await foundry.applications.api.DialogV2.prompt({window:{title:"Mounted state"},content:`<label>Mount (name, level or token reference) <input name="mount" type="text" value="${safe(old??"")}" required></label><p>Confirm the mount, eligible minimum Rider level and compatible stunts manually.</p>`,ok:{label:"Mounted",callback:(_e,b)=>String(b.form.elements.mount.value).trim().slice(0,100)},rejectClose:false}).catch(()=>null);
  if(a){await setState(actor,{mounted:a});await postLog(actor,`Mounted: ${a}`);}
}
/** Per-sheet visual customization. The actual actor class/resource item schemas are reused. */
function counter(actor,selector,label,color="#8a6337") {
  const count=T.resourceValue(actor.items,selector),edit=owner(actor);
  return `<div class="sw-tech-counter" style="--counter:${safe(color)}"><label>${safe(label)}</label><div>${edit?`<button type="button" data-resource-d="-1" aria-label="Reduce ${safe(label)}">−</button>`:""}<input aria-label="${safe(label)}" data-resource='${safe(JSON.stringify(selector))}' type="number" min="0" step="1" value="${count}" ${edit?"":"disabled"}>${edit?`<button type="button" data-resource-d="1" aria-label="Increase ${safe(label)}">+</button>`:""}</div></div>`;
}
function sectionResources(actor,type) {
  const st=stateOf(actor), own=owner(actor), btn=(action,label)=>own?`<button type="button" data-tech-control="${action}">${safe(label)}</button>`:"";
  if(type==="enhancearts")return `<div class="sw-tech-rich"><b>MP ${n(actor.system.mp?.value)} / ${n(actor.system.mp?.max)}</b> <span class="sw-tech-meter"><i style="width:${Math.max(0,Math.min(100,n(actor.system.mp?.value)/Math.max(1,n(actor.system.mp?.max))*100))}%"></i></span></div>`;
  if(type==="magicalsong")return `<div class="sw-tech-resource-grid">${T.RHYTHM.map(x=>counter(actor,T.rhythmSelector(x.key),x.label,x.color)).join("")}</div><div class="sw-tech-rich">${st.sustained?`<b>♫ ${safe(actor.items.get(st.sustained.itemId)?.name??"Song")} sustained</b>`:"No active song"} ${(st.sustained?btn("continue-song","Continue song"):"")+" "+btn("stop-song","End song")} ${btn("reset-rhythm","Reset Rhythm")}</div>`;
  if(type==="alchemytech"){
    const colors={red:"#a44745",green:"#4a7548",black:"#4e4854",white:"#868471",gold:"#b58b3a"};
    return `<div class="sw-tech-alchemy"><small>Material cards by color / rank</small>${T.CARD_COLORS.map(c=>`<div class="sw-tech-cardrow" style="--counter:${colors[c]}"><b>${safe(c[0].toUpperCase()+c.slice(1))}</b>${T.RANKS.map(r=>{const sel=T.cardSelector(c,r),v=T.resourceValue(actor.items,sel);return `<span title="${safe(T.resourceLabel(sel))}"><strong>${r.toUpperCase()}</strong> ${v}</span>`}).join("")}</div>`).join("")}<small>Inventory remains editable in the original resource list and inventory sheet.</small></div>`;
  }
  if(type==="tactics")return `<div class="sw-tech-resource-grid">${counter(actor,T.edgeSelector(),"Edge","#a34843")}</div><div class="sw-tech-rich">${st.tactics?`<b>Rank ${n(st.tactics.rank)} · ${safe(st.tactics.line??"")}</b>`:"No active stratagem progression"} ${btn("reset-edge","Reset Edge")}</div>`;
  if(type==="phasearea")return `<div class="sw-tech-resource-grid">${T.QI.map(x=>counter(actor,T.qiSelector(x.key),x.label,x.color)).join("")}</div><div class="sw-tech-rich">${st.geograph?`<b>Geograph deployed</b> · caps ${T.QI.map(x=>n(st.geograph.caps?.[x.key])).join("/")}`:"Geograph retracted"} ${st.geograph?btn("gather-qi","Gather +1 (manual)")+" "+btn("retract","Retract"):btn("deploy","Deploy Geograph")}</div>${Object.values(st.aspects).length?`<div class="sw-tech-aspect-ledger"><b>Registered Aspects</b>${Object.values(st.aspects).map(a=>`<div>${safe(actor.items.get(a.itemId)?.name??a.slug)} · ${a.qi} Qi</div>`).join("")}${btn("aspects","Resolve Aspects (end turn)")}</div>`:""}`;
  if(type==="ridingtrick")return `<div class="sw-tech-rich">${st.mounted?`<b>Mounted: ${safe(st.mounted)}</b> ${btn("dismount","Dismount")}`:"Not mounted "+btn("mount","Set mount")}</div>`;
  if(type==="infusion")return `<div class="sw-tech-rich"><b>${st.transformed?"Transformed / multi-section form":"Human / base form"}</b> ${btn("form",st.transformed?"End transformed form":"Confirm transformed form")}<small>Choose actual sections in the application dialog.</small></div>`;
  if(type==="essenceweave"||type==="barbarousskill")return `<div class="sw-tech-rich"><b>HP ${n(actor.system.hp?.value)} / ${n(actor.system.hp?.max)}</b><span class="sw-tech-meter"><i style="width:${Math.max(0,Math.min(100,n(actor.system.hp?.value)/Math.max(1,n(actor.system.hp?.max))*100))}%"></i></span><small>HP costs are paid on activation.</small></div>`;
  return "";
}
async function classAction(actor,action) {
  if(!owner(actor))return;
  if(action==="continue-song"){const it=actor.items.get(stateOf(actor).sustained?.itemId);if(it)return postTechnique(actor,it);return;}
  if(action==="stop-song"){await setState(actor,{sustained:null,lastBardAction:{...stateOf(actor).lastBardAction,playing:false}});return stopSustained(actor);}
  if(action==="reset-rhythm")return resetTechniques(actor,"rhythm");
  if(action==="reset-edge")return resetTechniques(actor,"edge");
  if(action==="retract"){
    // Retraction cancels every registered aspect and its current effects from this source.
    const p=await resetTechniques(actor,"qi");if(p){for(const a of allActors())if(owner(a))await removeEffects(a,m=>m.source===actor.uuid&&m.type==="phasearea");}
    return;
  }
  if(action==="deploy")return deployGeograph(actor);
  if(action==="gather-qi")return gainQi(actor,{count:1});
  if(action==="aspects")return postAspectCard(actor,{combat:combatData(combatOf()),manual:true});
  if(action==="mount")return chooseMount(actor);
  if(action==="dismount"){await setState(actor,{mounted:null});return stopSustained(actor,{condition:"mounted"});}
  if(action==="form"){const value=!stateOf(actor).transformed;await setState(actor,{transformed:value});if(!value)await stopSustained(actor,{condition:"transformed"});return;}
  if(action==="battle-reset")return resetTechniques(actor,"battle");
  if(action==="day-reset")return resetTechniques(actor,"day");
}
function attachBanner(actor,type,ol) {
  if(ol.classList.contains("sw-tech-list"))return;
  const cl=T.TECHNIQUE_CLASSES[type], pref=actor.flags?.[SYS]?.techniqueStyle??{}, color=currentColor(actor,type), lvl=T.techniqueClassLevel(actor.items,cl.name);
  ol.classList.add("sw-tech-list");ol.style.setProperty("--sw-tech-color",color);
  if(pref.compact)ol.classList.add("sw-tech-compact");
  const skill=Array.from(actor.items??[]).find(i=>i.type==="skill"&&i.name.toLowerCase()===cl.name.toLowerCase());
  const art=skill?.img;
  const b=document.createElement("div");b.className="sw-tech-banner";
  b.innerHTML=`<div class="sw-tech-crest">${art?`<img src="${safe(art)}" alt="">`:`<i class="${cl.icon}"></i>`}<div><strong>${safe(cl.name)}</strong><small>${safe(cl.caption)}</small></div>${lvl?`<span>Lv. ${lvl}</span>`:""}</div><div class="sw-tech-resources">${sectionResources(actor,type)}</div>`;
  const companion=classCompanionDefinition(skill);
  if(companion)b.querySelector(".sw-tech-crest").dataset.swCompanionJumpGroup=companion.id;
  ol.prepend(b);
  b.addEventListener("click",ev=>{
    const el=ev.target.closest("button");if(!el)return;
    ev.preventDefault();ev.stopPropagation();
    if(el.dataset.techControl)classAction(actor,el.dataset.techControl).catch(e=>alert(e.message));
    if(el.dataset.resourceD){const field=el.closest(".sw-tech-counter").querySelector("[data-resource]"),sel=JSON.parse(field.dataset.resource);adjustResource(actor,sel,Math.max(0,T.resourceValue(actor.items,sel)+Number(el.dataset.resourceD))).catch(e=>alert(e.message));}
  });
  b.addEventListener("change",ev=>{
    const f=ev.target;if(!f.dataset.resource)return;
    ev.preventDefault();ev.stopPropagation();adjustResource(actor,JSON.parse(f.dataset.resource),Number(f.value)).catch(e=>alert(e.message));
  });
  // Keep the original resource Item list available for manual editing/equipment management; the
  // compact banner's counts merely read and update the exact same items.
  const old=ol.querySelector(".ability-resource");
  if(old){old.classList.add("sw-tech-legacy-bank");}
}
export function hookSheet(app,html) {
  const actor=app.actor,root=html?.[0]??html;
  if(actor?.type!=="character"||!root?.querySelectorAll)return;
  const classes=root.querySelector(".sw-compact-techniques")??root.querySelector(".tab.classes")??root.querySelector('[data-tab="classes"]');
  if(!classes)return;
  for(const li of classes.querySelectorAll("li.item[data-item-id]")){
    const item=actor.items.get(li.dataset.itemId);
    if(!T.isTechnique(item))continue;
    const ol=li.closest(".items-list");if(ol)attachBanner(actor,item.type,ol);
    li.classList.add("sw-tech-row");
    const label=li.querySelector(".item-label");const desc=li.querySelector(".item-description");
    if(label&&!label.classList.contains("sw-tech-name")){
      label.classList.add("sw-tech-name");label.title="Prepare technique (no resources spent until activation)";
      label.setAttribute("role","button");label.tabIndex=0;
      const post=e=>{e.preventDefault();e.stopImmediatePropagation();postTechnique(actor,item);};
      label.addEventListener("click",post,{capture:true});label.addEventListener("keydown",e=>{if(e.key==="Enter"||e.key===" ")post(e);});
    }
    const area=li.querySelector(".item-name");
    if(area&&!li.querySelector(".sw-tech-post")){
      area.insertAdjacentHTML("beforeend",`<button type="button" class="sw-tech-post">Use</button><button type="button" class="sw-tech-reference">Post</button>${desc?'<button type="button" class="sw-tech-expand" aria-label="Expand technique details" aria-expanded="false">▾</button>':""}`);
      area.querySelector(".sw-tech-post").addEventListener("click",ev=>{ev.preventDefault();ev.stopPropagation();postTechnique(actor,item);});
      area.querySelector(".sw-tech-reference").addEventListener("click",ev=>{ev.preventDefault();ev.stopPropagation();postTechnique(actor,item,{reference:true});});
      area.querySelector(".sw-tech-expand")?.addEventListener("click",ev=>{ev.preventDefault();ev.stopPropagation();const b=ev.currentTarget,on=b.getAttribute("aria-expanded")!=="true";b.setAttribute("aria-expanded",String(on));b.textContent=on?"▴":"▾";desc.style.display=on?"block":"none";});
    }
    arrangeTechniqueRow(li,item,actor,!!actor.isOwner && !!actor.system?.isEdit);
  }
  for(const el of classes.querySelectorAll(".item-create[data-type]")) {
    const type=el.dataset.type,ol=el.closest(".items-list");if(T.TECHNIQUE_TYPES.includes(type)&&ol)attachBanner(actor,type,ol);
  }
  if(classes.querySelector(".sw-tech-banner")&&!classes.querySelector(".sw-tech-preferences")&&owner(actor)){
    const pref=actor.flags?.[SYS]?.techniqueStyle??{},box=document.createElement("div");
    box.className="sw-tech-preferences";
    box.innerHTML=`<label><input type="checkbox" data-tech-compact ${pref.compact?"checked":""}> Compact technique sections</label><button type="button" data-tech-style>Class accents</button><button type="button" data-tech-control="battle-reset">End of battle reset</button><button type="button" data-tech-control="day-reset">New day reset</button>`;
    classes.prepend(box);
    box.querySelector("[data-tech-compact]").addEventListener("change",e=>actor.setFlag(SYS,"techniqueStyle",{...pref,compact:e.target.checked}));
    box.querySelector("[data-tech-style]").addEventListener("click",async()=>{
      const colors=await foundry.applications.api.DialogV2.prompt({window:{title:"Customize class accents"},content:T.TECHNIQUE_TYPES.map(type=>`<label class="sw-tech-opt">${safe(T.TECHNIQUE_CLASSES[type].name)} <input type="color" name="${type}" value="${safe(pref.colors?.[type]??T.TECHNIQUE_CLASSES[type].color)}"></label>`).join("")+'<label><input type="checkbox" name="reset"> Restore default colors</label>',ok:{label:"Save",callback:(_e,b)=>b.form.elements.reset.checked?{}:Object.fromEntries(T.TECHNIQUE_TYPES.map(k=>[k,b.form.elements[k].value]))},rejectClose:false}).catch(()=>null);
      if(colors)await actor.setFlag(SYS,"techniqueStyle",{...pref,colors});
    });
    box.querySelectorAll("[data-tech-control]").forEach(b=>b.addEventListener("click",e=>{e.preventDefault();classAction(actor,b.dataset.techControl);}));
  }
  if(owner(actor))for(const li of root.querySelectorAll("[data-effect-id]")){
    const effect=actor.effects?.get(li.dataset.effectId);if(!techniqueEffect(effect)||li.querySelector("[data-tech-effect-edit]"))continue;
    const anchor=li.querySelector(".effect-duration")??li;
    anchor.insertAdjacentHTML("beforeend",`<button type="button" class="sw-tech-effect-edit" data-tech-effect-edit title="Adjust duration">Time</button>`);
    anchor.querySelector("[data-tech-effect-edit]").addEventListener("click",async e=>{
      e.preventDefault();e.stopPropagation();const m=techniqueEffect(effect);
      const value=await foundry.applications.api.DialogV2.prompt({window:{title:"Technique duration"},content:`<label>Remaining rounds (0 ends the effect) <input type="number" name="rounds" min="0" value="${Math.ceil((remainingSeconds(m,combatData(combatOf()),now())??10)/10)}"></label>`,ok:{label:"Apply",callback:(_e,b)=>Math.max(0,Math.floor(n(b.form.elements.rounds.value)))},rejectClose:false}).catch(()=>null);
      if(value==null)return;
      if(value===0)await effect.delete();else{const clock=combatData(combatOf()),time=now(),expiry=T.expiryFor({rounds:value},clock,time);await effect.update({...nativeEffectTiming(expiry.duration,clock,time),[`flags.${SYS}.techniqueEffect`]:{...m,...expiry,virtualTimeFloor:null}});}
      await postLog(actor,`${effect.name}: duration manually adjusted to ${value} round(s).`);
    });
  }
}
function actorHas(actor,type){return Array.from(actor.items??[]).some(i=>i.type===type||(i.type==="skill"&&i.name.toLowerCase()===T.TECHNIQUE_CLASSES[type]?.name.toLowerCase()));}
async function startCombat(combat) {
  if(!gm())return;
  const seen=new Set();
  for(const c of combat.combatants??[]){
    const a=c.actor;if(!a||seen.has(a.uuid))continue;seen.add(a.uuid);
    if(!actorHas(a,"magicalsong")&&!actorHas(a,"tactics"))continue;
    const st=stateOf(a);if(st.battleId===combat.id)continue;
    const selectors=[...(actorHas(a,"magicalsong")?T.RHYTHM.map(x=>T.rhythmSelector(x.key)):[]),...(actorHas(a,"tactics")?[T.edgeSelector()]:[])];
    const p=T.resourcePlan(a.items,selectors.map(selector=>({selector,delta:-T.resourceValue(a.items,selector)})));
    await resources(a,p);await setState(a,{battleId:combat.id,rounds:{},tactics:null,lastBardAction:null,sustained:null});
    await stopSustained(a);
    if(p.lines.length)await postLog(a,`Combat start: ${p.lines.join("; ")} (GM can manually restore a pre-battle Rhythm exception).`);
  }
}
async function endCombat(combat) {
  if(!gm())return;
  const seen=new Set();
  for(const c of combat.combatants??[]){
    const a=c.actor;if(!a||seen.has(a.uuid))continue;seen.add(a.uuid);
    if(stateOf(a).battleId===combat.id)await setState(a,{battleId:null});
    if(actorHas(a,"tactics")){
      const p=T.resetPreview(a,"edge");await resources(a,p.resources);await a.setFlag(SYS,"techniqueState",p.state);
      if(p.resources.lines.length)await postLog(a,`Combat ended: ${p.resources.lines.join("; ")}`);
    }
    // A timed effect should not disappear just because the tracker closes. Convert remaining combat rounds to world seconds.
    for(const e of Array.from(a.effects??[])){
      const m=techniqueEffect(e);if(!m||m.combatId!==combat.id||m.sustained||m.condition)continue;
      const clock=Number(combat.round)>0?combatData(combat):Number(combat.previous?.round)>0?{id:combat.id,round:combat.previous.round,turn:combat.previous.turn}:null;
      const remaining=remainingSeconds(m,clock,now());
      if(remaining===0)await e.delete();else if(remaining!=null)await e.update({...nativeEffectTiming({units:"seconds",value:remaining},null,now()),[`flags.${SYS}.techniqueEffect`]:{...m,combatId:null,expiresAt:now()+remaining,rounds:null}});
    }
  }
}
async function processCombat(combat,changes) {
  if(!gm()||("turn" in changes||"round" in changes)===false)return;
  if(!combat.started){if("round" in changes&&Number(changes.round)===0)await endCombat(combat);return;}
  if(Number(combat.round)===1)await startCombat(combat);
  const prev=combat.previous, old=prev?.actor??(prev?.combatantId?combat.combatants.get(prev.combatantId)?.actor:null)??(prev?.actorId?game.actors.get(prev.actorId):null);
  if(old&&stateOf(old).geograph&&Object.keys(stateOf(old).aspects).length&&Number(prev.round)>0){
    await postAspectCard(old,{combat:{id:combat.id,round:prev.round,turn:prev.turn??0}}).catch(e=>console.warn("sw25 | Aspect turn card",e));
  }
  const a=combat.combatant?.actor;
  if(a&&a.type==="character"&&(actorHas(a,"magicalsong")||actorHas(a,"phasearea"))){
    const st=stateOf(a),key=T.turnKey(combat);
    if(st.turnStarted!==key){
      const patch={turnStarted:key};
      if(actorHas(a,"magicalsong")&&!st.lastBardAction?.playing&&st.lastBardAction?.type!=="final"){
        const p=T.resourcePlan(a.items,T.RHYTHM.map(x=>{const selector=T.rhythmSelector(x.key);return{selector,delta:-Math.min(1,T.resourceValue(a.items,selector))};}));
        await resources(a,p);if(p.lines.length)await postLog(a,`Rhythm attrition: ${p.lines.join("; ")}`);
      }
      if(st.lastBardAction?.type==="final")patch.lastBardAction=null; // only the next start is exempt
      if(actorHas(a,"magicalsong")&&st.lastBardAction?.playing)patch.lastBardAction={...st.lastBardAction,playing:true};
      await setState(a,patch);
      if(st.geograph)await gainQi(a,{count:1,lastRound:T.roundKey(combat)});
    }
  }
  await expireAll(combat);
}
async function tickWorld() {
  if(!gm())return;
  await expireAll(combatOf());
  if(combatOf())return;
  for(const a of allActors()){
    const g=stateOf(a).geograph;if(!g)continue;
    const seconds=Math.max(0,now()-n(g.lastWorldTick));
    if(seconds>=10)await gainQi(a,{count:Math.floor(seconds/10),worldTime:n(g.lastWorldTick)+Math.floor(seconds/10)*10});
  }
}
/** Geomancer end-turn workflow. Spending Qi registers/replaces an Aspect; each
 * subsequent turn creates one group card (no further Qi cost). The GM/player
 * targets all eligible tokens and confirms inclusion of every section, then the
 * same randomly determined section receives all resolved Aspects. */
async function postAspectCard(actor,{combat=null,manual=false}={}) {
  if(!owner(actor))return;
  const st=stateOf(actor),list=Object.values(st.aspects??{});
  if(!st.geograph||!list.length)return alert("No deployed Geograph with registered Aspects.");
  const turn=combat?.id?T.turnKey(combat):`outside:${Math.floor(now()/10)}`;
  if(st.lastAspectPost===turn)return manual?alert("An Aspect group card already exists for this turn."):null;
  await setState(actor,{lastAspectPost:turn});
  const data={version:1,actorUuid:actor.uuid,author:game.user.id,stage:"posted",turn,combat,entries:list.map(x=>({slug:x.slug,itemId:x.itemId,result:x.result,daily:x.daily}))};
  const names=list.map(x=>actor.items.get(x.itemId)?.name??x.slug);
  try{return await ChatMessage.create({speaker:speaker(actor),content:`<div class="sw25 sw-tech-chat"><div class="sw-tech-card-head" style="--sw-tech-color:${currentColor(actor,"phasearea")}"><i class="fas fa-compass"></i><div><strong>Resolve registered Aspects</strong><small>Geomancer · end of turn</small></div></div><p>Determine one random eligible section in the Geograph's domain; all Aspects apply to that same target. No additional Qi.</p><ul>${names.map(n=>`<li>${safe(n)}</li>`).join("")}</ul><div class="sw-tech-aspect-actions"></div></div>`,flags:{[SYS]:{techniqueAspectCard:data}}});}
  catch(e){await setState(actor,{lastAspectPost:null});throw e;}
}
const aspectData=m=>m?.flags?.[SYS]?.techniqueAspectCard;
async function currentAspectActor(card) {
  const a=await actorFromCard(card);return a&&stateOf(a).geograph?a:null;
}
const aspectSet=(m,c)=>m.setFlag(SYS,"techniqueAspectCard",c);
async function renderAspectCard(msg,el) {
  const c=aspectData(msg),box=el.querySelector?.(".sw-tech-aspect-actions");if(!c||!box)return;
  const a=await currentAspectActor(c);if(!a){box.innerHTML="<small>Geograph no longer deployed; do not apply.</small>";return;}
  const can=owner(a);
  const cancel=()=>msg.isOwner||game.user.isGM?aspectSet(msg,{...c,stage:"cancelled"}):game.socket.emit("system.sw25-ce",{method:"techniqueAspectCancel",messageId:msg.id,userId:game.user.id});
  if(c.stage==="posted"){
    box.innerHTML=can?`<p>Select every token in range (including Geomancer), then confirm eligibility. Eligible sections have equal chances.</p><button type="button" data-aspect-random>Determine random target</button><button type="button" data-aspect-cancel>Cancel effects this turn only</button>`:"<small>Geomancer or GM must resolve.</small>";
    box.querySelector("[data-aspect-random]")?.addEventListener("click",()=>aspectRandom(msg,a));
    box.querySelector("[data-aspect-cancel]")?.addEventListener("click",cancel);
  }else if(c.stage==="targeted"){
    box.innerHTML=`<p>Random target: <b>${safe(c.targetName)}</b> (#${n(c.roll)} of ${n(c.count)})</p>${can?'<button type="button" data-aspect-apply>Apply all eligible Aspects</button><button type="button" data-aspect-cancel>Cancel effects this turn only</button>':""}`;
    box.querySelector("[data-aspect-apply]")?.addEventListener("click",()=>{
      const target=canvas.tokens.get(c.tokenId)?.actor;
      if((!msg.isOwner||target&&!owner(target))&&game.users?.activeGM){game.socket.emit("system.sw25-ce",{method:"techniqueAspectApply",messageId:msg.id,userId:game.user.id});ui.notifications.info("Application requested from GM.");}
      else applyAspectCard(msg);
    });
    box.querySelector("[data-aspect-cancel]")?.addEventListener("click",cancel);
  }else if(c.stage==="applied")box.innerHTML=`<p>Applied to ${safe(c.targetName)}. No repeat.</p>`;
  else if(c.stage==="cancelled")box.innerHTML="<p>Cancelled for this turn. Registered Aspects remain active.</p>";
  else if(c.stage==="error")box.innerHTML="<p>Application interrupted. Review the affected target; do not repeat.</p>";
  else box.innerHTML="<p>Processing. Do not repeat.</p>";
}
function aspectCandidates(actor,ids) {
  const sourceToken=canvas.tokens.placeables.find(t=>t.actor?.uuid===actor.uuid);
  const tokens=[...new Map([...ids.map(id=>canvas.tokens.get(id)),...(sourceToken?[sourceToken]:[])].filter(t=>t?.actor).map(t=>[t.id,t])).values()];
  return tokens.flatMap(t=>{
    const sb=t.actor.system?.sbView?.parts??[];
    if(!sb.length)return[{tokenId:t.id,part:null,name:t.actor.name}];
    return sb.flatMap((p,index)=>Array.from({length:Math.min(100,Math.max(1,n(p.count)))},(_,j)=>({tokenId:t.id,part:index,name:`${t.actor.name} · ${p.name||"Section"}${n(p.count)>1?" #"+(j+1):""}`})));
  });
}
async function aspectRandom(msg,actor) {
  const c=aspectData(msg);if(!c||c.stage!=="posted"||!owner(actor)||states.has(msg.id))return;
  const ids=resolveTargetTokensOrWarn().map(t=>t.id), choices=aspectCandidates(actor,ids);
  if(!choices.length)return alert("No eligible tokens found. Use the sheet's targeting mode and select all targets in the Geograph area.");
  const confirm=await foundry.applications.api.DialogV2.confirm({window:{title:"Confirm Aspect candidates"},content:`<p>These sections each have an equal chance. Verify domain range and living/eligible sections; cancel to correct selection.</p><ol>${choices.map(x=>`<li>${safe(x.name)}</li>`).join("")}</ol>`,rejectClose:false}).catch(()=>false);
  if(!confirm||states.has(msg.id)||aspectData(msg).stage!=="posted")return;
  if(!msg.isOwner&&!game.user.isGM){
    if(!game.users?.activeGM)return alert("The GM-authored end-turn card requires a connected GM.");
    game.socket.emit("system.sw25-ce",{method:"techniqueAspectRandom",messageId:msg.id,userId:game.user.id,ids});return;
  }
  await rollAspectTarget(msg,actor,ids);
}
async function rollAspectTarget(msg,actor,ids) {
  const c=aspectData(msg),choices=aspectCandidates(actor,ids);
  if(!choices.length||!c||c.stage!=="posted"||!owner(actor)||states.has(msg.id))return;
  states.add(msg.id);
  try{
    await aspectSet(msg,{...c,stage:"rolling"});
    const roll=await new Roll(`1d${choices.length}`).evaluate(),pick=choices[Math.max(0,Math.min(choices.length-1,Number(roll.total)-1))];
    const out={...c,stage:"targeted",tokenId:pick.tokenId,part:pick.part,targetName:pick.name,roll:roll.total,count:choices.length};
    await aspectSet(msg,out);
    await ChatMessage.create(rollMessageData({speaker:speaker(actor),content:`<p>Aspect target: ${safe(pick.name)}</p>`,rolls:[roll]}));
  }catch(e){await aspectSet(msg,{...c,stage:"error"}).catch(()=>{});alert("Random target determination failed.");}
  finally{states.delete(msg.id);}
}
async function applyAspectCard(msg,{remote=false}={}) {
  const c=aspectData(msg),actor=c&&await currentAspectActor(c);
  if(!c||c.stage!=="targeted"||!actor||states.has(msg.id)||(!remote&&!owner(actor))||(remote&&!gm()))return;
  const target=canvas.tokens.get(c.tokenId)?.actor;
  if(!target||!owner(target))return alert("Selected section is unavailable; adjudicate manually.");
  const parts=target.system?.sbView?.parts??[];if(parts.length>1&&!parts[c.part])return alert("Section is no longer available.");
  const st=stateOf(actor);
  states.add(msg.id);
  try{
    await aspectSet(msg,{...c,stage:"applying"});
    // Preserve the user's chosen order (registration order here). Unmodeled effects explicitly remain manual.
    for(const a of c.entries??[]){
      const live=st.aspects[a.slug],item=actor.items.get(a.itemId);
      if(!live||!item||item.type!=="phasearea")continue;
      if(a.result?.allowEffect)await applyOne(actor,item,a.result,{actor:target,part:c.part,outcome:"full"},msg.id,c.combat);
      // An authored daily Aspect is not repeatedly automated after one use.
      if(a.daily)delete st.aspects[a.slug];
    }
    await actor.setFlag(SYS,"techniqueState",st);
    await aspectSet(msg,{...c,stage:"applied"});
    await postLog(actor,`Registered Aspects applied to ${c.targetName}. Unmodeled effects still require manual adjudication.`);
  }catch(e){console.error("sw25 | Aspect application",e);await aspectSet(msg,{...c,stage:"error"}).catch(()=>{});}
  finally{states.delete(msg.id);}
}
async function syncSourceConditions(actor,changes) {
  if(!gm())return;
  const changed=changes.flags?.[SYS]?.techniqueState??changes[`flags.${SYS}.techniqueState`];
  if(changed===undefined)return;
  const st=stateOf(actor),source=actor.uuid;
  for(const a of allActors()) await removeEffects(a,m=>m.source===source&&(
    (m.sustained&&(!st.sustained||st.sustained.slug!==m.slug||st.sustained.cardId&&st.sustained.cardId!==m.cardId))||
    (m.condition==="mounted"&&!st.mounted)||(m.condition==="transformed"&&!st.transformed)||
    (m.type==="phasearea"&&!st.geograph)
  ));
}
async function tacticianIncapacitated(actor) {
  if(!gm()||actor?.type!=="character"||!actorHas(actor,"tactics"))return;
  const dead=Array.from(actor.statuses??[]).some(k=>["dead","unconscious"].includes(k))||n(actor.system.hp?.value)<=0;
  if(!dead)return;
  const p=T.resourcePlan(actor.items,[{selector:T.edgeSelector(),delta:-T.resourceValue(actor.items,T.edgeSelector())}]);
  if(p.lines.length){await resources(actor,p);await setState(actor,{tactics:null,pendingTactics:null});await postLog(actor,`Incapacitated: ${p.lines.join("; ")}`);}
}
export function registerTechniqueUI(){
  registerCompanionRequests();
  Hooks.on("renderActorSheet",hookSheet);
  Hooks.on("renderChatMessageHTML",(msg,el)=>{const root=el?.[0]??el;renderCard(msg,root);renderAspectCard(msg,root);});
  Hooks.on("updateCombat",(c,ch)=>{processCombat(c,ch).catch(e=>console.warn("sw25 | technique lifecycle",e));});
  Hooks.on("deleteCombat",c=>{endCombat(c).catch(e=>console.warn("sw25 | technique combat reset",e));});
  Hooks.on("updateWorldTime",()=>{tickWorld().catch(e=>console.warn("sw25 | technique elapsed time",e));});
  Hooks.on("canvasReady",()=>{expireAll(combatOf()).catch(e=>console.warn("sw25 | technique expiry",e));});
  Hooks.on("updateActor",(a,ch)=>{syncSourceConditions(a,ch).catch(e=>console.warn("sw25 | technique condition sync",e));if(ch.system?.hp||ch["system.hp.value"]!==undefined)tacticianIncapacitated(a).catch(()=>{});});
  Hooks.on("createActiveEffect",e=>tacticianIncapacitated(e.parent).catch(()=>{}));
  Hooks.on("updateActiveEffect",e=>tacticianIncapacitated(e.parent).catch(()=>{}));
}
