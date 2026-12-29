import {nativeEffectTiming} from "./effect-clock.mjs";
/** Copy explicitly applied item effects onto actor documents. Learned/equipped item
 * effects are not modified; only the new, non-transferring actor ActiveEffect is.
 * Preserve native status ids, user flags and optional Status Effects Rings flags. */
const SYS = "sw25-ce";
const copy = x => JSON.parse(JSON.stringify(x ?? {}));
function array(iterable) {
  if (!iterable) return [];
  if (Array.isArray(iterable)) return iterable;
  if (typeof iterable[Symbol.iterator]==="function") return Array.from(iterable);
  return Object.values(iterable);
}
export function itemEffectTemplates(item) {
  return array(item?.effects).map(e => typeof e?.toObject==="function"?e.toObject():copy(e));
}
export function itemEffectCopy(template, { actorName="", actorUuid="", itemUuid="", combat=null, worldTime=null, statblockPart=null,workflow=null }={}) {
  const data=copy(typeof template?.toObject==="function"?template.toObject():template);
  const templateId=String(data._id??template?.id??data.name??"");
  // Do not carry source document identity, stale duration metadata or ownership.
  delete data._id; delete data.id; delete data._stats; delete data.folder; delete data.ownership; delete data.sourceName;
  // Native v14 data: overwrite the template's start even when it is null.
  // Creating an effect can initialize its start in core; refreshing it cannot
  // rely on that create hook. Both paths must explicitly set the new clock.
  Object.assign(data,nativeEffectTiming(data.duration,combat,worldTime));
  data.disabled=false; data.transfer=false;
  // V14 stores typed changes in system.changes. Preserve native modern templates;
  // upgrade a legacy template's numeric modes without affecting the source document.
  if(!Array.isArray(data.system?.changes)&&Array.isArray(data.changes)){
    const modes={0:"custom",1:"multiply",2:"add",3:"downgrade",4:"upgrade",5:"override"};
    data.system={...data.system,changes:data.changes.map(c=>({key:c.key,type:modes[c.mode]??c.type??"add",value:String(c.value),priority:c.priority??20}))};
  }
  if(itemUuid)data.origin=itemUuid;
  data.flags={...data.flags,sw25:{...data.flags?.sw25,sourceName:actorName,sourceId:actorUuid},
    [SYS]:{...data.flags?.[SYS],appliedItemEffect:{templateId,itemUuid,...(Number.isInteger(statblockPart)?{part:statblockPart}:{})},...(Number.isInteger(statblockPart)?{statblockEffect:{part:statblockPart}}:{}),appliedRestThrough:null,spellWorkflowEffect:workflow}};
  return data;
}
export function effectCopyPlan(existing, templates, source) {
  const current=array(existing), updates=[],creates=[];
  for(const template of array(templates)) {
    const data=itemEffectCopy(template,source), ref=data.flags[SYS].appliedItemEffect;
    const match=ref.itemUuid&&ref.templateId?current.find(e=> {
      const m=e.flags?.[SYS]?.appliedItemEffect;
      return m?.itemUuid===ref.itemUuid&&m.templateId===ref.templateId&&(m.part??null)===(ref.part??null);
    }):null;
    if(match) updates.push({...data,_id:match.id??match._id});
    else creates.push(data);
  }
  return {updates,creates};
}
export async function applyItemEffectCopies(actors, templates, source={}) {
  const targets=new Map(array(actors).filter(Boolean).map(a=>[a.uuid??a.id??a._id,a]));
  for(const a of targets.values()) {
    const p=effectCopyPlan(a.effects,templates,source);
    if(p.updates.length)await a.updateEmbeddedDocuments("ActiveEffect",p.updates);
    if(p.creates.length)await a.createEmbeddedDocuments("ActiveEffect",p.creates);
  }
  return [...targets.values()];
}
export const sourceForItem = item => ({
  actorName: item?.actor?.name??item?.parent?.name??"",
  actorUuid: item?.actor?.uuid??item?.parent?.uuid??"",
  itemUuid: item?.uuid??""
});
export const currentEffectClock = () => ({combat:game.combat?.started?game.combat:null,worldTime:game.time?.worldTime??null});
/** Owner effects are applied locally. Existing GM socket route handles non-owned actors. */
export async function dispatchItemEffects(item, actor, tokens=[]) {
  const templates=itemEffectTemplates(item);
  if(!templates.length)return {actors:[],templates,remote:false};
  const source={...sourceForItem(item),actorName:actor.name,actorUuid:actor.uuid??("Actor."+actor.id)};
  if(item.system?.selfbuff) {
    if(!actor.isOwner&&!game.user.isGM)return {actors:[],templates,remote:false};
    const actors=await applyItemEffectCopies([actor],templates,{...source,...currentEffectClock()});
    return {actors,templates,remote:false};
  }
  const valid=Array.from(tokens??[]).filter(t=>t?.actor), mine=valid.filter(t=>game.user.isGM||t.actor.isOwner),remote=valid.filter(t=>!game.user.isGM&&!t.actor.isOwner);
  const applied=await applyItemEffectCopies(mine.map(t=>t.actor),templates,{...source,...currentEffectClock()});
  if(remote.length){
    if(!game.users.activeGM){ui.notifications.warn("No GM is connected to add effects to tokens you don't own.");return {actors:applied,templates,remote:false}}
    game.socket.emit("system.sw25-ce",{method:"applyEffect",targetTokens:remote.map(t=>t.id),targetEffects:templates,orgActor:source.actorName,orgId:actor.id,sourceItemUuid:source.itemUuid,sourceActorUuid:source.actorUuid});
  }
  return {actors:[...new Set([...applied,...remote.map(t=>t.actor)])],templates,remote:remote.length>0};
}
