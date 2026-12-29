import {test} from "node:test";
import assert from "node:assert/strict";
import {registerHooks} from "node:module";
import {resistanceMode,resistanceOutcome,linkedResistance,decideResistance,resistanceHistory} from "../module/rules/resistance-flow.mjs";
import {checkPartsFor,resistanceCheck} from "../module/rules/roll-breakdown.mjs";
import {changeFateAvailable,hasChangeFate,markChangeFateUsed} from "../module/rules/change-fate.mjs";
import * as T from "../module/rules/techniques.mjs";
const SYS="sw25-ce";
class Col extends Map { [Symbol.iterator](){return this.values();} get contents(){return [...this.values()];} find(fn){return this.contents.find(fn);} filter(fn){return this.contents.filter(fn);} }
const set=(target,path,value)=>{const keys=path.split(".");let cur=target;for(const k of keys.slice(0,-1))cur=cur[k]??={};cur[keys.at(-1)]=value;};
const patch=(target,changes)=>{for(const[k,v]of Object.entries(changes))set(target,k,v);};
const roll=(natural,total)=>({natural,total});
test("RAW resistance modes: tie resists, optional choice has no check, automatic SV 0",()=>{
  const n=resistanceMode("Negates"),h=resistanceMode("Half"),o=resistanceMode("Optional");
  assert.equal(resistanceMode("N/A").required,false);assert.equal(resistanceMode("Can't").required,false);
  assert.deepEqual(resistanceMode("Fortitude/Half"),{kind:"halving",check:"Fortitude",required:true,optional:false,manual:false});
  assert.equal(resistanceOutcome(n,roll(7,15),{choice:"resist",roll:roll(8,15)}),"skip");
  assert.equal(resistanceOutcome(h,roll(7,15),{choice:"resist",roll:roll(8,15)}),"half");
  assert.equal(resistanceOutcome(h,roll(12,20),{choice:"resist",roll:roll(10,21)}),"full");
  assert.equal(resistanceOutcome(n,roll(7,15),{choice:"resist",roll:roll(12,13)}),"skip");
  assert.equal(resistanceOutcome(h,roll(7,15),{choice:"resist",roll:roll(2,100)}),"full");
  assert.equal(resistanceOutcome(n,{automatic:true,total:0},{choice:"resist"}),"skip");
  assert.equal(resistanceOutcome(o,roll(7,15),{choice:"refuse"}),"skip");
  assert.equal(resistanceOutcome(o,roll(7,15),{choice:"accept"}),"full");
  assert.equal(resistanceOutcome(h,roll(7,15),null),null);
  assert.equal(resistanceOutcome(h,{fumble:true},null),"skip");
});
test("roll breakdown reconciles actual prepared base and names exact additive effect",()=>{
 const cls={type:"skill",name:"Sorcerer",system:{skilllevel:5}},a={items:[cls],system:{_abilitiesPrepared:true,abilities:{int:{value:18}},attributes:{scmod:1,efscckmod:2},effect:{}},effects:[{name:"Arcane focus",system:{changes:[{key:"system.attributes.efscckmod",type:"add",value:2}]}}]},
 i={type:"spell",system:{type:"sorcerer",checkskill:"Sorcerer",checkabi:"int",checkmod:1}};
 const p=checkPartsFor(a,i,12);assert.equal(p.reduce((s,x)=>s+x.value,0),12);assert.ok(p.some(x=>x.label==="Arcane focus"&&x.value===2));
 const check=resistanceCheck({system:{sbView:{parts:[{}],willpower:{fixed:15,value:8}}}},"Willpower");assert.equal(check.mod,8);
});
test("Bard natural 12 gains extra rhythm even below Flourish; conditional song still gains Rhythm",()=>{
 const actor={type:"character",items:[],system:{mp:{value:10,max:10}},flags:{}};
 const song={type:"magicalsong",name:"Morale",id:"s",flags:{[SYS]:{slug:"morale"}},system:{type:"song",upget:1,upadd:1,singpoint:17,upcond:2,checkskill:"Bard",checkbase:0}};
 const p=T.resolutionPlan({actor,item:song,check:{natural:12,total:12},options:{},worldTime:0});
 assert.equal(p.ok,true);assert.equal(p.result.allowEffect,false);assert.equal(p.resources.creates[0].system.quantity,2);
 const fallback=T.techniqueCheck({type:"magicalsong",system:{}},{},{items:[{type:"skill",name:"Bard",system:{skilllevel:5}}],system:{abilities:{mnd:{value:18}},_abilitiesPrepared:true,attributes:{}}});assert.equal(fallback.base,8);
});
test("Change Fate daily tracker only appears for eligible actors and resets with day",async()=>{
 const a={type:"character",isOwner:true,system:{race:"Human",attributes:{grace:true}},flags:{},async update(d){patch(this,d);}};
 assert.equal(hasChangeFate(a),true);assert.equal(changeFateAvailable(a,0),true);
 assert.equal(await markChangeFateUsed(a,23),true);assert.equal(await markChangeFateUsed(a,24),false);
 assert.equal(changeFateAvailable(a,86400),true);
 assert.equal(hasChangeFate({type:"character",system:{race:"Elf"}}),false);
});
test("Critical Ray rank modifiers augment old canonical embedded copies only",()=>{
 const old={version:1,target:"selected",duration:{rounds:1},targetMax:1,manual:"Apply the rank-based bonus to the qualifying physical weapon power-table roll and consume when appropriate."};
 const i={type:"alchemytech",name:"Critical Ray",flags:{[SYS]:{slug:"critical-ray",technique:old}},system:{}};
 assert.deepEqual(T.descriptionFor(i).rankChanges.ss,[{key:"system.cr",value:6}]);
 assert.equal(T.validChanges(T.descriptionFor(i).rankChanges.a)[0].value,2);
 i.flags[SYS].technique={...old,manual:"custom homebrew"};assert.equal(T.descriptionFor(i).rankChanges,undefined);
});
const hook=registerHooks({resolve(specifier,context,next){
 if(specifier.endsWith("/sw25.mjs")&&context.parentURL?.includes("/module/"))return {url:"data:text/javascript,export const rpt={};",shortCircuit:true};
 return next(specifier,context);
}});
const {castSpellFlow,resolveCasting,rollSpellPower,applySpell,chooseSpellPowerMode,setSpellTargets,postSpellDescription,handleSpellWorkflowSocket,removeSpellEffect,renderWorkflow}=await import("../module/rules/spell-flow.mjs");
const {postTechnique,resolveCard,resolveTechniquePower,requestApply}=await import("../module/rules/technique-ui.mjs");
function harness(item,rolls=[]){
 let seq=0,rollCount=0;const messages=new Col(),effects=new Col(),notices=[];
 const owner={id:"u",isGM:true},users=new Col([[owner.id,owner]]);users.activeGM=owner;
 const actor={id:"a",uuid:"Actor.a",documentName:"Actor",name:"Caster",type:"character",isOwner:true,system:{race:"Human",mp:{value:20,max:20},hp:{value:20,max:20}},flags:{},items:new Col([[item.id,item]]),effects,testUserPermission:()=>true,
   async update(d){patch(this,d);},getFlag(s,k){return this.flags?.[s]?.[k];},async setFlag(s,k,v){set(this,`flags.${s}.${k}`,v);},async updateEmbeddedDocuments(_type,docs){for(const d of docs)patch(this.items.get(d._id),d);},async createEmbeddedDocuments(_type,docs){for(const d of docs)effects.set("e"+(++seq),d);}};
 const target={id:"b",uuid:"Actor.b",documentName:"Actor",name:"Target",type:"character",isOwner:true,system:{hp:{value:30,max:30}},testUserPermission:()=>true,async update(d){patch(this,d);}};
 const token={id:"t",actor:target},target2={...target,id:"b2",uuid:"Actor.b2",name:"Second",system:{hp:{value:30,max:30}}},token2={id:"t2",actor:target2},tokens=new Col([[token.id,token],[token2.id,token2]]);
 globalThis.game={user:owner,users,messages,time:{worldTime:42},settings:{get:()=>"publicroll"},combat:null};
 globalThis.canvas={scene:{id:"scene"},tokens:{get:id=>tokens.get(id),controlled:[],placeables:[]}};
 globalThis.fromUuid=async uuid=>uuid===actor.uuid?actor:uuid===item.uuid?item:null;
 globalThis.ui={notifications:{warn:s=>notices.push(s),info(){}},chat:{updateMessage(){}}};
 globalThis.foundry={abstract:{Document:class{}},utils:{escapeHTML:String,deepClone:structuredClone},applications:{api:{DialogV2:{prompt:async cfg=>cfg.ok.callback(null,{form:{querySelector:k=>k==="[data-tech-confirm]"?{checked:true}:null,querySelectorAll:()=>[]}}),wait:async cfg=>cfg.buttons[0].callback(null,{form:{elements:{spendMP:{checked:true},activation:{value:item.system.castingTime==="Minor Action"?"minor":"major"}},querySelectorAll:()=>[]}})}},ux:{TextEditor:{implementation:{enrichHTML:async x=>x}}}}};
 globalThis.ChatMessage={create:async data=>{const m={...data,id:"m"+(++seq),isOwner:true,author:owner,async setFlag(s,k,v){set(this,`flags.${s}.${k}`,v);},async update(d){patch(this,d);}};messages.set(m.id,m);return m;},getSpeaker:({actor})=>({actor:actor.id}),getWhisperRecipients:()=>[owner],applyRollMode(){}};
 globalThis.Roll=class {constructor(formula){this.formula=formula;}async evaluate(){rollCount++;const r=rolls.shift();assert.ok(r,"unrequested roll");const mods=Number(this.formula.match(/\+\s*(-?\d+)$/)?.[1]??0);this.dice=[{total:r[0]+r[1],results:r.map(result=>({result}))}];this.terms=this.dice;this.total=this.dice[0].total+mods;return this;}};
 return {actor,target,token,target2,token2,messages,notices,effects,rollCount:()=>rollCount};
}
const mk=(name,sys)=>({id:"s",uuid:"Actor.a.Item.s",type:"spell",name,system:{mpcost:2,checkbase:8,powerbase:3,description:"",...sys}});
const card=m=>m.flags[SYS].spellWorkflow;
async function setTargets(h,m,{firstResists=false}={}){
 const list=[{tokenId:"t",actorUuid:h.target.uuid,name:h.target.name,part:null},{tokenId:"t2",actorUuid:h.target2.uuid,name:h.target2.name,part:null}];
 await m.setFlag(SYS,"spellWorkflow",{...card(m),targets:list});
 for(const t of list){
  await ChatMessage.create({flags:{[SYS]:{targetResistance:{cardId:m.id,sceneId:"scene",target:t.tokenId+":actor",actorUuid:t.actorUuid,choice:t.tokenId==="t2"||firstResists?"resist":"accept",roll:t.tokenId==="t2"||firstResists?{total:15,natural:8}:null}}}});
 }
 return list;
}
test("real spell entrypoints: Cast posts without roll, then distinct target damage chains, half no critical, no double payment/application",async()=>{
 const i=mk("Bolt",{castingTime:"Major Action",target:"1 area",resist:"halving",power:{rate:10,table:[1,2,3,4,5,6,7,8,9,10]},powerCrit:10});
 const h=harness(i,[[3,4],[6,4],[3,3],[6,5]]),m=await castSpellFlow(h.actor,i);
 assert.ok(m);assert.match(m.content,/sw25-spell-workflow/);assert.equal(h.actor.system.mp.value,18);assert.equal(h.rollCount(),0);assert.equal(card(m).stage,"posted");
 await resolveCasting(m);await resolveCasting(m);assert.equal(h.rollCount(),1);assert.equal(h.actor.system.mp.value,18);assert.equal(card(m).cast.total,15);
 await rollSpellPower(m,0);assert.equal(h.rollCount(),1,"resistance must resolve first");
 const list=await setTargets(h,m);assert.ok(linkedResistance(m,card(m),list[1]));
 await rollSpellPower(m,0,"t:actor");assert.equal(h.rollCount(),2);assert.equal(card(m).powerByTarget["t:actor"].chain.pending,true);
 await applySpell(m);assert.equal(h.target.system.hp.value,30);
 await rollSpellPower(m,0,"t:actor");assert.equal(h.rollCount(),2,"stale roll button must not roll");
 await rollSpellPower(m,1,"t:actor");assert.equal(h.rollCount(),3);assert.equal(card(m).powerByTarget["t:actor"].chain.pending,false);
 await applySpell(m);assert.equal(h.target.system.hp.value,30,"second target unresolved");
 await rollSpellPower(m,0,"t2:actor");assert.equal(h.rollCount(),4);assert.equal(card(m).powerByTarget["t2:actor"].chain.pending,false,"resisted natural 11 cannot crit");
 const first=card(m).powerByTarget["t:actor"].power.powerResult,half=Math.ceil(card(m).powerByTarget["t2:actor"].power.firstTotal/2);
 await applySpell(m);assert.equal(h.target.system.hp.value,30-first);assert.equal(h.target2.system.hp.value,30-half);assert.equal(card(m).stage,"applied");
 await applySpell(m);assert.equal(h.target.system.hp.value,30-first);
});
test("real spell entrypoints: GM may choose shared damage; only full targets receive critical additions",async()=>{
 const i=mk("Bolt",{castingTime:"Major Action",target:"1 area",resist:"halving",power:{rate:10,table:[1,2,3,4,5,6,7,8,9,10]},powerCrit:10});
 const h=harness(i,[[3,4],[6,4],[3,3]]),m=await castSpellFlow(h.actor,i);await resolveCasting(m);
 await setTargets(h,m);await chooseSpellPowerMode(m,"shared");assert.equal(card(m).damageMode,"shared");
 await rollSpellPower(m,0,"t:actor");assert.equal(card(m).chain.pending,true);
 await chooseSpellPowerMode(m,"individual");assert.equal(card(m).damageMode,"shared","cannot change mode after starting");
 await rollSpellPower(m,1,"t:actor");
 const full=card(m).power.powerResult,half=Math.ceil(card(m).power.firstTotal/2);
 await applySpell(m);assert.equal(h.target.system.hp.value,30-full);assert.equal(h.target2.system.hp.value,30-half);
});
test("real spell entrypoints: Targeting Sight caster-only, no roll, status applied once",async()=>{
 const i=mk("Targeting Sight",{castingTime:"Minor Action",target:"Caster",resist:"decide",status:{label:"Targeting Sight",rounds:1,buff:true,changes:[{key:"accuracy",value:1}]}});
 const h=harness(i),m=await castSpellFlow(h.actor,i);
 assert.equal(h.rollCount(),0);assert.equal(card(m).stage,"resolved");assert.equal(card(m).cast.total,0);assert.equal(h.actor.system.mp.value,18);
 await applySpell(m);await applySpell(m);
 assert.equal(h.effects.size,1);assert.equal([...h.effects][0].changes[0].key,"system.attributes.efhitmod");assert.equal(h.rollCount(),0);
});
test("real spell entrypoints: casting natural 2 spends MP once, no damage or effects",async()=>{
 const i=mk("Bolt",{castingTime:"Major Action",target:"Caster",resist:"decide",power:{rate:10,table:[1,2,3,4,5,6,7,8,9,10]}});
 const h=harness(i,[[1,1]]),m=await castSpellFlow(h.actor,i);
 await resolveCasting(m);assert.equal(card(m).stage,"failed");assert.equal(h.actor.system.mp.value,18);
 await rollSpellPower(m);await applySpell(m);assert.equal(h.rollCount(),1);assert.equal(h.effects.size,0);
});

