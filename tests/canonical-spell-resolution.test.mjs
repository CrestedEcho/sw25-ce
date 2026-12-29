import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import {registerHooks} from "node:module";
import {SPELL_RESOLUTION_REGISTRY} from "../module/data/spell-resolution-registry.mjs";
import {spellResolution,spellRecipientKind,spellEffectEligible} from "../module/rules/spell-resolution.mjs";
import {spellInfo} from "../module/rules/spell-card.mjs";
import {spellTrackingMarker} from "../module/rules/spell-tracking.mjs";
import {itemPowerReferences} from "../module/rules/item-power-reference.mjs";
const SYS="sw25-ce", records=JSON.parse(fs.readFileSync(new URL("./fixtures/canonical-spell-resolution.json",import.meta.url),"utf8"));
const rec=name=>structuredClone(records[name]);
test("all 629 explicit canonical spell profiles are declarative and safely classified",()=>{
 const values=Object.values(SPELL_RESOLUTION_REGISTRY);
 assert.equal(values.length,629);
 for(const p of values){
  assert.ok(["manual","track","power","effect","deferred","fixed"].includes(p.mode));
  if(p.mode==="power")assert.ok(Number.isInteger(p.rate)&&p.rate>=0&&p.rate<=100);
  if(["manual","track","deferred"].includes(p.mode))assert.equal(p.rate,undefined);
 }
 for(const d of Object.values(records))assert.ok(spellResolution(d),d.name);
});
test("non-damage and unique spells no longer get automatic Power or fictitious effects",()=>{
 for(const n of ["Change Position","Natural Power","Steal Mind"]){
  const i=spellInfo(rec(n));assert.equal(i.resolution.mode,"manual");assert.equal(i.powerRate,null);assert.equal(i.status,null);assert.equal(spellTrackingMarker(i),null);assert.deepEqual(itemPowerReferences(rec(n)),[]);
 }
 const bullet=spellInfo(rec("Cannon Bullet"));assert.equal(bullet.deferredBullet,true);assert.equal(bullet.powerRate,40);assert.equal(itemPowerReferences(rec("Cannon Bullet"))[0].row[4],9);
});
test("shared status changes, mixed-duration tracking and verified Power rates",()=>{
 const i=spellInfo(rec("Cold Rain"));assert.equal(i.powerRate,10);assert.deepEqual(i.status.changes,[{key:"evasion",value:-1}]);
 const field=spellInfo(rec("Field Protection"));assert.equal(field.resolution.mode,"track");assert.equal(field.status,null);assert.equal(spellTrackingMarker(field).duration.value,18);
 const bless=spellInfo(rec("Bless II"));assert.equal(bless.status.changes.length,6);assert.equal(spellEffectEligible(bless,{type:"npc"}),false);
 assert.equal(spellInfo(rec("Fire Weapon")).status.changes[0].value,2);
});
test("canonical lookup preserves explicitly edited or homebrew records",()=>{
 const d=rec("Change Position");d.system.description+="<p>Homebrew damage</p>";assert.equal(spellResolution(d),null);
 const e=rec("Cure Wounds");e.flags[SYS].homebrew=true;assert.equal(spellResolution(e),null);
 const f=rec("Bless II");f.system.status={label:"Custom",changes:[{key:"accuracy",value:2}]};assert.equal(spellResolution(f),null);
});
test("shared healing policy cannot heal Constructs; Cure Wounds reverses to damage for Undead",()=>{
 const cure=spellInfo(rec("Cure Wounds")),fixed=spellInfo(rec("Basic Healing"));
 assert.deepEqual(spellRecipientKind(cure,{type:"character",system:{race:"Human"}}),{eligible:true,kind:"heal"});
 assert.deepEqual(spellRecipientKind(cure,{type:"monster",system:{sb:{monsterType:"Undead"}}}),{eligible:true,kind:"magic"});
 assert.equal(spellRecipientKind(cure,{type:"monster",system:{sb:{monsterType:"Construct"}}}).eligible,false);
 assert.equal(spellRecipientKind(fixed,{type:"monster",system:{sb:{monsterType:"Undead"}}}).eligible,false);
 assert.equal(spellRecipientKind(fixed,{type:"monster",system:{sb:{monsterType:""}}}).eligible,false);
});
registerHooks({resolve(specifier,context,next){
 if(specifier.endsWith("/sw25.mjs")&&context.parentURL?.includes("/module/"))return {url:"data:text/javascript,export const rpt={};",shortCircuit:true};
 return next(specifier,context);
}});
const {castSpellFlow,resolveCasting,rollSpellPower,setSpellTargets,applySpell}=await import("../module/rules/spell-flow.mjs");
const {decideResistance,resistanceMode}=await import("../module/rules/resistance-flow.mjs");
class Col extends Map{[Symbol.iterator](){return this.values();}get contents(){return [...this.values()]}find(fn){return this.contents.find(fn)}filter(fn){return this.contents.filter(fn)}}
const set=(target,path,value)=>{const ks=path.split(".");let o=target;for(const k of ks.slice(0,-1))o=o[k]??={};o[ks.at(-1)]=value;};
function harness(n,{race="Human",hpCost=0}={}){
 const item=rec(n);item.id=item._id;item.uuid="Actor.c.Item."+item.id;item.system.checkbase=10;item.system.powerbase=10;
 let seq=0,rolls=0;const messages=new Col(),notices=[],gm={id:"gm",isGM:true,active:true},users=new Col([[gm.id,gm]]);users.activeGM=gm;
 function a(id,race){return {id,uuid:"Actor."+id,documentName:"Actor",isOwner:true,type:"character",name:id,flags:{},items:new Col(),effects:new Col(),system:{race,hp:{value:30,max:100},mp:{value:30,max:100}},testUserPermission:()=>true,getFlag(s,k){return this.flags[s]?.[k]},async setFlag(s,k,v){set(this,`flags.${s}.${k}`,structuredClone(v))},async update(d){for(const [k,v]of Object.entries(d))set(this,k,v)},async createEmbeddedDocuments(_k,ds){for(const d of ds)this.effects.set("e"+(++seq),{...structuredClone(d),id:"e"+seq});return ds}}}
 const actor=a("c","Human"),target=a("t",race);actor.items.set(item.id,item);const token={id:"tok",actor:target};
 globalThis.game={user:gm,users,messages,settings:{get:(_s,k)=>k==="rollMode"?"publicroll":undefined},time:{worldTime:12},modules:new Map([["status-effects-rings",{active:true}]]),sw25:{}};
 globalThis.canvas={scene:{id:"s"},tokens:{get:id=>id===token.id?token:null,controlled:[token],placeables:[token]}};
 globalThis.fromUuid=async id=>id===actor.uuid?actor:id===item.uuid?item:null;
 globalThis.ui={notifications:{warn:s=>notices.push(s),info(){}},chat:{updateMessage(){}}};
 globalThis.foundry={abstract:{Document:class{}},utils:{escapeHTML:String,deepClone:structuredClone},applications:{api:{DialogV2:{confirm:async()=>true,wait:async c=>c.buttons[0].callback(null,{form:{elements:{spendMP:{checked:true},activation:{value:spellInfo(item).activation.defaultId},...(hpCost?{hp:{value:hpCost}}:{})},querySelectorAll:()=>[]}})}},ux:{TextEditor:{implementation:{enrichHTML:async s=>s}}}}};
 globalThis.ChatMessage={create:async d=>{let m={...structuredClone(d),id:"m"+(++seq),timestamp:seq,isOwner:true,author:gm,async setFlag(s,k,v){set(this,`flags.${s}.${k}`,structuredClone(v))},async update(d){for(const[k,v]of Object.entries(d))set(this,k,v)}};messages.set(m.id,m);return m;},getSpeaker:()=>({}),getWhisperRecipients:()=>[gm],applyRollMode(){}};
 globalThis.Roll=class{constructor(f){this.formula=f}async evaluate(){rolls++;this.dice=[{total:7,results:[{result:3},{result:4}]}];this.terms=this.dice;this.total=7+(Number(this.formula.match(/\+\s*(-?\d+)$/)?.[1])||0);return this}};
 return {item,actor,target,token,messages,notices,rolls:()=>rolls};
}
const card=m=>m.flags[SYS].spellWorkflow;
async function cast(h){const m=await castSpellFlow(h.actor,h.item);assert.ok(m);if(card(m).mode.check)await resolveCasting(m);assert.equal(card(m).stage,"resolved");return m;}
async function target(h,m){await setSpellTargets(m,[{tokenId:h.token.id,actorUuid:h.target.uuid,name:h.target.name,part:null}]);const c=card(m);const mode=resistanceMode(c.info.resistanceRaw??c.info.resist);if(mode.optional||mode.required)await decideResistance(m,c,c.targets[0],mode,c.cast,"accept");}
test("real canonical manual cast posts description once, never damages the caster or target",async()=>{
 const h=harness("Change Position"),m=await cast(h),c=card(m);
 assert.equal(c.powerPt,null);assert.equal(c.fixedAmount,null);
 const result=h.messages.get(c.actionMessageId);
 assert.equal((result.content.match(/Resolve manually\./g)??[]).length,1);
 assert.match(result.content,/swap/i);await applySpell(m);assert.equal(h.target.system.hp.value,30);
});
test("fixed healing uses Magic Power plus amount, no extra roll, one recipient application",async()=>{
 const h=harness("Basic Healing"),m=await cast(h);assert.equal(card(m).fixedAmount,14);assert.equal(card(m).powerPt,null);
 const dice=h.rolls();await target(h,m);await applySpell(m,{targetKey:"tok:actor"});await applySpell(m,{targetKey:"tok:actor"});
 assert.equal(h.target.system.hp.value,44);assert.equal(h.rolls(),dice);
});
test("cure spell hits Undead instead of healing; rejects Construct without target lock",async()=>{
 const h=harness("Cure Wounds",{race:"Undead"}),m=await cast(h);await target(h,m);await rollSpellPower(m,0,"tok:actor");await applySpell(m,{targetKey:"tok:actor"});
 assert.ok(h.target.system.hp.value<30);
 const c=harness("Cure Wounds",{race:"Construct"}),cm=await cast(c);await setSpellTargets(cm,[{tokenId:"tok",actorUuid:c.target.uuid,name:"Construct",part:null}]);
 assert.equal(card(cm).targets.length,0);assert.match(c.notices.at(-1),/not eligible/i);
});
test("Mana Sink changes MP, not HP; Cold Rain rolls damage and applies timed evasion penalty",async()=>{
 const h=harness("Mana Sink"),m=await cast(h);await target(h,m);await rollSpellPower(m,0,"tok:actor");await applySpell(m,{targetKey:"tok:actor"});assert.equal(h.target.system.hp.value,30);assert.ok(h.target.system.mp.value<30);
 const r=harness("Cold Rain"),rm=await cast(r);await target(r,rm);await rollSpellPower(rm,0,"tok:actor");await applySpell(rm,{targetKey:"tok:actor"});
 assert.ok(r.target.system.hp.value<30);assert.equal(r.target.effects.size,1);assert.equal(r.target.effects.contents[0].system.changes[0].key,"system.attributes.efdodgemod");
});
test("Field Protection is a tracking-only duration; common additional HP cost is charged",async()=>{
 const h=harness("Field Protection"),m=await cast(h);await target(h,m);await applySpell(m,{targetKey:"tok:actor"});assert.equal(h.target.effects.size,1);assert.deepEqual(h.target.effects.contents[0].system.changes,[]);assert.equal(h.target.effects.contents[0].duration.value,180);
 const b=harness("Blood Mist",{hpCost:5});await cast(b);assert.equal(b.actor.system.hp.value,25);
});
