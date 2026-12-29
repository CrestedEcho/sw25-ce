import {featAudit,featSlug,featLabel,featFlags,itemId,classSlug,classLevel,isBonusFeat,replacementFor,BONUS_FEATS,VAGRANT_BONUS_FEATS} from "../rules/feat-progression.mjs";
import {raceLinks,raceOf,raceLevelOf,isRaceStartingItem} from "../rules/race.mjs";
import {featureAvailability,itemTiming} from "./sheet-feedback.mjs";
import {declarationKind,declarationRecord} from "../rules/feat-declaration.mjs";
import {declareSlugsFor} from "../rules/ability-use.mjs";
import {declState} from "../rules/combat-state.mjs";
const odd=[1,3,5,7,9,11,13,15];
const detail=i=>String(i?.system?.description??i?.system?.overview??"").replace(/<[^>]*>/g," ").replace(/\s+/g," ").trim();
const flags=i=>featFlags(i);
const req=i=>i?.system?.cond||flags(i).data?.prereq||"";
export function featLedger(items,{advLevel=0,declare={},editing=false,actorRace="",previousFeats={}}={}){
 const all=[...items],adv=Number(advLevel)||0,feats=all.filter(i=>i.type==="combatability"&&!raceOf(i)&&!i.system?.nonCombat);
 const audit=featAudit(all),state=declState(declare),record=declarationRecord(declare);
 const row=(it,extra={})=>{
  const slugs=declareSlugsFor(it),available=featureAvailability(it,all,adv),activeRound=record.round.some(p=>p.id===itemId(it)),pending=!activeRound&&slugs.some(s=>state.active.includes(s)),used=slugs.some(s=>state.lingering.includes(s));
  return {id:itemId(it),name:it.name,img:it.img,timing:featSlug(it)==="cleansing-dance"?"Conditional":itemTiming(it).label,detail:detail(it),previous:previousFeats[itemId(it)]??[],requirement:req(it),application:it.system?.app||flags(it).data?.application,risk:it.system?.risk||flags(it).data?.risk,
    source:flags(it).source||flags(it).data?.source||"",locked:!available.eligible,lockReason:available.reason,hasDeclare:slugs.length>0,pending,used,activeRound,
    manualPending:pending&&declarationKind(it)==="manual",declareLabel:activeRound?"Active":pending?"Cancel":used?"Declare again":"Declare",status:available.eligible?(flags(it).featUpgradedFrom?"Upgraded":"Learned"):"Locked",
    ...extra};
 };
 const slots=odd.filter(n=>n<=adv).map(level=>{
  const it=feats.find(i=>i.system.featSource==="slot"&&Number(i.system.featLevel)===level);
  return it?row(it,{level,learnedAt:"Adventurer Lv. "+level,chosen:true,upgrade:replacementFor(it,all,adv)?.next}):{level,learnedAt:"Adventurer Lv. "+level,name:"Empty learning slot",status:"Choose feat",empty:true,chosen:true};
 });
 const bd=all.find(i=>i.type==="skill"&&classSlug(i)==="battle-dancer"&&classLevel(i)>0),bonusClassId=itemId(bd);
 const bonus=feats.filter(i=>isBonusFeat(i));const ownedBonus=bonus.find(i=>flags(i).featBonusClass===bonusClassId)??bonus[0];
 const bonusRows=ownedBonus?[row(ownedBonus,{learnedAt:"Battle Dancer Lv. 1",status:bd?"Class-restricted":"Locked",bonus:true})]:bd?[{name:"Choose bonus active feat",status:"Unfilled",learnedAt:"Battle Dancer Lv. 1",empty:true,bonus:true}]:[];
 const autos=audit.groups.map(g=>({...g,rows:g.entries.map(e=>{
   const extra={learnedAt:g.name+" Lv. "+e.level,status:e.duplicate?"Duplicate — review":e.status,future:!e.earned,sourceClass:g.name,grant:true,review:e.earned&&!e.attached};
   return e.existing?row(e.existing,extra):{...extra,name:e.name||featLabel(e.ref),locked:true,timing:"—"};
 })}));
 // Explicit GM/manual auto feats without canonical class entry remain visible and untouched.
 const autoIds=new Set(audit.entries.map(e=>itemId(e.existing)).filter(Boolean));
 const manual=feats.filter(i=>i.system.featSource==="auto"&&!autoIds.has(itemId(i))&&!isBonusFeat(i)).map(i=>row(i,{learnedAt:"Manual / legacy grant",status:"Review source"}));
 const unassigned=feats.filter(i=>!["slot","auto","bonus"].includes(i.system.featSource)||i.system.featSource==="slot"&&!slots.some(r=>r.id===itemId(i))).map(i=>row(i,{learnedAt:"Not assigned",status:"Unassigned",unassigned:true}));
 const race=all.find(i=>i.type==="race"),raceId=itemId(race),raceRows=[];
 if(race)for(const link of raceLinks(race.system)){
  const it=all.find(i=>raceOf(i)===raceId&&raceLevelOf(i)===link.level&&(flags(i).raceLink===link.uuid||i.name===link.name));
  const future=link.level>Math.max(1,adv),extra={learnedAt:link.level===1?"Starting ability":"Adventurer Lv. "+link.level,status:future?"Upcoming":it?(link.level===1?"Starting":"Upgrade active"):"Missing — review",future,locked:future||!it,sourceClass:race.name,requirement:link.level>1?"Adventurer Level "+link.level:"Race: "+race.name};
  raceRows.push(it?row(it,extra):{...extra,name:link.name,timing:"—"});
 }
 const linked=new Set(raceRows.map(r=>r.id));for(const it of all.filter(i=>(i.type==="raceability"||raceOf(i)&&!isRaceStartingItem(i))&&!linked.has(itemId(i))))raceRows.push(row(it,{learnedAt:"Racial ability",status:"Review source",future:raceLevelOf(it)>adv}));
 const chosenFilled=slots.filter(r=>!r.empty).length;
 const raceMissing=raceRows.filter(r=>!r.id&&!r.future).length,raceReview=!race||raceMissing>0;
 return {slots,chosenFilled,chosenTotal:slots.length,next:odd.filter(n=>n>adv).join(" · "),bonusRows,bonusFilled:ownedBonus&&bd?1:0,bonusTotal:bd?1:0,autos,manual,unassigned,raceRows,raceName:race?.name??(actorRace?actorRace+" · source missing":"Race not assigned"),raceMissing,raceReview,
  autoEarned:audit.earned,autoPresent:audit.present,autoMissing:audit.missing,duplicates:audit.duplicate,unreviewed:audit.unreviewed,complete:!audit.missing&&!audit.duplicate&&!audit.unreviewed&&!raceReview,
  classes:audit.groups.map(g=>g.name),editing,hasDeclaration:state.active.length>0||record.spent.length>0};
}