test("real Finale entrypoints: Rhythm payment once, per-target damage chains, resisted target cannot crit",async()=>{
 const i={id:"s",uuid:"Actor.a.Item.s",type:"magicalsong",name:"Beast's Roar",flags:{[SYS]:{slug:"beasts-roar"}},system:{type:"final",upcost:2,checkskill:"Bard",checkbase:8,powerskill:"Bard",powerabi:"mnd",powerbase:3,resist:"halving"}};
 const h=harness(i,[[3,4],[6,4],[3,3],[6,5]]),resources={id:"r",_id:"r",type:"resource",name:"Uplifting Rhythm",system:{quantity:3,resource:T.rhythmSelector("up")}};h.actor.items.set("r",resources);
 const m=await postTechnique(h.actor,i),tc=()=>m.flags[SYS].techniqueCard;
 assert.equal(resources.system.quantity,3);assert.equal(h.rollCount(),0);
 await resolveCard(m);assert.equal(resources.system.quantity,1);assert.equal(h.rollCount(),1);assert.equal(tc().damageMode,"individual");
 const list=[{tokenId:"t",actorUuid:h.target.uuid,name:h.target.name,part:null},{tokenId:"t2",actorUuid:h.target2.uuid,name:h.target2.name,part:null}];
 await m.setFlag(SYS,"techniqueCard",{...tc(),targets:list});
 for(const t of list)await ChatMessage.create({flags:{[SYS]:{targetResistance:{cardId:m.id,sceneId:"scene",target:t.tokenId+":actor",actorUuid:t.actorUuid,choice:t.tokenId==="t2"?"resist":"accept",roll:t.tokenId==="t2"?{total:15,natural:8}:null}}}});
 await resolveTechniquePower(m,0,"t:actor");assert.equal(tc().powerByTarget["t:actor"].chain.pending,true);
 await resolveTechniquePower(m,1,"t:actor");assert.equal(tc().powerByTarget["t:actor"].chain.pending,false);
 await requestApply(m);assert.equal(h.target.system.hp.value,30);
 await resolveTechniquePower(m,0,"t2:actor");assert.equal(tc().powerByTarget["t2:actor"].chain.pending,false);
 const full=tc().powerByTarget["t:actor"].power.total,half=Math.ceil(tc().powerByTarget["t2:actor"].power.firstTotal/2);
 await requestApply(m);assert.equal(h.target.system.hp.value,30-full);assert.equal(h.target2.system.hp.value,30-half);
 assert.equal(resources.system.quantity,1);
 await requestApply(m);assert.equal(h.target.system.hp.value,30-full);assert.equal(h.rollCount(),4);
});

