/** Reusable recovery item source card, with one independent, single-use result
 * per consumed dose. Roll without a target; resolve the current target at Apply.
 * Existing version-1 locked cards remain usable without changing spent doses.
 */
import { recoveryKind,recoveryDescription,recoveryPowerPt } from "./recovery-info.mjs";
import { consumePlan,toggleBeltSlot } from "../ce7/belt-logic.mjs";
import { powerRollRow } from "./power-lookup.mjs";
import { powerButtonHTML } from "./power-table-ui.mjs";
import { startPowerChain } from "../helpers/powerroll.mjs";
import { resolveTargetTokens, tokenTargetInfo, targetChipsHtml, liveTargetsInner } from "../helpers/target-chips.mjs";
import { sbParts,defaultPart,partSelectHTML,canSeePartHp } from "./part-pick.mjs";
import { applyHitsToActor,postApplyResults } from "./apply-damage.mjs";
import { currentRollMode,rollModeFields,rollMessageData } from "./dice-fx.mjs";
const SYS="sw25-ce",locks=new Set(),actorLocks=new Set();
const esc=s=>String(s??"").replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
const card=m=>m?.flags?.[SYS]?.recoveryWorkflow;
const audience=m=>Array.from(m.whisper??[]).map(u=>u.id??u);
const getActor=async c=>{try{const a=await fromUuid(c.actorUuid);return a?.documentName==="Actor"?a:a?.actor;}catch{return null;}};
const owns=(m,a)=>!!(a?.isOwner&&(m.isOwner||game.user.isGM)&&m.isContentVisible!==false&&!m.blind);
const authorId=m=>m.author?.id??(typeof m.author==="string"?m.author:null)??m.user?.id??m._source?.author;
const scene=()=>canvas?.scene?.id??null;
const getToken=c=>{const t=c.target,token=t&&c.sceneId===scene()?canvas.tokens.get(t.tokenId):null;return token?.actor&&(token.actor.uuid??`Actor.${token.actor.id}`)===t.actorUuid?token:null;};
const targetName=t=>t.document?.name??t.actor.name;
export function recoveryView(item){
  if(!recoveryKind(item))return "";
  const r=powerRollRow(recoveryPowerPt(item),{journal:globalThis.game?.sw25?.referencePowerTable});
  return powerButtonHTML(r.power,{row:r.row,source:r.source,label:`View Power ${r.power}`});
}
const header=(c,desc="")=>`<div class="sw25-spellcard sw25-recovery"><header class="sw25-sc-head">${c.img?`<img src="${esc(c.img)}" width="36" height="36">`:""}<b>${esc(c.name)}</b></header>${desc?`<div class="sw25-sc-desc">${desc}</div>`:""}<div class="sw25-recovery-controls"></div></div>`;
async function setCard(m,c){
  await m.setFlag(SYS,"recoveryWorkflow",c);
  const linked=c.resultMessageId&&game.messages?.get(c.resultMessageId);
  if(linked)ui.chat?.updateMessage?.(linked);
}
async function consume(actor,item){
  const p=consumePlan(item);if(!p.ok)return false;
  if(p.delete){const belt=toggleBeltSlot(actor.system.belt?.slots,item.id,false,6);
    if(belt.changed)await actor.update({"system.belt.slots":belt.slots});
    await item.delete();
  }else if(p.update)await item.update(p.update);
  return true;
}
export async function postRecoveryItem(actor,item,{spend=false}={}){
  const pool=recoveryKind(item);if(!pool)return;
  const description=await foundry.applications.ux.TextEditor.implementation.enrichHTML(recoveryDescription(item),{relativeTo:item});
  const info={name:item.name,img:item.img,pool};
  if(!actor?.isOwner){
    if(spend)return;
    return ChatMessage.create({speaker:ChatMessage.getSpeaker(),content:`<div class="sw25-spellcard"><b>${esc(item.name)}</b>${description}${recoveryView(item)}</div>`});
  }
  if(spend&&actorLocks.has(actor.uuid))return;
  const mode=currentRollMode()||"publicroll";
  if(mode==="blindroll")return ui.notifications.warn("Choose a non-blind roll mode to use this recovery item.");
  const vis=rollModeFields(mode,{selfId:game.user.id,gmIds:Array.from(game.users??[]).filter(u=>u.isGM).map(u=>u.id)});
  if(spend)actorLocks.add(actor.uuid);
  let m;
  try{
    if(spend&&(!actor.items.get(item.id)||!consumePlan(item).ok))return ui.notifications.warn("No uses remain.");
    const c={version:2,kind:"source",rollCount:0,...info,actorUuid:actor.uuid??`Actor.${actor.id}`,itemId:item.id,author:game.user.id,stage:spend?"paying":"reference",pt:recoveryPowerPt(item),sceneId:scene()};
    m=await ChatMessage.create({speaker:ChatMessage.getSpeaker({actor}),content:header(c,description),...vis,flags:{[SYS]:{recoveryWorkflow:c}}});
    if(!m)return;
    if(spend){if(!await consume(actor,item)){await setCard(m,{...c,stage:"error"});return;}await setCard(m,{...c,stage:"ready"});}
    return m;
  }catch(e){if(m)await setCard(m,{...card(m),stage:"error"}).catch(()=>{});ui.notifications.warn("Recovery item use interrupted; check the inventory before retrying.");}
  finally{if(spend)actorLocks.delete(actor.uuid);}
}
async function chooseTarget(){
  const tokens=resolveTargetTokens().filter(t=>t.actor);
  if(tokens.length!==1){ui.notifications.warn("Select or target exactly one recipient for this recovery item.");return null;}
  const token=tokens[0],parts=sbParts(token.actor);let part=parts.length===1?0:null;
  if(parts.length>1){
    const value=await foundry.applications.api.DialogV2.prompt({window:{title:"Recovery target part"},content:`<label>Part ${partSelectHTML(parts,defaultPart(parts),{showHp:canSeePartHp(game.user,token.actor)})}</label>`,ok:{label:"Confirm",callback:(_e,b)=>Number(b.form.elements.part.value)},rejectClose:false}).catch(()=>null);
    if(value==null||!parts[value])return null;part=value;
  }
  return {tokenId:token.id,actorUuid:token.actor.uuid??`Actor.${token.actor.id}`,name:targetName(token),part};
}
async function rollLegacyRecovery(message){
  let c=card(message),actor=c&&await getActor(c);c=card(message);
  if(!c||!["ready","reference"].includes(c.stage)||!owns(message,actor)||locks.has(message.id)||actorLocks.has(actor.uuid))return;
  locks.add(message.id);actorLocks.add(actor.uuid);
  try{
    const target=await chooseTarget();if(!target)return;
    if(c.stage==="reference"){
      const item=actor.items.get(c.itemId);
      if(!item||recoveryKind(item)!==c.pool||!consumePlan(item).ok)return ui.notifications.warn("The original recovery item is no longer available.");
      c={...c,pt:recoveryPowerPt(item),stage:"paying",sceneId:scene(),target};
      await setCard(message,c);if(!await consume(actor,item))throw Error("Item consumption failed");
    }
    c={...c,stage:"rolling",sceneId:scene(),target};await setCard(message,c);
    const {chain,roll,result}=await startPowerChain("2d6",c.pt);
    if(chain.pending)throw Error("Unexpected critical on recovery.");
    const next={...c,stage:result.fumble?"fumbled":"rolled",amount:result.powerResult,power:result.power,rolls:result.powerRolls,fumble:!!result.fumble};
    await setCard(message,next);
    // A new target-aware result card; it links back to the single spent-use ledger.
    const label=`Recover ${c.pool.toUpperCase()}: ${result.fumble?"Fumble · +50 XP":result.powerResult}`;
    const rollData=rollMessageData({speaker:ChatMessage.getSpeaker({actor}),content:`<div class="sw25-spellcard sw25-recovery"><b>${esc(c.name)} · ${esc(label)}</b><div class="sw25-recovery-controls"></div></div>`,rolls:[roll],flags:{[SYS]:{recoveryLink:{sourceId:message.id}}}},{mode:"publicroll"});
    rollData.whisper=audience(message);delete rollData.blind;
    try{const linked=await ChatMessage.create(rollData);if(linked)await setCard(message,{...next,resultMessageId:linked.id});}catch(e){console.warn("Recovery result message failed; use original card.",e);}
  }catch(e){await setCard(message,{...card(message),stage:"error"}).catch(()=>{});ui.notifications.warn("Recovery interrupted. Check the inventory and do not duplicate the use.");}
  finally{locks.delete(message.id);actorLocks.delete(actor.uuid);}
}
/** A reusable source produces one immutable result ledger per dose. No target
 * selection, target ID, or scene is required until that result is applied. */
