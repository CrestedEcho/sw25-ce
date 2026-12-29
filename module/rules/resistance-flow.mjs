/** Shared staged target resistance flow for spells and techniques. Each decision
 * is a linked message by the target's owner (or GM), so other owners can roll
 * without editing the caster's card. Application uses these recorded outcomes. */
import { resistKey } from "./resist-label.mjs";
import { contest } from "./attack-card.mjs";
import { resistanceCheck, breakdownHTML } from "./roll-breakdown.mjs";
import { resolveTargetTokensOrWarn } from "../helpers/target-chips.mjs";
import { sbParts, defaultPart } from "./part-pick.mjs";
const SYS="sw25-ce";
const esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const locks=new Set();
const authorId=m=>m.author?.id??(typeof m.author==="string"?m.author:null)??m.user?.id??m._source?.author??m._source?.user;
export function resistanceMode(raw){
  const parts=String(raw??"").split("/").map(s=>s.trim());
  // N/A is a result word, not a check prefix.
  const check=parts.length===2&&/^(fortitude|vitres|willpower|mndres|evasion|dodge)$/i.test(parts[0])?parts.shift():"Willpower";
  const name=/^(fortitude|vitres)$/i.test(check)?"Fortitude":/^(evasion|dodge)$/i.test(check)?"Evasion":"Willpower";
  const key=resistKey(parts.join("/"))?.split(".").at(-1)?.toLowerCase()??"";
  return {kind:key,check:name,required:["disappear","halving","shortening"].includes(key),optional:key==="any",manual:!key};
}
export function resistanceOutcome(mode,cast,decision){
  if(cast?.failed||cast?.fumble)return "skip";
  if(!mode.required&&!mode.optional)return mode.manual?"manual":"full";
  if(!decision)return null;
  if(decision.choice==="accept")return "full";
  let succeeds=decision.choice==="refuse"&&mode.optional || decision.choice==="resist"&&!!cast?.automatic;
  if(mode.required&&decision.roll&&cast&&!cast.automatic)succeeds=contest(cast,decision.roll)?.result==="miss";
  if(!succeeds&&!decision.roll)return null;
  if(!succeeds)return "full";
  return mode.kind==="halving"?"half":mode.kind==="shortening"?"temporary":"skip";
}
export const targetKey=t=>`${t.tokenId}:${t.part??"actor"}`;
export function selectedResistanceTargets({max=50}={}){
  const tokens=resolveTargetTokensOrWarn().filter(t=>t.actor);
  if(tokens.length>max){ui.notifications.warn(`Maximum ${max} targets. Select only eligible tokens.`);return null;}
  return tokens.map(t=>({tokenId:t.id,actorUuid:t.actor.uuid??`Actor.${t.actor.id}`,name:t.document?.name??t.actor.name,part:sbParts(t.actor).length>1?defaultPart(sbParts(t.actor)):null}));
}
export function tokenForTarget(card,t){
  if(!t||card.sceneId!==(globalThis.canvas?.scene?.id??null))return null;
  const token=canvas.tokens.get(t.tokenId);
  return token?.actor&&(token.actor.uuid??`Actor.${token.actor.id}`)===t.actorUuid?token:null;
}
export function resistanceHistory(message,card,t){
  const matches=Array.from(game.messages?.contents??[]).filter(m=>{
    const d=m.flags?.[SYS]?.targetResistance;
    if(d?.cardId!==(card.resistancePromptId??message.id)||d.target!==targetKey(t)||d.actorUuid!==t.actorUuid||d.sceneId!==card.sceneId)return false;
    const token=tokenForTarget(card,t),user=game.users.get(authorId(m));
    return !!(token&&user&&(user.isGM||token.actor.testUserPermission?.(user,"OWNER")));
  }).sort((a,b)=>(a.timestamp??0)-(b.timestamp??0)||0);
  return matches.map(m=>({...m.flags[SYS].targetResistance,decisionId:m.id,author:authorId(m),time:m.timestamp??0}));
}
export function linkedResistance(message,card,t){
  const history=resistanceHistory(message,card,t);
  if(!card.revisable)return history[0]??null;
  const newest=history.at(-1),firstRoll=history.find(d=>d.roll)?.roll;
  return newest?{...newest,roll:newest.choice==="resist"?firstRoll??null:null}:null;
}
export const resistanceLocked=(card,t)=>!!card.decisionLockedKeys?.includes(targetKey(t));
export function resistanceExplanation(mode){
  if(mode.optional)return "Optional · target may decline without rolling (automatic resistance).";
  if(mode.required)return mode.check+" · "+(mode.kind==="halving"?"Success halves damage and negates accompanying effects.":mode.kind==="shortening"?"Success shortens the effect.":"Success negates the effect.");
  return mode.manual?"Unknown resistance: review manually.":"No resistance roll.";
}
export function outcomeForTarget(message,card,t,raw,cast){
  return card.lockedOutcomes?.[targetKey(t)]??resistanceOutcome(resistanceMode(raw),cast,linkedResistance(message,card,t));
}
function visibleTo(message){return message?.isContentVisible!==false&&!message?.blind;}
export async function decideResistance(message,card,t,mode,cast,choice){
  // Re-read the live source/prompt. Stale controls must not change a completed roll.
  const fresh=message.flags?.[SYS]?.publicResistance??message.flags?.[SYS]?.spellWorkflow??message.flags?.[SYS]?.techniqueCard;
  if(fresh){card=fresh;const live=card.targets?.find(x=>targetKey(x)===targetKey(t)&&x.actorUuid===t.actorUuid);if(!live)return;t=live;cast=card.cast??cast;const raw=card.raw??card.info?.resistanceRaw??card.info?.resist;if(raw!=null)mode=resistanceMode(raw);}
  const key=(card.resistancePromptId??message.id)+":"+targetKey(t),token=tokenForTarget(card,t);
  const prior=linkedResistance(message,card,t),history=resistanceHistory(message,card,t);
  if(!token?.actor?.isOwner||!visibleTo(message)||locks.has(key)||(!card.revisable&&prior)||resistanceLocked(card,t)||prior?.choice===choice)return;
  if(!["accept","resist","refuse"].includes(choice)||choice==="refuse"&&!mode.optional||choice==="resist"&&!mode.required||choice==="accept"&&!mode.required&&!mode.optional)return;
  locks.add(key);
  try{
    const actor=token.actor;
    let r=null,roll=null,chk=null;
    if(choice==="resist"&&!cast?.automatic){
      roll=card.revisable?history.find(d=>d.roll)?.roll??null:null;
      if(!roll){
      chk=resistanceCheck(actor,mode.check,t.part);
      if(!chk)return ui.notifications.warn(`No ${mode.check} check on ${actor.name}.`);
      r=await new Roll(chk.formula).evaluate();
      const dice=r.dice?.[0]?.results?.filter(d=>d.active!==false).map(d=>d.result)??[];
      roll={dice,natural:dice.reduce((a,b)=>a+b,0),total:r.total};
      }
    }
    const decision={cardId:card.resistancePromptId??message.id,sceneId:card.sceneId,target:targetKey(t),actorUuid:t.actorUuid,choice,roll,...(card.revisable?{revisionOf:prior?.decisionId??null}: {})};
    const outcome=resistanceOutcome(mode,cast,decision);
    if(!outcome)return;
    const label={full:"Full effect",half:"Half damage",temporary:"Temporary effect",skip:"Negated",manual:"Manual"}[outcome];
    const content=`<div class="sw25-spellcard"><b>${esc(t.name)} · ${esc(mode.check)}: ${esc(label)}</b><div>${choice==="accept"?"Accepted voluntarily":choice==="refuse"?"Declined · automatic resistance (no roll)":cast?.automatic?"Resisted automatically (no roll)":`${esc(roll?.total)} against ${esc(cast?.total)}`}</div>${r?breakdownHTML({...roll,parts:chk.parts}):roll?"<small>Original resistance roll reused.</small>":""}</div>`;
    // Preserve the source card audience; use the real dice for animations.
    const data={speaker:ChatMessage.getSpeaker({actor}),content,flags:{[SYS]:{targetResistance:decision}},whisper:Array.from(message.whisper??[]).map(u=>u.id??u)};
    if(r){data.rolls=[r];data.sound=globalThis.CONFIG?.sounds?.dice??"sounds/dice.wav";}
    await ChatMessage.create(data);
    ui.chat?.updateMessage?.(message);
  }catch(e){ui.notifications.warn("Resistance resolution failed: "+e.message);}
  finally{locks.delete(key);}
}
// Card authors choose and freeze target tokens before anyone rolls. To preserve
// per-target outcomes after reload, changing target sets is blocked once a linked
// decision exists. Per-target parts are picked here before any resistance roll.
export function renderResistancePanel(box,message,card,{raw,cast,canEdit=false,updateTargets,max=50,actions=null}={}){
  const mode=resistanceMode(raw);
  if(!box||!visibleTo(message))return;
  const targets=card.targets??[], frozen=targets.some(t=>linkedResistance(message,card,t))||card.targetFrozen;
  const labels={full:"Full effect",half:"Half damage",temporary:"Temporary",skip:"Negated",manual:"Manual adjudication"};
  box.innerHTML=`<small>${esc(resistanceExplanation(mode))}</small>${canEdit&&!frozen?'<button type="button" data-sw-res-targets>Set selected / targeted tokens</button>':""}`;
  if(!targets.length){box.insertAdjacentHTML("beforeend","<p>No targets locked. Select eligible tokens on the map and set targets.</p>");}
  for(const [i,t] of targets.entries()){
    const token=tokenForTarget(card,t), parts=sbParts(token?.actor), d=linkedResistance(message,card,t), outcome=card.lockedOutcomes?.[targetKey(t)]??resistanceOutcome(mode,cast,d);
    const row=document.createElement("div");row.className="sw-tech-target";
    const unused=parts.map((_,j)=>j).filter(j=>!targets.some((x,k)=>k!==i&&x.tokenId===t.tokenId&&x.part===j));
    row.innerHTML=`<b>${esc(t.name)}</b>${!token?" · unavailable":""}${parts.length>1?frozen||!canEdit?` · ${esc(parts[t.part]?.name??"Part")}`:`<label>Part <select data-sw-res-part>${unused.map(j=>`<option value="${j}"${j===t.part?" selected":""}>${esc(parts[j]?.name??"Part "+(j+1))}</option>`).join("")}</select></label>`:""}<small>${outcome?esc(labels[outcome]):"Awaiting target decision"}${d?.roll?` · ${esc(d.roll.total)} vs ${esc(cast?.total)}`:""}</small>`;
    if((!outcome||card.revisable)&&token?.actor?.isOwner&&cast&&(mode.required||mode.optional)){
      const locked=resistanceLocked(card,t),disable=locked?' disabled title="Remove the applied effect first, or retain the resolved damage result."':"";
      row.insertAdjacentHTML("beforeend",`<button type="button" data-sw-res-choice="accept"${disable}>Accept effect</button>${mode.optional?`<button type="button" data-sw-res-choice="refuse"${disable}>Resist (no roll)</button>`:`<button type="button" data-sw-res-choice="resist"${disable}>${cast.automatic?"Resist (automatic)":card.revisable&&resistanceHistory(message,card,t).some(x=>x.roll)?"Resist (reuse roll)":esc("Roll "+mode.check)}</button>`}`);
    }
    if(canEdit&&!frozen){
      if(parts.length>1&&unused.some(j=>j!==t.part)&&targets.length<max)row.insertAdjacentHTML("beforeend",'<button type="button" data-sw-res-add-part>Add another part</button>');
      row.insertAdjacentHTML("beforeend",'<button type="button" data-sw-res-remove>Remove Target</button>');
      row.querySelector("[data-sw-res-add-part]")?.addEventListener("click",()=>updateTargets([...targets,{...t,part:unused.find(j=>j!==t.part)}]));
      row.querySelector("[data-sw-res-remove]")?.addEventListener("click",()=>updateTargets(targets.filter((_,j)=>j!==i)));
    }
    row.querySelector("[data-sw-res-part]")?.addEventListener("change",e=>updateTargets(targets.map((x,j)=>i===j?{...x,part:Number(e.target.value)}:x)));
    row.querySelectorAll("[data-sw-res-choice]").forEach(b=>b.addEventListener("click",async()=>{b.disabled=true;try{await decideResistance(message,card,t,mode,cast,b.dataset.swResChoice);}finally{b.disabled=false;}}));
    actions?.(row,t,outcome,token);
    box.append(row);
  }
  box.querySelector("[data-sw-res-targets]")?.addEventListener("click",()=>{const list=selectedResistanceTargets({max});if(list)updateTargets(list);});
}
export function registerResistanceRefresh(){
  globalThis.Hooks?.on("createChatMessage",m=>{const c=m.flags?.[SYS]?.targetResistance;if(c){const msg=game.messages.get(c.cardId);if(msg)ui.chat?.updateMessage?.(msg);}});
}