test("NPC Spirit Knife: free Post, private mechanics, public resistance, half roll and application exactly once",async()=>{
 const i=mk("Spirit Knife",{castingTime:"Major Action",target:"1 character",resist:"halving",usepower:true,power:0,powerCrit:10,cvalue:10,totalcvalue:null});
 const h=harness(i,[[3,4],[6,5]]);
 h.actor.type="npc";h.actor._source={system:{sb:{parts:[{name:"Body",mpValue:17}]}}};h.actor.system.sbView={parts:[{name:"Body",mp:17,mpValue:17,isCore:true}]};
 const post=await postSpellDescription(h.actor,i);
 assert.match(post.content,/Roll Power 0/);assert.equal(post.whisper,undefined);assert.equal(h.actor._source.system.sb.parts[0].mpValue,17);assert.equal(h.rollCount(),0);
 const m=await castSpellFlow(h.actor,i,{sb:{skill:{check:{fixed:15}},spellDoc:i}});
 assert.ok(m);assert.deepEqual(m.whisper,["u"]);assert.equal(card(m).powerPt[0],0);assert.equal(card(m).powerPt[1],10,"unprepared null crit does not reduce threshold");
 assert.equal(h.actor.system.sb.parts[0].mpValue,15);assert.equal(h.rollCount(),0);
 await resolveCasting(m);assert.equal(h.rollCount(),1);assert.equal(card(m).cast.total,15);
 const result=h.messages.contents.at(-1);assert.equal(result.flags,undefined);assert.equal(result.rolls,undefined);assert.match(result.content,/Casting result: 15/);assert.doesNotMatch(result.content,/Standard Value|Magic Power|2d6/);
 await rollSpellPower(m);assert.equal(h.rollCount(),1);
 const t={tokenId:"t",actorUuid:h.target.uuid,name:h.target.name,part:null};
 await setSpellTargets(m,[t]);
 const prompt=h.messages.get(card(m).resistancePromptId);
 assert.ok(prompt);assert.deepEqual(prompt.whisper,[]);assert.equal(prompt.flags[SYS].spellWorkflow,undefined);
 assert.doesNotMatch(JSON.stringify(prompt.flags),/powerPt|checkBase|checkParts|dice|mpValue/);
 await ChatMessage.create({flags:{[SYS]:{targetResistance:{cardId:prompt.id,sceneId:"scene",target:"t:actor",actorUuid:h.target.uuid,choice:"resist",roll:{total:15,natural:9}}}}});
 assert.ok(linkedResistance(m,card(m),t));
 await rollSpellPower(m,0,"t:actor");
 const power=card(m).powerByTarget["t:actor"];assert.equal(power.chain.pending,false);assert.equal(h.rollCount(),2);
 await applySpell(m);assert.equal(h.target.system.hp.value,30-Math.ceil(power.power.firstTotal/2));
 const hp=h.target.system.hp.value;await applySpell(m);assert.equal(h.target.system.hp.value,hp);assert.equal(h.actor.system.sb.parts[0].mpValue,15);
});
test("NPC Pessimism: free Post and mechanics private; target-owner prompt without spell name",async()=>{
 const i=mk("Pessimism",{castingTime:"Major Action",target:"1 character",resist:"disappear",usepower:false,power:0,status:{label:"Pessimism",rounds:1}});
 const h=harness(i,[[3,4]]);
 h.actor.type="npc";h.actor._source={system:{sb:{parts:[{name:"Body",mpValue:17}]}}};h.actor.system.sbView={parts:[{name:"Body",mp:17,mpValue:17,isCore:true}]};
 const reference=await postSpellDescription(h.actor,i);assert.deepEqual(reference.whisper,["u"]);
 const m=await castSpellFlow(h.actor,i,{sb:{skill:{check:{fixed:15}},spellDoc:i}});
 assert.ok(m);assert.equal(card(m).powerPt,null);await resolveCasting(m);assert.equal(h.rollCount(),1);
 const t={tokenId:"t",actorUuid:h.target.uuid,name:h.target.name,part:null};await setSpellTargets(m,[t]);
 const prompt=h.messages.get(card(m).resistancePromptId);assert.ok(prompt);assert.doesNotMatch(prompt.content,/Pessimism/);assert.match(prompt.content,/Unknown spell/);
});

