import test from "node:test";
import assert from "node:assert/strict";
import {FEAT_PROGRESSION,featAudit,planFeatReplacements,replacementFor,activeAutoGrant} from "../module/rules/feat-progression.mjs";
import {syncAutomaticFeats,syncBonusFeat,replaceFeatRanks,repairRaceLinks} from "../module/rules/feat-sync.mjs";
import {featLedger} from "../module/sheets/feat-ledger.mjs";
import {queueDeclaration,cancelDeclaration,eligibleDeclarations,commitDeclarations,declarationModes,declarationSpec,resetDeclarationTurn} from "../module/rules/feat-declaration.mjs";
import {collectCharacterRules} from "../module/rules/character-rules.mjs";
import {weaponExtras,toLegacy,applyActorTargets} from "../module/rules/engine.mjs";
import {weaponClassCritMod} from "../module/rules/crit-value.mjs";
const F="sw25-ce";
const cls=(slug,level,id=slug)=>({type:"skill",id,name:slug.split("-").map(w=>w[0].toUpperCase()+w.slice(1)).join(" "),system:{skilllevel:level,skilltype:["daemonologist","sorcerer","conjurer"].includes(slug)?"magicuserskill":"fighterskill"},flags:{[F]:{slug}}});
const feat=(slug,source="",id=slug,params={})=>({id,type:"combatability",name:slug,system:{featSource:source,featLevel:source==="slot"?1:0,equip:!!source,decla:/strike|aimed/.test(slug),constant:!(/strike|aimed/.test(slug)),...params},flags:{[F]:{slug}}});
const set=(o,k,v)=>{const a=k.split(".");let p=o;for(const el of a.slice(0,-1))p=p[el]??={};p[a.at(-1)]=v;};
function fixture(items){
 let seq=0;const docs=[];
 const bind=i=>Object.assign(i,{async update(p){for(const [k,v] of Object.entries(p))set(this,k,v);return this;}});
 for(const i of items)docs.push(bind(i));
 const actor={type:"character",isOwner:true,items:docs,async createEmbeddedDocuments(type,arr){assert.equal(type,"Item");const made=arr.map(o=>bind({...o,id:"new"+(++seq)}));docs.push(...made);return made;}};
 return {actor,docs};
}
const resolve=async slug=>({toObject:()=>({_id:"source-"+slug,...feat(slug)})});
test("canonical progression audits all classes including wizard specialization and shared automatic feats",()=>{
 assert.equal(Object.keys(FEAT_PROGRESSION).length,25);
 const items=[cls("daemonologist",11),cls("sorcerer",11),cls("scout",12),cls("battle-dancer",13),cls("fighter",13),cls("fencer",10)];
 const a=featAudit(items);
 assert.equal(a.unreviewed,0);
 assert.equal(a.entries.filter(e=>e.ref==="rune-master"&&e.earned).length,2);
 assert.equal(a.entries.filter(e=>e.ref==="battle-master"&&e.earned).length,2);
 assert.equal(a.earned,8);assert.equal(a.missing,8);
});
test("automatic grant reconciliation preserves existing item id, avoids duplicate across classes and stops stale grant",async()=>{
 const owned=feat("rune-master","auto","legacy");
 const a=fixture([cls("daemonologist",11),cls("sorcerer",11),owned]);
 assert.equal((await syncAutomaticFeats(a.actor,{resolve})).created,0);
 assert.equal(owned.flags[F].featGrantSources.length,2);assert.equal(owned.id,"legacy");
 a.docs[0].system.skilllevel=10;assert.equal(activeAutoGrant(owned,a.docs),true);
 a.docs[1].system.skilllevel=10;assert.equal(activeAutoGrant(owned,a.docs),false);
 assert.equal(a.docs.length,3);
});
test("missing grants create once, slotted conflicts require explicit repair, and no existing item is deleted",async()=>{
 const s=feat("treasure-hunt","slot","kept"),f=fixture([cls("scout",7),s]);
 let r=await syncAutomaticFeats(f.actor,{resolve});assert.equal(r.created,1);assert.equal(s.system.featSource,"slot");
 r=await syncAutomaticFeats(f.actor,{resolve,repair:true});assert.equal(r.created,0);assert.equal(s.system.featSource,"auto");
 assert.equal(s.id,"kept");assert.equal(f.docs.filter(i=>i.type==="combatability").length,2);
});
test("Battle Dancer choice uses separate class-scoped bonus slot and cannot duplicate learned feats",async()=>{
 const owned=feat("aimed-attack-i","slot"),f=fixture([cls("battle-dancer",1),owned]);
 assert.equal((await syncBonusFeat(f.actor,{resolve,pick:"aimed-attack-i"})).ok,false);
 assert.equal((await syncBonusFeat(f.actor,{resolve,pick:"lethal-strike-i"})).ok,true);
 const bonus=f.docs.find(i=>i.system.featSource==="bonus");assert.equal(bonus.flags[F].featBonusClass,"battle-dancer");assert.equal(bonus.system.featLevel,1);
 assert.equal((await syncBonusFeat(f.actor,{resolve,pick:"power-strike-i"})).existing,true);
});
test("automatic rank replacement occurs one rank at new odd Adventurer level, preserving existing id and slot",async()=>{
 const item=feat("aimed-attack-i","slot","old"),f=fixture([cls("fighter",7),item]);
 assert.equal(planFeatReplacements(f.docs,5,6).length,0);
 assert.equal(planFeatReplacements(f.docs,6,7)[0].upgrade.next,"aimed-attack-ii");
 await replaceFeatRanks(f.actor,6,7,{resolve});assert.equal(item.id,"old");assert.equal(item.system.featLevel,1);assert.equal(item.flags[F].slug,"aimed-attack-ii");
 f.docs[0].system.skilllevel=11;await replaceFeatRanks(f.actor,10,11,{resolve});assert.equal(item.flags[F].slug,"aimed-attack-iii");
 const learnedNow=feat("aimed-attack-i","slot","new",{featLevel:7});
 assert.equal(planFeatReplacements([cls("fighter",7),learnedNow],6,7).length,0);
});
test("Race ledger stages and linked repair add only missing cards",async()=>{
 const race={id:"human",type:"race",name:"Human",system:{abilities:[{name:"Start",uuid:"Item.start",level:1}],enhanced:[{name:"Upgrade",uuid:"Item.up",level:6}]}};
 const f=fixture([race,cls("fighter",1)]);
 const first=featLedger(f.docs,{advLevel:1});assert.equal(first.complete,false);assert.equal(first.raceRows[0].status,"Missing — review");assert.equal(first.raceRows[1].status,"Upcoming");
 const resolver=async link=>({type:"raceability",name:link.name,system:{description:"Original description"}});
 assert.equal((await repairRaceLinks(f.actor,{resolve:resolver})).created,2);
 assert.equal((await repairRaceLinks(f.actor,{resolve:resolver})).created,0);
 const after=featLedger(f.docs,{advLevel:1});assert.equal(after.complete,true);assert.equal(after.raceRows[0].status,"Starting");assert.equal(after.raceRows[1].locked,true);
});
test("declaration budget: reference no op, cancellation frees, action consumes, same risk stacks under Battle Master",()=>{
 const items=[cls("fighter",13),feat("battle-master","auto"),feat("power-strike-i","slot")],spec=declarationSpec(items[2]);
 let r=queueDeclaration({},spec,{items,mode:"battle-master"});assert.equal(r.ok,true);
 assert.equal(queueDeclaration(r.state,spec,{items}).ok,false);
 assert.equal(cancelDeclaration(r.state,spec.slugs).state.pending.length,0);
 const used=eligibleDeclarations(r.state,{kind:"attack",className:"Fighter",category:"sword"},items);
 assert.equal(used.length,1);let s=commitDeclarations(r.state,used);
 r=queueDeclaration(s,spec,{items});assert.equal(r.ok,true);
 s=commitDeclarations(r.state,[spec]);assert.equal(s.riskCounts[spec.slugs[0]],2);
 assert.equal(queueDeclaration(s,spec,{items}).ok,false);
 assert.equal(resetDeclarationTurn().spent.length,0);
});
test("Battle Dancer bonus Aimed Attack applies Accuracy and crit only to that class, not Fighter or Fencer",()=>{
 const b=feat("aimed-attack-i","bonus","bonus");b.flags[F].featBonusClass="battle-dancer";const items=[cls("fighter",5),cls("battle-dancer",5),b];
 const spec=declarationSpec(b),s=queueDeclaration({},spec,{items,mode:"standard"}).state;
 const {active,ctx}=collectCharacterRules({},items,{declared:s.active,lingering:s.lingering,declarationState:s});
 assert.equal(weaponExtras(active,{checkskill:"Fighter",category:"sword"},ctx).accuracy.value,0);
 assert.equal(weaponExtras(active,{checkskill:"Battle Dancer",category:"sword"},ctx).accuracy.value,1);
 assert.equal(weaponClassCritMod(toLegacy(active,ctx),"Fighter"),0);assert.equal(weaponClassCritMod(toLegacy(active,ctx),"Battle Dancer"),1);
});

