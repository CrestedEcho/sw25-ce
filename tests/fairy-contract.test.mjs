import {test} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {registerHooks} from "node:module";
import {fairyLimits,fairyTamerLevel,selectedElements,fairyState,pickPattern,toggleDraftElement,renewFairyContract,fairyInventory,fairyEquipment,fairySpellKind,fairyEligibility,fairyContractModel,GEM_TIERS} from "../module/rules/fairy-contract.mjs";
const SYS="sw25-ce",elements=["earth","water","fire","wind","light","dark"],bs=(a)=>Object.fromEntries(elements.map(k=>[k,a.includes(k)]));
const holder=(kind,id,type="item",equip=false)=>({_id:id,name:kind==="case"?"Gem Case":"Ornate Jewelry",type,system:{quantity:1,equip},flags:{[SYS]:{data:{fairyGem:{kind}}}}});
const gem=(q,tier=0,element)=>({type:"item",name:"Fairy Tamer's Gem",system:{quantity:q,price:50},flags:{[SYS]:{data:{fairyGem:{kind:"gem",tierMax:tier,element}}}}});
function actor(level=5,selected=elements.slice(0,4),{items=[gem(6,6),holder("jewelry","j")],confirmed=true}={}){
 const gems=Object.fromEntries(elements.map(k=>[k,{tier:GEM_TIERS.find(t=>t.max>=level)?.max??0,holder:"j:1",confirmed}]));
 return {type:"character",isOwner:true,name:"Test Fairy Tamer",uuid:"Actor.test",system:{attributes:{fairy:bs(selected)},mp:{value:20,max:20}},items:[{type:"skill",name:"Fairy Tamer",system:{skilllevel:level}},...items],flags:{[SYS]:{fairyContract:{draftPattern:selected.length,draftElements:selected.slice(),gems}}}};
}
const spell=(type,element,level)=>({type:"spell",name:"Fairy spell",system:{type:"fairy",fairytype:type,fairyprop:element,level,mpcost:3}});
test("MA 136 rank chart exact; only 3/4/6 contracts, levels 1–2 four only, level 15 focused no advantage",()=>{
 const focus=[4,5,6,8,9,10,12,13,14,15,15,15,15],typed=[2,3,4,4,5,6,6,7,8,8,9,10,10],special=[1,1,1,2,2,2,3,3,3,4,4,4,5];
 for(let l=1;l<=15;l++){assert.equal(fairyLimits(l,4).typed,l);assert.equal(fairyLimits(l,4).basic,l);assert.equal(fairyLimits(l,4).special,0);assert.equal(fairyLimits(l,3).valid,l>=3);assert.equal(fairyLimits(l,6).valid,l>=3);
   for(const count of [0,1,2,5,7])assert.equal(fairyLimits(l,count).valid,false);
   if(l>=3){assert.equal(fairyLimits(l,3).typed,focus[l-3]);assert.equal(fairyLimits(l,6).typed,typed[l-3]);assert.equal(fairyLimits(l,6).special,special[l-3]);}
 }
 assert.match(fairyLimits(15,3).note,/no advantage/);
 assert.deepEqual(GEM_TIERS.map(t=>t.price),[50,100,150,200,250,300,350,400]);
});
test("draft selection changes do not mutate active contracts; renew exact legal draft only",()=>{
 const a=actor();const original=structuredClone(a),s=fairyState(a);
 assert.equal(pickPattern(s,3,2),null);const p=pickPattern(s,3,5);assert.equal(p.draftElements.length,3);
 assert.equal(toggleDraftElement(p,"dark"),null);const p2=toggleDraftElement(toggleDraftElement(p,"earth"),"dark");
 assert.equal(p2.draftElements.length,3);assert.equal(renewFairyContract({...p2,draftElements:["earth"]},5),null);
 const plan=renewFairyContract(p2,5,{worldTime:21600});assert.deepEqual(selectedElements(plan.attributes),["water","fire","dark"]);assert.equal(plan.state.lastWorldTime,21600);
 assert.deepEqual(a,original,"planning never mutates actor");assert.equal(pickPattern(s,6,5).draftElements.length,6);
});
test("eligible spell uses native element and rank; basic independent of typed limit, special all systems",()=>{
 const a=actor();
 assert.equal(fairyEligibility(a,spell("basefairy","",5)).ok,true);
 assert.equal(fairyEligibility(a,spell("basicfairy","",6)).ok,false);
 assert.equal(fairyEligibility(a,spell("propfairy","fairywater-ice",5)).ok,true);
 assert.equal(fairyEligibility(a,spell("propfairy","fairydark",1)).ok,false);
 assert.equal(fairyEligibility(a,spell("specialfairy","",1)).ok,false);
 a.system.attributes.fairy=bs(["earth","water","fire"]);
 assert.equal(fairyEligibility(a,spell("propfairy","fairyice",6)).ok,true);
 assert.equal(fairyEligibility(a,spell("propfairy","fairyice",7)).ok,false);
 a.system.attributes.fairy=bs(elements);assert.equal(fairyEligibility(a,spell("specialfairy","",1)).ok,true);
 assert.equal(fairyEligibility(a,spell("specialfairy","",2)).ok,false);
 assert.equal(fairyEligibility(a,spell("basefairy","",5)).ok,true,"basic unaffected by special pattern");
 assert.equal(fairyEligibility(a,spell("propfairy","fairyearth",5)).ok,false,"typed cap 4");
 a.system.attributes.fairy=bs(elements.slice(0,5));assert.equal(fairyEligibility(a,spell("basicfairy","",1)).ok,false);
 assert.equal(fairySpellKind(spell("propfairy","fairyice",1)).element,"water");
});
test("generic bag items are not equipped automatically, and explicit grade/quantity/holder capacity are checked",()=>{
 const a=actor(5,elements.slice(0,4),{items:[gem(6),holder("case","j")],confirmed:false});
 assert.equal(fairyInventory(a).gemCount,6);assert.equal(fairyEquipment(a).ready,0);
 for (const k of elements)a.flags[SYS].fairyContract.gems[k].confirmed=true;
 assert.equal(fairyEquipment(a).ready,4);
 a.system.attributes.fairy=bs(elements);assert.equal(fairyEquipment(a).ready,0);assert.match(fairyEquipment(a).missing[0].reason,/capacity/);
 a.items[2]=holder("jewelry","j");assert.equal(fairyEquipment(a).ready,6);
 a.items[1]=gem(6,2);assert.equal(fairyEquipment(a).ready,0,"known low grade cannot be manually inflated");
 a.items[1]=gem(5,6);assert.equal(fairyEquipment(a).ready,0,"quantity cannot be counted twice");
 a.items[1]=gem(6,6);a.items[2]=holder("jewelry","j","accessory",false);assert.equal(fairyEquipment(a).ready,0);
 a.items[2]=holder("jewelry","j","accessory",true);assert.equal(fairyEquipment(a).ready,6);
});
test("level advancement revalidates owned gems and selected rank, not resetting contract",()=>{
 const a=actor();assert.equal(fairyEquipment(a).ready,4);a.items[0].system.skilllevel=7;
 assert.equal(fairyTamerLevel(a),7);assert.equal(fairyEquipment(a).ready,0);
 assert.equal(fairyContractModel(a).activeCount,4);assert.match(fairyEquipment(a).missing[0].reason,/tier too low/);
});
test("no unknown Fairy spell metadata or invalid element guessed",()=>{
 const a=actor();assert.equal(fairyEligibility(a,spell("","",1)).ok,false);
 assert.equal(fairyEligibility(a,spell("propfairy","fairyunknown",1)).ok,false);
 assert.equal(fairyEligibility(a,{type:"spell",system:{type:"priest"}}).applicable,false);
});
test("render model identifies each element, shows legal option and draft/active separate",()=>{
 const a=actor(),m=fairyContractModel(a);assert.equal(m.elements.length,6);assert.equal(m.options.find(x=>x.count===4).rankText,"Rank 5");
 assert.equal(m.options.find(x=>x.count===6).rankText,"Rank 4 + Special 1");assert.equal(m.options.find(x=>x.count===3).rankText,"Rank 6");
 assert.equal(m.ready,4);assert.equal(m.canRenew,true);
 const partial=readFileSync(new URL("../templates/actor/parts/actor-spells-fairy.hbs",import.meta.url),"utf8");
 assert.match(partial,/each fairyRows/);assert.match(partial,/gate\.tooltip/);assert.match(partial,/sw25-spell-name/);assert.match(partial,/sw25-spell-cast/);
});
test("Actual content fixtures if supplied: both test Fairy Tamers have four valid active gems and can change contracts", {skip:!process.env.SW25_FAIRY_FIXTURES},()=>{
 for(const [id,expected,rank] of [["fairy-tamer-05_efdd225ed4b13d76.json",5,6],["fairy-tamer-10_dba8b3331b7383b1.json",10,13]]){
  const a=JSON.parse(readFileSync(process.env.SW25_FAIRY_FIXTURES+"/"+id,"utf8"));a.isOwner=true;
  assert.equal(fairyTamerLevel(a),expected);assert.equal(fairyEquipment(a).ready,4);assert.equal(fairyContractModel(a).options.find(o=>o.count===3).typed,rank);
  const calm=a.items.find(i=>i.name==="Calm"),healing=a.items.find(i=>i.name==="Healing Water"),special=a.items.find(i=>i.name==="Chaos Shot");
  assert.equal(fairyEligibility(a,calm).ok,false);assert.equal(fairyEligibility(a,healing).ok,true);assert.equal(fairyEligibility(a,special).ok,false);
  const state=pickPattern(fairyState(a),6,expected),p=renewFairyContract(state,expected);
  a.system.attributes.fairy=p.attributes;a.flags[SYS].fairyContract=p.state;
  assert.equal(fairyEquipment(a).ready,6);assert.equal(fairyEligibility(a,special).ok,true);
 }
});
const hook=registerHooks({resolve(specifier,context,next){if(specifier.endsWith("/sw25.mjs")&&context.parentURL?.includes("/module/"))return {url:"data:text/javascript,export const rpt={};",shortCircuit:true};return next(specifier,context);}});
const {castSpellFlow,postSpellDescription}=await import("../module/rules/spell-flow.mjs");
test("real cast entrypoint blocks unavailable magic before MP window; post stays free; GM cancellation does not pay",async()=>{
 const a=actor(),i=spell("propfairy","fairydark",1);let dialogs=0,posts=0,notices=[];
 globalThis.game={user:{id:"player",isGM:false}};globalThis.ui={notifications:{warn:x=>notices.push(x)}};
 globalThis.foundry={utils:{escapeHTML:String},applications:{api:{DialogV2:{wait:async()=>{dialogs++;throw Error("MP window must not open");},confirm:async()=>{dialogs++;return false;}}},ux:{TextEditor:{implementation:{enrichHTML:async x=>x}}}}};
 globalThis.ChatMessage={create:async()=>{posts++;return{}},getSpeaker:()=>({})};
 await castSpellFlow(a,i);assert.equal(dialogs,0);assert.equal(a.system.mp.value,20);assert.match(notices[0],/No Dark contract/);
 await postSpellDescription(a,i);assert.equal(posts,1);assert.equal(a.system.mp.value,20);
 game.user.isGM=true;await castSpellFlow(a,i);assert.equal(dialogs,1);assert.equal(a.system.mp.value,20);
});
test("sunrise is advisory, does not expire or silently reset active contracts",()=>{
 const a=actor();a.flags[SYS].fairyContract={...fairyState(a),renewed:true,lastWorldTime:21601};
 const old=structuredClone(a);assert.equal(fairyContractModel(a,{worldTime:22000}).renewalDue,false);
 const next=fairyContractModel(a,{worldTime:108001});assert.equal(next.renewalDue,true);assert.equal(next.ready,4);assert.deepEqual(a,old);
});
function castingHarness(a,i,{gm=false,mutate=()=>{},override=true}={}){
 let dialogs=0,posts=0,confirmations=0,notices=[];
 const set=(obj,path,v)=>{const keys=path.split(".");let o=obj;for(const k of keys.slice(0,-1))o=o[k]??={};o[keys.at(-1)]=v;};
 a.id="a";a.uuid="Actor.a";a.system.hp={value:20,max:20};a.flags??={};a.items.push(i);a.update=async data=>{for(const [k,v] of Object.entries(data))set(a,k,v);};
 globalThis.game={user:{id:"u",isGM:gm,targets:new Set()},settings:{get:()=> "publicroll"},combat:null,time:{worldTime:21600}};
 globalThis.canvas={scene:{id:"scene"},tokens:{placeables:[]}};
 globalThis.ui={notifications:{warn:x=>notices.push(x),info:x=>notices.push(x)},chat:{updateMessage(){}}};
 globalThis.foundry={abstract:{Document:class{}},utils:{escapeHTML:String,deepClone:structuredClone},applications:{api:{DialogV2:{confirm:async()=>{confirmations++;return override;},wait:async cfg=>{dialogs++;mutate();return cfg.buttons[0].callback(null,{form:{elements:{spendMP:{checked:true},activation:{value:"major"}},querySelectorAll:()=>[]}});}}},ux:{TextEditor:{implementation:{enrichHTML:async x=>x}}}}};
 globalThis.ChatMessage={create:async data=>{posts++;return {...data,id:"m",isOwner:true,async setFlag(s,k,v){set(this,`flags.${s}.${k}`,v);},async update(d){for(const [k,v]of Object.entries(d))set(this,k,v);}};},getSpeaker:()=>({}),getWhisperRecipients:()=>[]};
 return {counts:()=>({dialogs,posts,confirmations,notices})};
}
test("real legal Fairy cast pays once; GM can explicitly override this cast only",async()=>{
 const i={...spell("propfairy","fairyearth",1),id:"s",system:{...spell("propfairy","fairyearth",1).system,checkbase:8,description:"",castingTime:"Major Action"}};
 const a=actor();let h=castingHarness(a,i),msg=await castSpellFlow(a,i);assert.ok(msg);assert.equal(a.system.mp.value,17);assert.equal(h.counts().posts,1);assert.equal(h.counts().confirmations,0);
 const bad={...i,system:{...i.system,fairyprop:"fairydark"}};
 const gm=actor();h=castingHarness(gm,bad,{gm:true});msg=await castSpellFlow(gm,bad);assert.ok(msg);assert.equal(gm.system.mp.value,17);assert.equal(h.counts().confirmations,1);assert.match(msg.content,/GM Fairy contract override/);assert.equal(gm.system.attributes.fairy.dark,false);
 const live=actor();h=castingHarness(live,i,{mutate:()=>{live.system.attributes.fairy=bs(["water","light","wind","fire"]);}});
 msg=await castSpellFlow(live,i);assert.equal(msg,undefined);assert.equal(live.system.mp.value,20);assert.equal(h.counts().posts,0,"contract changed while dialog was open: never pay");
});