test("player-owned familiar can cast privately with GM and publish resistance, remote target applies once",async()=>{
 const i=mk("Spirit Knife",{castingTime:"Major Action",target:"1 character",resist:"halving",usepower:true,power:0,powerCrit:10});
 const h=harness(i,[[3,4],[3,4]]),owner=game.user,gm={id:"gm",isGM:true};
 owner.isGM=false;game.users.set(gm.id,gm);game.users.activeGM=gm;
 ChatMessage.getWhisperRecipients=()=>[gm];
 h.actor.type="npc";h.actor._source={system:{sb:{parts:[{name:"Body",mpValue:17}]}}};h.actor.system.sbView={parts:[{name:"Body",mp:17,mpValue:17,isCore:true}]};
 h.target.isOwner=false;
 const m=await castSpellFlow(h.actor,i,{sb:{skill:{check:{fixed:15}},spellDoc:i}});assert.ok(m);assert.deepEqual(m.whisper,["u","gm"]);
 await resolveCasting(m);assert.equal(h.rollCount(),1);
 const t={tokenId:"t",actorUuid:h.target.uuid,name:h.target.name,part:null};await setSpellTargets(m,[t]);
 const prompt=h.messages.get(card(m).resistancePromptId);assert.ok(prompt);assert.deepEqual(prompt.whisper,[]);
 const d=await ChatMessage.create({flags:{[SYS]:{targetResistance:{cardId:prompt.id,sceneId:"scene",target:"t:actor",actorUuid:h.target.uuid,choice:"resist",roll:{total:15,natural:9}}}}});
 d.author=gm;assert.ok(linkedResistance(m,card(m),t));
 await rollSpellPower(m,0,"t:actor");assert.equal(h.rollCount(),2);
 let request;game.socket={emit:(_channel,data)=>{request=data;}};await applySpell(m);assert.equal(request.userId,owner.id);assert.equal(h.target.system.hp.value,30);
 game.user=gm;h.target.isOwner=true;await handleSpellWorkflowSocket(request);assert.ok(h.target.system.hp.value<30);const hp=h.target.system.hp.value;
 await handleSpellWorkflowSocket(request);assert.equal(h.target.system.hp.value,hp);assert.equal(h.actor.system.sb.parts[0].mpValue,15);
});

