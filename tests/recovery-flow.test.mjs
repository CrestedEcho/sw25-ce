import test from "node:test";
import assert from "node:assert/strict";
import {registerHooks} from "node:module";
import {recoveryKind,recoveryDescription,recoveryPowerPt} from "../module/rules/recovery-info.mjs";
import {compactItemRow} from "../module/sheets/compact-model.mjs";
const SYS="sw25-ce";
const info=(name,power,pool,bonus=0)=>({id:"i",type:"consumable",name,img:"potion.webp",system:{usepower:true,power,cvalue:13,quantity:1,limitedUses:true,uses:{value:1,max:1},powerbase:0,dmod:bonus,description:`<p>Restores ${pool.toUpperCase()}</p><table><tr><th>Stance</th><th>Power</th><th>Crit</th><th>Add'l Dmg</th></tr><tr><td>-</td><td>${power}</td></tr></table><table><tr><th>Power roll</th><th>3</th><th>4</th></tr><tr><td>-</td><td>1</td></tr></table>`},flags:{[SYS]:{data:{category:"consumables",notes:`Restores Power ${power}${bonus?"+"+bonus:""} ${pool.toUpperCase()}`,stats:{"Add'l Dmg":bonus?"+"+bonus:"-"}}}}});
test("known recovery metadata, K0 supported, preserve prose, remove only imported weapon/Power tables",()=>{
 const hp=info("Healing Potion",20,"hp"),mp=info("Magic Herb",0,"mp");
 assert.equal(recoveryKind(hp),"hp");assert.equal(recoveryKind(mp),"mp");assert.equal(recoveryKind({...hp,type:"weapon"}),null);
 assert.equal(recoveryDescription(hp),"<p>Restores HP</p>");assert.match(recoveryDescription({...hp,type:"item"}),/<table>/);
 const row=compactItemRow(hp);assert.equal(row.detail,"<p>Restores HP</p>");assert.equal(row.powerPt[0],20);assert.equal(row.powerPt[1],13);
 const plus=info("Healing Potion +1",20,"hp",1);assert.equal(recoveryPowerPt(plus)[13],1);
 const harm={...hp,flags:{},system:{...hp.system,description:"Power table for a harmful acid"}};assert.equal(recoveryKind(harm),null);
});
const hook=registerHooks({resolve(specifier,context,next){
 if(specifier.endsWith("/documents/actor.mjs")&&context.parentURL?.includes("/module/"))return {url:"data:text/javascript,export const sw25MinStrMultFor=()=>1;",shortCircuit:true};
 if(specifier.endsWith("/sw25.mjs")&&context.parentURL?.includes("/module/"))return {url:"data:text/javascript,export const rpt={};",shortCircuit:true};
 return next(specifier,context);
}});
const {postRecoveryItem,rollRecovery,applyRecovery,renderRecovery,handleRecoverySocket}=await import("../module/rules/recovery-flow.mjs");
const {useConsumable}=await import("../module/ce7/equipcard.mjs");
function harness(item,dice=[3,1]){
 let rolls=0,deletes=0,counter=0,updates=0;const messages=new Map(),notices=[];
 const gm={id:"gm",isGM:true},users=new Map([[gm.id,gm]]);users.activeGM=gm;
 const actor={id:"a",uuid:"Actor.a",documentName:"Actor",isOwner:true,name:"Alchemist",type:"character",items:new Map([[item.id,item]]),system:{belt:{slots:[item.id]}},testUserPermission:()=>true,async update(p){this.system.belt.slots=p["system.belt.slots"]??this.system.belt.slots;}};
 item.delete=async()=>{deletes++;actor.items.delete(item.id);};item.update=async()=>assert.fail("last use should delete");
 const target={id:"b",uuid:"Actor.b",isOwner:true,name:"Target",type:"character",system:{hp:{value:10,max:30},mp:{value:3,max:20}},async update(p){updates++;for(const [k,v]of Object.entries(p))this.system[k.split(".")[1]].value=v;}};
 const token={id:"t",document:{name:"Target",texture:{src:"target.webp"}},actor:target};
 globalThis.game={user:gm,users,messages,settings:{get:(_s,k)=>k==="rollMode"?"publicroll":"selected"},sw25:{}};
 globalThis.canvas={scene:{id:"scene"},tokens:{controlled:[token],get:id=>id==="t"?token:null}};
 globalThis.ui={notifications:{warn:x=>notices.push(x),info(){}},chat:{updateMessage(){}}};
 globalThis.foundry={utils:{escapeHTML:String},applications:{ux:{TextEditor:{implementation:{enrichHTML:async s=>s}}}}};
 globalThis.fromUuid=async uuid=>uuid===actor.uuid?actor:null;
 globalThis.ChatMessage={applyRollMode(){},getSpeaker:()=>({actor:actor.id}),create:async data=>{const m={...data,id:"m"+(++counter),isOwner:true,author:gm,async setFlag(s,k,v){(this.flags[s]??={})[k]=structuredClone(v);}};messages.set(m.id,m);return m;}};
 globalThis.Roll=class{constructor(formula){this.formula=formula;}async evaluate(){rolls++;this.dice=[{total:dice[0]+dice[1],results:dice.map(result=>({result}))}];this.terms=this.dice;this.total=this.dice[0].total;return this;}};
 return {actor,target,token,messages,notices,get rolls(){return rolls;},get deletes(){return deletes;},get updates(){return updates;}};
}
test("Use snapshots one consumed item; last stack deleted before rolling; one target-aware result applies HP exactly once",async()=>{
 const item=info("Healing Potion",20,"hp"),h=harness(item);
 const m=await useConsumable(h.actor,item);
 assert.equal(h.deletes,1);assert.equal(h.rolls,0);assert.deepEqual(h.actor.system.belt.slots,[""]);
 assert.equal(m.flags[SYS].recoveryWorkflow.stage,"ready");
 assert.doesNotMatch(m.content,/<table>/);
 const box={innerHTML:"",insertAdjacentHTML(_where,html){this.innerHTML+=html;},querySelector(){return null;}};
 await renderRecovery(m,m,box);assert.match(box.innerHTML,/View Power 20/);assert.match(box.innerHTML,/Roll Healing HP/);assert.doesNotMatch(box.innerHTML,/Roll Power 20/);
 await Promise.all([rollRecovery(m),rollRecovery(m)]);assert.equal(h.rolls,1);
 const c=m.flags[SYS].recoveryWorkflow;assert.equal(c.amount,2);assert.equal(c.stage,"rolled");assert.equal(c.target.tokenId,"t");assert.ok(c.resultMessageId);
 const linked=h.messages.get(c.resultMessageId);await renderRecovery(m,linked,box);assert.match(box.innerHTML,/Target/);assert.match(box.innerHTML,/Apply Recovery/);assert.doesNotMatch(box.innerHTML,/Roll Healing HP/);
 await Promise.all([applyRecovery(m),applyRecovery(m)]);assert.equal(h.updates,1);assert.equal(h.target.system.hp.value,12);assert.equal(h.target.system.mp.value,3);
 await applyRecovery(m);await rollRecovery(m);assert.equal(h.rolls,1);assert.equal(h.updates,1);assert.equal(h.deletes,1);
});
test("free Post neither consumes nor rolls; Use & Roll Magic Herb restores MP only",async()=>{
 const item=info("Magic Herb",0,"mp"),h=harness(item,[6,6]);
 const m=await postRecoveryItem(h.actor,item);assert.equal(h.rolls,0);assert.equal(h.deletes,0);
 await rollRecovery(m);assert.equal(h.rolls,1);assert.equal(h.deletes,1);
 const amount=m.flags[SYS].recoveryWorkflow.amount;assert.ok(amount>0);
 await applyRecovery(m);assert.equal(h.target.system.hp.value,10);assert.equal(h.target.system.mp.value,3+amount);
});
test("Recovery remote GM applies only authorized target and once",async()=>{
 const item=info("Healing Potion",20,"hp"),h=harness(item);const owner=game.user,gm={id:"gm2",isGM:true};owner.isGM=false;game.users.set(gm.id,gm);game.users.activeGM=gm;
 const m=await postRecoveryItem(h.actor,item,{spend:true});await rollRecovery(m);
 h.target.isOwner=false;let request;game.socket={emit:(_channel,d)=>{request=d;}};
 await applyRecovery(m);assert.ok(request);assert.equal(h.target.system.hp.value,10);
 game.user=gm;h.target.isOwner=true;
 await handleRecoverySocket({...request,userId:"invalid"});assert.equal(h.target.system.hp.value,10);
 await handleRecoverySocket(request);await handleRecoverySocket(request);assert.equal(h.updates,1);assert.equal(h.target.system.hp.value,12);
});
