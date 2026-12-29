import test from "node:test";
import assert from "node:assert/strict";
import {TECHNIQUE_TYPES} from "../module/rules/techniques.mjs";
import {renderCard,techniqueActivationPresentation} from "../module/rules/technique-ui.mjs";
const SYS="sw25-ce";
class Col extends Map{[Symbol.iterator](){return this.values();}}
const actor={id:"a",uuid:"Actor.a",documentName:"Actor",isOwner:true,items:new Col(),system:{hp:{value:10,max:20},mp:{value:5,max:10}},flags:{}};
function item(type,system={},slug="example"){return {id:"i",type,name:"Technique",system:{aux:true,...system},flags:{[SYS]:{slug}}};}
function harness(it,card={}){
 actor.items.set("i",it);
 globalThis.game={user:{id:"gm",isGM:true},settings:{get:()=>null},sw25:{}};
 globalThis.canvas={scene:{id:"scene"}};
 globalThis.fromUuid=async()=>actor;
 const hint={textContent:"Posted only — no resources spent.",hidden:false};
 const box={innerHTML:"",insertAdjacentHTML(_p,h){this.innerHTML+=h;},querySelector:()=>null,parentElement:{querySelector:()=>hint}};
 const el={querySelector:()=>box};
 const m={isOwner:true,flags:{[SYS]:{techniqueCard:{actorUuid:actor.uuid,itemId:it.id,stage:"posted",options:{confirmed:true},...card}}}};
 return {m,box,el,hint};
}
test("shared posted card for all nine technique families has one meaningful button, no numbered steps or premature Apply",async()=>{
 assert.equal(TECHNIQUE_TYPES.length,9);
 for(const type of TECHNIQUE_TYPES){
  const it=item(type,type==="magicalsong"?{type:"song"}:{});
  const {m,box,el,hint}=harness(it);await renderCard(m,el);
  assert.equal((box.innerHTML.match(/data-tech-resolve/g)??[]).length,1,type);
  assert.doesNotMatch(box.innerHTML,/1 · Posted|2 · Resolve|3 · Apply|Available after resolution|Prerequisites confirmed|>Resolve<|data-tech-apply/,type);
  assert.match(box.innerHTML,/No resources spent yet/,type);
  assert.ok(hint.hidden,type);
 }
});
test("Dark Hunter minor does not roll a check; major Mental Power and Bard Performance retain their explicitly labelled checks",()=>{
 assert.deepEqual(techniqueActivationPresentation(item("essenceweave"),{},actor),{label:"Activate technique",note:"No check required"});
 assert.equal(techniqueActivationPresentation(item("essenceweave",{main:true,aux:false}),{},actor).label,"Roll Mental Power");
 assert.equal(techniqueActivationPresentation(item("magicalsong",{type:"song"}),{},actor).label,"Roll Performance");
 assert.equal(techniqueActivationPresentation(item("magicalsong",{type:"final"}),{},actor).label,"Roll Finale Performance");
 assert.deepEqual(techniqueActivationPresentation(item("alchemytech",{},"dispel-needle"),{action:"minor",rank:"s"},actor),{label:"Use fixed success value",note:"Fixed success value: 2 · no check roll"});
});
test("resolved and applied self technique show real actions and outcome only, no posted hint",async()=>{
 const it=item("essenceweave"),r={target:"self",allowEffect:true,changes:[{key:"system.attributes.efhitmod",value:1}],duration:{rounds:1}};
 const {m,box,el}=harness(it,{stage:"resolved",result:r});
 await renderCard(m,el);
 assert.match(box.innerHTML,/data-tech-apply>Apply to self/);
 assert.doesNotMatch(box.innerHTML,/Posted|2 · Resolved|3 · Apply|Not yet applied|Select eligible target tokens|No resources spent/);
 m.flags[SYS].techniqueCard={...m.flags[SYS].techniqueCard,stage:"applied",applied:["Test actor"]};
 await renderCard(m,el);assert.match(box.innerHTML,/Completed: Test actor/);assert.doesNotMatch(box.innerHTML,/data-tech-apply|data-tech-resolve|No resources spent/);
});