test("fresh actionable casting result: optional choice reversible, exact effect removal and reapplication without duplicate costs",async()=>{
 const i=mk("Optional ward",{castingTime:"Major Action",target:"1 character",resist:"Optional",status:{label:"Ward",rounds:1,changes:[{key:"accuracy",value:1}]}});
 const h=harness(i,[[3,4]]),m=await castSpellFlow(h.actor,i);
 const targetEffects=new Col();
 h.target.effects=targetEffects;
 let n=0,creates=0,removes=0;
 h.target.createEmbeddedDocuments=async(_kind,docs)=>{creates++;for(const d of docs){const id="effect"+(++n);targetEffects.set(id,{...d,id});}};
 h.target.deleteEmbeddedDocuments=async(_kind,ids)=>{removes++;for(const id of ids)targetEffects.delete(id);};
 await resolveCasting(m);
 const action=h.messages.get(card(m).actionMessageId);assert.ok(action);assert.equal(action.flags[SYS].spellWorkflowLink.sourceId,m.id);assert.match(action.content,/sw25-spell-workflow/);assert.equal(h.rollCount(),1);
 const box={innerHTML:"",insertAdjacentHTML(_where,v){this.innerHTML+=v;},querySelector(){return null;}};
 await renderWorkflow(m,{querySelector:()=>box});assert.match(box.innerHTML,/continue on the casting result card/);assert.doesNotMatch(box.innerHTML,/Cast posted|Roll Casting/);
 const t={tokenId:"t",actorUuid:h.target.uuid,name:h.target.name,part:null};await setSpellTargets(m,[t]);
 const decide=choice=>decideResistance(m,card(m),t,resistanceMode("Optional"),card(m).cast,choice);
 await decide("refuse");assert.equal(h.rollCount(),1);assert.equal(linkedResistance(m,card(m),t).choice,"refuse");
 await decide("accept");assert.equal(linkedResistance(m,card(m),t).choice,"accept");
 await Promise.all([applySpell(m,{targetKey:"t:actor"}),applySpell(m,{targetKey:"t:actor"})]);assert.equal(creates,1);
 assert.equal(card(m).applications["t:actor"].effectApplied,true);assert.equal(card(m).stage,"applied");
 await decide("refuse");assert.equal(linkedResistance(m,card(m),t).choice,"accept","applied effect must be removed first");
 // A different spell/effect must never be removed by this card.
 targetEffects.set("unrelated",{id:"unrelated",flags:{[SYS]:{spellWorkflowEffect:{messageId:"other",targetKey:"t:actor"}}}});
 await removeSpellEffect(m,"t:actor");await removeSpellEffect(m,"t:actor");assert.equal(removes,1);assert.equal(targetEffects.size,1);assert.ok(targetEffects.has("unrelated"));
 await decide("refuse");assert.equal(linkedResistance(m,card(m),t).choice,"refuse");
 await decide("accept");await applySpell(m,{targetKey:"t:actor"});assert.equal(creates,2);
 assert.equal(resistanceHistory(m,card(m),t).length,4);assert.equal(card(m).applications["t:actor"].audit.length,3);assert.equal(h.actor.system.mp.value,18);assert.equal(h.rollCount(),1);
 game.time.worldTime+=10;await removeSpellEffect(m,"t:actor");await applySpell(m,{targetKey:"t:actor"});assert.equal(creates,2,"same cast may not refresh duration after time advances");
});
test("required resistance reuses the first actual roll; decisions cannot reclassify completed Power",async()=>{
 const i=mk("Bolt",{castingTime:"Major Action",target:"1 character",resist:"Half",power:{rate:10,table:[1,2,3,4,5,6,7,8,9,10]},powerCrit:10});
 const h=harness(i,[[3,4],[5,4],[4,3]]);h.target.items=[{name:"Willpower",type:"check",system:{checkbase:8}}];
 const m=await castSpellFlow(h.actor,i);await resolveCasting(m);
 const t={tokenId:"t",actorUuid:h.target.uuid,name:h.target.name,part:null};await setSpellTargets(m,[t]);
 const decide=choice=>decideResistance(m,card(m),t,resistanceMode("Half"),card(m).cast,choice);
 await decide("resist");assert.equal(h.rollCount(),2);assert.equal(linkedResistance(m,card(m),t).roll.total,17);
 await decide("accept");await decide("resist");assert.equal(h.rollCount(),2);assert.equal(linkedResistance(m,card(m),t).roll.total,17);
 await rollSpellPower(m,0,"t:actor");assert.equal(h.rollCount(),3);
 await decide("accept");assert.equal(linkedResistance(m,card(m),t).choice,"resist");assert.equal(card(m).lockedOutcomes["t:actor"],"half");
 await applySpell(m,{targetKey:"t:actor"});const hp=h.target.system.hp.value;await applySpell(m,{targetKey:"t:actor"});assert.equal(h.target.system.hp.value,hp);
 assert.equal(card(m).applications["t:actor"].damageDone,true);
});
test("Flashlight manual effect: mark applied/remove without creating fictitious ActiveEffect",async()=>{
 const i=mk("Flashlight",{castingTime:"Major Action",target:"Magisphere",resist:"Optional",power:0,usepower:false});
 const h=harness(i,[[3,4]]),m=await castSpellFlow(h.actor,i);await resolveCasting(m);
 const t={tokenId:"t",actorUuid:h.target.uuid,name:h.target.name,part:null};await setSpellTargets(m,[t]);await decideResistance(m,card(m),t,resistanceMode("Optional"),card(m).cast,"accept");
 await applySpell(m,{targetKey:"t:actor"});assert.equal(card(m).applications["t:actor"].manual,true);assert.equal(card(m).applications["t:actor"].effectApplied,true);
 await removeSpellEffect(m,"t:actor");assert.equal(card(m).applications["t:actor"].removed,true);assert.equal(h.target.system.hp.value,30);assert.equal(h.rollCount(),1);
});