import {spellFeatModifiers,spellHalfAmount} from "../module/rules/feat-declaration.mjs";
test("Spell declarations do not leak to utility casting; Critical Cast II explicitly halves the completed critical chain",()=>{
 const a=feat("violentcast-ii","slot","violent",{decla:true,app:"1 spell cast",use:"Wizard-type class"}),b=feat("critical-cast-ii","slot","critical",{decla:true,app:"1 spell cast",use:"Wizard-type class"});
 const items=[cls("daemonologist",13),feat("rune-master","auto"),a,b];let s=queueDeclaration({},declarationSpec(a),{items,mode:"rune-master"}).state;s=queueDeclaration(s,declarationSpec(b),{items}).state;
 const utility=spellFeatModifiers(s,items,{info:{duration:"1 hour",heal:false}});assert.equal(utility.records.length,0);
 const action=spellFeatModifiers(s,items,{info:{duration:"Instant",heal:false},powerPt:[10,10]});assert.equal(action.checkParts[0].value,3);assert.equal(action.powerPt[1],9);assert.equal(action.halfCritical,true);assert.equal(action.records.length,2);
 assert.equal(spellHalfAmount(action,{powerResult:20,firstTotal:10}),10);assert.equal(spellHalfAmount({}, {powerResult:20,firstTotal:10}),5);
 assert.equal(featLedger([cls("fencer",1)],{advLevel:1,actorRace:"Human"}).complete,false);
});