export async function rollRecovery(message){
  if(card(message)?.version!==2)return rollLegacyRecovery(message);
  let c=card(message),actor=c&&await getActor(c);c=card(message);
  if(!c||c.kind!=="source"||!["ready","reference"].includes(c.stage)||!owns(message,actor)||locks.has(message.id)||actorLocks.has(actor.uuid))return;
  locks.add(message.id);actorLocks.add(actor.uuid);
  try{
    if(c.stage==="reference"){
      const item=actor.items.get(c.itemId);
      if(!item||recoveryKind(item)!==c.pool||!consumePlan(item).ok)return ui.notifications.warn("No uses remain in the original recovery item stack.");
      c={...c,pt:recoveryPowerPt(item),stage:"paying"};
      await setCard(message,c);
      if(!await consume(actor,item))throw Error("Item consumption failed");
    }
    c={...c,stage:"rolling"};await setCard(message,c);
    const {chain,roll,result}=await startPowerChain("2d6",c.pt);
    if(chain.pending)throw Error("Unexpected critical on recovery.");
    const resultState={version:2,kind:"result",sourceId:message.id,name:c.name,img:c.img,pool:c.pool,actorUuid:c.actorUuid,itemId:c.itemId,author:game.user.id,pt:c.pt,
      stage:result.fumble?"fumbled":"rolled",amount:result.powerResult,power:result.power,rolls:result.powerRolls,fumble:!!result.fumble};
    const label=`Recover ${c.pool.toUpperCase()}: ${result.fumble?"Fumble · +50 XP":result.powerResult}`;
    const rollData=rollMessageData({speaker:ChatMessage.getSpeaker({actor}),content:`<div class="sw25-spellcard sw25-recovery"><b>${esc(c.name)} · ${esc(label)}</b><div class="sw25-recovery-controls"></div></div>`,rolls:[roll],flags:{[SYS]:{recoveryWorkflow:resultState}}},{mode:"publicroll"});
    rollData.whisper=audience(message);delete rollData.blind;
    const resultMessage=await ChatMessage.create(rollData);
    if(!resultMessage)throw Error("Recovery result message unavailable");
    await setCard(message,{...c,stage:"reference",rollCount:(c.rollCount??0)+1,lastResultId:resultMessage.id});
    return resultMessage;
  }catch(e){console.warn("Recovery roll interrupted",e);await setCard(message,{...card(message),stage:"error"}).catch(()=>{});ui.notifications.warn("Recovery interrupted. Check the inventory and chat before using another dose.");}
  finally{locks.delete(message.id);actorLocks.delete(actor.uuid);}
}