test("Daemon's Tax and similar timed caster spells create and remove a real tracking-only ActiveEffect and ring",async()=>{
 const i=mk("Daemon's Tax",{castingTime:"Minor Action",target:"Caster",resist:"Optional",time:"30 seconds (3 rounds)",mpcost:6});
 const h=harness(i);game.modules=new Map([["status-effects-rings",{active:true}]]);
 // Native effect collection with create/update/delete semantics for the actual workflow.
 let id=0;
 h.actor.createEmbeddedDocuments=async(_type,docs)=>{for(const d of docs){const k="effect"+(++id);h.effects.set(k,{...d,id:k});}};
 h.actor.updateEmbeddedDocuments=async(_type,docs)=>{for(const d of docs)Object.assign(h.effects.get(d._id),d);};
 h.actor.deleteEmbeddedDocuments=async(_type,ids)=>{for(const k of ids)h.effects.delete(k);};
 const m=await castSpellFlow(h.actor,i);
 assert.equal(h.actor.system.mp.value,14);assert.equal(h.rollCount(),0);assert.equal(h.effects.size,0);
 await applySpell(m);await applySpell(m);assert.equal(h.effects.size,1);
 const e=[...h.effects][0];assert.equal(e.name,"Daemon's Tax");assert.equal(e.flags[SYS].spellEffect.tracker,true);assert.equal(e.flags["status-effects-rings"].label,"Daemon's Tax");assert.equal(e.duration.value,30);assert.deepEqual(e.system.changes,[]);assert.equal(card(m).applications.caster.manual,false);assert.equal(card(m).applications.caster.tracking,true);
 await removeSpellEffect(m,"caster");assert.equal(h.effects.size,0);assert.equal(h.actor.system.mp.value,14);
 await applySpell(m);assert.equal(h.effects.size,1);
 game.time.worldTime+=10;await removeSpellEffect(m,"caster");await applySpell(m);assert.equal(h.effects.size,0,"No free refresh after time advances");
});
test("timed unresistable spell tracks normally; instantaneous damage and object spells do not create actor markers",async()=>{
 const i=mk("Ward",{castingTime:"Minor Action",target:"Caster",resist:"Can't",time:"10 seconds (1 round)"});
 const h=harness(i),m=await castSpellFlow(h.actor,i);await applySpell(m);assert.equal(h.effects.size,1);
 const e=[...h.effects][0];assert.equal(e.duration.value,10);assert.equal(e.flags["status-effects-rings"],undefined);assert.equal(e.flags[SYS].spellEffect.tracker,true);
 for(const [target,time] of [["Caster","Instant"],["Magisphere","3 minutes"]]){
   const s=mk("Light",{castingTime:"Minor Action",target,resist:"Can't",time});const j=harness(s),card=await castSpellFlow(j.actor,s);await applySpell(card);assert.equal(j.effects.size,0);
 }
});
test("spell cast applies authored effect's own ring metadata and copies blank timing from the spell",async()=>{
 const i=mk("Ward",{castingTime:"Minor Action",target:"Caster",resist:"Can't",time:"30 seconds (3 rounds)"});
 i.effects=[{_id:"ward",name:"Ward",duration:{units:"seconds",value:null},changes:[{key:"system.attributes.efppmod",mode:2,value:"2"}],flags:{"status-effects-rings":{label:"MY WARD",color:"#123456"}}}];
 const h=harness(i);game.modules=new Map([["status-effects-rings",{active:true}]]);const m=await castSpellFlow(h.actor,i);await applySpell(m);
 assert.equal(h.effects.size,1);const e=[...h.effects][0];assert.equal(e.duration.value,30);assert.equal(e.flags["status-effects-rings"].label,"MY WARD");assert.equal(e.flags["status-effects-rings"].color,"#123456");assert.equal(e.system.changes[0].value,"2");
});
