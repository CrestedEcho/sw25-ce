/** Persist verified automatic feat grants, bonus slots and rank replacements.
 * Never delete player items; only attach provenance to canonical owned copies,
 * create missing grants, or replace a known rank in-place on a confirmed odd-level transition.
 */
import {featAudit,featSlug,featFlags,itemId,classSlug,classLevel,isBonusFeat,BONUS_FEATS,VAGRANT_BONUS_FEATS,planFeatReplacements} from "./feat-progression.mjs";
import {raceLinks,raceOf,raceLevelOf,raceCardData,resolveRaceLink} from "./race.mjs";
const SYS="sw25-ce",opts={sw25Slot:true};
const owned=i=>i?.type==="combatability";
const known=(actor,ref)=>[...actor.items].filter(i=>owned(i)&&(featSlug(i)===ref||featFlags(i).autoFrom?.ref===ref||featFlags(i).autoFrom?.uuid===ref||itemId(i)===ref.split(".").at(-1)));
const resolver=async (ref)=>{const {resolveRef}=await import("./grants.mjs");return resolveRef("feat",ref);};
export async function syncAutomaticFeats(actor,{resolve=resolver,repair=false}={}){
 if(!actor?.isOwner||actor.type!=="character")return {created:0,adopted:0,unresolved:[]};
 const audit=featAudit(actor.items),want=new Map();
 for(const r of audit.entries.filter(e=>e.earned)) {
   const list=want.get(r.ref)??[];list.push({classId:r.classId,level:r.level,ref:r.ref});want.set(r.ref,list);
 }
 const result={created:0,adopted:0,unresolved:[]};
 for(const [ref,sources] of want){
   const copies=known(actor,ref);
   const existing=copies.find(i=>i.system?.featSource==="auto"&&!isBonusFeat(i))??copies.find(i=>!i.system?.featSource&&!featFlags(i).homebrew)
     ??(repair?copies.find(i=>i.system?.featSource==="slot"&&!featFlags(i).homebrew):null);
   if(existing){
     const flags=featFlags(existing);
     // Same document id, existing description/rules untouched.
     if(existing.system?.featSource!=="auto"||JSON.stringify(flags.featGrantSources??[])!==JSON.stringify(sources)){
       await existing.update({"system.featSource":"auto","system.featLevel":0,"system.equip":true,[`flags.${SYS}.featGrantSources`]:sources},opts);result.adopted++;
     }
     continue;
   }
   if(copies.length){result.unresolved.push(ref+" (owned copy needs review)");continue;}
   const src=await resolve(ref);if(!src){result.unresolved.push(ref);continue;}
   const obj=src.toObject?.()??structuredClone(src);delete obj._id;obj.system={...obj.system,featSource:"auto",featLevel:0,equip:true};
   obj.flags??={};obj.flags[SYS]={...obj.flags[SYS],featGrantSources:sources};
   await actor.createEmbeddedDocuments("Item",[obj],opts);result.created++;
 }
 return result;
}
const bonusClass=actor=>[...actor.items].find(i=>i.type==="skill"&&classSlug(i)==="battle-dancer"&&classLevel(i)>0);
export async function syncBonusFeat(actor,{resolve=resolver,pick=null,vagrant=false}={}){
 if(!actor?.isOwner||actor.type!=="character")return {ok:false,reason:"Character not owned"};
 const cls=bonusClass(actor);if(!cls)return {ok:false,reason:"Battle Dancer not learned"};
 const classId=itemId(cls),flags=featFlags(cls);
 const existing=[...actor.items].find(i=>owned(i)&&(isBonusFeat(i)&&featFlags(i).featBonusClass===classId||featFlags(i).autoFrom?.class===classId&&String(flags.choices?.feat??"")===featSlug(i)));
 // Never replace the existing selection automatically. Legacy autoFrom choice adopts original ID.
 if(existing){
   if(!isBonusFeat(existing))await existing.update({"system.featSource":"bonus","system.featLevel":1,"system.equip":true,[`flags.${SYS}.featBonusClass`]:classId},opts);
   return {ok:true,item:existing,existing:true};
 }
 const ref=pick??flags.choices?.feat;if(!ref)return {ok:false,reason:"Choose the Battle Dancer bonus active feat."};
 const allowed=BONUS_FEATS.includes(ref)||(VAGRANT_BONUS_FEATS.includes(ref)&&(vagrant||flags.bonusVagrant===true));
 if(!allowed)return {ok:false,reason:"This is not an eligible Battle Dancer bonus choice (vagrant choices require explicit approval)."};
 const copies=known(actor,ref),free=copies.find(i=>!i.system?.featSource&&!featFlags(i).homebrew);
 if(copies.length&&!free)return {ok:false,reason:"This feat is already learned. Choose a different bonus active feat."};
 const patch={"system.featSource":"bonus","system.featLevel":1,"system.equip":true,[`flags.${SYS}.featBonusClass`]:classId};
 let item=free;
 if(free)await free.update(patch,opts);else{
   const src=await resolve(ref);if(!src)return {ok:false,reason:"The feat is missing in your compendium."};
   const obj=src.toObject?.()??structuredClone(src);delete obj._id;
   obj.system={...obj.system,featSource:"bonus",featLevel:1,equip:true};obj.flags??={};obj.flags[SYS]={...obj.flags[SYS],featBonusClass:classId};
   [item]=await actor.createEmbeddedDocuments("Item",[obj],opts);
 }
 await cls.update({[`flags.${SYS}.choices.feat`]:ref,...(vagrant?{[`flags.${SYS}.bonusVagrant`]:true}:{})},opts);
 return {ok:true,item};
}
export async function replaceFeatRanks(actor,priorAdv,adv,{resolve=resolver}={}){
 if(!actor?.isOwner||actor.type!=="character")return [];
 const out=[];
 for(const p of planFeatReplacements(actor.items,priorAdv,adv)){
   const src=await resolve(p.upgrade.next);if(!src)continue;
   const next=src.toObject?.()??structuredClone(src),old=p.item,sys={...next.system,featSource:old.system.featSource,featLevel:old.system.featLevel,equip:old.system.equip};
   const sf=next.flags?.[SYS]??{},prev=featFlags(old);
   // Preserve owning item's id, sort, other module flags, slot and player-specific choices.
   const flags={...prev,...sf,choices:prev.choices??sf.choices,featBonusClass:prev.featBonusClass,featLastUpgrade:p.slot,featUpgradedFrom:featSlug(old)};
   for(const k of Object.keys(flags))if(flags[k]===undefined)delete flags[k];
   await old.update({name:next.name,img:next.img,system:sys,[`flags.${SYS}`]:flags},opts);out.push({from:featSlug(old),to:p.upgrade.next,id:itemId(old)});
 }
 return out;
}
export async function repairRaceLinks(actor,{resolve=resolveRaceLink}={}){
 if(!actor?.isOwner||actor.type!=="character")return {created:0,missing:[]};
 const result={created:0,missing:[]},race=[...actor.items].find(i=>i.type==="race");
 if(!race)return result;
 const id=itemId(race);
 for(const link of raceLinks(race.system)){
   const existing=[...actor.items].find(i=>raceOf(i)===id&&raceLevelOf(i)===link.level&&(featFlags(i).raceLink===link.uuid||i.name===link.name));
   if(existing)continue;
   // A matching manually owned card is a review case, not silently duplicated or overwritten.
   if([...actor.items].some(i=>i.type==="raceability"&&i.name===link.name)){result.missing.push(link.name+" (existing manual card)");continue;}
   const src=await resolve(link,race.name);if(!src){result.missing.push(link.name);continue;}
   await actor.createEmbeddedDocuments("Item",[raceCardData(src,link,id,race.name)],opts);result.created++;
 }
 return result;
}