export async function applyRecovery(message,{remote=false,userId=null,selection=null}={}){
  let c=card(message),actor=c&&await getActor(c);c=card(message);
  if(!c||c.stage!=="rolled"||c.fumble||locks.has(message.id)||!actor||c.version===2&&c.kind!=="result")return;
  if(remote){const user=game.users.get(userId);if(!game.user.isGM||!user||authorId(message)!==c.author||!user.isGM&&(user.id!==c.author||!actor.testUserPermission(user,"OWNER")))return;}
  else if(!owns(message,actor))return;
  locks.add(message.id);
  try{
    if(c.version===2){
      selection=remote?selection:await chooseTarget();
      if(!selection)return;
      c={...c,sceneId:scene(),target:selection};
    }
    const target=getToken(c);
    if(!target||!Number.isInteger(c.target?.part)&&c.target?.part!==null)return ui.notifications.warn("The recovery target is unavailable.");
    const parts=sbParts(target.actor);
    if(parts.length>1&&(!Number.isInteger(c.target.part)||!parts[c.target.part]))return ui.notifications.warn("Select a valid target body part.");
    if(parts.length<=1&&c.target.part!==null&&c.target.part!==0)return ui.notifications.warn("Invalid recovery target part.");
    c={...c,target:{...c.target,name:targetName(target)}};
    if(!target.actor.isOwner){
      if(remote||!game.users.activeGM)return ui.notifications.warn("The GM must apply recovery to this target.");
      game.socket.emit("system.sw25-ce",{method:"recoveryWorkflowApply",messageId:message.id,userId:game.user.id,sceneId:c.sceneId,...(c.version===2?{selection:c.target}:{})});return ui.notifications.info("Recovery requested from GM.");
    }
    // Recheck after any target/part dialog. Never allow an already applied
    // dose to heal a second target or retry partial mutations.
    if(card(message)?.stage!=="rolled")return;
    await setCard(message,{...c,stage:"applying"});
    const out=await applyHitsToActor(target.actor,[{part:c.target.part,amount:c.amount,heal:true,pool:c.pool}],{pool:c.pool});
    await setCard(message,{...c,stage:"applied"});
    if(!audience(message).length)await postApplyResults("heal",out.results,[target.actor]);
    else await ChatMessage.create({speaker:ChatMessage.getSpeaker({actor}),content:`<p>${esc(c.name)} · ${esc(targetName(target))}: recovery applied.</p>`,whisper:audience(message)});
  }catch(e){await setCard(message,{...c,stage:"error"}).catch(()=>{});ui.notifications.warn("Recovery application interrupted. Check HP/MP before retrying.");}
  finally{locks.delete(message.id);}
}
export async function handleRecoverySocket(data){
  if(!game.user.isGM||data.sceneId!==scene()||game.users.activeGM&&game.users.activeGM.id!==game.user.id)return;
  const m=game.messages.get(data.messageId);if(m)return applyRecovery(m,{remote:true,userId:data.userId,selection:data.selection});
}
function repeatControl(source,actor,can,pool){
  if(!can||!source)return "";
  const c=card(source);if(!c||c.version!==2||c.kind!=="source")return "";
  const item=actor?.items.get(c.itemId),available=c.stage==="ready"||c.stage==="reference"&&item&&recoveryKind(item)===c.pool&&consumePlan(item).ok;
  const label=c.stage==="ready"?`Roll Healing ${pool}`:`Use &amp; Roll Healing ${pool}`;
  return `<button type="button" data-recovery-roll ${available?"":"disabled"}>${label}</button>${available?"":`<small>${["ready","reference"].includes(c.stage)?"No uses remain in this stack.":"Recovery currently unavailable."}</small>`}`;
}
async function renderDynamicRecovery(message,box,c,actor,can,pool,view){
  box.innerHTML=view;
  if(c.kind==="source"){
    const note=c.stage==="ready"?"One use spent; ready to roll.":c.stage==="reference"?c.rollCount?`${c.rollCount} dose${c.rollCount===1?"":"s"} rolled. Each new roll spends one use.`:"Reference only — no use spent.":"Recovery processing or interrupted; check the inventory and chat.";
    box.insertAdjacentHTML("beforeend",`<small>${note}</small>${repeatControl(message,actor,can,pool)}`);
    box.querySelector("[data-recovery-roll]")?.addEventListener("click",()=>rollRecovery(message));
    return;
  }
  const source=game.messages?.get(c.sourceId),live=resolveTargetTokens().filter(t=>t.actor);
  if(c.stage==="rolled"&&!c.fumble){
    box.insertAdjacentHTML("beforeend",`<div class="sw25-live-targets">${liveTargetsInner(live,"Applies to:","Select or target one recipient")}</div><b>${esc(c.amount)} ${pool}</b>${can?'<button type="button" data-recovery-apply>Apply Recovery</button><small>Choose one recipient when applying.</small>':""}`);
  }else if(c.stage==="applied"){
    box.insertAdjacentHTML("beforeend",`<div><b>Applied to:</b> ${esc(c.target?.name??"Recipient")}</div><b>${esc(c.amount)} ${pool}</b><small>Recovery applied once.</small>`);
  }else box.insertAdjacentHTML("beforeend",`<small>${c.fumble?"Fumble · +50 XP":c.stage==="error"?"Interrupted. Check resources before retrying.":"Processing… do not repeat."}</small>`);
  if(["rolled","fumbled","applied"].includes(c.stage))box.insertAdjacentHTML("beforeend",repeatControl(source,actor,can,pool));
  box.querySelector("[data-recovery-apply]")?.addEventListener("click",()=>applyRecovery(message));
  box.querySelector("[data-recovery-roll]")?.addEventListener("click",()=>rollRecovery(source));
}
export async function renderRecovery(message,display,box){
  const c=card(message),actor=c&&await getActor(c);
  if(!c||!box||message.isContentVisible===false||display.isContentVisible===false)return;
  const can=owns(message,actor),t=getToken(c),pool=c.pool.toUpperCase(),row=powerRollRow(c.pt,{journal:game.sw25?.referencePowerTable});
  const view=powerButtonHTML(row.power,{row:row.row,source:row.source,label:`View Power ${row.power}`});
  if(c.version===2)return renderDynamicRecovery(message,box,c,actor,can,pool,view);
  box.innerHTML=view;
  if(display===message&&c.resultMessageId&&game.messages.get(c.resultMessageId)){box.insertAdjacentHTML("beforeend","<small>Continue on the recovery result card.</small>");return;}
  if(c.stage==="ready"||c.stage==="reference"){
    box.insertAdjacentHTML("beforeend",`<small>${c.stage==="ready"?"One use spent.":"Reference only — no use spent."}</small>${can?`<button type="button" data-recovery-roll>${c.stage==="reference"?"Use &amp; ":""}Roll Healing ${pool}</button>`:""}<small>Select one recipient before rolling.</small>`);
    box.querySelector("[data-recovery-roll]")?.addEventListener("click",()=>rollRecovery(message));return;
  }
  if(["rolled","fumbled","applied"].includes(c.stage)){
    const target=t?targetChipsHtml([{...tokenTargetInfo(t),name:c.target.name+(sbParts(t.actor).length>1?` (${sbParts(t.actor)[c.target.part]?.name??"Part"})`:"")} ]):esc(c.target?.name??"Unavailable");
    box.insertAdjacentHTML("beforeend",`<div><b>Target:</b> ${target}</div><b>${c.fumble?"Fumble · +50 XP":`${esc(c.amount)} ${pool}`}</b>${c.stage==="applied"?"<small>Recovery applied once.</small>":c.stage==="rolled"&&can?'<button type="button" data-recovery-apply>Apply Recovery</button>':""}`);
    box.querySelector("[data-recovery-apply]")?.addEventListener("click",()=>applyRecovery(message));return;
  }
  box.insertAdjacentHTML("beforeend",`<small>${c.stage==="error"?"Interrupted. Check resources before retrying.":"Processing… do not repeat."}</small>`);
}
export function registerRecoveryCards(){
  globalThis.Handlebars?.registerHelper("sw25RecoveryKind",recoveryKind);
  globalThis.Handlebars?.registerHelper("sw25RecoveryDescription",recoveryDescription);
  globalThis.Handlebars?.registerHelper("sw25RecoveryView",recoveryView);
  Hooks.on("renderChatMessageHTML",(msg,el)=>{
    const box=(el?.[0]??el)?.querySelector(".sw25-recovery-controls");if(!box)return;
    const link=msg.flags?.[SYS]?.recoveryLink,source=link&&game.messages.get(link.sourceId);
    if(source&&card(source)?.resultMessageId===msg.id)renderRecovery(source,msg,box).catch(console.warn);
    else if(!link)renderRecovery(msg,msg,box).catch(console.warn);
  });
  Hooks.on("updateChatMessage",m=>{const c=card(m),linked=(c?.resultMessageId??c?.lastResultId)&&game.messages.get(c.resultMessageId??c.lastResultId);if(linked)ui.chat?.updateMessage?.(linked);});
}
